import { Button, ConfirmDialog, Dropdown, EmptyState, FormField, PageHeader, SearchInput, Select, Skeleton, Tabs, Toast } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect, useLayoutEffect, useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import axios from 'axios';
import Modal from '../components/Modal';
import OrderHistory from '../components/OrderHistory';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/helpers';
import { buildWeeklyDeliveryView, getDeliveryFinancialSummary } from '../utils/weeklyDeliveries';
import GoogleCalendarIntegrationPanel from '../components/GoogleCalendarIntegrationPanel';
import { isCalendarAdministrator } from '../utils/calendarIntegration';
import '../styles/OrdersPreview.css';
import './WeeklyDeliveries.css';

const parseDateSafe = (dateString) => {
    if (!dateString) return null;
    const parts = dateString.split('-');
    if (parts.length === 3) return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    return new Date(dateString);
};

const getRelativeDateText = (dateString) => {
    if (!dateString) return { text: '' };

    const targetDate = parseDateSafe(dateString);
    if (!targetDate || isNaN(targetDate)) return { text: '' };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    const diffTime = targetDate.getTime() - today.getTime();
    const dayDiff = Math.round(diffTime / (1000 * 60 * 60 * 24));

    if (dayDiff < 0) return { text: 'Atrasado', tone: 'danger' };
    if (dayDiff === 0) return { text: 'Hoje', tone: 'danger' };
    if (dayDiff === 1) return { text: 'Amanhã', tone: 'warning' };
    if (dayDiff <= 7) {
        const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        return { text: dayNames[targetDate.getDay()] };
    }
    return { text: '' };
};

const formatDateSafe = (dateString) => {
    const date = parseDateSafe(dateString);
    if (!date || isNaN(date)) return '—';
    const d = date.getDate().toString().padStart(2, '0');
    const m = (date.getMonth() + 1).toString().padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
};

const formatDateTime = (dateString) => { 
    if (!dateString) return '-';
    const date = new Date(dateString);
    return isNaN(date) ? dateString : date.toLocaleString('pt-BR');
};

const getStatusStyle = (s) => { 
    const stylesMap = {
        'Criação de Arte': {bg:'var(--dark-orange-bg, #fff7ed)', color:'var(--dark-orange, #c2410c)', border:'1px solid var(--dark-orange-bg, #ffedd5)'},
        'Arte Aprovada/Liberada': {bg:'var(--dark-sky-bg, #e0f2fe)', color:'var(--dark-sky, #0369a1)', border:'1px solid var(--dark-sky-bg, #bae6fd)'},
        'Corte Iniciado': {bg:'var(--dark-amber-bg, #fef3c7)', color:'var(--dark-amber, #b45309)', border:'1px solid var(--dark-amber-bg, #fde68a)'},
        'Impressão/Estampa Iniciada': {bg:'var(--dark-pink-bg, #fce7f3)', color:'var(--dark-pink, #be185d)', border:'1px solid var(--dark-pink-bg, #fbcfe8)'},
        'Costura Iniciada': {bg:'var(--dark-purple-bg, #f3e8ff)', color:'var(--dark-purple, #7e22ce)', border:'1px solid var(--dark-purple-bg, #d8b4fe)'},
        'Controle de Qualidade': {bg:'var(--dark-teal-bg, #ccfbf1)', color:'var(--dark-teal, #0f766e)', border:'1px solid var(--dark-teal-bg, #99f6e4)'},
        'Pronto para Envio': {bg:'var(--dark-lime-bg, #ecfccb)', color:'var(--dark-lime, #3f6212)', border:'1px solid var(--dark-lime-bg, #d9f99d)'},
        'Entregue/Concluído': {bg:'var(--dark-green-bg, #dcfce7)', color:'var(--dark-green, #15803d)', border:'1px solid var(--dark-green-bg, #86efac)'},
        'Cancelado': {bg:'var(--dark-red-bg, #fee2e2)', color:'var(--dark-red, #991b1b)', border:'1px solid var(--dark-red-bg, #fca5a5)'}
    };
    return stylesMap[s] || {bg:'var(--dark-subtle, #f1f5f9)',color:'var(--dark-muted, #475569)', border:'1px solid var(--dark-border, #e2e8f0)'};
};

// ============================================================================
// --- COMPONENTES SECUNDÁRIOS ---
// ============================================================================
const desktopQuery = '(min-width: 1000px) and (pointer: fine)';
const subscribeToDesktop = listener => {
    const media = window.matchMedia(desktopQuery);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
};
const getDesktopSnapshot = () => window.matchMedia(desktopQuery).matches;
const getMobileSnapshot = () => false;
const stageName = order => order.status || 'Sem etapa informada';
const deadlineGroup = order => {
    const { text } = getRelativeDateText(order.delivery_date);
    if (text === 'Atrasado') return 'late';
    return text === 'Hoje' ? 'today' : 'upcoming';
};

