const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { NFeCore, DefaultXmlBuilder, NodeHttpSefazTransport } = require('@brasil-fiscal/nfe');
const { NFSeCore, DefaultNFSeXmlBuilder } = require('@brasil-fiscal/nfse');
const { isValidCnpj, isValidCpf, UF_CODES } = require('@brasil-fiscal/core');
const { encryptCredential, decryptCredential } = require('./googleCalendarClient');

function fail(message, status = 400) { throw Object.assign(new Error(message), { status }); }
function text(value, label, max = 200) {
    const result = String(value ?? '').trim();
    if (!result || result.length > max || /[\x00-\x1f]/.test(result)) fail(`Confira ${label}.`);
    return result;
}
function digits(value, size, label) {
    const result = String(value ?? '').replace(/\D/g, '');
    if (result.length !== size) fail(`Confira ${label}.`);
    return result;
}
function number(value, label, min = 0, max = 999999999, integer = false) {
    if (!['string', 'number'].includes(typeof value) || String(value).trim() === '') fail(`Informe ${label}.`);
    const result = Number(value);
    if (!Number.isFinite(result) || result < min || result > max || (integer && !Number.isSafeInteger(result))) fail(`Confira ${label}.`);
    return result;
}
function choice(value, values, label) {
    if (!values.includes(String(value))) fail(`Confira ${label}.`);
    return String(value);
}
const money = value => Math.round((value + Number.EPSILON) * 100) / 100;
function address(value = {}) {
    if (value.codigoMunicipio && value.uf && !String(value.codigoMunicipio).startsWith(UF_CODES[value.uf])) fail('O código IBGE não corresponde à UF.');
    return {
        logradouro: text(value.logradouro, 'o logradouro'), numero: text(value.numero, 'o número', 60),
        bairro: text(value.bairro, 'o bairro'), municipio: text(value.municipio, 'a cidade'),
        codigoMunicipio: digits(value.codigoMunicipio, 7, 'o código IBGE'),
        uf: choice(value.uf, Object.keys(UF_CODES), 'a UF'), cep: digits(value.cep, 8, 'o CEP')
    };
}
function document(value) {
    const doc = String(value ?? '').replace(/\D/g, '');
    if (doc.length === 14 && isValidCnpj(doc)) return { cnpj: doc };
    if (doc.length === 11 && isValidCpf(doc)) return { cpf: doc };
    fail('Informe um CPF ou CNPJ válido para o destinatário.');
}
function normalizeSettings(body) {
    const cnpj = digits(body.cnpj, 14, 'o CNPJ');
    if (!isValidCnpj(cnpj)) fail('CNPJ do emitente inválido.');
    return {
        cnpj, razaoSocial: text(body.razaoSocial, 'a razão social'),
        inscricaoEstadual: String(body.inscricaoEstadual || '').trim().slice(0, 20),
        inscricaoMunicipal: String(body.inscricaoMunicipal || '').trim().slice(0, 20),
        regimeTributario: Number(choice(body.regimeTributario, ['1', '2', '3', '4'], 'o regime tributário')),
        optanteSimplesNacional: Number(choice(body.optanteSimplesNacional, ['1', '2', '3'], 'a opção pelo Simples')),
        endereco: address(body.endereco),
        nfeSerie: number(body.nfeSerie, 'a série da NF-e', 0, 889, true),
        nfseSerie: number(body.nfseSerie, 'a série da DPS', 1, 49999, true),
        nfeNextNumber: number(body.nfeNextNumber, 'o próximo número da NF-e', 1, 999999999, true),
        nfseNextNumber: number(body.nfseNextNumber, 'o próximo número da DPS', 1, 999999999, true),
        ambiente: choice(body.ambiente, ['homologacao', 'producao'], 'o ambiente')
    };
}

