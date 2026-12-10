const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { checkoutAvailable, validSignature, isCredited } = require('../platform/mercadoPago');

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
