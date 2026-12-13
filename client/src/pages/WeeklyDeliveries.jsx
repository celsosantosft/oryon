import { PageHeader } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import Modal from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import Swal, { alertIcon } from '../utils/swal.jsx';
import { formatMoney } from '../utils/helpers';
import { buildWeeklyDeliveryView, getDeliveryFinancialSummary } from '../utils/weeklyDeliveries';
import GoogleCalendarIntegrationPanel from '../components/GoogleCalendarIntegrationPanel';
import { isCalendarAdministrator } from '../utils/calendarIntegration';

// ============================================================================
// --- ÍCONES ---
// ============================================================================


// ============================================================================
// --- FUNÇÕES AUXILIARES DE DATA E STATUS ---
// ============================================================================
const parseDateSafe = (dateString) => {
    if (!dateString) return null;
    const parts = dateString.split('-');
    if (parts.length === 3) return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    return new Date(dateString);
};

const getRelativeDateText = (dateString) => {
    if (!dateString) return { text: 'N/A', color: 'var(--dark-muted, #64748B)' };

    const targetDate = parseDateSafe(dateString);
    if (!targetDate || isNaN(targetDate)) return { text: 'Data Inválida', color: 'var(--dark-red, #DC2626)' };

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0);
    const diffTime = targetDate.getTime() - today.getTime();
    const dayDiff = Math.round(diffTime / (1000 * 60 * 60 * 24));

    let relativeText;
    let color;

    if (dayDiff < 0) {
        relativeText = "Atrasado";
        color = 'var(--dark-red, #DC2626)';
    } else if (dayDiff === 0) {
        relativeText = "Hoje";
        color = 'var(--dark-red, #DC2626)';
    } else if (dayDiff === 1) {
        relativeText = "Amanhã";
        color = '#F59E0B';
    } else if (dayDiff > 1 && dayDiff <= 7) {
        const dayNames = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
        relativeText = dayNames[targetDate.getDay()];
        color = '#10B981';
    } else {
        const d = targetDate.getDate().toString().padStart(2, '0');
        const m = (targetDate.getMonth() + 1).toString().padStart(2, '0');
        const y = targetDate.getFullYear();
        relativeText = `${d}/${m}/${y}`;
        color = 'var(--dark-muted, #64748B)';
    }
    
    return { text: relativeText, color: color }; 
};

