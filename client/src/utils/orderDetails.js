import { normalizeGradeSize, sortGradeItems } from './cuttingGrouping.js';

const text = value => String(value ?? '').trim();
const normalized = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
export const hasShirtNumber = value => text(value) !== '' && text(value) !== '-';

export function submittedOrderItems(items = []) {
    return items.filter(item => text(item.size) || text(item.player_name) || hasShirtNumber(item.player_number));
}

export function submittedSizes(items) {
    return sortGradeItems([...new Set(items.map(item => normalizeGradeSize(item.size)).filter(Boolean))].map(tamanho => ({ tamanho }))).map(item => item.tamanho);
}

export function filterSubmittedItems(items, query, size) {
    const search = normalized(query);
    return items.map((item, index) => ({ item, sequence: index + 1 })).filter(({ item }) =>
        (!size || normalizeGradeSize(item.size) === size) &&
        (!search || normalized(item.player_name).includes(search) || normalized(item.player_number).includes(search))
    );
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
