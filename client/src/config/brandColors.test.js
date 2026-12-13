import test from 'node:test';
import assert from 'node:assert/strict';
import { darkAccent, luminance } from './brandColors.js';

test('contraste de links das empresas em superfícies escuras', () => {
    for (const primary of ['#000000', '#171717', '#1d4ed8', '#550033', '#008040', '#ffee00', '#ffffff']) {
        const accent = darkAccent(primary);
        assert.ok((luminance(accent) + 0.05) / (luminance('#1e293b') + 0.05) >= 4.5);
        assert.ok(luminance(accent) >= luminance(primary));
    }
    assert.equal(darkAccent('#ffee00'), '#ffee00');
    assert.equal(darkAccent('#ffffff'), '#ffffff');
    assert.match(darkAccent('#171717'), /^#(..)\1\1$/);
});
