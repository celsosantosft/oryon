import { formatMoney as formatBRL } from '../utils/format';
import { PageHeader, KpiCard } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { Link, useNavigate } from 'react-router-dom';

const THEME = {
    colors: {
        background: 'var(--dark-subtle, #F8FAFC)',
        card: 'var(--dark-surface, #FFFFFF)',
        border: 'var(--dark-border, #E2E8F0)',
        text: { primary: 'var(--dark-ink, #0F172A)', secondary: 'var(--dark-muted, #64748B)', disabled: 'var(--dark-muted, #94A3B8)' },
        brand: { primary: 'var(--dark-link, var(--brand-link, #2563EB))', primaryHover: 'var(--dark-link, var(--brand-link, #1D4ED8))' },
        status: {
            artCreation: '#0284C7', artApproved: '#2563EB', cutting: '#D97706',     
            printing: '#DC2626', sewing: '#7C3AED', quality: '#16A34A',     
            ready: '#059669', zero: '#CBD5E1'         
        }
    }
};



const getRelativeLabel = (dateString) => {
    if (!dateString) return '';
    const parts = dateString.split('-');
    const targetDate = new Date(parts[0], parts[1] - 1, parts[2]); 
    const today = new Date();
    today.setHours(0, 0, 0, 0); 
    const diffTime = targetDate - today;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays === 0) return 'Hoje';
    if (diffDays === 1) return 'Amanhã';
    if (diffDays === -1) return 'Ontem';
    const weekDay = targetDate.toLocaleDateString('pt-BR', { weekday: 'long' });
    return weekDay.charAt(0).toUpperCase() + weekDay.slice(1);
};



