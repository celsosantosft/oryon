const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { fork } = require('child_process');
const http = require('http');
const sqlite3 = require('sqlite3');
const bcrypt = require('bcryptjs');
const { writeProfile } = require('./profile');

function createRuntime(store) {
    const running = new Map();
    const directory = slug => path.join(store.root, 'companies', slug);
    async function provision(company, admin) {
        if (company.installation_mode === 'external') throw new Error('Instalação existente não pode ser provisionada novamente.');
        const dir = directory(company.slug);
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        if (!fs.existsSync(path.join(dir, 'jwt.key'))) fs.writeFileSync(path.join(dir, 'jwt.key'), crypto.randomBytes(48).toString('hex'), { mode: 0o600, flag: 'wx' });
        writeProfile(dir, company.profile);
        const db = new sqlite3.Database(path.join(dir, 'company.sqlite'));
        const run = (sql, params = []) => new Promise((resolve, reject) => db.run(sql, params, err => err ? reject(err) : resolve()));
        try {
            await run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'costura', salary REAL, birth_date DATE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);
            // Retries never overwrite the initial administrator's password.
            await run('INSERT OR IGNORE INTO users (name,email,password,role) VALUES (?,?,?,?)',
                [admin.name, admin.email, await bcrypt.hash(admin.password, 12), 'admin']);
        } finally { await new Promise(resolve => db.close(resolve)); }
        await start(company);
        await store.run('UPDATE companies SET provisioned=1 WHERE slug=?', [company.slug]);
    }
    function start(company) {
        if (company.installation_mode === 'external') throw new Error('Instalação existente não usa worker gerenciado.');
        if (running.has(company.slug)) return running.get(company.slug).ready;
        const dir = directory(company.slug);
        // Allowlist environment: customer workers must never inherit Atos integrations or platform credentials.
        const env = {};
        for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) {
            if (process.env[key]) env[key] = process.env[key];
        }
        Object.assign(env, {
            NODE_ENV: process.env.NODE_ENV || 'development', APP_MANAGED_TENANT: '1',
            APP_DATA_DIR: dir, APP_DATABASE_PATH: path.join(dir, 'company.sqlite'),
            APP_PROFILE_PATH: path.join(dir, 'profile.json'), APP_TENANT_KEY: company.slug,
            APP_ORDER_PREFIX: company.slug.replace(/-/g, '').toUpperCase(),
            APP_BRAND_NAME: company.profile.brandName, APP_SYSTEM_NAME: company.profile.systemName,
            APP_SUPPORT_EMAIL: company.profile.supportEmail,
            PUBLIC_APP_URL: `https://${company.hostname}`, CORS_ORIGIN: `https://${company.hostname}`,
            JWT_SECRET: fs.readFileSync(path.join(dir, 'jwt.key'), 'utf8'), PORT: '0', APP_BIND_HOST: '127.0.0.1',
            // Explicitly empty integration settings also prevent config-specific fallbacks.
            META_ACCESS_TOKEN: '', META_PIXEL_ID: '', EVOLUTION_API_KEY: '', EVOLUTION_BASE_URL: '', ADMIN_PASSWORD: ''
        });
        const child = fork(path.join(__dirname, '..', 'server.js'), [], { env, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true });
        const entry = { child };
        entry.ready = new Promise((resolve, reject) => {
            const timer = setTimeout(() => { child.kill(); reject(new Error('A empresa demorou para iniciar. Tente novamente.')); }, 30000);
            child.once('error', error => { clearTimeout(timer); reject(error); });
            child.once('exit', () => { clearTimeout(timer); running.delete(company.slug); reject(new Error('Não foi possível iniciar a empresa.')); });
            child.once('message', message => {
                if (message?.type === 'ready' && Number.isInteger(message.port)) { clearTimeout(timer); resolve(message.port); }
            });
        });
        running.set(company.slug, entry);
        return entry.ready;
    }
    async function proxy(req, res, company) {
        if (company.status !== 'active' && !['/api/public-config', '/api/public/branding'].includes(req.path)) return res.status(403).json({ code: 'ACCOUNT_SUSPENDED', message: 'Acesso suspenso. Entre em contato com o suporte.' });
        if (!company.provisioned) return res.status(503).json({ message: 'Empresa aguardando provisionamento.' });
        try {
            const port = await start(company);
            const headers = { ...req.headers };
            delete headers['x-forwarded-host'];
            delete headers['x-forwarded-for'];
            delete headers['x-forwarded-proto'];
            headers['x-forwarded-for'] = req.ip;
            const upstream = http.request({ hostname: '127.0.0.1', port, path: req.originalUrl, method: req.method, headers }, response => {
                res.writeHead(response.statusCode, response.headers);
                response.pipe(res);
            });
            upstream.setTimeout(60000, () => upstream.destroy());
            upstream.on('error', () => { if (!res.headersSent) res.status(502).json({ message: 'Empresa temporariamente indisponível.' }); else res.destroy(); });
            req.on('aborted', () => upstream.destroy());
            req.pipe(upstream);
        } catch { res.status(503).json({ message: 'Não foi possível iniciar o sistema desta empresa.' }); }
    }
    async function stop() {
        const children = [...running.values()].map(entry => entry.child);
        await Promise.all(children.map(child => new Promise(resolve => { child.once('exit', resolve); child.kill(); })));
    }
    return { directory, provision, proxy, stop };
}
module.exports = { createRuntime };
