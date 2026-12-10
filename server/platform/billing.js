const cycles = require('../../shared/billingCycles.json');
const validPeriod = period => typeof period === 'string' && /^(20[2-9]\d|2100)-(0[1-9]|1[0-2])$/.test(period);
const monthIndex = period => Number(period.slice(0, 4)) * 12 + Number(period.slice(5, 7)) - 1;
const cycleMonths = cycle => cycles.find(item => item.id === cycle)?.months || 1;

function validateCycle(body) {
    const billing_cycle = body.billing_cycle === undefined ? 'monthly' : body.billing_cycle;
    if (!cycles.some(cycle => cycle.id === billing_cycle)) throw new Error('Escolha cobrança mensal, trimestral ou anual.');
    const billing_start_period = body.billing_start_period || null;
    if ((billing_cycle !== 'monthly' && !billing_start_period) || (billing_start_period && !validPeriod(billing_start_period))) throw new Error('Informe o mês da primeira cobrança do ciclo.');
    return { billing_cycle, billing_start_period };
}

function isBillingPeriod(company, period) {
    if (!validPeriod(period)) return false;
    if (!company.billing_cycle || company.billing_cycle === 'monthly') return true;
    if (!validPeriod(company.billing_start_period)) return false;
    const months = monthIndex(period) - monthIndex(company.billing_start_period);
    return months >= 0 && months % cycleMonths(company.billing_cycle) === 0;
}

async function generateInvoice(store, company, period) {
    if (!isBillingPeriod(company, period)) return 0;
    const end = new Date(Date.UTC(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 1 + cycleMonths(company.billing_cycle), 1)).toISOString().slice(0, 7);
    // A single SQLite statement prevents overlapping invoices, including concurrent
    // requests and changes between monthly, quarterly and annual subscriptions.
    const result = await store.run(`INSERT OR IGNORE INTO invoices(company_slug,period,due_date,amount_cents,billing_cycle)
        SELECT ?,?,?,?,? WHERE NOT EXISTS (
            SELECT 1 FROM invoices WHERE company_slug=? AND period < ?
            AND strftime('%Y-%m', period || '-01', '+' || CASE billing_cycle WHEN 'quarterly' THEN 3 WHEN 'annual' THEN 12 ELSE 1 END || ' months') > ?
        )`, [company.slug, period, `${period}-${String(company.due_day).padStart(2, '0')}`, company.monthly_cents, company.billing_cycle || 'monthly', company.slug, end, period]);
    return result.changes;
}

module.exports = { validateCycle, validPeriod, isBillingPeriod, generateInvoice, cycleMonths };
