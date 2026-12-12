import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appSource = readFileSync(new URL('../App.jsx', import.meta.url), 'utf8');
const ordersSource = readFileSync(new URL('./Orders.jsx', import.meta.url), 'utf8') + readFileSync(new URL('../components/OrderDetailsModal.jsx', import.meta.url), 'utf8');
const modalSource = readFileSync(new URL('../components/Modal.jsx', import.meta.url), 'utf8');
const previewStyles = readFileSync(new URL('../styles/OrdersPreview.css', import.meta.url), 'utf8');
const shareSource = readFileSync(new URL('../utils/clientDocumentShare.js', import.meta.url), 'utf8');

test('lets the official orders route adapt to the viewport and keeps the preview available', () => {
    assert.match(appSource, /path="\/orders" element={<Orders \/>}/);
    assert.match(appSource, /path="\/orders-preview" element={<Orders key="preview" preview \/>}/);
});

test('applies the tenant theme to the approved orders experience', () => {
    assert.match(ordersSource, /appConfig\.theme === 'monochrome'/);
    assert.match(ordersSource, /orders-preview--monochrome/);
    assert.match(ordersSource, /orders-preview--default/);
    assert.match(previewStyles, /\.orders-preview--default\s*\{[\s\S]*--orders-accent:\s*#2563EB/);
    assert.match(previewStyles, /\.orders-preview--monochrome\s*\{[\s\S]*--orders-accent:\s*#111827/);
});

test('uses native mobile controls and accessible preview dialogs', () => {
    assert.match(previewStyles, /font-size:\s*16px !important/);
    assert.match(previewStyles, /min-height:\s*44px/);
    assert.match(previewStyles, /env\(safe-area-inset-bottom\)/);
    assert.match(previewStyles, /@media \(hover: none\), \(pointer: coarse\)/);
    assert.match(previewStyles, /@media \(prefers-reduced-motion: reduce\)/);
    assert.match(modalSource, /manageFocus = false/);
    assert.match(modalSource, /role=\{manageFocus \? "dialog" : undefined\}/);
    assert.match(modalSource, /aria-modal=\{manageFocus \|\| undefined\}/);
});

test('uses the modal size ordering while keeping adult and child size groups', () => {
    assert.match(ordersSource, /normalizeOrderDetailSize/);
    assert.match(ordersSource, /sortOrderDetailSizes/);
    assert.match(ordersSource, /label: 'Infantil'/);
    assert.match(ordersSource, /label: 'Adulto'/);
    assert.match(ordersSource, /<OrderSizeGroups sizes=\{line\.sizes_json\}/);
});

test('opens the selected order portal with its authenticated private link', () => {
    assert.match(ordersSource, /api\/portal-link\/\$\{encodeURIComponent\(trackingCode\)\}/);
    assert.match(ordersSource, /window\.open\('', '_blank'\)/);
    assert.match(ordersSource, /response\.data\.portal_direct_path \|\| response\.data\.portal_path/);
    assert.match(ordersSource, /onOpenPortal\(order\)/);
    assert.match(ordersSource, /aria-label="Acessar portal do cliente"/);
    assert.match(ordersSource, /Icons\.Eye\(\)\}<\/span> Portal/);
});

test('copies the branded share link instead of the redirected portal address', () => {
    assert.match(ordersSource, /navigator\.clipboard\.writeText\(portalUrl\)/);
    assert.match(ordersSource, /onCopyPortal\(order\)/);
    assert.match(ordersSource, /aria-label="Copiar link do portal para o WhatsApp"/);
    assert.match(ordersSource, /Icons\.Link\(\)\}<\/span> Link/);
});

test('shares the current order as a 1080 by 1350 client image', () => {
    assert.match(ordersSource, /shareClientDocument/);
    assert.match(ordersSource, /onExportJpg\(order\)/);
    assert.match(ordersSource, /label: 'Compartilhar imagem'/);
    assert.match(ordersSource, /RowActionsMenu/);
    assert.match(shareSource, /prepareOnly: true/);
    assert.match(shareSource, /confirmButtonText: 'Tentar novamente'/);
    assert.match(shareSource, /confirmButtonText: 'Compartilhar agora'/);
    assert.match(shareSource, /preConfirm: async/);
    assert.match(shareSource, /shareClientJpg\(prepared\)/);
});
