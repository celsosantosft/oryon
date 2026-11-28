const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const bcrypt = require('bcryptjs');
const { parseEnvLine } = require('../config/env');

test('ativação gera apenas hashes em arquivo privado e nunca redefine uma configuração existente', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'oryon-bootstrap-'));
    try {
        fs.mkdirSync(path.join(root, 'scripts'));
        fs.mkdirSync(path.join(root, 'server'));
        fs.symlinkSync(path.resolve(__dirname, '../node_modules'), path.join(root, 'server/node_modules'), 'junction');
        const script = path.join(root, 'scripts/configure-platform.cjs');
        fs.copyFileSync(path.resolve(__dirname, '../../scripts/configure-platform.cjs'), script);
        const password = 'temporary-bootstrap-test-password';
        const args = [script, 'owner@example.com', 'owner.example.com', path.join(root, 'data')];
        const result = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, PLATFORM_BOOTSTRAP_PASSWORD: password } });
        assert.equal(result.status, 0, result.stderr);
        assert.ok(!result.stdout.includes(password));
        const content = fs.readFileSync(path.join(root, 'server/.env.platform'), 'utf8');
        assert.ok(!content.includes(password));
        const config = Object.fromEntries(content.split('\n').map(parseEnvLine).filter(Boolean).map(row => [row.key, row.value]));
        assert.equal(config.PLATFORM_REQUIRE_PASSWORD_CHANGE, '1');
        assert.equal(await bcrypt.compare(password, config.PLATFORM_OWNER_PASSWORD_HASH), true);
        assert.ok(config.PLATFORM_JWT_SECRET.length >= 32);
        const repeated = spawnSync(process.execPath, args, { encoding: 'utf8' });
        assert.equal(repeated.status, 1);
        assert.equal(fs.readFileSync(path.join(root, 'server/.env.platform'), 'utf8'), content);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
