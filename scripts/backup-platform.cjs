// Standalone so Actions can run it before replacing the installed source.
const fs = require('fs');
const path = require('path');

async function main() {
    const [appDir, destination] = process.argv.slice(2);
    if (!appDir || !destination || !path.isAbsolute(destination)) throw new Error('Informe instalação e destino absoluto do backup.');
    require(path.join(appDir, 'server/config/env')).loadEnv();
    const sqlite = require(path.join(appDir, 'server/node_modules/sqlite3'));
    process.umask(0o077);
    const source = process.env.PLATFORM_DATA_DIR;
    if (!source || !fs.existsSync(source)) { fs.mkdirSync(destination, { recursive: true }); fs.writeFileSync(path.join(destination, 'manifest.json'), '{"configured":false}'); return; }
    const root = path.resolve(source), target = path.resolve(destination);
    if (target === root || target.startsWith(root + path.sep)) throw new Error('Backup deve ficar fora do diretório da plataforma.');
    const databases = [];
    function copy(relative = '') {
        const dir = path.join(root, relative);
        fs.mkdirSync(path.join(target, relative), { recursive: true, mode: 0o700 });
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name === '.backups' || /(?:-wal|-shm|-journal|\.tmp)$/.test(entry.name)) continue;
            if (entry.isSymbolicLink()) throw new Error('Backup interrompido: link simbólico inesperado nos dados da plataforma.');
            const rel = path.join(relative, entry.name);
            if (entry.isDirectory()) copy(rel);
            else if (/\.(db|sqlite|sqlite3)$/.test(entry.name)) databases.push(rel);
            else fs.copyFileSync(path.join(root, rel), path.join(target, rel), fs.constants.COPYFILE_EXCL);
        }
    }
    copy();
    for (const relative of databases) {
        const db = new sqlite.Database(path.join(root, relative), sqlite.OPEN_READONLY);
        db.configure('busyTimeout', 10000);
        try { await new Promise((resolve, reject) => db.run('VACUUM INTO ?', [path.join(target, relative)], err => err ? reject(err) : resolve())); }
        finally { await new Promise(resolve => db.close(resolve)); }
    }
    fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify({ configured: true, databases: databases.length, createdAt: new Date().toISOString() }));
    console.log(`Backup da plataforma preparado: ${databases.length} bancos consistentes e arquivos de configuração.`);
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
