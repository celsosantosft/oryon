const fs = require('fs');

function validateCompany(body) {
    const text = (key, max = 200) => {
        const value = String(body[key] ?? '').trim();
        if (value.length > max || /[\x00-\x1f]/.test(value)) throw new Error(`Campo inválido: ${key}.`);
        return value;
    };
    const slug = text('slug', 48);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Identificador inválido. Use letras minúsculas, números e hífen.');
    const hostname = text('hostname', 253).toLowerCase();
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/.test(hostname)) throw new Error('Informe um domínio válido, sem https ou caminho.');
    const brandName = text('brandName');
    const legalName = text('legalName');
    if (!brandName || !legalName) throw new Error('Nome fantasia e razão social são obrigatórios.');
    const companyDocument = text('companyDocument', 18).replace(/\D/g, '');
    if (companyDocument && !validCnpj(companyDocument)) throw new Error('CNPJ inválido.');
    const primaryColor = text('primaryColor', 7) || '#1d4ed8';
    if (!/^#[a-f0-9]{6}$/i.test(primaryColor)) throw new Error('Cor inválida.');
    const supportEmail = text('supportEmail');
    if (supportEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail)) throw new Error('E-mail inválido.');
    const subscription = validateSubscription(body);
    const { fiscalMode = 'disabled' } = body;
    if (!['disabled', 'history', 'enabled', 'auto'].includes(fiscalMode)) throw new Error('Modo fiscal inválido.');
    return { slug, hostname, ...subscription, profile: {
        brandName, legalName, fiscalMode, systemName: text('systemName') || brandName,
        companyDocument, companyAddress: text('companyAddress', 500),
        companyPhone: text('companyPhone', 40), supportEmail, primaryColor,
        theme: body.theme === 'monochrome' ? 'monochrome' : 'default'
    } };
}

function validateSubscription(body) {
    if (body.monthly_cents === '' || body.monthly_cents == null || body.due_day === '' || body.due_day == null) throw new Error('Informe mensalidade e vencimento.');
    const monthly_cents = Number(body.monthly_cents);
    const due_day = Number(body.due_day);
    if (!Number.isSafeInteger(monthly_cents) || monthly_cents < 0 || monthly_cents > 100000000) throw new Error('Mensalidade inválida.');
    if (!Number.isInteger(due_day) || due_day < 1 || due_day > 28) throw new Error('Vencimento deve estar entre 1 e 28.');
    return { monthly_cents, due_day, ...require('./billing').validateCycle(body) };
}

function validCnpj(value) {
    if (!/^\d{14}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
    for (const size of [12, 13]) {
        let sum = 0;
        let weight = size - 7;
        for (let i = 0; i < size; i++) {
            sum += Number(value[i]) * weight--;
            if (weight === 1) weight = 9;
        }
        const digit = sum % 11 < 2 ? 0 : 11 - sum % 11;
        if (digit !== Number(value[size])) return false;
    }
    return true;
}

function writeProfile(directory, profile) {
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const target = `${directory}/profile.json`;
    fs.writeFileSync(`${target}.tmp`, JSON.stringify(profile), { mode: 0o600 });
    fs.renameSync(`${target}.tmp`, target);
}

// Never restore an outdated fiscal permission from a concurrent plan or branding edit.
async function persistProfile(store, runtime, slug, previous, profile) {
    const next = JSON.stringify(profile);
    const result = await store.run('UPDATE companies SET profile=? WHERE slug=? AND profile=?', [next,slug,previous]);
    if (!result.changes) throw Object.assign(new Error('Perfil alterado.'), { code:'PROFILE_CHANGED' });
    try { writeProfile(runtime.directory(slug), profile); }
    catch (error) {
        await store.run('UPDATE companies SET profile=? WHERE slug=? AND profile=?', [previous,slug,next]);
        throw error;
    }
}

function readRuntimeProfile() {
    if (!process.env.APP_PROFILE_PATH) return {};
    return JSON.parse(fs.readFileSync(process.env.APP_PROFILE_PATH, 'utf8'));
}
module.exports = { validateCompany, validateSubscription, validCnpj, writeProfile, persistProfile, readRuntimeProfile };