// Keep certificate passwords out of process arguments and OpenSSL error output.
function loadCertificate(pfx, password) {
    try {
        const options = { input: pfx, env: { ...process.env, ORYON_PFX_PASSWORD: password },
            windowsHide: true, timeout: 15000, maxBuffer: 1024 * 1024, stdio: ['pipe', 'pipe', 'pipe'] };
        const extract = flags => {
            const args = ['pkcs12', ...flags, '-passin', 'env:ORYON_PFX_PASSWORD'];
            try { return execFileSync(process.env.OPENSSL_PATH || 'openssl', args, options).toString(); }
            catch { return execFileSync(process.env.OPENSSL_PATH || 'openssl', ['pkcs12', '-legacy', ...flags, '-passin', 'env:ORYON_PFX_PASSWORD'], options).toString(); }
        };
        const privateKey = extract(['-nocerts', '-nodes']).match(/-----BEGIN (?:RSA )?PRIVATE KEY-----[\s\S]*?-----END (?:RSA )?PRIVATE KEY-----/)?.[0];
        const certPem = extract(['-clcerts', '-nokeys']).match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/)?.[0];
        if (!privateKey || !certPem) throw new Error();
        const cert = new crypto.X509Certificate(certPem);
        if (!cert.checkPrivateKey(crypto.createPrivateKey(privateKey)) || Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) <= Date.now()) throw new Error();
        const cnpj = cert.subject.match(/:(\d{14})(?:\n|$)/)?.[1];
        if (!cnpj) fail('Não foi possível identificar o CNPJ no certificado A1.');
        return { pfx, password, privateKey, certPem, notAfter: new Date(cert.validTo), cnpj };
    } catch (error) {
        if (error.status) throw error;
        fail('Certificado inválido, vencido ou senha incorreta. Confira também o OpenSSL no servidor.');
    }
}

function normalizeDraft(body) {
    const type = choice(body.type, ['nfe', 'nfse'], 'o tipo de nota');
    const recipient = { ...document(body.recipient?.document), nome: text(body.recipient?.nome, 'o nome do destinatário'),
        endereco: address(body.recipient?.endereco), indicadorIE: 9 };
    const base = { type, recipient, description: text(body.description, 'a descrição da operação', type === 'nfe' ? 60 : 1000),
        orderId: body.orderId ? number(body.orderId, 'o pedido', 1, 999999999, true) : null };
    if (type === 'nfse') return { ...base,
        service: {
            codigoTributacaoNacional: digits(body.service?.codigoTributacaoNacional, 6, 'o código nacional do serviço'),
            codigoMunicipioPrestacao: digits(body.service?.codigoMunicipioPrestacao, 7, 'o IBGE da prestação'),
            valor: money(number(body.service?.valor, 'o valor do serviço', 0.01)),
            percentualTributos: number(body.service?.percentualTributos, 'o percentual total de tributos do Simples', 0, 100)
        }
    };
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) fail('Informe de 1 a 100 produtos.');
    const items = body.items.map((item, index) => {
        const quantidade = number(item.quantidade, 'a quantidade', 0.0001, 999999);
        const valorUnitario = number(item.valorUnitario, 'o valor unitário', 0.01, 999999);
        if (Math.abs(quantidade * 10000 - Math.round(quantidade * 10000)) > 0.00001) fail('Use até quatro casas decimais na quantidade.');
        if (Math.abs(valorUnitario * 100 - Math.round(valorUnitario * 100)) > 0.00001) fail('Use até duas casas decimais no valor unitário.');
        if (money(quantidade * valorUnitario) <= 0) fail('O total de cada produto deve ser ao menos R$ 0,01.');
        const ncm = digits(item.ncm, 8, 'o NCM');
        const cfop = digits(item.cfop, 4, 'o CFOP');
        if (!/^[56]\d{3}$/.test(cfop)) fail('Esta versão atende vendas nacionais de saída (CFOP 5xxx ou 6xxx).');
        return { numero: index + 1, codigo: text(item.codigo, 'o código do produto', 60),
            descricao: text(item.descricao, 'a descrição do produto', 120), ncm, cfop,
            unidade: text(item.unidade, 'a unidade', 6), quantidade, valorUnitario,
            valorTotal: money(quantidade * valorUnitario),
            icms: { origem: Number(choice(item.origem, ['0','1','2','3','4','5','6','7','8'], 'a origem')),
                csosn: choice(item.csosn, ['102', '103', '300', '400'], 'o CSOSN') },
            pis: { cst: choice(item.pisCst, ['04','06','07','08','09'], 'o CST do PIS') },
            cofins: { cst: choice(item.cofinsCst, ['04','06','07','08','09'], 'o CST da COFINS') }
        };
    });
    return { ...base, items, payment: choice(body.payment, ['01','02','03','04','05','15','16','17','18'], 'a forma de pagamento'),
        presence: Number(choice(body.presence, ['1','2','3','4','9'], 'a presença do comprador')) };
}

