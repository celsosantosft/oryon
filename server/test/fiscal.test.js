const test = require('node:test');
const assert = require('node:assert/strict');
const sqlite3 = require('sqlite3');
const express = require('express');
const { createFiscalService, normalizeDraft, normalizeSettings, buildPayload, buildNfeXml } = require('../services/fiscal');
const { createFiscalRouter } = require('../routes/fiscal');
const { DefaultXmlBuilder } = require('@brasil-fiscal/nfe');
const { DefaultNFSeXmlBuilder } = require('@brasil-fiscal/nfse');

const addr = { logradouro: 'Rua de teste', numero: '10', bairro: 'Centro', municipio: 'Fortaleza', codigoMunicipio: '2304400', uf: 'CE', cep: '60000000' };
const settings = { cnpj: '11222333000181', razaoSocial: 'Empresa de teste', inscricaoEstadual: '123456789', inscricaoMunicipal: '1234',
    regimeTributario: 1, optanteSimplesNacional: 3, endereco: addr, nfeSerie: 1, nfseSerie: 1,
    nfeNextNumber: 31, nfseNextNumber: 51, ambiente: 'homologacao' };
const nfe = () => ({ type: 'nfe', request_key: crypto.randomUUID(), description: 'Venda de mercadoria',
    recipient: { nome: 'Destinatário de teste', document: '52998224725', endereco: addr },
    items: [{ codigo: 'A', descricao: 'Item de teste', ncm: '61091000', cfop: '5101', unidade: 'UN', quantidade: 3, valorUnitario: 10.10,
        origem: 0, csosn: '102', pisCst: '08', cofinsCst: '08' }], payment: '17', presence: '2' });
const nfse = () => ({ ...nfe(), type: 'nfse', service: { codigoTributacaoNacional: '010501', codigoMunicipioPrestacao: '2304400', valor: 30.30, percentualTributos: 6 } });
const cert = { cnpj: settings.cnpj, pfx: Buffer.from('test-only'), password: 'test-password', notAfter: new Date('2099-01-01') };
const sql = (db, query, params = []) => new Promise((resolve, reject) => db.run(query, params, error => error ? reject(error) : resolve()));
const get = (db, query, params = []) => new Promise((resolve, reject) => db.get(query, params, (error, row) => error ? reject(error) : resolve(row)));

async function setup(t, clientFactory) {
    const db = new sqlite3.Database(':memory:');
    t.after(() => new Promise(resolve => db.close(resolve)));
    await sql(db, 'CREATE TABLE orders(id INTEGER PRIMARY KEY,tracking_code TEXT,client_name TEXT,total_price REAL,status TEXT)');
    const options = { db, tenantKey: 'test', encryptionKey: () => 'test-encryption-key-long-enough', certificateLoader: async () => cert, clientFactory };
    const service = createFiscalService(options);
    await service.saveSettings(settings);
    const install = () => service.saveCertificate({ pfx_base64: cert.pfx.toString('base64'), password: cert.password });
    return { db, service, options, install };
}

test('acesso legado detecta configuração da própria empresa sem criar tabelas fiscais', async t => {
    const { fiscalAccess } = require('../services/fiscalAccess');
    const previous = process.env.FISCAL_MODULE_MODE;
    const managed = process.env.APP_MANAGED_TENANT;
    t.after(() => {
        for (const [key, value] of [['FISCAL_MODULE_MODE', previous], ['APP_MANAGED_TENANT', managed]]) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
        }
    });
    process.env.APP_MANAGED_TENANT = '1';
    process.env.FISCAL_MODULE_MODE = 'enabled';
    const fresh = new sqlite3.Database(':memory:');
    t.after(() => fresh.close());
    assert.equal(await fiscalAccess(fresh, 'test', {}), 'disabled');
    assert.equal(await get(fresh, "SELECT 1 FROM sqlite_master WHERE name LIKE 'fiscal_%'"), undefined);
    const { db } = await setup(t);
    assert.equal(await fiscalAccess(db, 'test', {}), 'enabled');
    assert.equal(await fiscalAccess(db, 'other', {}), 'disabled');
    assert.equal(await fiscalAccess(db, 'test', { fiscalMode: 'disabled' }), 'disabled');
    process.env.APP_MANAGED_TENANT = '0';
    process.env.FISCAL_MODULE_MODE = 'history';
    assert.equal(await fiscalAccess(db, 'test', {}), 'history');
});

