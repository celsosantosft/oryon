const express = require('express');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { rateLimit } = require('express-rate-limit');

async function migrateSupport(run) {
    await run(`CREATE TABLE IF NOT EXISTS support_tickets (
        id INTEGER PRIMARY KEY, company_slug TEXT NOT NULL, user_id INTEGER NOT NULL,
        requester TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await run('CREATE INDEX IF NOT EXISTS support_author ON support_tickets(company_slug,user_id)');
    await run(`CREATE TABLE IF NOT EXISTS support_messages (
        id INTEGER PRIMARY KEY, ticket_id INTEGER NOT NULL REFERENCES support_tickets(id),
        kind TEXT NOT NULL CHECK(kind IN ('customer','staff','closed')), body TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await run('CREATE INDEX IF NOT EXISTS support_thread ON support_messages(ticket_id,id)');
    await run(`CREATE TABLE IF NOT EXISTS support_notices (
        id INTEGER PRIMARY KEY, company_slug TEXT, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await run(`CREATE TABLE IF NOT EXISTS support_reads (
        company_slug TEXT NOT NULL, user_id INTEGER NOT NULL, item TEXT NOT NULL,
        PRIMARY KEY(company_slug,user_id,item))`);
}

const latest = `FROM support_tickets t LEFT JOIN support_messages m ON m.id=(
    SELECT max(id) FROM support_messages WHERE ticket_id=t.id)`;
const fields = `t.id,t.company_slug,t.requester,t.subject,t.created_at,
    coalesce(m.created_at,t.created_at) AS updated_at,coalesce(m.kind,'customer') AS state`;
const scoped = 't.company_slug=? AND t.user_id=?';
const clean = (value, limit) => typeof value === 'string' && value.trim().length <= limit ? value.trim() : '';
const invalid = res => res.status(400).json({ message: 'Confira os campos e o tamanho da mensagem.' });
const missing = res => res.status(404).json({ message: 'Chamado indisponível ou já resolvido.' });

async function inbox(db, slug, user) {
    const scope = [slug, user.id];
    const items = await db.all(`SELECT 'notice:'||id AS key, kind,title,body,created_at,NULL AS ticketId FROM support_notices
        WHERE company_slug IS NULL OR company_slug=?
        UNION ALL SELECT 'reply:'||m.id,'support',t.subject,
            CASE WHEN m.kind='closed' THEN 'Chamado resolvido.' ELSE m.body END,m.created_at,t.id
        FROM support_tickets t JOIN support_messages m ON m.ticket_id=t.id
        WHERE ${scoped} AND m.kind IN ('staff','closed') ORDER BY created_at DESC LIMIT 100`, [slug, ...scope]);
    if (String(user.role).toLowerCase() === 'admin') {
        const [invoice] = await db.all(`SELECT i.id,i.due_date FROM invoices i JOIN companies c ON c.slug=i.company_slug
            WHERE c.slug=? AND c.billing_configured=1 AND c.billing_status='active' AND i.paid_at IS NULL AND i.amount_cents>0
            ORDER BY i.due_date,i.id LIMIT 1`, [slug]);
        if (invoice) {
            const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
            const days = (Date.parse(invoice.due_date) - Date.parse(today)) / 86400000;
            if (days <= 5) {
                const phase = days < 0 ? 'late' : days === 0 ? 'today' : 'soon';
                items.unshift({ key: `invoice:${invoice.id}:${invoice.due_date}:${phase}`, kind: 'plan',
                    title: days < 0 ? 'Pagamento do plano em atraso' : days === 0 ? 'Seu plano vence hoje' : `Seu plano vence em ${days} ${days === 1 ? 'dia' : 'dias'}`,
                    body: 'Vencimento em ' + invoice.due_date.split('-').reverse().join('/') + '. Confira a cobrança em Meu plano.' });
            }
        }
    }
    if (!items.length) return [];
    const read = new Set((await db.all(`SELECT item FROM support_reads WHERE company_slug=? AND user_id=?
        AND item IN (${items.map(() => '?').join(',')})`, [...scope, ...items.map(item => item.key)])).map(row => row.item));
    return items.map(item => ({ ...item, read: read.has(item.key) }));
}

// The installation chooses the database and tenant, never the request body or URL.
async function tenantStore(profile) {
    const dir = path.dirname(profile);
    const file = path.resolve(dir, '..', '..', 'platform.sqlite');
    const db = await new Promise((resolve, reject) => {
        const connection = new sqlite3.Database(file, sqlite3.OPEN_READWRITE, error => error ? reject(error) : resolve(connection));
    });
    db.configure('busyTimeout', 3000);
    return { slug: path.basename(dir), close: () => db.close(),
        all: (sql, args) => new Promise((resolve, reject) => db.all(sql, args, (err, rows) => err ? reject(err) : resolve(rows))),
        run: (sql, args) => new Promise((resolve, reject) => db.run(sql, args, function (err) {
            if (err) reject(err); else resolve({ changes: this.changes, id: this.lastID });
        })) };
}

function supportRouter(ownerStore, profile = process.env.APP_PROFILE_PATH) {
    const router = express.Router();
    const owner = Boolean(ownerStore);
    router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
    const limit = rateLimit({ windowMs: 60000, limit: 20, keyGenerator: req => String(req.user?.id || 'owner'),
        message: { message: 'Muitas mensagens. Aguarde um minuto e tente novamente.' } });
    const handle = action => async (req, res) => {
        let db;
        try {
            db = ownerStore || (profile && await tenantStore(profile));
            if (!db || (!owner && !(await db.all('SELECT 1 FROM companies WHERE slug=?', [db.slug])).length)) {
                return res.status(503).json({ message: 'Esta empresa ainda não está vinculada ao suporte.' });
            }
            await action(req, res, db, owner ? [] : [db.slug, req.user.id]);
        } catch {
            res.status(503).json({ message: 'Suporte indisponível. Tente novamente em instantes.' });
        } finally {
            if (!owner) db?.close();
        }
    };
    const where = owner ? '1=1' : scoped;
    router.get('/tickets', handle(async (req, res, db, args) => {
        const tickets = await db.all(`SELECT ${fields} ${latest} WHERE ${where}
            ORDER BY state='closed', updated_at DESC, t.id DESC`, args);
        res.json({ tickets });
    }));
    router.get('/tickets/:id', handle(async (req, res, db, args) => {
        const [ticket] = await db.all(`SELECT ${fields},t.body ${latest} WHERE ${where} AND t.id=?`, [...args, req.params.id]);
        if (!ticket) return missing(res);
        const messages = await db.all('SELECT id,kind,body,created_at FROM support_messages WHERE ticket_id=? ORDER BY id', [ticket.id]);
        res.json({ ticket, messages });
    }));
    router.post('/tickets/:id/messages', limit, handle(async (req, res, db, args) => {
        const close = owner && req.body?.close === true;
        const body = close ? 'Chamado resolvido.' : clean(req.body?.body, 3000);
        if (!body) return invalid(res);
        const result = await db.run(`INSERT INTO support_messages(ticket_id,kind,body)
            SELECT t.id,?,? ${latest} WHERE ${where} AND t.id=? AND coalesce(m.kind,'')!='closed'`,
            [close ? 'closed' : owner ? 'staff' : 'customer', body, ...args, req.params.id]);
        if (!result.changes) return missing(res);
        res.status(201).json({ id: result.id });
    }));
    if (owner) {
        router.get('/pending', handle(async (req, res, db) => {
            const [row] = await db.all(`SELECT count(*) AS count ${latest} WHERE coalesce(m.kind,'customer')='customer'`);
            res.json(row);
        }));
        router.get('/notices', handle(async (req, res, db) => {
            res.json({ notices: await db.all('SELECT * FROM support_notices ORDER BY id DESC LIMIT 100') });
        }));
        router.post('/notices', limit, handle(async (req, res, db) => {
            const { kind, target } = req.body || {};
            const title = clean(req.body?.title, 100), body = clean(req.body?.body, 3000);
            if (!title || !body || !['update', 'team'].includes(kind) || typeof target !== 'string') return invalid(res);
            if (target !== '*' && !(await db.all('SELECT 1 FROM companies WHERE slug=?', [target])).length) return invalid(res);
            const result = await db.run('INSERT INTO support_notices(company_slug,kind,title,body) VALUES (?,?,?,?)',
                [target === '*' ? null : target, kind, title, body]);
            res.status(201).json({ id: result.id });
        }));
    } else {
        router.post('/tickets', limit, handle(async (req, res, db, args) => {
            const subject = clean(req.body?.subject, 100), body = clean(req.body?.body, 3000);
            if (!subject || !body) return invalid(res);
            const result = await db.run('INSERT INTO support_tickets(company_slug,user_id,requester,subject,body) VALUES (?,?,?,?,?)',
                [...args, req.user.name, subject, body]);
            res.status(201).json({ id: result.id });
        }));
        router.get('/inbox', handle(async (req, res, db) => res.json({ items: await inbox(db, db.slug, req.user) })));
        router.post('/read', handle(async (req, res, db, args) => {
            const keys = req.body?.keys;
            if (!Array.isArray(keys) || keys.length > 101) return invalid(res);
            const visible = (await inbox(db, db.slug, req.user)).filter(item => !item.read && keys.includes(item.key));
            if (visible.length) await db.run(`INSERT OR IGNORE INTO support_reads(company_slug,user_id,item)
                VALUES ${visible.map(() => '(?,?,?)').join(',')}`, visible.flatMap(item => [...args, item.key]));
            res.json({ ok: true });
        }));
    }
    return router;
}

module.exports = { migrateSupport, supportRouter };
