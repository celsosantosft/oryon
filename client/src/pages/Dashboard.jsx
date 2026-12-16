import { formatMoney } from '../utils/format';
import { productBarPercent } from '../utils/dashboard';
import { PageHeader, KpiCard, Card, SectionHeader, IconButton, Button, EmptyState, Skeleton, MobileHeaderAction } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/useTheme';
import { Link, useNavigate } from 'react-router-dom';
import { availableModules } from '../utils/moduleAccess';
import { NotificationBell } from '../components/NotificationBell';
import DeliveryCalendar from './DeliveryCalendar';
import './Dashboard.css';

const STAGES = [
    { title: 'Criação de Arte', status: 'Criação de Arte', color: 'var(--theme-artCreation, #0284C7)' },
    { title: 'Arte Aprovada', status: 'Arte Aprovada/Liberada', color: 'var(--theme-artApproved, #2563EB)' },
    { title: 'Corte', status: 'Corte Iniciado', color: 'var(--theme-cutting, #D97706)' },
    { title: 'Estampa / Sublim.', status: 'Impressão/Estampa Iniciada', color: 'var(--theme-printing, #DC2626)' },
    { title: 'Costura', status: 'Costura Iniciada', color: 'var(--theme-sewing, #7C3AED)' },
    { title: 'Controle Qualidade', status: 'Controle de Qualidade', color: 'var(--theme-quality, #16A34A)' },
    { title: 'Pronto p/ Envio', status: 'Pronto para Envio', color: 'var(--theme-ready, #059669)' },
];

const getRelativeLabel = dateString => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    const targetDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((targetDate - today) / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Hoje';
    if (diffDays === 1) return 'Amanhã';
    if (diffDays === -1) return 'Ontem';
    const weekDay = targetDate.toLocaleDateString('pt-BR', { weekday: 'long' });
    return weekDay.charAt(0).toUpperCase() + weekDay.slice(1);
};

const formatDate = dateString => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    const date = parts.length === 3 ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12)) : new Date(dateString);
    return date.toLocaleDateString('pt-BR');
};

