const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { checkoutAvailable, validSignature, isCredited } = require('../platform/mercadoPago');
const { installMercadoPagoSubscriptions, reconcile } = require('../platform/mercadoPagoSubscriptions');
const { createStore } = require('../platform/store');

test('Mercado Pago exige assinatura íntegra e crédito integral em reais', () => {
    const id = 'ORDABC12345';
    const ts = '1742505638683';
    const digest = createHmac('sha256', 'fixture').update(`id:${id.toLowerCase()};request-id:abc;ts:${ts};`).digest('hex');
    const signature = `ts=${ts},v1=${digest}`;
    assert.equal(validSignature('fixture', id, 'abc', signature), true);
    assert.equal(validSignature('fixture', id, 'other', signature), false);
    const rawDigest = createHmac('sha256', 'fixture').update(`id:${id};ts:${ts};`).digest('hex');
    assert.equal(validSignature('fixture', id, undefined, `ts=${ts},v1=${rawDigest}`), true);
    const order = { status: 'processed', status_detail: 'accredited', currency: 'BRL', total_paid_amount: '10.10' };
    assert.equal(isCredited(order, 1010), true);
    assert.equal(isCredited(order, 1000), false);
    assert.equal(isCredited({ ...order, status: 'processing' }, 1010), false);
    assert.equal(isCredited({ ...order, currency: 'USD' }, 1010), false);
});

test('Pix real fica disponível e oculta o Checkout Pro em teste', () => {
    const env = {
        APP_PROFILE_PATH: 'test-profile.json',
        MERCADO_PAGO_ACCESS_TOKEN: 'checkout-test',
        MERCADO_PAGO_WEBHOOK_SECRET: 'checkout-secret',
        MERCADO_PAGO_PIX_ACCESS_TOKEN: 'pix-token',
        MERCADO_PAGO_PIX_WEBHOOK_SECRET: 'pix-secret',
        MERCADO_PAGO_LIVE: '0',
        MERCADO_PAGO_PIX_LIVE: '0'
    };
    const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
    try {
        Object.assign(process.env, env);
        assert.equal(checkoutAvailable(), true);
        assert.equal(checkoutAvailable('pix'), true);
        process.env.MERCADO_PAGO_PIX_LIVE = '1';
        assert.equal(checkoutAvailable(), false);
        assert.equal(checkoutAvailable('pix'), true);
        delete process.env.MERCADO_PAGO_PIX_WEBHOOK_SECRET;
        assert.equal(checkoutAvailable(), true);
        assert.equal(checkoutAvailable('pix'), false);
    } finally {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    }
});

test('cartão recorrente baixa a fatura inicial e os ciclos seguintes da mesma empresa uma única vez', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'oryon-card-'));
    const store = createStore(root);
    t.after(async () => { await store.close(); await fs.rm(root, { recursive: true, force: true }); });
    await store.ready;
    for (const slug of ['company-one', 'company-two']) {
        await store.run(`INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day,billing_cycle,billing_start_period)
            VALUES(?,?,'{}',9990,23,'quarterly','2026-12')`, [slug, `${slug}.example.com`]);
    }
    const invoice = await store.run(`INSERT INTO invoices(company_slug,period,due_date,amount_cents,billing_cycle)
        VALUES ('company-one','2026-12','2026-12-23',9990,'quarterly')`);
    await store.run(`INSERT INTO mercado_pago_subscriptions(company_slug,live,invoice_id,request_key,provider_id,status)
        VALUES ('company-one',1,?,'reference','provider','authorized')`, [invoice.id]);
    const context = { slug: 'company-one', run: store.run, get: async (...args) => (await store.all(...args))[0] };
    const payment = { id: 300, status: 'approved', status_detail: 'accredited', live_mode: true, currency_id: 'BRL',
        transaction_amount: 99.90, payment_type_id: 'credit_card', date_approved: '2026-12-24T02:00:00Z' };
    const charge = { type: 'scheduled', status: 'processed', currency_id: 'BRL', transaction_amount: '99.90',
        external_reference: 'reference', preapproval_id: 'provider', debit_date: '2026-12-24T02:00:00Z',
        payment: { id: 300, status: 'approved', status_detail: 'accredited' } };
    assert.equal(await reconcile({ ...context, slug: 'company-two' }, charge, payment), false);
    assert.equal(await reconcile(context, charge, { ...payment, live_mode: false }), false);
    assert.equal(await reconcile(context, charge, { ...payment, transaction_amount: 100 }), false);
    assert.equal(await reconcile(context, charge, payment), true);
    assert.equal(await reconcile(context, charge, payment), true);
    const second = { ...charge, debit_date: '2027-03-23T18:00:00Z' };
    assert.equal(await reconcile(context, second, payment), false);
    assert.equal(await reconcile(context, { ...second, payment: { ...charge.payment, id: 301 } },
        { ...payment, id: 301, date_approved: '2027-03-23T18:00:00Z' }), true);
    const rows = await store.all('SELECT company_slug,period,paid_date,payment_method FROM invoices ORDER BY period');
    assert.deepEqual(rows, [
        { company_slug: 'company-one', period: '2026-12', paid_date: '2026-12-23', payment_method: 'card' },
        { company_slug: 'company-one', period: '2027-03', paid_date: '2027-03-23', payment_method: 'card' }
    ]);
});

