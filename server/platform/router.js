const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const sharp = require('sharp');
const { rateLimit } = require('express-rate-limit');
const { validateCompany, validateSubscription } = require('./profile');
const { validateBranding, saveAsset, saveProfile } = require('./branding');
const { validatePlan, assignment, syncCompanyPlan } = require('./plans');
const { validPeriod, isBillingPeriod, generateInvoice } = require('./billing');

function billingMetadata(body) {
    const billing_status = body.billing_status || 'active';
    const grace_days = Number(body.grace_days ?? 0);
    const notes = String(body.notes || '').trim();
    if (!['active', 'exempt', 'trial', 'cancelled'].includes(billing_status) || !Number.isInteger(grace_days) || grace_days < 0 || grace_days > 90 || notes.length > 2000) throw new Error('Configuração de plano inválida.');
    return { billing_status, grace_days, notes };
}

function createPlatformRouter(store, runtime, config) {
    const router = express.Router();
    async function credentials() {
        await store.ready;
        await store.run('INSERT OR IGNORE INTO owner_credentials(id,password_hash,must_change) VALUES (1,?,?)', [config.passwordHash, config.requirePasswordChange ? 1 : 0]);
        return (await store.all('SELECT * FROM owner_credentials WHERE id=1'))[0];
    }
    const session = credential => ({
        token: jwt.sign({ scope: 'platform', email: config.email, version: credential.version }, config.secret,
            { expiresIn: '4h', audience: 'oryon-platform', issuer: 'oryon-platform' }),
        mustChangePassword: Boolean(credential.must_change)
    });
    const audit = (actor, action, slug) => store.run('INSERT INTO audit(actor,action,company_slug) VALUES (?,?,?)', [actor, action, slug]);
    router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
    router.post('/session', rateLimit({ windowMs: 900000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }), async (req, res) => {
        const { email, password } = req.body || {};
        const credential = await credentials();
        if (String(email).toLowerCase() !== config.email.toLowerCase() || typeof password !== 'string' || Buffer.byteLength(password) > 72 || !(await bcrypt.compare(password, credential.password_hash))) {
            return res.status(401).json({ message: 'E-mail ou senha do painel incorretos.' });
        }
        res.json(session(credential));
    });
    router.use(async (req, res, next) => {
        try {
            const token = jwt.verify(String(req.headers.authorization || '').replace(/^Bearer /, ''), config.secret, { algorithms: ['HS256'], audience: 'oryon-platform', issuer: 'oryon-platform' });
            if (token.scope !== 'platform' || token.email !== config.email) throw new Error();
            const credential = await credentials();
            if (token.version !== credential.version) throw new Error();
            if (credential.must_change && req.path !== '/account/password') return res.status(403).json({ message: 'Troque a senha temporária para continuar.' });
            req.actor = token.email;
            req.credential = credential;
            next();
        } catch { res.status(401).json({ message: 'Entre novamente no painel do desenvolvedor.' }); }
    });
    router.use('/support', require('./support').supportRouter(store));
    router.post('/session/refresh', (req, res) => res.json(session(req.credential)));
    router.post('/account/password', rateLimit({ windowMs: 900000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }), async (req, res) => {
        const { currentPassword, newPassword } = req.body || {};
        if (typeof currentPassword !== 'string' || Buffer.byteLength(currentPassword) > 72 || !(await bcrypt.compare(currentPassword, req.credential.password_hash))) {
            return res.status(400).json({ message: 'A senha atual está incorreta.' });
        }
        if (typeof newPassword !== 'string' || newPassword.length < 12 || Buffer.byteLength(newPassword) > 72 || newPassword === currentPassword) {
            return res.status(400).json({ message: 'Escolha uma senha diferente, com pelo menos 12 caracteres e até 72 bytes.' });
        }
        const hash = await bcrypt.hash(newPassword, 12);
        const result = await store.run('UPDATE owner_credentials SET password_hash=?,version=version+1,must_change=0 WHERE id=1 AND version=?', [hash, req.credential.version]);
        if (!result.changes) return res.status(409).json({ message: 'A senha foi alterada em outra sessão. Entre novamente.' });
        await audit(req.actor, 'password_changed', 'platform');
        res.json({ ...session(await credentials()), message: 'Senha alterada. As sessões anteriores foram encerradas.' });
    });
    router.get('/companies', async (_req, res) => {
        await store.ready;
        const rows = await store.all('SELECT * FROM companies ORDER BY created_at DESC, slug');
        const settings = (await store.all('SELECT value FROM platform_settings WHERE id=1'))[0];
        const plans = await store.all('SELECT * FROM plans ORDER BY name, id');
        res.json({ companies: rows.map(row => ({ ...row, module_overrides: JSON.parse(row.module_overrides), profile: JSON.parse(row.profile) })), plans: plans.map(plan => ({ ...plan, modules: JSON.parse(plan.modules), prices: JSON.parse(plan.prices) })), invoices: await store.all('SELECT * FROM invoices ORDER BY due_date DESC'), settings: settings ? JSON.parse(settings.value) : {} });
    });
    router.post('/plans', async (req, res) => {
        let plan;
        try { plan = validatePlan(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        const result = await store.run('INSERT INTO plans(name,description,modules,prices) VALUES (?,?,?,?)', [plan.name, plan.description, JSON.stringify(plan.modules), JSON.stringify(plan.prices || {})]);
        await audit(req.actor, `plan_created:${result.id}`, 'platform');
        res.status(201).json({ id: result.id, message: 'Plano criado. Agora você pode vincular as empresas.' });
    });
    router.put('/plans/:id', async (req, res) => {
        let plan;
        try { plan = validatePlan(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        const result = await store.run('UPDATE plans SET name=?,description=?,modules=?,prices=COALESCE(?,prices) WHERE id=?', [plan.name, plan.description, JSON.stringify(plan.modules), plan.prices === undefined ? null : JSON.stringify(plan.prices), req.params.id]);
        if (!result.changes) return res.status(404).json({ message: 'Plano não encontrado.' });
        for (const company of await store.all('SELECT slug FROM companies WHERE plan_id=?', [req.params.id])) await syncCompanyPlan(store, runtime, company.slug);
        await audit(req.actor, `plan_updated:${req.params.id}`, 'platform');
        res.json({ message: 'Plano atualizado nas empresas vinculadas. As exceções individuais foram preservadas.' });
    });
    router.post('/companies', async (req, res) => {
        let company;
        let metadata;
        try { company = validateCompany(req.body); metadata = billingMetadata(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        if (config.hostnames.has(company.hostname)) return res.status(400).json({ message: 'O domínio do painel deve permanecer reservado à Atos.' });
        const admin = req.body.admin;
        if (!admin || typeof admin.name !== 'string' || !admin.name.trim() || admin.name.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email || '') || admin.email.length > 200 || typeof admin.password !== 'string' || admin.password.length < 12 || admin.password.length > 72) {
            return res.status(400).json({ message: 'Informe administrador, e-mail e senha inicial de 12 a 72 caracteres.' });
        }
        await store.ready;
        let access;
        try { access = await assignment(store, req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        company.profile.subscription = access.subscription;
        if (req.body.fiscalMode && req.body.fiscalMode !== 'auto') company.profile.fiscalControl = 'owner';
        try {
            await store.run('INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day,billing_status,grace_days,notes,plan_id,module_overrides,billing_cycle,billing_start_period) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', [company.slug, company.hostname, JSON.stringify(company.profile), company.monthly_cents, company.due_day, metadata.billing_status, metadata.grace_days, metadata.notes, access.plan_id, JSON.stringify(access.module_overrides), company.billing_cycle, company.billing_start_period]);
        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ message: 'Identificador ou domínio já cadastrado.' });
            throw error;
        }
        await audit(req.actor, 'create', company.slug);
        try { await runtime.provision(company, admin); } catch {
            return res.status(202).json({ message: 'Cadastro salvo. A inicialização falhou; use Retomar criação com os mesmos dados do administrador.' });
        }
        res.status(201).json({ slug: company.slug, message: 'Empresa criada. O acesso estará disponível quando o domínio apontar para este servidor.' });
    });
    router.param('slug', async (req, res, next, slug) => {
        await store.ready;
        const [row] = await store.all('SELECT * FROM companies WHERE slug=?', [slug]);
        if (!row) return res.status(404).json({ message: 'Empresa não encontrada.' });
        req.company = { ...row, profile: JSON.parse(row.profile) };
        next();
    });
    router.put('/companies/:slug/fiscal', async (req, res) => {
        const { fiscalMode, previousMode } = req.body || {};
        if (!['production', 'enabled', 'history', 'disabled'].includes(fiscalMode)) {
            return res.status(400).json({ message: 'Escolha o acesso às notas fiscais.' });
        }
        const current = req.company.profile;
        if (fiscalMode === 'production') {
            if (req.body.confirmation !== 'PRODUCAO:' + req.company.slug) {
                return res.status(400).json({ message: 'Confirme a liberação de notas com valor fiscal para esta empresa.' });
            }
            if (!req.company.provisioned || req.company.status !== 'active') {
                return res.status(409).json({ message: 'A empresa precisa estar ativa e com a instalação concluída.' });
            }
        }
        if ((current.fiscalMode ?? 'auto') !== previousMode) {
            return res.status(409).json({ message: 'A permissão mudou. Atualize a lista de empresas antes de salvar.' });
        }
        const profile = { ...current, fiscalMode, fiscalControl: 'owner' };
        await saveProfile(store, runtime, req.company, profile);
        await audit(req.actor, 'fiscal:' + fiscalMode, req.company.slug);
        res.json({ fiscalMode, message: 'Acesso fiscal atualizado. Recarregue o sistema do cliente para atualizar o menu.' });
    });
    router.put('/companies/:slug', async (req, res) => {
        let company;
        let metadata;
        // Production is only changed through the dedicated owner dialog.
        const preserveProduction = req.company.profile.fiscalMode === 'production';
        if (preserveProduction && req.body.fiscalMode !== undefined) {
            return res.status(409).json({ message: 'Use o botão Notas fiscais da empresa para alterar o acesso de produção.' });
        }
        const preserveEmptyLegalName = !req.company.profile.legalName && !req.body.legalName;
        try { company = validateCompany({ fiscalMode: preserveProduction ? 'enabled' : req.company.profile.fiscalMode ?? 'auto', billing_cycle: req.company.billing_cycle, billing_start_period: req.company.billing_start_period, ...req.body, legalName: preserveEmptyLegalName ? req.company.profile.brandName : req.body.legalName, slug: req.company.slug, hostname: req.company.hostname, ...(req.body.billing_configured === false ? { monthly_cents: req.company.monthly_cents, due_day: req.company.due_day, billing_cycle: req.company.billing_cycle, billing_start_period: req.company.billing_start_period } : {}) }); metadata = billingMetadata(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        if (preserveProduction) company.profile.fiscalMode = 'production';
        if (preserveEmptyLegalName) company.profile.legalName = '';
        if (req.company.profile.fiscalControl === 'owner' && company.profile.fiscalMode === 'auto') {
            return res.status(400).json({ message: 'Escolha explicitamente o acesso às notas fiscais.' });
        }
        if (company.profile.fiscalMode !== (req.company.profile.fiscalMode ?? 'auto')) {
            company.profile.fiscalControl = 'owner';
        }
        company.profile = { ...req.company.profile, ...company.profile, brandingManaged: true };
        company.profile.logoUrl = req.company.profile.logoUrl || '';
        await saveProfile(store, runtime, req.company, company.profile);
        await store.run('UPDATE companies SET monthly_cents=?,due_day=?,billing_cycle=?,billing_start_period=? WHERE slug=?', [company.monthly_cents, company.due_day, company.billing_cycle, company.billing_start_period, company.slug]);
        await store.run('UPDATE companies SET billing_status=?,grace_days=?,notes=?,billing_configured=? WHERE slug=?', [metadata.billing_status, metadata.grace_days, metadata.notes, req.body.billing_configured === false ? req.company.billing_configured : 1, company.slug]);
        await audit(req.actor, 'update', company.slug);
        res.json({ message: 'Dados e identidade visual atualizados.' });
    });
    router.put('/companies/:slug/access', async (req, res) => {
        let access;
        try { access = await assignment(store, req.body, req.company); } catch (error) { return res.status(400).json({ message: error.message }); }
        await store.run('UPDATE companies SET plan_id=?,module_overrides=? WHERE slug=?', [access.plan_id, JSON.stringify(access.module_overrides), req.company.slug]);
        await syncCompanyPlan(store, runtime, req.company.slug);
        await audit(req.actor, 'plan_and_modules', req.company.slug);
        res.json({ message: 'Plano e recursos da empresa atualizados.' });
    });
    router.post('/companies/:slug/resume', async (req, res) => {
        if (req.company.installation_mode === 'external') return res.status(409).json({ message: 'Esta empresa já possui sua instalação.' });
        if (req.company.provisioned) return res.status(409).json({ message: 'Empresa já criada.' });
        const admin = req.body.admin;
        if (!admin || typeof admin.name !== 'string' || !admin.name.trim() || admin.name.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email || '') || admin.email.length > 200 || typeof admin.password !== 'string' || admin.password.length < 12 || admin.password.length > 72) return res.status(400).json({ message: 'Informe o administrador e uma senha inicial de 12 a 72 caracteres.' });
        await runtime.provision(req.company, admin);
        await audit(req.actor, 'provision', req.company.slug);
        res.json({ message: 'Empresa inicializada.' });
    });
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024, files: 1 } });
    router.post('/companies/:slug/assets', upload.single('file'), async (req, res) => {
        if (!req.file || !['logo', 'logo_dark', 'favicon'].includes(req.body.kind)) return res.status(400).json({ message: 'Selecione o tipo e o arquivo da imagem.' });
        const allowed = req.body.kind === 'favicon' ? ['.png', '.svg', '.webp', '.ico'] : ['.png', '.svg', '.webp', '.jpg', '.jpeg'];
        if (!allowed.includes(require('path').extname(req.file.originalname).toLowerCase())) return res.status(400).json({ message: 'Extensão de imagem não permitida.' });
        try {
            const profile = await saveAsset(store, runtime, req.company, req.file, req.body.kind, config.hostname);
            await audit(req.actor, `asset:${req.body.kind}`, req.company.slug);
            res.json({ profile, message: 'Imagem salva.' });
        } catch (error) { res.status(400).json({ message: error.message || 'Imagem inválida.' }); }
    });
    router.delete('/companies/:slug/assets/:kind', async (req, res) => {
        const key = { logo: 'logoUrl', logo_dark: 'logoDarkUrl', favicon: 'faviconUrl' }[req.params.kind];
        if (!key) return res.status(400).json({ message: 'Tipo de imagem inválido.' });
        const profile = { ...req.company.profile, brandingManaged: true, [key]: '' };
        await saveProfile(store, runtime, req.company, profile);
        await audit(req.actor, `remove:${req.params.kind}`, req.company.slug);
        res.json({ profile, message: 'Imagem removida.' });
    });
    router.patch('/companies/:slug/branding', async (req, res) => {
        try {
            const profile = { ...req.company.profile, ...validateBranding(req.body), brandingManaged: true };
            await saveProfile(store, runtime, req.company, profile);
            await audit(req.actor, 'branding', req.company.slug);
            res.json({ profile, message: 'Identidade visual atualizada.' });
        } catch (error) { res.status(400).json({ message: error.message }); }
    });
    router.post('/companies/:slug/logo', upload.single('logo'), async (req, res) => {
        if (req.company.installation_mode === 'external') return res.status(409).json({ message: 'Envie a identidade visual pela rota de assets da empresa.' });
        if (!req.file) return res.status(400).json({ message: 'Selecione uma imagem PNG, JPEG ou WebP de até 2 MB.' });
        let data;
        try {
            const image = sharp(req.file.buffer, { limitInputPixels: 16000000 });
            const metadata = await image.metadata();
            if (!['png', 'jpeg', 'webp'].includes(metadata.format)) throw new Error();
            data = await image.resize(600, 600, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
        } catch { return res.status(400).json({ message: 'Imagem inválida. Use PNG, JPEG ou WebP.' }); }
        const fs = require('fs');
        const path = require('path');
        const dir = runtime.directory(req.company.slug);
        fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'uploads', 'company-logo.png'), data);
        const profile = { ...req.company.profile, logoUrl: `/api/uploads/company-logo.png?v=${Date.now()}` };
        await saveProfile(store, runtime, req.company, profile);
        await audit(req.actor, 'logo', req.company.slug);
        res.json({ message: 'Logo atualizada.' });
    });
    router.post('/companies/:slug/status', async (req, res) => {
        if (!['active', 'suspended'].includes(req.body.status)) return res.status(400).json({ message: 'Situação inválida.' });
        const profile = { ...req.company.profile, accessStatus: req.body.status, brandingManaged: true };
        await saveProfile(store, runtime, req.company, profile);
        await store.run('UPDATE companies SET status=? WHERE slug=?', [req.body.status, req.company.slug]);
        await audit(req.actor, req.body.status, req.company.slug);
        res.json({ message: 'Acesso atualizado.' });
    });
    router.put('/companies/:slug/subscription', async (req, res) => {
        let values;
        try { values = validateSubscription({ ...req.company, ...req.body }); } catch (error) { return res.status(400).json({ message: error.message }); }
        await store.run('UPDATE companies SET monthly_cents=?,due_day=?,billing_cycle=?,billing_start_period=?,billing_configured=1 WHERE slug=?', [values.monthly_cents, values.due_day, values.billing_cycle, values.billing_start_period, req.company.slug]);
        await audit(req.actor, 'subscription', req.company.slug);
        res.json({ message: 'Mensalidade configurada.' });
    });
    router.post('/companies/:slug/invoices', async (req, res) => {
        if (!req.company.billing_configured) return res.status(409).json({ message: 'Configure a mensalidade e o vencimento antes de registrar cobranças.' });
        if (req.company.billing_status !== 'active') return res.status(409).json({ message: 'A assinatura precisa estar ativa para gerar uma cobrança.' });
        const period = String(req.body.period || '');
        if (!validPeriod(period)) return res.status(400).json({ message: 'Competência inválida.' });
        if (!isBillingPeriod(req.company, period)) return res.status(400).json({ message: 'Esta competência não é um vencimento do ciclo configurado.' });
        const generated = await generateInvoice(store, req.company, period);
        await audit(req.actor, `invoice:${period}`, req.company.slug);
        res.json({ generated, message: generated ? 'Cobrança registrada para o período.' : 'Já existe cobrança cobrindo este período.' });
    });
    router.post('/invoices/:id/pay', async (req, res) => {
        const date = req.body.paid_date || new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());
        const method = req.body.payment_method || 'other';
        const note = String(req.body.note || '').trim();
        const parsed = new Date(`${date}T12:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date > new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date()) || !['pix', 'card', 'boleto', 'transfer', 'other'].includes(method) || note.length > 1000) return res.status(400).json({ message: 'Data, método ou observação inválidos.' });
        const result = await store.run("UPDATE invoices SET paid_at=CURRENT_TIMESTAMP,paid_by=?,paid_date=?,payment_method=?,note=? WHERE id=? AND paid_at IS NULL", [req.actor, date, method, note, req.params.id]);
        if (!result.changes) return res.status(409).json({ message: 'Mensalidade já paga ou não encontrada.' });
        res.json({ message: 'Pagamento confirmado.' });
    });
    router.post('/billing/generate-month', async (req, res) => {
        const period = String(req.body.period || '');
        if (!validPeriod(period)) return res.status(400).json({ message: 'Competência inválida.' });
        const companies = await store.all("SELECT * FROM companies WHERE status='active' AND billing_configured=1 AND billing_status='active' AND provisioned=1");
        let generated = 0;
        for (const company of companies) generated += await generateInvoice(store, company, period);
        await audit(req.actor, `generate:${period}`, 'platform');
        res.json({ generated, message: `${generated} cobranças geradas para a competência, respeitando o ciclo de cada empresa.` });
    });
    router.put('/settings', async (req, res) => {
        const settings = { pixKey: String(req.body.pixKey || '').trim(), billingTemplate: String(req.body.billingTemplate || '').trim(), defaultMonthlyCents: Number(req.body.defaultMonthlyCents ?? 0), defaultDueDay: Number(req.body.defaultDueDay ?? 10) };
        try { validateSubscription({ monthly_cents: settings.defaultMonthlyCents, due_day: settings.defaultDueDay }); } catch (error) { return res.status(400).json({ message: error.message }); }
        if (settings.pixKey.length > 200 || settings.billingTemplate.length > 2000) return res.status(400).json({ message: 'Texto de configuração muito longo.' });
        await store.run('INSERT INTO platform_settings(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value', [JSON.stringify(settings)]);
        await audit(req.actor, 'settings', 'platform');
        res.json({ message: 'Configurações salvas.' });
    });
    router.use((error, _req, res, _next) => {
        if (error.code === 'PROFILE_CHANGED') return res.status(409).json({ message: 'Os dados da empresa mudaram. Atualize a lista antes de salvar.' });
        console.error('Platform request failed:', error.code || error.name);
        res.status(error instanceof multer.MulterError ? 400 : 500).json({ message: error instanceof multer.MulterError ? 'Arquivo inválido ou maior que 2 MB.' : 'Não foi possível concluir. Tente novamente.' });
    });
    return router;
}
module.exports = { createPlatformRouter };
