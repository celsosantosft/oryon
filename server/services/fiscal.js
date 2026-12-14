const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { NFeCore, DefaultXmlBuilder, NodeHttpSefazTransport } = require('@brasil-fiscal/nfe');
const { NFSeCore, DefaultNFSeXmlBuilder, gunzipBase64, CancelamentoEventoBuilder,
    RegistrarEventoNFSeUseCase, NFSeXmlSigner, getAdnBaseUrl } = require('@brasil-fiscal/nfse');
const { TimedNFSeTransport } = require('./fiscalTransport');
const { isValidCnpj, isValidCpf, UF_CODES, formatDate, escapeXml } = require('@brasil-fiscal/core');
const { encryptCredential, decryptCredential } = require('./googleCalendarClient');
const { transmissionFailure, correctionForm } = require('./fiscalRecovery');
const { certificateStatus, documentRequirements } = require('./fiscalSetup');
const { dependencies } = require('../package.json');

function fail(message, status = 400) { throw Object.assign(new Error(message), { status, fiscalPublic: true }); }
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
    if (/[a-z]/i.test(String(value))) fail('CNPJ alfanumérico ainda não suportado neste fluxo fiscal.');
    const doc = String(value ?? '').replace(/\D/g, '');
    if (doc.length === 14 && isValidCnpj(doc)) return { cnpj: doc };
    if (doc.length === 11 && isValidCpf(doc)) return { cpf: doc };
    fail('Informe um CPF ou CNPJ válido para o destinatário.');
}
function normalizeSettings(body) {
    if (/[a-z]/i.test(String(body.cnpj))) fail('CNPJ alfanumérico ainda não suportado neste fluxo fiscal.');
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
        if (error.fiscalPublic) throw error;
        fail('Certificado inválido, vencido ou senha incorreta. Confira também o OpenSSL no servidor.');
    }
}

function serviceTaxes(service) {
    return {
        codigoTributacaoNacional: digits(service?.codigoTributacaoNacional, 6, 'o código nacional do serviço'),
        codigoMunicipioPrestacao: digits(service?.codigoMunicipioPrestacao, 7, 'o IBGE da prestação'),
        percentualTributos: number(service?.percentualTributos, 'o percentual total de tributos do Simples', 0, 100)
    };
}
function productTaxes(item) {
    const ncm = digits(item.ncm, 8, 'o NCM');
    const cfop = digits(item.cfop, 4, 'o CFOP');
    if (!/^[56]\d{3}$/.test(cfop)) fail('Esta versão atende vendas nacionais de saída (CFOP 5xxx ou 6xxx).');
    return { ncm, cfop, unidade: text(item.unidade, 'a unidade', 6),
        icms: { origem: Number(choice(item.origem, ['0','1','2','3','4','5','6','7','8'], 'a origem')),
            csosn: choice(item.csosn, ['102', '103', '300', '400'], 'o CSOSN') },
        pis: { cst: choice(item.pisCst, ['04','06','07','08','09'], 'o CST do PIS') },
        cofins: { cst: choice(item.cofinsCst, ['04','06','07','08','09'], 'o CST da COFINS') }
    };
}
function profileValues(type, input) {
    if (type === 'nfse') return serviceTaxes(input);
    const { ncm, cfop, unidade, icms, pis, cofins } = productTaxes(input);
    return { ncm, cfop, unidade, origem: icms.origem, csosn: icms.csosn, pisCst: pis.cst, cofinsCst: cofins.cst };
}
function normalizeDraft(body) {
    const type = choice(body.type, ['nfe', 'nfse'], 'o tipo de nota');
    const recipient = { ...document(body.recipient?.document), nome: text(body.recipient?.nome, 'o nome do destinatário'),
        endereco: address(body.recipient?.endereco), indicadorIE: 9 };
    const base = { type, recipient, description: text(body.description, 'a descrição da operação', type === 'nfe' ? 60 : 1000),
        orderId: body.orderId ? number(body.orderId, 'o pedido', 1, 999999999, true) : null };
    if (type === 'nfse') return { ...base,
        service: {
            ...serviceTaxes(body.service),
            valor: money(number(body.service?.valor, 'o valor do serviço', 0.01))
        }
    };
    if (!Array.isArray(body.items) || !body.items.length || body.items.length > 100) fail('Informe de 1 a 100 produtos.');
    const items = body.items.map((item, index) => {
        const quantidade = number(item.quantidade, 'a quantidade', 0.0001, 999999);
        const valorUnitario = number(item.valorUnitario, 'o valor unitário', 0.01, 999999);
        if (Math.abs(quantidade * 10000 - Math.round(quantidade * 10000)) > 0.00001) fail('Use até quatro casas decimais na quantidade.');
        if (Math.abs(valorUnitario * 100 - Math.round(valorUnitario * 100)) > 0.00001) fail('Use até duas casas decimais no valor unitário.');
        if (money(quantidade * valorUnitario) <= 0) fail('O total de cada produto deve ser ao menos R$ 0,01.');
        return { numero: index + 1, codigo: text(item.codigo, 'o código do produto', 60),
            descricao: text(item.descricao, 'a descrição do produto', 120), ...productTaxes(item),
            quantidade, valorUnitario, valorTotal: money(quantidade * valorUnitario) };
    });
    return { ...base, items, payment: choice(body.payment, ['01','02','03','04','05','15','16','17','18'], 'a forma de pagamento'),
        presence: Number(choice(body.presence, ['1','2','3','4','9'], 'a presença do comprador')) };
}

