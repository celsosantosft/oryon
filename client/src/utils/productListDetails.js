const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
const key = value => clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

export function productListDetails(product, fabricName, printingTypes) {
    const finishLabels = new Map();
    for (const type of printingTypes) {
        const normalized = key(type);
        if (normalized && !finishLabels.has(normalized)) finishLabels.set(normalized, clean(type));
    }

    const title = ` ${key(product.name)} `;
    const fabric = clean(fabricName);
    const category = clean(key(product.type_peca) ? product.type_peca : product.category).toLocaleLowerCase('pt-BR');
    const categoryLabel = category.charAt(0).toLocaleUpperCase('pt-BR') + category.slice(1);
    const collar = clean(product.type_gola);
    const fabricKey = key(fabric);
    const seen = new Set([fabricKey, ...finishLabels.keys()]);
    const structure = [categoryLabel, collar].filter(field => {
        const normalized = key(field);
        if (!normalized || seen.has(normalized) || title === ` ${normalized} `) return false;
        if (field === collar && title.includes(` ${normalized} `)) return false;
        seen.add(normalized);
        return true;
    });

    const mobileFabric = fabricKey && !title.includes(` ${fabricKey} `) && !finishLabels.has(fabricKey)
        ? fabric
        : '';
    return {
        structure: structure.join(' • '),
        metadata: [...structure, mobileFabric].filter(Boolean).join(' • '),
        finishes: [...finishLabels.values()]
    };
}