const columnClasses = { 'Código': 'weekly-desktop-code', Produto: 'weekly-product' };

const DeliveryRow = React.memo(({ order, onMarkDelivered, onViewDetails, registering }) => {
    const status = getStatusStyle(order.status);
    const deadline = getRelativeDateText(order.delivery_date);
    const { remaining } = getDeliveryFinancialSummary(order);
    const code = order.tracking_code;
    return (
        <tr role="row" className="orders-preview-row">
            <td role="cell" className="orders-card-client">
                <div className="weekly-client">
                    <strong>{order.client_name}</strong>
                    <span className="weekly-mobile-meta">
                        <span>{code}</span>
                        {order.product_type && <span className="weekly-mobile-product">{order.product_type}</span>}
                    </span>
                </div>
            </td>
            <td role="cell" className="weekly-desktop-code">{code}</td>
            <td role="cell" className="weekly-status-cell">
                <span className="weekly-status" style={{ background: status.bg, color: status.color, border: status.border }}>
                    {order.status?.replaceAll('/', '/\u200b')}
                </span>
            </td>
            <td role="cell" className="orders-card-deadline" data-tone={deadline.tone}>
                <strong>{formatDateSafe(order.delivery_date)}</strong>
                {deadline.text && <span className="orders-card-deadline-note">{deadline.text}</span>}
            </td>
            <td role="cell" className="weekly-product">{order.product_type}</td>
            <td role="cell" className="weekly-balance">
                <span className="weekly-mobile-label">Saldo pendente</span>
                <strong>{formatMoney(remaining)}</strong>
            </td>
            <td role="cell" className="weekly-actions">
                <div>
                    <Button variant="ghost" className="weekly-view" onClick={() => onViewDetails(code)}
                        icon={<Icons.Eye />} disabled={registering}>
                        <span className="weekly-wide-label">Ver detalhes</span>
                        <span className="weekly-card-label">Visualizar</span>
                        <span className="weekly-action-code">{code}</span>
                    </Button>
                    <Button variant="outline" className="weekly-register" onClick={() => onMarkDelivered(order)}
                        icon={<Icons.Check />} aria-label={registering ? `Registrando entrega de ${code}` : `Marcar como entregue ${code}`}
                        busy={registering} busyLabel="Registrando…">
                        <span className="weekly-wide-label">Marcar como entregue</span>
                        <span className="weekly-card-label">Entregue</span>
                    </Button>
                </div>
            </td>
        </tr>
    );
});

const DesktopDeliveryRow = React.memo(({ order, onMarkDelivered, onViewDetails, registering }) => {
    const { tracking_code: code } = order;
    const deadline = getRelativeDateText(order.delivery_date);
    const { remaining } = getDeliveryFinancialSummary(order);

    return <tr>
        <th scope="row">
            <strong className="weekly-desktop-client">{order.client_name}</strong>
            {order.product_type && <span className="weekly-desktop-product">{order.product_type}</span>}
            <span className="weekly-desktop-reference">{code}</span>
        </th>
        <td className="weekly-desktop-deadline" data-tone={deadline.tone}>
            <time dateTime={order.delivery_date}>{formatDateSafe(order.delivery_date)}</time>
            {deadline.text && <span>{deadline.text}</span>}
        </td>
        <td><span className="weekly-desktop-stage">{stageName(order).replaceAll('/', '/\u200b')}</span></td>
        <td className="weekly-desktop-money">{formatMoney(remaining)}</td>
        <td>
            <div className="weekly-desktop-actions">
                <Button variant="outline" icon={<Icons.Eye />} onClick={() => onViewDetails(code)}
                    aria-label={`Ver detalhes de ${code}`} disabled={registering}>Ver detalhes</Button>
                <Button icon={<Icons.Check />} onClick={() => onMarkDelivered(order)}
                    aria-label={registering ? `Registrando entrega de ${code}` : `Marcar entregue ${code}`}
                    busy={registering} busyLabel="Registrando…">Marcar entregue</Button>
            </div>
        </td>
    </tr>;
});

