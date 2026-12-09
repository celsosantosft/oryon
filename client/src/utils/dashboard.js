export const productBarPercent = (count, total) => count > 0 && total > 0 ? Math.min(100, count / total * 100) : 0;

export function productDistribution(productCounts) {
    const totalPieces = productCounts.reduce((total, item) => total + item.count, 0);
    const products = [...productCounts]
        .sort((a, b) => b.count - a.count || String(a.product_type).localeCompare(String(b.product_type), 'pt-BR'))
        .map(item => ({ ...item, percentage: productBarPercent(item.count, totalPieces) }));
    return { totalPieces, products };
}

export const validDailyCapacity = value => Number.isSafeInteger(Number(value)) && Number(value) > 0;

export function productionPlan(orders, capacity, today) {
    const pending = orders.filter(order => order.status !== 'Pronto para Envio')
        .sort((a, b) => (a.delivery_date || '9999').localeCompare(b.delivery_date || '9999') || a.id - b.id);
    const missingGrades = pending.filter(order => !order.grade_known).length;
    const workload = pending.reduce((total, order) => total + order.pieces, 0);
    const readyPieces = orders.filter(order => order.status === 'Pronto para Envio').reduce((total, order) => total + order.pieces, 0);
    const canEstimate = validDailyCapacity(capacity) && missingGrades === 0;
    const estimate = pieces => {
        const day = new Date(`${today}T12:00:00Z`);
        day.setUTCDate(day.getUTCDate() + Math.max(0, Math.ceil(pieces / Number(capacity)) - 1));
        return Number.isFinite(day.getTime()) ? day.toISOString().slice(0, 10) : null;
    };
    let queued = 0;
    const riskIds = [];
    for (const order of pending) {
        queued += order.pieces;
        if (canEstimate && order.delivery_date >= today && estimate(queued) > order.delivery_date) riskIds.push(order.id);
    }
    return {
        workload, readyPieces, missingGrades, riskIds,
        capacityDays: canEstimate ? Math.ceil(workload / Number(capacity)) : null,
        completionDate: canEstimate ? estimate(workload) : null,
        readyPercent: productBarPercent(readyPieces, workload + readyPieces),
        gradesComplete: orders.every(order => order.grade_known)
    };
}
