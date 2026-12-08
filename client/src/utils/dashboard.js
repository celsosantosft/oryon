export const productBarPercent = (count, total) => count > 0 && total > 0 ? Math.min(100, count / total * 100) : 0;

export function productDistribution(productCounts) {
    const totalPieces = productCounts.reduce((total, item) => total + item.count, 0);
    const products = [...productCounts]
        .sort((a, b) => b.count - a.count || String(a.product_type).localeCompare(String(b.product_type), 'pt-BR'))
        .map(item => ({ ...item, percentage: productBarPercent(item.count, totalPieces) }));
    return { totalPieces, products };
}
