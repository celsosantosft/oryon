import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders the shared header, actionable KPI and both SVG icon families', async () => {
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
    try {
        const { Button, ConfirmDialog, PageHeader, KpiCard, MobileHeaderAction } = await vite.ssrLoadModule('/src/components/oryon/ui.jsx');
        const busyButton = renderToStaticMarkup(React.createElement(Button, { busy: true, busyLabel: 'Salvando…', type: 'submit' }, 'Salvar'));
        assert.match(busyButton, /disabled="" aria-busy="true"/);
        assert.match(busyButton, /ds-button-spinner/);
        assert.match(busyButton, /Salvando…/);
        assert.doesNotMatch(busyButton, /busyLabel=/);
        const confirmation = renderToStaticMarkup(React.createElement(ConfirmDialog, { isOpen: true, busy: true, title: 'Confirmar ação' }));
        assert.match(confirmation, /Processando…/);
        assert.equal((confirmation.match(/disabled=""/g) || []).length, 3, 'fechar, cancelar e confirmar indisponíveis durante o envio');
        const { Icons } = await vite.ssrLoadModule('/src/components/Icons.jsx');
        const header = renderToStaticMarkup(React.createElement(PageHeader, {
            title: 'Produção', description: 'Controle de fluxo operacional', icon: React.createElement(Icons.Kanban),
        }));
        assert.match(header, /<h1>Produção<\/h1>/);
        assert.match(header, /<p>Controle de fluxo operacional<\/p>/);
        // Outside the shell the exact original action remains, with no duplicate mobile control.
        const originalAction = React.createElement('a', { href: '/orders', className: 'original-action' }, 'Novo pedido');
        assert.equal(renderToStaticMarkup(React.createElement(MobileHeaderAction, { ariaLabel: 'Novo pedido' }, originalAction)), renderToStaticMarkup(originalAction));
        const kpi = renderToStaticMarkup(React.createElement(KpiCard, { label: 'Prontos', value: '1 Pedido', onClick() {} }));
        assert.match(kpi, /^<button type="button"/);
        assert.match(kpi, /1 Pedido/);
        for (const [name, Icon] of Object.entries(Icons)) {
            const html = renderToStaticMarkup(React.createElement(Icon));
            const attributes = html.includes('data-icon-family="flaticon-')
                ? ['viewBox="0 0 24 24"', 'fill="currentColor"', 'stroke="none"', 'aria-hidden="true"', '<path d="M']
                : ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'stroke-width="1.75"', 'stroke-linecap="round"', 'stroke-linejoin="round"'];
            for (const attribute of attributes) {
                assert.ok(html.includes(attribute), `${name}: ${attribute}`);
            }
        }
        for (const name of ['Dashboard', 'Design', 'Kanban', 'Cutter', 'Client', 'Quote', 'Box', 'Orders', 'Truck', 'Finance', 'Printer', 'Users', 'Chart', 'Statement', 'Settings', 'Marketing', 'Target', 'PortalLink']) {
            const html = renderToStaticMarkup(React.createElement(Icons[name], { size: 20, style: { color: '#7c3aed' } }));
            assert.match(html, /data-icon-family="flaticon-rr"/);
            assert.match(html, /width="20" height="20"/);
            assert.match(html, /color:#7c3aed/);
        }
    } finally {
        await vite.close();
    }
});
