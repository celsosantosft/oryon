const test = require('node:test');
const assert = require('node:assert/strict');
const sqlite3 = require('sqlite3');
const { financialRange, salesQuery, movementsQuery, financialOverview } = require('../utils/dashboardFinance');
const { requiredModules, moduleAccess } = require('../platform/moduleAccess');

test('financial periods are inclusive and compare equal days across month/year boundaries', () => {
    assert.deepEqual(financialRange('2027-01-01', '2027-01-02'), {
        start: '2027-01-01', end: '2027-01-02', days: 2, previousStart: '2026-12-30', previousEnd: '2026-12-31'
    });
    assert.equal(financialRange('2024-02-29', '2024-02-29').days, 1);
    for (const [start, end] of [['2026-02-29', '2026-03-01'], ['2026-12-02', '2026-12-01'], ['', '2026-12-01'], ['2020-01-01', '2026-12-01'], [[], {}]]) {
        assert.throws(() => financialRange(start, end), error => error.status === 400);
    }
});

test('financial endpoint requires its subscription module rather than dashboard alone', () => {
    assert.deepEqual(requiredModules('/api/dashboard/financial'), ['finance_dashboard']);
    let denied = false;
    moduleAccess(() => ({ subscription: { modules: { dashboard: true } } }))(
        { path: '/api/dashboard/financial', method: 'GET' },
        { set() {}, status(code) { assert.equal(code, 403); return this; }, json() { denied = true; } },
        () => assert.fail('financial data must not be available with dashboard alone')
    );
    assert.equal(denied, true);
});

test('sales, cash and receivables retain independent dates and cancellation rules using read-only queries', async t => {
    const db = new sqlite3.Database(':memory:');
    t.after(() => db.close());
    const exec = sql => new Promise((resolve, reject) => db.exec(sql, error => error ? reject(error) : resolve()));
    const all = sql => new Promise((resolve, reject) => db.all(sql, ['2026-12-06', '2026-12-09'], (error, rows) => error ? reject(error) : resolve(rows)));
    await exec(`CREATE TABLE orders (id INTEGER, created_at TEXT, status TEXT, total_price REAL, cost_price REAL);
        CREATE TABLE transactions (order_id INTEGER, type TEXT, status TEXT, amount REAL, payment_date TEXT, due_date TEXT);
        INSERT INTO orders VALUES
        (1, '2026-12-08 02:00:00', 'Costura Iniciada', 100, 60),
        (2, '2026-12-08 12:00:00', 'Entregue/Concluído', 200, 100),
        (3, '2026-12-08', 'Cancelado', 900, 300),
        (4, '2026-12-09', 'Arte Arquivada', 700, 200),
        (5, '2026-12-09', 'Corte Iniciado', 50, 0);
        INSERT INTO transactions VALUES
        (1, 'Receita', 'Pago', 75, '2026-12-08', '2026-12-01'),
        (3, 'Receita', 'Pago', 20, '2026-12-09', '2026-12-09'),
        (3, 'Receita', 'Pendente', 880, NULL, '2026-12-09'),
        (4, 'Receita', 'Pendente', 700, NULL, '2026-12-09'),
        (2, 'Receita', 'Pendente', 125, NULL, '2026-12-09'),
        (1, 'Receita', 'Pago', 999, NULL, '2026-12-08'),
        (NULL, 'Despesa', 'Pago', 30, '2026-12-09', '2026-12-09'),
        (NULL, 'Receita', 'Pago', 0.10, '2026-12-09', '2026-12-09'),
        (NULL, 'Receita', 'Pago', 0.20, '2026-12-09', '2026-12-09');`);
    const [sales, movements] = await Promise.all([all(salesQuery('orders.total_price')), all(movementsQuery)]);
    const report = financialOverview(financialRange('2026-12-08', '2026-12-09'), sales, movements);
    assert.equal(report.previous.sales, 100); // 02:00 UTC is the previous day in Fortaleza.
    assert.equal(report.current.sales, 250);
    assert.equal(report.current.received, 95.30); // Paid receipts survive cancellation; undated receipts are excluded; cents reconcile.
    assert.equal(report.current.pending, 125);
    assert.equal(report.current.expenses, 30);
    assert.equal(report.current.averageTicket, 125);
    assert.equal(report.current.cost, null);
    assert.equal(report.current.grossMargin, null);
    assert.equal(report.salesChange, 150);
    assert.equal(report.previous.grossMargin, 40);
    assert.equal(report.daily.length, 2);
    assert.equal(report.daily.reduce((sum, day) => sum + day.sales, 0), report.current.sales);
});

test('absence of orders or a previous sales base does not invent ticket, margin or growth', () => {
    const report = financialOverview(financialRange('2026-12-08', '2026-12-09'), [], []);
    assert.equal(report.current.sales, 0);
    assert.equal(report.current.averageTicket, null);
    assert.equal(report.current.grossMargin, null);
    assert.equal(report.salesChange, null);
    assert.deepEqual(report.daily.map(day => day.sales), [0, 0]);
});