test('gera XML real das duas bibliotecas, valida classificação e arredonda valores', () => {
    const config = normalizeSettings(settings);
    const draft = normalizeDraft(nfe());
    assert.equal(draft.items[0].valorTotal, 30.30);
    const payload = buildPayload(draft, config, { serie: 1, numero: 31 });
    const xml = new DefaultXmlBuilder().build(payload);
    assert.match(xml, /Id="NFe\d{44}"/);
    assert.match(xml, /<tpAmb>2<\/tpAmb>/);
    assert.match(xml, /<nNF>31<\/nNF>/);
    assert.match(xml, /<vNF>30.30<\/vNF>/);
    for (const code of ['103','300','400']) {
        const grouped = buildNfeXml({ ...payload, produtos: [{ ...payload.produtos[0], icms: { origem: 0, csosn: code } }] });
        assert.match(grouped, /<ICMSSN102>/);
        assert.ok(grouped.includes(`<CSOSN>${code}</CSOSN>`));
        assert.doesNotMatch(grouped, /<ICMSSN(?:103|300|400)>/);
    }
    const dps = new DefaultNFSeXmlBuilder().build(buildPayload(normalizeDraft(nfse()), config, { serie: 1, numero: 51 }));
    assert.match(dps, /Id="DPS\d+"/);
    assert.match(dps, /<nDPS>51<\/nDPS>/);
    assert.match(dps, /<tpAmb>2<\/tpAmb>/);
    assert.throws(() => normalizeDraft({ ...nfe(), recipient: { document: '11111111111' } }), /CPF ou CNPJ/);
    assert.throws(() => normalizeDraft({ ...nfe(), items: [{ ...nfe().items[0], quantidade: -1 }] }), /quantidade/);
    assert.throws(() => normalizeDraft({ ...nfe(), items: [{ ...nfe().items[0], quantidade: true }] }), /quantidade/);
    assert.throws(() => normalizeDraft({ ...nfe(), items: [{ ...nfe().items[0], quantidade: 1.12345 }] }), /quatro casas/);
    assert.throws(() => normalizeDraft({ ...nfe(), items: [{ ...nfe().items[0], valorUnitario: 10.123 }] }), /duas casas/);
    assert.throws(() => normalizeDraft({ ...nfe(), items: [{ ...nfe().items[0], csosn: '' }] }), /CSOSN/);
    assert.throws(() => normalizeSettings({ ...settings, endereco: { ...addr, uf: 'SP' } }), /IBGE/);
    assert.throws(() => buildPayload(draft, { ...config, regimeTributario: 3 }, { serie: 1, numero: 1 }), /Simples/);
    assert.throws(() => buildPayload({ ...draft, recipient: { ...draft.recipient, endereco: { ...addr, uf: 'SP' } } }, config, { serie: 1, numero: 1 }), /CFOP/);
});

