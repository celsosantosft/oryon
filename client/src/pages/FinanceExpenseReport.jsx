import { pluralize, formatMoney as formatBRL } from '../utils/format';
import { Icons } from '../components/Icons';
import { useFinancePreview, useFinanceApi, useFinanceNavigate } from '../utils/financePreview';
import '../components/finance-overview.css';
import { Button, Card, DatePicker, EmptyState, FilterBar, MetricCard as SharedMetricCard, PageHeader, ProgressBar, SearchInput, SectionHeader, Select, StatusBadge } from '../components/oryon/ui';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis, Area, AreaChart } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { financeDay } from '../utils/financeEntry';
import { addDays, formatDateInput, parseDateFromInput } from '../utils/financeIntelligence';



const currentMonth = () => {
    const today = financeDay();
    return { start_date: today.slice(0, 8) + '01', end_date: today };
};

const formatMoney = (value) => formatBRL(value);
const formatShortMoney = (value) => {
    const parsed = Number(value) || 0;
    if (parsed >= 1000) return `R$ ${(parsed / 1000).toFixed(1)}k`;
    return `R$ ${parsed.toFixed(0)}`;
};
const formatDate = (dateStr) => {
    if (!dateStr || dateStr === 'Sem data') return 'Sem data';
    const [year, month, day] = dateStr.split('-');
    return `${day}/${month}/${year}`;
};

