const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const bcrypt = require('bcryptjs');
const { createStore } = require('../platform/store');
const { createPlatformRouter } = require('../platform/router');
const { catalog, validatePlan, validatePrices, assignment, upgradeOptions } = require('../platform/plans');
const { moduleAccess, requiredModules } = require('../platform/moduleAccess');

test('oferece upgrade somente com preço no ciclo atual e mais recursos', () => {
    const current = {
        plan_id: 1,
        billing_status: 'active',
        billing_cycle: 'monthly',
        plan_modules: JSON.stringify({ orders: true, fiscal: true }),
        module_overrides: JSON.stringify({ clients: true }),
    };
    const plan = (id, name, modules, prices) => ({
        id, name, modules: JSON.stringify(modules), prices: JSON.stringify(prices),
    });
    const plans = [
        plan(1, 'Atual', { orders: true }, { monthly: 9000 }),
        plan(2, 'Pro', { orders: true, clients: true, reports: true }, { monthly: 15000 }),
        plan(3, 'Sem Clientes', { orders: true, reports: true }, { monthly: 12000 }),
        plan(4, 'Outro ciclo', { orders: true, clients: true, reports: true }, { annual: 100000 }),
        plan(5, 'Mesmos recursos', { orders: true, clients: true }, { monthly: 10000 }),
    ];
    assert.deepEqual(upgradeOptions(current, plans), [
        { id: 2, name: 'Pro', priceCents: 15000, added: ['Relatórios de pedidos'] },
    ]);
    assert.deepEqual(upgradeOptions({ ...current, billing_status: 'cancelled' }, plans), []);
});

test('valida recursos e bloqueia rotas por módulo, preservando dependências de leitura', () => {
    assert.throws(() => validatePlan({ name: 'Básico', modules: { unknown: true } }));
    assert.throws(() => validatePlan({ name: 'Básico', modules: { orders: 'true' } }));
    for (const prices of [null, [], { weekly: 100 }, { monthly: -1 }, { annual: 1.5 }, { quarterly: '27000' }, { annual: 100000001 }]) assert.throws(() => validatePrices(prices));
    assert.deepEqual(validatePrices({ monthly: 0, annual: null }), { monthly: 0, quarterly: null, annual: null });
    assert.equal(validatePlan({ name: 'Básico', modules: { orders: true } }).modules.whatsapp, false);
    assert.deepEqual(requiredModules('/api/api/WhAtSaPp/connect', 'POST'), ['whatsapp']);
    assert.deepEqual(requiredModules('/api/%77hatsapp/connect', 'POST'), ['whatsapp']);
    assert.deepEqual(requiredModules('/api/platform/plans', 'POST'), []);
    assert.deepEqual(requiredModules('/api/fiscal/documents/1/emit', 'POST'), ['fiscal']);
    function blocked(url, method, modules) {
        let denied = false, passed = false;
        moduleAccess(() => ({ subscription: { modules } }))({ path: url, method }, { set() {}, status(code) { assert.equal(code, 403); return this; }, json(body) { assert.equal(body.code, 'MODULE_NOT_INCLUDED'); denied = true; } }, () => { passed = true; });
        assert.notEqual(denied, passed);
        return denied;
    }
    for (const url of ['/api/api/whatsapp/connect', '/api/whatsapp/webhook', '/api/api/users', '/api/corte/pedidos', '/api/api/finance/dre', '/api/api/quotes/1/convert', '/api/api/tracking/portal/abc', '/api/share/portal/abc']) assert.equal(blocked(url, 'POST', { orders: true }), true, url);
    assert.equal(blocked('/api/api/products', 'GET', { orders: true }), false);
    assert.equal(blocked('/api/api/products', 'POST', { orders: true }), true);
    assert.equal(blocked('/api/api/clients', 'POST', { orders: true }), false); // quick creation in the order form
    assert.equal(blocked('/api/api/clients/1', 'DELETE', { orders: true }), true);
    assert.equal(blocked('/api/api/orders', 'GET', { production: true }), false);
    assert.equal(blocked('/api/api/orders', 'POST', { production: true }), true);
    assert.equal(blocked('/api/api/orders/1/status', 'POST', { production: true }), false);
    assert.equal(blocked('/api/api/whatsapp/status', 'GET', null), true);
    assert.equal(blocked('/api/fiscal/documents', 'GET', { finance_dashboard: true }), true);
    assert.equal(blocked('/api/fiscal/documents/1/emit', 'POST', { finance_transactions: true }), false);
});

