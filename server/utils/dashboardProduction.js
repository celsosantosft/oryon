// Rows use the same effective grades as the product distribution.
function summarizeProduction(rows) {
    const orders = new Map();
    for (const row of rows) {
        if (!orders.has(row.order_id)) orders.set(row.order_id, {
            id: row.order_id, tracking_code: row.tracking_code, client_name: row.client_name,
            status: row.status, delivery_date: row.delivery_date, pieces: 0, grade_known: true
        });
        const order = orders.get(row.order_id);
        order.pieces += row.pieces;
        order.grade_known = order.grade_known && row.pieces > 0;
    }
    const stages = new Map();
    for (const order of orders.values()) {
        if (!stages.has(order.status)) stages.set(order.status, { status: order.status, count: 0, pieces: 0, missing_grades: 0 });
        const stage = stages.get(order.status);
        stage.count += 1;
        stage.pieces += order.pieces;
        if (!order.grade_known) stage.missing_grades += 1;
    }
    return { orders: [...orders.values()], stages: [...stages.values()] };
}

module.exports = { summarizeProduction };