const FinanceExpenseReport = () => {
    const preview = useFinancePreview();
    const api = useFinanceApi();
    const { token, API_BASE_URL } = useAuth();
    const navigate = useFinanceNavigate();

    const [accounts, setAccounts] = useState([]);
    const [report, setReport] = useState({ summary: {}, categoryData: [], methodData: [], dailyData: [], transactions: [] });
    const [loading, setLoading] = useState(false);

    const [filters, setFilters] = useState(() => ({
        ...currentMonth(),
        account_id: 'all',
        status: 'all',
        payment_method: 'all',
        search: ''
    }));

    const expenseAccounts = useMemo(() => accounts.filter(account => account.type === 'Despesa'), [accounts]);

    const selectedCategoryName = useMemo(() => {
        if (filters.account_id === 'all') return 'Todas as categorias';
        if (filters.account_id === 'uncategorized') return 'Geral/Sem Categoria';
        const account = expenseAccounts.find(item => String(item.id) === String(filters.account_id));
        return account?.name || 'Categoria selecionada';
    }, [expenseAccounts, filters.account_id]);

    const fetchAccounts = useCallback(async () => {
        const response = await api.get(`${API_BASE_URL}/api/finance/accounts`, { headers: { Authorization: `Bearer ${token}` } });
        setAccounts(response.data || []);
    }, [API_BASE_URL, token]);

    const fetchReport = useCallback(async () => {
        setLoading(true);
        try {
            const params = {};
            Object.entries(filters).forEach(([key, value]) => {
                if (value && value !== 'all') params[key] = value;
            });

            const response = await api.get(`${API_BASE_URL}/api/finance/expense-report`, {
                headers: { Authorization: `Bearer ${token}` },
                params
            });

            setReport(response.data || { summary: {}, categoryData: [], methodData: [], dailyData: [], transactions: [] });
        } catch (error) {
            console.error('Erro ao carregar relatório de saídas', error);
        } finally {
            setLoading(false);
        }
    }, [API_BASE_URL, token, filters]);

    useEffect(() => {
        fetchAccounts();
        fetchReport();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const updateFilter = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));

    const setPeriod = (period) => {
        const todayStr = financeDay();
        if (period === 'today') {
            setFilters(prev => ({ ...prev, start_date: todayStr, end_date: todayStr }));
            return;
        }

        if (period === 'month') {
            setFilters(prev => ({ ...prev, ...currentMonth() }));
            return;
        }

        if (period === '90') {
            const base = addDays(parseDateFromInput(todayStr), -89);
            setFilters(prev => ({ ...prev, start_date: formatDateInput(base), end_date: todayStr }));
        }
    };

    const clearFilters = () => {
        setFilters({
            start_date: '',
            end_date: '',
            account_id: 'all',
            status: 'all',
            payment_method: 'all',
            search: ''
        });
    };

    const exportCsv = () => {
        const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
        const headers = ['Data', 'Descricao', 'Categoria', 'Forma', 'Status', 'Valor'];
        const rows = report.transactions.map(item => [
            formatDate(item.movement_date),
            item.description,
            item.account_name || 'Geral/Sem Categoria',
            item.payment_method || 'Sem forma definida',
            item.status,
            Number(item.amount || 0).toFixed(2).replace('.', ',')
        ]);
        const csv = [headers, ...rows].map(row => row.map(escape).join(';')).join('\r\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', `relatorio-saidas-${financeDay()}.csv`);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
    };

    const summary = report.summary || {};
    const transactions = report.transactions || [];
    const categoryData = report.categoryData || [];
    const methodData = report.methodData || [];
    const dailyData = report.dailyData || [];
    const currentMethodOptions = methodData.map(item => item.name).filter(Boolean);

    return (
        <div className="finance-page" style={styles.page}>
            <PageHeader icon={<Icons.Statement />} className="ds-finance-heading" title={preview ? "Relatório de despesas" : "Relatório de saídas"}
                description="Despesas pagas por data de baixa e pendências por vencimento."
                actions={<>
                    <Button variant="outline" onClick={() => navigate('/finance/transactions')}>Ir para transações</Button>
                    <Button onClick={exportCsv} icon={Icons.Download()}>Exportar CSV</Button>
                </>} />

            <Card className="ds-finance-filter">
                <SectionHeader title="Filtros" />
                <div style={styles.quickPeriods}>
                    <button onClick={() => setPeriod('today')} style={styles.chipButton}>Hoje</button>
                    <button onClick={() => setPeriod('month')} style={styles.chipButton}>Mês atual</button>
                    <button onClick={() => setPeriod('90')} style={styles.chipButton}>Últimos 90 dias</button>
                    <button className="finance-action" onClick={clearFilters} style={styles.clearButton}>Limpar filtros</button>
                </div>

                <FilterBar className="ds-finance-expense-fields">
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        Início
                        <DatePicker value={filters.start_date} onChange={(event) => updateFilter('start_date', event.target.value)} />
                    </label>
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        Fim
                        <DatePicker value={filters.end_date} onChange={(event) => updateFilter('end_date', event.target.value)} />
                    </label>
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        Categoria
                        <Select value={filters.account_id} onChange={(event) => updateFilter('account_id', event.target.value)}>
                            <option value="all">Todas as categorias</option>
                            <option value="uncategorized">Geral/Sem Categoria</option>
                            {expenseAccounts.map(account => <option key={account.id} value={account.id}>{account.name}</option>)}
                        </Select>
                    </label>
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        {preview ? "Situação" : "Status"}
                        <Select value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
                            <option value="all">Todos</option>
                            <option value="Pago">Pago</option>
                            <option value="Pendente">Pendente</option>
                        </Select>
                    </label>
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        {preview ? "Forma de pagamento" : "Forma"}
                        <Select value={filters.payment_method} onChange={(event) => updateFilter('payment_method', event.target.value)}>
                            <option value="all">Todas</option>
                            <option value="uncategorized">Sem forma definida</option>
                            {currentMethodOptions.map(method => <option key={method} value={method}>{method}</option>)}
                        </Select>
                    </label>
                    <label className="finance-field-label" style={styles.fieldLabel}>
                        Buscar
                        <SearchInput label="Pesquisar saídas" value={filters.search} onChange={event => updateFilter('search', event.target.value)} placeholder="Descrição, categoria ou forma" />
                    </label>
                </FilterBar>

                <Button variant="secondary" onClick={fetchReport} busy={loading}>
                    {loading ? 'Atualizando…' : 'Aplicar filtros'}
                </Button>
            </Card>

            <div className="finance-metrics" style={styles.heroGrid}>
                <SharedMetricCard icon={<Icons.Statement />} className="finance-metric-featured" label="Despesas no período" value={formatMoney(summary.total)}
                    detail={`${selectedCategoryName} · ${pluralize(summary.count || 0, 'lançamento')}`} />
                <MetricCard icon={Icons.Wallet()} label="Pago" value={formatMoney(summary.paid)} accent="var(--dark-emerald, #047857)" />
                <MetricCard icon={Icons.Trend()} label="Pendente" value={formatMoney(summary.pending)} accent="var(--dark-amber, #B45309)" />
                <MetricCard icon={Icons.Card()} label={preview ? "Valor médio por despesa" : "Ticket médio"} value={formatMoney(summary.average)} accent="var(--dark-link, var(--brand-link, #2563EB))" />
            </div>

            <div style={styles.insightsGrid}>
                <InsightCard label="Maior saída" value={summary.highest ? formatMoney(summary.highest.amount) : formatMoney(0)} detail={summary.highest?.description || 'Nenhum lançamento'} />
                <InsightCard label="Categoria principal" value={summary.top_category?.name || 'Sem dados'} detail={summary.top_category ? `${summary.top_category.percent}% do total` : 'Sem categoria dominante'} />
                <InsightCard label="Forma mais usada" value={summary.top_method?.name || 'Sem dados'} detail={summary.top_method ? `${pluralize(summary.top_method.count, 'lançamento')}` : 'Sem forma definida'} />
            </div>

            <div style={styles.contentGrid}>
                <section className="finance-panel" style={styles.card}>
                    <div style={styles.cardHeader}>
                        <h2 className="finance-section-title" style={styles.sectionTitle}>{preview ? 'Despesas por categoria' : 'Segmentação por Categoria'}</h2>
                        <span style={styles.smallMuted}>{preview ? 'Selecione uma categoria para filtrar' : 'Clique para filtrar'}</span>
                    </div>

                    <div style={styles.categoryList}>
                        {categoryData.length === 0 && (preview ? <EmptyState title="Nenhuma despesa neste recorte" description="Altere o período ou limpe os filtros." /> : <div style={styles.emptyState}>Nenhuma saída no filtro atual.</div>)}
                        {categoryData.map(item => {
                            const value = item.id ? String(item.id) : 'uncategorized';
                            const active = String(filters.account_id) === value;
                            return (
                                <button key={item.name} onClick={() => updateFilter('account_id', active ? 'all' : value)} style={{ ...styles.categoryButton, ...(active ? styles.categoryButtonActive : {}) }}>
                                    <div style={styles.categoryButtonTop}>
                                        <span>{item.name}</span>
                                        <strong>{formatMoney(item.total)}</strong>
                                    </div>
                                    {preview ? <ProgressBar value={item.percent} label={`Participação de ${item.name}`} /> : <div style={styles.progressTrack}>
                                        <div style={{ ...styles.progressFill, width: `${Math.min(item.percent, 100)}%` }} />
                                    </div>}
                                    <div style={styles.categoryButtonBottom}>{pluralize(item.count, 'lançamento')} · {item.percent}%</div>
                                </button>
                            );
                        })}
                    </div>
                </section>

                <section className="finance-panel" style={styles.card}>
                    <div style={styles.cardHeader}>
                        <h2 className="finance-section-title" style={styles.sectionTitle}>Evolução de Saídas</h2>
                        <span style={styles.smallMuted}>Base caixa/vencimento</span>
                    </div>
                    <div style={styles.chartBox}>
                        {dailyData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={dailyData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--dark-border, #E2E8F0)" />
                                    <XAxis dataKey="name" tickFormatter={formatDate} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <YAxis tickFormatter={formatShortMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 11 }} axisLine={false} tickLine={false} width={55} />
                                    <Tooltip formatter={(value) => formatMoney(value)} labelFormatter={formatDate} contentStyle={styles.tooltip} />
                                    <Area isAnimationActive={preview ? false : undefined} type="monotone" dataKey="total" stroke={preview ? 'var(--finance-chart-negative)' : 'var(--dark-red, #DC2626)'} fill={preview ? 'var(--oryon-warning-bg)' : 'var(--dark-red-bg, #FEE2E2)'} strokeWidth={3} />
                                </AreaChart>
                            </ResponsiveContainer>
                        ) : <div style={styles.emptyState}>Sem dados para o gráfico.</div>}
                    </div>
                </section>
            </div>

            <div style={styles.contentGrid}>
                <section className="finance-panel" style={styles.card}>
                    <div style={styles.cardHeader}>
                        <h2 className="finance-section-title" style={styles.sectionTitle}>Formas de Pagamento</h2>
                        <span style={styles.smallMuted}>Pix, dinheiro, máquina</span>
                    </div>
                    <div style={styles.chartBox}>
                        {methodData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={methodData} layout="vertical" margin={{ top: 10, right: 12, left: 15, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--dark-border, #E2E8F0)" />
                                    <XAxis type="number" tickFormatter={formatShortMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 11 }} axisLine={false} tickLine={false} />
                                    <YAxis dataKey="name" type="category" tick={{ fill: 'var(--dark-ink, #334155)', fontSize: 11 }} axisLine={false} tickLine={false} width={105} />
                                    <Tooltip formatter={(value) => formatMoney(value)} contentStyle={styles.tooltip} cursor={{ fill: 'var(--dark-subtle, #F8FAFC)' }} />
                                    <Bar isAnimationActive={preview ? false : undefined} dataKey="total" fill={preview ? 'var(--finance-chart-positive)' : '#0EA5E9'} radius={[0, 6, 6, 0]} barSize={18} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : <div style={styles.emptyState}>Nenhuma forma registrada.</div>}
                    </div>
                </section>

                <section className="finance-panel" style={styles.statementCard}>
                    <div style={styles.cardHeader}>
                        <h2 className="finance-section-title" style={styles.sectionTitle}>Extrato de Saídas</h2>
                        <span style={styles.smallMuted}>{transactions.length} movimento(s)</span>
                    </div>

                    <div style={styles.statementList}>
                        {transactions.length === 0 && <div style={styles.emptyState}>Nenhuma saída encontrada.</div>}
                        {transactions.map(item => (
                            <div key={item.id} style={styles.statementRow}>
                                <div style={styles.datePill}>{formatDate(item.movement_date)}</div>
                                <div style={styles.rowIcon}>{Icons.ArrowDown()}</div>
                                <div style={styles.rowContent}>
                                    <div style={styles.rowTitle}>{item.description}</div>
                                    <div style={styles.rowMeta}>
                                        <span>{item.account_name || 'Geral/Sem Categoria'}</span>
                                        <span>{item.payment_method || 'Sem forma definida'}</span>
                                        <StatusBadge tone={item.status === 'Pago' ? 'success' : 'warning'}>{item.status}</StatusBadge>
                                    </div>
                                </div>
                                <div style={styles.amountOut}>- {formatMoney(item.amount)}</div>
                            </div>
                        ))}
                    </div>
                </section>
            </div>
        </div>
    );
};

