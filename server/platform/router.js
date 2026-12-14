const express = require('express');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const sharp = require('sharp');
const { rateLimit } = require('express-rate-limit');
const { validateCompany, validateSubscription, persistProfile } = require('./profile');

function createPlatformRouter(store, runtime, config) {
    const router = express.Router();
    async function credentials() {
        await store.ready;
        await store.run('INSERT OR IGNORE INTO owner_credentials(id,password_hash,must_change) VALUES (1,?,?)', [config.passwordHash, config.requirePasswordChange ? 1 : 0]);
        return (await store.all('SELECT * FROM owner_credentials WHERE id=1'))[0];
    }
    const session = credential => ({
        token: jwt.sign({ scope: 'platform', email: config.email, version: credential.version }, config.secret,
            { expiresIn: '2h', audience: 'oryon-platform', issuer: 'oryon-platform' }),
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
        res.json({ companies: rows.map(row => ({ ...row, profile: JSON.parse(row.profile) })), invoices: await store.all('SELECT * FROM invoices ORDER BY due_date DESC') });
    });
    router.post('/companies', async (req, res) => {
        let company;
        try { company = validateCompany(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        if (config.hostnames.has(company.hostname)) return res.status(400).json({ message: 'O domínio do painel deve permanecer reservado à Atos.' });
        const admin = req.body.admin;
        if (!admin || typeof admin.name !== 'string' || !admin.name.trim() || admin.name.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(admin.email || '') || admin.email.length > 200 || typeof admin.password !== 'string' || admin.password.length < 12 || admin.password.length > 72) {
            return res.status(400).json({ message: 'Informe administrador, e-mail e senha inicial de 12 a 72 caracteres.' });
        }
        await store.ready;
        try {
            await store.run('INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day) VALUES (?,?,?,?,?)', [company.slug, company.hostname, JSON.stringify(company.profile), company.monthly_cents, company.due_day]);
        } catch (error) {
            if (error.code === 'SQLITE_CONSTRAINT') return res.status(409).json({ message: 'Identificador ou domínio já cadastrado.' });
            throw error;
        }
        await audit(req.actor, 'create', company.slug);
        try { await runtime.provision(company, admin); } catch {
            return res.status(202).json({ message: 'Cadastro salvo. A inicialização falhou; use Retomar criação com os mesmos dados do administrador.' });
        }
        res.status(201).json({ message: 'Empresa criada. O acesso estará disponível quando o domínio apontar para este servidor.' });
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
        await persistProfile(store, runtime, req.company.slug, JSON.stringify(current), profile);
        await audit(req.actor, 'fiscal:' + fiscalMode, req.company.slug);
        res.json({ fiscalMode, message: 'Acesso fiscal atualizado. Recarregue o sistema do cliente para atualizar o menu.' });
    });
    router.put('/companies/:slug', async (req, res) => {
        if (req.company.installation_mode === 'external') return res.status(409).json({ message: 'Esta empresa já possui sua instalação. Use a configuração de mensalidade.' });
        let company;
        // Production is only changed through the dedicated owner dialog.
        const preserveProduction = req.company.profile.fiscalMode === 'production';
        if (preserveProduction && req.body.fiscalMode !== undefined) {
            return res.status(409).json({ message: 'Use o botão Notas fiscais da empresa para alterar o acesso de produção.' });
        }
        try { company = validateCompany({ fiscalMode: preserveProduction ? 'enabled' : req.company.profile.fiscalMode ?? 'auto', ...req.body, slug: req.company.slug, hostname: req.company.hostname }); } catch (error) { return res.status(400).json({ message: error.message }); }
        if (preserveProduction) company.profile.fiscalMode = 'production';
        if (req.company.profile.fiscalControl === 'owner' && company.profile.fiscalMode === 'auto') {
            return res.status(400).json({ message: 'Escolha explicitamente o acesso às notas fiscais.' });
        }
        if (company.profile.fiscalMode !== 'auto') company.profile.fiscalControl = 'owner';
        company.profile.logoUrl = req.company.profile.logoUrl || '';
        await persistProfile(store, runtime, company.slug, JSON.stringify(req.company.profile), company.profile);
        await store.run('UPDATE companies SET monthly_cents=?,due_day=? WHERE slug=?', [company.monthly_cents, company.due_day, company.slug]);
        await audit(req.actor, 'update', company.slug);
        res.json({ message: 'Dados e identidade visual atualizados.' });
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
    router.post('/companies/:slug/logo', (req, res, next) => {
        if (req.company.installation_mode === 'external') return res.status(409).json({ message: 'A logo desta empresa é configurada na instalação existente.' });
        next();
    }, upload.single('logo'), async (req, res) => {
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
        await persistProfile(store, runtime, req.company.slug, JSON.stringify(req.company.profile), profile);
        await audit(req.actor, 'logo', req.company.slug);
        res.json({ message: 'Logo atualizada.' });
    });
    router.post('/companies/:slug/status', async (req, res) => {
        if (req.company.installation_mode === 'external') return res.status(409).json({ message: 'O acesso desta empresa é administrado na instalação existente.' });
        if (!['active', 'suspended'].includes(req.body.status)) return res.status(400).json({ message: 'Situação inválida.' });
        await store.run('UPDATE companies SET status=? WHERE slug=?', [req.body.status, req.company.slug]);
        await audit(req.actor, req.body.status, req.company.slug);
        res.json({ message: 'Acesso atualizado.' });
    });
    router.put('/companies/:slug/subscription', async (req, res) => {
        let values;
        try { values = validateSubscription(req.body); } catch (error) { return res.status(400).json({ message: error.message }); }
        await store.run('UPDATE companies SET monthly_cents=?,due_day=?,billing_configured=1 WHERE slug=?', [values.monthly_cents, values.due_day, req.company.slug]);
        await audit(req.actor, 'subscription', req.company.slug);
        res.json({ message: 'Mensalidade configurada.' });
    });
    router.post('/companies/:slug/invoices', async (req, res) => {
        if (!req.company.billing_configured) return res.status(409).json({ message: 'Configure a mensalidade e o vencimento antes de registrar cobranças.' });
        const period = String(req.body.period || '');
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || Number(period.slice(0, 4)) < 2020 || Number(period.slice(0, 4)) > 2100) return res.status(400).json({ message: 'Competência inválida.' });
        const due = `${period}-${String(req.company.due_day).padStart(2, '0')}`;
        await store.run('INSERT OR IGNORE INTO invoices(company_slug,period,due_date,amount_cents) VALUES (?,?,?,?)', [req.company.slug, period, due, req.company.monthly_cents]);
        await audit(req.actor, `invoice:${period}`, req.company.slug);
        res.json({ message: 'Mensalidade registrada para a competência.' });
    });
    router.post('/invoices/:id/pay', async (req, res) => {
        const result = await store.run("UPDATE invoices SET paid_at=CURRENT_TIMESTAMP,paid_by=? WHERE id=? AND paid_at IS NULL", [req.actor, req.params.id]);
        if (!result.changes) return res.status(409).json({ message: 'Mensalidade já paga ou não encontrada.' });
        res.json({ message: 'Pagamento confirmado.' });
    });
    router.use((error, _req, res, _next) => {
        if (error.code === 'PROFILE_CHANGED') return res.status(409).json({ message:'Perfil alterado. Atualize a página.' });
        console.error('Platform request failed:', error.code || error.name);
        res.status(error instanceof multer.MulterError ? 400 : 500).json({ message: error instanceof multer.MulterError ? 'Arquivo inválido ou maior que 2 MB.' : 'Não foi possível concluir. Tente novamente.' });
    });
    return router;
}
module.exports = { createPlatformRouter };