test('certificado criptografado, isolamento por empresa e produção fechada por padrão', async t => {
    const { service, db, options, install } = await setup(t);
    await install();
    const stored = await get(db, 'SELECT * FROM fiscal_settings');
    assert.doesNotMatch(stored.certificate_encrypted, /test-password|test-only/);
    const safe = JSON.stringify(await service.getSettings());
    assert.doesNotMatch(safe, /test-password|certificate_encrypted|pfx/);
    assert.match(safe, /certificate_configured":true/);
    const other = createFiscalService({ ...options, tenantKey: 'other' });
    assert.equal((await other.getSettings()).certificate_configured, false);
    const draft = await service.create(nfe(), 7);
    await assert.rejects(other.download(draft.id, 'xml'), /não encontrada/);
    await assert.rejects(service.saveSettings({ ...settings, ambiente: 'producao' }), /Produção/);
    const wrongCertificate = createFiscalService({ ...options, certificateLoader: async () => ({ ...cert, cnpj: '50516724000160' }) });
    await assert.rejects(wrongCertificate.saveCertificate({ pfx_base64: 'dGVzdA==', password: 'secret' }), /outro CNPJ/);
});

test('duplo clique não duplica rascunho, transmissão ou numeração; conserva XML e cancelamento', async t => {
    let sends = 0;
    const { service, db, install } = await setup(t, async (row, certificate, hooks) => ({
        transmitir: async () => {
            sends++;
            assert.equal(certificate.password, cert.password);
            const key = hooks.xml.match(/Id="NFe(\d{44})"/)[1];
            return { autorizada: true, chaveAcesso: key, protocolo: '123', xmlProtocolado: `<nfeProc>${hooks.xml}</nfeProc>` };
        },
        cancelar: async () => ({ cStat: '135' }),
        consultarProtocolo: async () => ({ codigoStatus: '100', motivo: 'Autorizada', protocolo: '123' })
    }));
    const body = nfe();
    const a = await service.create(body, 7);
    const b = await service.create(body, 7);
    assert.equal(a.id, b.id);
    await assert.rejects(service.emit(a.id, 'EMITIR TESTE'), /certificado/);
    assert.equal((await get(db, 'SELECT COUNT(*) AS total FROM fiscal_sequences')).total, 0);
    await install();
    await assert.rejects(service.emit(a.id, 'EMITIR NOTA FISCAL'), /Confirme/);
    const results = await Promise.allSettled([service.emit(a.id, 'EMITIR TESTE'), service.emit(a.id, 'EMITIR TESTE')]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(sends, 1);
    assert.equal((await service.list('nfe'))[0].number, 31);
    assert.match(await service.download(a.id, 'xml'), /nfeProc/);
    await assert.rejects(service.discard(a.id), /Somente rascunhos/);
    const c = await service.create(nfe(), 7);
    await service.emit(c.id, 'EMITIR TESTE');
    assert.equal((await service.list('nfe'))[0].number, 32);
    await assert.rejects(service.cancel(a.id, 'curta'), /15 caracteres/);
    assert.equal((await service.cancel(a.id, 'Cancelamento de teste autorizado')).status, 'cancelled');
    assert.equal((await service.consult(a.id)).status, 'cancelled');
});

test('timeout bloqueia reenvio e consulta reconcilia a mesma chave; notas não desaparecem', async t => {
    let sends = 0;
    const { service, db, install } = await setup(t, async (_row, _cert, hooks) => ({
        transmitir: async () => { sends++; throw new Error('secret password and XML must not leak'); },
        consultarProtocolo: async () => {
            await hooks.afterSend('<retConsSitNFe><cStat>100</cStat><protNFe><infProt><cStat>100</cStat><nProt>123</nProt></infProt></protNFe></retConsSitNFe>');
            return { codigoStatus: '100', protocolo: '123', motivo: 'Autorizada' };
        }
    }));
    await install();
    const draft = await service.create(nfe(), 7);
    const result = await service.emit(draft.id, 'EMITIR TESTE');
    assert.equal(result.status, 'review');
    assert.doesNotMatch(result.message, /secret|password|XML/);
    await assert.rejects(service.emit(draft.id, 'EMITIR TESTE'), /já enviada/);
    assert.equal(sends, 1);
    assert.match((await get(db, 'SELECT access_key FROM fiscal_documents')).access_key, /^\d{44}$/);
    assert.equal((await service.consult(draft.id)).status, 'authorized');
    assert.match(await service.download(draft.id, 'xml'), /protNFe/);
});

test('NFS-e reserva sequência própria e reconcilia cancelamento pelo evento nacional', async t => {
    const { service, install } = await setup(t, async () => ({
        emitir: async payload => { assert.equal(payload.ambiente, 2); return { autorizada: true, chaveAcesso: '1'.repeat(50), xmlNfse: '<NFSe>teste</NFSe>' }; },
        consultar: async () => ({ encontrada: true, xmlNfse: '<NFSe>teste</NFSe>' }),
        consultarEventos: async () => ({ eventos: ['<evento><e101101/></evento>'] })
    }));
    await install();
    const draft = await service.create(nfse(), 7);
    assert.equal((await service.emit(draft.id, 'EMITIR TESTE')).number, 51);
    assert.equal((await service.consult(draft.id)).status, 'cancelled');
});

test('integra SDK NF-e real: assina a chave persistida, guarda protocolo e gera PDF sem rede', async t => {
    const { NodeHttpSefazTransport, getSefazUrl } = require('@brasil-fiscal/nfe');
    const { generateKeyPairSync } = require('node:crypto');
    const { db, options } = await setup(t);
    const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    // Synthetic signing material only; no real issuer certificate or remote authorization.
    const service = createFiscalService({ ...options, certificateLoader: async () => ({ ...cert, privateKey,
        certPem: '-----BEGIN CERTIFICATE-----\nYWJjZA==\n-----END CERTIFICATE-----' }) });
    await service.saveCertificate({ pfx_base64: cert.pfx.toString('base64'), password: cert.password });
    const original = NodeHttpSefazTransport.prototype.send;
    t.after(() => { NodeHttpSefazTransport.prototype.send = original; });
    NodeHttpSefazTransport.prototype.send = async request => {
        assert.equal(request.url, getSefazUrl('CE', 'homologacao', 'NFeAutorizacao'));
        const stored = await get(db, 'SELECT access_key,signed_xml FROM fiscal_documents');
        assert.ok(request.xml.includes(`Id="NFe${stored.access_key}"`));
        assert.match(stored.signed_xml, /<Signature\b/);
        return { statusCode: 200, xml: `<soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope"><soap:Body><retEnviNFe><cStat>104</cStat><protNFe versao="4.00"><infProt><tpAmb>2</tpAmb><chNFe>${stored.access_key}</chNFe><dhRecbto>2026-12-02T07:00:00-03:00</dhRecbto><nProt>123456789012345</nProt><cStat>100</cStat><xMotivo>Autorizado em teste controlado</xMotivo></infProt></protNFe></retEnviNFe></soap:Body></soap:Envelope>` };
    };
    const draft = await service.create(nfe(), 7);
    const emitted = await service.emit(draft.id, 'EMITIR TESTE');
    assert.equal(emitted.status, 'authorized', JSON.stringify(emitted));
    assert.match(await service.download(draft.id, 'xml'), /<nfeProc\b/);
    const pdf = await service.download(draft.id, 'pdf');
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
});

test('integra SDK NFS-e real: assina a DPS persistida e envia somente para homologação', async t => {
    const { NFSeHttpTransport, gzipBase64, gunzipBase64 } = require('@brasil-fiscal/nfse');
    const { generateKeyPairSync } = require('node:crypto');
    const { db, options } = await setup(t);
    const privateKey = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    const service = createFiscalService({ ...options, certificateLoader: async () => ({ ...cert, privateKey,
        certPem: '-----BEGIN CERTIFICATE-----\nYWJjZA==\n-----END CERTIFICATE-----' }) });
    await service.saveCertificate({ pfx_base64: cert.pfx.toString('base64'), password: cert.password });
    const original = NFSeHttpTransport.prototype.postJson;
    t.after(() => { NFSeHttpTransport.prototype.postJson = original; });
    NFSeHttpTransport.prototype.postJson = async (url, body) => {
        assert.equal(url, 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse');
        const stored = await get(db, 'SELECT dps_id FROM fiscal_documents');
        const xml = gunzipBase64(body.dpsXmlGZipB64);
        assert.ok(xml.includes(`Id="${stored.dps_id}"`));
        assert.match(xml, /<Signature\b/);
        assert.match(xml, /<tpAmb>2<\/tpAmb>/);
        return { statusCode: 201, body: JSON.stringify({ chaveAcesso: '1'.repeat(50), idDps: stored.dps_id,
            nfseXmlGZipB64: gzipBase64('<NFSe>documento de teste controlado</NFSe>') }) };
    };
    const draft = await service.create(nfse(), 7);
    assert.equal((await service.emit(draft.id, 'EMITIR TESTE')).status, 'authorized');
    assert.match(await service.download(draft.id, 'xml'), /documento de teste controlado/);
});

test('rascunho com configuração antiga não consome número e nunca retrocede a sequência', async t => {
    const { service, db, install } = await setup(t, async (_row, _cert, hooks) => ({ transmitir: async () => ({
        autorizada: true, chaveAcesso: hooks.xml.match(/Id="NFe(\d{44})"/)[1], xmlProtocolado: '<nfeProc>teste</nfeProc>'
    }) }));
    await install();
    const stale = await service.create(nfe(), 7);
    await service.saveSettings({ ...settings, nfeNextNumber: 100 });
    await assert.rejects(service.emit(stale.id, 'EMITIR TESTE'), /configuração fiscal mudou/);
    assert.equal((await get(db, 'SELECT COUNT(*) AS total FROM fiscal_sequences')).total, 0);
    const current = await service.create(nfe(), 7);
    assert.equal((await service.emit(current.id, 'EMITIR TESTE')).number, 100);
    await service.saveSettings({ ...settings, nfeNextNumber: 1 });
    const next = await service.create(nfe(), 7);
    assert.equal((await service.emit(next.id, 'EMITIR TESTE')).number, 101);
});

test('pedido válido só aceita uma nota ativa de cada tipo; rascunho pode ser descartado', async t => {
    const { service, db } = await setup(t);
    await sql(db, "INSERT INTO orders VALUES(42,'#ATOS-1234','Teste',30.3,'Em Produção')");
    await assert.rejects(service.create({ ...nfe(), orderId: 999 }, 7), /inexistente/);
    const draft = await service.create({ ...nfe(), orderId: 42 }, 7);
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
    await service.create({ ...nfse(), orderId: 42 }, 7);
    await service.discard(draft.id);
    await service.create({ ...nfe(), orderId: 42 }, 7);
    assert.equal((await service.orders())[0].tracking_code, '#ATOS-1234');
});

test('todas as rotas exigem administrador e erros de SDK nunca expõem dados sensíveis', async t => {
    const app = express(); app.use(express.json());
    const router = createFiscalRouter({
        access: () => 'enabled',
        authenticateToken: (req, res, next) => { if (!req.headers.authorization) return res.sendStatus(401); req.user = { id: 7, role: req.headers.authorization }; next(); },
        authorizeRole: () => (req, res, next) => req.user.role === 'admin' ? next() : res.sendStatus(403),
        service: { getSettings: async () => ({ certificate_configured: false }), emit: async () => { throw new Error('password=secret'); } }
    });
    app.use('/api', router);
    const server = await new Promise(resolve => { const listener = app.listen(0, '127.0.0.1', () => resolve(listener)); });
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/api/fiscal`;
    assert.equal((await fetch(url + '/settings')).status, 401);
    assert.equal((await fetch(url + '/settings', { headers: { authorization: 'designer' } })).status, 403);
    const response = await fetch(url + '/settings', { headers: { authorization: 'admin' } });
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    const failed = await fetch(url + '/documents/1/emit', { method: 'POST', headers: { authorization: 'admin', 'content-type': 'application/json' }, body: '{}' });
    assert.equal(failed.status, 502); assert.doesNotMatch(await failed.text(), /password|secret/);
});
