const test = require('node:test');
const assert = require('node:assert/strict');
const { createHmac } = require('node:crypto');
const { validSignature, isCredited } = require('../platform/mercadoPago');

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
