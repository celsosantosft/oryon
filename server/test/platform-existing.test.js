const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { createStore } = require('../platform/store');
const { readInstallation, registerExisting, snapshotRegistry } = require('../platform/existingInstallations');

async function database(file, sql) {
    const db = new sqlite3.Database(file);
    try { await new Promise((resolve, reject) => db.exec(sql, err => err ? reject(err) : resolve())); }
    finally { await new Promise(resolve => db.close(resolve)); }
}

test('vincula instalações reais sem modificar seus bancos, criar ambientes ou duplicar registros', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-existing-'));
    let store;
    try {
        const installation = (slug, brandName, theme) => {
            const dir = path.join(root, slug);
            fs.mkdirSync(path.join(dir, 'server/config'), { recursive: true });
            fs.mkdirSync(path.join(dir, 'server/platform'));
            fs.mkdirSync(path.join(dir, 'client/src/config'), { recursive: true });
            fs.mkdirSync(path.join(dir, 'client/src/utils'), { recursive: true });
            fs.mkdirSync(path.join(dir, 'shared'));
            fs.copyFileSync(path.join(__dirname, '../../client/src/utils/themeColors.js'), path.join(dir, 'client/src/utils/themeColors.js'));
            fs.copyFileSync(path.join(__dirname, '../../shared/theme-colors.json'), path.join(dir, 'shared/theme-colors.json'));
            fs.writeFileSync(path.join(dir, 'client/package.json'), '{"type":"module"}');
            for (const file of ['appConfig.js', 'brandColors.js']) {
                fs.copyFileSync(path.join(__dirname, '../../client/src/config', file), path.join(dir, 'client/src/config', file));
            }
            for (const file of ['env.js', 'appConfig.js', 'paths.js']) fs.copyFileSync(path.join(__dirname, '../config', file), path.join(dir, 'server/config', file));
            fs.copyFileSync(path.join(__dirname, '../platform/profile.js'), path.join(dir, 'server/platform/profile.js'));
            fs.writeFileSync(path.join(dir, '.env'), `APP_BRAND_NAME=${brandName}\nPUBLIC_APP_URL=https://${slug}.example.com\nVITE_APP_THEME=${theme}\nAPP_SUPPORT_EMAIL=contato@${slug}.example.com\nJWT_SECRET=secret-that-must-not-be-imported\n`);
            return dir;
        };
        const dirs = [installation('atos', 'Atos Fardamentos', 'default'), installation('pd-fardamentos', 'PD Fardamentos', 'monochrome')];
        for (const dir of dirs) await database(path.join(dir, 'server/atos.db'), "CREATE TABLE users(id INTEGER PRIMARY KEY,password TEXT);CREATE TABLE orders(id INTEGER PRIMARY KEY,tracking_code TEXT);INSERT INTO users VALUES(1,'original-password-hash');INSERT INTO orders VALUES(1,'original-code');");
        const originals = dirs.map(dir => fs.readFileSync(path.join(dir, 'server/atos.db')));
        const central = path.join(root, 'central');
        fs.mkdirSync(central);
        await database(path.join(central, 'platform.sqlite'), `CREATE TABLE companies(slug TEXT PRIMARY KEY,hostname TEXT NOT NULL UNIQUE,profile TEXT NOT NULL,monthly_cents INTEGER NOT NULL,due_day INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'active',provisioned INTEGER NOT NULL DEFAULT 0,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
            INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day) VALUES('managed','managed.example.com','{}',10000,10);`);
        await snapshotRegistry(path.join(central, 'platform.sqlite'), path.join(central, '.backups/before.sqlite'));
        store = createStore(central);
        await store.ready;
        assert.equal((await store.all("SELECT * FROM companies WHERE slug='managed'"))[0].billing_configured, 1);
        const profiles = dirs.map(readInstallation);
        assert.equal(profiles[0].profile.brandName, 'Atos Fardamentos');
        assert.equal(profiles[1].profile.brandName, 'PD Fardamentos');
        assert.equal(profiles[1].profile.theme, 'monochrome');
        assert.ok(!JSON.stringify(profiles).includes('secret-that-must-not-be-imported'));
        for (let attempt = 0; attempt < 2; attempt++) for (let index = 0; index < dirs.length; index++) await registerExisting(store, index ? 'pd-fardamentos' : 'atos', profiles[index]);
        let rows = await store.all("SELECT * FROM companies WHERE installation_mode='external' ORDER BY slug");
        assert.equal(rows.length, 2);
        assert.ok(rows.every(row => row.provisioned === 1 && row.billing_configured === 0));
        await store.run("UPDATE companies SET monthly_cents=14990,due_day=15,billing_configured=1 WHERE slug='pd-fardamentos'");
        await registerExisting(store, 'pd-fardamentos', profiles[1]);
        rows = await store.all("SELECT * FROM companies WHERE slug='pd-fardamentos'");
        assert.equal(rows[0].monthly_cents, 14990);
        assert.equal(rows[0].billing_configured, 1);
        const plan = await store.run("INSERT INTO plans(name,modules) VALUES('Básico',?)", [JSON.stringify({ orders: true })]);
        await store.run("UPDATE companies SET plan_id=?,module_overrides=? WHERE slug='pd-fardamentos'", [plan.id, JSON.stringify({ whatsapp: true })]);
        await registerExisting(store, 'pd-fardamentos', profiles[1]);
        const subscription = JSON.parse((await store.all("SELECT profile FROM companies WHERE slug='pd-fardamentos'"))[0].profile).subscription;
        assert.equal(subscription.modules.orders, true);
        assert.equal(subscription.modules.whatsapp, true);
        assert.equal(subscription.modules.users, false);
        const release = { ...JSON.parse(rows[0].profile), fiscalMode:'enabled', fiscalControl:'owner' };
        await store.run("UPDATE companies SET profile=? WHERE slug='pd-fardamentos'", [JSON.stringify(release)]);
        await registerExisting(store, 'pd-fardamentos', profiles[1]);
        const reloaded = JSON.parse(fs.readFileSync(path.join(central,'companies/pd-fardamentos/profile.json'),'utf8'));
        assert.equal(reloaded.fiscalMode,'enabled');
        assert.equal(reloaded.fiscalControl,'owner');
        const custom = { ...JSON.parse(rows[0].profile), brandingManaged: true, primaryColor: '#047857', systemName: 'Marca personalizada' };
        await store.run("UPDATE companies SET profile=? WHERE slug='pd-fardamentos'", [JSON.stringify(custom)]);
        await registerExisting(store, 'pd-fardamentos', profiles[1]);
        assert.equal(JSON.parse((await store.all("SELECT profile FROM companies WHERE slug='pd-fardamentos'"))[0].profile).systemName, 'Marca personalizada');
        await assert.rejects(registerExisting(store, 'managed', profiles[0]), /conflitante/);
        for (let index = 0; index < dirs.length; index++) assert.deepEqual(fs.readFileSync(path.join(dirs[index], 'server/atos.db')), originals[index]);
        assert.equal(fs.existsSync(path.join(central, 'companies/atos/company.sqlite')), false);
        assert.equal(fs.existsSync(path.join(central, 'companies/pd-fardamentos/company.sqlite')), false);
        assert.equal(fs.existsSync(path.join(central, 'companies/atos/profile.json')), true);
        assert.equal((await store.all('SELECT * FROM invoices')).length, 0);
    } finally {
        if (store) await store.close();
        fs.rmSync(root, { recursive: true, force: true });
    }
});
