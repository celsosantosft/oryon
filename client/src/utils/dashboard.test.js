import test from 'node:test';
import assert from 'node:assert/strict';
import { productBarPercent } from './dashboard.js';

test('scales production bars by the largest count and keeps small nonzero values visible', () => {
    assert.equal(productBarPercent(347, 347), 100);
    assert.ok(Math.abs(productBarPercent(22, 347) - 6.340057636887608) < .000001);
    assert.equal(productBarPercent(1, 347), 4);
    assert.equal(productBarPercent(0, 347), 0);
    assert.equal(productBarPercent(0, 0), 0);
});
