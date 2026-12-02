import test from 'node:test';
import assert from 'node:assert/strict';
import { appConfig } from '../config/appConfig.js';
import { hasModule, canVisit, moduleForPath, availableModules, homeDestination } from './moduleAccess.js';

test('empresas sem configuração mantêm acesso; mapas explícitos bloqueiam módulos ausentes', () => {
    const previous = appConfig.subscription;
    try {
        appConfig.subscription = null;
        assert.equal(hasModule('orders'), true);
        appConfig.subscription = { modules: { orders: true, finance_goals: true } };
        assert.equal(canVisit('/orders-preview'), true);
        assert.equal(canVisit('/quotes-preview'), false);
        assert.equal(canVisit('/finance/settings'), false);
        assert.equal(canVisit('/goals'), true);
        assert.equal(canVisit('/portal-preview/ABC'), false);
        assert.equal(canVisit('/platform'), true); // separate owner authentication
        assert.deepEqual(availableModules('admin').map(module => module.id), ['orders', 'finance_goals']);
        assert.deepEqual(availableModules('corte'), []);
    } finally { appConfig.subscription = previous; }
});

test('rotas oficiais e prévias apontam para o mesmo recurso', () => {
    for (const [path, module] of [['/visao', 'dashboard'], ['/corte-preview', 'cutting'], ['/portal-preview/ABC', 'portal'], ['/finance', 'finance_dashboard'], ['/ORDERS/', 'orders']]) assert.equal(moduleForPath(path), module);
});

test('o cargo usa o painel quando sua tela habitual está bloqueada e o painel está permitido', () => {
    const previous = appConfig.subscription;
    try {
        appConfig.subscription = { modules: { dashboard: true, production: false } };
        assert.equal(homeDestination('gerente_producao'), undefined);
        assert.equal(homeDestination('designer'), '/design'); // this role has no dashboard permission
        appConfig.subscription = { modules: { production: true } };
        assert.equal(homeDestination('gerente_producao'), '/production');
        assert.equal(homeDestination('admin'), undefined);
    } finally { appConfig.subscription = previous; }
});
