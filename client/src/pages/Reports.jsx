import { formatMoney as formatBRL } from '../utils/format';
import { PageHeader, KpiCard } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';

// ============================================================================
// --- /assets/Icons.js ---
// ============================================================================


// ============================================================================
// --- /utils/formatUtils.js ---
// ============================================================================
export const formatCurrency = (value) => formatBRL(parseFloat(value) || 0);

export const getProfitAnalysis = (profit) => {
    if (profit > 0) return { color: '#10B981', iconKey: 'TrendingUp', text: "Indica Lucro Líquido Positivo." };
    if (profit < 0) return { color: '#EF4444', iconKey: 'TrendingDown', text: "Indica Lucro Líquido Negativo (Prejuízo)." };
    return { color: '#F59E0B', iconKey: 'Money', text: "Resultado Financeiro Zero." };
};

// ============================================================================
// --- /services/reportService.js ---
// ============================================================================
const ReportService = {
    getHeaders: (token) => ({ headers: { Authorization: `Bearer ${token}` } }),
    fetchProfit: (api, token) => axios.get(`${api}/api/reports/profit`, ReportService.getHeaders(token))
};

// ============================================================================
// --- /hooks/useReports.js ---
// ============================================================================
const useReports = (API_BASE_URL, token) => {
    const [state, setState] = useState({ data: { revenue: 0, cost: 0, profit: 0 }, loading: true, error: null });

    const loadReportData = useCallback(async () => {
        if (!token) return;
        setState(prev => ({ ...prev, loading: true, error: null }));
        
        try {
            const response = await ReportService.fetchProfit(API_BASE_URL, token);
            const r = response.data.revenue || 0;
            const c = response.data.cost || 0;
            
            setState({
                data: { revenue: r, cost: c, profit: r - c },
                loading: false,
                error: null
            });
        } catch (error) {
            console.error("Erro ao carregar relatórios:", error);
            setState(prev => ({ ...prev, loading: false, error: 'Erro ao carregar dados financeiros. Verifique o console.' }));
        }
    }, [API_BASE_URL, token]);

    useEffect(() => { loadReportData(); }, [loadReportData]);

    return { ...state, refreshReports: loadReportData };
};

// ============================================================================
// --- /components/reports/FinancialCard.jsx ---
// ============================================================================
const FinancialCard = ({ title, value, icon, footerText }) => <KpiCard label={title} value={value} icon={icon} detail={footerText} />;

// ============================================================================
// --- /components/reports/Reports.jsx (Main Component) ---
// ============================================================================
const Reports = () => {
    const { token, API_BASE_URL } = useAuth();
    const { data, loading, error } = useReports(API_BASE_URL, token);
    
    // Memoizamos a análise de lucro para evitar recálculos em re-renders
    const profitStatus = useMemo(() => getProfitAnalysis(data.profit), [data.profit]);

    if (loading) return <div style={styles.loading}>Carregando Relatórios Financeiros...</div>;
    if (error) return <div style={styles.error}>{error}</div>;

    return (
        <div style={styles.mainContainer}>
            
            {/* CABEÇALHO */}
            <PageHeader title="Relatórios" description="Resultado dos pedidos concluídos" icon={<Icons.Statement />}  />

            {/* GRID DE KPIS FINANCEIROS */}
            <div style={styles.grid}>
                <FinancialCard
                    title="Receita (Venda Total)"
                    value={formatCurrency(data.revenue)}
                    icon={Icons.Money()}
                    color="var(--dark-link, var(--brand-link, #2563EB))"
                    footerText="Soma do Preço Total de pedidos concluídos."
                />

                <FinancialCard
                    title="Custo (Estimado)"
                    value={formatCurrency(data.cost)}
                    icon={Icons.Money()}
                    color="var(--dark-amber, #D97706)"
                    footerText="Soma do Custo Estimado de pedidos concluídos."
                />

                <FinancialCard
                    title="Lucro Líquido"
                    value={formatCurrency(data.profit)}
                    icon={Icons[profitStatus.iconKey]()} // Renderiza o ícone dinamicamente baseado na chave
                    color={profitStatus.color}
                    footerText={profitStatus.text}
                />
            </div>

            {/* SEÇÃO FUTURA PARA GRÁFICOS */}
            <section style={styles.section}>
                <h3 style={styles.sectionTitle}>Análise Histórica (Funcionalidade Futura)</h3>
                <div style={styles.placeholder}>
                    Gráficos de Receita vs. Custo ao longo do tempo serão adicionados aqui.
                </div>
            </section>

        </div>
    );
};

// ============================================================================
// --- Global Styles ---
// ============================================================================
const styles = {
    mainContainer: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '40px' },
    loading: { padding: '40px', textAlign: 'center', color: 'var(--dark-muted, #64748b)', fontFamily: "'Inter', sans-serif" },
    error: { padding: '20px', color: '#EF4444', backgroundColor: 'var(--dark-red-bg, #FEE2E2)', border: '1px solid var(--dark-red-bg, #FECACA)', borderRadius: '8px', textAlign: 'center', fontWeight: '600' },
    



    
    // GRID e Responsividade
    grid: { 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', 
        gap: '24px', 
        marginBottom: '40px' 
    },
    
    // Cards Financeiros




    
    section: { marginBottom: '30px' },
    sectionTitle: { fontSize: '16px', fontWeight: 600, color: 'var(--dark-ink, #0F172A)', marginBottom: '15px' },
    placeholder: { 
        backgroundColor: 'var(--dark-border, #E2E8F0)',
        color: 'var(--dark-muted, #64748B)',
        padding: '40px', 
        borderRadius: '8px', 
        textAlign: 'center',
        fontSize: '1rem'
    }
};

export default Reports;