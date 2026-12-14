import { darkAccent, luminance } from './brandColors.js';
import { applyThemeColors, resolveThemeColors } from '../utils/themeColors.js';
const DEFAULT_BRAND_NAME = 'Atos Fardamentos';
const DEFAULT_SYSTEM_NAME = 'Atos System';
const DEFAULT_ORDER_PREFIX = 'ATOS';

const trimTrailingSlash = (value) => String(value || '').replace(/\/+$/, '');

const readEnv = (key, fallback = '') => {
    const value = import.meta.env?.[key];
    return String(value || '').trim() || fallback;
};

const normalizePrefix = (value, fallback = DEFAULT_ORDER_PREFIX) => {
    const normalized = String(value || fallback)
        .trim()
        .toUpperCase()
        .replace(/^#/, '')
        .replace(/[^A-Z0-9]/g, '');

    return normalized || fallback;
};

const CONFIGURED_BRAND_NAME = readEnv('VITE_APP_BRAND_NAME', DEFAULT_BRAND_NAME);
const CONFIGURED_SYSTEM_NAME = readEnv('VITE_APP_SYSTEM_NAME', DEFAULT_SYSTEM_NAME);
const CONFIGURED_ORDER_PREFIX = normalizePrefix(readEnv('VITE_APP_ORDER_PREFIX', DEFAULT_ORDER_PREFIX));
const IS_DEFAULT_ATOS_BRAND = CONFIGURED_ORDER_PREFIX === DEFAULT_ORDER_PREFIX;

const isLocalDevHost = (hostname) => (
    hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === '0.0.0.0'
    || /^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)
);

export const resolveApiBaseUrl = () => {
    // The shared build must resolve each company's API on its own domain,
    // even if the central build environment contains Atos' API URL.
    if (typeof window !== 'undefined' && !isLocalDevHost(window.location.hostname)) {
        return `${trimTrailingSlash(window.location.origin)}/api`;
    }
    const envUrl = readEnv('VITE_API_BASE_URL');
    if (envUrl) return trimTrailingSlash(envUrl);

    if (typeof window === 'undefined') return 'https://atosfardamentos.com.br/api';

    const { hostname, origin } = window.location;
    if (isLocalDevHost(hostname)) {
        return `http://${hostname || 'localhost'}:3001/api`;
    }

    return `${trimTrailingSlash(origin)}/api`;
};

export const normalizeTrackingCode = (value, prefix = appConfig.orderPrefix) => {
    let safeCode = String(value || '').trim().toUpperCase();

    if (/^\d+$/.test(safeCode)) {
        safeCode = `#${normalizePrefix(prefix)}-${safeCode}`;
    } else if (!safeCode.startsWith('#')) {
        safeCode = `#${safeCode}`;
    }

    return safeCode;
};

export const appConfig = Object.seal({
    fiscalMode: 'disabled',
    fiscalControl: '',
    theme: readEnv('VITE_APP_THEME', 'default').trim().toLowerCase(),
    brandName: CONFIGURED_BRAND_NAME,
    systemName: CONFIGURED_SYSTEM_NAME,
    orderPrefix: CONFIGURED_ORDER_PREFIX,
    supportEmail: readEnv('VITE_APP_SUPPORT_EMAIL', 'atosfardamentos@gmail.com'),
    companyDocument: readEnv('VITE_APP_COMPANY_DOCUMENT', IS_DEFAULT_ATOS_BRAND ? '59.907.753/0001-28' : ''),
    companyAddress: readEnv('VITE_APP_COMPANY_ADDRESS', IS_DEFAULT_ATOS_BRAND ? 'R. Atlântica - Ouro Preto, Olinda - PE, 53370-530' : ''),
    companyPhone: readEnv('VITE_APP_COMPANY_PHONE', IS_DEFAULT_ATOS_BRAND ? '(81) 98807-4760' : ''),
    legalName: '',
    primaryColor: '',
    secondaryColor: '',
    themeMode: 'dark',
    themeColors: {},
    faviconUrl: '',
    logoDarkUrl: '',
    accessStatus: 'active',
    subscription: null,
    logoUrl: readEnv('VITE_APP_LOGO_URL', '/logo.png'),
    logoSmallUrl: readEnv('VITE_APP_LOGO_SMALL_URL', '/logo-120.png'),
    logoMediumUrl: readEnv('VITE_APP_LOGO_MEDIUM_URL', '/logo-240.png'),
    logoWhiteUrl: readEnv('VITE_APP_LOGO_WHITE_URL', '/logo-white.png'),
    printLogoUrl: readEnv('VITE_APP_PRINT_LOGO_URL', '/atos_logo.png'),
    apiBaseUrl: resolveApiBaseUrl()
});

