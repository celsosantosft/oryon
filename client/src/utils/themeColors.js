import fields from '../../../shared/theme-colors.json' with { type: 'json' };

export { fields as themeColorFields };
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
