#!/usr/bin/env node
// One-time activation on the central installation. Generated secrets stay outside Git.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('../server/node_modules/bcryptjs');

async function main() {
    const [email, hostname, dataDir] = process.argv.slice(2);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email || '') || !/^[a-z0-9.-]+\.[a-z]{2,}$/.test(hostname || '') || !dataDir || !path.isAbsolute(dataDir)) {
        throw new Error('Uso: node scripts/configure-platform.cjs EMAIL DOMINIO DIRETORIO_ABSOLUTO_DOS_DADOS');
    }
    const target = path.resolve(__dirname, '../server/.env.platform');
    if (fs.existsSync(target)) throw new Error('Configuração já existe. Nenhuma senha foi redefinida. Use Alterar senha no painel.');
    // Never claim a generated bootstrap password works against an existing credential store.
    const database = path.join(dataDir, 'platform.sqlite');
    if (fs.existsSync(database)) throw new Error('Banco da plataforma já existe. Preserve as credenciais atuais; configuração automática interrompida.');
    if (/[\r\n\x00]/.test(dataDir)) throw new Error('Diretório inválido.');
    const supplied = process.env.PLATFORM_BOOTSTRAP_PASSWORD;
    const password = supplied || `Oryon-${crypto.randomBytes(12).toString('base64url')}`;
    if (password.length < 12 || Buffer.byteLength(password) > 72) throw new Error('A senha temporária precisa ter entre 12 caracteres e 72 bytes.');
    const hash = await bcrypt.hash(password, 12);
    const content = [
        `PLATFORM_HOSTNAME=${hostname}`, `PLATFORM_OWNER_EMAIL=${email}`,
        `PLATFORM_OWNER_PASSWORD_HASH=${hash}`, 'PLATFORM_REQUIRE_PASSWORD_CHANGE=1',
        `PLATFORM_JWT_SECRET=${crypto.randomBytes(48).toString('hex')}`,
        `PLATFORM_DATA_DIR=${dataDir}`, ''
    ].join('\n');
    fs.writeFileSync(target, content, { mode: 0o600, flag: 'wx' });
    console.log(`Configuração criada. Reinicie a central para ativar.\nLogin: ${email}\n${supplied ? 'Senha temporária recebida pelo ambiente.' : `Senha temporária: ${password}`}\nTroca obrigatória no primeiro acesso.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
