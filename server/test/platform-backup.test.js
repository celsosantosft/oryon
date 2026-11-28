const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const { createStore } = require('../platform/store');

test('backup da plataforma conserva cadastro, perfis e arquivos sem copiar snapshots antigos', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-platform-backup-'));
    let store, restored;
    try {
        const source = path.join(root, 'source'), target = path.join(root, 'backup');
        store = createStore(source); await store.ready;
        await store.run("INSERT INTO companies(slug,hostname,profile,monthly_cents,due_day) VALUES('test','test.example.com','{}',14990,10)");
        fs.mkdirSync(path.join(source, 'companies/test'), { recursive: true });
        fs.writeFileSync(path.join(source, 'companies/test/profile.json'), '{"brandName":"Empresa"}');
        fs.writeFileSync(path.join(source, 'companies/test/jwt.key'), 'test-key');
        fs.mkdirSync(path.join(source, '.backups')); fs.writeFileSync(path.join(source, '.backups/old.sqlite'), 'old');
        const app = path.join(root, 'app'); fs.mkdirSync(path.join(app, 'server/config'), { recursive: true });
        fs.copyFileSync(path.join(__dirname, '../config/env.js'), path.join(app, 'server/config/env.js'));
        fs.symlinkSync(path.join(__dirname, '../node_modules'), path.join(app, 'server/node_modules'), 'junction');
        const result = spawnSync(process.execPath, [path.join(__dirname, '../../scripts/backup-platform.cjs'), app, target], { encoding: 'utf8', env: { ...process.env, PLATFORM_DATA_DIR: source } });
        assert.equal(result.status, 0, result.stderr);
        assert.equal(fs.readFileSync(path.join(target, 'companies/test/jwt.key'), 'utf8'), 'test-key');
        assert.equal(fs.existsSync(path.join(target, '.backups')), false);
        restored = createStore(target); await restored.ready;
        assert.equal((await restored.all('SELECT monthly_cents FROM companies'))[0].monthly_cents, 14990);
        assert.equal((await restored.all('PRAGMA integrity_check'))[0].integrity_check, 'ok');
    } finally {
        if (store) await store.close(); if (restored) await restored.close();
        fs.rmSync(root, { recursive: true, force: true });
    }
});
