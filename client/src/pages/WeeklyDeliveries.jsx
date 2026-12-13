import { Button, EmptyState, PageHeader, SearchInput, Skeleton, Tabs } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import axios from 'axios';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import Swal from '../utils/swal.jsx';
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
const DeliveryRow = React.memo(({ order, onMarkDelivered, onViewDetails, pendingAction }) => {
    const status = getStatusStyle(order.status);
    const deadline = getRelativeDateText(order.delivery_date);
    const { remaining } = getDeliveryFinancialSummary(order);
    const code = order.tracking_code;
    const view = () => onViewDetails(code);
    const isPending = pendingAction?.code === code;

    return (
        <tr role="row" className="orders-preview-row" onClick={event => {
            if (!pendingAction && !event.target.closest('button')) view();
        }}>
            <td role="cell" className="orders-card-client">
                <button type="button" className="weekly-client-link" onClick={view} disabled={Boolean(pendingAction)}>
                    <strong>{order.client_name}</strong>
                    <span className="weekly-mobile-meta">
                        <span>{code}</span>
                        {order.product_type && <span className="weekly-mobile-product">{order.product_type}</span>}
                    </span>
                </button>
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
            <td role="cell" className="orders-card-actions">
                <div>
                    <Button onClick={view} icon={<Icons.Eye />} disabled={Boolean(pendingAction)}
                        busy={isPending && pendingAction.type === 'details'} busyLabel="Abrindo…">Visualizar</Button>
                    <Button variant="outline" onClick={() => onMarkDelivered(order)} icon={<Icons.Check />} disabled={Boolean(pendingAction)}
                        aria-label={`Marcar ${code} como entregue`}
                        busy={isPending && pendingAction.type === 'delivery'} busyLabel="Registrando…">Entregue</Button>
                </div>
            </td>
        </tr>
    );
});