function buildPayload(draft, settings, sequence) {
    if (draft.type === 'nfse') {
        if (!settings.inscricaoMunicipal) fail('Configure a inscrição municipal para emitir NFS-e.');
        if (settings.optanteSimplesNacional !== 3) fail('Esta versão de NFS-e atende ME/EPP optante pelo Simples Nacional.');
        return { serie: sequence.serie, numero: sequence.numero, codigoMunicipioEmissor: settings.endereco.codigoMunicipio,
            ambiente: settings.ambiente === 'producao' ? 1 : 2,
            prestador: { cnpj: settings.cnpj, inscricaoMunicipal: settings.inscricaoMunicipal, optanteSimplesNacional: 3 },
            tomador: draft.recipient,
            servico: { codigoMunicipioPrestacao: draft.service.codigoMunicipioPrestacao,
                codigoTributacaoNacional: draft.service.codigoTributacaoNacional, descricao: draft.description },
            valores: { valorServico: draft.service.valor, tributacaoISSQN: 1, retencaoISSQN: 1,
                percentualTotalTributosSN: draft.service.percentualTributos } };
    }
    if (!settings.inscricaoEstadual) fail('Configure a inscrição estadual para emitir NF-e.');
    if (settings.regimeTributario !== 1) fail('Esta versão de NF-e atende o Simples Nacional (CRT 1).');
    const interstate = settings.endereco.uf !== draft.recipient.endereco.uf;
    if (draft.items.some(item => !item.cfop.startsWith(interstate ? '6' : '5'))) fail('O CFOP não corresponde à UF do destinatário.');
    return {
        identificacao: { naturezaOperacao: draft.description, tipoOperacao: 1, destinoOperacao: interstate ? 2 : 1,
            finalidade: 1, consumidorFinal: 1, presencaComprador: draft.presence, uf: settings.endereco.uf,
            municipio: settings.endereco.codigoMunicipio, serie: sequence.serie, numero: sequence.numero,
            ambiente: settings.ambiente === 'producao' ? 1 : 2 },
        emitente: { cnpj: settings.cnpj, razaoSocial: settings.razaoSocial, inscricaoEstadual: settings.inscricaoEstadual,
            regimeTributario: settings.regimeTributario, endereco: settings.endereco },
        destinatario: draft.recipient, produtos: draft.items, transporte: { modalidadeFrete: 9 },
        pagamento: { pagamentos: [{ formaPagamento: draft.payment, valor: money(draft.items.reduce((sum, item) => sum + item.valorTotal, 0)) }] }
    };
}

function buildNfeXml(payload) {
    // In 2.0.7 these CSOSNs incorrectly get separate XML groups; SEFAZ groups them under ICMSSN102.
    return new DefaultXmlBuilder().build(payload).replace(/(<\/?)ICMSSN(?:103|300|400)>/g, '$1ICMSSN102>');
}

