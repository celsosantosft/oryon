const text = value => String(value ?? '').trim();
const normalized = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export const hasShirtNumber = value => text(value) !== '' && text(value) !== '-';

const adultSizes = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XXG', 'XGG', 'EXG', 'G1', 'G2', 'G3'];
const childSizes = [2, 4, 6, 8, 10, 12, 14, 16].map(age => `${age} ANOS`);
const sizeOrder = [...adultSizes, ...childSizes];

export function normalizeOrderDetailSize(value) {
    const size = text(value).toUpperCase().replace(/\s+/g, ' ');
    const adult = size.replace(/\s/g, '');
    if (adultSizes.includes(adult)) return adult;
    const age = size.match(/^(2|4|6|8|10|12|14|16)(?:\s*ANOS?)?$/)?.[1];
    return age ? `${age} ANOS` : size;
}

function compareOrderDetailSizes(first, second) {
    const left = normalizeOrderDetailSize(first);
    const right = normalizeOrderDetailSize(second);
    if (!left || !right) return left ? -1 : right ? 1 : 0;
    const a = sizeOrder.indexOf(left);
    const b = sizeOrder.indexOf(right);
    if (a >= 0 || b >= 0) return (a < 0 ? sizeOrder.length : a) - (b < 0 ? sizeOrder.length : b);
    return left.localeCompare(right, 'pt-BR', { numeric: true, sensitivity: 'base' });
}

export function sortOrderDetailSizes(sizes) {
    return sizes.map(normalizeOrderDetailSize).filter(Boolean).sort(compareOrderDetailSizes);
}

export function orderDetailSizeGroup(size) {
    const normalizedSize = normalizeOrderDetailSize(size);
    return adultSizes.includes(normalizedSize) ? 'Adulto' : childSizes.includes(normalizedSize) ? 'Infantil' : 'Outros';
}

export function submittedOrderItems(items = []) {
    return items.filter(item => text(item.size) || text(item.player_name) || hasShirtNumber(item.player_number));
}

export function submittedSizes(items) {
    return sortOrderDetailSizes([...new Set(items.map(item => normalizeOrderDetailSize(item.size)).filter(Boolean))]);
}

export function filterSubmittedItems(items, query, size) {
    const search = normalized(query);
    return items.map((item, index) => ({ item, sequence: index + 1 })).filter(({ item }) =>
        (!size || normalizeOrderDetailSize(item.size) === normalizeOrderDetailSize(size)) &&
        (!search || normalized(item.player_name).includes(search) || normalized(item.player_number).includes(search))
    ).sort((first, second) => compareOrderDetailSizes(first.item.size, second.item.size) || first.sequence - second.sequence);
}

export function productDetailDescription(line, printingTypes = []) {
    const title = text(line.product_type);
    let remaining = text(line.production_label);
    for (const value of [title, line.fabric_type, ...printingTypes].map(text).filter(Boolean)) {
        const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        remaining = remaining.replace(new RegExp(escaped, 'gi'), ' ');
    }
    remaining = remaining.replace(/^[\s,•|\-–]+|[\s,•|\-–]+$/g, '').replace(/\s+/g, ' ');
    const parts = [remaining, line.fabric_type].map(text).filter(Boolean);
    return [...new Map(parts.filter(part => !normalized(title).includes(normalized(part))).map(part => [normalized(part), part])).values()].join(' • ');
}

export function productDetailQuantity(sizes = {}) {
    return Object.values(sizes).reduce((sum, value) => sum + (Number(value) || 0), 0);
}
