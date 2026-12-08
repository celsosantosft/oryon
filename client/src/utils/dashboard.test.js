import test from 'node:test';
import assert from 'node:assert/strict';
import { productBarPercent, productDistribution } from './dashboard.js';

test('production bars retain the exact proportion, including values below four percent', () => {
    assert.equal(productBarPercent(347, 347), 100);
    assert.ok(Math.abs(productBarPercent(22, 347) - 6.340057636887608) < .000001);
    assert.equal(productBarPercent(1, 347), 100 / 347);
    assert.equal(productBarPercent(0, 347), 0);
    assert.equal(productBarPercent(0, 0), 0);
    assert.equal(productBarPercent(5, 0), 0);
    assert.equal(productBarPercent(200, 100), 100);
});

test('distribution reconciles the piece total and shares, sorts descending and preserves related orders', () => {
    const source = [
        { product_type: 'Camisa', count: 1, order_ids: [12] },
        { product_type: 'Abadá', count: 99, order_ids: [12, 34] },
        { product_type: 'Boné', count: 0, order_ids: [56] },
    ];
    const { totalPieces, products } = productDistribution(source);
    assert.equal(totalPieces, 100);
    assert.deepEqual(products.map(p => [p.product_type, p.percentage]), [['Abadá', 99], ['Camisa', 1], ['Boné', 0]]);
    assert.equal(products.reduce((sum, p) => sum + p.percentage, 0), 100);
    assert.deepEqual(products[0].order_ids, [12, 34]);
    assert.equal(source[0].product_type, 'Camisa');
});

test('empty or zero-piece production does not invent quantities or percentages', () => {
    assert.deepEqual(productDistribution([]), { totalPieces: 0, products: [] });
    assert.equal(productDistribution([{ product_type: 'Camisa', count: 0 }]).products[0].percentage, 0);
});
