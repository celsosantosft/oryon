import catalog from '../../../shared/modules.json' with { type: 'json' };
import { appConfig } from '../config/appConfig.js';

export { catalog };
export const hasModule = id => id === 'fiscal'
    ? ['enabled', 'history'].includes(appConfig.fiscalMode)
    : appConfig.subscription?.modules === undefined || appConfig.subscription.modules?.[id] === true;
export function moduleForPath(pathname) {
    const path = pathname.toLowerCase().replace(/\/+$/, '') || '/';
    if (path === '/visao') return 'dashboard';
    if (path === '/goals') return 'finance_goals';
    if (path === '/finance') return 'finance_dashboard';
    if (path === '/fiscal' || path.startsWith('/fiscal/')) return appConfig.fiscalControl === 'owner' ? 'fiscal' : 'finance_transactions';
    const base = path.replace(/-preview(?=\/|$)/, '');
    return catalog.find(module => module.path === base || (module.path !== '/' && base.startsWith(`${module.path}/`)))?.id;
}
export const canVisit = path => { const id = moduleForPath(path); return !id || hasModule(id); };
export const availableModules = role => catalog.filter(module => module.id !== 'portal' && module.roles.includes(role) && hasModule(module.id));
export function homeDestination(role) {
    const preferred = { designer: '/design', gerente_producao: '/production', corte: '/corte' }[String(role || '').toLowerCase()];
    if (!preferred || canVisit(preferred)) return preferred;
    return availableModules(role).some(module => module.id === 'dashboard') ? undefined : preferred;
}