test('a autorização usa o e-mail do pagador e permite corrigir uma rejeição do Mercado Pago', async t => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'oryon-card-email-'));
    const profilePath = path.join(root, 'companies', 'sample', 'profile.json');
    await fs.mkdir(path.dirname(profilePath), { recursive: true });
    await fs.writeFile(profilePath, JSON.stringify({ publicAppUrl: 'https://erp.example.com' }));
    const env = { APP_PROFILE_PATH: profilePath, MERCADO_PAGO_SUBSCRIPTIONS_ACCESS_TOKEN: 'fixture',
        MERCADO_PAGO_SUBSCRIPTIONS_WEBHOOK_SECRET: 'fixture', MERCADO_PAGO_SUBSCRIPTIONS_LIVE: '0' };
    const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
    Object.assign(process.env, env);
    const store = createStore(root);
    t.after(async () => {
        for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
        await store.close();
        await fs.rm(root, { recursive: true, force: true });
    });
    await store.ready;
    await store.run("INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day) VALUES ('sample','erp.example.com','{}',9990,23)");
    const period = new Date(Date.now() + 35 * 86400000).toISOString().slice(0, 7);
    await store.run('INSERT INTO invoices(company_slug,period,due_date,amount_cents) VALUES(?,?,?,9990)',
        ['sample', period, `${period}-23`]);
    const id = 'a'.repeat(32);
    const checkoutUrl = `https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=${id}`;
    const emails = [];
    t.mock.method(global, 'fetch', async (url, options) => {
        assert.equal(url, 'https://api.mercadopago.com/preapproval');
        const body = JSON.parse(options.body);
        emails.push(body.payer_email);
        if (body.payer_email === 'invalid-account@example.com') {
            return Response.json({ message: 'User bad request' }, { status: 400, headers: { 'x-request-id': 'test-id' } });
        }
        return Response.json({ id, external_reference: body.external_reference, status: 'pending', init_point: checkoutUrl });
    });
    const routes = new Map();
    installMercadoPagoSubscriptions({ post: (route, ...handlers) => routes.set(route, handlers.at(-1)) });
    const activate = routes.get('/api/my-plan/recurring-card');
    async function call(body) {
        const res = { code: 200, set() {}, status(code) { this.code = code; return this; }, json(value) { return { code: this.code, ...value }; } };
        return activate({ body: { period, ...body }, user: { email: 'erp-account@example.com' } }, res);
    }
    assert.equal((await call({})).code, 422);
    const rejection = await call({ payerEmail: 'invalid-account@example.com' });
    assert.equal(rejection.code, 422);
    assert.match(rejection.message, /Confira o e-mail/);
    assert.deepEqual(await call({ payerEmail: '  mercado-pago@example.com  ' }), { code: 200, checkoutUrl });
    assert.deepEqual(await call({}), { code: 200, checkoutUrl });
    assert.deepEqual(emails, ['invalid-account@example.com', 'mercado-pago@example.com']);
});
