import test from 'node:test';
import assert from 'node:assert/strict';
import { appConfig, loadCompanyConfig, normalizeTrackingCode, resolveApiBaseUrl } from './appConfig.js';

test('a empresa usa sua API, prefixo e dados comerciais recebidos em runtime', async () => {
    const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
    const config = { ...appConfig };
    try {
        globalThis.window = { location: { hostname: 'nova-empresa.example.com', origin: 'https://nova-empresa.example.com' } };
        globalThis.document = { title: '', documentElement: { dataset: {}, style: { setProperty() {} } } };
        assert.equal(resolveApiBaseUrl(), 'https://nova-empresa.example.com/api');
        globalThis.fetch = async () => ({ ok: true, json: async () => ({
            brandName: 'Nova empresa', systemName: 'Nova empresa System', legalName: 'Nova empresa LTDA', orderPrefix: 'NOVA',
            companyDocument: '11222333000181', companyAddress: 'Rua da empresa, 10',
            logoUrl: '', primaryColor: '#123456', apiBaseUrl: 'https://outra-empresa.example.com/api',
            subscription: { planName: 'Básico', modules: { orders: true, whatsapp: false } }
        }) });
        await loadCompanyConfig();
        assert.equal(normalizeTrackingCode('1234'), '#NOVA-1234');
        assert.equal(appConfig.apiBaseUrl, config.apiBaseUrl);
        assert.equal(appConfig.companyDocument, '11222333000181');
        assert.equal(appConfig.companyAddress, 'Rua da empresa, 10');
        assert.equal(document.title, 'Nova empresa System');
        assert.equal(appConfig.logoUrl, '');
        assert.equal(appConfig.subscription.planName, 'Básico');
        assert.equal(appConfig.subscription.modules.whatsapp, false);
        globalThis.fetch = async () => ({ ok: false });
        await assert.rejects(loadCompanyConfig());
    } finally {
        Object.assign(appConfig, config);
        Object.assign(globalThis, previous);
    }
});
