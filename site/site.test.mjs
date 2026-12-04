import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { billingPeriods, formatMoney, buildSalesMessage, salesWhatsapp } from './config.js';

test('preços correspondem aos totais por período enviados pelo proprietário', () => {
  assert.deepEqual(billingPeriods.monthly, { label: 'mês', months: 1, basic: 59.90, smart: 89.90 });
  assert.deepEqual(billingPeriods.quarterly, { label: 'trimestre', months: 3, basic: 159.90, smart: 242.73 });
  assert.deepEqual(billingPeriods.yearly, { label: 'ano', months: 12, basic: 599, smart: 899 });
  assert.equal(formatMoney(billingPeriods.yearly.basic / 12).replaceAll('\u00a0', ' '), 'R$ 49,92');
  assert.equal(formatMoney(billingPeriods.quarterly.smart / 3).replaceAll('\u00a0', ' '), 'R$ 80,91');
});
test('mensagem preserva plano, período e nomes em português', () => {
  const message = buildSalesMessage({ name: 'João', company: 'Confecção & Cia', segment: 'Uniformes escolares', plan: 'Smart', period: 'Anual' });
  assert.match(message, /Nome: João/);
  assert.match(message, /Empresa: Confecção & Cia/);
  assert.match(message, /Interesse: Smart\nPeríodo: Anual/);
  assert.equal(decodeURIComponent(encodeURIComponent(message)), message);
  assert.ok(salesWhatsapp === '' || /^55\d{10,11}$/.test(salesWhatsapp));
});
test('navegação interna aponta para seções existentes e assets estão empacotados', async () => {
  const html = await readFile('dist/index.html', 'utf8');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]));
  for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(match[1]), `Âncora ausente: ${match[1]}`);
  for (const file of ['styles.css', 'app.js', 'config.js', 'favicon.svg', 'assets/manrope-latin.woff2']) {
    assert.ok((await readFile(`dist/${file}`)).length > 0, `Asset ausente: ${file}`);
  }
  assert.match(html, /dados fictícios/);
});

test('site oferece login real do sistema e do desenvolvedor sem replicar autenticação', async () => {
  const html = await readFile('dist/index.html', 'utf8');
  assert.match(html, /href="#acessos">Entrar<\/a>/);
  assert.match(html, /href="https:\/\/atosfardamentos\.com\.br\/login">Entrar no sistema<\/a>/);
  assert.match(html, /href="https:\/\/atosfardamentos\.com\.br\/platform">Login do desenvolvedor<\/a>/);
  assert.doesNotMatch(html, /type="password"/);
});
