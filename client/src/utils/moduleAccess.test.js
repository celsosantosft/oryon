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

test('notas fiscais seguem o acesso às contas financeiras sem liberar módulos bloqueados', () => {
    const previous = appConfig.subscription;
    try {
        assert.equal(moduleForPath('/fiscal'), 'finance_transactions');
        assert.equal(moduleForPath('/fiscal/configuracao'), 'finance_transactions');
        appConfig.subscription = { modules: { finance_transactions: true } };
        assert.equal(canVisit('/fiscal'), true);
        appConfig.subscription = { modules: { finance_dashboard: true, finance_transactions: false } };
        assert.equal(canVisit('/fiscal'), false);
    } finally { appConfig.subscription = previous; }
});

test('controle do proprietário libera apenas notas fiscais e preserva o restante do plano', () => {
    const {subscription, fiscalMode, fiscalControl} = appConfig;
    try {
        appConfig.subscription = { modules:{ finance_transactions:false } };
        appConfig.fiscalControl = 'owner';
        for (const mode of ['enabled','history','disabled']) {
            appConfig.fiscalMode = mode;
            assert.equal(canVisit('/fiscal'),mode !== 'disabled');
            assert.equal(canVisit('/finance/transactions'),false);
        }
    } finally { Object.assign(appConfig,{subscription,fiscalMode,fiscalControl}); }
});
