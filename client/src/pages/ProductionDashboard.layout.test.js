import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('./ProductionDashboard.jsx', import.meta.url), 'utf8');

test('production details load product lines for the selected order', () => {
    assert.match(source, /api\/orders\/\$\{encodeURIComponent\(order\.tracking_code\)\}\/history/);
    assert.match(source, /data\.product_lines/);
    assert.match(source, /<ProductionProduct[^>]+product=\{product\}/);
});

test('production details render the grade and layout of each item', () => {
    assert.match(source, /Object\.entries\(product\.sizes_json/);
    assert.match(source, /uploads\/\$\{product\.layout_path\}/);
    assert.match(source, /Ver imagem original/);
});
