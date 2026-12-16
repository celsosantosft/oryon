import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

import { appConfig } from './config/appConfig';
import { useAuth } from './context/AuthContext';
import ModuleGate from './components/ModuleGate';
import { homeDestination, canVisit } from './utils/moduleAccess';

const Layout = lazy(() => import('./components/Layout'));
const Login = lazy(() => import('./pages/Login'));
const Platform = lazy(() => import('./pages/Platform'));
const Users = lazy(() => import('./pages/Users'));
const MyPlan = lazy(() => import('./pages/MyPlan'));
const Orders = lazy(() => import('./pages/Orders'));
const Quotes = lazy(() => import('./pages/Quotes'));
const Reports = lazy(() => import('./pages/Reports'));
const Support = lazy(() => import('./pages/Support'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const WeeklyDeliveries = lazy(() => import('./pages/WeeklyDeliveries'));
const Products = lazy(() => import('./pages/Products'));
const Clients = lazy(() => import('./pages/Clients'));
const Fiscal = lazy(() => import('./pages/Fiscal'));
const ProductionDashboard = lazy(() => import('./pages/ProductionDashboard'));
const DesignDashboard = lazy(() => import('./pages/DesignDashboard'));
const DesignSystem = lazy(() => import('./pages/DesignSystem'));
const CutterDashboard = lazy(() => import('./pages/CutterDashboard'));
const Goals = lazy(() => import('./pages/Goals'));
const FinanceDashboard = lazy(() => import('./pages/FinanceDashboard'));
const FinanceTransactions = lazy(() => import('./pages/FinanceTransactions'));
const FinanceExpenseReport = lazy(() => import('./pages/FinanceExpenseReport'));
const FinanceSettings = lazy(() => import('./pages/FinanceSettings'));
const FinanceMarketing = lazy(() => import('./pages/FinanceMarketing'));
const FinancePageLayout = lazy(() => import('./components/FinancePageLayout'));
const WhatsappDashboard = lazy(() => import('./pages/WhatsappDashboard'));
const ClientPortal = lazy(() => import('./pages/ClientPortal'));
const PortalHome = lazy(() => import('./pages/PortalHome'));

const getRouteFallbackStyle = () => {
    const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
    const useDarkShell = pathname === '/login' || pathname.startsWith('/portal');

    return {
        minHeight: '100vh',
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: useDarkShell ? 'linear-gradient(135deg, #091A2D 0%, #0D1F33 100%)' : 'var(--dark-subtle, #f8fafc)',
        color: useDarkShell ? 'var(--dark-muted, #e2e8f0)' : 'var(--dark-ink, #1e293b)',
        fontWeight: 700
    };
};

const RouteFallback = () => (
    <div style={getRouteFallbackStyle()}>
        Carregando...
    </div>
);

const ProtectedRoute = ({ children }) => {
    const { token, loading } = useAuth();
    if (loading) return null; 
    if (!token) return <Navigate to="/login" replace />;
    return children;
};

const SmartHomeRoute = ({ preview = false }) => {
    const { user } = useAuth();
    if (!user) return <Navigate to="/login" replace />;
    const destination = homeDestination(user.role);
    if (destination) return <Navigate to={destination} replace />;
    return <Dashboard preview={preview} />;
};

const CutterRoute = ({ children }) => {
    const { user } = useAuth();
    const allowedRoles = ['admin', 'gerente', 'gerente_producao', 'gerente_operacoes', 'corte'];
    const role = String(user?.role || '').toLowerCase();

    if (!allowedRoles.includes(role)) return <Navigate to="/" replace />;
    return children;
};

function App() {
    return (
        <Suspense fallback={<RouteFallback />}>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/platform" element={<Platform />} />

                <Route path="/portal" element={<ModuleGate><PortalHome modern /></ModuleGate>} />
                <Route path="/portal/:code" element={<ModuleGate><ClientPortal modern /></ModuleGate>} />
                <Route path="/portal-preview" element={<ModuleGate><PortalHome preview /></ModuleGate>} />
                <Route path="/portal-preview/:code" element={<ModuleGate><ClientPortal preview /></ModuleGate>} />

                <Route path="/whatsapp" element={
                    <ProtectedRoute>
                        <ModuleGate><WhatsappDashboard /></ModuleGate>
                    </ProtectedRoute>
                } />

                <Route path="/*" element={
                    <ProtectedRoute>
                        <Layout>
                            <ModuleGate>
                            <Routes>
                                <Route path="/" element={<SmartHomeRoute />} />
                                <Route path="/visao" element={<SmartHomeRoute preview />} />
                                
                                <Route path="/users" element={<Users />} />
                                <Route path="/suporte" element={<Support />} />
                                <Route path="/meu-plano" element={<MyPlan />} />
                                <Route path="/orders" element={<Orders />} />
                                <Route path="/orders-preview" element={<Orders key="preview" preview />} />
                                <Route path="/quotes" element={<Quotes />} /> 
                                <Route path="/quotes-preview" element={<Quotes key="preview" preview />} />
                                <Route path="/reports" element={<Reports />} />
                                <Route path="/deliveries" element={<WeeklyDeliveries />} />
                                <Route path="/products" element={<Products />} /> 
                                <Route path="/clients" element={<Clients />} />
                                <Route path="/fiscal" element={appConfig.fiscalMode === "disabled" || !canVisit("/fiscal") ? <Navigate to="/" replace /> : <Fiscal />} />
                                <Route path="/design" element={<DesignDashboard />} />
                                <Route path="/design-system" element={<DesignSystem />} />
                                <Route path="/production" element={<ProductionDashboard />} />
                                <Route path="/corte" element={
                                    <CutterRoute>
                                        <CutterDashboard modern />
                                    </CutterRoute>
                                } />
                                <Route path="/corte-preview" element={
                                    <CutterRoute>
                                        <CutterDashboard preview />
                                    </CutterRoute>
                                } />

                                <Route path="/finance/dashboard" element={<FinanceDashboard />} />
                                <Route path="/finance/transactions" element={<FinanceTransactions />} />
                                <Route path="/finance/expenses" element={<FinanceExpenseReport />} />
                                <Route path="/finance/settings" element={<FinanceSettings />} />
                                <Route path="/finance/marketing" element={<FinanceMarketing />} />

                                <Route path="/finance/preview" element={<FinancePageLayout />}>
                                    <Route index element={<Navigate to="dashboard" replace />} />
                                    <Route path="dashboard" element={<FinanceDashboard />} />
                                    <Route path="transactions" element={<FinanceTransactions />} />
                                    <Route path="expenses" element={<FinanceExpenseReport />} />
                                    <Route path="settings" element={<FinanceSettings />} />
                                    <Route path="marketing" element={<FinanceMarketing />} />
                                    <Route path="goals" element={<Goals />} />
                                </Route>
                                
                                <Route path="/goals" element={<Navigate to="/finance/goals" replace />} />
                                <Route path="/finance/goals" element={<Goals />} />
                                
                                <Route path="/finance" element={<Navigate to="/finance/dashboard" replace />} />

                                <Route path="*" element={<h1 style={{ textAlign: 'center', marginTop: '50px', color: 'var(--dark-muted, #64748B)' }}>404 | Módulo não encontrado</h1>} />
                            </Routes>
                            </ModuleGate>
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </Suspense>
    );
}

export default App;
