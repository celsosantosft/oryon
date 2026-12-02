import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders the shared header, actionable KPI and outline icon catalog', async () => {
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
    try {
        const { PageHeader, KpiCard } = await vite.ssrLoadModule('/src/components/oryon/ui.jsx');
        const { Icons } = await vite.ssrLoadModule('/src/components/Icons.jsx');
        const header = renderToStaticMarkup(React.createElement(PageHeader, {
            title: 'Produção', description: 'Controle de fluxo operacional', icon: React.createElement(Icons.Kanban),
        }));
        assert.match(header, /<h1>Produção<\/h1>/);
        assert.match(header, /<p>Controle de fluxo operacional<\/p>/);
        const kpi = renderToStaticMarkup(React.createElement(KpiCard, { label: 'Prontos', value: '1 Pedido', onClick() {} }));
        assert.match(kpi, /^<button type="button"/);
        assert.match(kpi, /1 Pedido/);
        for (const [name, Icon] of Object.entries(Icons)) {
            const html = renderToStaticMarkup(React.createElement(Icon));
            for (const attribute of ['viewBox="0 0 24 24"', 'fill="none"', 'stroke="currentColor"', 'stroke-width="1.75"', 'stroke-linecap="round"', 'stroke-linejoin="round"']) {
                assert.ok(html.includes(attribute), `${name}: ${attribute}`);
            }
        }
    } finally {
        await vite.close();
    }
});
