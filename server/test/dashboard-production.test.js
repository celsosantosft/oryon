const test = require('node:test');
const assert = require('node:assert/strict');
const { summarizeProduction } = require('../utils/dashboardProduction');

test('multi-product orders count once per stage and preserve the effective piece total', () => {
    const result = summarizeProduction([
        { order_id: 1, status: 'Corte Iniciado', pieces: 12, tracking_code: '#1', delivery_date: '2026-12-09' },
        { order_id: 1, status: 'Corte Iniciado', pieces: 8, tracking_code: '#1', delivery_date: '2026-12-09' },
        { order_id: 2, status: 'Corte Iniciado', pieces: 5 },
        { order_id: 3, status: 'Pronto para Envio', pieces: 3 },
    ]);
    assert.equal(result.orders.length, 3);
    assert.equal(result.orders[0].pieces, 20);
    assert.equal(result.orders[0].delivery_date, '2026-12-09');
    assert.deepEqual(result.stages, [
        { status: 'Corte Iniciado', count: 2, pieces: 25, missing_grades: 0 },
        { status: 'Pronto para Envio', count: 1, pieces: 3, missing_grades: 0 },
    ]);
});

test('a missing grade remains explicit even when another line has a quantity', () => {
    const result = summarizeProduction([
        { order_id: 1, status: 'Costura Iniciada', pieces: 10 },
        { order_id: 1, status: 'Costura Iniciada', pieces: 0 },
    ]);
    assert.equal(result.orders[0].grade_known, false);
    assert.equal(result.stages[0].missing_grades, 1);
    assert.deepEqual(summarizeProduction([]), { orders: [], stages: [] });
});

test('legacy stages remain in production totals without being silently reassigned', () => {
    const result = summarizeProduction([{ order_id: 10, status: 'Aguardando Aprovação', pieces: 9 }]);
    assert.equal(result.orders[0].status, 'Aguardando Aprovação');
    assert.deepEqual(result.stages, [{ status: 'Aguardando Aprovação', count: 1, pieces: 9, missing_grades: 0 }]);
});
