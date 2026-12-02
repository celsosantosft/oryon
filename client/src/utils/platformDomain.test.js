import test from 'node:test';
import assert from 'node:assert/strict';
import { platformMetrics, companyState, invoiceState, elapsedDays, paidDay, contrastText, billingMessage, whatsappUrl, invoicePeriodLabel, billingCycle, planPrice } from './platformDomain.js';

test('indicadores distinguem MRR, recebimentos e empresas inadimplentes sem contar isenções ou valores não definidos', () => {
    const companies = [
        { slug: 'a', status: 'active', provisioned: 1, billing_status: 'active', billing_configured: 1, monthly_cents: 10000 },
        { slug: 'b', status: 'active', provisioned: 1, billing_status: 'exempt', billing_configured: 1, monthly_cents: 20000 },
        { slug: 'c', status: 'active', provisioned: 1, billing_status: 'active', billing_configured: 0, monthly_cents: 90000 }
    ];
    const invoices = [{ company_slug: 'a', period: '2026-11', due_date: '2026-11-10', amount_cents: 10000 }, { company_slug: 'a', period: '2026-10', due_date: '2026-10-10', amount_cents: 10000 }, { company_slug: 'b', period: '2026-11', due_date: '2026-11-15', amount_cents: 20000, paid_at: '2026-11-16 00:00:00', paid_date: '2026-11-15' }];
    const metrics = platformMetrics(companies, invoices, '2026-11-28');
    assert.equal(metrics.mrr, 10000); assert.equal(metrics.received, 20000); assert.equal(metrics.debt, 20000); assert.equal(metrics.debtors, 1); assert.equal(metrics.compliance, 50);
    assert.equal(companyState(companies[0], invoices, '2026-11-28').key, 'overdue');
    assert.equal(invoiceState(invoices[0], '2026-11-10'), 'pending');
    assert.equal(elapsedDays('2026-11-10', '2026-11-28'), 18);
});
test('mensagem e link do WhatsApp preservam os dados e só apontam para um telefone válido', () => {
    const company = { profile: { brandName: 'Empresa & Filhos', companyPhone: '(81) 99999-0000' } };
    const invoice = { period: '2026-11', due_date: '2026-11-10', amount_cents: 14990 };
    const message = billingMessage(company, invoice, { pixKey: 'pix@example.com' });
    assert.match(message, /Empresa & Filhos/); assert.match(message, /149,90/); assert.match(message, /pix@example.com/);
    assert.ok(whatsappUrl(company, invoice, {}).startsWith('https://wa.me/5581999990000?text='));
    assert.equal(whatsappUrl({ profile: { companyPhone: '', brandName: 'Empresa' } }, invoice, {}), '');
    assert.equal(contrastText('#ffffff'), '#0f172a'); assert.equal(contrastText('#0056B3'), '#ffffff');
});
test('pagamento antigo em UTC é classificado pelo dia financeiro de Fortaleza', () => {
    assert.equal(paidDay({ paid_at: '2026-12-01 01:00:00' }), '2026-11-30');
    assert.equal(paidDay({ paid_at: '2026-12-01 01:00:00', paid_date: '2026-12-01' }), '2026-12-01');
});

test('MRR normaliza trimestral/anual; cobrança e mensagem mantêm o valor total e a cobertura', () => {
    const company = { status: 'active', provisioned: 1, billing_status: 'active', billing_configured: 1 };
    const metrics = platformMetrics([{ ...company, billing_cycle: 'monthly', monthly_cents: 10000 }, { ...company, billing_cycle: 'quarterly', monthly_cents: 27000 }, { ...company, billing_cycle: 'annual', monthly_cents: 120000 }], [], '2026-11-01');
    assert.equal(metrics.mrr, 29000);
    assert.equal(invoicePeriodLabel({ period: '2026-11', billing_cycle: 'quarterly' }), '11/2026 a 01/2027');
    assert.equal(invoicePeriodLabel({ period: '2026-11', billing_cycle: 'annual' }), '11/2026 a 10/2027');
    assert.equal(invoicePeriodLabel({ period: '2026-11' }), '11/2026');
    assert.equal(billingCycle('annual').suffix, '/ano');
    const message = billingMessage({ profile: { brandName: 'Empresa' } }, { period: '2026-11', billing_cycle: 'quarterly', amount_cents: 27000, due_date: '2026-11-10' }, {});
    assert.match(message, /11\/2026 a 01\/2027/);
    assert.match(message, /270,00/);
});

test('preços do catálogo distinguem valor zero de preço não definido', () => {
    const plan = { prices: { monthly: 0, quarterly: 27000, annual: null } };
    assert.equal(planPrice(plan, 'monthly'), 0);
    assert.equal(planPrice(plan, 'quarterly'), 27000);
    assert.equal(planPrice(plan, 'annual'), null);
    assert.equal(planPrice({ prices: {} }, 'monthly'), null);
    assert.equal(planPrice(undefined, 'monthly'), null);
});
