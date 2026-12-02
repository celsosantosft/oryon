import billingCycles from '../../../shared/billingCycles.json' with { type: 'json' };
export { billingCycles };
export const billingCycle = value => billingCycles.find(cycle => cycle.id === value) || billingCycles[0];
export const planPrice = (plan, cycle) => Number.isSafeInteger(plan?.prices?.[cycle]) ? plan.prices[cycle] : null;
export function invoicePeriodLabel(invoice) {
    const start = invoice.period.split('-').reverse().join('/');
    const months = billingCycle(invoice.billing_cycle).months;
    if (months === 1) return start;
    const end = new Date(Date.UTC(Number(invoice.period.slice(0, 4)), Number(invoice.period.slice(5, 7)) + months - 2, 1)).toISOString().slice(0, 7).split('-').reverse().join('/');
    return `${start} a ${end}`;
}

export const money = cents => ((Number(cents) || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
export const dateLabel = date => date ? date.slice(0, 10).split('-').reverse().join('/') : '—';
export const paidDay = row => row.paid_date || (row.paid_at ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date(`${row.paid_at.replace(' ', 'T').replace(/Z$/, '')}Z`)) : '');
export const elapsedDays = (due, now = today()) => Math.max(0, Math.floor((Date.parse(`${now}T12:00:00Z`) - Date.parse(`${due}T12:00:00Z`)) / 86400000));
export const invoiceState = (invoice, now = today()) => invoice.paid_at ? 'paid' : invoice.due_date < now ? 'overdue' : 'pending';
export const contrastText = hex => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff';
    const [r, g, b] = hex.slice(1).match(/../g).map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    return r * .2126 + g * .7152 + b * .0722 > .179 ? '#0f172a' : '#ffffff';
};
export const companyLogo = company => {
    const value = company?.profile?.logoUrl;
    if (!value) return '';
    try { return new URL(value, `https://${company.hostname}`).href; } catch { return ''; }
};
export function companyState(company, invoices, now = today()) {
    if (company.status === 'suspended') return { label: 'Bloqueada', tone: 'neutral', key: 'suspended' };
    if (company.billing_status === 'cancelled') return { label: 'Cancelada', tone: 'danger', key: 'cancelled' };
    const overdue = invoices.filter(row => row.company_slug === company.slug && invoiceState(row, now) === 'overdue');
    if (overdue.length) return { label: `Atrasada há ${Math.max(...overdue.map(row => elapsedDays(row.due_date, now)))} dias`, tone: 'danger', key: 'overdue' };
    if (!company.billing_configured) return { label: 'Mensalidade não definida', tone: 'neutral', key: 'active' };
    if (company.billing_status === 'exempt') return { label: 'Isenta', tone: 'neutral', key: 'active' };
    if (company.billing_status === 'trial') return { label: 'Em teste', tone: 'info', key: 'active' };
    return { label: 'Em dia', tone: 'success', key: 'active' };
}
export function platformMetrics(companies, invoices, now = today()) {
    const month = now.slice(0, 7);
    const overdue = invoices.filter(row => invoiceState(row, now) === 'overdue');
    const current = invoices.filter(row => row.period === month);
    return {
        active: companies.filter(company => company.status === 'active' && company.provisioned).length,
        suspended: companies.filter(company => company.status === 'suspended').length,
        trial: companies.filter(company => company.billing_status === 'trial').length,
        mrr: companies.filter(company => company.status === 'active' && company.provisioned && company.billing_configured && company.billing_status === 'active').reduce((total, company) => total + company.monthly_cents / billingCycle(company.billing_cycle).months, 0),
        received: invoices.filter(row => row.paid_at && paidDay(row).startsWith(month)).reduce((total, row) => total + row.amount_cents, 0),
        compliance: current.length ? Math.round(current.filter(row => row.paid_at).length / current.length * 100) : null,
        debt: overdue.reduce((total, row) => total + row.amount_cents, 0),
        debtors: new Set(overdue.map(row => row.company_slug)).size,
        attention: invoices.filter(row => !row.paid_at && Date.parse(`${row.due_date}T12:00:00Z`) <= Date.parse(`${now}T12:00:00Z`) + 5 * 86400000).sort((a, b) => a.due_date.localeCompare(b.due_date))
    };
}
export const defaultBillingTemplate = 'Olá, {empresa}! A cobrança da assinatura do Oryon referente a {competencia}, no valor de {valor}, venceu/vence em {vencimento}. Chave Pix: {pix}. Se já realizou o pagamento, envie o comprovante para conferência. Obrigado!';
export function billingMessage(company, invoice, settings) {
    const values = { empresa: company.profile.brandName, competencia: invoicePeriodLabel(invoice), valor: money(invoice.amount_cents), vencimento: dateLabel(invoice.due_date), pix: settings.pixKey || 'solicite os dados de pagamento' };
    return (settings.billingTemplate || defaultBillingTemplate).replace(/\{(empresa|competencia|valor|vencimento|pix)\}/g, (_, key) => values[key]);
}
export function whatsappUrl(company, invoice, settings) {
    let number = String(company.profile.companyPhone || '').replace(/\D/g, '');
    if ([10, 11].includes(number.length)) number = `55${number}`;
    return /^\d{10,15}$/.test(number) ? `https://wa.me/${number}?text=${encodeURIComponent(billingMessage(company, invoice, settings))}` : '';
}