const WeeklyDeliveries = () => {
    const { user, token, API_BASE_URL } = useAuth();
    const desktop = useSyncExternalStore(subscribeToDesktop, getDesktopSnapshot, getMobileSnapshot);
    const isCalendarAdmin = isCalendarAdministrator(user?.role);
    
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [period, setPeriod] = useState('week');
    const [searchTerm, setSearchTerm] = useState('');
    const [stage, setStage] = useState('');
    const [deadlineFilter, setDeadlineFilter] = useState('');
    const [detailCode, setDetailCode] = useState(null);
    const [confirmation, setConfirmation] = useState(null);
    const [registering, setRegistering] = useState([]);
    const [notice, setNotice] = useState(null);
    const listRequest = useRef(null);

    useEffect(() => {
        if (!notice || notice.tone === 'danger') return;
        const timeout = setTimeout(() => setNotice(null), 4000);
        return () => clearTimeout(timeout);
    }, [notice]);

    const fetchOrders = useCallback(async () => {
        listRequest.current?.abort();
        const request = new AbortController();
        listRequest.current = request;
        setLoading(true);
        setLoadError(false);
        try {
            const response = await axios.get(`${API_BASE_URL}/api/orders/upcoming?all=true`, { signal: request.signal, headers: { Authorization: `Bearer ${token}` } });
            if (!request.signal.aborted) setOrders(response.data.orders);
        } catch {
            if (!request.signal.aborted) setLoadError(true);
        } finally {
            if (!request.signal.aborted) setLoading(false);
        }
    }, [API_BASE_URL, token]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        fetchOrders();
        return () => listRequest.current?.abort();
    }, [fetchOrders]);

    const handleMarkAsDelivered = async () => {
        const code = confirmation.tracking_code;
        setConfirmation(null);
        setNotice(null);
        setRegistering(current => [...current, code]);
        try {
            await axios.post(`${API_BASE_URL}/api/orders/${encodeURIComponent(code)}/status`,
                { new_status: 'Entregue/Concluído' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setOrders(current => current.filter(item => item.tracking_code !== code));
            setNotice({ tone: 'success', message: `Entrega de ${code} confirmada.` });
            fetchOrders();
        } catch {
            setNotice({ tone: 'danger', message: `Não foi possível registrar a entrega de ${code}. Tente novamente.` });
        } finally {
            setRegistering(current => current.filter(item => item !== code));
        }
    };

    const deliveryView = useMemo(
        () => buildWeeklyDeliveryView(orders, new Date(), period === 'all'),
        [orders, period]
    );
    const query = searchTerm.trim().toLocaleLowerCase('pt-BR');
    const activeFilters = desktop ? Number(Boolean(stage)) + Number(Boolean(deadlineFilter)) : 0;
    const stages = useMemo(() => [...new Set(orders.map(stageName))].sort((a, b) => a.localeCompare(b, 'pt-BR')), [orders]);
    const visibleOrders = deliveryView.orders.filter(order => {
        const matchesSearch = [order.client_name, order.tracking_code]
            .some(value => String(value ?? '').toLocaleLowerCase('pt-BR').includes(query));
        return matchesSearch && (!desktop || (
            (!stage || stageName(order) === stage) && (!deadlineFilter || deadlineGroup(order) === deadlineFilter)
        ));
    });
    const clearFilters = () => { setStage(''); setDeadlineFilter(''); };

    return (
        <div className={`weekly-deliveries${desktop ? ' weekly-deliveries-desktop' : ''}`}>
            <PageHeader title="Entregas da Semana" icon={<Icons.Truck />}
                description={desktop ? 'Acompanhe prazos, produção e entregas pendentes.' : undefined} />

            <div className="weekly-delivery-controls">
                <Tabs label="Período das entregas" value={period} onChange={setPeriod} items={[
                    { value: 'week', label: 'Até 7 dias' },
                    { value: 'all', label: 'Todos os prazos' }
                ]} />
                <div className="weekly-delivery-toolbar">
                    <div className="weekly-delivery-search">
                        <span aria-hidden="true"><Icons.Search /></span>
                        <SearchInput label="Buscar entregas por cliente ou código" placeholder="Cliente ou código" value={searchTerm}
                            onChange={event => setSearchTerm(event.target.value)} />
                    </div>
                    {desktop && <div className="weekly-desktop-filters" onBlur={event => {
                        if (!event.currentTarget.contains(event.relatedTarget)) {
                            const disclosure = event.currentTarget.querySelector('details');
                            if (disclosure) disclosure.open = false;
                        }
                    }}>
                        <Dropdown label={<><Icons.Filter /> Filtros{activeFilters > 0 && <span className="weekly-filter-count">{activeFilters}</span>}</>}>
                            <FormField label="Etapa de produção">
                                <Select value={stage} onChange={event => setStage(event.target.value)}>
                                    <option value="">Todas as etapas</option>
                                    {stages.map(name => <option key={name} value={name}>{name}</option>)}
                                </Select>
                            </FormField>
                            <FormField label="Situação do prazo">
                                <Select value={deadlineFilter} onChange={event => setDeadlineFilter(event.target.value)}>
                                    <option value="">Todos os prazos</option>
                                    <option value="late">Em atraso</option>
                                    <option value="today">Vence hoje</option>
                                    <option value="upcoming">Próximas entregas</option>
                                </Select>
                            </FormField>
                            {activeFilters > 0 && <Button variant="ghost" onClick={event => {
                                event.currentTarget.closest('details')?.querySelector('summary')?.focus();
                                clearFilters();
                            }}>Limpar filtros</Button>}
                        </Dropdown>
                    </div>}
                    {isCalendarAdmin && <GoogleCalendarIntegrationPanel token={token} apiBaseUrl={API_BASE_URL} label="Google Agenda" />}
                </div>
            </div>

            {loadError && <div className="weekly-delivery-feedback">
                <p role="alert">Não foi possível carregar as entregas.</p>
                <Button variant="outline" onClick={fetchOrders}>Tentar novamente</Button>
            </div>}
            {loading && orders.length === 0 && <Skeleton label="Carregando entregas" />}
            {!loading && !loadError && visibleOrders.length === 0 && (
                <EmptyState title={query || activeFilters ? 'Nenhuma entrega encontrada' : 'Nenhuma entrega neste período'}
                    action={activeFilters ? <Button variant="outline" onClick={clearFilters}>Limpar filtros</Button>
                        : !query && deliveryView.remainingCount > 0
                        ? <Button variant="outline" onClick={() => setPeriod('all')}>Ver todos os prazos</Button>
                        : undefined}
                />
            )}

            {desktop && !loadError && (visibleOrders.length > 0 || !loading) && (
                <div className="weekly-desktop-caption" role="status">
                    <strong>{visibleOrders.length}</strong> {visibleOrders.length === 1 ? 'entrega pendente' : 'entregas pendentes'}
                </div>
            )}
            {desktop && visibleOrders.length > 0 && (
                <div className="weekly-desktop-results" aria-busy={loading}>
                    <table aria-label="Tabela de entregas">
                        <thead>
                            <tr>
                                {['Cliente e pedido', 'Prazo', 'Etapa de produção', 'Saldo pendente', 'Ações'].map(label => (
                                    <th key={label} scope="col">{label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {visibleOrders.map(order => (
                                <DesktopDeliveryRow key={order.id} order={order} onViewDetails={setDetailCode}
                                    onMarkDelivered={setConfirmation} registering={registering.includes(order.tracking_code)} />
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {!desktop && visibleOrders.length > 0 && (
                <div className="orders-preview weekly-delivery-results" aria-busy={loading}>
                    <div className="orders-results weekly-table-surface">
                        <table role="table" aria-label="Tabela de entregas">
                            <thead role="rowgroup">
                                <tr role="row">
                                    {['Cliente', 'Código', 'Status', 'Prazo', 'Produto', 'Saldo pendente', 'Ações'].map(label => (
                                        <th key={label} role="columnheader" scope="col" className={columnClasses[label]}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody role="rowgroup">
                                {visibleOrders.map(order => (
                                    <DeliveryRow key={order.id} order={order} onViewDetails={setDetailCode}
                                        onMarkDelivered={setConfirmation} registering={registering.includes(order.tracking_code)} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <ConfirmDialog title="Confirmar entrega?" isOpen={Boolean(confirmation)}
                onClose={() => setConfirmation(null)} onConfirm={handleMarkAsDelivered} confirmLabel="Confirmar entrega">
                <strong>{confirmation?.client_name} · {confirmation?.tracking_code}</strong>
                <p>O pedido sairá da lista de entregas pendentes.</p>
            </ConfirmDialog>

            {detailCode && <DeliveryDetails code={detailCode} onClose={() => setDetailCode(null)} />}

            {notice && (
                <div className="weekly-notice">
                    <Toast tone={notice.tone} onClose={() => setNotice(null)}>{notice.message}</Toast>
                </div>
            )}
        </div>
    );
};

function DeliveryDetails({ code, onClose }) {
    const [showHistory, setShowHistory] = useState(false);
    const detailsRef = useRef(null);

    useLayoutEffect(() => {
        if (detailsRef.current) detailsRef.current.parentElement.scrollTop = 0;
    }, [showHistory]);

    const { token, API_BASE_URL } = useAuth();
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [failed, setFailed] = useState(false);
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const request = new AbortController();
        axios.get(`${API_BASE_URL}/api/orders/${encodeURIComponent(code)}/history`, {
            signal: request.signal,
            headers: { Authorization: `Bearer ${token}` }
        }).then(({ data }) => setSelectedOrder(data)).catch(() => {
            if (!request.signal.aborted) setFailed(true);
        });
        return () => request.abort();
    }, [API_BASE_URL, code, token, attempt]);

    const history = [...(selectedOrder?.history ?? [])].reverse();
    return (
        <Modal manageFocus isOpen onClose={onClose} className="weekly-details-modal"
            title={showHistory ? 'Histórico de status' : 'Detalhes da entrega'}
            headerActions={selectedOrder && (
                <HistoryButton history={history} expanded={showHistory} onToggle={() => setShowHistory(current => !current)} />
            )}>
            {failed && (
                <div className="weekly-delivery-feedback">
                    <p role="alert">Não foi possível carregar os detalhes de {code}.</p>
                    <Button variant="outline" onClick={() => {
                        setFailed(false);
                        setAttempt(current => current + 1);
                    }}>Tentar novamente</Button>
                </div>
            )}
            {!failed && !selectedOrder && <Skeleton label="Carregando detalhes da entrega" />}
            {selectedOrder && (
                <div className="weekly-details" ref={detailsRef}>
                    <div className="weekly-details-heading">
                        <h4>{selectedOrder.client_name} · {selectedOrder.tracking_code}</h4>
                        {selectedOrder.product_type && <p>{selectedOrder.product_type}</p>}
                    </div>
                    {showHistory
                        ? <OrderHistory history={history} formatDateTime={formatDateTime} />
                        : <DeliverySummary selectedOrder={selectedOrder} apiBaseUrl={API_BASE_URL} />}
                </div>
            )}
        </Modal>
    );
}

function HistoryButton({ history, expanded, onToggle }) {
    const [preview, setPreview] = useState(false);

    useEffect(() => {
        if (!preview) return;
        const dismiss = event => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            setPreview(false);
        };
        document.addEventListener('keydown', dismiss, true);
        return () => document.removeEventListener('keydown', dismiss, true);
    }, [preview]);

    return (
        <div className="weekly-history-action"
            onPointerEnter={event => {
                if (!expanded && event.pointerType === 'mouse' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
                    setPreview(true);
                }
            }}
            onPointerLeave={() => setPreview(false)}
            onBlur={() => setPreview(false)}>
            <Button variant="outline" icon={expanded ? <Icons.Back /> : <Icons.History />}
                onClick={() => {
                    setPreview(false);
                    onToggle();
                }}>
                {expanded ? 'Voltar aos detalhes' : 'Histórico'}
            </Button>
            {preview && !expanded && (
                <div className="weekly-history-preview">
                    <div>
                        <h4>Últimas atualizações</h4>
                        <OrderHistory history={history.slice(0, 3)} formatDateTime={formatDateTime} />
                    </div>
                </div>
            )}
        </div>
    );
}

function DeliverySummary({ selectedOrder, apiBaseUrl }) {
    const financialSummary = getDeliveryFinancialSummary(selectedOrder);
    return (
        <div className="weekly-details-summary">
            {selectedOrder.layout_path && (
                <a className="weekly-layout" href={`${apiBaseUrl}/uploads/${selectedOrder.layout_path}`}
                    target="_blank" rel="noreferrer">
                    <img src={`${apiBaseUrl}/uploads/${selectedOrder.layout_path}`} alt="Layout do pedido" />
                    Ver imagem original
                </a>
            )}
            <div className="weekly-details-info">
                <div className="weekly-official-date">
                    <Icons.Clock /> Prazo oficial · {formatDateSafe(selectedOrder.delivery_date)}
                </div>
                <div>
                    <h5>Grade solicitada</h5>
                    <div className="weekly-sizes">
                        {Object.entries(selectedOrder.sizes_json ?? {}).map(([size, quantity]) => quantity > 0 && (
                            <span key={size}><b>{size}</b> × {quantity}</span>
                        ))}
                    </div>
                </div>
                <dl className="weekly-financial">
                    <div><dt>Valor total</dt><dd>{formatMoney(financialSummary.total)}</dd></div>
                    <div><dt>Valor pago</dt><dd>{formatMoney(financialSummary.paid)}</dd></div>
                    <div data-pending={financialSummary.remaining > 0}>
                        <dt>Falta pagar</dt><dd>{formatMoney(financialSummary.remaining)}</dd>
                    </div>
                </dl>
            </div>
        </div>
    );
}

export default WeeklyDeliveries;