const MetricCard = ({ icon, label, value }) => <SharedMetricCard icon={icon} label={label} value={value} />;

const InsightCard = ({ label, value, detail }) => (
    <div style={styles.insightCard}>
        <div style={styles.insightLabel}>{label}</div>
        <div style={styles.insightValue}>{value}</div>
        <div style={styles.insightDetail}>{detail}</div>
    </div>
);

const styles = {
    page: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '44px', color: 'var(--dark-ink, #0F172A)' },
    quickPeriods: { display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '14px' },
    chipButton: { border: '1px solid var(--dark-border, #D9E2EC)', backgroundColor: 'var(--dark-subtle, #F8FAFC)', color: 'var(--dark-ink, #334155)', padding: '8px 12px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' },
    clearButton: { border: '1px solid var(--dark-red-bg, #FECACA)', backgroundColor: 'var(--dark-red-bg, #FEF2F2)', color: 'var(--dark-red, #B91C1C)', padding: '8px 12px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' },
    fieldLabel: { display: 'flex', flexDirection: 'column', gap: '6px', color: 'var(--dark-muted, #475569)', fontSize: '0.78rem', fontWeight: '800', textTransform: 'uppercase' },
    heroGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' },








    insightsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '16px' },
    insightCard: { backgroundColor: 'var(--dark-subtle, #F8FAFC)', border: '1px solid var(--dark-border, #E2E8F0)', borderRadius: '8px', padding: '16px' },
    insightLabel: { color: 'var(--dark-muted, #64748B)', fontSize: '0.78rem', fontWeight: '800', textTransform: 'uppercase' },
    insightValue: { marginTop: '6px', color: 'var(--dark-ink, #0F172A)', fontSize: '1.1rem', fontWeight: '900', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    insightDetail: { marginTop: '4px', color: 'var(--dark-muted, #64748B)', fontSize: '0.84rem', fontWeight: '600', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    contentGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', marginBottom: '16px' },
    card: { backgroundColor: 'var(--dark-surface, white)', border: '1px solid var(--dark-border, #E2E8F0)', borderRadius: '8px', padding: '18px', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)' },
    statementCard: { backgroundColor: 'var(--dark-surface, white)', border: '1px solid var(--dark-border, #E2E8F0)', borderRadius: '8px', padding: '18px', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.05)' },
    cardHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' },
    sectionTitle: { margin: 0, color: 'var(--dark-ink, #0F172A)', fontSize: '16px', fontWeight: 600 },
    smallMuted: { color: 'var(--dark-muted, #64748B)', fontSize: '0.78rem', fontWeight: '700' },
    categoryList: { display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '390px', overflowY: 'auto', paddingRight: '2px' },
    categoryButton: { textAlign: 'left', border: '1px solid var(--dark-border, #E2E8F0)', backgroundColor: 'var(--dark-surface, #FFFFFF)', borderRadius: '8px', padding: '12px', cursor: 'pointer' },
    categoryButtonActive: { borderColor: '#0EA5E9', backgroundColor: 'var(--dark-sky-bg, #F0F9FF)' },
    categoryButtonTop: { display: 'flex', justifyContent: 'space-between', gap: '12px', color: 'var(--dark-ink, #0F172A)', fontSize: '0.9rem', fontWeight: '850' },
    categoryButtonBottom: { color: 'var(--dark-muted, #64748B)', fontSize: '0.78rem', fontWeight: '700', marginTop: '7px' },
    progressTrack: { height: '7px', backgroundColor: 'var(--dark-border, #E2E8F0)', borderRadius: '8px', overflow: 'hidden', marginTop: '10px' },
    progressFill: { height: '100%', backgroundColor: '#0EA5E9', borderRadius: '8px' },
    chartBox: { width: '100%', height: '305px' },
    tooltip: { borderRadius: '8px', border: '1px solid var(--dark-border, #E2E8F0)', boxShadow: '0 8px 16px rgba(15, 23, 42, 0.08)' },
    statementList: { display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '420px', overflowY: 'auto', paddingRight: '2px' },
    statementRow: { display: 'grid', gridTemplateColumns: '88px 36px minmax(0, 1fr) auto', gap: '10px', alignItems: 'center', border: '1px solid var(--dark-border, #E2E8F0)', borderRadius: '8px', padding: '10px', backgroundColor: 'var(--dark-surface, #FFFFFF)' },
    datePill: { color: 'var(--dark-muted, #475569)', backgroundColor: 'var(--dark-subtle, #F8FAFC)', border: '1px solid var(--dark-border, #E2E8F0)', borderRadius: '8px', padding: '7px 8px', fontSize: '0.75rem', fontWeight: '800', textAlign: 'center' },
    rowIcon: { width: '34px', height: '34px', borderRadius: '8px', backgroundColor: 'var(--dark-red-bg, #FEF2F2)', color: 'var(--dark-red, #DC2626)', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    rowContent: { minWidth: 0 },
    rowTitle: { color: 'var(--dark-ink, #0F172A)', fontWeight: '850', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
    rowMeta: { display: 'flex', gap: '8px', flexWrap: 'wrap', color: 'var(--dark-muted, #64748B)', fontSize: '0.76rem', fontWeight: '700', marginTop: '4px' },
    amountOut: { color: 'var(--dark-red, #DC2626)', fontWeight: '900', whiteSpace: 'nowrap' },
    emptyState: { minHeight: '140px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--dark-muted, #94A3B8)', fontWeight: '700', textAlign: 'center' }
};

export default FinanceExpenseReport;
