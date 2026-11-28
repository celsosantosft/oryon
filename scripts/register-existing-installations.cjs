const path = require('path');
const fs = require('fs');
require('../server/config/env').loadEnv();
const { createStore } = require('../server/platform/store');
const { readInstallation, registerExisting, snapshotRegistry } = require('../server/platform/existingInstallations');

async function main() {
    const [primaryDir, secondaryDir] = process.argv.slice(2);
    if (!primaryDir || !secondaryDir || !process.env.PLATFORM_DATA_DIR) throw new Error('Informe as duas instalações e configure PLATFORM_DATA_DIR.');
    const installations = [['atos', readInstallation(primaryDir)], ['pd-fardamentos', readInstallation(secondaryDir)]];
    const root = path.resolve(process.env.PLATFORM_DATA_DIR);
    await snapshotRegistry(path.join(root, 'platform.sqlite'), path.join(root, '.backups', `before-existing-${Date.now()}.sqlite`));
    const store = createStore(root);
    try {
        for (let index = 0; index < installations.length; index++) {
            const [slug, installation] = installations[index];
            console.log('Instalação vinculada:', JSON.stringify(await registerExisting(store, slug, installation)));
            const target = path.join(path.resolve(index ? secondaryDir : primaryDir), 'server/.env.branding');
            const content = `APP_PROFILE_PATH=${path.join(root, 'companies', slug, 'profile.json')}\n`;
            if (fs.existsSync(target) && fs.readFileSync(target, 'utf8') !== content) throw new Error('Vínculo de identidade já existe com outro caminho.');
            fs.writeFileSync(target, content, { mode: 0o600 });
        }
        const linked = await store.all("SELECT slug,hostname,installation_mode,billing_configured FROM companies WHERE slug IN ('atos','pd-fardamentos')");
        if (linked.length !== 2 || linked.some(row => row.installation_mode !== 'external')) throw new Error('Verificação do vínculo incompleta.');
        console.log('Atos e PD presentes no cadastro central; dados operacionais preservados.');
    } finally { await store.ready; await store.close(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
