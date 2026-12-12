import test from 'node:test';
import assert from 'node:assert/strict';

import {
    formatCurrencyInput,
    formatCurrencyDecimalDraft,
    formatCurrencyValueInput,
    parseCurrencyInput
} from './currencyInput.js';

test('formata milhares em reais sem deslocar a vírgula da digitação', () => {
    assert.deepEqual(formatCurrencyDecimalDraft('1000'), { display: '1.000', decimal: '1000' });
    assert.deepEqual(formatCurrencyDecimalDraft('1000,'), { display: '1.000,', decimal: '1000' });
    assert.deepEqual(formatCurrencyDecimalDraft('1.000,05'), { display: '1.000,05', decimal: '1000.05' });
    assert.deepEqual(formatCurrencyDecimalDraft('R$ 103.732,90', { pasted: true }), { display: '103.732,90', decimal: '103732.90' });
    assert.deepEqual(formatCurrencyDecimalDraft('1000.50', { pasted: true }), { display: '1.000,50', decimal: '1000.50' });
    assert.deepEqual(formatCurrencyDecimalDraft('1.000', { pasted: true }), { display: '1.000', decimal: '1000' });
    assert.deepEqual(formatCurrencyDecimalDraft(''), { display: '', decimal: '' });
});

test('formats typed cents with Brazilian thousands and decimal separators', () => {
    assert.equal(formatCurrencyInput('10373290'), '103.732,90');
    assert.equal(formatCurrencyInput('103.732,90'), '103.732,90');
    assert.equal(formatCurrencyValueInput(103732.9), '103.732,90');
});

test('parses a Brazilian currency field back to a database number', () => {
    assert.equal(parseCurrencyInput('103.732,90'), 103732.9);
    assert.equal(parseCurrencyInput(''), 0);
});
