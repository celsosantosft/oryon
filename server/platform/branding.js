const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sharp = require('sharp');
const { persistProfile } = require('./profile');

function validateBranding(body) {
    const output = {};
    for (const key of ['primaryColor', 'secondaryColor']) {
        if (!/^#[a-f0-9]{6}$/i.test(body[key] || '')) throw new Error('Informe as cores no formato #RRGGBB.');
        output[key] = body[key];
    }
    if (!['dark', 'brand', 'light'].includes(body.themeMode)) throw new Error('Estilo de sidebar inválido.');
    output.themeMode = body.themeMode;
    if (typeof body.systemName !== 'string' || !body.systemName.trim() || body.systemName.length > 100) throw new Error('Informe o nome do sistema (até 100 caracteres).');
    output.systemName = body.systemName.trim();
    if (body.themeColors !== undefined) output.themeColors = require('./themeColors')(body.themeColors);
    return output;
}

async function encodeAsset(buffer, kind) {
    if (kind === 'favicon' && buffer.length >= 22 && buffer.readUInt32LE(0) === 65536) {
        const count = buffer.readUInt16LE(4);
        if (count < 1 || count > 64 || buffer.length < 6 + count * 16) throw new Error('ICO inválido.');
        for (let i = 0; i < count; i++) {
            const entry = 6 + i * 16, size = buffer.readUInt32LE(entry + 8), offset = buffer.readUInt32LE(entry + 12);
            if (size < 12 || offset < 6 + count * 16 || offset + size > buffer.length) throw new Error('ICO inválido.');
            const signature = buffer.subarray(offset, offset + 8).toString('hex');
            if (signature !== '89504e470d0a1a0a' && ![12, 40, 108, 124].includes(buffer.readUInt32LE(offset))) throw new Error('ICO inválido.');
        }
        return { bytes: buffer, extension: 'ico' };
    }
    const source = buffer.toString('utf8');
    if (/<svg\b/i.test(source) && (/<!DOCTYPE|<!ENTITY|<script\b|<foreignObject\b|\son\w+\s*=|(?:href|src)\s*=\s*["'](?!#)|url\(\s*["']?(?!#)/i.test(source))) throw new Error('SVG contém referências ou conteúdo não permitido.');
    const image = sharp(buffer, { limitInputPixels: 16000000 });
    const metadata = await image.metadata();
    if (!['png', 'jpeg', 'webp', 'svg'].includes(metadata.format)) throw new Error('Use PNG, SVG, WebP ou JPEG.');
    return { bytes: await image.resize(kind === 'favicon' ? 32 : 800, kind === 'favicon' ? 32 : 800, { fit: kind === 'favicon' ? 'contain' : 'inside', background: '#00000000', withoutEnlargement: kind !== 'favicon' }).png().toBuffer(), extension: 'png' };
}

async function saveProfile(store, runtime, company, profile) {
    // Profiles contain public configuration only. Operational databases remain in their original installations.
    const [current] = await store.all('SELECT * FROM companies WHERE slug=?', [company.slug]);
    const original = JSON.parse(current.profile);
    if (original.fiscalMode !== company.profile.fiscalMode || original.fiscalControl !== company.profile.fiscalControl) {
        throw Object.assign(new Error('Permissão fiscal alterada.'), { code:'PROFILE_CHANGED' });
    }
    profile.subscription = (await require('./plans').assignment(store, {}, current)).subscription;
    await persistProfile(store, runtime, company.slug, current.profile, profile);
}

async function saveAsset(store, runtime, company, file, kind, hostname) {
    const encoded = await encodeAsset(file.buffer, kind);
    const directory = path.join(store.root, 'assets', company.slug);
    fs.mkdirSync(directory, { recursive: true, mode: 0o755 });
    const filename = `${kind}-${crypto.randomBytes(12).toString('hex')}.${encoded.extension}`;
    fs.writeFileSync(path.join(directory, filename), encoded.bytes, { mode: 0o644, flag: 'wx' });
    const key = { logo: 'logoUrl', logo_dark: 'logoDarkUrl', favicon: 'faviconUrl' }[kind];
    const profile = { ...company.profile, brandingManaged: true, [key]: `https://${hostname}/api/platform-assets/${company.slug}/${filename}` };
    await saveProfile(store, runtime, company, profile);
    return profile;
}
module.exports = { validateBranding, encodeAsset, saveProfile, saveAsset };