export async function loadCompanyConfig() {
    const response = await fetch(`${appConfig.apiBaseUrl}/public-config`, { cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível carregar a configuração da empresa.');
    const profile = await response.json();
    appConfig.subscription = profile.subscription && typeof profile.subscription === 'object' ? profile.subscription : null;
    for (const key of Object.keys(appConfig)) {
        if (key !== 'apiBaseUrl' && typeof profile[key] === 'string') appConfig[key] = profile[key];
    }
    appConfig.themeColors = resolveThemeColors({ ...profile, themeColors: profile.themeColors && typeof profile.themeColors === 'object' && !Array.isArray(profile.themeColors) ? profile.themeColors : {} });
    applyThemeColors(appConfig.themeColors, document.documentElement.style);
    document.title = appConfig.brandName;
    if (appConfig.faviconUrl || appConfig.logoUrl) {
        let icon = document.querySelector('link[rel="icon"]');
        if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
        icon.href = appConfig.faviconUrl || appConfig.logoUrl;
    }
    document.documentElement.dataset.oryonTheme = appConfig.theme === 'monochrome' ? 'pd' : 'atos';
    for (const [key, value] of Object.entries(appConfig.themeColors)) {
        if (/^#[a-f0-9]{6}$/i.test(value) && /^[a-z]+$/i.test(key)) {
            document.documentElement.style.setProperty(`--contrast-${key}`, darkAccent(value));
        }
    }
    const custom = /^#[a-f0-9]{6}$/i.test(appConfig.primaryColor);
    const style = document.documentElement.style;
    const primary = custom ? appConfig.primaryColor :
        getComputedStyle(document.documentElement).getPropertyValue('--oryon-primary').trim();
    if (/^#[a-f0-9]{6}$/i.test(primary)) style.setProperty('--brand-dark', darkAccent(primary));
    if (custom) {
        document.documentElement.dataset.customBrand = 'true';
        const bright = luminance(primary) > 0.179;
        style.setProperty('--brand', primary);
        style.setProperty('--brand-soft', 'color-mix(in srgb, var(--brand) 9%, white)');
        style.setProperty('--brand-border', 'color-mix(in srgb, var(--brand) 28%, white)');
        style.setProperty('--brand-ink', bright ? '#000' : '#fff');
        style.setProperty('--brand-link', bright ? '#0f172a' : primary);
        style.setProperty('--color-primary', primary);
        style.setProperty('--color-secondary', primary);
        style.setProperty('--brand-primary', appConfig.primaryColor);
        style.setProperty('--brand-secondary', /^#[a-f0-9]{6}$/i.test(appConfig.secondaryColor) ? appConfig.secondaryColor : appConfig.primaryColor);
        const light = appConfig.themeMode === 'light';
        style.setProperty('--brand-sidebar', light ? '#fff' : appConfig.themeMode === 'brand' ? appConfig.primaryColor : appConfig.theme === 'monochrome' ? '#171717' : '#0f172a');
        style.setProperty('--brand-nav-active', appConfig.themeMode === 'brand' ? (bright ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.16)') : appConfig.primaryColor);
        style.setProperty('--brand-sidebar-text', light || (appConfig.themeMode === 'brand' && bright) ? '#0f172a' : '#f8fafc');
        style.setProperty('--brand-sidebar-muted', light ? '#475569' : appConfig.themeMode === 'brand' ? (bright ? '#334155' : '#f1f5f9') : '#94a3b8');
    }
}
