const { readRuntimeProfile } = require('./profile');
const catalog = require('../../shared/modules.json');
const financeReaders = ['finance_dashboard', 'finance_transactions', 'finance_expenses', 'finance_settings', 'finance_marketing', 'finance_goals'];
const orderReaders = ['orders', 'dashboard', 'design', 'production', 'deliveries', 'reports', 'finance_dashboard', 'finance_marketing', 'finance_goals', 'whatsapp'];

// Some screens consume the same business records. Reading those records is a
// dependency of the enabled screen; mutations still require the relevant module.
function requiredModules(pathname, method = 'GET') {
    let pathnameDecoded;
    try { pathnameDecoded = decodeURIComponent(pathname).replace(/^(?:\/api)+(?=\/|$)/i, '').replace(/\/+$/, '').toLowerCase(); } catch { return []; }
    const p = pathnameDecoded;
    const read = method === 'GET' || method === 'HEAD';
    if (/^\/(?:tracking\/|portal-link\/|share\/portal)/.test(p)) return ['portal'];
    if (/^\/design-requests(?:\/|$)/.test(p)) return ['design'];
    if (/^\/orders(?:\/|$)/.test(p)) {
        if (/\/(?:convert-to-quote|reverter-para-orcamento)$/.test(p)) return ['orders', 'quotes'];
        if (read) return orderReaders;
        if (/\/(?:status|reorder)$/.test(p)) return ['orders', 'design', 'production', 'deliveries', 'cutting'];
        return ['orders'];
    }
    if (/^\/quotes(?:\/|$)/.test(p)) return ['quotes'];
    if (/^\/clients(?:\/|$)/.test(p)) return read ? ['clients', 'orders', 'quotes', 'design', 'whatsapp'] : (method === 'POST' && p === '/clients' ? ['clients', 'orders', 'quotes', 'design'] : ['clients']);
    if (/^\/(?:products|fabrics|fabric-rolls)(?:\/|$)/.test(p)) return read ? ['products', 'orders', 'quotes', 'cutting'] : ['products'];
    if (/^\/dashboard(?:\/|$)/.test(p)) return ['dashboard'];
    if (/^\/reports(?:\/|$)/.test(p)) return ['reports'];
    if (/^\/corte(?:\/|$)/.test(p)) return ['cutting'];
    if (/^\/calendar(?:\/|$)/.test(p)) return ['deliveries'];
    if (/^\/fiscal(?:\/|$)/.test(p)) return ['fiscal'];
    if (/^\/whatsapp(?:\/|$)/.test(p)) return ['whatsapp'];
    if (/^\/users(?:\/|$)/.test(p)) return ['users'];
    if (/^\/finance(?:\/|$)/.test(p)) {
        if (/^\/finance\/(?:objective|goal-settings)/.test(p)) return read && p === '/finance/goal-settings' ? ['finance_goals', 'finance_dashboard'] : ['finance_goals'];
        if (/^\/finance\/dre(?:\/|$)/.test(p)) return ['finance_dashboard'];
        if (/^\/finance\/expense-report(?:\/|$)/.test(p)) return ['finance_expenses'];
        if (/^\/finance\/(?:accounts|cost-centers)(?:\/|$)/.test(p)) return read ? financeReaders : ['finance_settings'];
        if (/^\/finance\/transactions(?:\/|$)/.test(p)) return read ? ['finance_transactions', 'finance_dashboard', 'finance_marketing'] : ['finance_transactions', 'finance_marketing'];
        return ['finance_transactions'];
    }
    return [];
}

function moduleAccess(profileReader = readRuntimeProfile) {
    return (req, res, next) => {
        const required = requiredModules(req.path, req.method);
        if (!required.length) return next();
        const profile = profileReader();
        if (required[0] === 'fiscal') {
            // The fiscal router still checks role, mode and read-only operations on every request.
            if (profile.fiscalControl === 'owner') return next();
            required[0] = 'finance_transactions';
        }
        const modules = profile.subscription?.modules;
        // Existing installations keep their current access until explicitly configured.
        if (modules === undefined) return next();
        const allowed = required.some(id => modules?.[id] === true);
        let conversionAllowed = true;
        if (/\/(?:convert|convert-to-quote|reverter-para-orcamento)\/?$/i.test(req.path)) conversionAllowed = modules?.orders === true && modules?.quotes === true;
        if (allowed && conversionAllowed) return next();
        res.set('Cache-Control', 'no-store');
        res.status(403).json({ code: 'MODULE_NOT_INCLUDED', message: 'Este recurso não está liberado para sua empresa. Consulte o responsável pela assinatura.', modules: required.map(id => catalog.find(module => module.id === id)?.name || id) });
    };
}

module.exports = { requiredModules, moduleAccess };