function createFiscalService({ db, tenantKey, encryptionKey, certificateLoader = loadCertificate, clientFactory, productionEnabled = false }) {
    const get = (sql, params = []) => new Promise((resolve, reject) => db.get(sql, params, (e, row) => e ? reject(e) : resolve(row)));
    const all = (sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (e, rows) => e ? reject(e) : resolve(rows)));
    const run = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function (e) { e ? reject(e) : resolve({ changes: this.changes, id: this.lastID }); }));
    let initialization;
    function ready() {
        return initialization ||= Promise.resolve(db.ready).then(async () => {
            await run(`CREATE TABLE IF NOT EXISTS fiscal_settings (tenant_key TEXT PRIMARY KEY, settings_json TEXT NOT NULL,
                certificate_encrypted TEXT, certificate_expires TEXT, certificate_cnpj TEXT)`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_sequences (tenant_key TEXT, type TEXT, environment TEXT, cnpj TEXT, serie INTEGER,
                last_number INTEGER NOT NULL, PRIMARY KEY (tenant_key,type,environment,cnpj,serie))`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_documents (id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_key TEXT NOT NULL,
                request_key TEXT NOT NULL, type TEXT NOT NULL, environment TEXT NOT NULL, order_id INTEGER, draft_json TEXT NOT NULL,
                settings_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', serie INTEGER, number INTEGER,
                access_key TEXT, dps_id TEXT, protocol TEXT, signed_xml TEXT, authorized_xml TEXT, event_xml TEXT,
                message TEXT, created_by INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(tenant_key,request_key))`);
            await run(`CREATE UNIQUE INDEX IF NOT EXISTS fiscal_order_once ON fiscal_documents(tenant_key,type,environment,order_id)
                WHERE order_id IS NOT NULL AND status <> 'cancelled'`);
        });
    }
    async function settingsRow() { await ready(); return get('SELECT * FROM fiscal_settings WHERE tenant_key=?', [tenantKey]); }
    function safeSettings(row) {
        return { settings: row ? JSON.parse(row.settings_json) : null, certificate_configured: Boolean(row?.certificate_encrypted),
            certificate_expires: row?.certificate_expires || null, production_enabled: productionEnabled,
            libraries: { nfe: 'Brasil Fiscal 2.0.7', nfse: 'Brasil Fiscal 1.3.6' } };
    }
    async function saveSettings(body) {
        const settings = normalizeSettings(body);
        if (settings.ambiente === 'producao' && !productionEnabled) fail('Produção ainda não habilitada. Valide a homologação e o enquadramento fiscal antes da ativação.');
        const old = await settingsRow();
        if (old?.certificate_cnpj && old.certificate_cnpj !== settings.cnpj) fail('O CNPJ deve corresponder ao certificado instalado.');
        await run(`INSERT INTO fiscal_settings(tenant_key,settings_json) VALUES(?,?)
            ON CONFLICT(tenant_key) DO UPDATE SET settings_json=excluded.settings_json`, [tenantKey, JSON.stringify(settings)]);
        return safeSettings(await settingsRow());
    }
    async function saveCertificate(body) {
        const row = await settingsRow();
        if (!row) fail('Salve os dados da empresa antes do certificado.');
        if (typeof body.pfx_base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.pfx_base64) || body.pfx_base64.length > 65536) fail('Envie um certificado A1 de até 48 KB.');
        if (typeof body.password !== 'string' || body.password.length > 1000) fail('Confira a senha do certificado.');
        const cert = await certificateLoader(Buffer.from(body.pfx_base64, 'base64'), body.password);
        if (cert.cnpj !== JSON.parse(row.settings_json).cnpj) fail('O certificado pertence a outro CNPJ.');
        await run(`UPDATE fiscal_settings SET certificate_encrypted=?,certificate_expires=?,certificate_cnpj=? WHERE tenant_key=?`,
            [encryptCredential(JSON.stringify({ pfx: body.pfx_base64, password: body.password }), encryptionKey()), cert.notAfter.toISOString(), cert.cnpj, tenantKey]);
        return safeSettings(await settingsRow());
    }
    async function certificate(settings) {
        const row = await settingsRow();
        if (!row?.certificate_encrypted) fail('Instale o certificado digital A1 nas configurações fiscais.');
        const stored = JSON.parse(decryptCredential(row.certificate_encrypted, encryptionKey()));
        const cert = await certificateLoader(Buffer.from(stored.pfx, 'base64'), stored.password);
        if (cert.cnpj !== settings.cnpj) fail('O certificado não corresponde ao CNPJ desta nota.');
        return cert;
    }
    const summary = row => {
        const draft = JSON.parse(row.draft_json);
        return { id: row.id, type: row.type, environment: row.environment, status: row.status, order_id: row.order_id,
            recipient: draft.recipient.nome, total: draft.type === 'nfe' ? money(draft.items.reduce((sum, item) => sum + item.valorTotal, 0)) : draft.service.valor,
            number: row.number, serie: row.serie, access_key: row.access_key, message: row.message,
            has_xml: Boolean(row.authorized_xml), created_at: row.created_at };
    };
    async function find(id) {
        await ready();
        const row = await get('SELECT * FROM fiscal_documents WHERE id=? AND tenant_key=?', [id, tenantKey]);
        if (!row) fail('Nota não encontrada.', 404);
        return row;
    }
    async function list(type) {
        await ready();
        return (await all('SELECT * FROM fiscal_documents WHERE tenant_key=? AND type=? ORDER BY id DESC LIMIT 200', [tenantKey, choice(type, ['nfe','nfse'], 'o tipo')])).map(summary);
    }
    async function orders() {
        await ready();
        return all("SELECT id,tracking_code,client_name,total_price FROM orders WHERE status NOT IN ('Cancelado','Arte Arquivada') ORDER BY id DESC LIMIT 100");
    }
    async function discard(id) {
        await find(id);
        const result = await run("DELETE FROM fiscal_documents WHERE id=? AND tenant_key=? AND status='draft'", [id, tenantKey]);
        if (!result.changes) fail('Somente rascunhos não enviados podem ser excluídos.', 409);
        return { message: 'Rascunho excluído.' };
    }
    async function create(body, userId) {
        const requestKey = text(body.request_key, 'a referência', 80);
        await ready();
        const existing = await get('SELECT * FROM fiscal_documents WHERE tenant_key=? AND request_key=?', [tenantKey, requestKey]);
        if (existing) return summary(existing);
        const draft = normalizeDraft(body);
        const settings = await settingsRow();
        if (!settings) fail('Configure os dados fiscais da empresa primeiro.');
        const config = JSON.parse(settings.settings_json);
        if (draft.orderId) {
            const order = await get('SELECT id,status FROM orders WHERE id=?', [draft.orderId]);
            if (!order || /cancelad|arquivad/i.test(order.status)) fail('Pedido inexistente, cancelado ou arquivado.');
        }
        try {
            const result = await run(`INSERT INTO fiscal_documents(tenant_key,request_key,type,environment,order_id,draft_json,settings_json,created_by)
                VALUES(?,?,?,?,?,?,?,?)`, [tenantKey, requestKey, draft.type, config.ambiente, draft.orderId, JSON.stringify(draft), settings.settings_json, userId]);
            return summary(await find(result.id));
        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT') {
                const duplicate = await get('SELECT * FROM fiscal_documents WHERE tenant_key=? AND request_key=?', [tenantKey, requestKey]);
                if (duplicate) return summary(duplicate);
                fail('Este pedido já possui uma nota deste tipo neste ambiente. Consulte o histórico.', 409);
            }
            throw error;
        }
    }
    async function client(row, cert, hooks = {}) {
        const settings = JSON.parse(row.settings_json);
        if (row.environment === 'producao' && !productionEnabled) fail('Emissão em produção não habilitada.');
        if (clientFactory) return clientFactory(row, cert, hooks);
        const common = { pfx: cert.pfx, senha: cert.password, ambiente: row.environment, certificate: { load: async () => cert } };
        if (row.type === 'nfse') return NFSeCore.create({ ...common, codigoMunicipio: settings.endereco.codigoMunicipio,
            ...(hooks.xml ? { xmlBuilder: { build: () => hooks.xml } } : {}) });
        const transport = new NodeHttpSefazTransport();
        return NFeCore.create({ ...common, uf: settings.endereco.uf,
            ...(hooks.xml ? { xmlBuilder: { build: () => hooks.xml } } : {}),
            transport: { send: async request => {
                if (hooks.beforeSend) await hooks.beforeSend(request.xml);
                const response = await transport.send(request);
                if (hooks.afterSend) await hooks.afterSend(response.xml);
                return response;
            } } });
    }
    async function emit(id, confirmation) {
        const row = await find(id);
        if (row.status !== 'draft') fail('Nota já enviada ou em conferência. Consulte o status antes de qualquer nova emissão.', 409);
        if (confirmation !== (row.environment === 'producao' ? 'EMITIR NOTA FISCAL' : 'EMITIR TESTE')) fail('Confirme o ambiente antes de emitir.');
        const settings = JSON.parse(row.settings_json);
        if (row.environment === 'producao' && !productionEnabled) fail('Produção não habilitada.');
        if ((await settingsRow())?.settings_json !== row.settings_json) fail('A configuração fiscal mudou. Exclua este rascunho e crie outro para usar os dados e a numeração atuais.');
        const draft = JSON.parse(row.draft_json);
        buildPayload(draft, settings, { serie: 1, numero: 1 }); // Validate before reserving a number.
        const cert = await certificate(settings);
        const lock = await run("UPDATE fiscal_documents SET status='processing',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='draft'", [id, tenantKey]);
        if (!lock.changes) fail('Esta nota já está sendo enviada.', 409);
        let sent = false;
        try {
            const serie = row.type === 'nfe' ? settings.nfeSerie : settings.nfseSerie;
            // Atomic sequence per issuer, document, series and environment; never reuse a reserved number.
            const seq = await get(`INSERT INTO fiscal_sequences(tenant_key,type,environment,cnpj,serie,last_number) VALUES(?,?,?,?,?,?)
                ON CONFLICT(tenant_key,type,environment,cnpj,serie) DO UPDATE SET last_number=MAX(last_number+1,excluded.last_number) RETURNING last_number`,
                [tenantKey, row.type, row.environment, settings.cnpj, serie, row.type === 'nfe' ? settings.nfeNextNumber : settings.nfseNextNumber]);
            if (seq.last_number > 999999999) fail('Limite de numeração atingido. Configure outra série com o contador.');
            await run('UPDATE fiscal_documents SET serie=?,number=? WHERE id=? AND tenant_key=?', [serie, seq.last_number, id, tenantKey]);
            const payload = buildPayload(draft, settings, { serie, numero: seq.last_number });
            let signedXml = '';
            let accessKey = null;
            let dpsId = null;
            if (row.type === 'nfe') {
                signedXml = buildNfeXml(payload);
                accessKey = signedXml.match(/Id="NFe(\d{44})"/)?.[1];
            } else {
                signedXml = new DefaultNFSeXmlBuilder().build(payload);
                dpsId = signedXml.match(/Id="(DPS[^"]+)"/)?.[1];
            }
            await run('UPDATE fiscal_documents SET serie=?,number=?,access_key=?,dps_id=?,signed_xml=? WHERE id=? AND tenant_key=?',
                [serie, seq.last_number, accessKey, dpsId, signedXml, id, tenantKey]);
            const engine = await client(row, cert, {
                xml: signedXml,
                beforeSend: async envelope => {
                    const xml = envelope.match(/<NFe\b[\s\S]*?<\/NFe>/)?.[0];
                    if (xml) await run('UPDATE fiscal_documents SET signed_xml=? WHERE id=? AND tenant_key=?', [xml, id, tenantKey]);
                },
                afterSend: async response => {
                    // Persist the protocol before parsing so an interrupted response can be reconciled.
                    const protocolXml = response.match(/<protNFe\b[\s\S]*?<\/protNFe>/)?.[0];
                    if (protocolXml && /<cStat>100<\/cStat>/.test(protocolXml)) await run('UPDATE fiscal_documents SET event_xml=? WHERE id=? AND tenant_key=?', [protocolXml, id, tenantKey]);
                }
            });
            // Client receives the exact XML whose key was persisted before the first network request.
            sent = true;
            const result = row.type === 'nfe' ? await engine.transmitir(payload) : await engine.emitir(payload);
            if (!result.autorizada || !result.chaveAcesso || !(result.xmlProtocolado || result.xmlNfse)) throw new Error('Incomplete authorization');
            await run(`UPDATE fiscal_documents SET status='authorized',access_key=?,protocol=?,authorized_xml=?,message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?`,
                [result.chaveAcesso, result.protocolo || null, result.xmlProtocolado || result.xmlNfse, 'Autorizada', id, tenantKey]);
        } catch (error) {
            const rejection = error.name === 'SefazRejectError' && /^\d{3}$/.test(error.cStat)
                ? `SEFAZ ${error.cStat}: ${String(error.xMotivo || '').replace(/[\x00-\x1f]/g, ' ').slice(0, 300)}. `
                : error.name === 'NFSeRejectError' ? `NFS-e: ${String(error.erros?.[0]?.codigo || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 30)} ${String(error.erros?.[0]?.descricao || '').replace(/[\x00-\x1f]/g, ' ').slice(0, 300)}. ` : '';
            await run(`UPDATE fiscal_documents SET status=?,message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?`,
                [sent ? 'review' : 'blocked', rejection + (sent ? 'Envio sem confirmação de autorização. Consulte o status; não emita outra nota para esta operação.' : 'Falha ao preparar a emissão. Número reservado para conferência fiscal.'), id, tenantKey]);
        }
        return summary(await find(id));
    }
    async function consult(id) {
        const row = await find(id);
        if (!['processing','review','authorized','cancelled'].includes(row.status)) fail('Esta nota ainda não foi enviada.');
        if (row.status === 'processing' && Date.now() - Date.parse(row.updated_at + 'Z') < 120000) fail('Envio em andamento. Aguarde antes de consultar.', 409);
        let rawResponse = '';
        const engine = await client(row, await certificate(JSON.parse(row.settings_json)), { afterSend: async xml => { rawResponse = xml; } });
        if (row.type === 'nfse') {
            const key = row.access_key || (await engine.consultarPorDps(row.dps_id)).chaveAcesso;
            if (!key) return summary(row);
            const result = await engine.consultar(key);
            if (result.encontrada && result.xmlNfse) {
                const events = await engine.consultarEventos(key);
                const cancelled = events.eventos.some(xml => /<e101101\b/.test(xml));
                await run(`UPDATE fiscal_documents SET status=?,access_key=?,authorized_xml=?,message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?`,
                    [cancelled || row.status === 'cancelled' ? 'cancelled' : 'authorized', key, result.xmlNfse, cancelled ? 'Cancelamento localizado no ambiente nacional' : 'Nota localizada no ambiente nacional', id, tenantKey]);
            }
        } else {
            const result = await engine.consultarProtocolo(row.access_key);
            const protocolXml = rawResponse.match(/<protNFe\b[\s\S]*?<\/protNFe>/)?.[0] || row.event_xml?.match(/<protNFe\b[\s\S]*?<\/protNFe>/)?.[0];
            const recovered = protocolXml && row.signed_xml ? `<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${row.signed_xml.replace(/<\?xml[^>]*>/, '')}${protocolXml}</nfeProc>` : null;
            await run(`UPDATE fiscal_documents SET status=?,protocol=?,authorized_xml=COALESCE(authorized_xml,?),message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?`,
                [row.status === 'cancelled' || result.codigoStatus === '101' || /<retConsSitNFe\b[^>]*>[\s\S]*?<cStat>101<\/cStat>/.test(rawResponse) ? 'cancelled' : 'authorized', result.protocolo || row.protocol, recovered, result.motivo, id, tenantKey]);
        }
        return summary(await find(id));
    }
    async function cancel(id, reason) {
        const row = await find(id);
        if (row.status !== 'authorized') fail('Somente notas autorizadas podem ser canceladas.');
        const justification = text(reason, 'a justificativa', 255);
        if (justification.length < 15) fail('A justificativa deve ter ao menos 15 caracteres.');
        const settings = JSON.parse(row.settings_json);
        const engine = await client(row, await certificate(settings));
        const lock = await run("UPDATE fiscal_documents SET status='review',message='Cancelamento solicitado; consulte antes de repetir.',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='authorized'", [id, tenantKey]);
        if (!lock.changes) fail('Já existe uma operação em andamento para esta nota.', 409);
        const result = row.type === 'nfe'
            ? await engine.cancelar({ chaveAcesso: row.access_key, cnpj: settings.cnpj, protocolo: row.protocol, justificativa: justification })
            : await engine.cancelar({ chaveAcesso: row.access_key, autorCnpj: settings.cnpj, cMotivo: 9, xMotivo: justification });
        if (!(result.registrado || result.cStat === '135')) fail('Cancelamento sem confirmação. Consulte a nota.', 409);
        await run("UPDATE fiscal_documents SET status='cancelled',event_xml=?,message='Cancelamento autorizado',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?", [result.xmlEvento || '', id, tenantKey]);
        return summary(await find(id));
    }
    async function download(id, format) {
        const row = await find(id);
        if (!row.authorized_xml) fail('XML autorizado ainda não disponível. Consulte a nota antes de baixar.', 409);
        if (format === 'xml') return row.authorized_xml;
        if (format !== 'pdf') fail('Formato inválido.');
        // Local rendering needs no certificate or external request.
        return row.type === 'nfe' ? NFeCore.create({}).danfe(row.authorized_xml) : NFSeCore.create({}).danfseLocal(row.authorized_xml);
    }
    return { ready, getSettings: async () => safeSettings(await settingsRow()), saveSettings, saveCertificate,
        list, orders, discard, create, emit, consult, cancel, download };
}

module.exports = { createFiscalService, normalizeSettings, normalizeDraft, buildPayload, buildNfeXml, loadCertificate };
