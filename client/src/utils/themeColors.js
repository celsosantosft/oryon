import fields from '../../../shared/theme-colors.json' with { type: 'json' };

export { fields as themeColorFields };
export function sidebarPalette(color) {
    if (!/^#[a-f0-9]{6}$/i.test(color || '')) return {};
    const channels = value => value.slice(1).match(/../g).map(hex => parseInt(hex, 16));
    const luminance = value => channels(value).map(channel => {
        const x = channel / 255;
        return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4;
    }).reduce((sum, channel, index) => sum + channel * [.2126, .7152, .0722][index], 0);
    const ink = background => {
        const light = luminance(background);
        return (light + .05) / (luminance('#0f172a') + .05) >= 4.5 ? '#0f172a' : 1.05 / (light + .05) >= 4.5 ? '#ffffff' : '#000000';
    };
    const text = ink(color);
    const blend = ratio => '#' + channels(color).map((channel, index) => Math.round(channel * (1 - ratio) + channels(text)[index] * ratio).toString(16).padStart(2, '0')).join('');
    const active = blend(.13);
    return { sidebar: color, sidebarText: text, sidebarActive: active, sidebarActiveText: ink(active), sidebarBorder: blend(.2), sidebarScrollbar: blend(.42), sidebarScrollbarTrack: color };
}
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
