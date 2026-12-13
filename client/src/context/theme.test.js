import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]+?)<\/script>/)[1];

test('tema antes da montagem respeita escolha local, sistema e armazenamento bloqueado', () => {
    for (const [saved, system, expected] of [
        ['light', true, false], ['dark', false, true], [null, true, true],
        [null, false, false], ['invalid', true, true], ['blocked', true, true]
    ]) {
        let result;
        runInNewContext(script, {
            localStorage: { getItem(key) {
                if (saved === 'blocked') throw new Error();
                return key === 'theme' ? saved : null;
            } },
            matchMedia: query => ({ matches: query === '(prefers-color-scheme: dark)' && system }),
            document: { documentElement: { classList: { toggle(name, value) {
                if (name === 'dark') result = value;
            } } } }
        });
        assert.equal(result, expected);
    }
});
