import { formatMoney, pluralize } from '../utils/format';
import { productDistribution, productionPlan, validDailyCapacity } from '../utils/dashboard';
import { PageHeader, KpiCard, Card, SectionHeader, IconButton, Button, EmptyState, Skeleton, Input, ProgressBar } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { lazy, Suspense, useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';
import { availableModules } from '../utils/moduleAccess';
import './Dashboard.css';
const DashboardFinance = lazy(() => import('./DashboardFinance'));

const STAGES = [
    { title: 'Criação de Arte', status: 'Criação de Arte' },
    { title: 'Arte Aprovada', status: 'Arte Aprovada/Liberada' },
    { title: 'Corte', status: 'Corte Iniciado' },
    { title: 'Estampa / Sublim.', status: 'Impressão/Estampa Iniciada' },
    { title: 'Costura', status: 'Costura Iniciada' },
    { title: 'Controle Qualidade', status: 'Controle de Qualidade' },
    { title: 'Pronto p/ Envio', status: 'Pronto para Envio' },
];
const percentageFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumSignificantDigits: 3 });

const getRelativeLabel = (dateString, todayKey) => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    const targetDate = new Date(parts[0], parts[1] - 1, parts[2]);
    const today = todayKey ? new Date(`${todayKey}T00:00:00`) : new Date();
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
    const capacityKey = `oryon.dashboard.capacity.${user?.id}`;
    const [capacity, setCapacity] = useState(() => {
        try { return localStorage.getItem(capacityKey) || ''; } catch { return ''; }
    });
    const [capacityNotice, setCapacityNotice] = useState('');

    useEffect(() => {
        const controller = new AbortController();
        let inFlight = false;
        const refresh = () => {
            if (inFlight || document.hidden) return;
            inFlight = true;
            axios.get(`${API_BASE_URL}/api/dashboard/summary`, {
                headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, timeout: 15000,
            }).then(({ data: summary }) => {
                if (!controller.signal.aborted) { setData(summary); setError(false); }
            }).catch(requestError => {
                if (controller.signal.aborted) return;
                console.error('Erro dashboard:', requestError);
                setError(true);
            }).finally(() => {
                if (!controller.signal.aborted) setLoading(false);
                inFlight = false;
            });
        };
        refresh();
        const timer = window.setInterval(refresh, 60000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            controller.abort(); window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [API_BASE_URL, token, attempt]);

    const togglePrivacy = () => {
        setAmountsHidden(hidden => {
            const next = !hidden;
            try { localStorage.setItem('oryon.dashboard.privacy', String(next)); } catch { /* Preference is optional. */ }
            return next;
        });
    };
    const header = <PageHeader title="Painel de Controle" description="Visão geral das operações" icon={<Icons.Dashboard />}
        actions={<div className="overview-actions" role="group" aria-label="Ações do painel">
            <span className="overview-period" title="Pedidos ativos sem filtro de data; concluídos no mês atual"><Icons.Calendar />Operação atual</span>
            <IconButton label="Atualizar painel" icon={<Icons.Refresh />} variant="outline" onClick={() => setAttempt(value => value + 1)} />
            <IconButton label={amountsHidden ? 'Mostrar valores monetários' : 'Ocultar valores monetários'}
                icon={amountsHidden ? <Icons.EyeOff /> : <Icons.Eye />} variant="outline" aria-pressed={amountsHidden} onClick={togglePrivacy} />
            {paths.includes('/quotes') && <Link className="ds-button ds-button--outline" to="/quotes" state={{ createQuote: true }}><Icons.Quote />Orçamento</Link>}
            {paths.includes('/orders') && <Link className="ds-button ds-button--primary" to="/orders" state={{ createOrder: true }}><Icons.Add />Novo Pedido</Link>}
        </div>} />;

    if (error && !data) return <div className="overview-dashboard">{header}<Card><EmptyState title="Não foi possível carregar o painel"
        description="Verifique sua conexão e tente novamente." action={<Button variant="outline" onClick={() => {
            setError(false); setLoading(true); setAttempt(value => value + 1);
        }}>Tentar novamente</Button>} /></Card></div>;
    if (loading || !data) return <div className="overview-dashboard" aria-busy="true">{header}
        <div className="overview-kpis overview-loading"><Skeleton label="Carregando indicadores do painel" />
            <div aria-hidden="true"><Skeleton /></div><div aria-hidden="true"><Skeleton /></div><div aria-hidden="true"><Skeleton /></div></div>
        <div className="overview-loading-flow"><Skeleton label="Carregando fluxo de produção" /></div>
    </div>;

    const { totalPieces, products } = productDistribution(data.productCounts);
    const production = data.production;
    const today = data.today || new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
    const plan = production ? productionPlan(production.orders, capacity, today) : null;
    const canViewOrders = paths.includes('/orders');
    const otherStages = (production?.stages || data.statusCounts).filter(stage => !STAGES.some(known => known.status === stage.status));
    const largestStage = plan?.gradesComplete ? production.stages.filter(stage => stage.status !== 'Pronto para Envio')
        .reduce((largest, stage) => stage.pieces > (largest?.pieces || 0) ? stage : largest, null) : null;
    const productionById = new Map(production?.orders.map(order => [order.id, order]));
    const enrichOrders = orders => orders.map(order => ({ ...order, ...productionById.get(order.id) }));
    const money = value => amountsHidden ? 'R$ •••••' : formatMoney(value);

    return <div className={`overview-dashboard${preview ? ' dashboard-preview-content' : ''}`}>
        {header}
        {error && <p role="alert" className="overview-refresh-error">Não foi possível atualizar. Os dados abaixo são da última consulta. Use “Atualizar painel” para tentar novamente.</p>}
        <div className="overview-kpis">
            <KpiCard label="Total dos Pedidos" value={money(data.totals.active_value || 0)} detail="Pedidos ativos" icon={<Icons.Money />} iconColor="var(--oryon-accent)" />
            <KpiCard label="Falta Receber" value={money(Math.max(0, (data.totals.active_value || 0) - (data.totals.active_paid || 0)))} detail="Saldo dos pedidos ativos" icon={<Icons.Finance />} iconColor="var(--oryon-accent)" />
            <KpiCard label="Em Produção" value={data.totals.active_count || 0} detail="Pedidos ativos em todas as etapas" icon={<Icons.Box />} iconColor="var(--oryon-accent)" />
            <KpiCard label="Pedidos Concluídos" value={data.totals.completed_count || 0} detail="Concluídos neste mês" icon={<Icons.Check />} iconColor="var(--oryon-success)" />
        </div>
        <Card as="section" className="overview-card overview-flow" aria-label="Fluxo de Produção">
            <SectionHeader title="Fluxo de Produção" description="Pedidos e peças por etapa · atualização a cada minuto" />
            <div className="overview-flow-track" role="region" aria-label="Etapas de produção" tabIndex={0}>
                <div className="overview-stages">
                    {STAGES.map(stage => {
                        const stats = production?.stages.find(item => item.status === stage.status);
                        const count = production ? stats?.count || 0 : data.statusCounts.find(item => item.status === stage.status)?.count || 0;
                        const overdue = production?.orders.filter(order => order.status === stage.status && order.delivery_date && order.delivery_date < today).length || 0;
                        const risks = production?.orders.filter(order => order.status === stage.status && plan.riskIds.includes(order.id)).length || 0;
                        return <button key={stage.status} type="button" disabled={count === 0 || !canViewOrders}
                            className={`overview-stage${count === 0 ? ' is-empty' : ''}${overdue ? ' has-overdue' : risks ? ' has-risk' : ''}`}
                            onClick={() => navigate('/orders', { state: { filterBy: stage.status } })}
                            aria-label={`${stage.title}: ${count} ${count === 1 ? 'pedido' : 'pedidos'}${stats ? `, ${stats.pieces} peças${stats.missing_grades ? ', grades incompletas' : ''}` : ''}${overdue ? `, ${overdue} atrasados` : risks ? `, ${risks} em risco` : ''}`}>
                            <span className="overview-stage-ring">{count}</span><span className="overview-stage-label">{stage.title}</span>
                            {stats && <span className="overview-stage-meta">{stats.pieces.toLocaleString('pt-BR')} peças{stats.missing_grades > 0 ? ' + grades ausentes' : ''}</span>}
                            {overdue > 0 ? <span className="overview-stage-alert">{overdue} atrasado(s)</span> : risks > 0 ? <span className="overview-stage-alert">{risks} em risco</span> : null}
                            {largestStage?.status === stage.status && <span className="overview-stage-meta">Maior fila</span>}
                        </button>;
                    })}
                </div>
            </div>
            {otherStages.length > 0 && <div className="overview-other-stages">
                <p>Outras etapas registradas também compõem os totais:</p>
                {otherStages.map(stage => canViewOrders ? <Button key={stage.status} variant="outline"
                    onClick={() => navigate('/orders', { state: { filterBy: stage.status } })}>
                    {stage.status}: {pluralize(stage.count, 'pedido')}{stage.pieces !== undefined && ` · ${pluralize(stage.pieces, 'peça')}`}
                </Button> : <span key={stage.status}>{stage.status}: {pluralize(stage.count, 'pedido')}</span>)}
            </div>}
        </Card>
        {plan && <Card as="section" className="overview-card overview-planning">
            <SectionHeader title="Planejamento da carga" description="Referência por prazo, com início hoje e capacidade constante em dias corridos." />
            <div className="overview-plan-grid">
                <div><strong>{plan.workload.toLocaleString('pt-BR')} peças</strong><span>Aguardando conclusão{plan.missingGrades > 0 ? ' · carga parcial' : ''}</span></div>
                <div><strong>{plan.gradesComplete ? percentageFormat.format(plan.readyPercent / 100) : 'Indisponível'}</strong><span>Peças prontas para envio</span>
                    {plan.gradesComplete && <ProgressBar value={plan.readyPercent} label="Participação das peças prontas para envio na carga ativa" />}</div>
                <div><strong>{plan.workload === 0 && plan.missingGrades === 0 ? 'Sem carga pendente' : plan.completionDate ? formatDate(plan.completionDate) : 'Sem previsão'}</strong><span>{plan.capacityDays !== null ? `${plan.capacityDays} dia(s) de capacidade` : plan.missingGrades > 0 ? 'Há pedidos sem grade completa' : 'Informe a capacidade diária'}</span></div>
            </div>
            <form className="overview-capacity" onSubmit={event => {
                event.preventDefault();
                if (capacity !== '' && !validDailyCapacity(capacity)) { setCapacityNotice('Informe um número inteiro de peças maior que zero.'); return; }
                try {
                    if (capacity === '') localStorage.removeItem(capacityKey); else localStorage.setItem(capacityKey, capacity);
                    setCapacityNotice(capacity === '' ? 'Referência removida deste navegador.' : 'Referência salva neste navegador.');
                } catch { setCapacityNotice('Não foi possível salvar neste navegador. A referência continua válida nesta tela.'); }
            }}>
                <label htmlFor="dashboard-capacity">Capacidade de referência (peças/dia)</label>
                <Input id="dashboard-capacity" type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" inputMode="numeric" value={capacity}
                    aria-describedby="dashboard-capacity-help" onChange={event => { setCapacity(event.target.value); setCapacityNotice(''); }} />
                <Button variant="outline" type="submit">Salvar referência</Button>
                <p id="dashboard-capacity-help">Salva apenas neste navegador e usuário. Estimativa sem feriados, turnos ou capacidade por setor. Não representa um compromisso de entrega.</p>
                {capacityNotice && <p role="status">{capacityNotice}</p>}
            </form>
            {largestStage && <p className="overview-plan-note">Possível gargalo: {STAGES.find(stage => stage.status === largestStage.status)?.title || largestStage.status} concentra a maior fila conhecida ({largestStage.pieces.toLocaleString('pt-BR')} peças). Confirme a capacidade do setor.</p>}
            <p className="overview-plan-note">Produção diária por peça: indisponível sem apontamentos individuais de produção.</p>
        </Card>}
        <div className="overview-content-grid">
            <Card as="section" className="overview-card overview-products">
                <SectionHeader title="Produtos em Produção" description={`${totalPieces.toLocaleString('pt-BR')} peças nos pedidos ativos`} />
                {data.productCounts.length === 0 ? <div className="overview-empty"><span className="overview-empty-icon"><Icons.Box size={20} /></span>
                    <strong>Nenhum produto em produção</strong><p>Os itens aparecerão aqui conforme os pedidos avançarem.</p></div>
                    : <div className="overview-products-list">{products.map((item, index) => <div className="overview-product" key={`${item.product_type}-${index}`}>
                        {paths.includes('/orders') && item.order_ids?.length > 0 ? <Link className="overview-product-name overview-product-link" to="/orders"
                            state={{ dashboardProduct: { name: item.product_type, orderIds: item.order_ids } }}
                            aria-label={`Ver pedidos de ${item.product_type || 'Produto sem categoria'}`}>{item.product_type || 'Produto sem categoria'}<Icons.ArrowRight /></Link>
                            : <span className="overview-product-name" title={item.product_type}>{item.product_type || 'Produto sem categoria'}</span>}
                        <div className="overview-product-track" role="meter" aria-label={`Participação de ${item.product_type || 'Produto sem categoria'}`}
                            aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.percentage}
                            aria-valuetext={`${item.count.toLocaleString('pt-BR')} peças, ${percentageFormat.format(item.percentage / 100)} do total`}>
                            <span style={{ width: `${item.percentage}%` }} />
                        </div>
                        <strong className="overview-product-count">{item.count.toLocaleString('pt-BR')} <span>· {percentageFormat.format(item.percentage / 100)}</span></strong>
                    </div>)}</div>}
            </Card>
            <div className="overview-alerts">
                {data.overdueList && <AlertCard today={today} canViewOrders={canViewOrders} title="Pedidos Atrasados" tone="danger" icon={<Icons.Alert />} orders={enrichOrders(data.overdueList)}
                    emptyTitle="Nenhum pedido atrasado" emptyDescription="Os pedidos estão dentro do prazo de entrega." />}
                <AlertCard today={today} canViewOrders={canViewOrders} title="Entregas da Semana" tone="warning" icon={<Icons.Clock />} orders={enrichOrders(data.upcomingList || [])}
                    emptyTitle="Nenhuma entrega nesta semana" emptyDescription="Confira os próximos prazos na lista de pedidos." />
                {plan && <AlertCard today={today} canViewOrders={canViewOrders} title="Risco de atraso pela carga" tone="warning" icon={<Icons.Alert />}
                    orders={production.orders.filter(order => plan.riskIds.includes(order.id)).sort((a, b) => a.delivery_date.localeCompare(b.delivery_date))}
                    emptyTitle={plan.completionDate ? 'Nenhum risco identificado na estimativa' : 'Risco não calculado'}
                    emptyDescription={plan.completionDate ? 'Estimativa pela ordem dos prazos e capacidade informada.' : 'Informe a capacidade e complete as grades para estimar.'} />}
            </div>
        </div>
        {paths.includes('/finance/dashboard') && <Suspense fallback={<Skeleton label="Carregando resumo financeiro" />}>
            <DashboardFinance amountsHidden={amountsHidden} refreshKey={attempt} />
        </Suspense>}
    </div>;
};

