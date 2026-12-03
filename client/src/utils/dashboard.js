export const productBarPercent = (count, maximum) => count > 0 ? Math.max(4, count / Math.max(1, maximum) * 100) : 0;
