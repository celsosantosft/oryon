import test from 'node:test';
import assert from 'node:assert/strict';
import { productBarPercent, productDistribution, productionPlan, validDailyCapacity } from './dashboard.js';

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

test('planning prioritizes deadlines, excludes ready pieces from remaining work and flags future risk', () => {
    const orders = [
        { id: 1, status: 'Costura Iniciada', delivery_date: '2026-12-09', pieces: 100, grade_known: true },
        { id: 2, status: 'Corte Iniciado', delivery_date: '2026-12-08', pieces: 200, grade_known: true },
        { id: 3, status: 'Pronto para Envio', pieces: 100, grade_known: true },
    ];
    const plan = productionPlan(orders, 100, '2026-12-08');
    assert.equal(plan.workload, 300);
    assert.equal(plan.readyPercent, 25);
    assert.equal(plan.capacityDays, 3);
    assert.equal(plan.completionDate, '2026-12-10');
    assert.deepEqual(plan.riskIds, [2, 1]);
    assert.equal(orders[0].id, 1);
});

test('planning does not invent capacity or forecast incomplete grades', () => {
    const order = { id: 1, status: 'Corte Iniciado', delivery_date: '2026-12-08', pieces: 10, grade_known: false };
    assert.equal(productionPlan([order], 100, '2026-12-08').completionDate, null);
    assert.equal(productionPlan([order], 100, '2026-12-08').gradesComplete, false);
    assert.deepEqual(productionPlan([order], 100, '2026-12-08').riskIds, []);
    for (const value of ['', '0', '-2', '1.5', 'invalid', Infinity]) {
        assert.equal(validDailyCapacity(value), false);
        assert.equal(productionPlan([{ ...order, grade_known: true }], value, '2026-12-08').completionDate, null);
    }
    assert.equal(validDailyCapacity('100'), true);
});

test('forecast handles month boundaries, empty load and past-due orders separately', () => {
    const order = { id: 1, status: 'Corte Iniciado', delivery_date: '2026-12-01', pieces: 200, grade_known: true };
    const plan = productionPlan([order], 100, '2026-12-31');
    assert.equal(plan.completionDate, '2027-01-01');
    assert.deepEqual(plan.riskIds, []);
    assert.equal(productionPlan([], 100, '2026-12-08').capacityDays, 0);
    assert.equal(productionPlan([], 100, '2026-12-08').readyPercent, 0);
});
