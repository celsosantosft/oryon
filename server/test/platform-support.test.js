const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const { supportRouter } = require('../platform/support');
const { createStore } = require('../platform/store');
const { createPlatformRouter } = require('../platform/router');
const jwt = require('jsonwebtoken');

test('suporte separa empresas, usuários, comunicados, respostas e cobrança', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'support-test-'));
    const store = createStore(root);
    await store.ready;
    const app = express();
    app.use(express.json());
    const config = { email: 'owner@example.test', secret: require('node:crypto').randomBytes(32), passwordHash: 'unused' };
    const token = jwt.sign({ email: config.email, scope: 'platform', version: 0 }, config.secret, { audience: 'oryon-platform', issuer: 'oryon-platform' });
    app.use('/owner', createPlatformRouter(store, {}, config));
    for (const slug of ['alpha', 'beta']) {
        await store.run("INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day) VALUES(?,?,'{}',10000,1)", [slug, slug + '.test']);
        const profile = path.join(root, 'companies', slug, 'profile.json');
        app.use('/' + slug + '/:user', (req, res, next) => {
            req.user = { name: 'Ana', role: req.params.user === '1' ? 'admin' : 'designer', id: Number(req.params.user) };
            next();
        }, supportRouter(null, profile));
    }
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(async () => {
        await new Promise(resolve => server.close(resolve));
        await store.close();
        fs.rmSync(root, { recursive: true, force: true });
    });
    const call = async (url, body, status = body ? 201 : 200, auth = token) => {
        const response = await fetch('http://127.0.0.1:' + server.address().port + '/' + url, {
            method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + auth, 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        const result = await response.json();
        assert.equal(response.status, status, url + ' ' + JSON.stringify(result));
        return result;
    };
    const owner = 'owner/support/';
    await call(owner + 'pending', undefined, 401, 'invalid');
    await call('alpha/1/tickets', { subject: ' ', body: 'Oi' }, 400);
    const { id } = await call('alpha/1/tickets', { subject: 'Ajuda', body: 'Oi', company_slug: 'beta' });
    const thread = 'tickets/' + id;
    assert.equal((await call(owner + 'pending')).count, 1);
    assert.equal((await call(owner + thread)).ticket.company_slug, 'alpha');
    for (const other of ['alpha/2/', 'beta/1/']) {
        assert.deepEqual((await call(other + 'tickets')).tickets, []);
        await call(other + thread, undefined, 404);
        await call(other + thread + '/messages', { body: 'test' }, 404);
    }
    await call(owner + thread + '/messages', { body: 'Olá' });
    assert.equal((await call(owner + 'pending')).count, 0);
    assert.equal((await call('alpha/1/inbox')).items[0].ticketId, id);
    await call('alpha/1/' + thread + '/messages', { body: 'Obrigado', close: true });
    assert.equal((await call(owner + 'pending')).count, 1);
    await call(owner + thread + '/messages', { close: true });
    await call('alpha/1/' + thread + '/messages', { body: 'test' }, 404);
    assert.equal((await call('alpha/1/' + thread)).ticket.state, 'closed');
    const notice = { title: 'Melhoria', body: 'Novas funções', kind: 'update', target: 'alpha' };
    await call(owner + 'notices', { ...notice, target: 'invalid' }, 400);
    await call(owner + 'notices', notice);
    await call(owner + 'notices', { ...notice, target: '*', kind: 'team' });
    assert.equal((await call('beta/1/inbox')).items.length, 1);
    assert.equal((await call('alpha/2/inbox')).items.length, 2);
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
    await store.run("INSERT INTO invoices(company_slug,period,due_date,amount_cents) VALUES ('alpha','2026-12',?,10000)", [today]);
    const items = (await call('alpha/1/inbox')).items;
    assert.equal(items.length, 5);
    assert.equal(items[0].title, 'Seu plano vence hoje');
    await call('alpha/1/read', { keys: items.map(item => item.key) }, 200);
    assert.ok((await call('alpha/1/inbox')).items.every(item => item.read));
    assert.ok((await call('alpha/2/inbox')).items.every(item => !item.read && item.kind !== 'plan'));
    await store.run("UPDATE invoices SET due_date=date(?,'+5 days')", [today]);
    assert.match((await call('alpha/1/inbox')).items[0].title, /5 dias/);
    await store.run("UPDATE invoices SET due_date=date(?,'-1 day')", [today]);
    assert.match((await call('alpha/1/inbox')).items[0].title, /atraso/);
    await store.run('UPDATE invoices SET paid_at=CURRENT_TIMESTAMP');
    assert.equal((await call('alpha/1/inbox')).items.length, 4);
});