const formatDateSafe = (dateString) => {
    const date = parseDateSafe(dateString);
    if (!date) return '-';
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
const DeliveryRow = React.memo(({ order, onMarkDelivered, onViewDetails }) => {
    const [isHovered, setIsHovered] = useState(false);
    const statusStyle = getStatusStyle(order.status);
    const relativeDate = getRelativeDateText(order.delivery_date); 

    return (
        <tr 
            onClick={() => onViewDetails(order.tracking_code)}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            style={{ ...styles.tr, ...(isHovered ? styles.trHover : {}), cursor: 'pointer' }}
        >
            <td style={{...styles.td, textAlign:'center', padding: styles.reducedPadding}} onClick={(e) => e.stopPropagation()}>
                <button 
                    onClick={(e) => onMarkDelivered(order.tracking_code, e)} 
                    className="markDeliveredButton" 
                    style={styles.markDeliveredButton}
                    title="Marcar como Entregue"
                    aria-label="Marcar como Entregue"
                >
                    {Icons.Check()}
                </button>
            </td>
            
            <td style={{...styles.td, fontWeight:'700', color: relativeDate.color, fontSize:'0.95rem', padding: styles.reducedPadding}}>
                {relativeDate.text}
                <span style={{display:'block', fontSize:'0.8rem', textTransform:'uppercase', color: 'var(--dark-muted, #64748B)', fontWeight:'600', marginTop: '2px'}}>
                    {formatDateSafe(order.delivery_date)}
                </span>
            </td>
            
            <td style={{ ...styles.td, fontWeight: '600', padding: styles.reducedPadding }}>{order.client_name}</td>
            <td style={{...styles.td, padding: styles.reducedPadding}}>{order.tracking_code}</td>
            <td style={{...styles.td, padding: styles.reducedPadding}}>{order.product_type}</td>
            <td style={{...styles.td, padding: styles.reducedPadding}}>
                <span style={{ ...styles.statusBadge, ...statusStyle }}>{order.status}</span>
            </td>
            <td style={{...styles.td, textAlign:'right', padding: styles.reducedPadding}} onClick={(e) => e.stopPropagation()}>
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                    <button onClick={() => onViewDetails(order.tracking_code)} style={styles.iconButton} title="Detalhes" aria-label="Ver Detalhes">{Icons.Eye()}</button>
                </div>
            </td>
        </tr>
    );
});

// ============================================================================
// --- MAIN COMPONENT ---
// ============================================================================
const WeeklyDeliveries = () => {
    const { user, token, API_BASE_URL } = useAuth();
    const isCalendarAdmin = isCalendarAdministrator(user?.role);
    
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showAllDeliveries, setShowAllDeliveries] = useState(false);
    const [detailsModalOpen, setDetailsModalOpen] = useState(false);
    const [selectedOrder, setSelectedOrder] = useState(null);

    const fetchOrders = useCallback(async () => {
        try {
            const response = await axios.get(`${API_BASE_URL}/api/orders/upcoming?all=true`, { headers: { Authorization: `Bearer ${token}` } });
            setOrders(response.data.orders);
        } catch (err) { 
            console.error('Erro ao carregar entregas:', err); 
        } finally { 
            setLoading(false); 
        }
    }, [API_BASE_URL, token]);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { fetchOrders(); }, [fetchOrders]);

    // ⭐ O ALERTA PREMIUM PARA CONFIRMAR ENTREGA (TAMANHO E BOTÕES CORRIGIDOS) ⭐
    const handleMarkAsDelivered = async (trackingCode, e) => {
        if (e) e.stopPropagation();
        
        const result = await Swal.fire({
            title: 'Confirmar Entrega?',
            html: `<p style="color: var(--dark-muted, #64748B); font-size: 1.05rem; margin-top: 12px;">Marcar o pedido <b>${trackingCode}</b> como Entregue/Concluído?</p>`,
            icon: 'question',
            width: '540px', // Largura ideal para 2 botões
            padding: '32px', // Espaço interno luxuoso
            showCancelButton: true,
            reverseButtons: true, // Confirma na direita, cancela na esquerda
            buttonsStyling: false, 
            confirmButtonText: `<div style="display:flex; align-items:center; justify-content:center;"><span style="display:inline-flex;margin-right:8px">${alertIcon('check')}</span> Confirmar Entrega</div>`,
            cancelButtonText: `Cancelar`,
            customClass: {
                popup: 'premium-swal-popup',
                title: 'premium-swal-title',
                actions: 'premium-swal-actions',
                confirmButton: 'premium-btn-outline-green', 
                cancelButton: 'premium-btn-outline-gray'    
            }
        });

        if (result.isConfirmed) {
            setLoading(true);
            try {
                await axios.post(`${API_BASE_URL}/api/orders/${encodeURIComponent(trackingCode)}/status`, 
                    { new_status: 'Entregue/Concluído' }, 
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                await fetchOrders();
                Swal.fire({
                    title: 'Tudo certo!',
                    text: `Pedido ${trackingCode} marcado como entregue.`,
                    icon: 'success',
                    timer: 2500,
                    showConfirmButton: false,
                    customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' }
                });
            } catch {
                Swal.fire('Falha na atualização', 'Houve um erro ao marcar como entregue.', 'error');
                setLoading(false);
            }
        }
    };

    const deliveryView = useMemo(
        () => buildWeeklyDeliveryView(orders, new Date(), showAllDeliveries),
        [orders, showAllDeliveries]
    );

    const financialSummary = useMemo(
        () => getDeliveryFinancialSummary(selectedOrder),
        [selectedOrder]
    );

    const handleViewDetails = async (code) => { 
        if(!detailsModalOpen) setLoading(true); 
        try { 
            const res = await axios.get(`${API_BASE_URL}/api/orders/${encodeURIComponent(code)}/history`, {headers:{Authorization:`Bearer ${token}`}}); 
            const d = res.data; 
            if(d.history?.length) d.status = d.history[d.history.length-1].status_text; 
            d.sizes_json = {...d.sizes_json}; 
            setSelectedOrder(d); 
            setDetailsModalOpen(true); 
        } catch {
            Swal.fire('Erro', 'Não foi possível carregar os detalhes.', 'error');
        } finally{
            setLoading(false);
        } 
    };

    if (loading && !detailsModalOpen) return <div style={{padding:'40px', textAlign:'center', color:'var(--dark-muted, #64748b)', fontFamily:"'Inter', sans-serif"}}>Buscando entregas urgentes...</div>;

    return (
        <div style={{ ...styles.mainContainer, fontFamily: "'Inter', sans-serif", color: 'var(--dark-ink, #0f172a)', maxWidth: '1600px', margin: '0 auto' }}>
            
            {/* INJEÇÃO DE MICROINTERAÇÕES E ESTILOS PREMIUM */}
            <style>{`
                .premium-swal-popup { border-radius: 24px !important; font-family: 'Inter', sans-serif !important; }
                .premium-swal-title { font-size: 1.6rem !important; color: var(--dark-ink, #0F172A) !important; font-weight: 800 !important; }
                
                .premium-swal-actions {
                    display: flex !important; 
                    flex-direction: row !important; 
                    flex-wrap: wrap !important;
                    gap: 16px !important; 
                    width: 100% !important; 
                    justify-content: center !important; 
                    margin-top: 36px !important;
                }

                .premium-btn-outline-green, .premium-btn-outline-blue, .premium-btn-outline-gray {
                    display: flex !important; 
                    align-items: center !important; 
                    justify-content: center !important;
                    padding: 14px 32px !important; /* ⭐ Tamanho fixo para não esticar demais! */
                    border-radius: 10px !important; 
                    font-weight: 600 !important;
                    font-size: 0.95rem !important; 
                    background-color: transparent !important; 
                    transition: all 0.2s ease !important;
                    white-space: nowrap !important; 
                    cursor: pointer !important; 
                    outline: none !important;
                }

                .premium-btn-outline-green { border: 1.5px solid #10B981 !important; color: #10B981 !important; }
                .premium-btn-outline-green:hover { background-color: var(--dark-emerald-bg, #ECFDF5) !important; }
                
                .premium-btn-outline-gray { border: 1.5px solid var(--dark-border, #CBD5E1) !important; color: var(--dark-muted, #64748B) !important; }
                .premium-btn-outline-gray:hover { background-color: var(--dark-subtle, #F8FAFC) !important; color: var(--dark-ink, #0F172A) !important; border-color: #94A3B8 !important; }
                
                .markDeliveredButton { transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1); }
                .markDeliveredButton:hover { background: #10B981 !important; color: #FFFFFF !important; border-color: #059669 !important; transform: scale(1.05); }
                .showMoreDeliveriesButton { transition: background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease; }
                .showMoreDeliveriesButton:hover { background-color: var(--dark-link, var(--brand-soft, #EFF6FF)) !important; border-color: var(--dark-link, var(--brand-border, #93C5FD)) !important; transform: translateY(-1px); }
                .showMoreDeliveriesButton:active { transform: translateY(0); }
                .statusBadge { padding: 6px 12px !important; font-size: 0.75rem !important; white-space: nowrap; letter-spacing: 0.02em !important; }
                @media (max-width: 1000px) { .th, .td { padding: 10px 12px !important; } }
            `}</style>

            <PageHeader title="Entregas da Semana" description={showAllDeliveries ? 'Todos os pedidos com prazo de entrega' : 'Pedidos com prazo de entrega nos próximos 7 dias'} icon={<Icons.Truck />} actions={<>{isCalendarAdmin && <GoogleCalendarIntegrationPanel token={token} apiBaseUrl={API_BASE_URL} label="Google Agenda" />}</>} />

            <div style={styles.tableContainer}>
                <div style={styles.responsiveTableWrapper}>
                    <table style={styles.table} aria-label="Tabela de Entregas">
                        <thead>
                            <tr>
                                <th scope="col" style={{...styles.th, width:'80px', textAlign:'center'}}>Entregue</th>
                                <th scope="col" style={styles.th}>Prazo</th> 
                                <th scope="col" style={styles.th}>Cliente</th> 
                                <th scope="col" style={styles.th}>Código</th> 
                                <th scope="col" style={styles.th}>Produto</th>
                                <th scope="col" style={styles.th}>Status</th>
                                <th scope="col" style={{...styles.th, textAlign:'right'}}>Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            {deliveryView.orders.map((order) => (
                                <DeliveryRow 
                                    key={order.id} 
                                    order={order} 
                                    onViewDetails={handleViewDetails}
                                    onMarkDelivered={handleMarkAsDelivered}
                                />
                            ))}
                        </tbody>
                    </table>
                </div>
                {deliveryView.remainingCount > 0 && (
                    <div style={styles.showMoreFooter}>
                        <button
                            type="button"
                            onClick={() => setShowAllDeliveries(true)}
                            className="showMoreDeliveriesButton"
                            style={styles.showMoreButton}
                        >
                            Mostrar mais entregas ({deliveryView.remainingCount})
                        </button>
                    </div>
                )}
            </div>

            {/* MODAL DE DETALHES PADRONIZADO (Igual ao Orçamentos/Pedidos) */}
            <Modal isOpen={detailsModalOpen} onClose={() => setDetailsModalOpen(false)} title="Detalhes da Entrega">
                {selectedOrder ? (
                    <div style={styles.detailsContainer}>
                        <h4 style={{fontSize:'14px', fontWeight:600, marginBottom:'15px'}}>{selectedOrder.client_name} - {selectedOrder.tracking_code}</h4>
                        
                        <div style={{marginBottom:'20px', padding:'16px', background:'var(--dark-orange-bg, #FFF7ED)', borderRadius:'8px', border:'1px solid var(--dark-orange-bg, #FED7AA)', display: 'flex', alignItems: 'center', gap: '8px'}}>
                            <span style={{color: 'var(--dark-amber, #B45309)'}}>{Icons.Clock()}</span>
                            <p style={{fontWeight:'700', color:'var(--dark-amber, #B45309)', margin:0}}>PRAZO OFICIAL: {formatDateSafe(selectedOrder.delivery_date)}</p>
                        </div>

                        {selectedOrder.layout_path && (
                            <div style={{marginBottom:'20px', border:'1px solid var(--dark-border, #e2e8f0)', borderRadius:'8px', padding:'10px'}}>
                                <p style={{fontWeight:'600', color:'var(--dark-muted, #475569)', marginBottom:'5px', fontSize:'0.8rem'}}>LAYOUT EM ANEXO:</p>
                                <img src={`${API_BASE_URL}/uploads/${selectedOrder.layout_path}`} alt="Layout" style={{maxWidth:'100%', borderRadius:'4px', maxHeight:'300px', objectFit:'contain'}} />
                                <a href={`${API_BASE_URL}/uploads/${selectedOrder.layout_path}`} target="_blank" rel="noreferrer" style={{display:'block', marginTop:'5px', color:'var(--dark-link, var(--brand-link, #2563EB))', fontSize:'0.8rem', fontWeight: '600'}}>Ver imagem original</a>
                            </div>
                        )}
                        
                        <div style={{marginBottom:'20px'}}>
                            <p style={{fontWeight:'600', marginBottom:'5px', color: 'var(--dark-muted, #475569)', fontSize: '0.85rem', textTransform: 'uppercase'}}>Grade Solicitada:</p>
                            <div style={{display:'flex', flexWrap:'wrap', gap:'6px'}}>
                                {Object.entries(selectedOrder.sizes_json).map(([key, val]) => (val > 0 && <span key={key} style={{padding:'6px 12px', backgroundColor:'var(--dark-subtle, #f1f5f9)', borderRadius:'6px', fontSize:'0.85rem', border:'1px solid var(--dark-border, #e2e8f0)', color: 'var(--dark-ink, #0F172A)'}}><b>{key}:</b> {val}</span>))}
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
                        
                        <h5 style={{fontSize:'0.85rem', fontWeight:'700', color:'var(--dark-muted, #64748B)', textTransform:'uppercase', letterSpacing:'0.05em', marginBottom:'15px', borderBottom:'1px solid var(--dark-border, #E2E8F0)', paddingBottom:'10px'}}>Histórico de Status</h5>
                        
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
    reducedPadding: '14px 20px',
    mainContainer: { fontFamily: "'Inter', sans-serif", paddingBottom: '40px' },


    tableContainer: { backgroundColor: 'var(--dark-surface, white)', borderRadius: '12px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', overflow: 'hidden', border: '1px solid var(--dark-border, #e2e8f0)', maxWidth: '100%' },
    responsiveTableWrapper: { overflowX: 'auto', WebkitOverflowScrolling: 'touch' }, 
    showMoreFooter: { padding: '16px', display: 'flex', justifyContent: 'center', borderTop: '1px solid var(--dark-border, #e2e8f0)', backgroundColor: 'var(--dark-subtle, #F8FAFC)' },
    showMoreButton: { width: '100%', maxWidth: '360px', minHeight: '44px', border: '1px solid var(--dark-border, #CBD5E1)', borderRadius: '8px', backgroundColor: 'var(--dark-surface, #FFFFFF)', color: 'var(--dark-link, var(--brand-link, #1D4ED8))', fontWeight: '700', fontSize: '0.9rem', cursor: 'pointer' },
    table: { width: '100%', borderCollapse: 'collapse', minWidth: '700px' }, 
    th: { backgroundColor: 'var(--dark-subtle, #f8fafc)', padding: '16px 24px', textAlign: 'left', borderBottom: '1px solid var(--dark-border, #e2e8f0)', color: 'var(--dark-muted, #475569)', fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' },
    td: { padding: '16px 24px', borderBottom: '1px solid var(--dark-border, #e2e8f0)', color: 'var(--dark-ink, #334155)', fontSize: '0.95rem' },
    tr: { transition: 'all 0.15s ease-out' },
    trHover: { backgroundColor: 'var(--dark-subtle, #F8FAFC)' },
    statusBadge: { padding: '6px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: '700', display: 'inline-block', cursor: 'pointer', letterSpacing: '0.02em' },
    iconButton: { backgroundColor: 'transparent', border: 'none', color: 'var(--dark-muted, #64748b)', cursor: 'pointer', padding: '6px', borderRadius: '6px', transition: 'background 0.2s' },
    markDeliveredButton: { background: 'var(--dark-subtle, #F3F4F6)', color: 'var(--dark-muted, #64748B)', border: '1px solid var(--dark-border, #E5E7EB)', borderRadius: '50%', width: '36px', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', boxShadow: '0 1px 2px rgba(0,0,0,0.05)' },
    detailsContainer: { padding: '10px 0' },
    financialGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginBottom: '24px' },
    financialItem: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '14px', borderRadius: '8px', border: '1px solid var(--dark-border, #E2E8F0)', backgroundColor: 'var(--dark-subtle, #F8FAFC)' },
    financialLabel: { color: 'var(--dark-muted, #64748B)', fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase' },
    financialValue: { color: 'var(--dark-ink, #0F172A)', fontSize: '1rem', fontWeight: '800' },
    actionsContainer: { backgroundColor: 'var(--dark-subtle, #f8fafc)', padding: 'clamp(14px, 4vw, 24px)', borderRadius: '12px', marginBottom: '24px', border: '1px solid var(--dark-border, #e2e8f0)' },
    historyTimeline: { position: 'relative', paddingLeft: '24px', borderLeft: '2px solid var(--dark-border, #cbd5e1)', marginLeft: '10px' },
    historyItem: { marginBottom: '28px', position: 'relative' },
    historyDot: { position: 'absolute', left: '-31px', top: '4px', width: '12px', height: '12px', backgroundColor: 'var(--brand, #3b82f6)', borderRadius: '50%', border: '2px solid white', boxShadow:'0 0 0 3px var(--dark-active, var(--brand-soft, #bfdbfe))' },
    historyStatus: { fontWeight: '800', margin: '0 0 4px 0', color: 'var(--dark-ink, #0f172a)', fontSize: '0.95rem' },
    historyInfo: { margin: 0, fontSize: '0.85rem', color: 'var(--dark-muted, #475569)', fontWeight: '500' },
    historyDate: { margin: '4px 0 0 0', fontSize: '0.75rem', color: 'var(--dark-muted, #94a3b8)', fontWeight: '600' }
};

export default WeeklyDeliveries;
