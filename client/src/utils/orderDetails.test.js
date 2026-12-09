import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSubmittedItems, hasShirtNumber, normalizeOrderDetailSize, orderDetailSizeGroup, productDetailDescription, productDetailQuantity, sortOrderDetailSizes, submittedOrderItems, submittedSizes } from './orderDetails.js';

test('keeps a real zero shirt number and excludes unfilled records', () => {
    assert.equal(hasShirtNumber(0), true);
    assert.equal(hasShirtNumber('-'), false);
    assert.equal(hasShirtNumber(null), false);
    assert.deepEqual(submittedOrderItems([{ player_number: 0 }, { player_name: ' ' }, {}, { size: 'P' }]), [{ player_number: 0 }, { size: 'P' }]);
});

test('combines name or number search with size without renumbering the production list', () => {
    const items = [{ player_name: 'João', player_number: '10', size: 'P' }, { player_name: 'JÔANA', player_number: 0, size: 'G' }];
    assert.deepEqual(filterSubmittedItems(items, 'joa', 'G').map(row => row.sequence), [2]);
    assert.deepEqual(filterSubmittedItems(items, '0', 'P').map(row => row.sequence), [1]);
    assert.equal(items[1].player_name, 'JÔANA');
    assert.deepEqual(submittedSizes([{ size: 'G' }, { size: '2' }, { size: '2 ANOS' }, { size: 'PP' }]), ['PP', 'G', '2 ANOS']);
});

test('orders adult sizes, extensions, child ages and unknown sizes without changing the input', () => {
    const sizes = [' 16 anos ', 'g3', 'EXG', '10 ANOS', 'G2', 'XGG', '12 anos', '4', 'XG', '14 anos', 'P', '6 anos', 'G1', '8 ANOS', '2 anos', 'GG', ' M ', 'pp', 'g', 'ESP10', 'ESP2'];
    const before = [...sizes];
    assert.deepEqual(sortOrderDetailSizes(sizes), ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'EXG', 'G1', 'G2', 'G3', '2 ANOS', '4 ANOS', '6 ANOS', '8 ANOS', '10 ANOS', '12 ANOS', '14 ANOS', '16 ANOS', 'ESP2', 'ESP10']);
    assert.deepEqual(sizes, before);
    assert.equal(normalizeOrderDetailSize('  16   anos '), '16 ANOS');
    assert.equal(normalizeOrderDetailSize(' x gg '), 'XGG');
    assert.equal(orderDetailSizeGroup('p'), 'Adulto');
    assert.equal(orderDetailSizeGroup('16'), 'Infantil');
    assert.equal(orderDetailSizeGroup('ESP'), 'Outros');
    assert.deepEqual(submittedSizes([{ size: 'p' }, { size: ' P ' }, { size: '16' }, { size: '16 anos' }]), ['P', '16 ANOS']);
    assert.equal(filterSubmittedItems([{ size: '16', player_name: 'Nome' }], '', ' 16 ANOS ').length, 1);
});

test('Todos orders actual cards by size without changing original numbers or same-size order', () => {
    const items = [
        { id: 1, size: 'gg' }, { id: 2, size: 'XG' },
        { id: 3, size: ' P ' }, { id: 4, size: 'G' },
        { id: 5, size: 'g' }, { id: 6, size: 'M' },
        { id: 7, size: 'PP' }, { id: 8, size: 'xxg' },
        { id: 9, size: '2 ANOS' }, { id: 10, player_name: 'Sem tamanho' }
    ];
    const before = structuredClone(items);
    const ordered = filterSubmittedItems(items, '', '');
    assert.deepEqual(ordered.map(row => row.item.id), [7, 3, 6, 4, 5, 1, 2, 8, 9, 10]);
    assert.deepEqual(ordered.map(row => row.sequence), [7, 3, 6, 4, 5, 1, 2, 8, 9, 10]);
    assert.deepEqual(filterSubmittedItems(items, '', 'G').map(row => row.sequence), [4, 5]);
    assert.deepEqual(items, before);
    assert.equal(orderDetailSizeGroup('XXG'), 'Adulto');
});

test('removes repeated title, fabric and finishes while keeping actual product variations', () => {
    assert.equal(productDetailDescription({ product_type: 'Camisa Básica', fabric_type: 'DryFit Liso', production_label: 'Camisa Básica Gola Redonda DryFit Liso - DTF' }, ['DTF']), 'Gola Redonda • DryFit Liso');
    assert.equal(productDetailDescription({ product_type: 'Polo (Adulto)', fabric_type: 'Piquet', production_label: 'Polo (Adulto) Piquet' }), 'Piquet');
    assert.equal(productDetailQuantity({ PP: 1, P: '6', M: 6, G: 11, GG: 4, XG: 2 }), 30);
});
