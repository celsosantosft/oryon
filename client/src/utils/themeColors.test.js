import test from 'node:test';
import assert from 'node:assert/strict';
import { applyThemeColors, resolveThemeColors, sidebarPalette, themeColorFields } from './themeColors.js';

test('paleta automática combina a sidebar e preserva ajustes individuais', () => {
    for (const color of ['#ffffff', '#000000', '#0f172a', '#047857', '#777777', '#ffcc00']) {
        const palette = sidebarPalette(color);
        assert.equal(palette.sidebar, color);
        assert.equal(palette.sidebarScrollbarTrack, color);
        assert.notEqual(palette.sidebarActive, color);
        assert.ok(['#0f172a', '#ffffff', '#000000'].includes(palette.sidebarText));
        assert.equal(resolveThemeColors({ themeMode: 'dark', themeColors: { ...palette, sidebarText: '#abcdef' } }).sidebarText, '#abcdef');
    }
    assert.deepEqual(sidebarPalette('#12'), {});
});

test('estilo escuro/colorido funciona sem paleta individual e respeita overrides', () => {
    assert.equal(resolveThemeColors({ themeMode: 'dark' }).sidebar, '#0f172a');
    assert.equal(resolveThemeColors({ themeMode: 'brand', primaryColor: '#123456' }).sidebar, '#123456');
    assert.equal(resolveThemeColors({ themeMode: 'light' }).sidebar, undefined);
    assert.equal(resolveThemeColors({ themeMode: 'dark', themeColors: { sidebar: '#112233' } }).sidebar, '#112233');
});

test('aplica paleta, ignora CSS inválido e remove overrides ao restaurar', () => {
    const values = new Map();
    const style = { setProperty: (key, value) => values.set(key, value), removeProperty: key => values.delete(key) };
    const palette = Object.fromEntries(themeColorFields.map(field => [field.key, '#123456']));
    applyThemeColors(palette, style);
    for (const field of themeColorFields) assert.equal(values.get(field.token), '#123456', field.key);
    assert.match(values.get('--oryon-danger-bg'), /color-mix/);
    applyThemeColors({ sidebar: 'url(https://example.com)', text: '#abcdef', arbitrary: '#ffffff' }, style);
    assert.equal(values.get('--shell-sidebar-bg'), undefined);
    assert.equal(values.get('--oryon-ink'), '#abcdef');
    assert.equal(values.get('--theme-arbitrary'), undefined);
    applyThemeColors({}, style);
    assert.equal(values.size, 0);
});