const WeeklyDeliveries = () => {
    const { user, token, API_BASE_URL } = useAuth();
    const isCalendarAdmin = isCalendarAdministrator(user?.role);
    
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [period, setPeriod] = useState('week');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [pendingAction, setPendingAction] = useState(null);
    const actionLock = useRef(false);

    const fetchOrders = useCallback(async () => {
        setLoading(true);
        setLoadError(false);
        try {
            const response = await axios.get(`${API_BASE_URL}/api/orders/upcoming?all=true`, { headers: { Authorization: `Bearer ${token}` } });
            setOrders(response.data.orders);
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    }, [API_BASE_URL, token]);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { fetchOrders(); }, [fetchOrders]);

    const handleMarkAsDelivered = async (order) => {
        if (actionLock.current) return;
        actionLock.current = true;
        const code = order.tracking_code;
        try {
            const result = await Swal.fire({
                title: 'Confirmar entrega?',
                text: `${code} · ${order.client_name}`,
                icon: 'question',
                showCancelButton: true,
                reverseButtons: true,
                focusCancel: true,
                confirmButtonText: 'Confirmar entrega',
                cancelButtonText: 'Voltar'
            });
            if (!result.isConfirmed) return;
            setPendingAction({ code, type: 'delivery' });
            await axios.post(`${API_BASE_URL}/api/orders/${encodeURIComponent(code)}/status`,
                { new_status: 'Entregue/Concluído' },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setOrders(current => current.filter(item => item.tracking_code !== code));
            await fetchOrders();
            Swal.fire({ title: 'Entrega confirmada', text: `Pedido ${code} marcado como entregue.`, icon: 'success', timer: 2500, showConfirmButton: false });
        } catch {
            Swal.fire('Falha na atualização', 'Não foi possível marcar o pedido como entregue. Tente novamente.', 'error');
        } finally {
            actionLock.current = false;
            setPendingAction(null);
        }
    };

    const deliveryView = useMemo(
        () => buildWeeklyDeliveryView(orders, new Date(), period === 'all'),
        [orders, period]
    );
    const query = searchTerm.trim().toLocaleLowerCase('pt-BR');
    const visibleOrders = deliveryView.orders.filter(order =>
        [order.client_name, order.tracking_code].some(value => String(value ?? '').toLocaleLowerCase('pt-BR').includes(query))
    );
    const financialSummary = getDeliveryFinancialSummary(selectedOrder);

    const handleViewDetails = async (code) => {
        if (actionLock.current) return;
        actionLock.current = true;
        setPendingAction({ code, type: 'details' });
        try {
            const { data } = await axios.get(`${API_BASE_URL}/api/orders/${encodeURIComponent(code)}/history`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            setSelectedOrder(data);
        } catch {
            Swal.fire('Erro', 'Não foi possível carregar os detalhes.', 'error');
        } finally {
            actionLock.current = false;
            setPendingAction(null);
        }
    };

    return (
        <div className="weekly-deliveries">
            <PageHeader title="Entregas da Semana" icon={<Icons.Truck />} />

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
                    {isCalendarAdmin && <GoogleCalendarIntegrationPanel token={token} apiBaseUrl={API_BASE_URL} label="Google Agenda" />}
                </div>
            </div>

            {loadError && <div className="weekly-delivery-feedback">
                <p role="alert">Não foi possível carregar as entregas.</p>
                <Button variant="outline" onClick={fetchOrders}>Tentar novamente</Button>
            </div>}
            {loading && orders.length === 0 && <Skeleton label="Carregando entregas" />}
            {!loading && !loadError && visibleOrders.length === 0 && (
                <EmptyState title={query ? 'Nenhuma entrega encontrada' : 'Nenhuma entrega neste período'}
                    action={!query && deliveryView.remainingCount > 0
                        ? <Button variant="outline" onClick={() => setPeriod('all')}>Ver todos os prazos</Button>
                        : undefined}
                />
            )}

            {visibleOrders.length > 0 && (
                <div className="orders-preview weekly-delivery-results" aria-busy={loading}>
                    <div className="orders-results weekly-table-surface">
                        <table role="table" aria-label="Tabela de entregas">
                            <thead role="rowgroup">
                                <tr role="row">
                                    {['Cliente', 'Código', 'Status', 'Prazo', 'Produto', 'Saldo pendente', 'Ações'].map(label => (
                                        <th key={label} role="columnheader" scope="col" className={label === 'Código' ? 'weekly-desktop-code' : undefined}>{label}</th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody role="rowgroup">
                                {visibleOrders.map(order => (
                                    <DeliveryRow key={order.id} order={order} onViewDetails={handleViewDetails}
                                        onMarkDelivered={handleMarkAsDelivered} pendingAction={pendingAction} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <Modal manageFocus isOpen={Boolean(selectedOrder)} onClose={() => setSelectedOrder(null)} title="Detalhes da entrega">
                {selectedOrder ? (
                    <div style={styles.detailsContainer}>
                        <h4 style={{fontSize:'14px', fontWeight:600, marginBottom:'4px'}}>{selectedOrder.client_name} - {selectedOrder.tracking_code}</h4>
                        {selectedOrder.product_type && <p style={{ margin: '0 0 12px', color: 'var(--oryon-muted)', fontSize: 14 }}>{selectedOrder.product_type}</p>}
                        
                        <div style={{marginBottom:'20px', padding:'16px', background:'var(--dark-orange-bg, #FFF7ED)', borderRadius:'8px', border:'1px solid var(--dark-orange-bg, #FED7AA)', display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <span style={{color: 'var(--dark-amber, #B45309)'}}>{Icons.Clock()}</span>
                            <p style={{fontWeight:'700', color:'var(--dark-amber, #B45309)', margin:0}}>PRAZO OFICIAL: {formatDateSafe(selectedOrder.delivery_date)}</p>
                        </div>

                        {selectedOrder.layout_path && (
                            <div style={{marginBottom:'20px', border:"1px solid var(--oryon-border)", borderRadius:'8px', padding:'10px'}}>
                                <p style={{fontWeight:'600', color:"var(--oryon-muted)", marginBottom:'5px', fontSize:'0.8rem'}}>LAYOUT EM ANEXO:</p>
                                <img src={`${API_BASE_URL}/uploads/${selectedOrder.layout_path}`} alt="Layout" style={{maxWidth:'100%', borderRadius:'4px', maxHeight:'300px', objectFit:'contain'}} />
                                <a href={`${API_BASE_URL}/uploads/${selectedOrder.layout_path}`} target="_blank" rel="noreferrer" style={{display:'block', marginTop:'5px', color:'var(--dark-link, var(--brand-link, #2563EB))', fontSize:'0.8rem', fontWeight: '600'}}>Ver imagem original</a>
                            </div>
                        )}
                        
                        <div style={{marginBottom:'20px'}}>
                            <p style={{fontWeight:'600', marginBottom:'5px', color: "var(--oryon-muted)", fontSize: '0.85rem', textTransform: 'uppercase'}}>Grade Solicitada:</p>
                            <div style={{display:'flex', flexWrap:'wrap', gap:'6px'}}>
                                {Object.entries(selectedOrder.sizes_json ?? {}).map(([key, val]) => (val > 0 && <span key={key} style={{padding:'6px 12px', backgroundColor:"var(--oryon-surface-subtle)", borderRadius:'6px', fontSize:'0.85rem', border:"1px solid var(--oryon-border)", color: "var(--oryon-ink)"}}><b>{key}:</b> {val}</span>))}
                            </div>
                        </div>

                        <div style={styles.financialGrid}>
                            <div style={styles.financialItem}>
                                <span style={styles.financialLabel}>Valor total</span>
                                <strong style={styles.financialValue}>{formatMoney(financialSummary.total)}</strong>
                            </div>
                            <div style={styles.financialItem}>
                                <span style={styles.financialLabel}>Valor pago</span>
                                <strong style={{...styles.financialValue, color:'var(--dark-emerald, #047857)'}}>{formatMoney(financialSummary.paid)}</strong>
                            </div>
                            <div style={{...styles.financialItem, backgroundColor: financialSummary.remaining > 0 ? 'var(--dark-red-bg, #FEF2F2)' : 'var(--dark-emerald-bg, #ECFDF5)'}}>
                                <span style={styles.financialLabel}>Falta pagar</span>
                                <strong style={{...styles.financialValue, color: financialSummary.remaining > 0 ? 'var(--dark-red, #DC2626)' : 'var(--dark-emerald, #047857)'}}>{formatMoney(financialSummary.remaining)}</strong>
                            </div>
                        </div>
                        
                        <h5 style={{fontSize:'0.85rem', fontWeight:'700', color:"var(--oryon-muted)", textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'15px', borderBottom:"1px solid var(--oryon-border)", paddingBottom:'10px'}}>Histórico de Status</h5>
                        
                        <div style={styles.actionsContainer}>
                            <div style={styles.historyTimeline}>
                                {selectedOrder.history?.map((item, index) => (
                                    <div key={index} style={styles.historyItem}>
                                        <div style={styles.historyDot}></div>
                                        <div style={styles.historyContent}>
                                            <p style={styles.historyStatus}>{item.status_text}</p>
                                            <p style={styles.historyInfo}>{item.changed_by_name}</p>
                                            <p style={styles.historyDate}>{formatDateTime(item.change_timestamp)}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : <p>Carregando...</p>}
            </Modal>
        </div>
    );
};

// --- Estilos Globais ---
const styles = {
    detailsContainer: { padding: '10px 0' },
    financialGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '24px' },
    financialItem: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '14px', borderRadius: '8px', border: "1px solid var(--oryon-border)", backgroundColor: "var(--oryon-surface-subtle)" },
    financialLabel: { color: "var(--oryon-muted)", fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase' },
    financialValue: { color: "var(--oryon-ink)", fontSize: '1rem', fontWeight: '800' },
    actionsContainer: { backgroundColor: "var(--oryon-surface-subtle)", padding: 'clamp(14px, 4vw, 24px)', borderRadius: '12px', marginBottom: '24px', border: "1px solid var(--oryon-border)" },
    historyTimeline: { position: 'relative', paddingLeft: '24px', borderLeft: '2px solid var(--dark-border, #cbd5e1)', marginLeft: '10px' },
    historyItem: { marginBottom: '28px', position: 'relative' },
    historyDot: { position: 'absolute', left: '-31px', top: '4px', width: '12px', height: '12px', backgroundColor: 'var(--brand, #3b82f6)', borderRadius: '50%', border: '2px solid white', boxShadow:"var(--oryon-shadow)" },
    historyStatus: { fontWeight: '800', margin: '0 0 4px 0', color: "var(--oryon-ink)", fontSize: '0.95rem' },
    historyInfo: { margin: 0, fontSize: '0.85rem', color: "var(--oryon-muted)", fontWeight: '500' },
    historyDate: { margin: '4px 0 0 0', fontSize: '0.75rem', color: "var(--oryon-muted)", fontWeight: '600' }
};

export default WeeklyDeliveries;
