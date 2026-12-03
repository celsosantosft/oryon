import fields from '../../../shared/theme-colors.json' with { type: 'json' };

export { fields as themeColorFields };
export function resolveThemeColors(profile) {
    const mode = profile.themeMode;
    const primary = /^#[a-f0-9]{6}$/i.test(profile.primaryColor || '') ? profile.primaryColor : '#1d4ed8';
    const sidebar = mode === 'brand' ? primary : '#0f172a';
    const rgb = sidebar.slice(1).match(/../g).map(hex => parseInt(hex, 16));
    const text = rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 > 155 ? '#0f172a' : '#f8fafc';
    const preset = ['dark', 'brand'].includes(mode) ? { sidebar, sidebarText: text, sidebarActive: primary, sidebarActiveText: '#ffffff', sidebarBorder: '#334155', sidebarScrollbar: '#64748b', sidebarScrollbarTrack: sidebar } : {};
    return { ...preset, ...profile.themeColors };
}
export function applyThemeColors(colors, style) {
    for (const field of fields) {
        style.removeProperty?.(field.token);
        style.removeProperty?.(`--theme-${field.key}`);
        if (['success', 'warning', 'danger', 'info'].includes(field.key)) style.removeProperty?.(`--oryon-${field.key}-bg`);
        const value = colors?.[field.key];
        if (!/^#[a-f0-9]{6}$/i.test(value || '')) continue;
        style.setProperty(field.token, value);
        style.setProperty(`--theme-${field.key}`, value);
        if (['success', 'warning', 'danger', 'info'].includes(field.key)) style.setProperty(`--oryon-${field.key}-bg`, `color-mix(in srgb, ${value} 12%, var(--oryon-surface))`);
    }
}
