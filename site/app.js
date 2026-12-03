import { salesWhatsapp, billingPeriods, formatMoney, buildSalesMessage } from './config.js';

// One small, consistent SVG family. These are interface icons, not product artwork.
const paths = {
  check: '<path d="m5 12 4 4L19 6"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  dashboard: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  wallet: '<path d="M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v11H6a3 3 0 0 1-3-3V6"/><path d="M20 12h-5v4h5M17 14h.01"/>',
  clipboard: '<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6M9 16h6"/>',
  bag: '<path d="M5 7h14l1 14H4L5 7Z"/><path d="M9 9V6a3 3 0 0 1 6 0v3"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M21 21v-3a6 6 0 0 0-3-5"/>',
  chart: '<path d="M4 3v17h17M8 15v-4M13 15V7M18 15V4"/>',
  settings: '<path d="m9 3-.8 2.4-2.4.5-1.5 2.6.8 2.4-1.6 1.9 1.5 2.6 2.5.5L9 19h3l1.2-2.1 2.4-.5 1.5-2.6-.8-2.4 1.6-1.9-1.5-2.6-2.5-.5L12 3H9Z"/><circle cx="10.5" cy="11" r="3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 11h18M8 15h2M14 15h2"/>',
  shield: '<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
  shirt: '<path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z"/>',
  spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
  message: '<path d="M21 11a9 9 0 0 1-9 9H4l-2 2V11a9 9 0 0 1 19 0Z"/><path d="M7 10h10M7 14h6"/>',
};

function renderIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((element) => {
    element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[element.dataset.icon] || paths.check}</svg>`;
  });
}
renderIcons();

const menuButton = document.querySelector('.menu-button');
const nav = document.querySelector('#main-nav');
function closeMenu() {
  nav.classList.remove('is-open');
  menuButton.setAttribute('aria-expanded', 'false');
  menuButton.setAttribute('aria-label', 'Abrir menu');
}
menuButton.addEventListener('click', () => {
  const open = menuButton.getAttribute('aria-expanded') !== 'true';
  nav.classList.toggle('is-open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
});
nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menuButton.getAttribute('aria-expanded') === 'true') {
    closeMenu();
    menuButton.focus();
  }
});
document.addEventListener('click', (event) => {
  if (!event.target.closest('.site-header')) closeMenu();
});

const sheet = (title, body, foot) => `<div class="example-sheet"><div class="example-heading"><span>${title}</span><span>Minha confecção</span></div>${body}<span class="example-foot">${foot}</span></div>`;
const row = (label, value, tone = '') => `<div class="example-line"><span>${label}</span><span class="example-pill ${tone}">${value}</span></div>`;
const features = {
  finance: {
    title: 'Saiba o que entra,<br>o que sai e o que fica.',
    description: 'Acompanhe receitas, despesas e o resultado da empresa. Troque as contas de cabeça por uma visão organizada do seu financeiro.',
    benefits: ['Contas a pagar e a receber', 'Fluxo de caixa e lançamentos', 'Relatórios para acompanhar os resultados'],
    demo: sheet('Seu financeiro em dia', '<div class="example-total"><span>Resultado do período</span><strong>R$ 11.630,00</strong></div><div class="example-line"><span><i data-icon="wallet"></i>Recebimentos</span><strong>R$ 28.450,00</strong></div><div class="example-line"><span><i data-icon="clipboard"></i>Despesas</span><strong>R$ 16.820,00</strong></div>', 'Clareza para decidir o próximo passo.'),
  },
  orders: {
    title: 'Cada encomenda.<br>Cada detalhe. Tudo junto.',
    description: 'Centralize orçamentos e pedidos, consulte os dados dos clientes e acompanhe os detalhes de cada encomenda sem depender de informações espalhadas.',
    benefits: ['Orçamentos com itens e valores', 'Acompanhamento dos pedidos', 'Cadastro de clientes e produtos'],
    demo: sheet('Pedidos da confecção', row('Uniformes escolares · 60 peças', 'Em produção', 'blue') + row('Camisetas de equipe · 30 peças', 'Arte aprovada') + row('Uniformes profissionais · 45 peças', 'Aguardando arte', 'amber'), 'Detalhes organizados do orçamento à entrega.'),
  },
  production: {
    title: 'Você sabe onde<br>cada pedido está.',
    description: 'Acompanhe o andamento dos pedidos nas etapas de produção. Saiba o que está em corte, costura ou pronto para seguir para a entrega.',
    benefits: ['Criação e aprovação de arte', 'Etapas de corte, estampa e costura', 'Qualidade e preparação para envio'],
    demo: sheet('Andamento da produção', row('Criação e aprovação da arte', 'Concluído') + row('Corte das peças', 'Concluído') + row('Estampa e costura', 'Em andamento', 'blue') + row('Qualidade e envio', 'Próxima etapa', 'amber'), 'A informação acompanha a peça.'),
  },
  portal: {
    title: 'Seu cliente acompanha.<br>Sua equipe ganha tempo.',
    description: 'Com o portal do cliente, o andamento do pedido fica acessível por código de acompanhamento. Mais clareza para quem compra e para quem produz.',
    benefits: ['Consulta por código de acompanhamento', 'Status do pedido em um só lugar', 'Informações organizadas para o cliente'],
    demo: sheet('Acompanhamento do pedido', '<div class="example-total"><span>Uniformes escolares</span><span class="example-pill blue">Em produção</span></div>' + row('Pedido recebido', 'Confirmado') + row('Arte do pedido', 'Aprovada') + row('Produção', 'Em andamento', 'blue'), 'Um ponto de consulta para cada encomenda.'),
  },
};

const featureTabs = [...document.querySelectorAll('[data-feature]')];
function selectFeature(button, focus = false) {
  const feature = features[button.dataset.feature];
  featureTabs.forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab === button));
    tab.tabIndex = tab === button ? 0 : -1;
  });
  document.querySelector('#feature-title').innerHTML = feature.title;
  document.querySelector('#feature-description').textContent = feature.description;
  document.querySelector('#feature-benefits').innerHTML = feature.benefits.map((benefit) => `<li><i data-icon="check"></i>${benefit}</li>`).join('');
  document.querySelector('#feature-demo').innerHTML = feature.demo;
  document.querySelector('#feature-panel').setAttribute('aria-labelledby', button.id);
  renderIcons(document.querySelector('#feature-panel'));
  if (focus) button.focus();
}
featureTabs.forEach((button, index) => {
  button.addEventListener('click', () => selectFeature(button));
  button.addEventListener('keydown', (event) => {
    const last = featureTabs.length - 1;
    const next = { ArrowRight: (index + 1) % featureTabs.length, ArrowLeft: (index + last) % featureTabs.length, Home: 0, End: last }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      selectFeature(featureTabs[next], true);
    }
  });
});
selectFeature(featureTabs[0]);

let selectedPeriod = 'monthly';
const salesForm = document.querySelector('#sales-form');
const periodNames = { monthly: 'Mensal', quarterly: 'Trimestral', yearly: 'Anual' };
function setPeriod(key) {
  selectedPeriod = key;
  const period = billingPeriods[key];
  document.querySelectorAll('[data-period]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.period === key)));
  for (const plan of ['basic', 'smart']) {
    document.querySelector(`[data-price="${plan}"]`).textContent = formatMoney(period[plan]);
    document.querySelector(`[data-total="${plan}"]`).textContent = period.months === 1
      ? 'Valor total para 1 mês.'
      : `Total para ${period.months} meses. Equivale a ${formatMoney(period[plan] / period.months)}/mês.`;
  }
  document.querySelectorAll('.price-period').forEach((element) => { element.textContent = `/${period.label}`; });
  salesForm.elements.period.value = key;
}
document.querySelectorAll('[data-period]').forEach((button) => button.addEventListener('click', () => setPeriod(button.dataset.period)));
document.querySelectorAll('[data-plan]').forEach((link) => link.addEventListener('click', () => {
  salesForm.elements.plan.value = link.dataset.plan;
  salesForm.elements.period.value = selectedPeriod;
}));

const hasWhatsapp = /^55\d{10,11}$/.test(salesWhatsapp);
const salesSubmit = document.querySelector('#sales-submit');
if (hasWhatsapp) {
  salesSubmit.textContent = 'Conversar pelo WhatsApp';
  document.querySelector('#contact-note').textContent = 'Você vai revisar e enviar a mensagem no WhatsApp. Este site não armazena o formulário.';
}
salesForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(salesForm));
  for (const field of ['name', 'company']) {
    const input = salesForm.elements[field];
    input.setCustomValidity(input.value.trim() ? '' : 'Preencha este campo com seu nome ou o nome da empresa.');
    if (!input.reportValidity()) return;
    data[field] = input.value.trim();
  }
  const message = buildSalesMessage({ ...data, period: periodNames[data.period] });
  const result = document.querySelector('#contact-result');
  document.querySelector('#prepared-message').value = message;
  result.hidden = false;
  if (hasWhatsapp) {
    document.querySelector('#result-message').textContent = 'Sua mensagem está pronta. Revise e envie no WhatsApp.';
    let link = document.querySelector('#whatsapp-link');
    if (!link) {
      link = document.createElement('a');
      link.id = 'whatsapp-link';
      link.className = 'button';
      link.textContent = 'Abrir conversa no WhatsApp';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      result.append(link);
    }
    link.href = `https://wa.me/${salesWhatsapp}?text=${encodeURIComponent(message)}`;
    link.focus();
  } else {
    document.querySelector('#result-message').textContent = 'Mensagem preparada. O canal comercial ainda está sendo configurado; nenhuma solicitação foi enviada. Você pode copiar a mensagem.';
    document.querySelector('#prepared-message').focus();
  }
});
salesForm.addEventListener('input', (event) => {
  if (event.target instanceof HTMLInputElement) event.target.setCustomValidity('');
});
document.querySelector('#copy-message').addEventListener('click', async (event) => {
  const textarea = document.querySelector('#prepared-message');
  try {
    await navigator.clipboard.writeText(textarea.value);
    event.target.textContent = 'Mensagem copiada';
  } catch {
    textarea.focus();
    textarea.select();
    event.target.textContent = 'Selecione e copie a mensagem';
  }
});
document.querySelector('#privacy-toggle').addEventListener('click', (event) => {
  const open = event.target.getAttribute('aria-expanded') !== 'true';
  document.querySelector('#privacy-note').hidden = !open;
  event.target.setAttribute('aria-expanded', String(open));
});
document.querySelector('#year').textContent = new Date().getFullYear();