const AlertCard = ({ title, tone, icon, orders, emptyTitle, emptyDescription, canViewOrders, today }) => {
    const Row = canViewOrders ? Link : 'div';
    return <Card as="section" className={`overview-card overview-alert overview-alert--${tone === 'danger' && orders.length === 0 ? 'success' : tone}`}>
    <header className="overview-alert-header"><span className="overview-alert-icon" aria-hidden="true">{icon}</span><h2>{title}</h2></header>
    {orders.length === 0 ? <div className="overview-empty"><span className="overview-empty-icon" aria-hidden="true">{tone === 'danger' ? <Icons.Check size={20} /> : <Icons.Truck size={20} />}</span>
        <strong>{emptyTitle}</strong><p>{emptyDescription}</p></div>
        : <div className="overview-alert-list">{orders.map((order, index) => {
            const relativeLabel = getRelativeLabel(order.delivery_date, today);
            return <Row key={`${order.tracking_code}-${index}`}
                {...(canViewOrders ? { to: '/orders', state: { openOrder: order.tracking_code } } : {})}
                className={`overview-order${tone !== 'danger' && ['Hoje', 'Amanhã'].includes(relativeLabel) ? ' is-imminent' : ''}`}>
                <div className="overview-order-client"><strong>{order.tracking_code}</strong><span>{order.client_name}</span>
                    <span>{order.pieces === undefined ? 'Peças não disponíveis' : `${order.pieces.toLocaleString('pt-BR')} peças${!order.grade_known ? ' · grade parcial' : ''}`}</span>
                    <span>{order.status}</span></div>
                <div className="overview-order-date"><strong>{formatDate(order.delivery_date)}</strong><span>{tone === 'danger' ? 'Vencido' : relativeLabel}</span></div>
            </Row>;
        })}</div>}
    {canViewOrders && <Link to="/orders" className="overview-card-link">{tone === 'danger' ? 'Visualizar todos' : 'Ver pedidos'}<Icons.ArrowRight /></Link>}
</Card>;
};

export default Dashboard;