function buildPayload(draft, settings, sequence) {
    const [issue] = documentRequirements(draft.type, settings);
    if (issue) fail(issue);
    if (draft.type === 'nfse') {
        return { serie: sequence.serie, numero: sequence.numero, codigoMunicipioEmissor: settings.endereco.codigoMunicipio,
            ambiente: settings.ambiente === 'producao' ? 1 : 2,
            prestador: { cnpj: settings.cnpj, inscricaoMunicipal: settings.inscricaoMunicipal, optanteSimplesNacional: 3 },
            tomador: draft.recipient,
            servico: { codigoMunicipioPrestacao: draft.service.codigoMunicipioPrestacao,
                codigoTributacaoNacional: draft.service.codigoTributacaoNacional, descricao: draft.description },
            valores: { valorServico: draft.service.valor, tributacaoISSQN: 1, retencaoISSQN: 1,
                percentualTotalTributosSN: draft.service.percentualTributos } };
    }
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

// The SDK escapes quotes even in text nodes, but its signer hashes the
// literal entities. XML C14N uses literal quotes in text, never in attributes.
const literalQuotes = value => value.replaceAll('&apos;', "'").replaceAll('&quot;', '"');
function canonicalText(xml) {
    return xml.normalize('NFC').replace(/\uFEFF/g, '').replace(/>[^<]*</g, literalQuotes);
}
function buildNfeXml(payload) {
    return canonicalText(new DefaultXmlBuilder().build(payload));
}

// Previously stored production DPS documents still belong to the legacy API.
function serviceLayout(environment, storedXml) {
    choice(environment, ['homologacao', 'producao'], 'o ambiente');
    if (environment === 'producao' && /<DPS\b[^>]*\bversao=["']1\.0[01]["']/.test(storedXml || '')) return '1.01';
    return '1.02';
}
function buildDpsXml(payload) {
    const leiaute = serviceLayout(choice(payload.ambiente, ['1','2'], 'o ambiente') === '2' ? 'homologacao' : 'producao');
    const dataEmissao = payload.dataEmissao ?? new Date();
    // The builder otherwise derives dCompet in UTC while dhEmi uses -03:00.
    const competencia = payload.competencia ?? formatDate(dataEmissao).slice(0, 10);
    return canonicalText(new DefaultNFSeXmlBuilder({ leiaute }).build({ ...payload, dataEmissao, competencia }));
}
function buildServiceCancellation(input, layout) {
    return canonicalText(new CancelamentoEventoBuilder(layout).build(input));
}

// Read the official number from the immutable authorized XML, including legacy
// documents. Never substitute the local DPS sequence when nNFSe is absent.
function serviceNumber(xml) {
    return xml?.match(/<(?:[\w.-]+:)?infNFSe\b[^>]*>([\s\S]*?)<\/(?:[\w.-]+:)?infNFSe>/)?.[1]
        ?.match(/<(?:[\w.-]+:)?nNFSe>\s*(\d+)\s*<\/(?:[\w.-]+:)?nNFSe>/)?.[1] ?? null;
}
function matchesServiceKey(xml, key) {
    return /^\d{50}$/.test(key) && xml?.match(/<(?:[\w.-]+:)?infNFSe\b[^>]*\bId=["']NFS(\d{50})["']/)?.[1] === key;
}
const draftTotal = draft => draft.type === 'nfe' ? money(draft.items.reduce((sum, item) => sum + item.valorTotal, 0)) : draft.service.valor;
const interrupted = row => ['preparing', 'processing'].includes(row.status) && !row.signed_xml && !row.access_key && !row.dps_id &&
    Date.now() - Date.parse(row.updated_at + 'Z') >= 120000;
// A production stage change alone does not change the fiscal content. Compare
// the same snapshot inside the final UPDATE so a concurrent edit cannot slip
// between checking the order and committing the intent to send.
const orderSnapshot = `SELECT json_object('code',o.tracking_code,'client_id',o.client_id,'client_name',o.client_name,
    'document',c.document,'total_price',o.total_price,'discount',o.discount,'unit_price',o.unit_price,
    'product',o.product_type,'fabric',o.fabric_type,'sizes_json',o.sizes_json,
    'lines',(SELECT json_group_array(json_object('product',product_type,'fabric',fabric_type,'sizes',sizes_json,
        'price',unit_price,'total',total_price)) FROM
        (SELECT * FROM order_product_lines WHERE order_id=o.id ORDER BY sort_order,id))) AS snapshot
    FROM orders o LEFT JOIN clients c ON c.id=o.client_id WHERE o.id=? AND o.status NOT LIKE '%cancelad%' AND o.status NOT LIKE '%arquivad%'`;

function createFiscalService({ db, tenantKey, encryptionKey, certificateLoader = loadCertificate, clientFactory, productionEnabled = false, productionPolicy = () => ({ enabled:productionEnabled }) }) {
    const get = (sql, params = []) => new Promise((resolve, reject) => db.get(sql, params, (e, row) => e ? reject(e) : resolve(row)));
    const all = (sql, params = []) => new Promise((resolve, reject) => db.all(sql, params, (e, rows) => e ? reject(e) : resolve(rows)));
    const run = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, function (e) { e ? reject(e) : resolve({ changes: this.changes, id: this.lastID }); }));
    let initialization;
    function ready() {
        return initialization ||= Promise.resolve(db.ready).then(async () => {
            await run(`CREATE TABLE IF NOT EXISTS fiscal_settings (tenant_key TEXT PRIMARY KEY, settings_json TEXT NOT NULL,
                certificate_encrypted TEXT, certificate_expires TEXT, certificate_cnpj TEXT)`);
            await run('ALTER TABLE fiscal_settings ADD COLUMN certificate_updated_by INTEGER').catch(error => {
                if (!error.message.includes('duplicate column name')) throw error;
            });
            await run(`CREATE TABLE IF NOT EXISTS fiscal_certificate_history (
                id INTEGER PRIMARY KEY, tenant_key TEXT NOT NULL, installed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                expires_at TEXT NOT NULL, actor_id INTEGER)`);
            await run(`CREATE TRIGGER IF NOT EXISTS fiscal_record_certificate AFTER UPDATE OF certificate_encrypted ON fiscal_settings
                WHEN NEW.certificate_encrypted IS NOT NULL
                BEGIN
                    INSERT INTO fiscal_certificate_history(tenant_key,expires_at,actor_id)
                    VALUES(NEW.tenant_key,NEW.certificate_expires,NEW.certificate_updated_by);
                END`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_alert_preferences (
                tenant_key TEXT NOT NULL, cnpj TEXT NOT NULL, user_id INTEGER NOT NULL, enabled INTEGER NOT NULL,
                PRIMARY KEY(tenant_key,cnpj,user_id))`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_profiles (
                id INTEGER PRIMARY KEY, tenant_key TEXT NOT NULL, cnpj TEXT NOT NULL, type TEXT NOT NULL,
                name TEXT NOT NULL, name_key TEXT NOT NULL, fields TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1,
                active INTEGER NOT NULL DEFAULT 1, updated_by INTEGER NOT NULL, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
                UNIQUE(tenant_key,cnpj,type,name_key))`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_sequences (tenant_key TEXT, type TEXT, environment TEXT, cnpj TEXT, serie INTEGER,
                last_number INTEGER NOT NULL, PRIMARY KEY (tenant_key,type,environment,cnpj,serie))`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_documents (id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_key TEXT NOT NULL,
                request_key TEXT NOT NULL, type TEXT NOT NULL, environment TEXT NOT NULL, order_id INTEGER, draft_json TEXT NOT NULL,
                settings_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft', serie INTEGER, number INTEGER,
                access_key TEXT, dps_id TEXT, protocol TEXT, signed_xml TEXT, authorized_xml TEXT, event_xml TEXT,
                message TEXT, created_by INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP, UNIQUE(tenant_key,request_key))`);
            await run('CREATE INDEX IF NOT EXISTS fiscal_history ON fiscal_documents(tenant_key,type,id DESC)');
            // Install the replacement before removing the stricter legacy index.
            await run(`CREATE UNIQUE INDEX IF NOT EXISTS fiscal_current_order ON fiscal_documents(tenant_key,type,environment,order_id)
                WHERE order_id IS NOT NULL AND status NOT IN ('cancelled','retired','corrected')`);
            await run('DROP INDEX IF EXISTS fiscal_order_once');
            await run('DROP INDEX IF EXISTS fiscal_active_order');
            // Hand off the order lock inside the INSERT. A failed insert rolls
            // back the handoff, including when two admins correct the same note.
            await run(`CREATE TRIGGER IF NOT EXISTS fiscal_link_correction BEFORE INSERT ON fiscal_documents
                WHEN json_extract(NEW.draft_json,'$.correctionOf') IS NOT NULL
                BEGIN
                    UPDATE fiscal_documents SET status='corrected',updated_at=CURRENT_TIMESTAMP
                    WHERE id=json_extract(NEW.draft_json,'$.correctionOf') AND tenant_key=NEW.tenant_key
                    AND type=NEW.type AND environment=NEW.environment AND order_id IS NEW.order_id
                    AND status='rejected' AND authorized_xml IS NULL AND protocol IS NULL;
                    SELECT RAISE(ABORT,'fiscal_correction_conflict') WHERE changes()<>1;
                END`);
            await run(`CREATE TRIGGER IF NOT EXISTS fiscal_restore_rejection AFTER DELETE ON fiscal_documents
                WHEN OLD.status='draft' AND json_extract(OLD.draft_json,'$.correctionOf') IS NOT NULL
                BEGIN
                    UPDATE fiscal_documents SET status='rejected',updated_at=CURRENT_TIMESTAMP
                    WHERE id=json_extract(OLD.draft_json,'$.correctionOf') AND tenant_key=OLD.tenant_key AND status='corrected';
                END`);
            await run(`CREATE TABLE IF NOT EXISTS fiscal_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT, tenant_key TEXT NOT NULL, document_id INTEGER NOT NULL,
                kind TEXT NOT NULL, created_by INTEGER, reason TEXT, request_xml TEXT, response_xml TEXT,
                protocol TEXT, result_code TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP)`);
            await run('CREATE INDEX IF NOT EXISTS fiscal_document_events ON fiscal_events(tenant_key,document_id,id)');
            await run(`CREATE TRIGGER IF NOT EXISTS fiscal_status_log AFTER UPDATE OF status ON fiscal_documents
                WHEN OLD.status <> NEW.status
                BEGIN
                    INSERT INTO fiscal_events(tenant_key,document_id,kind,reason)
                    VALUES(NEW.tenant_key,NEW.id,'status:' || NEW.status,
                        CASE WHEN NEW.message IS NOT OLD.message THEN NEW.message END);
                END`);
            // Reserve and attach the number in the same SQLite statement. A crash
            // cannot advance the sequence without leaving a trace on the document.
            await run(`CREATE TRIGGER IF NOT EXISTS fiscal_reserve_number AFTER UPDATE OF status ON fiscal_documents
                WHEN OLD.status='draft' AND NEW.status='preparing'
                BEGIN
                    INSERT INTO fiscal_sequences(tenant_key,type,environment,cnpj,serie,last_number)
                    VALUES(NEW.tenant_key,NEW.type,NEW.environment,json_extract(NEW.settings_json,'$.cnpj'),NEW.serie,
                        json_extract(NEW.settings_json,'$.' || NEW.type || 'NextNumber'))
                    ON CONFLICT(tenant_key,type,environment,cnpj,serie) DO UPDATE SET last_number=MAX(last_number+1,excluded.last_number);
                    UPDATE fiscal_documents SET number=(SELECT last_number FROM fiscal_sequences
                        WHERE tenant_key=NEW.tenant_key AND type=NEW.type AND environment=NEW.environment
                        AND cnpj=json_extract(NEW.settings_json,'$.cnpj') AND serie=NEW.serie) WHERE id=NEW.id;
                    SELECT RAISE(ABORT,'fiscal_sequence_limit') WHERE (SELECT number FROM fiscal_documents WHERE id=NEW.id)>999999999;
                END`);
        });
    }
    async function settingsRow() { await ready(); return get('SELECT * FROM fiscal_settings WHERE tenant_key=?', [tenantKey]); }
    function requireProduction(settings) {
        const policy = productionPolicy();
        if (!policy.enabled) fail('Produção não liberada pelo proprietário. Use homologação.', 403);
        if (policy.cnpj && policy.cnpj !== settings.cnpj) fail('O CNPJ não corresponde à empresa liberada no painel.', 409);
        return policy;
    }
    async function productionTypes(settings, policy) {
        if (!policy.enabled || !settings || (policy.cnpj && policy.cnpj !== settings.cnpj)) return [];
        if (!policy.requireTest) return ['nfe','nfse'];
        const rows = await all(`SELECT DISTINCT type FROM fiscal_documents
            WHERE tenant_key=? AND environment='homologacao' AND status IN ('authorized','cancelled')
            AND length(authorized_xml)>0 AND json_extract(settings_json,'$.cnpj')=?
            AND json_extract(settings_json,'$.endereco.codigoMunicipio')=?
            AND ((type='nfe' AND length(access_key)=44 AND length(protocol)>0)
              OR (type='nfse' AND length(access_key)=50)) ORDER BY type`,
            [tenantKey,settings.cnpj,settings.endereco.codigoMunicipio]);
        return rows.map(row => row.type);
    }
    async function checkProduction(settings, type) {
        if (settings.ambiente !== 'producao') return;
        const types = await productionTypes(settings, requireProduction(settings));
        if (type ? !types.includes(type) : !types.length) {
            const label = type ? (type === 'nfe' ? 'uma NF-e' : 'uma NFS-e') : 'uma nota';
            fail('Obtenha autorização de ' + label + ' em homologação para este CNPJ e município antes de usar produção.',409);
        }
        requireProduction(settings);
    }
    async function safeSettings(row) {
        const settings = row ? JSON.parse(row.settings_json) : null;
        const history = row ? await all(`SELECT installed_at,expires_at FROM fiscal_certificate_history
            WHERE tenant_key=? ORDER BY id DESC LIMIT 5`, [tenantKey]) : [];
        const policy = productionPolicy();
        const production_types = await productionTypes(settings, policy);
        const readiness = {};
        for (const type of ['nfe', 'nfse']) {
            const issues = documentRequirements(type, settings);
            let nextNumber = null;
            if (settings) {
                const sequence = await get(`SELECT last_number FROM fiscal_sequences
                    WHERE tenant_key=? AND type=? AND environment=? AND cnpj=? AND serie=?`,
                [tenantKey, type, settings.ambiente, settings.cnpj, settings[type + 'Serie']]);
                nextNumber = Math.max(settings[type + 'NextNumber'], (sequence?.last_number ?? 0) + 1);
                if (nextNumber > 999999999) issues.push('A série atingiu o limite de numeração.');
            }
            readiness[type] = { issues, nextNumber };
        }
        return { settings, certificate_configured: Boolean(row?.certificate_encrypted),
            certificate: certificateStatus(row), certificate_history: history, readiness,
            certificate_expires: row?.certificate_expires || null, production_enabled: policy.enabled, production_types,
            production_cnpj_mismatch: Boolean(policy.enabled && settings && policy.cnpj && policy.cnpj !== settings.cnpj),
            libraries: { nfe: 'Brasil Fiscal ' + dependencies['@brasil-fiscal/nfe'], nfse: 'Brasil Fiscal ' + dependencies['@brasil-fiscal/nfse'] } };
    }
    async function saveSettings(body) {
        const settings = normalizeSettings(body);
        await ready();
        await checkProduction(settings);
        const saved = await run(`INSERT INTO fiscal_settings(tenant_key,settings_json) VALUES(?,?)
            ON CONFLICT(tenant_key) DO UPDATE SET settings_json=excluded.settings_json
            WHERE fiscal_settings.certificate_cnpj IS NULL OR fiscal_settings.certificate_cnpj=?`,
        [tenantKey, JSON.stringify(settings), settings.cnpj]);
        if (!saved.changes) fail('O CNPJ deve corresponder ao certificado instalado.');
        return safeSettings(await settingsRow());
    }
    async function saveCertificate(body, userId) {
        const row = await settingsRow();
        if (!row) fail('Salve os dados da empresa antes do certificado.');
        if (typeof body.pfx_base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.pfx_base64) || body.pfx_base64.length > 65536) fail('Envie um certificado A1 de até 48 KB.');
        if (typeof body.password !== 'string' || body.password.length > 1000) fail('Confira a senha do certificado.');
        const cert = await certificateLoader(Buffer.from(body.pfx_base64, 'base64'), body.password);
        if (cert.cnpj !== JSON.parse(row.settings_json).cnpj) fail('O certificado pertence a outro CNPJ.');
        const saved = await run(`UPDATE fiscal_settings SET certificate_encrypted=?,certificate_expires=?,certificate_cnpj=?,
            certificate_updated_by=? WHERE tenant_key=? AND json_extract(settings_json,'$.cnpj')=? AND certificate_encrypted IS ?`,
        [encryptCredential(JSON.stringify({ pfx: body.pfx_base64, password: body.password }), encryptionKey()),
            cert.notAfter.toISOString(), cert.cnpj, userId ?? null, tenantKey, cert.cnpj, row.certificate_encrypted]);
        if (!saved.changes) fail('A configuração ou o certificado mudou. Atualize a página antes de tentar novamente.', 409);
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
    async function testConnection(type) {
        choice(type, ['nfe', 'nfse'], 'o tipo de nota');
        const row = await settingsRow();
        if (!row) fail('Salve os dados da empresa antes do teste.');
        const settings = JSON.parse(row.settings_json);
        if (settings.ambiente === 'producao') requireProduction(settings);
        const cert = await certificate(settings);
        try {
            if (type === 'nfe') {
                const engine = await client({ settings_json: row.settings_json, environment: settings.ambiente, type }, cert);
                const result = await engine.statusServico({ modelo: '55' });
                return { ok: result.emOperacao === true, code: /^\d{3,4}$/.test(result.cStat) ? result.cStat : null };
            }
            const url = getAdnBaseUrl(settings.ambiente, serviceLayout(settings.ambiente));
            const response = await new TimedNFSeTransport().get(url + '/docs/index', cert);
            return { ok: response.statusCode >= 200 && response.statusCode < 400, code: response.statusCode };
        } catch {
            fail('Não foi possível acessar o serviço fiscal. Confira a conexão e a cadeia de certificados do servidor.', 502);
        }
    }
    const revision = row => crypto.createHash('sha256').update(row.draft_json).update(row.settings_json).digest('hex');
    function checkRevision(row, expected) {
        if (expected !== revision(row)) fail('O rascunho mudou. Atualize a lista e revise novamente.', 409);
    }
    const summary = row => {
        const draft = JSON.parse(row.draft_json);
        return { id: row.id, type: row.type, environment: row.environment, status: row.status, order_id: row.order_id,
            order_code: draft.orderCode || row.order_code || null,
            revision: row.status === 'draft' ? revision(row) : null,
            recipient: draft.recipient.nome, total: draftTotal(draft),
            number: row.type === 'nfse' ? serviceNumber(row.authorized_xml) : row.number,
            serie: row.type === 'nfe' ? row.serie : null,
            dps_number: row.type === 'nfse' ? row.number : null, dps_serie: row.type === 'nfse' ? row.serie : null,
            can_retire: row.status === 'blocked' || interrupted(row), correction_of: draft.correctionOf || null,
            access_key: row.access_key, message: row.message,
            has_xml: Boolean(row.authorized_xml), created_at: row.created_at };
    };
    async function find(id) {
        await ready();
        const row = await get('SELECT * FROM fiscal_documents WHERE id=? AND tenant_key=?', [id, tenantKey]);
        if (!row) fail('Nota não encontrada.', 404);
        return row;
    }
    async function validationHistory() {
        const row = await settingsRow();
        if (!row) fail('Configure a empresa para conferir os testes.');
        const config = JSON.parse(row.settings_json);
        const recent = await all(`SELECT d.id,d.type,d.status,d.created_at,d.draft_json,
            EXISTS(SELECT 1 FROM fiscal_events e WHERE e.tenant_key=d.tenant_key AND e.document_id=d.id AND e.kind='consult') AS consulted
            FROM fiscal_documents d WHERE d.tenant_key=? AND d.environment='homologacao'
            AND d.status IN ('authorized','cancelled') AND length(d.authorized_xml)>0
            AND json_extract(d.settings_json,'$.cnpj')=? AND json_extract(d.settings_json,'$.endereco.codigoMunicipio')=?
            ORDER BY d.id DESC LIMIT 50`,[tenantKey,config.cnpj,config.endereco.codigoMunicipio]);
        return recent.map(({draft_json,consulted,...entry}) => {
            const draft = JSON.parse(draft_json);
            const operations = entry.type === 'nfe' ? draft.items.map(item =>
                `UF ${draft.recipient.endereco.uf} · NCM ${item.ncm} · CFOP ${item.cfop} · CSOSN ${item.icms.csosn}`)
                : [`Serviço ${draft.service.codigoTributacaoNacional} · IBGE ${draft.service.codigoMunicipioPrestacao}`];
            return { ...entry, consulted:Boolean(consulted), operations:[...new Set(operations)] };
        });
    }
    async function alerts(userId, preference) {
        const row = await settingsRow();
        if (!row) fail('Configure a empresa antes de ativar os lembretes.');
        const { cnpj, ambiente } = JSON.parse(row.settings_json);
        const key = [tenantKey,cnpj,userId];
        if (preference !== undefined) {
            if (preference?.cnpj !== cnpj || typeof preference.enabled !== 'boolean') fail('Confira a empresa e a opção de lembretes.');
            await run(`INSERT INTO fiscal_alert_preferences(tenant_key,cnpj,user_id,enabled) VALUES(?,?,?,?)
                ON CONFLICT(tenant_key,cnpj,user_id) DO UPDATE SET enabled=excluded.enabled`,[...key,Number(preference.enabled)]);
        }
        const pref = await get('SELECT enabled FROM fiscal_alert_preferences WHERE tenant_key=? AND cnpj=? AND user_id=?',key);
        if (!pref?.enabled) return { enabled:false };
        const pending = await all(`SELECT type,status,count(*) AS count FROM fiscal_documents WHERE tenant_key=?
            AND environment=? AND json_extract(settings_json,'$.cnpj')=?
            AND (status IN ('review','blocked','rejected') OR (status='draft' AND created_at <= datetime('now','-7 days'))
                OR (status IN ('processing','preparing','cancelling') AND updated_at <= datetime('now','-2 minutes')))
            GROUP BY type,status ORDER BY type,status`,[tenantKey,ambiente,cnpj]);
        return { enabled:true, pending, environment:ambiente, certificate:certificateStatus(row) };
    }
    async function profileOwner() {
        const row = await settingsRow();
        if (!row) fail('Configure os dados fiscais da empresa primeiro.');
        return JSON.parse(row.settings_json).cnpj;
    }
    async function profiles() {
        const rows = await all(`SELECT id,type,name,fields,active,version,updated_at FROM fiscal_profiles
            WHERE tenant_key=? AND cnpj=? ORDER BY active DESC,name_key`, [tenantKey, await profileOwner()]);
        return rows.map(row => ({ ...row, active: Boolean(row.active), fields: JSON.parse(row.fields) }));
    }
    async function saveProfile(body, userId, id) {
        const owner = await profileOwner();
        if (owner !== body.cnpj) fail('O emitente mudou. Atualize a página.', 409);
        const type = choice(body.type, ['nfe','nfse'], 'o tipo');
        const name = text(body.name, 'o nome do perfil', 80);
        const values = [name, name.normalize('NFC').toLocaleLowerCase('pt-BR'), JSON.stringify(profileValues(type, body.fields || {})),
            body.active === false ? 0 : 1, userId, tenantKey, owner, type];
        try {
            const result = id == null
                ? await run('INSERT INTO fiscal_profiles(name,name_key,fields,active,updated_by,tenant_key,cnpj,type) VALUES(?,?,?,?,?,?,?,?)', values)
                : await run(`UPDATE fiscal_profiles SET name=?,name_key=?,fields=?,active=?,updated_by=?,version=version+1,
                    updated_at=CURRENT_TIMESTAMP WHERE tenant_key=? AND cnpj=? AND type=? AND id=? AND version=?`,
                [...values,id,number(body.version,'a versão',1,999999999,true)]);
            if (!result.changes) fail('Perfil alterado ou indisponível. Atualize a lista.', 409);
        } catch (e) {
            if (e.code === 'SQLITE_CONSTRAINT') fail('Já existe um perfil com esse nome para o tipo de nota.', 409);
            throw e;
        }
        return profiles();
    }
    async function list(type) {
        await ready();
        return (await all('SELECT * FROM fiscal_documents WHERE tenant_key=? AND type=? ORDER BY id DESC LIMIT 200', [tenantKey, choice(type, ['nfe','nfse'], 'o tipo')])).map(summary);
    }
    function historyFilter(input) {
        const conditions = ['d.tenant_key=?','d.type=?'];
        const args = [tenantKey, choice(input.type || 'nfe',['nfe','nfse'],'o tipo')];
        const filter = (sql, ...values) => { conditions.push(sql); args.push(...values); };
        if (input.environment) filter('d.environment=?',choice(input.environment,['homologacao','producao'],'o ambiente'));
        if (input.status) filter('d.status=?',choice(input.status,
            ['draft','preparing','processing','authorized','cancelling','cancelled','rejected','review','blocked','retired','corrected'],'a situação'));
        if (input.orderId) filter('d.order_id=?',number(input.orderId,'o pedido',1,999999999,true));
        for (const day of [input.from,input.to]) {
            if (day && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) ||
                new Date(day).toISOString().slice(0,10) !== day)) fail('Confira as datas.');
        }
        if (input.from && input.to && input.from > input.to) fail('Confira o período.');
        if (input.from) filter("d.created_at>=datetime(?,'+3 hours')",input.from);
        if (input.to) filter("d.created_at<datetime(?,'+1 day','+3 hours')",input.to);
        const q = String(input.q || '').trim();
        if (q) {
            text(q,'a busca',100);
            filter(`(instr(lower(json_extract(d.draft_json,'$.recipient.nome')),lower(?))
                OR instr(lower(coalesce(json_extract(d.draft_json,'$.orderCode'),o.tracking_code)),lower(?))
                OR instr(d.access_key,?) OR CAST(d.number AS TEXT)=? OR CAST(d.id AS TEXT)=?
                OR (d.type='nfse' AND ? GLOB '[0-9]*' AND instr(d.authorized_xml,'nNFSe>'||?||'<')))`,q,q,q,q,q,q,q);
        }
        return { sql: 'FROM fiscal_documents d LEFT JOIN orders o ON o.id=d.order_id WHERE ' + conditions.join(' AND '), args };
    }
    async function history(input) {
        await ready();
        const { sql, args } = historyFilter(input);
        const requested = number(input.page || 1,'a página',1,99999999,true);
        const groups = await all(`SELECT d.environment,d.status,count(*) AS count,
            SUM(CASE WHEN d.status='authorized' THEN CASE WHEN d.type='nfe'
                THEN (SELECT SUM(round(json_extract(value,'$.valorTotal')*100)) FROM json_each(d.draft_json,'$.items'))
                ELSE round(json_extract(d.draft_json,'$.service.valor')*100) END ELSE 0 END) AS cents
            ${sql} GROUP BY d.environment,d.status ORDER BY d.environment`,args);
        const total = groups.reduce((sum,group) => sum + group.count,0);
        const pageSize = 25;
        const pages = Math.max(1, Math.ceil(total / pageSize));
        const page = Math.min(requested,pages);
        const rows = await all(`SELECT d.*,o.tracking_code AS order_code ${sql} ORDER BY d.id DESC LIMIT ? OFFSET ?`,
            [...args,pageSize,(page-1)*pageSize]);
        return { documents:rows.map(summary), page, pages, total, groups };
    }
    async function accounting({type,environment,from,to,basis='document'}) {
        await ready();
        if (!type || !environment || !from || !to) fail('Selecione tipo, ambiente e período para exportar.');
        const validated = historyFilter({type,environment,from,to});
        choice(basis,['document','created'],'a referência do período');
        const tag = type === 'nfe' ? 'dhEmi>' : 'dCompet>';
        // Keep the calendar day printed in the XML, including time zone offsets.
        const field = `CASE WHEN instr(d.authorized_xml,'${tag}')>0 THEN
            substr(d.authorized_xml,instr(d.authorized_xml,'${tag}')+${tag.length},10) END`;
        const byDate = basis === 'document';
        const {sql,args} = byDate ? historyFilter({type,environment}) : validated;
        const base = sql + " AND d.status IN ('authorized','cancelled') AND d.authorized_xml IS NOT NULL";
        const scope = base + (byDate ? ` AND (${field}) BETWEEN ? AND ?` : '');
        if (byDate) {
            const missing = await get(`SELECT 1 ${base} AND (date(${field}) IS NULL OR date(${field})<>(${field})) LIMIT 1`,args);
            if (missing) fail('Há XML sem data fiscal identificável neste ambiente. Exporte por criação e confira os documentos com a contabilidade.',409);
            args.push(from,to);
        }
        const limit = 20 * 1024 * 1024;
        // NF-e event_xml may still hold protNFe from the authorization, even for a cancelled note.
        const event = `CASE WHEN d.status='cancelled' AND length(d.access_key)>0 THEN
            CASE WHEN d.type='nfse' AND instr(d.event_xml,d.access_key)>0 AND instr(d.event_xml,'e101101')>0 THEN d.event_xml
            WHEN d.type='nfe' THEN (SELECT e.response_xml FROM fiscal_events e
                WHERE e.tenant_key=d.tenant_key AND e.document_id=d.id AND e.kind='cancel' AND e.result_code='135'
                AND instr(e.response_xml,'<chNFe>'||d.access_key||'</chNFe>')>0
                AND instr(e.response_xml,'<tpEvento>110111</tpEvento>')>0
                AND instr(e.response_xml,'<cStat>135</cStat>')>0 ORDER BY e.id DESC LIMIT 1)
            END END`;
        const {count,bytes} = await get(`SELECT count(*) count,sum(length(CAST(d.authorized_xml AS BLOB))
            + coalesce(length(CAST((${event}) AS BLOB)),0)) bytes ${scope}`,args);
        if (!count) fail('Nenhum XML autorizado ou cancelado no período selecionado.',404);
        if (count > 500 || bytes > limit) fail('Lote muito grande. Reduza o período para até 500 documentos e 20 MB.',413);
        const rows = await all(`SELECT d.id,d.type,d.status,d.created_at,d.number,d.serie,d.authorized_xml,(${field}) AS document_date,
            json_extract(d.settings_json,'$.cnpj') AS cnpj,(${event}) AS cancellation
            ${scope} ORDER BY d.id LIMIT 501`,args);
        if (rows.length !== count || rows.reduce((sum,r) => sum + Buffer.byteLength(r.authorized_xml) +
            Buffer.byteLength(r.cancellation || ''),0) > limit) fail('Lote alterado. Repita a exportação.',409);
        const files = [];
        const manifest = [`Registro;CNPJ;Tipo;Ambiente;Criado em UTC;${type === 'nfe' ? 'Emissão' : 'Competência'};Número oficial;Série NF-e;DPS;Situação;Cancelamento`];
        for (const row of rows) {
            const name = `${row.cnpj}/${type}-${row.id}`;
            const cancelled = row.status === 'cancelled';
            files.push({ name:name+'.xml', data:row.authorized_xml });
            if (row.cancellation) files.push({name:name+'-cancelamento.xml',data:row.cancellation});
            manifest.push([row.id,row.cnpj,type,environment,row.created_at,/^\d{4}-\d{2}-\d{2}$/.test(row.document_date) ? row.document_date : '',type === 'nfe' ? row.number : serviceNumber(row.authorized_xml),
                type === 'nfe' ? row.serie : '',type === 'nfse' ? row.number : '',cancelled ? 'Cancelada' : 'Autorizada',
                cancelled ? (row.cancellation ? 'Anexo' : 'Sem XML de evento disponível') : ''].join(';'));
        }
        files.push({ name:'indice.csv',data:'\uFEFF'+manifest.join('\r\n') });
        return files;
    }
    async function orders(search = '') {
        await ready();
        const q = String(search).trim().slice(0, 100);
        return all(`SELECT id,tracking_code,client_name,total_price FROM orders
            WHERE status NOT LIKE '%cancelad%' AND status NOT LIKE '%arquivad%'
            AND (instr(lower(tracking_code),lower(?)) OR instr(lower(client_name),lower(?)))
            ORDER BY id DESC LIMIT 100`, [q,q]);
    }
    async function orderDetails(id) {
        await ready();
        id = number(id, 'o pedido', 1, 999999999, true);
        const result = await get(orderSnapshot, [id]);
        if (!result) fail('Pedido inexistente, cancelado ou arquivado.', 404);
        const order = JSON.parse(result.snapshot);
        const lines = order.lines.length ? order.lines : [{ product:order.product, sizes:order.sizes_json, price:order.unit_price }];
        const items = lines.map(line => {
            let sizes;
            try { sizes = JSON.parse(line.sizes || '{}'); } catch { fail('Revise a grade do pedido.', 409); }
            const quantidade = Object.values(sizes || {}).reduce((n, v) => n + (Number(v) || 0), 0);
            return { descricao: line.product || '', quantidade: quantidade || '', valorUnitario: line.price || '' };
        });
        return { id, code:order.code, name:order.client_name, document:order.document || '', total:order.total_price,
            discount:order.discount, items, fingerprint:crypto.createHash('sha256').update(result.snapshot).digest('hex') };
    }
    async function detail(id) {
        const row = await find(id);
        const { cnpj, razaoSocial } = JSON.parse(row.settings_json);
        const events = await all(`SELECT kind,reason,protocol,result_code,created_at,created_by FROM fiscal_events
            WHERE tenant_key=? AND document_id=? ORDER BY id`,[tenantKey,id]);
        const successor = row.status === 'corrected' && await get(`SELECT id FROM fiscal_documents
            WHERE tenant_key=? AND json_extract(draft_json,'$.correctionOf')=?`,[tenantKey,row.id]);
        return { ...summary(row), events, corrected_by:successor?.id || null, form: correctionForm(row), issuer:{ cnpj, razaoSocial }, protocol:row.protocol };
    }
    async function updateDraft(id, body) {
        const row = await find(id);
        if (row.status !== 'draft') fail('Somente rascunhos podem ser alterados.', 409);
        checkRevision(row, body.revision);
        const draft = normalizeDraft(body);
        if (row.type !== draft.type || row.order_id !== draft.orderId) fail('Preserve o tipo e o pedido do rascunho.', 409);
        await checkProduction(JSON.parse(row.settings_json),row.type);
        const original = JSON.parse(row.draft_json);
        if (original.correctionOf) draft.correctionOf = original.correctionOf;
        if ((await settingsRow())?.settings_json !== row.settings_json) fail('Configuração alterada. Recrie o rascunho.', 409);
        draft.orderFingerprint = original.orderFingerprint;
        await checkOrder(draft);
        const result = await run(`UPDATE fiscal_documents SET draft_json=?,updated_at=CURRENT_TIMESTAMP
            WHERE tenant_key=? AND id=? AND status='draft' AND draft_json=?`, [JSON.stringify(draft),tenantKey,id,row.draft_json]);
        if (!result.changes) fail('Rascunho alterado. Atualize a lista.', 409);
        return summary(await find(id));
    }
    async function discard(id, expected) {
        const row = await find(id);
        if (expected !== undefined) checkRevision(row, expected);
        const result = await run("DELETE FROM fiscal_documents WHERE id=? AND tenant_key=? AND status='draft' AND draft_json=?", [id, tenantKey, row.draft_json]);
        if (!result.changes) fail('Somente rascunhos não enviados podem ser excluídos.', 409);
        return { message: 'Rascunho excluído.' };
    }
    async function retire(id, userId) {
        const row = await find(id);
        if (row.status !== 'blocked' && !interrupted(row)) fail('Somente tentativas sem envio podem ser encerradas.', 409);
        const result = await run(`UPDATE fiscal_documents SET status='retired',updated_at=CURRENT_TIMESTAMP,
            message='Tentativa encerrada sem envio. Confira a numeração com a contabilidade antes de regularizá-la.'
            WHERE id=? AND tenant_key=? AND status=? AND authorized_xml IS NULL
            AND (status='blocked' OR (signed_xml IS NULL AND access_key IS NULL AND dps_id IS NULL
                AND updated_at <= datetime('now','-2 minutes')))`, [id, tenantKey, row.status]);
        if (!result.changes) fail('A situação mudou. Atualize o histórico.', 409);
        await run("INSERT INTO fiscal_events(tenant_key,document_id,kind,created_by) VALUES(?,?,'retired',?)", [tenantKey,id,userId]);
        return summary(await find(id));
    }
    async function checkOrder(draft, creating = false) {
        if (!draft.orderId) return;
        const current = await get(orderSnapshot, [draft.orderId]);
        if (!current) fail('Pedido inexistente, cancelado ou arquivado.', 409);
        const order = JSON.parse(current.snapshot);
        const fingerprint = crypto.createHash('sha256').update(current.snapshot).digest('hex');
        if (!creating && draft.orderFingerprint !== fingerprint) {
            fail('Pedido alterado ou rascunho antigo. Confira o pedido e crie outro rascunho antes de emitir.', 409);
        }
        const doc = order.document?.replace(/\D/g, '');
        const name = value => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
        if (doc ? doc !== (draft.recipient.cpf || draft.recipient.cnpj) : name(order.client_name) !== name(draft.recipient.nome)) {
            fail('O destinatário não corresponde ao cliente do pedido.', 409);
        }
        if (money(order.total_price) !== draftTotal(draft)) fail('O valor da nota diverge do pedido. Emissão parcial ainda não disponível.', 409);
        if (draft.type === 'nfe') {
            if (Number(order.discount) > 0) fail('Emissão com desconto ainda não disponível.', 409);
            const quantities = order.lines.length ? order.lines.map(line => line.sizes) : [order.sizes_json];
            const total = quantities.reduce((sum, sizes) => {
                let grade;
                try { grade = JSON.parse(sizes || '{}'); } catch { fail('Revise a grade do pedido.', 409); }
                return sum + Object.values(grade || {}).reduce((n, value) => n + (Number(value) || 0), 0);
            }, 0);
            if (total > 0 && Math.abs(total - draft.items.reduce((n, item) => n + item.quantidade, 0)) > 0.00001) {
                fail('A quantidade de produtos diverge da grade do pedido.', 409);
            }
        }
        draft.orderCode = order.code;
        draft.orderFingerprint = fingerprint;
        return current.snapshot;
    }
    async function correction(id, currentSettings) {
        const source = await find(id);
        if (source.status !== 'rejected' || source.authorized_xml || source.protocol) {
            fail('Correção indisponível. Atualize o histórico e confira a situação da nota.', 409);
        }
        const config = currentSettings || JSON.parse((await settingsRow()).settings_json);
        if (config.ambiente !== source.environment || config.cnpj !== JSON.parse(source.settings_json).cnpj) {
            fail('Retorne ao ambiente e ao emitente da rejeição para corrigir.', 409);
        }
        return correctionForm(source);
    }
    async function create(body, userId, correctionId) {
        const requestKey = text(body.request_key, 'a referência', 80);
        await ready();
        const existing = await get('SELECT * FROM fiscal_documents WHERE tenant_key=? AND request_key=?', [tenantKey, requestKey]);
        if (existing) {
            if (correctionId && JSON.parse(existing.draft_json).correctionOf !== Number(correctionId)) fail('Referência de correção inválida.', 409);
            return summary(existing);
        }
        const draft = normalizeDraft(body);
        const settings = await settingsRow();
        if (!settings) fail('Configure os dados fiscais da empresa primeiro.');
        const config = JSON.parse(settings.settings_json);
        await checkProduction(config,draft.type);
        if (body.issuerCnpj && (config.cnpj !== body.issuerCnpj || config.ambiente !== body.environment)) {
            fail('O emitente ou ambiente mudou. Atualize a página antes de criar a nota.',409);
        }
        if (correctionId != null) {
            const original = await correction(correctionId, config);
            if (original.type !== draft.type || (original.orderId || null) !== draft.orderId) fail('Preserve o tipo e o pedido da nota rejeitada.', 409);
            draft.correctionOf = Number(correctionId);
        }
        await checkOrder(draft, true);
        if (body.orderFingerprint && body.orderFingerprint !== draft.orderFingerprint) fail('Pedido alterado. Importe novamente os dados.', 409);
        try {
            const result = await run(`INSERT INTO fiscal_documents(tenant_key,request_key,type,environment,order_id,draft_json,settings_json,created_by)
                VALUES(?,?,?,?,?,?,?,?)`, [tenantKey, requestKey, draft.type, config.ambiente, draft.orderId, JSON.stringify(draft), settings.settings_json, userId]);
            return summary(await find(result.id));
        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT') {
                const duplicate = await get('SELECT * FROM fiscal_documents WHERE tenant_key=? AND request_key=?', [tenantKey, requestKey]);
                if (duplicate) return summary(duplicate);
                if (correctionId) fail('Já existe uma correção para esta tentativa. Atualize o histórico.', 409);
                fail('Este pedido já possui uma nota deste tipo neste ambiente. Consulte o histórico.', 409);
            }
            throw error;
        }
    }
    async function client(row, cert, hooks = {}) {
        const settings = JSON.parse(row.settings_json);
        if (row.environment === 'producao') requireProduction(settings);
        if (clientFactory) return clientFactory(row, cert, hooks);
        const common = { pfx: cert.pfx, senha: cert.password, ambiente: row.environment, certificate: { load: async () => cert } };
        if (row.type === 'nfse') {
            const transport = new TimedNFSeTransport();
            const post = transport.postJson.bind(transport);
            if (hooks.beforeSend) transport.postJson = async (url, body, credentials) => {
                await hooks.beforeSend(gunzipBase64(body.dpsXmlGZipB64 || body.pedidoRegistroEventoXmlGZipB64));
                return post(url, body, credentials);
            };
            const leiaute = serviceLayout(row.environment, row.signed_xml);
            if (hooks.cancellation) {
                const register = new RegistrarEventoNFSeUseCase({ certificate: common.certificate, transport,
                    signer: new NFSeXmlSigner('infPedReg', 'pedRegEvento'), baseUrl: getAdnBaseUrl(row.environment, leiaute) });
                return { cancelar: input => register.execute(input.chaveAcesso, buildServiceCancellation({
                    ...input, ambiente: row.environment === 'producao' ? 1 : 2
                }, leiaute)) };
            }
            return NFSeCore.create({ ...common, transport, leiaute, codigoMunicipio: settings.endereco.codigoMunicipio,
                ...(hooks.xml ? { xmlBuilder: { build: () => hooks.xml } } : {}) });
        }
        const transport = new NodeHttpSefazTransport({ rejectUnauthorized: true, timeout: 30000 });
        return NFeCore.create({ ...common, uf: settings.endereco.uf,
            ...(hooks.xml ? { xmlBuilder: { build: () => hooks.xml } } : {}),
            transport: { send: async request => {
                if (hooks.beforeSend) await hooks.beforeSend(request.xml);
                const response = await transport.send(request);
                if (hooks.afterSend) await hooks.afterSend(response.xml);
                return response;
            } } });
    }
    async function emit(id, confirmation, expected) {
        const row = await find(id);
        if (row.status !== 'draft') fail('Nota já enviada ou em conferência. Consulte o status antes de qualquer nova emissão.', 409);
        if (expected !== undefined) checkRevision(row, expected);
        if (confirmation !== (row.environment === 'producao' ? 'EMITIR NOTA FISCAL' : 'EMITIR TESTE')) fail('Confirme o ambiente antes de emitir.');
        const settings = JSON.parse(row.settings_json);
        if (settings.ambiente !== row.environment) fail('Ambiente do rascunho inconsistente.',409);
        await checkProduction(settings,row.type);
        if ((await settingsRow())?.settings_json !== row.settings_json) fail('A configuração fiscal mudou. Exclua este rascunho e crie outro para usar os dados e a numeração atuais.');
        const draft = JSON.parse(row.draft_json);
        buildPayload(draft, settings, { serie: 1, numero: 1 }); // Validate before reserving a number.
        const cert = await certificate(settings);
        const snapshot = await checkOrder(draft);
        if (row.environment === 'producao') requireProduction(settings);
        const serie = row.type === 'nfe' ? settings.nfeSerie : settings.nfseSerie;
        const lock = await run("UPDATE fiscal_documents SET status='preparing',serie=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='draft' AND draft_json=?", [serie,id,tenantKey,row.draft_json])
            .catch(error => {
                if (error.message.includes('fiscal_sequence_limit')) fail('Limite de numeração atingido. Configure outra série com o contador.');
                throw error;
            });
        if (!lock.changes) fail('Esta nota já está sendo enviada.', 409);
        let sent = false;
        let protocolXml;
        try {
            const reserved = await find(id);
            const payload = buildPayload(draft, settings, { serie, numero: reserved.number });
            let signedXml = '';
            let accessKey = null;
            let dpsId = null;
            if (row.type === 'nfe') {
                signedXml = buildNfeXml(payload);
                accessKey = signedXml.match(/Id="NFe(\d{44})"/)?.[1];
            } else {
                signedXml = buildDpsXml(payload);
                dpsId = signedXml.match(/Id="(DPS[^"]+)"/)?.[1];
            }
            if (row.type === 'nfe' ? !accessKey : !dpsId) throw new Error('Identificador ausente');
            // Commit the signed payload and cross the transmission boundary once,
            // immediately before transport. A retired preparation can never send.
            const beforeSend = async envelope => {
                const xml = row.type === 'nfe' ? envelope.match(/<NFe\b[\s\S]*?<\/NFe>/)?.[0] : envelope;
                if (!xml?.includes(row.type === 'nfe' ? accessKey : dpsId)) throw new Error('XML divergente');
                if (row.environment === 'producao') requireProduction(settings);
                const started = await run(`UPDATE fiscal_documents SET status='processing',access_key=?,dps_id=?,signed_xml=?,updated_at=CURRENT_TIMESTAMP
                    WHERE id=? AND tenant_key=? AND status='preparing'
                    ${draft.orderId ? 'AND (' + orderSnapshot + ')=?' : ''}`,
                    [accessKey, dpsId, xml, id, tenantKey, ...(draft.orderId ? [draft.orderId,snapshot] : [])]);
                if (!started.changes) fail('Preparação encerrada ou pedido alterado.', 409);
                sent = true;
                row.access_key = accessKey;
            };
            const engine = await client(row, cert, {
                xml: signedXml,
                beforeSend,
                afterSend: async response => {
                    // Persist the protocol before parsing so an interrupted response can be reconciled.
                    const protocols = response.match(/<protNFe\b[\s\S]*?<\/protNFe>/g);
                    protocolXml = protocols?.length === 1 ? protocols[0] : null;
                    if (protocolXml && protocolXml.includes(`<chNFe>${accessKey}</chNFe>`)) {
                        await run('UPDATE fiscal_documents SET event_xml=? WHERE id=? AND tenant_key=?', [protocolXml, id, tenantKey]);
                    }
                }
            });
            if (clientFactory) await beforeSend(signedXml);
            const result = row.type === 'nfe' ? await engine.transmitir(payload) : await engine.emitir(payload);
            if (row.type === 'nfe' ? result.chaveAcesso !== accessKey || !result.protocolo :
                !matchesServiceKey(result.xmlNfse, result.chaveAcesso) || (result.idDps && result.idDps !== dpsId)) {
                throw new Error('Inconsistent response');
            }
            if (!result.autorizada || !result.chaveAcesso || !(result.xmlProtocolado || result.xmlNfse)) throw new Error('Incomplete authorization');
            await run(`UPDATE fiscal_documents SET status='authorized',access_key=?,protocol=?,authorized_xml=?,message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='processing'`,
                [result.chaveAcesso, result.protocolo || null, result.xmlProtocolado || result.xmlNfse, 'Autorizada', id, tenantKey]);
        } catch (error) {
            const failure = sent ? transmissionFailure(error, row, protocolXml) :
                { status: 'blocked', message: 'Falha ao preparar a emissão. Número reservado para conferência fiscal.' };
            await run(`UPDATE fiscal_documents SET status=?,message=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status=?`,
                [failure.status, failure.message, id, tenantKey, sent ? 'processing' : 'preparing']);
        }
        return summary(await find(id));
    }
    async function consult(id, userId) {
        const row = await find(id);
        if (!['processing','cancelling','review','authorized','cancelled'].includes(row.status)) fail('Esta nota ainda não foi enviada.');
        if (['processing','cancelling'].includes(row.status) && Date.now() - Date.parse(row.updated_at + 'Z') < 120000) fail('Envio em andamento. Aguarde antes de consultar.', 409);
        if (interrupted(row)) fail('Preparação interrompida antes do envio. Atualize o histórico.', 409);
        if (row.environment === 'producao') requireProduction(JSON.parse(row.settings_json));
        const cert = await certificate(JSON.parse(row.settings_json));
        try {
            await reconcile(row, cert);
        } catch (error) {
            const code = error.name === 'SefazRejectError' && /^\d{3,4}$/.test(error.cStat) ? error.cStat : null;
            const reason = code === '217' ? 'SEFAZ 217 — a nota ainda não foi localizada pela chave.' :
                code ? `SEFAZ ${code} — consulta sem confirmação.` :
                error.fiscalPublic && error.status === 409 ? error.message : 'Não foi possível confirmar a situação com o autorizador.';
            const current = await find(id);
            if (current.status !== row.status) return summary(current);
            await run(`INSERT INTO fiscal_events(tenant_key,document_id,kind,created_by,reason,result_code)
                VALUES(?,?,'consult_pending',?,?,?)`, [tenantKey,id,userId,reason,code]);
            fail(reason + ' Aguarde e consulte novamente. Não repita o envio.', 409);
        }
        await run("INSERT INTO fiscal_events(tenant_key,document_id,kind,created_by) VALUES(?,?,'consult',?)",[tenantKey,id,userId]);
        return summary(await find(id));
    }
    async function reconcile(row, cert) {
        const id = row.id;
        let rawResponse = '';
        const engine = await client(row, cert, { afterSend: async xml => { rawResponse = xml; } });
        if (row.type === 'nfse') {
            const key = row.access_key || (await engine.consultarPorDps(row.dps_id)).chaveAcesso;
            if (!/^\d{50}$/.test(key)) fail('DPS ainda sem chave de NFS-e confirmada.', 409);
            const result = await engine.consultar(key);
            if (!result.encontrada || !result.xmlNfse) fail('NFS-e ainda sem XML disponível.', 409);
            if ((result.chaveAcesso && result.chaveAcesso !== key) || !matchesServiceKey(result.xmlNfse, key)) {
                fail('XML sem confirmação da chave consultada.', 409);
            }
            const events = await engine.consultarEventos(key);
            const cancelled = events.eventos.some(xml => /<e101101\b/.test(xml));
            await run(`UPDATE fiscal_documents SET status=?,access_key=?,authorized_xml=COALESCE(authorized_xml,?),message=?,updated_at=CURRENT_TIMESTAMP
                WHERE id=? AND tenant_key=? AND status=?`,
                [cancelled || row.status === 'cancelled' ? 'cancelled' : 'authorized', key, result.xmlNfse, cancelled ? 'Cancelamento localizado no ambiente nacional' : 'Nota localizada no ambiente nacional', id, tenantKey, row.status]);
        } else {
            const result = await engine.consultarProtocolo(row.access_key);
            if (!['100','101'].includes(result.codigoStatus)) fail('Consulta sem confirmação. Confira a situação da nota.', 409);
            const protocolXml = [rawResponse, row.event_xml].map(xml => xml?.match(/<protNFe\b[\s\S]*?<\/protNFe>/)?.[0])
                .find(xml => xml && result.protocolo && xml.includes(`<nProt>${result.protocolo}</nProt>`) &&
                    xml.includes(`<chNFe>${row.access_key}</chNFe>`) && xml.includes('<cStat>100</cStat>') &&
                    xml.includes(`<tpAmb>${row.environment === 'producao' ? 1 : 2}</tpAmb>`));
            if (!row.authorized_xml && (!protocolXml || !row.signed_xml)) fail('Protocolo da chave consultada ainda não confirmado.', 409);
            const recovered = protocolXml && row.signed_xml ? `<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe">${row.signed_xml.replace(/<\?xml[^>]*>/, '')}${protocolXml}</nfeProc>` : null;
            await run(`UPDATE fiscal_documents SET status=?,protocol=COALESCE(protocol,?),authorized_xml=COALESCE(authorized_xml,?),message=?,updated_at=CURRENT_TIMESTAMP
                WHERE id=? AND tenant_key=? AND status=?`,
                [row.status === 'cancelled' || result.codigoStatus === '101' || /<retConsSitNFe\b[^>]*>[\s\S]*?<cStat>101<\/cStat>/.test(rawResponse) ? 'cancelled' : 'authorized', result.protocolo || null, recovered, result.motivo, id, tenantKey, row.status]);
        }
    }
    async function cancel(id, reason, userId) {
        const row = await find(id);
        if (row.status !== 'authorized') fail('Somente notas autorizadas podem ser canceladas.');
        const justification = text(reason, 'a justificativa', 255);
        if (justification.length < 15) fail('A justificativa deve ter ao menos 15 caracteres.');
        const settings = JSON.parse(row.settings_json);
        const cert = await certificate(settings);
        if (row.environment === 'producao') requireProduction(settings);
        const lock = await run("UPDATE fiscal_documents SET status='cancelling',message='Cancelamento solicitado; consulte antes de repetir.',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='authorized'", [id, tenantKey]);
        if (!lock.changes) fail('Já existe uma operação em andamento para esta nota.', 409);
        try {
            const event = await run(`INSERT INTO fiscal_events(tenant_key,document_id,kind,created_by,reason)
                VALUES(?,?,'cancel',?,?)`, [tenantKey,id,userId,justification]);
            // Capture exact SOAP envelopes before the SDK reduces them to status fields.
            const engine = await client(row, cert, {
                cancellation: true,
                beforeSend: async xml => {
                    await run('UPDATE fiscal_events SET request_xml=? WHERE tenant_key=? AND id=?', [xml,tenantKey,event.id]);
                    if (row.environment === 'producao') requireProduction(settings);
                },
                afterSend: xml => run('UPDATE fiscal_events SET response_xml=? WHERE tenant_key=? AND id=?', [xml,tenantKey,event.id])
            });
            const result = row.type === 'nfe'
                // The NF-e SDK interpolates xJust directly into XML.
                ? await engine.cancelar({ chaveAcesso: row.access_key, cnpj: settings.cnpj, protocolo: row.protocol,
                    justificativa: literalQuotes(escapeXml(justification.normalize('NFC'))) })
                : await engine.cancelar({ chaveAcesso: row.access_key, autorCnpj: settings.cnpj, cMotivo: 9, xMotivo: justification });
            await run(`UPDATE fiscal_events SET response_xml=COALESCE(response_xml,?),protocol=?,result_code=?
                WHERE tenant_key=? AND id=?`, [result.xmlEvento || null, result.nProt || result.protocolo || null,
                result.cStat || (result.registrado ? 'registered' : null),tenantKey,event.id]);
            if (!(result.registrado || result.cStat === '135') || (result.chNFe && result.chNFe !== row.access_key)) {
                fail('Cancelamento sem confirmação. Consulte a nota.', 409);
            }
            await run("UPDATE fiscal_documents SET status='cancelled',event_xml=COALESCE(?,event_xml),message='Cancelamento autorizado',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=?", [result.xmlEvento || null, id, tenantKey]);
        } catch (error) {
            await run("UPDATE fiscal_documents SET status='review',updated_at=CURRENT_TIMESTAMP WHERE id=? AND tenant_key=? AND status='cancelling'", [id,tenantKey]);
            throw error;
        }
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
    return { ready, getSettings: async () => safeSettings(await settingsRow()), saveSettings, saveCertificate, testConnection,
        validationHistory, alerts, profiles, saveProfile, list, history, accounting, orders, orderDetails, detail, updateDraft, discard, retire, create, correction, emit, consult, cancel, download };
}

module.exports = { createFiscalService, normalizeSettings, normalizeDraft, buildPayload, buildNfeXml, buildDpsXml, buildServiceCancellation, serviceLayout, loadCertificate };
