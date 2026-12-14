const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const sqlite3 = require('sqlite3');
const { writeProfile } = require('./profile');

function readInstallation(directory) {
    const env = {};
    for (const key of ['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE']) if (process.env[key]) env[key] = process.env[key];
    const source = `(async () => {
        const path = require('path');
        const dir = process.argv[1];
        const { appConfig } = require(path.join(dir, 'server/config/appConfig'));
        const { appPaths } = require(path.join(dir, 'server/config/paths'));
        const env = process.env;
        const frontend = (await import(require('url').pathToFileURL(path.join(dir, 'client/src/config/appConfig.js')).href)).appConfig;
        const fallback = appConfig.orderPrefix === 'ATOS' ? frontend : {};
        console.log(JSON.stringify({ hostname: new URL(appConfig.publicAppUrl).hostname,
            databasePath: appPaths.databasePath, profile: {
                brandName: appConfig.brandName, systemName: appConfig.systemName,
                legalName: env.APP_LEGAL_NAME || env.VITE_APP_LEGAL_NAME || '',
                supportEmail: appConfig.supportEmail, companyDocument: env.VITE_APP_COMPANY_DOCUMENT ?? fallback.companyDocument ?? '',
                companyAddress: env.VITE_APP_COMPANY_ADDRESS ?? fallback.companyAddress ?? '', companyPhone: env.VITE_APP_COMPANY_PHONE ?? fallback.companyPhone ?? '',
                logoUrl: env.VITE_APP_LOGO_URL || '/logo.png',
                logoDarkUrl: env.VITE_APP_LOGO_WHITE_URL || (appConfig.orderPrefix === 'ATOS' ? frontend.logoWhiteUrl : '') || '',
                faviconUrl: env.VITE_APP_FAVICON_URL || '',
                theme: env.VITE_APP_THEME || 'default',
                primaryColor: env.VITE_APP_THEME === 'monochrome' ? '#171717' : '#1d4ed8'
            }})); })().catch(error => { console.error(error.message); process.exitCode = 1; });`;
    return JSON.parse(execFileSync(process.execPath, ['-e', source, path.resolve(directory)], { env, encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] }));
}

async function checkDatabase(databasePath) {
    const db = new sqlite3.Database(databasePath, sqlite3.OPEN_READONLY);
    try {
        const rows = await new Promise((resolve, reject) => db.all("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('users','orders')", (err, result) => err ? reject(err) : resolve(result)));
        if (rows.length !== 2) throw new Error('A instalação não possui o banco operacional esperado.');
    } finally { await new Promise(resolve => db.close(resolve)); }
}

async function registerExisting(store, slug, installation) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !installation.profile?.brandName || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(installation.hostname || '')) throw new Error('Instalação inválida.');
    await checkDatabase(installation.databasePath);
    await store.ready;
    const [current] = await store.all('SELECT * FROM companies WHERE slug=? OR hostname=?', [slug, installation.hostname]);
    if (current && (current.installation_mode !== 'external' || current.slug !== slug)) throw new Error('Cadastro conflitante. A empresa existente foi preservada.');
    const existingProfile = current ? JSON.parse(current.profile) : null;
    const profile = existingProfile?.brandingManaged ? existingProfile : { ...installation.profile };
    if (existingProfile?.fiscalControl === 'owner') {
        profile.fiscalControl = 'owner';
        profile.fiscalMode = existingProfile.fiscalMode;
    }
    if (current) profile.subscription = (await require('./plans').assignment(store, {}, current)).subscription;
    await store.run(`INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day,provisioned,installation_mode,billing_configured)
        VALUES (?,?,?,0,1,1,'external',0)
        ON CONFLICT(slug) DO UPDATE SET hostname=excluded.hostname,profile=excluded.profile
        WHERE companies.installation_mode='external'`, [slug, installation.hostname, JSON.stringify(profile)]);
    writeProfile(path.join(store.root, 'companies', slug), profile);
    return { slug, hostname: installation.hostname, brandName: installation.profile.brandName };
}

async function snapshotRegistry(database, destination) {
    if (!fs.existsSync(database)) return;
    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
    const db = new sqlite3.Database(database, sqlite3.OPEN_READONLY);
    db.configure('busyTimeout', 10000);
    try {
        await new Promise((resolve, reject) => db.run('VACUUM INTO ?', [destination], err => err ? reject(err) : resolve()));
        fs.chmodSync(destination, 0o600);
    } finally { await new Promise(resolve => db.close(resolve)); }
}

module.exports = { readInstallation, registerExisting, snapshotRegistry };