test('planos propagam para empresas, exceções prevalecem e personalização/reimportação preservam regras', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-plans-'));
    const store = createStore(root);
    const runtime = { directory: slug => path.join(root, 'companies', slug) };
    await store.ready;
    const router = createPlatformRouter(store, runtime, { email: 'owner@example.com', passwordHash: await bcrypt.hash('owner-test-password', 4), secret: 'owner-test-secret-long-for-plans', hostnames: new Set(['owner.example.com']) });
    const app = express(); app.use(express.json()); app.use('/api/platform', router);
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    t.after(async () => { await new Promise(resolve => server.close(resolve)); await store.close(); fs.rmSync(root, { recursive: true, force: true }); });
    let token;
    async function call(url, method = 'GET', body) {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/platform${url}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, data: await response.json() };
    }
    assert.equal((await call('/plans', 'POST', { name: 'Básico', modules: {} })).status, 401);
    token = (await call('/session', 'POST', { email: 'owner@example.com', password: 'owner-test-password' })).data.token;
    const created = await call('/plans', 'POST', { name: 'Básico', description: 'Vendas', modules: { dashboard: true, orders: true }, prices: { monthly: 9900, quarterly: 27000, annual: 99000 } });
    assert.equal(created.status, 201);
    const id = created.data.id;
    for (const slug of ['alpha', 'beta']) await store.run("INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day,installation_mode,provisioned) VALUES(?,?,?,9900,10,'external',1)", [slug, `${slug}.example.com`, JSON.stringify({ brandName: slug, systemName: slug, logoUrl: '/logo.png', primaryColor: '#123456' })]);
    assert.equal((await assignment(store, {})).subscription.modules.whatsapp, true);
    assert.equal((await call('/companies/alpha/access', 'PUT', { plan_id: 999, module_overrides: {} })).status, 400);
    assert.equal((await call('/companies/alpha/access', 'PUT', { plan_id: id, module_overrides: { orders: 'false' } })).status, 400);
    assert.equal((await call('/companies/alpha/access', 'PUT', { plan_id: id, module_overrides: { orders: false, whatsapp: true } })).status, 200);
    assert.equal((await call('/companies/beta/access', 'PUT', { plan_id: id, module_overrides: {} })).status, 200);
    assert.equal((await call(`/plans/${id}`, 'PUT', { name: 'Básico atualizado', modules: { orders: true, clients: true, whatsapp: false } })).status, 200);
    let state = (await call('/companies')).data;
    const alpha = state.companies.find(company => company.slug === 'alpha');
    const beta = state.companies.find(company => company.slug === 'beta');
    assert.equal(alpha.profile.subscription.planName, 'Básico atualizado');
    assert.equal(alpha.profile.subscription.modules.orders, false);
    assert.equal(alpha.profile.subscription.modules.clients, true);
    assert.equal(alpha.profile.subscription.modules.whatsapp, true);
    assert.equal(beta.profile.subscription.modules.orders, true);
    assert.equal(beta.profile.subscription.modules.whatsapp, false);
    assert.equal(alpha.monthly_cents, 9900);
    assert.equal(alpha.due_day, 10);
    assert.deepEqual(state.plans[0].prices, { monthly: 9900, quarterly: 27000, annual: 99000 }); // legacy updates preserve prices
    await store.run("INSERT INTO invoices(company_slug,period,due_date,amount_cents) VALUES('alpha','2026-11','2026-11-10',9900)");
    assert.equal((await call(`/plans/${id}`, 'PUT', { ...state.plans[0], prices: { monthly: 19900, quarterly: null, annual: 0 } })).status, 200);
    const repriced = (await call('/companies')).data;
    assert.deepEqual(repriced.plans[0].prices, { monthly: 19900, quarterly: null, annual: 0 });
    assert.equal(repriced.companies.find(company => company.slug === 'alpha').monthly_cents, 9900);
    assert.equal(repriced.invoices[0].amount_cents, 9900);
    assert.equal((await call('/companies/alpha/branding', 'PATCH', { primaryColor: '#047857', secondaryColor: '#123456', themeMode: 'light', systemName: 'Alpha' })).status, 200);
    const disk = JSON.parse(fs.readFileSync(path.join(root, 'companies/alpha/profile.json'), 'utf8'));
    assert.deepEqual(disk.subscription, alpha.profile.subscription);
    assert.equal(disk.logoUrl, '/logo.png');
    assert.equal((await call('/companies/alpha/access', 'PUT', { plan_id: id, module_overrides: {} })).status, 200);
    state = (await call('/companies')).data;
    assert.equal(state.companies.find(company => company.slug === 'alpha').profile.subscription.modules.orders, true);
    assert.equal((await call('/companies/alpha/access', 'PUT', { plan_id: null, module_overrides: { whatsapp: false } })).status, 200);
    state = (await call('/companies')).data;
    const custom = state.companies.find(company => company.slug === 'alpha');
    assert.equal(custom.profile.subscription.planName, '');
    for (const module of catalog) assert.equal(custom.profile.subscription.modules[module.id], module.id !== 'whatsapp');
});
