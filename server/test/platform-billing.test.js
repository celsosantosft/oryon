const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const bcrypt = require('bcryptjs');
const { createStore } = require('../platform/store');
const { createPlatformRouter } = require('../platform/router');
const { validateSubscription } = require('../platform/profile');
const { isBillingPeriod, generateInvoice } = require('../platform/billing');

test('ciclos exigem mês inicial válido e respeitam virada do ano', () => {
    const base = { monthly_cents: 27000, due_day: 28 };
    assert.equal(validateSubscription(base).billing_cycle, 'monthly');
    for (const extra of [{ billing_cycle: 'weekly' }, { billing_cycle: 'annual' }, { billing_cycle: 'quarterly', billing_start_period: '2026-13' }, { billing_cycle: 'annual', billing_start_period: '2019-01' }]) assert.throws(() => validateSubscription({ ...base, ...extra }));
    const quarterly = { ...base, billing_cycle: 'quarterly', billing_start_period: '2026-11' };
    for (const period of ['2026-11', '2027-02', '2027-05', '2027-11']) assert.equal(isBillingPeriod(quarterly, period), true);
    for (const period of ['2026-08', '2026-12', '2027-01']) assert.equal(isBillingPeriod(quarterly, period), false);
    assert.equal(isBillingPeriod({ ...quarterly, billing_cycle: 'annual' }, '2027-11'), true);
    assert.equal(isBillingPeriod({ ...quarterly, billing_cycle: 'annual' }, '2027-02'), false);
});

test('API gera somente vencimentos de cada ciclo, mantém histórico e impede sobreposição', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-billing-'));
    const store = createStore(root);
    await store.ready;
    const runtime = { directory: slug => path.join(root, 'companies', slug), provision: async () => {} };
    const router = createPlatformRouter(store, runtime, { email: 'owner@example.com', passwordHash: await bcrypt.hash('owner-test-password', 4), secret: 'owner-test-secret-long-for-billing', hostnames: new Set() });
    const app = express(); app.use(express.json()); app.use('/api/platform', router);
    const server = app.listen(0, '127.0.0.1'); await new Promise(resolve => server.once('listening', resolve));
    t.after(async () => { await new Promise(resolve => server.close(resolve)); await store.close(); fs.rmSync(root, { recursive: true, force: true }); });
    let token;
    const call = async (url, method = 'GET', body) => {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/platform${url}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, data: await response.json() };
    };
    token = (await call('/session', 'POST', { email: 'owner@example.com', password: 'owner-test-password' })).data.token;
    for (const [slug, amount] of [['monthly', 10000], ['quarterly', 27000], ['annual', 100000]]) {
        await store.run("INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day,installation_mode,provisioned) VALUES(?,?,?,10000,28,'external',1)", [slug, `${slug}.example.com`, JSON.stringify({ brandName: slug, legalName: slug })]);
        assert.equal((await call(`/companies/${slug}/subscription`, 'PUT', { monthly_cents: amount, due_day: 28, billing_cycle: slug, billing_start_period: '2026-11' })).status, 200);
    }
    for (const [period, expected] of [['2026-10', 1], ['2026-11', 3], ['2026-11', 0], ['2026-12', 1], ['2027-02', 2], ['2027-11', 3]]) {
        const result = await call('/billing/generate-month', 'POST', { period });
        assert.equal(result.status, 200);
        assert.equal(result.data.generated, expected, period);
    }
    assert.equal((await call('/companies/quarterly/invoices', 'POST', { period: '2027-01' })).status, 400);
    assert.equal((await call('/companies/annual/subscription', 'PUT', { monthly_cents: 110000, due_day: 15 })).status, 200);
    let state = (await call('/companies')).data;
    const annual = state.companies.find(company => company.slug === 'annual');
    assert.equal(annual.billing_cycle, 'annual'); // older callers preserve the cycle
    assert.equal(annual.billing_start_period, '2026-11');
    assert.equal((await call('/companies/annual/subscription', 'PUT', { monthly_cents: 30000, due_day: 15, billing_cycle: 'quarterly', billing_start_period: '2027-01' })).status, 200);
    assert.equal((await call('/companies/annual/invoices', 'POST', { period: '2027-01' })).data.generated, 0); // already covered by annual invoice
    assert.equal((await call('/companies/quarterly/subscription', 'PUT', { monthly_cents: 10000, due_day: 28, billing_cycle: 'monthly' })).status, 200);
    assert.equal((await call('/companies/quarterly/invoices', 'POST', { period: '2027-03' })).data.generated, 0); // quarterly invoice covers February–April
    assert.equal((await call('/companies/quarterly/invoices', 'POST', { period: '2027-05' })).data.generated, 1);
    state = (await call('/companies')).data;
    const original = state.invoices.find(invoice => invoice.company_slug === 'annual' && invoice.period === '2026-11');
    assert.equal(original.amount_cents, 100000);
    assert.equal(original.billing_cycle, 'annual');
    assert.equal(original.due_date, '2026-11-28');
    const monthly = state.companies.find(company => company.slug === 'monthly');
    const concurrent = await Promise.all([generateInvoice(store, monthly, '2029-01'), generateInvoice(store, monthly, '2029-01')]);
    assert.equal(concurrent.reduce((a, b) => a + b), 1);
    const created = await call('/companies', 'POST', { slug: 'new', hostname: 'new.example.com', brandName: 'New', legalName: 'New LTDA', monthly_cents: 120000, due_day: 10, billing_cycle: 'annual', billing_start_period: '2027-01', admin: { name: 'Responsável', email: 'admin@new.example.com', password: 'test-company-password' } });
    assert.equal(created.status, 201);
    const added = (await call('/companies')).data.companies.find(company => company.slug === 'new');
    assert.equal(added.billing_cycle, 'annual');
    assert.equal(added.billing_start_period, '2027-01');
});
