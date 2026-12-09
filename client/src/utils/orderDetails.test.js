import test from 'node:test';
import assert from 'node:assert/strict';
import { filterSubmittedItems, hasShirtNumber, productDetailDescription, productDetailQuantity, submittedOrderItems, submittedSizes } from './orderDetails.js';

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
    assert.deepEqual(submittedSizes([{ size: 'G' }, { size: '2' }, { size: '2 ANOS' }, { size: 'PP' }]), ['2 ANOS', 'PP', 'G']);
});

test('removes repeated title, fabric and finishes while keeping actual product variations', () => {
    assert.equal(productDetailDescription({ product_type: 'Camisa Básica', fabric_type: 'DryFit Liso', production_label: 'Camisa Básica Gola Redonda DryFit Liso - DTF' }, ['DTF']), 'Gola Redonda • DryFit Liso');
    assert.equal(productDetailDescription({ product_type: 'Polo (Adulto)', fabric_type: 'Piquet', production_label: 'Polo (Adulto) Piquet' }), 'Piquet');
    assert.equal(productDetailQuantity({ PP: 1, P: '6', M: 6, G: 11, GG: 4, XG: 2 }), 30);
});
