const express = require('express');
const cors = require('cors');
const path = require('path');
require('./config/env').loadEnv();
const { appConfig } = require('./config/appConfig');
const { appPaths } = require('./config/paths');
const { applyHttpSecurity } = require('./middlewares/security');

// Inicializa o Banco de Dados
require('./database');

const app = express();
const PORT = appConfig.port;
const corsOrigin = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim()).filter(Boolean)
    : '*';

if (process.env.NODE_ENV === 'production' && corsOrigin === '*') {
    throw new Error('CORS_ORIGIN é obrigatório em produção.');
}

// --- CONFIGURA��O B�SICA ---
applyHttpSecurity(app);
const platformRouter = require('./platform').installPlatform(app, appPaths.dataDir);
app.use(cors({
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.use(express.json());
require('./platform/mercadoPago').installMercadoPago(app);
if (platformRouter) app.use('/api/platform', platformRouter);
if (platformRouter) app.use('/api/platform-assets', platformRouter.publicAssets);
const { fiscalAccess } = require('./services/fiscalAccess');
app.get(['/api/public-config', '/api/public/branding'], async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    const { readRuntimeProfile } = require('./platform/profile');
    const profile = readRuntimeProfile();
    const fiscalMode = await fiscalAccess(require('./database'), appConfig.tenantKey, profile);
    res.json(process.env.APP_PROFILE_PATH ? {
        ...profile, fiscalMode, orderPrefix: appConfig.orderPrefix,
        logoUrl: profile.logoUrl || '', logoSmallUrl: profile.logoUrl || '',
        logoMediumUrl: profile.logoUrl || '', logoWhiteUrl: profile.logoDarkUrl || profile.logoUrl || '', printLogoUrl: profile.logoUrl || ''
    } : { fiscalMode });
});
app.use((req, res, next) => {
    if (require('./platform/profile').readRuntimeProfile().accessStatus === 'suspended') return res.status(403).json({ code: 'ACCOUNT_SUSPENDED', message: 'Acesso temporariamente suspenso. Entre em contato para regularizar sua mensalidade.' });
    next();
});
if (process.env.APP_MANAGED_TENANT === '1') {
    app.use('/api/platform', (_req, res) => res.status(404).json({ message: 'Não encontrado.' }));
    process.on('disconnect', () => process.exit());
}
app.use('/api/uploads', express.static(appPaths.uploadsDir));
require('./platform/subscription').installSubscription(app);
app.use('/api/support', require('./middlewares/auth').authenticateToken, require('./platform/support').supportRouter());
app.use(require('./platform/moduleAccess').moduleAccess());

// --- IMPORTA��O DAS GAVETAS (ROTAS) ---
const usersRoutes = require('./routes/users');
const clientsRoutes = require('./routes/clients');
const productsRoutes = require('./routes/products');
const quotesRoutes = require('./routes/quotes');
const ordersRoutes = require('./routes/orders');
const { router: reverterPedidoParaOrcamentoRoutes } = require('./routes/reverterPedidoParaOrcamento');
const financeRoutes = require('./routes/finance'); // ?? C�rebro Financeiro importado
const corteRoutes = require('./routes/corte');
const calendarRoutes = require('./routes/calendar');
let whatsappRoutes = null;

try {
    if (process.env.APP_MANAGED_TENANT !== '1') whatsappRoutes = require('./routes/whatsapp');
} catch (error) {
    console.warn('Módulo WhatsApp não carregado. Verifique routes/whatsapp.js e rode npm install no server.', error.message);
}

// --- LIGA��O DAS ROTAS NO MOTOR (COM O /API OFICIAL) ---
app.use('/api', usersRoutes);
app.use('/api', clientsRoutes);
app.use('/api', productsRoutes);
app.use('/api', quotesRoutes);
app.use('/api', ordersRoutes);
app.use('/api', reverterPedidoParaOrcamentoRoutes);
app.use('/api', financeRoutes); // ?? M�dulo Financeiro ativado no motor!
app.use('/api', corteRoutes);
app.use('/api', calendarRoutes);
app.use('/api', require('./routes/fiscal').createFiscalRouter({
    access: () => fiscalAccess(require('./database'), appConfig.tenantKey),
    db: require('./database'),
    ...require('./middlewares/auth'),
    tenantKey: appConfig.tenantKey,
    encryptionKey: require('./services/calendarCredentials').resolveCalendarEncryptionKey
}));
if (whatsappRoutes) {
    app.use('/api', whatsappRoutes);
}

require('./services/orderCalendarSync').start();

// --- START SERVER ---
require('./services/metaPurchaseSync').start().then(() => {
    const server = app.listen(PORT, process.env.APP_BIND_HOST || '0.0.0.0', () => {
    if (process.send) process.send({ type: 'ready', port: server.address().port });
    console.log(`?? Servidor ERP escutando na rede local (Wi-Fi) na porta ${PORT}`);
    });
}).catch(() => {
    console.error('Não foi possível preparar o registro de compras Meta. Servidor não iniciado.');
    process.exitCode = 1;
});