const Dashboard = ({ preview = false }) => {
    const { token, API_BASE_URL } = useAuth();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [attempt, setAttempt] = useState(0);
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1000);

    useEffect(() => {
        const handleResize = () => { setIsMobile(window.innerWidth < 1000); };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${API_BASE_URL}/api/dashboard/summary`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal
        }).then(({ data: summary }) => {
            if (!controller.signal.aborted) setData(summary);
        }).catch((requestError) => {
            if (controller.signal.aborted) return;
            console.error('Erro dashboard:', requestError);
            setError(true);
        }).finally(() => {
            if (!controller.signal.aborted) setLoading(false);
        });
        return () => controller.abort();
    }, [API_BASE_URL, token, attempt]);

    if (preview && error) {
        return (
            <div className="dashboard-preview-feedback">
                <p role="alert">Não foi possível carregar o painel.</p>
                <button type="button" onClick={() => {
                    setError(false);
                    setLoading(true);
                    setAttempt((previousAttempt) => previousAttempt + 1);
                }}>Tentar novamente</button>
            </div>
        );
    }

    if (loading || !data) return <div role={preview ? 'status' : undefined} style={{padding:'60px', textAlign:'center', color: THEME.colors.text.secondary}}>Carregando sistema...</div>;

    const maxProductCount = Math.max(1, ...data.productCounts.map(({ count }) => count));

    const formatCurrency = formatBRL;
    const OrderRow = preview ? Link : 'div';

    const getCount = (statusName) => {
        const found = data.statusCounts.find(item => item.status === statusName);
        return found ? found.count : 0;
    };

    const goToStatus = (statusName) => {
        navigate('/orders', { state: { filterBy: statusName } });
    };

    const formatDate = (dateString) => {
        if (!dateString) return '';
        const parts = dateString.split('-');
        if (parts.length === 3) {
            const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0));
            return date.toLocaleDateString('pt-BR');
        }
        return new Date(dateString).toLocaleDateString('pt-BR');
    };

    return (
        <div className={preview ? 'dashboard-preview-content' : undefined} style={{ fontFamily: "'Inter', sans-serif", maxWidth: '1600px', margin: '0 auto', color: THEME.colors.text.primary, paddingBottom: '40px' }}>
            
            <PageHeader title="Painel de Controle" description="Visão geral das operações" icon={<Icons.Dashboard />}  />

            <div className="ds-kpi-grid" >
                <KpiCard  label="Total dos Pedidos" value={formatCurrency(data.totals.active_value || 0)} icon={<Icons.Money />}  />
                <KpiCard  label="Falta Receber" value={formatCurrency(Math.max(0, (data.totals.active_value || 0) - (data.totals.active_paid || 0)))} icon={<Icons.Alert />}  />
                <KpiCard  label="Em Produção" value={data.totals.active_count || 0} icon={<Icons.Box />}  />
                <KpiCard  label="Pedidos Concluídos" value={data.totals.completed_count || 0} icon={<Icons.Check />}  />
            </div>

            <section style={{ marginBottom: '40px' }}>
                <h3 style={styles.sectionTitle}>Fluxo de Produção</h3>
                <div className={preview ? 'dashboard-preview-flow' : undefined} style={{...styles.statusGrid, ...(isMobile ? styles.statusGridMobile : {}), justifyContent: isMobile ? 'space-between' : 'center', gap: isMobile ? '16px 10px' : '32px'}}>
                    <ProductionCircle preview={preview} compact={isMobile} title="Criação de Arte" count={getCount('Criação de Arte')} color={THEME.colors.status.artCreation} onClick={() => goToStatus('Criação de Arte')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Arte Aprovada" count={getCount('Arte Aprovada/Liberada')} color={THEME.colors.status.artApproved} onClick={() => goToStatus('Arte Aprovada/Liberada')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Corte" count={getCount('Corte Iniciado')} color={THEME.colors.status.cutting} onClick={() => goToStatus('Corte Iniciado')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Estampa / Sublim." count={getCount('Impressão/Estampa Iniciada')} color={THEME.colors.status.printing} onClick={() => goToStatus('Impressão/Estampa Iniciada')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Costura" count={getCount('Costura Iniciada')} color={THEME.colors.status.sewing} onClick={() => goToStatus('Costura Iniciada')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Controle Qualidade" count={getCount('Controle de Qualidade')} color={THEME.colors.status.quality} onClick={() => goToStatus('Controle de Qualidade')} />
                    <ProductionCircle preview={preview} compact={isMobile} title="Pronto p/ Envio" count={getCount('Pronto para Envio')} color={THEME.colors.status.ready} onClick={() => goToStatus('Pronto para Envio')} />
                </div>
            </section>

            <div style={isMobile ? styles.bottomGridMobile : styles.bottomGrid}>
                <div style={styles.cardContainer}>
                    <div style={styles.cardHeader}><h3 style={styles.cardTitle}>Produtos em Produção</h3></div>
                    <div style={styles.listContainer}>
                        {data.productCounts.length === 0 ? <p style={{color: THEME.colors.text.secondary, textAlign:'center'}}>{preview && 'Nenhum produto em produção.'}</p> :
                            data.productCounts.map((item, index) => (
                                <div key={index} style={styles.listItem}>
                                    <div style={styles.listLabel}>{item.product_type}</div>
                                    <div style={styles.listBarBg}><div style={{ width: `${preview ? item.count / maxProductCount * 100 : Math.min(item.count * 15, 100)}%`, backgroundColor: 'var(--dark-link, var(--brand, #2563EB))', height: '100%', borderRadius: '4px' }}></div></div>
                                    <div style={styles.listValue}>{item.count}</div>
                                </div>
                            ))
                        }
                    </div>
                </div>

                <div style={{display: 'flex', flexDirection: 'column', gap: '20px'}}>
                    {data.overdueList && (
                        <div className="dashboard-overdue" style={{...styles.cardContainer, borderLeft: '4px solid #DC2626'}}>
                            <div style={styles.cardHeader}>
                                <div style={{display:'flex', alignItems:'center', gap:'8px', color:'var(--dark-red, #DC2626)'}}>
                                    <Icons.Alert /> <h3 style={{...styles.cardTitle, color:'var(--dark-red, #DC2626)'}}>Pedidos Atrasados</h3>
                                </div>
                            </div>
                            {data.overdueList.length === 0 ? (
                                <div style={{padding:'20px', textAlign:'center', color:'var(--dark-emerald, #059669)', fontSize:'0.9rem'}}>Nenhum pedido atrasado!</div>
                            ) : (
                                <div>
                                    {data.overdueList.map((order, idx) => (
                                        <OrderRow
                                            key={idx}
                                            className={preview ? 'dashboard-preview-order' : undefined}
                                            style={styles.overdueItem}
                                            {...(preview ? { to: '/orders' } : { onClick: () => navigate('/orders') })}
                                        >
                                            <div><strong style={{display:'block', color:'var(--dark-ink, #1e293b)'}}>{order.tracking_code}</strong><span style={{fontSize:'0.75rem', color:'var(--dark-muted, #64748b)'}}>{order.client_name}</span></div>
                                            <div style={{textAlign:'right', color:'var(--dark-red, #DC2626)', fontWeight:'700', fontSize:'0.85rem'}}>
                                                {formatDate(order.delivery_date)}
                                                <span style={{display:'block', fontSize:'0.65rem', fontWeight:'400'}}>Vencido</span>
                                            </div>
                                        </OrderRow>
                                    ))}
                                    <button onClick={() => navigate('/orders')} style={styles.viewAllButton}>Visualizar Todos</button>
                                </div>
                            )}
                        </div>
                    )}
                    
                    <div className="dashboard-alert" style={{...styles.cardContainer, borderLeft: '4px solid #F59E0B', display: 'flex', flexDirection: 'column'}}>
                        <div style={styles.cardHeader}>
                            <div style={{display:'flex', alignItems:'center', gap:'8px', color:'#F59E0B'}}>
                                <Icons.Clock /> <h3 style={{...styles.cardTitle, color:'var(--dark-amber, #B45309)'}}>Entregas da Semana</h3>
                            </div>
                        </div>
                        
                        {data.upcomingList && data.upcomingList.length > 0 ? (
                            <div>
                                {data.upcomingList.map((order, idx) => (
                                    <DeliveryCard preview={preview}
                                        key={idx}
                                        order={order}
                                        onClick={() => navigate('/orders')}
                                        formatDate={formatDate}
                                    />
                                ))}
                                <button onClick={() => navigate('/orders')} style={styles.viewAllButton}>Ver Todos <span style={{marginLeft: '4px'}}><Icons.ArrowRight /></span></button>
                            </div>
                        ) : (
                            <div style={{flex: 1, padding: '20px', textAlign: 'center'}}>
                                <p style={{color: 'var(--dark-muted, #64748b)', fontSize: '0.9rem', marginBottom: '15px'}}>Nenhuma entrega urgente para esta semana.</p>
                                <button 
                                    onClick={() => navigate('/orders')} 
                                    style={{...styles.viewAllButton, backgroundColor: 'var(--dark-orange-bg, #FFF7ED)', color: 'var(--dark-amber, #B45309)', border: '1px solid var(--dark-orange-bg, #FED7AA)', borderRadius: '6px'}}
                                >
                                    Ver Cronograma Completo
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

const DeliveryCard = ({ order, onClick, formatDate, preview }) => {
    const [hover, setHover] = useState(false);
    const Row = preview ? Link : 'div';
    const relativeTime = getRelativeLabel(order.delivery_date);

    return (
        <Row
            className={preview ? 'dashboard-preview-order' : undefined}
            {...(preview ? { to: '/orders' } : { onClick })}
            onMouseEnter={preview ? undefined : () => setHover(true)}
            onMouseLeave={preview ? undefined : () => setHover(false)}
            style={{
                ...styles.alertItem,
                cursor: 'pointer',
                backgroundColor: hover ? 'var(--dark-orange-bg, #FFF7ED)' : 'transparent',
                transition: preview ? undefined : 'all 0.2s',
                borderLeft: hover ? '4px solid #F59E0B' : '4px solid transparent',
                paddingLeft: hover ? '16px' : '20px'
            }}
        >
            <div>
                <strong style={{display:'block', color:'var(--dark-ink, #1e293b)'}}>{order.tracking_code}</strong>
                <span style={{fontSize:'0.75rem', color:'var(--dark-muted, #64748b)'}}>{order.client_name}</span>
            </div>
            <div style={{textAlign:'right', color:'var(--dark-amber, #B45309)', fontWeight:'700', fontSize:'0.85rem'}}>
                {formatDate(order.delivery_date)}
                <span style={{display:'block', fontSize:'0.65rem', fontWeight:'600', textTransform: 'uppercase', color: 'var(--dark-orange, #EA580C)'}}>
                    {relativeTime}
                </span>
            </div>
        </Row>
    );
};



const ProductionCircle = ({ title, count, color, onClick, compact = false, preview }) => {
    const [hover, setHover] = useState(false);
    const isZero = count === 0;
    const Stage = preview && !isZero ? 'button' : 'div';
    const finalColor = isZero ? THEME.colors.status.zero : color;
    const textColor = isZero ? (preview ? THEME.colors.text.secondary : THEME.colors.text.disabled) : color;

    return (
        <Stage
            className={preview ? 'dashboard-preview-stage' : undefined}
            onClick={!isZero ? onClick : undefined}
            onMouseEnter={preview ? undefined : () => setHover(true)}
            onMouseLeave={preview ? undefined : () => setHover(false)}
            style={{ 
                ...styles.productionCircleContainer,
                cursor: isZero ? 'default' : 'pointer',
                transform: hover && !isZero ? 'translateY(-4px)' : 'translateY(0)',
                opacity: isZero && !preview ? 0.8 : 1
            }}
        >
            <span className={isZero ? undefined : "production-stage"} style={{
                width: compact ? '68px' : '70px',
                height: compact ? '68px' : '90px',
                borderRadius: '50%',
                border: `2px solid ${finalColor}`,
                ...(isZero ? {} : { "--stage": finalColor }),
                backgroundColor: hover && !isZero ? `${finalColor}1A` : "var(--stage-bg, transparent)",
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: compact ? '8px' : '12px',
                transition: 'all 0.2s ease-out',
                boxShadow: hover && !isZero ? `0 4px 12px ${finalColor}33` : 'none'
            }}>
                <span style={{ fontSize: '1.5rem', fontWeight: '700', color: "var(--stage-ink, " + textColor + ")", letterSpacing: '-0.02em' }}>
                    {count}
                </span>
            </span>
            <span style={{ 
                fontSize: '0.6875rem',
                fontWeight: '600', 
                color: isZero && !preview ? THEME.colors.text.disabled : THEME.colors.text.secondary,
                textAlign: 'center',
                maxWidth: compact ? '76px' : '100px',
                lineHeight: '1.2'
            }}>
                {title}
            </span>
        </Stage>
    );
};

const styles = {


    statusGrid: { display: 'flex', flexWrap: 'wrap', justifyContent: 'center' }, 
    statusGridMobile: { alignItems: 'flex-start' },
    bottomGrid: { display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: '24px', alignItems: 'start' },
    bottomGridMobile: { display: 'flex', flexDirection: 'column', gap: '24px' },
    sectionTitle: { fontSize: '16px', color: THEME.colors.text.primary, marginBottom: '24px', fontWeight: 600 },

    cardContainer: { 
        backgroundColor: THEME.colors.card, 
        borderRadius: '8px', 
        border: `1px solid ${THEME.colors.border}`,
        boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
        overflow: 'hidden'
    },
    cardHeader: { padding: '20px 24px', borderBottom: `1px solid ${THEME.colors.border}` },
    cardTitle: { fontSize: '16px', color: THEME.colors.text.primary, fontWeight: 600, margin: 0 },
    productionCircleContainer: { 
        display: 'flex', 
        flexDirection: 'column', 
        alignItems: 'center', 
        transition: 'all 0.2s ease-out' 
    },
    listContainer: { padding: '24px' },
    listItem: { display: 'flex', alignItems: 'center', marginBottom: '16px' },
    listLabel: { width: '140px', fontSize: '0.875rem', color: THEME.colors.text.secondary, fontWeight: '500' },
    listBarBg: { flex: 1, height: '8px', backgroundColor: 'var(--dark-subtle, #F1F5F9)', borderRadius: '4px', margin: '0 16px' },
    listValue: { fontSize: '0.875rem', fontWeight: '600', color: THEME.colors.text.primary, width: '30px', textAlign: 'right' },
    
    overdueItem: { 
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: `1px solid ${THEME.colors.border}`, cursor: 'pointer' 
    },
    alertItem: { 
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', borderBottom: `1px solid ${THEME.colors.border}` 
    },
    
    viewAllButton: { 
        width: '100%', 
        padding: '14px', 
        backgroundColor: THEME.colors.card, 
        color: THEME.colors.text.secondary, 
        border: 'none', 
        borderTop: `1px solid ${THEME.colors.border}`, 
        cursor: 'pointer', 
        fontWeight: '500', 
        fontSize: '0.875rem', 
        transition: 'background 0.2s', 
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    }
};

export default Dashboard;
