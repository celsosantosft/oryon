// Contato comercial: preencher somente com o número confirmado pelo proprietário.
export const salesWhatsapp = '';

export const billingPeriods = {
  monthly: { label: 'mês', months: 1, basic: 59.90, smart: 89.90 },
  quarterly: { label: 'trimestre', months: 3, basic: 159.90, smart: 242.73 },
  yearly: { label: 'ano', months: 12, basic: 599.00, smart: 899.00 },
};

export const formatMoney = (value) => new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL',
}).format(value);

export function buildSalesMessage({ name, company, segment, plan, period }) {
  return `Olá! Quero conhecer o Tudo no Verde.\nNome: ${name}\nEmpresa: ${company}\nSegmento: ${segment}\nInteresse: ${plan || 'Conhecer o sistema'}\nPeríodo: ${period || 'A definir'}`;
}
