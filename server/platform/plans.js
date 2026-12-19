const catalog = require('../../shared/modules.json');
const { persistProfile } = require('./profile');
const ids = new Set(catalog.map(module => module.id));
const billingCycles = require('../../shared/billingCycles.json');

function validatePrices(prices) {
    if (!prices || typeof prices !== 'object' || Array.isArray(prices)) throw new Error('Informe os preços por periodicidade.');
    if (Object.entries(prices).some(([cycle, cents]) => !billingCycles.some(item => item.id === cycle) || (cents !== null && (!Number.isSafeInteger(cents) || cents < 0 || cents > 100000000)))) throw new Error('Preço inválido. Use valores em centavos entre zero e R$ 1.000.000.');
    return Object.fromEntries(billingCycles.map(cycle => [cycle.id, prices[cycle.id] ?? null]));
}

function validateModules(value, partial = false) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Selecione os recursos do plano.');
    if (Object.entries(value).some(([id, allowed]) => !ids.has(id) || typeof allowed !== 'boolean')) throw new Error('Recurso ou permissão inválida.');
    return partial ? { ...value } : Object.fromEntries(catalog.map(module => [module.id, value[module.id] === true]));
}

function validatePlan(body) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!name || name.length > 80 || description.length > 500) throw new Error('Informe um nome de até 80 caracteres e uma descrição de até 500.');
    return { name, description, modules: validateModules(body.modules), prices: body.prices === undefined ? undefined : validatePrices(body.prices) };
}

async function assignment(store, body, current = {}) {
    const plan_id = body.plan_id === undefined ? current.plan_id ?? null : body.plan_id;
    if (plan_id !== null && (!Number.isSafeInteger(plan_id) || plan_id < 1)) throw new Error('Plano inválido.');
    const [plan] = plan_id === null ? [] : await store.all('SELECT * FROM plans WHERE id=?', [plan_id]);
    if (plan_id !== null && !plan) throw new Error('Plano não encontrado.');
    const module_overrides = body.module_overrides === undefined ? JSON.parse(current.module_overrides || '{}') : validateModules(body.module_overrides, true);
    const base = plan ? validateModules(JSON.parse(plan.modules)) : Object.fromEntries(catalog.map(module => [module.id, true]));
    return { plan_id, module_overrides, subscription: { planId: plan_id, planName: plan?.name || '', modules: { ...base, ...module_overrides } } };
}

async function syncCompanyPlan(store, runtime, slug) {
    const [company] = await store.all('SELECT * FROM companies WHERE slug=?', [slug]);
    const { subscription } = await assignment(store, {}, company);
    const profile = { ...JSON.parse(company.profile), subscription };
    await persistProfile(store, runtime, slug, company.profile, profile);
    return subscription;
}

function upgradeOptions(current, plans) {
    if (!current.plan_id || current.billing_status !== 'active') return [];
    const modules = { ...JSON.parse(current.plan_modules), ...JSON.parse(current.module_overrides || '{}') };
    const comparable = catalog.filter(module => module.id !== 'fiscal');
    return plans.flatMap(plan => {
        if (plan.id === current.plan_id) return [];
        const priceCents = JSON.parse(plan.prices)[current.billing_cycle];
        if (!Number.isSafeInteger(priceCents) || priceCents <= 0) return [];
        const offered = JSON.parse(plan.modules);
        if (comparable.some(({ id }) => modules[id] && !offered[id])) return [];
        const added = comparable.filter(({ id }) => offered[id] && !modules[id]).map(({ name }) => name);
        return added.length ? [{ id: plan.id, name: plan.name, priceCents, added }] : [];
    }).sort((left, right) => left.priceCents - right.priceCents || left.id - right.id);
}

module.exports = { upgradeOptions, catalog, validateModules, validatePlan, validatePrices, assignment, syncCompanyPlan };
