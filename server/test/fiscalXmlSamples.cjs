// Offline helper for validateFiscal.py. No API, database or transport.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { DefaultXmlSigner } = require('@brasil-fiscal/nfe');
const { NFSeXmlSigner } = require('@brasil-fiscal/nfse');
const { normalizeDraft, normalizeSettings, buildPayload, buildNfeXml, buildDpsXml, buildServiceCancellation, serviceLayout, loadCertificate } = require('../services/fiscal');
const { nfe, nfse, settings } = require('./fiscalFixtures');

const input = JSON.parse(readFileSync(0, 'utf8'));
const pfx = Buffer.from(input.valid, 'base64');
const cert = loadCertificate(pfx, input.password);
assert.equal(cert.cnpj, settings.cnpj);
assert.throws(() => loadCertificate(pfx, 'incorrect'), /Certificado inválido/);
assert.throws(() => loadCertificate(Buffer.from(input.expired, 'base64'), input.password), /Certificado inválido/);
assert.throws(() => loadCertificate(Buffer.from('invalid'), input.password), /Certificado inválido/);

const samples = [];
for (const ambiente of ['homologacao', 'producao']) {
    const config = normalizeSettings({ ...settings, ambiente });
    const payload = body => buildPayload(normalizeDraft(body), config, { serie: 1, numero: 31 });
    for (const csosn of ['102', '103', '300', '400']) {
        const body = nfe();
        body.items[0].csosn = csosn;
        body.items[0].descricao = "Teste d'água & revisão";
        samples.push(['NF-e ' + csosn, ambiente, new DefaultXmlSigner().sign(buildNfeXml(payload(body)), cert)]);
    }
    const dps = payload({ ...nfse(), description: "Serviço d'água & revisão" });
    samples.push(['DPS', ambiente, new NFSeXmlSigner().sign(buildDpsXml(dps), cert)]);
    const event = buildServiceCancellation({
        chaveAcesso: '1'.repeat(50), autorCnpj: config.cnpj, ambiente: dps.ambiente,
        cMotivo: 9, xMotivo: "Cancelamento de serviço d'água"
    }, serviceLayout(ambiente));
    samples.push(['Cancelamento', ambiente, new NFSeXmlSigner('infPedReg', 'pedRegEvento').sign(event, cert)]);
    // Structural probes of SDK capability only. Never use fixture classifications in the ERP.
    if (ambiente === 'homologacao') {
        const product = payload(nfe());
        product.produtos[0].ibsCbs = { cst: '000', cClassTrib: '000001', baseCalculo: 30.30, pIBSUF: 0.1, pIBSMun: 0, pCBS: 0.9 };
        samples.push(['NF-e IBS/CBS', ambiente, new DefaultXmlSigner().sign(buildNfeXml(product), cert)]);
        const service = payload(nfse());
        service.ibsCbs = { cst: '000', cClassTrib: '000001', cIndOp: '100101', indicadorConsumidorFinal: 1 };
        samples.push(['DPS IBS/CBS', ambiente, new NFSeXmlSigner().sign(buildDpsXml(service), cert)]);
    }
}
process.stdout.write(JSON.stringify(samples));
