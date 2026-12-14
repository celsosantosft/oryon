const { readRuntimeProfile } = require('../platform/profile');

// Legacy installations may have never opened the module. Do not create
// fiscal tables just to determine whether the menu should be visible.
async function fiscalAccess(db, tenantKey, profile = readRuntimeProfile()) {
    // A choice saved by the platform owner applies to linked external installations too.
    const mode = profile.fiscalControl === 'owner' || process.env.APP_MANAGED_TENANT === '1'
        ? profile.fiscalMode : process.env.FISCAL_MODULE_MODE ?? profile.fiscalMode;
    if (mode === 'production' && profile.fiscalControl === 'owner') return 'enabled';
    if (mode !== undefined && mode !== 'auto') {
        return ['enabled', 'history'].includes(mode) ? mode : 'disabled';
    }
    const get = (sql, params = []) => new Promise((resolve, reject) =>
        db.get(sql, params, (error, row) => error ? reject(error) : resolve(row)));
    try {
        await db.ready;
        if (!await get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='fiscal_settings'")) return 'disabled';
        return await get('SELECT 1 FROM fiscal_settings WHERE tenant_key=?', [tenantKey]) ? 'enabled' : 'disabled';
    } catch {
        console.warn('Não foi possível verificar a configuração fiscal da empresa.');
        return 'disabled';
    }
}

// Never cache this decision in the long-lived tenant process.
function productionPolicy(profile = readRuntimeProfile()) {
    if (profile.accessStatus === 'suspended') return { enabled:false };
    if (profile.fiscalControl === 'owner') {
        return { enabled:profile.fiscalMode === 'production', requireTest:true,
            cnpj:String(profile.companyDocument || '').replace(/\D/g,'') };
    }
    // Only independent installations without an owner decision use the legacy switch.
    return { enabled:process.env.APP_MANAGED_TENANT !== '1' && process.env.FISCAL_PRODUCTION_ENABLED === '1' };
}

module.exports = { fiscalAccess, productionPolicy };
