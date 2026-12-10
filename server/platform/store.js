const sqlite3 = require('sqlite3');
const path = require('path');
const fs = require('fs');

function createStore(root) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    const db = new sqlite3.Database(path.join(root, 'platform.sqlite'));
    const run = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function (err) {
        if (err) reject(err); else resolve({ id: this.lastID, changes: this.changes });
    }));
    const all = (sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows)));
    const ready = run(`CREATE TABLE IF NOT EXISTS companies (
        slug TEXT PRIMARY KEY, hostname TEXT NOT NULL UNIQUE, profile TEXT NOT NULL,
        monthly_cents INTEGER NOT NULL, due_day INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active', provisioned INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`).then(() => run(`CREATE TABLE IF NOT EXISTS invoices (
        id INTEGER PRIMARY KEY, company_slug TEXT NOT NULL, period TEXT NOT NULL,
        due_date TEXT NOT NULL, amount_cents INTEGER NOT NULL,
        paid_at TEXT, paid_by TEXT, UNIQUE(company_slug, period)
    )`)).then(() => run(`CREATE TABLE IF NOT EXISTS audit (
        id INTEGER PRIMARY KEY, actor TEXT NOT NULL, action TEXT NOT NULL,
        company_slug TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`)).then(() => run(`CREATE TABLE IF NOT EXISTS owner_credentials (
        id INTEGER PRIMARY KEY CHECK(id=1), password_hash TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0, must_change INTEGER NOT NULL DEFAULT 0
    )`)).then(async () => {
        const columns = await all('PRAGMA table_info(companies)');
        if (!columns.some(column => column.name === 'installation_mode')) await run("ALTER TABLE companies ADD COLUMN installation_mode TEXT NOT NULL DEFAULT 'managed'");
        if (!columns.some(column => column.name === 'billing_configured')) await run('ALTER TABLE companies ADD COLUMN billing_configured INTEGER NOT NULL DEFAULT 1');
        for (const [name, definition] of Object.entries({ billing_status: "TEXT NOT NULL DEFAULT 'active'", grace_days: 'INTEGER NOT NULL DEFAULT 0', notes: "TEXT NOT NULL DEFAULT ''", billing_cycle: "TEXT NOT NULL DEFAULT 'monthly'", billing_start_period: 'TEXT' })) {
            if (!columns.some(column => column.name === name)) await run(`ALTER TABLE companies ADD COLUMN ${name} ${definition}`);
        }
        const invoiceColumns = await all('PRAGMA table_info(invoices)');
        for (const [name, definition] of Object.entries({ paid_date: 'TEXT', payment_method: 'TEXT', note: "TEXT NOT NULL DEFAULT ''", billing_cycle: "TEXT NOT NULL DEFAULT 'monthly'" })) {
            if (!invoiceColumns.some(column => column.name === name)) await run(`ALTER TABLE invoices ADD COLUMN ${name} ${definition}`);
        }
        await run("CREATE TABLE IF NOT EXISTS platform_settings (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL DEFAULT '{}')");
        await run(`CREATE TABLE IF NOT EXISTS mercado_pago_orders (
            invoice_id INTEGER NOT NULL, live INTEGER NOT NULL, request_key TEXT NOT NULL UNIQUE,
            order_id TEXT UNIQUE, PRIMARY KEY (invoice_id, live)
        )`);
        const paymentColumns = await all('PRAGMA table_info(mercado_pago_orders)');
        if (!paymentColumns.some(column => column.name === 'method')) {
            await run("ALTER TABLE mercado_pago_orders ADD COLUMN method TEXT NOT NULL DEFAULT 'checkout'");
        }
        await run(`CREATE TABLE IF NOT EXISTS mercado_pago_subscriptions (
            company_slug TEXT NOT NULL, live INTEGER NOT NULL, invoice_id INTEGER NOT NULL,
            request_key TEXT PRIMARY KEY, provider_id TEXT UNIQUE,
            checkout_url TEXT, status TEXT NOT NULL DEFAULT 'pending'
        )`);
        await run(`CREATE UNIQUE INDEX IF NOT EXISTS mercado_pago_subscriptions_active
            ON mercado_pago_subscriptions(company_slug,live) WHERE status IN ('pending','authorized','paused')`);
        await run("CREATE TABLE IF NOT EXISTS plans (id INTEGER PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', modules TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");
        const planColumns = await all('PRAGMA table_info(plans)');
        if (!planColumns.some(column => column.name === 'prices')) await run("ALTER TABLE plans ADD COLUMN prices TEXT NOT NULL DEFAULT '{}'");
        if (!columns.some(column => column.name === 'plan_id')) await run('ALTER TABLE companies ADD COLUMN plan_id INTEGER REFERENCES plans(id)');
        if (!columns.some(column => column.name === 'module_overrides')) await run("ALTER TABLE companies ADD COLUMN module_overrides TEXT NOT NULL DEFAULT '{}'");
    });
    return { root, ready, run, all, close: () => new Promise((resolve, reject) => db.close(err => err ? reject(err) : resolve())) };
}
module.exports = { createStore };
