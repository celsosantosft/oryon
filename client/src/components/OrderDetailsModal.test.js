import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('preserves action visibility when order details move into tabs and a fixed footer', async () => {
    const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
    try {
        const { default: OrderDetailsModal } = await vite.ssrLoadModule('/src/components/OrderDetailsModal.jsx');
        const base = { isOpen: true, order: { id: 1, client_name: 'Cliente', tracking_code: '#TEST-1', is_locked_by_client: 1, items: [{ player_name: 'Nome', player_number: 0, size: 'M' }], history: [] },
            renderSizes: () => null, getPrintingTypes: () => [], formatDateTime: value => value };
        for (const [userRole, canRevert, revert, reset, unlock] of [
            ['admin', true, true, true, true], ['admin', false, false, true, true],
            ['gerente', true, true, false, true], ['gerente', false, false, false, true],
            ['costura', true, false, false, false]
        ]) {
            const html = renderToStaticMarkup(React.createElement(OrderDetailsModal, { ...base, userRole, canRevert }));
            assert.equal(html.includes('Retornar para orçamento'), revert, `${userRole}: retornar`);
            assert.equal(html.includes('Resetar histórico'), reset, `${userRole}: resetar`);
            assert.equal(html.includes('Permitir nova edição'), unlock, `${userRole}: liberar lista`);
            assert.doesNotMatch(html, /Notas fiscais/);
            assert.match(html, /Acessar portal do cliente/);
            assert.match(html, /Copiar link do portal para o WhatsApp/);
            assert.match(html, /Baixar TXT para produção \(ZIP\)/);
            assert.match(html, /Nº 0/);
            assert.doesNotMatch(html, /N: -/);
        }
        const unlocked = renderToStaticMarkup(React.createElement(OrderDetailsModal, { ...base, userRole: 'admin', order: { ...base.order, is_locked_by_client: 0 } }));
        assert.equal(unlocked.includes('Permitir nova edição'), false);
        const sortedList = renderToStaticMarkup(React.createElement(OrderDetailsModal, {
            ...base, userRole: 'admin', order: { ...base.order, items: [
                { id: 1, size: 'GG', player_number: '27' },
                { id: 2, size: 'PP', player_number: '10' },
                { id: 3, size: 'P', player_number: '9' }
            ] }
        }));
        assert.deepEqual([...sortedList.matchAll(/<span>#(\d+)<\/span>/g)].map(match => match[1]), ['01', '02', '03']);
        assert.ok(sortedList.indexOf('Nº 10') < sortedList.indexOf('Nº 9'));
        assert.ok(sortedList.indexOf('Nº 9') < sortedList.indexOf('Nº 27'));
        const { appConfig } = await vite.ssrLoadModule('/src/config/appConfig.js');
        for (const [mode,role,access,status,show] of [
            ['disabled','admin',true,'Ativo',false], ['history','admin',true,'Ativo',false],
            ['enabled','admin',false,'Ativo',false], ['enabled','gerente',true,'Ativo',false],
            ['enabled','admin',true,'Cancelado',false], ['enabled','admin',true,'Ativo',true]
        ]) {
            appConfig.fiscalMode = mode;
            appConfig.subscription = { modules:{ finance_transactions:access } };
            const modal = React.createElement(OrderDetailsModal,{ ...base, userRole:role, order:{ ...base.order, status } });
            const markup = renderToStaticMarkup(show ? React.createElement(MemoryRouter,null,modal) : modal);
            assert.equal(markup.includes('Notas fiscais'),show);
        }
    } finally { await vite.close(); }
});
