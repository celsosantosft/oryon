const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const express = require('express');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const { validateCompany } = require('../platform/profile');

const company = slug => ({ slug, hostname: `${slug}.example.com`, brandName: `Empresa ${slug}`, legalName: `Empresa ${slug} LTDA`,
    companyDocument: '11222333000181', companyAddress: 'Rua de testes, 10', companyPhone: '81999999999',
    supportEmail: `comercial@${slug}.example.com`, primaryColor: '#123456', monthly_cents: 9900, due_day: 10,
    admin: { name: 'Responsável', email: `admin@${slug}.example.com`, password: 'senha-de-teste-segura' } });

test('valida dados comerciais e centavos sem aceitar caminhos de arquivos', () => {
    assert.equal(validateCompany(company('alpha')).profile.companyDocument, '11222333000181');
    for (const patch of [{ slug: '../alpha' }, { hostname: 'https://alpha.com' }, { companyDocument: '11111111111111' }, { primaryColor: 'red' }, { monthly_cents: 0.5 }, { due_day: 31 }]) {
        assert.throws(() => validateCompany({ ...company('alpha'), ...patch }));
    }
});

test('provisiona duas empresas, isola bancos, arquivos, tokens e cobrança; aplica identidade sem rebuild', { timeout: 120000 }, async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-platform-'));
    const originalEnv = { ...process.env };
    Object.assign(process.env, { PLATFORM_OWNER_EMAIL: 'owner@example.com', PLATFORM_OWNER_PASSWORD_HASH: await bcrypt.hash('senha-do-proprietario', 4),
        PLATFORM_JWT_SECRET: 'platform-test-secret-32-characters-long', PLATFORM_HOSTNAME: 'owner.example.com', PLATFORM_DATA_DIR: root, PLATFORM_REQUIRE_PASSWORD_CHANGE: '1',
        // These must never appear in a worker's config.
        APP_BRAND_NAME: 'MARCA CENTRAL', META_ACCESS_TOKEN: 'central-private-token' });
    const app = express();
    const router = require('../platform').installPlatform(app, root);
    app.use(express.json());
    app.use('/api/platform', router);
    app.use('/api/platform-assets', router.publicAssets);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(async () => {
        await router.closePlatform();
        await new Promise(resolve => server.close(resolve));
        process.env = originalEnv;
        fs.rmSync(root, { recursive: true, force: true });
    });
    const url = `http://127.0.0.1:${server.address().port}`;
    async function call(route, { host = 'owner.example.com', token, method = 'GET', body, raw } = {}) {
        const request = new Request(`${url}${route}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(raw ? {} : { 'Content-Type': 'application/json' }) }, body: raw || (body ? JSON.stringify(body) : undefined) });
        const bytes = request.body ? Buffer.from(await request.arrayBuffer()) : null;
        const response = await new Promise((resolve, reject) => {
            const outgoing = require('http').request(`${url}${route}`, { method, headers: { ...Object.fromEntries(request.headers), host, ...(bytes ? { 'Content-Length': bytes.length } : {}) } }, incoming => {
                const chunks = [];
                incoming.on('data', chunk => chunks.push(chunk));
                incoming.on('end', () => resolve({ status: incoming.statusCode, headers: incoming.headers, text: Buffer.concat(chunks).toString() }));
            });
            outgoing.on('error', reject);
            outgoing.end(bytes);
        });
        const data = response.text;
        let parsed; try { parsed = JSON.parse(data); } catch { parsed = data; }
        return { status: response.status, headers: response.headers, data: parsed };
    }
    const prefix = '/api/platform';
    assert.equal((await call(`${prefix}/companies`)).status, 401);
    assert.equal((await call(`${prefix}/session`, { method: 'POST', body: { email: 'owner@example.com', password: 'wrong' } })).status, 401);
    const session = await call(`${prefix}/session`, { method: 'POST', body: { email: 'owner@example.com', password: 'senha-do-proprietario' } });
    assert.equal(session.status, 200);
    assert.equal(session.data.mustChangePassword, true);
    assert.equal((await call(`${prefix}/companies`, { token: session.data.token })).status, 403);
    assert.equal((await call(`${prefix}/account/password`, { token: session.data.token, method: 'POST', body: { currentPassword: 'wrong', newPassword: 'nova-senha-do-proprietario' } })).status, 400);
    assert.equal((await call(`${prefix}/account/password`, { token: session.data.token, method: 'POST', body: { currentPassword: 'senha-do-proprietario', newPassword: 'curta' } })).status, 400);
    const changed = await call(`${prefix}/account/password`, { token: session.data.token, method: 'POST', body: { currentPassword: 'senha-do-proprietario', newPassword: 'nova-senha-do-proprietario' } });
    assert.equal(changed.status, 200);
    assert.equal(changed.data.mustChangePassword, false);
    const token = changed.data.token;
    const renewed = await call(`${prefix}/session/refresh`, { token, method: 'POST' });
    assert.equal(renewed.status, 200);
    const claims = require('jsonwebtoken').decode(renewed.data.token);
    assert.equal(claims.exp - claims.iat, 4 * 60 * 60);
    assert.equal((await call(`${prefix}/session/refresh`, { token: session.data.token, method: 'POST' })).status, 401);
    assert.equal((await call(`${prefix}/companies`, { token: session.data.token })).status, 401);
    assert.equal((await call(`${prefix}/session`, { method: 'POST', body: { email: 'owner@example.com', password: 'senha-do-proprietario' } })).status, 401);
    assert.equal((await call(`${prefix}/session`, { method: 'POST', body: { email: 'owner@example.com', password: 'nova-senha-do-proprietario' } })).status, 200);
    for (const slug of ['alpha', 'beta']) {
        const created = await call(`${prefix}/companies`, { token, method: 'POST', body: company(slug) });
        assert.equal(created.status, 201, JSON.stringify(created));
    }
    assert.equal((await call(`${prefix}/companies`, { token, method: 'POST', body: company('alpha') })).status, 409);
    assert.equal((await call('/api/public-config', { host: 'unknown.example.com' })).status, 421);
    const profile = await call('/api/public-config', { host: 'alpha.example.com' });
    assert.equal(profile.data.brandName, 'Empresa alpha');
    assert.equal(profile.data.companyDocument, '11222333000181');
    assert.equal(profile.data.companyAddress, 'Rua de testes, 10');
    assert.equal(profile.data.primaryColor, '#123456');
    assert.equal(profile.data.orderPrefix, 'ALPHA');
    assert.equal(profile.data.logoUrl, '');
    assert.doesNotMatch(JSON.stringify(profile.data), /central-private-token|MARCA CENTRAL/);
    const alpha = await call('/api/login', { host: 'alpha.example.com', method: 'POST', body: { email: company('alpha').admin.email, password: company('alpha').admin.password } });
    const beta = await call('/api/login', { host: 'beta.example.com', method: 'POST', body: { email: company('beta').admin.email, password: company('beta').admin.password } });
    assert.equal(alpha.status, 200);
    assert.equal(beta.status, 200);
    assert.equal(profile.data.fiscalMode, 'disabled');
    const fiscal = (slug, path, method = 'GET') => call('/api/fiscal/' + path, {
        host: slug + '.example.com', token: slug === 'alpha' ? alpha.data.token : beta.data.token, method
    });
    const changeMode = fiscalMode => call(prefix + '/companies/alpha', {
        token, method: 'PUT', body: { ...company('alpha'), fiscalMode }
    });
    assert.equal((await fiscal('alpha', 'documents')).status, 403);
    assert.equal((await changeMode('production')).status, 400);
    assert.equal((await changeMode('enabled')).status, 200);
    const settings = await fiscal('alpha', 'settings');
    assert.equal(settings.status, 200);
    assert.equal(settings.data.production_enabled, false);
    assert.equal((await fiscal('beta', 'settings')).status, 403);
    assert.equal((await changeMode('history')).status, 200);
    assert.equal((await fiscal('alpha', 'documents?type=nfe')).status, 200);
    assert.equal((await fiscal('alpha', 'documents/999/download/xml')).status, 404);
    assert.equal((await fiscal('alpha', 'settings')).status, 403);
    assert.equal((await fiscal('alpha', 'orders')).status, 403);
    assert.equal((await fiscal('alpha', 'documents', 'POST')).status, 403);
    assert.equal((await fiscal('alpha', 'documents/1/emit', 'POST')).status, 403);
    assert.equal((await fiscal('alpha', 'documents/1/correction')).status, 403);
    assert.equal((await fiscal('alpha', 'documents/1/correction', 'POST')).status, 403);
    assert.equal((await fiscal('alpha', 'documents/1', 'DELETE')).status, 403);
    assert.equal((await changeMode('disabled')).status, 200);
    const setFiscal = (fiscalMode,previousMode,auth=token,confirmation) => call(prefix + '/companies/alpha/fiscal', {
        token:auth, method:'PUT', body:{ fiscalMode, previousMode, confirmation }
    });
    assert.equal((await setFiscal('enabled','disabled',alpha.data.token)).status,401);
    assert.equal((await setFiscal('production','disabled')).status,400);
    assert.equal((await call(prefix + '/companies/alpha/access', { token, method:'PUT',
        body:{module_overrides:{finance_transactions:false}} })).status,200);
    assert.equal((await setFiscal('enabled','disabled')).status,200);
    assert.equal((await setFiscal('disabled','history')).status,409);
    const activeConfig = (await call('/api/public-config',{host:'alpha.example.com'})).data;
    assert.equal(activeConfig.fiscalMode,'enabled');
    assert.equal(activeConfig.fiscalControl,'owner');
    assert.equal(activeConfig.subscription.modules.finance_transactions,false);
    assert.equal((await fiscal('alpha','settings')).status,200);
    assert.equal((await fiscal('beta','settings')).status,403);
    assert.equal((await setFiscal('production','enabled',token,'PRODUCAO:beta')).status,400);
    assert.equal((await setFiscal('production','enabled',alpha.data.token,'PRODUCAO:alpha')).status,401);
    const releases = await Promise.all([1,2].map(()=>setFiscal('production','enabled',token,'PRODUCAO:alpha')));
    assert.deepEqual(releases.map(r=>r.status).sort(),[200,409]);
    const allowed = await fiscal('alpha','settings');
    assert.equal(allowed.data.production_enabled,true);
    assert.deepEqual(allowed.data.production_types,[]);
    assert.equal((await fiscal('beta','settings')).status,403);
    assert.equal((await call('/api/public-config',{host:'alpha.example.com'})).data.fiscalMode,'enabled');
    assert.equal((await changeMode('disabled')).status,409);
    assert.equal((await call(prefix+'/companies/alpha',{method:'PUT',token,body:company('alpha')})).status,200);
    assert.equal((await fiscal('alpha','settings')).data.production_enabled,true);
    assert.equal((await setFiscal('enabled','production')).status,200);
    assert.equal((await fiscal('alpha','settings')).data.production_enabled,false);
    assert.equal((await setFiscal('history','enabled')).status,200);
    assert.equal((await fiscal('alpha','documents')).status,200);
    assert.equal((await fiscal('alpha','settings')).status,403);
    assert.equal((await setFiscal('disabled','history')).status,200);
    assert.equal((await call(prefix + '/companies/alpha/access', { token, method:'PUT',body:{module_overrides:{}} })).status,200);
    assert.equal((await fiscal('alpha', 'documents')).status, 403);
    assert.equal((await call('/api/api/users', { host: 'beta.example.com', token: alpha.data.token })).status, 403);
    assert.equal((await call(`${prefix}/companies`, { token: alpha.data.token })).status, 401);
    assert.equal((await call(`${prefix}/companies`, { host: 'alpha.example.com', token })).status, 404);
    const alphaUsers = await call('/api/api/users', { host: 'alpha.example.com', token: alpha.data.token });
    assert.equal(alphaUsers.data.users.length, 1);
    assert.equal(alphaUsers.data.users[0].email, company('alpha').admin.email);
    const createdClient = await call('/api/api/clients', { host: 'alpha.example.com', token: alpha.data.token, method: 'POST', body: { name: 'Somente Alpha' } });
    assert.equal(createdClient.status, 201);
    assert.equal((await call('/api/api/clients', { host: 'beta.example.com', token: beta.data.token })).data.clients.length, 0);
    await call(`/api/api/clients/${createdClient.data.id}`, { host: 'beta.example.com', token: beta.data.token, method: 'PUT', body: { name: 'Tentativa em outra empresa' } });
    assert.equal((await call('/api/api/clients', { host: 'alpha.example.com', token: alpha.data.token })).data.clients[0].name, 'Somente Alpha');
    assert.equal((await call('/api/login', { host: 'beta.example.com', method: 'POST', body: { email: company('alpha').admin.email, password: company('alpha').admin.password } })).status, 401);
    const logo = new FormData();
    logo.append('logo', new Blob([await sharp({ create: { width: 10, height: 10, channels: 4, background: '#123456' } }).png().toBuffer()], { type: 'image/png' }), 'logo.png');
    assert.equal((await call(`${prefix}/companies/alpha/logo`, { token, method: 'POST', raw: logo })).status, 200);
    assert.equal((await call('/api/uploads/company-logo.png', { host: 'alpha.example.com' })).status, 200);
    assert.equal((await call('/api/uploads/company-logo.png', { host: 'beta.example.com' })).status, 404);
    assert.equal((await call(`${prefix}/companies/alpha`, { token, method: 'PUT', body: { ...company('alpha'), brandName: 'Nova marca', companyAddress: 'Novo endereço' } })).status, 200);
    const updated = await call('/api/public-config', { host: 'alpha.example.com' });
    assert.equal(updated.data.brandName, 'Nova marca');
    assert.equal(updated.data.fiscalMode, 'disabled');
    assert.equal(updated.data.companyAddress, 'Novo endereço');
    assert.match(updated.data.logoUrl, /company-logo/);
    assert.equal((await call('/api/public-config', { host: 'beta.example.com' })).data.brandName, 'Empresa beta');
    const store = require('../platform/store').createStore(root);
    try {
        const { registerExisting } = require('../platform/existingInstallations');
        const existing = { hostname: 'pd.example.com', profile: { brandName: 'PD Fardamentos' }, databasePath: path.join(root, 'companies/beta/company.sqlite') };
        await registerExisting(store, 'pd', existing);
        const listed = (await call(`${prefix}/companies`, { token })).data.companies.find(row => row.slug === 'pd');
        assert.equal(listed.installation_mode, 'external');
        assert.equal(listed.billing_configured, 0);
        assert.equal((await call('/api/public-config', { host: 'pd.example.com' })).status, 421);
        for (const [suffix, method, body] of [['/resume', 'POST', { admin: company('pd').admin }], ['/invoices', 'POST', { period: '2026-01' }]]) {
            assert.equal((await call(`${prefix}/companies/pd${suffix}`, { token, method, body })).status, 409);
        }
        assert.equal((await call(`${prefix}/companies/pd/subscription`, { token, method: 'PUT', body: { monthly_cents: 14990, due_day: 15 } })).status, 200);
        await registerExisting(store, 'pd', existing);
        const [preserved] = await store.all("SELECT * FROM companies WHERE slug='pd'");
        assert.equal(preserved.monthly_cents, 14990);
        assert.equal(preserved.billing_configured, 1);
    } finally { await store.close(); }
    for (let i = 0; i < 2; i++) assert.equal((await call(`${prefix}/companies/alpha/invoices`, { token, method: 'POST', body: { period: '2026-01' } })).status, 200);
    let records = (await call(`${prefix}/companies`, { token })).data;
    assert.equal(records.invoices.length, 1);
    assert.equal(records.invoices[0].amount_cents, 9900);
    assert.equal((await call(`${prefix}/invoices/${records.invoices[0].id}/pay`, { token, method: 'POST', body: {} })).status, 200);
    records = (await call(`${prefix}/companies`, { token })).data;
    assert.equal(records.invoices[0].paid_by, 'owner@example.com');
    assert.equal((await call(`${prefix}/invoices/${records.invoices[0].id}/pay`, { token, method: 'POST', body: {} })).status, 409);
    assert.equal((await call(`${prefix}/companies/alpha/status`, { token, method: 'POST', body: { status: 'suspended' } })).status, 200);
    assert.equal((await call('/api/public-config', { host: 'alpha.example.com' })).data.accessStatus, 'suspended');
    assert.equal((await call('/api/api/clients', { host: 'alpha.example.com', token: alpha.data.token })).status, 403);
    assert.equal((await call('/api/public-config', { host: 'beta.example.com' })).status, 200);
    // Public logos are encoded, isolated by tenant, and reusable by external installations.
    const form = new FormData();
    form.append('kind', 'logo');
    form.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="120" height="60"><rect width="120" height="60" fill="#047857"/></svg>'], { type: 'image/svg+xml' }), 'brand.svg');
    const asset = await call(`${prefix}/companies/pd/assets`, { token, method: 'POST', raw: form });
    assert.equal(asset.status, 200, JSON.stringify(asset));
    const imageResponse = await call(new URL(asset.data.profile.logoUrl).pathname);
    assert.equal(imageResponse.status, 200);
    assert.equal(imageResponse.headers['content-type'], 'image/png');
    assert.equal(imageResponse.headers['access-control-allow-origin'], '*');
    const malicious = new FormData(); malicious.append('kind', 'logo'); malicious.append('file', new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>']), 'bad.svg');
    assert.equal((await call(`${prefix}/companies/pd/assets`, { token, method: 'POST', raw: malicious })).status, 400);
    assert.equal((await call(`${prefix}/companies/pd/branding`, { token, method: 'PATCH', body: { primaryColor: '#047857', secondaryColor: '#f59e0b', themeMode: 'light', systemName: 'PD Personalizado', themeColors: { sidebar: '#112233', sidebarText: '#ffffff', sidebarBorder: '#223344', sidebarScrollbar: '#abcdef', sidebarScrollbarTrack: '#112233', surface: '#fefefe' } } })).status, 200);
    const persisted = JSON.parse(fs.readFileSync(path.join(root, 'companies/pd/profile.json'), 'utf8'));
    assert.deepEqual(persisted.themeColors, { sidebar: '#112233', sidebarText: '#ffffff', sidebarBorder: '#223344', sidebarScrollbar: '#abcdef', sidebarScrollbarTrack: '#112233', surface: '#fefefe' });
    assert.deepEqual((await call(`${prefix}/companies`, { token })).data.companies.find(row => row.slug === 'pd').profile.themeColors, persisted.themeColors);
    assert.equal(persisted.systemName, 'PD Personalizado'); assert.equal(persisted.logoUrl, asset.data.profile.logoUrl);
    assert.equal((await call(`${prefix}/billing/generate-month`, { token, method: 'POST', body: { period: '2026-11' } })).data.generated, 2);
    assert.equal((await call(`${prefix}/billing/generate-month`, { token, method: 'POST', body: { period: '2026-11' } })).data.generated, 0);
    const monthInvoices = (await call(`${prefix}/companies`, { token })).data.invoices.filter(row => row.period === '2026-11');
    assert.equal(monthInvoices.length, 2);
    const invoiceId = monthInvoices[0].id;
    assert.equal((await call(`${prefix}/invoices/${invoiceId}/pay`, { token, method: 'POST', body: { paid_date: '2026-02-30', payment_method: 'pix' } })).status, 400);
    assert.equal((await call(`${prefix}/invoices/${invoiceId}/pay`, { token, method: 'POST', body: { paid_date: '2026-11-01', payment_method: 'card', note: 'Conferido' } })).status, 200);
    const receipt = (await call(`${prefix}/companies`, { token })).data.invoices.find(row => row.id === invoiceId);
    assert.equal(receipt.paid_date, '2026-11-01'); assert.equal(receipt.payment_method, 'card'); assert.equal(receipt.note, 'Conferido');
    assert.equal((await call(`${prefix}/settings`, { token, method: 'PUT', body: { pixKey: 'pix-test@example.com', billingTemplate: 'Olá {empresa}, valor {valor}', defaultMonthlyCents: 12000, defaultDueDay: 12 } })).status, 200);
    assert.equal((await call(`${prefix}/companies`, { token })).data.settings.defaultMonthlyCents, 12000);
    const plan = await call(`${prefix}/plans`, { token, method: 'POST', body: { name: 'Básico', modules: { orders: true } } });
    assert.equal(plan.status, 201);
    assert.equal((await call(`${prefix}/companies/beta/access`, { token, method: 'PUT', body: { plan_id: plan.data.id, module_overrides: {} } })).status, 200);
    assert.equal((await call('/api/public-config', { host: 'beta.example.com' })).data.subscription.planName, 'Básico');
    assert.equal((await call('/api/my-plan', { host: 'beta.example.com', token: beta.data.token })).data.subscription.plan_name, 'Básico');
    for (const url of ['/api/api/users', '/api/whatsapp/status', '/api/api/finance/dre', '/api/corte/pedidos']) {
        const denied = await call(url, { host: 'beta.example.com', token: beta.data.token });
        assert.equal(denied.status, 403, url);
        assert.equal(denied.data.code, 'MODULE_NOT_INCLUDED');
    }
    assert.equal((await call('/api/api/products', { host: 'beta.example.com', token: beta.data.token })).status, 200);
    assert.equal((await call('/api/api/orders', { host: 'beta.example.com', token: beta.data.token })).status, 200);
    assert.equal((await call(`${prefix}/plans/${plan.data.id}`, { token, method: 'PUT', body: { name: 'Básico', modules: { orders: true, users: true } } })).status, 200);
    // An already running worker reads changed entitlements without restart or relogin.
    assert.equal((await call('/api/api/users', { host: 'beta.example.com', token: beta.data.token })).status, 200);
});
