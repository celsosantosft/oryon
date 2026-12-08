const { ACTIVE_RECEIVABLE_FILTER_SQL } = require('./financeTransactions');
const DAY = 86400000;
const dateKey = date => date.toISOString().slice(0, 10);

function financialRange(start, end) {
    const parse = value => {
        if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN;
        const time = Date.parse(`${value}T12:00:00Z`);
        return Number.isFinite(time) && dateKey(new Date(time)) === value ? time : NaN;
    };
    const first = parse(start), last = parse(end);
    const days = (last - first) / DAY + 1;
    if (!Number.isInteger(days) || days < 1 || days > 366) {
        const error = new Error('Informe datas válidas em ordem, em um intervalo de até 366 dias.');
        error.status = 400;
        throw error;
    }
    return { start, end, days, previousStart: dateKey(new Date(first - days * DAY)), previousEnd: dateKey(new Date(first - DAY)) };
}

function salesQuery(effectiveTotal) {
    const creationDay = "CASE WHEN length(trim(orders.created_at)) = 10 THEN date(orders.created_at) ELSE date(orders.created_at, '-3 hours') END";
    return `WITH sales AS (
        SELECT ${creationDay} AS day,
            CAST(ROUND((${effectiveTotal}) * 100) AS INTEGER) AS sales_cents,
            CASE WHEN orders.cost_price > 0 THEN CAST(ROUND(orders.cost_price * 100) AS INTEGER) ELSE 0 END AS cost_cents,
            CASE WHEN orders.cost_price > 0 THEN 1 ELSE 0 END AS has_cost
        FROM orders
        WHERE orders.status NOT IN ('Cancelado', 'Arte Arquivada')
          AND (${creationDay}) BETWEEN ? AND ?
    ) SELECT day, COUNT(*) AS order_count, SUM(sales_cents) AS sales_cents,
        SUM(cost_cents) AS cost_cents, SUM(has_cost) AS cost_count
      FROM sales GROUP BY day ORDER BY day`;
}

const movementsQuery = `SELECT
    CASE WHEN t.status = 'Pago' THEN date(t.payment_date) ELSE date(t.due_date) END AS day,
    t.type, t.status, SUM(CAST(ROUND(t.amount * 100) AS INTEGER)) AS amount_cents
    FROM transactions t LEFT JOIN orders o ON o.id = t.order_id
    WHERE (t.status = 'Pago' OR (t.status = 'Pendente' AND t.type = 'Receita'))
      ${ACTIVE_RECEIVABLE_FILTER_SQL}
      AND CASE WHEN t.status = 'Pago' THEN date(t.payment_date) ELSE date(t.due_date) END BETWEEN ? AND ?
    GROUP BY day, t.type, t.status ORDER BY day`;

function financialOverview(range, sales, movements) {
    const summarize = (start, end) => {
        const rows = sales.filter(row => row.day >= start && row.day <= end);
        const money = movements.filter(row => row.day >= start && row.day <= end);
        const total = (list, field) => list.reduce((sum, row) => sum + row[field], 0);
        const orders = total(rows, 'order_count');
        const salesCents = total(rows, 'sales_cents');
        const costComplete = orders > 0 && total(rows, 'cost_count') === orders;
        const costCents = costComplete ? total(rows, 'cost_cents') : null;
        return {
            orders, sales: salesCents / 100,
            received: total(money.filter(row => row.status === 'Pago' && row.type === 'Receita'), 'amount_cents') / 100,
            pending: total(money.filter(row => row.status === 'Pendente' && row.type === 'Receita'), 'amount_cents') / 100,
            expenses: total(money.filter(row => row.status === 'Pago' && row.type === 'Despesa'), 'amount_cents') / 100,
            averageTicket: orders ? salesCents / 100 / orders : null,
            cost: costCents === null ? null : costCents / 100,
            grossMargin: costComplete && salesCents > 0 ? (salesCents - costCents) / salesCents * 100 : null,
            costCoverage: { known: total(rows, 'cost_count'), orders }
        };
    };
    const current = summarize(range.start, range.end);
    const previous = summarize(range.previousStart, range.previousEnd);
    const byDay = new Map(sales.map(row => [row.day, row]));
    const daily = Array.from({ length: range.days }, (_, index) => {
        const day = dateKey(new Date(Date.parse(`${range.start}T12:00:00Z`) + index * DAY));
        return { day, sales: (byDay.get(day)?.sales_cents || 0) / 100, orders: byDay.get(day)?.order_count || 0 };
    });
    return { range, current, previous, daily,
        salesChange: previous.sales > 0 ? (current.sales - previous.sales) / previous.sales * 100 : null };
}

module.exports = { financialRange, salesQuery, movementsQuery, financialOverview };
