const path = require('path');
const { createStore } = require('./store');
const { createRuntime } = require('./runtime');
const { createPlatformRouter } = require('./router');

function installPlatform(app, dataDir) {
    if (process.env.APP_MANAGED_TENANT === '1') return null;
    const config = { email: process.env.PLATFORM_OWNER_EMAIL, passwordHash: process.env.PLATFORM_OWNER_PASSWORD_HASH,
        secret: process.env.PLATFORM_JWT_SECRET, hostname: process.env.PLATFORM_HOSTNAME?.toLowerCase(),
        requirePasswordChange: process.env.PLATFORM_REQUIRE_PASSWORD_CHANGE === '1' };
    if (!config.email || !config.passwordHash || !config.secret || !config.hostname) {
        app.use('/api/platform', (_req, res) => res.status(503).json({ message: 'Painel aguardando configuração do proprietário no servidor.' }));
        return null;
    }
    if (config.secret.length < 32) throw new Error('PLATFORM_JWT_SECRET precisa de pelo menos 32 caracteres.');
    config.hostnames = new Set([config.hostname, `www.${config.hostname}`, ...(process.env.PLATFORM_HOST_ALIASES || '').split(',').map(value => value.trim().toLowerCase()).filter(Boolean)]);
    const store = createStore(path.resolve(process.env.PLATFORM_DATA_DIR || path.join(dataDir, 'platform-data')));
    const runtime = createRuntime(store);
    // Run before JSON parsing and static uploads so the request stream and files stay within the tenant process.
    app.use(async (req, res, next) => {
        try {
            await store.ready;
            const hostname = String(req.headers.host || '').split(':')[0].toLowerCase();
            if (config.hostnames.has(hostname)) return next();
            const [row] = await store.all('SELECT * FROM companies WHERE hostname=?', [hostname]);
            if (!row) return res.status(421).json({ message: 'Domínio não cadastrado.' });
            if (row.installation_mode === 'external') return res.status(421).json({ message: 'Este domínio utiliza sua instalação existente.' });
            await runtime.proxy(req, res, { ...row, profile: JSON.parse(row.profile) });
        } catch { res.status(503).json({ message: 'Plataforma indisponível.' }); }
    });
    const router = createPlatformRouter(store, runtime, config);
    router.publicAssets = require('express').static(path.join(store.root, 'assets'), { dotfiles: 'deny', maxAge: '1y', immutable: true,
        setHeaders: res => { res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); } });
    router.closePlatform = async () => { await store.ready; await runtime.stop(); await store.close(); };
    const shutdown = () => { runtime.stop().finally(() => process.exit()); };
    process.once('SIGTERM', shutdown);
    process.once('SIGINT', shutdown);
    return router;
}
module.exports = { installPlatform };
