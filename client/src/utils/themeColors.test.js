import test from 'node:test';
import assert from 'node:assert/strict';
import { applyThemeColors, themeColorFields } from './themeColors.js';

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