const Dashboard = ({ preview = false }) => {
    const { token, API_BASE_URL, user } = useAuth();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [amountsHidden, setAmountsHidden] = useState(() => {
        try { return localStorage.getItem('oryon.dashboard.privacy') === 'true'; } catch { return false; }
    });
    const paths = availableModules(user?.role).map(module => module.path);
    const { theme, toggleTheme } = useTheme();
    const darkTheme = theme === 'dark';
    // Weekly deliveries open their own page when the role can access it; otherwise keep the orders fallback.
    const deliveriesPath = paths.includes('/deliveries') ? '/deliveries' : '/orders';

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${API_BASE_URL}/api/dashboard/summary`, {
            headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        }).then(({ data: summary }) => {
            if (!controller.signal.aborted) setData(summary);
        }).catch(requestError => {
            if (controller.signal.aborted) return;
            console.error('Erro dashboard:', requestError);
            setError(true);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [API_BASE_URL, token, attempt]);

    const togglePrivacy = () => {
        setAmountsHidden(hidden => {
            const next = !hidden;
            try { localStorage.setItem('oryon.dashboard.privacy', String(next)); } catch { /* Preference is optional. */ }
            return next;
        });
    };
    const header = <PageHeader title="Painel de Controle" mobileTitle="Painel" description="Visão geral das operações" icon={<Icons.Dashboard />}
        actions={<div className="overview-actions" role="group" aria-label="Ações do painel">
            <NotificationBell />
            <MobileHeaderAction iconOnly ariaLabel={darkTheme ? 'Ativar modo claro' : 'Ativar modo escuro'}>
                <IconButton className="overview-theme-toggle" label={darkTheme ? 'Ativar modo claro' : 'Ativar modo escuro'}
                    icon={darkTheme ? <Icons.Sun /> : <Icons.Moon />} variant="outline" aria-pressed={darkTheme} onClick={toggleTheme} />
            </MobileHeaderAction>
            {paths.includes('/quotes') && <Link className="ds-button ds-button--outline" to="/quotes" state={{ createQuote: true }}><Icons.Quote />Orçamento</Link>}
            {paths.includes('/orders') && <Link className="ds-button ds-button--primary" to="/orders" state={{ createOrder: true }}><Icons.Add />Novo Pedido</Link>}
        </div>} />;

    if (error) return <div className="overview-dashboard">{header}<Card><EmptyState title="Não foi possível carregar o painel"
        description="Verifique sua conexão e tente novamente." action={<Button variant="outline" onClick={() => {
            setError(false); setLoading(true); setAttempt(value => value + 1);
        }}>Tentar novamente</Button>} /></Card></div>;
    if (loading || !data) return <div className="overview-dashboard">{header}<Skeleton label="Carregando indicadores do painel" /></div>;

    const maxProductCount = Math.max(1, ...data.productCounts.map(({ count }) => count));
    const money = value => amountsHidden ? 'R$ •••••' : formatMoney(value);

    return <div className={`overview-dashboard${preview ? ' dashboard-preview-content' : ''}`}>
        {header}
        <div className="overview-summary-bar">
            <span className="overview-summary-title">Resumo geral</span>
            <Button variant="ghost" className="overview-privacy-toggle" icon={amountsHidden ? <Icons.Eye /> : <Icons.EyeOff />}
                aria-pressed={amountsHidden} onClick={togglePrivacy}>{amountsHidden ? 'Mostrar valores' : 'Ocultar valores'}</Button>
        </div>
        <div className="overview-kpis">
            <KpiCard label="Total dos Pedidos" value={money(data.totals.active_value || 0)} icon={<Icons.Money />} iconColor="var(--dark-link, var(--brand-link, #3B82F6))" />
            <KpiCard label="Falta Receber" value={money(Math.max(0, (data.totals.active_value || 0) - (data.totals.active_paid || 0)))} icon={<Icons.Alert />} iconColor="var(--theme-danger, #EF4444)" />
            <KpiCard label="Em Produção" value={data.totals.active_count || 0} icon={<Icons.Box />} iconColor="var(--theme-warning, #F59E0B)" />
            <KpiCard label="Pedidos Concluídos" value={data.totals.completed_count || 0} icon={<Icons.Check />} iconColor="var(--theme-success, #10B981)" />
        </div>
        <Card as="section" className="overview-card overview-flow" aria-label="Fluxo de Produção">
            <SectionHeader title="Fluxo de Produção" description="Pedidos em cada etapa da operação"
                actions={<span className="overview-flow-hint" aria-hidden="true">Deslize <Icons.ArrowRight /></span>} />
            <div className="overview-flow-wrap">
                <div className="overview-flow-track" role="region" aria-label="Etapas de produção" tabIndex={0}>
                <div className="overview-stages">
                    {STAGES.map(stage => {
                        const count = data.statusCounts.find(item => item.status === stage.status)?.count || 0;
                        return <button key={stage.status} type="button" disabled={count === 0}
                            className={`overview-stage${count === 0 ? ' is-empty' : ''}`} style={{ '--stage-color': stage.color }}
                            onClick={() => navigate('/orders', { state: { filterBy: stage.status } })}
                            aria-label={`${stage.title}: ${count} ${count === 1 ? 'pedido' : 'pedidos'}`}>
                            <span className="overview-stage-ring">{count}</span><span className="overview-stage-label">{stage.title}</span>
                        </button>;
                    })}
                </div>
                </div>
            </div>
        </Card>
        <div className="overview-content-grid">
            <div className="overview-production-column">
                <Card as="section" className="overview-card overview-products">
                    <SectionHeader title="Produtos em Produção" description="Distribuição dos itens em andamento" />
                    {data.productCounts.length === 0 ? <div className="overview-empty"><span className="overview-empty-icon"><Icons.Box size={20} /></span>
                        <strong>Nenhum produto em produção</strong><p>Os itens aparecerão aqui conforme os pedidos avançarem.</p></div>
                        : <div className="overview-products-list">{data.productCounts.map((item, index) => <div className="overview-product" key={`${item.product_type}-${index}`}>
                            <span className="overview-product-name" title={item.product_type}>{item.product_type}</span>
                            <div className="overview-product-track" role="meter" aria-label={item.product_type} aria-valuemin={0} aria-valuemax={maxProductCount} aria-valuenow={item.count}>
                                <span style={{ width: `${productBarPercent(item.count, maxProductCount)}%` }} />
                            </div>
                            <strong className="overview-product-count">{item.count}</strong>
                        </div>)}</div>}
                </Card>
                <DeliveryCalendar apiBaseUrl={API_BASE_URL} token={token} />
            </div>
            <div className="overview-alerts">
                {data.overdueList && <AlertCard title="Pedidos Atrasados" tone="danger" icon={<Icons.Alert />} orders={data.overdueList}
                    emptyTitle="Nenhum pedido atrasado" emptyDescription="Os pedidos estão dentro do prazo de entrega." />}
                <AlertCard title="Entregas da Semana" tone="warning" icon={<Icons.Clock />} orders={data.upcomingList || []}
                    to={deliveriesPath} linkLabel={deliveriesPath === '/deliveries' ? 'Ver entregas da semana' : 'Ver pedidos'}
                    emptyTitle="Nenhuma entrega nesta semana" emptyDescription={deliveriesPath === '/deliveries' ? 'Confira os próximos prazos em Entregas da Semana.' : 'Confira os próximos prazos na lista de pedidos.'} />
            </div>
        </div>
    </div>;
};

const AlertCard = ({ title, tone, icon, orders, emptyTitle, emptyDescription, to = '/orders', linkLabel }) => <Card as="section" className={`overview-card overview-alert overview-alert--${tone}`}>
    <header className="overview-alert-header"><span className="overview-alert-icon" aria-hidden="true">{icon}</span><h2>{title}</h2></header>
    {orders.length === 0 ? <div className="overview-empty"><span className="overview-empty-icon" aria-hidden="true">{tone === 'danger' ? <Icons.Check size={20} /> : <Icons.Truck size={20} />}</span>
        <strong>{emptyTitle}</strong><p>{emptyDescription}</p></div>
        : <div className="overview-alert-list">{orders.map((order, index) => <Link key={`${order.tracking_code}-${index}`} to={to} className="overview-order">
            <div className="overview-order-client"><strong>{order.tracking_code}</strong><span>{order.client_name}</span></div>
            <div className="overview-order-date"><strong>{formatDate(order.delivery_date)}</strong><span>{tone === 'danger' ? 'Vencido' : getRelativeLabel(order.delivery_date)}</span></div>
        </Link>)}</div>}
    <Link to={to} className="overview-card-link">{linkLabel || (tone === 'danger' ? 'Visualizar todos' : 'Ver pedidos')}<Icons.ArrowRight /></Link>
</Card>;

export default Dashboard;
