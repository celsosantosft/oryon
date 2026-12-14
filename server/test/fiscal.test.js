const test = require('node:test');
const assert = require('node:assert/strict');
const sqlite3 = require('sqlite3');
const express = require('express');
const { createFiscalService, normalizeDraft, normalizeSettings, buildPayload, buildNfeXml, buildDpsXml, serviceLayout } = require('../services/fiscal');
const { createFiscalRouter } = require('../routes/fiscal');
const { DefaultXmlBuilder } = require('@brasil-fiscal/nfe');

const { addr, settings, nfe, nfse } = require('./fiscalFixtures');
const cert = { cnpj: settings.cnpj, pfx: Buffer.from('test-only'), password: 'test-password', notAfter: new Date('2099-01-01') };
const sql = (db, query, params = []) => new Promise((resolve, reject) => db.run(query, params, error => error ? reject(error) : resolve()));
const get = (db, query, params = []) => new Promise((resolve, reject) => db.get(query, params, (error, row) => error ? reject(error) : resolve(row)));

async function setup(t, clientFactory) {
    const db = new sqlite3.Database(':memory:');
    t.after(() => new Promise(resolve => db.close(resolve)));
    await sql(db, `CREATE TABLE orders(id INTEGER PRIMARY KEY,tracking_code TEXT,client_name TEXT,total_price REAL,status TEXT,
        client_id INTEGER, product_type TEXT, fabric_type TEXT, sizes_json TEXT, unit_price REAL, discount REAL)`);
    await sql(db, 'CREATE TABLE clients(id INTEGER PRIMARY KEY,document TEXT)');
    await sql(db, `CREATE TABLE order_product_lines(order_id INTEGER,sort_order INTEGER,product_type TEXT,
        fabric_type TEXT,sizes_json TEXT,unit_price REAL,total_price REAL,id INTEGER PRIMARY KEY)`);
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
    assert.equal(await fiscalAccess(db, 'test', { fiscalControl:'owner',fiscalMode:'enabled' }), 'enabled');
    process.env.FISCAL_MODULE_MODE = 'enabled';
    assert.equal(await fiscalAccess(db, 'test', { fiscalControl:'owner',fiscalMode:'disabled' }), 'disabled');
});

