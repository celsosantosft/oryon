import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMoney, pluralize } from './format.js';

test('formats BRL amounts and counts for Brazilian Portuguese', () => {
    assert.equal(formatMoney(11402).replace(/\s/g, ' '), 'R$ 11.402,00');
    assert.equal(formatMoney(-10.5).replace(/\s/g, ' '), '-R$ 10,50');
    assert.equal(formatMoney('0').replace(/\s/g, ' '), 'R$ 0,00');
    assert.equal(pluralize(0, 'Pedido'), '0 Pedidos');
    assert.equal(pluralize(1, 'Pedido'), '1 Pedido');
    assert.equal(pluralize(2, 'Pedido'), '2 Pedidos');
    assert.equal(pluralize(2, 'lançamento'), '2 lançamentos');
});