test('04: validade, histórico e teste de conexão usam apenas a configuração da empresa', async t => {
    const { certificateStatus } = require('../services/fiscalSetup');
    const { db, service } = await setup(t, async () => ({
        statusServico: async ({ modelo }) => {
            assert.equal(modelo, '55');
            return { emOperacao: true, cStat: '107' };
        }
    }));
    const now = Date.parse('2026-12-14T12:00:00Z');
    for (const days of [0, 1, 7, 15, 30, 31]) {
        const metadata = certificateStatus({ certificate_encrypted: 'test', certificate_expires: new Date(now + days * 86400000).toISOString() }, now);
        assert.equal(metadata.alertDays, days > 0 && days <= 30 ? days : null);
        assert.equal(metadata.status, days === 0 ? 'expired' : days <= 30 ? 'expiring' : 'valid');
    }
    assert.equal((await service.getSettings()).certificate.status, 'missing');
    await assert.rejects(service.testConnection('nfe'), /Instale/);
    await service.saveCertificate({ pfx_base64: cert.pfx.toString('base64'), password: cert.password }, 7);
    await service.saveCertificate({ pfx_base64: cert.pfx.toString('base64'), password: cert.password }, 8);
    const state = await service.getSettings();
    assert.equal(state.certificate.status, 'valid');
    assert.equal(state.certificate_history.length, 2);
    assert.equal((await get(db, 'SELECT actor_id FROM fiscal_certificate_history ORDER BY id DESC LIMIT 1')).actor_id, 8);
    assert.deepEqual(state.readiness.nfe, { issues: [], nextNumber: 31 });
    assert.doesNotMatch(JSON.stringify(state), /test-password|certificate_encrypted/);
    assert.deepEqual(await service.testConnection('nfe'), { ok: true, code: '107' });
    assert.equal((await service.list('nfe')).length, 0);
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
    const dps = buildDpsXml(buildPayload(normalizeDraft(nfse()), config, { serie: 1, numero: 51 }));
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
        consultarProtocolo: async key => {
            await hooks.afterSend(`<retConsSitNFe><cStat>100</cStat><protNFe><infProt><tpAmb>2</tpAmb><chNFe>${key}</chNFe><cStat>100</cStat><nProt>123</nProt></infProt></protNFe></retConsSitNFe>`);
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
    const xmlNfse = `<NFSe><infNFSe Id="NFS${'1'.repeat(50)}"/></NFSe>`;
    const { service, install } = await setup(t, async () => ({
        emitir: async payload => { assert.equal(payload.ambiente, 2); return { autorizada: true, chaveAcesso: '1'.repeat(50), xmlNfse }; },
        consultar: async () => ({ encontrada: true, xmlNfse }),
        consultarEventos: async () => ({ eventos: ['<evento><e101101/></evento>'] })
    }));
    await install();
    const draft = await service.create(nfse(), 7);
    const issued = await service.emit(draft.id, 'EMITIR TESTE');
    assert.equal(issued.dps_number, 51);
    assert.equal(issued.number, null);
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

test('03C: DPS 1.02 preserva competência local, finalidade e versão dos documentos anteriores', () => {
    const payload = buildPayload(normalizeDraft(nfse()), settings, { serie: 1, numero: 51 });
    const dataEmissao = new Date('2026-12-14T00:30:00Z');
    const xml = buildDpsXml({ ...payload, dataEmissao });
    assert.match(xml, /<DPS [^>]*versao="1\.02"/);
    assert.match(xml, /<dCompet>2026-12-13<\/dCompet>/);
    assert.match(xml, /<finNFSe>0<\/finNFSe>/);
    assert.match(xml, /<indDest>0<\/indDest>/);
    assert.match(buildDpsXml({ ...payload, competencia: '2026-12-01' }), /<dCompet>2026-12-01</);
    assert.equal(serviceLayout('producao', xml), '1.02');
    assert.equal(serviceLayout('producao', '<DPS versao="1.00">'), '1.01');
    assert.equal(serviceLayout('homologacao', '<DPS versao="1.00">'), '1.02');
    assert.throws(() => normalizeDraft({ ...nfe(), recipient: { ...nfe().recipient, document: 'ABC52998224725' } }), /alfanumérico/);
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
        if (body.pedidoRegistroEventoXmlGZipB64) {
            assert.equal(url, 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse/' + '1'.repeat(50) + '/eventos');
            const event = gunzipBase64(body.pedidoRegistroEventoXmlGZipB64);
            assert.match(event, /<pedRegEvento [^>]*versao="1\.02"/);
            assert.match(event, /d'água &amp; revisão/);
            assert.match(event, /<Signature\b/);
            return { statusCode: 201, body: JSON.stringify({ eventoXmlGZipB64: gzipBase64('<evento/>') }) };
        }
        assert.equal(url, 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional/nfse');
        const stored = await get(db, 'SELECT dps_id FROM fiscal_documents');
        const xml = gunzipBase64(body.dpsXmlGZipB64);
        assert.match(xml, /<DPS [^>]*versao="1\.02"/);
        assert.ok(xml.includes(`Id="${stored.dps_id}"`));
        assert.match(xml, /<Signature\b/);
        assert.match(xml, /<tpAmb>2<\/tpAmb>/);
        return { statusCode: 201, body: JSON.stringify({ chaveAcesso: '1'.repeat(50), idDps: stored.dps_id,
            nfseXmlGZipB64: gzipBase64(`<NFSe><infNFSe Id="NFS${'1'.repeat(50)}">documento de teste controlado</infNFSe></NFSe>`) }) };
    };
    const draft = await service.create(nfse(), 7);
    assert.equal((await service.emit(draft.id, 'EMITIR TESTE')).status, 'authorized');
    assert.match(await service.download(draft.id, 'xml'), /documento de teste controlado/);
    assert.equal((await service.cancel(draft.id, "Teste d'água & revisão", 7)).status, 'cancelled');
});

test('rascunho com configuração antiga não consome número e nunca retrocede a sequência', async t => {
    const { service, db, install } = await setup(t, async (_row, _cert, hooks) => ({ transmitir: async () => ({
        autorizada: true, protocolo: '123', chaveAcesso: hooks.xml.match(/Id="NFe(\d{44})"/)[1], xmlProtocolado: '<nfeProc>teste</nfeProc>'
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
    await sql(db, "INSERT INTO orders(id,tracking_code,client_name,total_price,status) VALUES(42,'#ATOS-1234','Destinatário de teste',30.3,'Em Produção')");
    await assert.rejects(service.create({ ...nfe(), orderId: 999 }, 7), /inexistente/);
    const draft = await service.create({ ...nfe(), orderId: 42 }, 7);
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
    await service.create({ ...nfse(), orderId: 42 }, 7);
    await service.discard(draft.id);
    await service.create({ ...nfe(), orderId: 42 }, 7);
    assert.equal((await service.orders())[0].tracking_code, '#ATOS-1234');
});

const approved = hooks => ({
    autorizada: true, chaveAcesso: hooks.xml.match(/Id="NFe(\d{44})"/)[1],
    protocolo: '123456789012345', xmlProtocolado: '<nfeProc/>'
});
async function linkedOrder(db) {
    await sql(db, `INSERT INTO orders(id,tracking_code,client_name,total_price,status,product_type,sizes_json)
        VALUES(42,'P42','Destinatário de teste',30.3,'Ativo','Item','{"M":3}')`);
}

test('F01: consulta antiga não reverte cancelamento confirmado', async t => {
    const started = Promise.withResolvers();
    const response = Promise.withResolvers();
    const { service, install } = await setup(t, async (_row, _cert, hooks) => ({
        transmitir: async () => approved(hooks),
        consultarProtocolo: () => { started.resolve(); return response.promise; },
        cancelar: async () => ({ cStat: '135', nProt: '456' })
    }));
    await install();
    const { id } = await service.create(nfe(), 7);
    await service.emit(id, 'EMITIR TESTE');
    const pending = service.consult(id);
    await started.promise;
    await service.cancel(id, 'Cancelamento confirmado em teste', 7);
    response.resolve({ codigoStatus: '100', motivo: 'Antiga' });
    assert.equal((await pending).status, 'cancelled');
    assert.equal((await service.list('nfe'))[0].status, 'cancelled');
});

test('F02: pedido cancelado, alterado ou divergente não consome número', async t => {
    const { db, service, install } = await setup(t, async () => { throw Error('Não deve transmitir'); });
    await install();
    await linkedOrder(db);
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    for (const change of ["status='Cancelado'", "status='Ativo',total_price=999", "total_price=30.3,client_name='Outro'",
        "client_name='Destinatário de teste',product_type='Outro produto'"]) {
        await sql(db, 'UPDATE orders SET ' + change);
        await assert.rejects(service.emit(id, 'EMITIR TESTE'), /pedido/i);
    }
    await service.discard(id);
    await sql(db, 'UPDATE orders SET total_price=999');
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /valor/i);
    assert.equal((await get(db, 'SELECT count(*) AS n FROM fiscal_sequences')).n, 0);
});

test('F03: encerrar só tentativa sem envio, manter número e liberar o vínculo uma vez', async t => {
    let attempts = 0;
    const { db, service, install } = await setup(t, async () => {
        if (!attempts++) throw Error('preparação');
        return { transmitir: async () => { throw Error('timeout'); } };
    });
    await install();
    await linkedOrder(db);
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    assert.equal((await service.emit(id, 'EMITIR TESTE')).status, 'blocked');
    const closed = await service.retire(id, 7);
    assert.equal(closed.number, 31);
    assert.equal(closed.order_id, 42);
    assert.equal(closed.status, 'retired');
    await assert.rejects(service.retire(id, 7), { status: 409 });
    const next = await service.create({ ...nfe(), orderId: 42 }, 7);
    const pending = await service.emit(next.id, 'EMITIR TESTE');
    assert.equal(pending.number, 32);
    assert.equal(pending.status, 'review');
    await assert.rejects(service.retire(next.id, 7), { status: 409 });
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
});

test('F02: alteração nas linhas durante a preparação impede o transporte', async t => {
    let sends = 0;
    const { db, service, install } = await setup(t, async () => {
        await sql(db, "UPDATE order_product_lines SET product_type='Alterado'");
        return { transmitir: async () => { sends++; } };
    });
    await install();
    await linkedOrder(db);
    await sql(db, `INSERT INTO order_product_lines(order_id,product_type,sizes_json) VALUES(42,'Item','{"M":2}')`);
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /quantidade/);
    await sql(db, `UPDATE order_product_lines SET sizes_json='{"M":3}'`);
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    assert.equal((await service.emit(id, 'EMITIR TESTE')).status, 'blocked');
    assert.equal(sends, 0);
});

test('F03: reinício preserva a reserva e só libera preparação vencida sem transmissão', async t => {
    const { db, service, options } = await setup(t);
    await linkedOrder(db);
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    await sql(db, "UPDATE fiscal_documents SET status='preparing',serie=1 WHERE id=?", [id]);
    await assert.rejects(service.retire(id, 7), { status: 409 });
    await sql(db, "UPDATE fiscal_documents SET updated_at=datetime('now','-3 minutes') WHERE id=?", [id]);
    const restarted = createFiscalService(options);
    const [pending] = await restarted.list('nfe');
    assert.equal(pending.number, 31);
    assert.equal(pending.can_retire, true);
    await restarted.retire(id, 7);
    const next = await restarted.create({ ...nfe(), orderId: 42 }, 7);
    await sql(db, "UPDATE fiscal_documents SET status='processing',signed_xml='<NFe/>',updated_at=datetime('now','-3 minutes') WHERE id=?", [next.id]);
    await assert.rejects(restarted.retire(next.id, 7), { status: 409 });
});

test('F01/F05: consulta NFS-e antiga preserva cancelamento e número oficial com prefixo XML', async t => {
    const started = Promise.withResolvers();
    const response = Promise.withResolvers();
    const xmlNfse = `<x:NFSe><x:infNFSe Id="NFS${'1'.repeat(50)}"><x:nNFSe>123456789012345</x:nNFSe></x:infNFSe></x:NFSe>`;
    const { service, install } = await setup(t, async () => ({
        emitir: async () => ({ autorizada: true, chaveAcesso: '1'.repeat(50), xmlNfse }),
        consultar: async () => ({ encontrada: true, xmlNfse }),
        consultarEventos: () => { started.resolve(); return response.promise; },
        cancelar: async () => ({ registrado: true, xmlEvento: '<evento/>' })
    }));
    await install();
    const { id } = await service.create(nfse(), 7);
    await service.emit(id, 'EMITIR TESTE');
    const pending = service.consult(id);
    await started.promise;
    await service.cancel(id, 'Cancelamento da nota de serviço', 7);
    response.resolve({ eventos: [] });
    const result = await pending;
    assert.equal(result.status, 'cancelled');
    assert.equal(result.number, '123456789012345');
});

test('F03: migra o índice legado sem perder vínculo, bloqueio ou controle de duplicidade', async t => {
    const { db, service, options } = await setup(t);
    await linkedOrder(db);
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    await sql(db, "UPDATE fiscal_documents SET status='blocked',number=30,serie=1 WHERE id=?", [id]);
    await sql(db, 'DROP TRIGGER fiscal_reserve_number');
    await sql(db, 'DROP TABLE fiscal_events');
    await sql(db, 'DROP INDEX fiscal_current_order');
    await sql(db, `CREATE UNIQUE INDEX fiscal_order_once ON fiscal_documents(tenant_key,type,environment,order_id)
        WHERE order_id IS NOT NULL AND status <> 'cancelled'`);
    const upgraded = createFiscalService(options);
    await assert.rejects(upgraded.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
    await upgraded.retire(id, 7);
    await upgraded.create({ ...nfe(), orderId: 42 }, 7);
    const reopened = createFiscalService(options);
    const rows = await reopened.list('nfe');
    assert.deepEqual(rows.map(r => [r.order_id, r.status]), [[42, 'draft'], [42, 'retired']]);
    await assert.rejects(reopened.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
});

test('F04: SDK real conserva envelopes e protocolo do cancelamento separados da autorização', async t => {
    const { NodeHttpSefazTransport } = require('@brasil-fiscal/nfe');
    const { db, service, install, options } = await setup(t, async (_row, _cert, hooks) => ({ transmitir: async () => approved(hooks) }));
    await install();
    const { id } = await service.create(nfe(), 7);
    const note = await service.emit(id, 'EMITIR TESTE');
    const privateKey = require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    const real = createFiscalService({ ...options, clientFactory: null, certificateLoader: async () => ({ ...cert, privateKey,
        certPem: '-----BEGIN CERTIFICATE-----\nYWJjZA==\n-----END CERTIFICATE-----' }) });
    const original = NodeHttpSefazTransport.prototype.send;
    t.after(() => { NodeHttpSefazTransport.prototype.send = original; });
    const reply = `<soap:Envelope><soap:Body><retEnvEvento><retEvento><infEvento><chNFe>${note.access_key}</chNFe><tpEvento>110111</tpEvento><cStat>135</cStat><nProt>987654321012345</nProt></infEvento></retEvento></retEnvEvento></soap:Body></soap:Envelope>`;
    NodeHttpSefazTransport.prototype.send = async () => ({ statusCode: 200, xml: reply });
    await real.cancel(id, "Teste d'água & revisão <local>", 8);
    const event = await get(db, "SELECT * FROM fiscal_events WHERE document_id=? AND kind='cancel'", [id]);
    assert.match(event.request_xml, /d'água &amp; revisão &lt;local&gt;/);
    assert.match(event.request_xml, /<Signature/);
    assert.equal(event.response_xml, reply);
    assert.equal(event.protocol, '987654321012345');
    assert.equal(event.created_by, 8);
    assert.equal((await get(db, 'SELECT protocol FROM fiscal_documents')).protocol, '123456789012345');
});

test('F05: resumo e histórico usam nNFSe e preservam série e número da DPS', async t => {
    const xmlNfse = `<NFSe><infNFSe Id="NFS${'1'.repeat(50)}"><nNFSe>777</nNFSe><DPS><infDPS><nDPS>51</nDPS></infDPS></DPS></infNFSe></NFSe>`;
    const { service, install } = await setup(t, async () => ({
        emitir: async () => ({ autorizada: true, chaveAcesso: '1'.repeat(50), xmlNfse })
    }));
    await install();
    const { id } = await service.create(nfse(), 7);
    const result = await service.emit(id, 'EMITIR TESTE');
    assert.equal(result.number, '777');
    assert.equal(result.dps_number, 51);
    assert.equal(result.dps_serie, 1);
    assert.equal((await service.list('nfse'))[0].number, '777');
});

test('03B: SDK e SEFAZ 778 permitem uma correção vinculada, reversível e sem envio automático', async t => {
    const { NodeHttpSefazTransport } = require('@brasil-fiscal/nfe');
    const { db, options, install } = await setup(t);
    await install();
    await linkedOrder(db);
    const privateKey = require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' });
    const service = createFiscalService({ ...options, certificateLoader: async () => ({ ...cert, privateKey,
        certPem: '-----BEGIN CERTIFICATE-----\nYWJjZA==\n-----END CERTIFICATE-----' }) });
    const original = NodeHttpSefazTransport.prototype.send;
    t.after(() => { NodeHttpSefazTransport.prototype.send = original; });
    let sends = 0;
    NodeHttpSefazTransport.prototype.send = async req => {
        sends++;
        const key = req.xml.match(/Id="NFe(\d{44})"/)[1];
        return { statusCode: 200, xml: `<soap:Envelope><soap:Body><retEnviNFe><cStat>104</cStat><protNFe><infProt><tpAmb>2</tpAmb><chNFe>${key}</chNFe><cStat>778</cStat><xMotivo>NCM inexistente</xMotivo></infProt></protNFe></retEnviNFe></soap:Body></soap:Envelope>` };
    };
    const { id } = await service.create({ ...nfe(), orderId: 42 }, 7);
    const result = await service.emit(id, 'EMITIR TESTE');
    assert.equal(result.status, 'rejected', result.message);
    assert.match(result.message, /778.*NCM/);
    await assert.rejects(service.emit(id, 'EMITIR TESTE'), { status: 409 });
    const form = await service.correction(id);
    assert.equal(form.items[0].pisCst, '08');
    assert.equal(form.recipient.document, nfe().recipient.document);
    assert.equal(form.orderId, 42);
    const save = (changes = {}) => service.create({ ...form, request_key: crypto.randomUUID(), ...changes }, 8, id);
    await assert.rejects(save({ orderId: '' }), /pedido/);
    await assert.rejects(service.create({ ...nfe(), orderId: 42 }, 7), /já possui/);
    form.items[0].ncm = '61091001';
    const results = await Promise.allSettled([save(), save()]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
    const draft = results.find(r => r.status === 'fulfilled').value;
    assert.equal(draft.status, 'draft');
    assert.equal(draft.correction_of, id);
    assert.equal(draft.number, null);
    await service.discard(draft.id);
    assert.equal((await service.list('nfe'))[0].status, 'rejected');
    const corrected = await save();
    assert.equal(sends, 1);
    assert.equal((await service.emit(corrected.id, 'EMITIR TESTE')).number, 32);
    const preserved = await get(db, 'SELECT * FROM fiscal_documents WHERE id=?', [id]);
    assert.equal(preserved.status, 'corrected');
    assert.match(preserved.signed_xml, /61091000/);
    assert.match(preserved.event_xml, /778/);
    assert.equal(preserved.number, 31);
});

test('03B: duplicidade, protocolo divergente, código desconhecido e consulta 217 não liberam outra emissão', async t => {
    let code;
    const { db, service, install } = await setup(t, async (_row, _cert, hooks) => ({
        transmitir: async () => {
            await hooks.afterSend(`<protNFe><tpAmb>2</tpAmb><chNFe>outra</chNFe><cStat>${code}</cStat></protNFe>`);
            throw Object.assign(Error('interno'), { name: 'SefazRejectError', cStat: code, xMotivo: 'Teste' });
        },
        consultarProtocolo: async () => { throw Object.assign(Error('interno'), { name: 'SefazRejectError', cStat: '217' }); }
    }));
    await install();
    for (code of ['204','539','778','108','105','999']) {
        const { id } = await service.create(nfe(), 7);
        assert.equal((await service.emit(id, 'EMITIR TESTE')).status, 'review');
        await assert.rejects(service.consult(id, 7), /217/);
        await assert.rejects(service.correction(id), { status: 409 });
        await assert.rejects(service.retire(id, 7), { status: 409 });
    }
    assert.equal((await get(db, "SELECT COUNT(*) AS n FROM fiscal_events WHERE kind='consult_pending' AND result_code='217'")).n, 6);
});

test('03B: NFS-e só permite corrigir erros estruturados reconhecidos, nunca repassa corpo bruto', async t => {
    const { NFSeRejectError } = require('@brasil-fiscal/nfse');
    let error;
    const { service, install } = await setup(t, async () => ({ emitir: async () => { throw error; } }));
    await install();
    const known = { codigo: 'E0312', descricao: 'Código de serviço inválido' };
    for (const [http, errors, expected] of [[400,[known],'rejected'], [503,[known],'review'],
        [400,[known,{codigo:'E9999',descricao:'Teste'}],'review'], [400,[{descricao:'segredo'}],'review']]) {
        error = new NFSeRejectError(http, errors, 'segredo');
        const { id } = await service.create(nfse(), 7);
        const result = await service.emit(id, 'EMITIR TESTE');
        assert.equal(result.status, expected);
        assert.doesNotMatch(result.message, /segredo/);
        if (expected === 'rejected') {
            const form = await service.correction(id);
            assert.equal(form.service.codigoTributacaoNacional, '010501');
            assert.equal((await service.create({ ...form, request_key: crypto.randomUUID() }, 7, id)).status, 'draft');
        } else await assert.rejects(service.correction(id), { status: 409 });
    }
});

test('03B: timeout da NFS-e e DPS ausente permitem nova consulta da mesma DPS, sem retransmitir', async t => {
    let sends = 0;
    const keys = [];
    const key = '1'.repeat(50);
    const { service, install } = await setup(t, async () => ({
        emitir: async () => { sends++; throw Error('timeout'); },
        consultarPorDps: async dps => { keys.push(dps); return { chaveAcesso: keys.length > 1 ? key : '' }; },
        consultar: async () => ({ encontrada: true, chaveAcesso: key, xmlNfse: `<NFSe><infNFSe Id="NFS${key}"><nNFSe>123</nNFSe></infNFSe></NFSe>` }),
        consultarEventos: async () => ({ eventos: [] })
    }));
    await install();
    const { id } = await service.create(nfse(), 7);
    assert.equal((await service.emit(id, 'EMITIR TESTE')).status, 'review');
    await assert.rejects(service.consult(id, 7), /DPS/);
    await assert.rejects(service.correction(id), { status: 409 });
    assert.equal((await service.consult(id, 7)).number, '123');
    assert.ok(keys[0] && keys[0] === keys[1]);
    assert.equal(sends, 1);
});

test('03B: transporte NFS-e aplica TLS e interrompe a requisição no limite sem repetir', async t => {
    const https = require('node:https');
    const { EventEmitter } = require('node:events');
    const { TimedNFSeTransport } = require('../services/fiscalTransport');
    const abort = new AbortController();
    t.mock.method(AbortSignal, 'timeout', ms => { assert.equal(ms, 30000); return abort.signal; });
    const request = t.mock.method(https, 'request', (url, options) => {
        assert.equal(options.rejectUnauthorized, true);
        assert.equal(options.signal, abort.signal);
        const req = new EventEmitter();
        req.end = () => {
            options.signal.addEventListener('abort', () => req.emit('error', Error('timeout')));
            abort.abort();
        };
        return req;
    });
    await assert.rejects(new TimedNFSeTransport().postJson('https://example.invalid', {}, cert), /timeout/);
    assert.equal(request.mock.callCount(), 1);
});

test('03B: XML de outra NFS-e não conclui autorização nem recuperação', async t => {
    const key = '1'.repeat(50);
    const xmlNfse = `<NFSe><infNFSe Id="NFS${'2'.repeat(50)}"/></NFSe>`;
    const { service, install } = await setup(t, async () => ({
        emitir: async () => ({ autorizada: true, chaveAcesso: key, xmlNfse }),
        consultarPorDps: async () => ({ chaveAcesso: key }),
        consultar: async () => ({ encontrada: true, chaveAcesso: key, xmlNfse })
    }));
    await install();
    const { id } = await service.create(nfse(), 7);
    assert.equal((await service.emit(id, 'EMITIR TESTE')).status, 'review');
    await assert.rejects(service.consult(id, 7), /chave consultada/);
    await assert.rejects(service.download(id, 'xml'), { status: 409 });
});

test('todas as rotas exigem administrador e erros de SDK nunca expõem dados sensíveis', async t => {
    const app = express(); app.use(express.json());
    const router = createFiscalRouter({
        access: () => 'enabled',
        authenticateToken: (req, res, next) => { if (!req.headers.authorization) return res.sendStatus(401); req.user = { id: 7, role: req.headers.authorization }; next(); },
        authorizeRole: () => (req, res, next) => req.user.role === 'admin' ? next() : res.sendStatus(403),
        service: { getSettings: async () => ({ certificate_configured: false }), emit: async () => { throw Object.assign(new Error('password=secret'), { status: 409 }); } }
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

test('05: perfis isolados por empresa, sem substituir valores de notas anteriores', async t => {
    const { service, options } = await setup(t);
    const product = { cnpj: settings.cnpj, type:'nfe', name:'Saída', fields:nfe().items[0] };
    const [saved] = await service.saveProfile(product, 1);
    assert.equal(saved.fields.origem,0);
    assert.equal(saved.fields.valorUnitario,undefined);
    await assert.rejects(service.saveProfile({...product,name:' saída '},1),/Já existe/);
    await assert.rejects(service.saveProfile({...product,fields:{...product.fields,csosn:'900'}},1),/CSOSN/);
    const other = createFiscalService({...options,tenantKey:'other'});
    await other.saveSettings(settings);
    assert.deepEqual(await other.profiles(),[]);
    await assert.rejects(other.saveProfile({...product,version:1},1,saved.id),/indisponível/);
    const serviceProfile = { ...product,type:'nfse',fields:nfse().service };
    const rows = await service.saveProfile(serviceProfile,1);
    assert.equal(rows.find(p=>p.type==='nfse').fields.valor,undefined);
    await service.saveProfile({...product,active:false,version:1},2,saved.id);
    assert.equal((await service.profiles()).find(p=>p.id===saved.id).active,false);
    await assert.rejects(service.saveProfile({...product,version:1},2,saved.id),/alterado/);
});

test('06: busca e importa linhas comerciais, preserva dados fiscais em branco e recusa pedido alterado', async t => {
    const {db, service} = await setup(t);
    await sql(db, "INSERT INTO orders(id,tracking_code,client_name,total_price,status) VALUES(42,'PV-123','Destinatário de teste',30.3,'Ativo')");
    await sql(db, `INSERT INTO order_product_lines(order_id,product_type,sizes_json,unit_price) VALUES(42,'Camisa','{"M":1,"P":2}',10.1)`);
    assert.equal((await service.orders('pv-12')).length,1);
    assert.deepEqual(await service.orders('inexistente'),[]);
    const order = await service.orderDetails(42);
    assert.deepEqual(order.items,[{ descricao:'Camisa', quantidade:3, valorUnitario:10.1 }]);
    await sql(db,"UPDATE orders SET product_type='Alterado'");
    await assert.rejects(service.create({...nfe(),orderId:42,orderFingerprint:order.fingerprint},1),/alterado/);
    await sql(db,"UPDATE orders SET status='Cancelado'");
    await assert.rejects(service.orderDetails(42),/cancelado/);
    assert.deepEqual(await service.orders(),[]);
});

test('07: edição exige versão atual, preserva vínculo e impede emissão após revisão desatualizada', async t => {
    const { service } = await setup(t);
    for (const input of [nfe(),nfse()]) {
        const {id, revision} = await service.create(input,1);
        const review = await service.detail(id);
        assert.equal(review.issuer.cnpj, settings.cnpj);
        assert.equal(review.revision, revision);
        assert.doesNotMatch(JSON.stringify(review),/certificate|password/);
        const change = {...review.form,revision,description:'Revisão'};
        await assert.rejects(service.updateDraft(id,{...change,orderId:12}),/Preserve/);
        const updated = await service.updateDraft(id,change);
        assert.notEqual(updated.revision,revision);
        assert.equal((await service.detail(id)).form.description,'Revisão');
        await assert.rejects(service.updateDraft(id,change),/mudou/);
        await assert.rejects(service.emit(id,'EMITIR TESTE',revision),/mudou/);
        await assert.rejects(service.discard(id,revision),/mudou/);
        assert.equal(updated.number,null);
    }
});

test('08: páginas sem sobreposição, período local, filtros e acesso a notas além das 200 recentes', async t => {
    const {service,db} = await setup(t);
    const first = await service.create(nfe(),1);
    await sql(db,`UPDATE fiscal_documents SET created_at='2026-03-02 02:59:59'`);
    await sql(db,`WITH RECURSIVE x(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM x WHERE n<200)
        INSERT INTO fiscal_documents(tenant_key,request_key,type,environment,draft_json,settings_json,created_by,created_at)
        SELECT tenant_key,'copy-'||n,type,environment,draft_json,settings_json,created_by,'2026-03-02 03:00:00' FROM fiscal_documents,x WHERE id=?`,[first.id]);
    const page = await service.history({q:'teste',status:'draft',environment:'homologacao'});
    assert.equal(page.total,201);
    assert.equal(page.documents.length,25);
    const last = await service.history({page:9});
    assert.deepEqual(last.documents.map(d=>d.id),[first.id]);
    assert.equal((await service.history({to:'2026-03-01'})).total,1);
    assert.equal((await service.history({from:'2026-03-02'})).total,200);
    assert.equal((await service.history({environment:'producao'})).total,0);
    await assert.rejects(service.history({page:-1}),/página/);
    await assert.rejects(service.history({from:'2026-02-30'}),/datas/);
});

test('09: eventos exibem a sequência da nota sem envelopes nem dados de outra empresa',async t => {
    const {db,service,options} = await setup(t);
    const {id} = await service.create(nfe(),7);
    await sql(db,"UPDATE fiscal_documents SET status='rejected',message='Revisar item' WHERE id=?",[id]);
    await sql(db,"INSERT INTO fiscal_events(tenant_key,document_id,kind,response_xml) VALUES('test',?,'consult_pending','privado')",[id]);
    await sql(db,"INSERT INTO fiscal_events(tenant_key,document_id,kind,reason) VALUES('other',?,'cancel','privado')",[id]);
    const doc = await service.detail(id);
    assert.deepEqual(doc.events.map(e=>e.kind),['status:rejected','consult_pending']);
    assert.equal(doc.events[0].reason,'Revisar item');
    assert.doesNotMatch(JSON.stringify(doc),/privado|response_xml/);
    await assert.rejects(createFiscalService({...options,tenantKey:'other'}).detail(id),{status:404});
});

test('10: painel separa ambientes e não soma canceladas ou rascunhos no valor autorizado',async t => {
    const {db,service} = await setup(t);
    for (const make of [nfe,nfse]) {
        const {id} = await service.create(make(),1);
        await sql(db,"UPDATE fiscal_documents SET status='authorized' WHERE id=?",[id]);
        const cancelled = await service.create(make(),1);
        await sql(db,"UPDATE fiscal_documents SET status='cancelled',environment='producao' WHERE id=?",[cancelled.id]);
        await service.create(make(),1);
        const {groups} = await service.history({type:make().type});
        assert.equal(groups.length,3);
        assert.equal(groups.find(r=>r.status==='authorized').cents,3030);
        assert.equal(groups.find(r=>r.environment==='producao').cents,0);
        assert.equal(groups.find(r=>r.status==='draft').cents,0);
    }
});

test('11: pacote contábil separa ambientes e inclui índice, XML e cancelamento sem PFX ou rascunhos',async t => {
    const {db,service} = await setup(t);
    const params = {type:'nfe',environment:'homologacao',from:'2026-01-01',to:'2026-01-31'};
    const {id} = await service.create(nfe(),1);
    await sql(db,"UPDATE fiscal_documents SET status='cancelled',authorized_xml='<nota/>',event_xml='<protNFe/>',access_key='123',created_at='2026-01-03 12:00:00' WHERE id=?",[id]);
    await service.create(nfe(),1);
    await assert.rejects(service.accounting(params),/data fiscal/);
    const incomplete = await service.accounting({...params,basis:'created'});
    assert.equal(incomplete.length,2);
    assert.match(incomplete[1].data,/Sem XML de evento/);
    const reply = '<retEvento><chNFe>123</chNFe><tpEvento>110111</tpEvento><cStat>135</cStat></retEvento>';
    await sql(db,"INSERT INTO fiscal_events(tenant_key,document_id,kind,result_code,response_xml) VALUES('test',?,'cancel','135',?)",[id,reply]);
    const files = await service.accounting({...params,basis:'created'});
    await sql(db,"UPDATE fiscal_documents SET authorized_xml='<infNFe><dhEmi>2026-02-01T23:00:00-03:00</dhEmi></infNFe>' WHERE id=?",[id]);
    await assert.rejects(service.accounting(params),{status:404});
    assert.equal((await service.accounting({...params,from:'2026-02-01',to:'2026-02-01'})).length,3);
    assert.equal(files.length,3);
    assert.deepEqual(files.slice(0,2).map(f=>f.data),['<nota/>',reply]);
    assert.match(files[2].data,/Cancelada;Anexo/);
    assert.doesNotMatch(JSON.stringify(files),/password|certificate|Destinatário/);
    await assert.rejects(service.accounting({...params,environment:'producao'}),{status:404});
    await assert.rejects(service.accounting({...params,to:''}),{status:400});
});

test('12: lembretes são opcionais, individuais, locais e limitados ao ambiente do emitente',async t => {
    const {service,db} = await setup(t,async () => assert.fail('não deve acessar provedor'));
    assert.deepEqual(await service.alerts(7),{enabled:false});
    const {id} = await service.create(nfe(),1);
    await sql(db,"UPDATE fiscal_documents SET created_at=datetime('now','-8 days') WHERE id=?",[id]);
    await service.create(nfe(),7);
    const pref = {cnpj:settings.cnpj,enabled:true};
    assert.deepEqual((await service.alerts(7,pref)).pending,[{type:'nfe',status:'draft',count:1}]);
    assert.deepEqual(await service.alerts(8),{enabled:false});
    await assert.rejects(service.alerts(7,{...pref,cnpj:'outro'}),/empresa/);
    await sql(db,"UPDATE fiscal_documents SET environment='producao'");
    assert.deepEqual((await service.alerts(7)).pending,[]);
    assert.deepEqual(await service.alerts(7,{...pref,enabled:false}),{enabled:false});
});

test('13: evidências locais exigem XML autorizado, homologação e mesmo município emissor',async t => {
    const {service,db} = await setup(t);
    const {id} = await service.create(nfe(),1);
    await service.create(nfse(),1);
    assert.deepEqual(await service.validationHistory(),[]);
    await sql(db,"UPDATE fiscal_documents SET status='authorized',authorized_xml='<nota/>' WHERE id=?",[id]);
    await sql(db,"INSERT INTO fiscal_events(tenant_key,document_id,kind) VALUES('test',?,'consult')",[id]);
    const [row] = await service.validationHistory();
    assert.equal(row.consulted,true);
    assert.match(row.operations[0],/CFOP 5101/);
    assert.doesNotMatch(JSON.stringify(row),/Destinatário|recipient|password/);
    await sql(db,"UPDATE fiscal_documents SET environment='producao'");
    assert.deepEqual(await service.validationHistory(),[]);
    await sql(db,"UPDATE fiscal_documents SET environment='homologacao',settings_json=json_set(settings_json,'$.endereco.codigoMunicipio','2300000')");
    assert.deepEqual(await service.validationHistory(),[]);
});

test('permissões: histórico apenas para leitura e novos endpoints negados quando desativado', async t => {
    const {service} = await setup(t);
    const {id} = await service.create(nfe(),1);
    await assert.rejects(service.create({...nfe(),issuerCnpj:settings.cnpj,environment:'producao'},1),{status:409});
    let mode = 'history';
    const app = express();
    app.use(createFiscalRouter({service,access:()=>mode,authenticateToken:(req,res,next)=>{req.user={id:1};next();},authorizeRole:()=> (req,res,next)=>next()}));
    const server = await new Promise(resolve => { const s = app.listen(0,'127.0.0.1',()=>resolve(s)); });
    t.after(()=>new Promise(resolve=>server.close(resolve)));
    const status = async (path,method='GET') => (await fetch('http://127.0.0.1:'+server.address().port+'/fiscal/'+path,{method})).status;
    assert.equal(await status('documents/'+id),200);
    assert.equal(await status('documents/'+id,'PUT'),403);
    for (const path of ['profiles','alerts','accounting','validation-history','orders/1','documents/1/correction']) assert.equal(await status(path),403);
    mode='disabled';
    for (const path of ['documents','documents/1','documents/1/download/xml','orders','settings']) assert.equal(await status(path),403);
});

test('14: permissão de produção é dinâmica e exige homologação separada por empresa, município e tipo', async t => {
    const calls = [];
    const { db,options,install } = await setup(t, async (row,_cert,hooks) => ({
        transmitir: async () => { calls.push(row.environment); return approved(hooks); }
    }));
    const policy = { enabled:true, requireTest:true, cnpj:settings.cnpj };
    const service = createFiscalService({...options,productionPolicy:()=>policy});
    const live = {...settings,ambiente:'producao'};
    await install();
    await assert.rejects(service.saveSettings(live),/homologação/);
    const trial = await service.create(nfe(),7);
    assert.equal((await service.emit(trial.id,'EMITIR TESTE')).status,'authorized');
    assert.deepEqual((await service.getSettings()).production_types,['nfe']);
    await assert.rejects(service.saveSettings({...live,endereco:{...settings.endereco,codigoMunicipio:'2300000'}}),/homologação/);
    policy.cnpj = '00000000000000';
    await assert.rejects(service.saveSettings(live),/CNPJ/);
    policy.cnpj = settings.cnpj;
    const other = createFiscalService({...options,tenantKey:'another',productionPolicy:()=>policy});
    await assert.rejects(other.saveSettings(live),/homologação/);
    await service.saveSettings(live);
    await assert.rejects(service.create(nfse(),7),/NFS-e/);
    const real = await service.create(nfe(),7);
    await assert.rejects(service.emit(real.id,'EMITIR TESTE'),/ambiente/);
    policy.enabled = false;
    await assert.rejects(service.emit(real.id,'EMITIR NOTA FISCAL'),{status:403});
    await assert.rejects(service.create(nfe(),7),{status:403});
    assert.equal((await service.detail(real.id)).number,null);
    assert.deepEqual(calls,['homologacao']);
    policy.enabled = true;
    assert.equal((await service.emit(real.id,'EMITIR NOTA FISCAL')).status,'authorized');
    assert.deepEqual(calls,['homologacao','producao']);
    policy.enabled = false;
    await assert.rejects(service.cancel(real.id,'Cancelar documento de teste',7),{status:403});
    await assert.rejects(service.consult(real.id,7),{status:403});
    assert.equal((await service.detail(real.id)).status,'authorized');
    assert.equal((await get(db,"SELECT count(*) n FROM fiscal_documents WHERE environment='producao'")).n,1);
    await service.saveSettings(settings);
});

test('14: revogação durante a preparação impede o transporte e preserva o número reservado', async t => {
    const policy = {enabled:true,requireTest:true};
    let transmitted = false;
    const {options,install} = await setup(t,async(row,_cert,hooks)=>{
        if (row.environment === 'producao') policy.enabled = false;
        return {transmitir:async()=>{ if (row.environment === 'producao') transmitted=true; return approved(hooks); }};
    });
    const service = createFiscalService({...options,productionPolicy:()=>policy});
    await install();
    await service.emit((await service.create(nfe(),7)).id,'EMITIR TESTE');
    await service.saveSettings({...settings,ambiente:'producao'});
    const {id}=await service.create(nfe(),7);
    const result=await service.emit(id,'EMITIR NOTA FISCAL');
    assert.equal(result.status,'blocked');
    assert.equal(result.number,31);
    assert.equal(transmitted,false);
});

test('14: instalação vinculada respeita o proprietário mesmo com variável global de produção', t => {
    const { productionPolicy } = require('../services/fiscalAccess');
    const old = process.env.FISCAL_PRODUCTION_ENABLED;
    t.after(()=>{ if(old === undefined) delete process.env.FISCAL_PRODUCTION_ENABLED; else process.env.FISCAL_PRODUCTION_ENABLED=old; });
    process.env.FISCAL_PRODUCTION_ENABLED='1';
    const profile={fiscalControl:'owner',fiscalMode:'production',companyDocument:'11.222.333/0001-81'};
    assert.deepEqual(productionPolicy(profile),{enabled:true,requireTest:true,cnpj:settings.cnpj});
    for (const mode of ['enabled','disabled','history','auto']) assert.equal(productionPolicy({...profile,fiscalMode:mode}).enabled,false);
    assert.equal(productionPolicy({...profile,accessStatus:'suspended'}).enabled,false);
});

test('14: NFS-e homologada habilita somente serviços, com nova confirmação em produção',async t=>{
    const seen=[];
    const {options,install}=await setup(t,async()=>({
        emitir:async payload=>{
            seen.push(payload.ambiente);
            const key=String(payload.ambiente).repeat(50);
            return {autorizada:true,chaveAcesso:key,xmlNfse:`<NFSe><infNFSe Id="NFS${key}"><nNFSe>101</nNFSe></infNFSe></NFSe>`};
        }
    }));
    const service=createFiscalService({...options,productionPolicy:()=>({enabled:true,requireTest:true})});
    await install();
    const trial=await service.create(nfse(),7);
    await service.emit(trial.id,'EMITIR TESTE');
    const config=await service.saveSettings({...settings,ambiente:'producao'});
    assert.deepEqual(config.production_types,['nfse']);
    await assert.rejects(service.create(nfe(),7),/NF-e/);
    const live=await service.create(nfse(),7);
    await assert.rejects(service.emit(live.id,'EMITIR TESTE'),/ambiente/);
    assert.equal((await service.emit(live.id,'EMITIR NOTA FISCAL')).status,'authorized');
    assert.deepEqual(seen,[2,1]);
    assert.equal((await service.detail(trial.id)).environment,'homologacao');
});
