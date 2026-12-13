import { pluralize } from '../utils/format.js';
import { Icons } from '../components/Icons';
import { useFinancePreview, useFinanceApi, useFinanceNavigate } from '../utils/financePreview';
import FinanceOverviewHeader, { FinancePeriodFilter } from '../components/FinanceOverviewHeader';
import FinanceDashboardPreview from '../components/FinanceDashboardPreview';
import { Button, MetricCard, PageHeader, Skeleton, StatusBadge } from '../components/oryon/ui';
import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Line,
    LineChart,
    Pie,
    PieChart,
    ReferenceLine,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis
} from 'recharts';
import {
    INITIAL_CASH_SUMMARY,
    buildPresetRange,
    calculateRangeInsights,
    clampPercentage,
    formatCalendarDate,
    formatCompactMoney,
    formatMoney,
    formatPercent,
    formatPercentPtBr,
    getDaysBetweenInclusive,
    getPeriodLabel,
    normalizeNumber,
    sanitizeCustomRange
} from '../utils/financeIntelligence';

const DONUT_COLORS = ['#3B82F6', '#FDBA74', '#CBD5E1'];
const CHART_COLORS = {
    income: '#3B82F6',
    incomeFill: 'var(--dark-link, var(--brand-link, #60A5FA))',
    expense: '#FB923C',
    result: 'var(--dark-link, #1E3A8A)',
    goal: 'var(--dark-muted, #334155)',
    annual: '#0F766E'
};



const GlassStatCard = ({ icon, label, value, helper, accent }) => (
    <MetricCard icon={icon} label={label} value={value} detail={helper}>
        {accent && <div><StatusBadge tone="neutral">{accent}</StatusBadge></div>}
    </MetricCard>
);

const MetricRow = ({ label, value, tone = 'var(--dark-ink, #0F172A)' }) => (
    <div style={styles.metricRow}>
        <span style={styles.metricLabel}>{label}</span>
        <strong style={{ ...styles.metricValue, color: tone }}>{value}</strong>
    </div>
);

const MovementItem = ({ item }) => {
    const isIncome = item.type === 'Receita';

    return (
        <div className="movement-row">
            <div style={{
                ...styles.movementIcon,
                backgroundColor: isIncome ? 'color-mix(in srgb, var(--dark-link, var(--brand, rgb(59, 130, 246))) 14%, transparent)' : 'rgba(251, 146, 60, 0.14)',
                color: isIncome ? CHART_COLORS.income : CHART_COLORS.expense
            }}>
                {isIncome ? Icons.TrendUp() : Icons.TrendDown()}
            </div>

            <div style={styles.movementBody}>
                <div style={styles.movementHeader}>
                    <span style={styles.movementTitle}>{item.description}</span>
                    <span style={{ ...styles.movementAmount, color: isIncome ? CHART_COLORS.income : CHART_COLORS.expense }}>
                        {isIncome ? '' : '- '}{formatMoney(item.amount)}
                    </span>
                </div>
                <div style={styles.movementMeta}>
                    <span>{item.account_name || (isIncome ? 'Receita' : 'Despesa')}</span>
                    <span>{formatCalendarDate(item.displayDate)}</span>
                </div>
            </div>
        </div>
    );
};

const FinanceDashboard = () => {
    const preview = useFinancePreview();
    const displayPercent = preview ? formatPercentPtBr : formatPercent;
    const api = useFinanceApi();
    const { token, API_BASE_URL } = useAuth();
    const navigate = useFinanceNavigate();

    const [annualCash, setAnnualCash] = useState(INITIAL_CASH_SUMMARY);
    const [transactions, setTransactions] = useState([]);
    const [loadingAnnual, setLoadingAnnual] = useState(true);
    const [loadingTransactions, setLoadingTransactions] = useState(true);
    const [annualError, setAnnualError] = useState('');
    const [transactionsError, setTransactionsError] = useState('');
    const [lastUpdated, setLastUpdated] = useState('');
    const [metaMensal, setMetaMensal] = useState(15000);
    const [metaAnual, setMetaAnual] = useState(180000);
    const [metaYear, setMetaYear] = useState(String(new Date().getFullYear()));
    const [selectedPreset, setSelectedPreset] = useState('current-month');
    const [customRange, setCustomRange] = useState(buildPresetRange('current-month'));
    const [relativeNow, setRelativeNow] = useState(Date.now);

    useEffect(() => {
        const loadGoalSettings = async () => {
            try {
                const response = await api.get(`${API_BASE_URL}/api/finance/goal-settings`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (response.data?.revenue) setMetaMensal(Number(response.data.revenue));
                if (response.data?.revenue_annual) setMetaAnual(Number(response.data.revenue_annual));
            } catch {
                const savedGoals = localStorage.getItem('production_goals');
                if (!savedGoals) return;

                try {
                    const parsed = JSON.parse(savedGoals);
                    if (parsed.revenue) setMetaMensal(parsed.revenue);
                    if (parsed.revenue_annual) setMetaAnual(parsed.revenue_annual);
                } catch (storageError) {
                    console.error('Erro ao ler metas', storageError);
                }
            }
        };

        loadGoalSettings();
    }, [API_BASE_URL, api, token]);

    useEffect(() => {
        if (selectedPreset === 'custom') return undefined;
        const interval = setInterval(() => setRelativeNow(Date.now()), 60000);
        return () => clearInterval(interval);
    }, [selectedPreset]);

    const activeRange = useMemo(() => (
        selectedPreset === 'custom'
            ? sanitizeCustomRange(customRange)
            : buildPresetRange(selectedPreset, new Date(relativeNow))
    ), [selectedPreset, customRange, relativeNow]);

    const rangeDays = useMemo(
        () => getDaysBetweenInclusive(activeRange.startDate, activeRange.endDate),
        [activeRange]
    );

    const periodLabel = useMemo(
        () => getPeriodLabel(selectedPreset, activeRange),
        [selectedPreset, activeRange]
    );

    useEffect(() => {
        let cancelled = false;

        const fetchAnnual = async () => {
            setLoadingAnnual(true);
            try {
                const response = await api.get(`${API_BASE_URL}/api/finance/cash-summary`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (!cancelled) {
                    setAnnualCash(response.data || INITIAL_CASH_SUMMARY);
                    setAnnualError('');
                }
            } catch (error) {
                console.error('Erro ao carregar visão anual', error);
                if (!cancelled) setAnnualError('Não foi possível carregar a visão anual.');
            } finally {
                if (!cancelled) setLoadingAnnual(false);
            }
        };

        fetchAnnual();

        return () => {
            cancelled = true;
        };
    }, [API_BASE_URL, api, token]);

    useEffect(() => {
        let cancelled = false;

        const fetchTransactions = async () => {
            setLoadingTransactions(true);
            try {
                const response = await api.get(`${API_BASE_URL}/api/finance/transactions`, {
                    headers: { Authorization: `Bearer ${token}` },
                    params: {
                        status: 'Pago',
                        start_date: activeRange.startDate,
                        end_date: activeRange.endDate
                    }
                });

                if (!cancelled) {
                    setTransactions(response.data || []);
                    setTransactionsError('');
                    setLastUpdated(new Intl.DateTimeFormat('pt-BR', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit'
                    }).format(new Date()));
                }
            } catch (error) {
                console.error('Erro ao carregar transações do período', error);
                if (!cancelled) setTransactionsError('Não foi possível carregar o período selecionado.');
            } finally {
                if (!cancelled) setLoadingTransactions(false);
            }
        };

        fetchTransactions();

        return () => {
            cancelled = true;
        };
    }, [API_BASE_URL, api, token, activeRange]);

    const handleRefresh = async () => {
        setLoadingAnnual(true);
        setLoadingTransactions(true);

        try {
            const [annualResponse, transactionsResponse] = await Promise.all([
                api.get(`${API_BASE_URL}/api/finance/cash-summary`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                api.get(`${API_BASE_URL}/api/finance/transactions`, {
                    headers: { Authorization: `Bearer ${token}` },
                    params: {
                        status: 'Pago',
                        start_date: activeRange.startDate,
                        end_date: activeRange.endDate
                    }
                })
            ]);

            setAnnualCash(annualResponse.data || INITIAL_CASH_SUMMARY);
            setTransactions(transactionsResponse.data || []);
            setAnnualError('');
            setTransactionsError('');
            setLastUpdated(new Intl.DateTimeFormat('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit'
            }).format(new Date()));
        } catch (error) {
            console.error('Erro ao atualizar dashboard', error);
            setTransactionsError('Não foi possível atualizar o dashboard agora.');
        } finally {
            setLoadingAnnual(false);
            setLoadingTransactions(false);
        }
    };

    const rangeInsights = useMemo(
        () => calculateRangeInsights(transactions, rangeDays),
        [transactions, rangeDays]
    );

    const annualYears = useMemo(() => {
        const currentYear = new Date().getFullYear();
        const years = new Set();

        annualCash.monthlyData.forEach((item) => {
            if (item?.name) years.add(item.name.slice(0, 4));
        });

        for (let year = currentYear - 1; year <= currentYear + 2; year += 1) {
            years.add(String(year));
        }

        return Array.from(years).sort();
    }, [annualCash.monthlyData]);

    const annualChartData = useMemo(() => {
        const monthNames = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
        return monthNames.map((monthLabel, index) => {
            const monthNumber = String(index + 1).padStart(2, '0');
            const monthKey = `${metaYear}-${monthNumber}`;
            const found = annualCash.monthlyData.find((item) => item.name === monthKey);
            const receitas = normalizeNumber(found?.Receitas);
            const despesas = normalizeNumber(found?.Despesas);

            return {
                name: monthLabel,
                key: monthKey,
                Receitas: receitas,
                Despesas: despesas,
                Resultado: receitas - despesas,
                Meta: metaMensal
            };
        });
    }, [annualCash.monthlyData, metaMensal, metaYear]);

    const annualRevenue = useMemo(
        () => annualChartData.reduce((total, item) => total + item.Receitas, 0),
        [annualChartData]
    );

    const annualResult = useMemo(
        () => annualChartData.reduce((total, item) => total + item.Resultado, 0),
        [annualChartData]
    );

    const targetForPeriod = selectedPreset === 'current-month'
        ? metaMensal
        : metaMensal * (rangeDays / 30);
    const progressPeriod = targetForPeriod > 0 ? (rangeInsights.receitas / targetForPeriod) * 100 : 0;
    const annualProgress = metaAnual > 0 ? (annualRevenue / metaAnual) * 100 : 0;
    const remainingPeriod = Math.max(targetForPeriod - rangeInsights.receitas, 0);
    const remainingAnnual = Math.max(metaAnual - annualRevenue, 0);

    const donutData = rangeInsights.volume > 0
        ? [
            { name: 'Entradas', value: rangeInsights.receitas },
            { name: 'Saídas', value: rangeInsights.despesas }
        ]
        : [{ name: 'Sem dados', value: 1 }];

    const loading = (loadingAnnual || loadingTransactions) && annualCash.monthlyData.length === 0 && transactions.length === 0;
    const errorMessage = annualError || transactionsError;

    if (loading) {
        if (preview) return <div className="ds-page">
            <PageHeader icon={<Icons.Chart />} title="Visão geral do caixa" />
            <Skeleton label="Carregando indicadores do caixa" />
            <Skeleton label="Carregando movimentações do período" />
        </div>;
        return <div style={styles.loadingState}>Carregando dashboard financeiro...</div>;
    }

    if (preview) return <FinanceDashboardPreview
        insights={rangeInsights} range={activeRange} periodLabel={periodLabel}
        preset={selectedPreset} onPresetChange={setSelectedPreset}
        customRange={customRange} onRangeChange={setCustomRange}
        lastUpdated={lastUpdated} onRefresh={handleRefresh} busy={loadingAnnual || loadingTransactions}
        annualData={annualChartData} annualYears={annualYears} year={metaYear} onYearChange={setMetaYear}
        annualRevenue={annualRevenue} annualResult={annualResult} annualTarget={metaAnual}
        periodTarget={targetForPeriod} periodProgress={progressPeriod} annualProgress={annualProgress}
        undated={annualCash.undated} errorMessage={errorMessage} onNavigate={navigate}
    />;

    return (
        <div className="finance-page" style={styles.mainContainer}>
            <style>{`
                .liquid-card {
                    background: linear-gradient(180deg, var(--dark-glass, rgba(255,255,255,0.78)) 0%, var(--dark-glass, rgba(255,255,255,0.58)) 100%);
                    border: 1px solid rgba(255,255,255,0.42);
                    backdrop-filter: blur(18px);
                    -webkit-backdrop-filter: blur(18px);
                    box-shadow: 0 16px 32px rgba(15, 23, 42, 0.08);
                    transition: transform 0.24s ease, box-shadow 0.24s ease, border-color 0.24s ease;
                }

                .liquid-card:hover {
                    box-shadow: 0 20px 38px rgba(15, 23, 42, 0.1);
                    border-color: var(--dark-glass, rgba(255,255,255,0.7));
                }

                .preset-button {
                    transition: all 0.22s ease;
                }

                .preset-button:hover {
                    transform: translateY(-1px);
                    background: linear-gradient(180deg, var(--dark-glass, rgba(255,255,255,0.98)), var(--dark-glass, rgba(239,246,255,0.82)));
                    border-color: rgba(96,165,250,0.32) !important;
                }

                .preset-button.active {
                    color: var(--dark-link, var(--brand-link, #1D4ED8)) !important;
                    box-shadow: 0 10px 24px color-mix(in srgb, var(--dark-link, var(--brand, rgb(59, 130, 246))) 14%, transparent), inset 0 1px 0 var(--dark-glass, rgba(255,255,255,0.9));
                }

                .movement-row {
                    display: flex;
                    gap: 12px;
                    align-items: flex-start;
                    padding: 14px;
                    border-radius: 18px;
                    background: linear-gradient(180deg, var(--dark-glass, rgba(255,255,255,0.72)) 0%, var(--dark-glass, rgba(248,250,252,0.76)) 100%);
                    border: 1px solid var(--dark-glass, rgba(226,232,240,0.9));
                    transition: transform 0.22s ease, box-shadow 0.22s ease;
                }

                .movement-row:hover {
                    transform: translateX(4px);
                    box-shadow: 0 18px 34px rgba(15, 23, 42, 0.08);
                }

                .finance-grid-4 {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 18px;
                }

                .finance-grid-2 {
                    display: grid;
                    grid-template-columns: 1.45fr 1fr;
                    gap: 24px;
                }

                @media (max-width: 1180px) {
                    .finance-grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
                    .finance-grid-2 {
                        grid-template-columns: 1fr;
                    }
                }
            `}</style>

            <FinanceOverviewHeader icon={<Icons.Chart />} compact={preview} title="Painel de caixa" period={periodLabel} range={activeRange}
                lastUpdated={lastUpdated} onRefresh={handleRefresh} busy={loadingAnnual || loadingTransactions} refreshIcon={Icons.Refresh()}
                linkLabel="Ver transações" onNavigate={() => navigate('/finance/transactions')} />

            {errorMessage ? <div style={styles.errorBanner}>{errorMessage}</div> : null}
            {annualCash.undated?.count > 0 && (
                <div role="status" style={styles.reconciliationBanner}>
                    <strong>Baixas sem data válida no histórico</strong>
                    <div>{pluralize(annualCash.undated.count, 'lançamento')}: {formatMoney(annualCash.undated.income)} em entradas e {formatMoney(annualCash.undated.expense)} em saídas aguardam conciliação e ficam fora dos totais de caixa.</div>
                    <Button variant="outline" onClick={() => navigate('/finance/transactions?sem_data=1')}>Conferir transações</Button>
                </div>
            )}

            <FinancePeriodFilter preset={selectedPreset} onPresetChange={setSelectedPreset} customRange={customRange}
                onRangeChange={setCustomRange} linkLabel="Marketing e tráfego" onNavigate={() => navigate('/finance/marketing')} />

            <div className="finance-grid-4 finance-metrics" style={{ marginBottom: 24 }}>
                <GlassStatCard
                    icon={Icons.TrendUp()}
                    label="Entradas"
                    value={formatMoney(rangeInsights.receitas)}
                    helper={`${pluralize(rangeInsights.revenueCount, 'lançamento')} ${rangeInsights.revenueCount === 1 ? 'confirmado' : 'confirmados'}`}
                    tone="income"
                />
                <GlassStatCard
                    icon={Icons.TrendDown()}
                    label="Saídas"
                    value={formatMoney(rangeInsights.despesas)}
                    helper={`${pluralize(rangeInsights.expenseCount, 'lançamento')} ${rangeInsights.expenseCount === 1 ? 'pago' : 'pagos'}`}
                    tone="expense"
                />
                <GlassStatCard
                    icon={Icons.Balance()}
                    label="Variação do caixa"
                    value={formatMoney(rangeInsights.saldo)}
                    helper="Entradas menos saídas no período"
                    tone="result"
                />
                <GlassStatCard
                    icon={Icons.Target()}
                    label="Meta do período"
                    value={displayPercent(progressPeriod)}
                    helper={progressPeriod >= 100 ? 'Meta alcançada' : `Faltam ${formatMoney(remainingPeriod)}`}
                    accent={formatMoney(targetForPeriod)}
                    tone="goal"
                />
            </div>

            <div className="finance-grid-2" style={{ marginBottom: 24 }}>
                <div className="liquid-card finance-panel" style={styles.sectionCard}>
                    <div style={styles.sectionHeader}>
                        <h3 style={styles.sectionTitle}>Pulso financeiro</h3>
                    </div>

                    <div style={{ width: '100%', height: 340 }}>
                        {rangeInsights.trendData.length > 0 ? (
                            rangeInsights.trendMode === 'daily' ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={rangeInsights.trendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="dashIncome" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor={CHART_COLORS.incomeFill} stopOpacity={0.24} />
                                                <stop offset="95%" stopColor={CHART_COLORS.incomeFill} stopOpacity={0.02} />
                                            </linearGradient>
                                            <linearGradient id="dashExpense" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={CHART_COLORS.expense} stopOpacity={0.16} />
                                            <stop offset="95%" stopColor={CHART_COLORS.expense} stopOpacity={0.02} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--dark-border, #E2E8F0)" />
                                        <XAxis dataKey="label" tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <YAxis tickFormatter={formatCompactMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <Tooltip
                                            formatter={(value) => formatMoney(value)}
                                            labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel || label}
                                            contentStyle={styles.tooltipCard}
                                        />
                                        <Area isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Receitas" className="finance-chart-brand" stroke={CHART_COLORS.income} strokeWidth={2.5} fill="url(#dashIncome)" />
                                        <Area isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Despesas" className="finance-chart-expense" stroke={CHART_COLORS.expense} strokeWidth={2.5} fill="url(#dashExpense)" />
                                    </AreaChart>
                                </ResponsiveContainer>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={rangeInsights.trendData} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--dark-border, #E2E8F0)" />
                                        <XAxis dataKey="label" tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <YAxis tickFormatter={formatCompactMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                        <Tooltip
                                            formatter={(value) => formatMoney(value)}
                                            labelFormatter={(label, payload) => payload?.[0]?.payload?.fullLabel || label}
                                            contentStyle={styles.tooltipCard}
                                        />
                                        <Bar isAnimationActive={preview ? false : undefined} dataKey="Receitas" className="finance-chart-brand-fill" fill={CHART_COLORS.income} radius={[10, 10, 0, 0]} barSize={24} />
                                        <Bar isAnimationActive={preview ? false : undefined} dataKey="Despesas" className="finance-chart-expense-fill" fill={CHART_COLORS.expense} radius={[10, 10, 0, 0]} barSize={24} />
                                    </BarChart>
                                </ResponsiveContainer>
                            )
                        ) : (
                            <div style={styles.emptyState}>Sem dados pagos neste recorte.</div>
                        )}
                    </div>
                </div>

                <div className="liquid-card finance-panel" style={styles.sectionCard}>
                    <div style={styles.sectionHeader}>
                        <h3 style={styles.sectionTitle}>Resumo</h3>
                    </div>

                    <div style={styles.summaryLayout}>
                        <div style={{ width: '100%', maxWidth: 240, height: 220, position: 'relative' }}>
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie isAnimationActive={preview ? false : undefined} data={donutData} innerRadius={62} outerRadius={86} paddingAngle={4} dataKey="value" stroke="none">
                                        {donutData.map((entry, index) => (
                                            <Cell key={`${entry.name}-${index}`} fill={rangeInsights.volume > 0 ? DONUT_COLORS[index] : '#CBD5E1'} />
                                        ))}
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                            <div style={styles.donutCenter}>
                                <span style={styles.donutLabel}>Variação / entradas</span>
                                <strong style={styles.donutValue}>{rangeInsights.cashChangePercent === null ? '—' : displayPercent(rangeInsights.cashChangePercent)}</strong>
                            </div>
                        </div>

                        <div style={styles.metricsStack}>
                            <MetricRow label="Ticket médio de entrada" value={formatMoney(rangeInsights.averageRevenue)} tone={CHART_COLORS.income} />
                            <MetricRow label="Ticket médio de saída" value={formatMoney(rangeInsights.averageExpense)} tone={CHART_COLORS.expense} />
                            <MetricRow label="Maior entrada" value={rangeInsights.topRevenue ? formatMoney(rangeInsights.topRevenue.amount) : 'Sem entrada'} tone={CHART_COLORS.income} />
                            <MetricRow label="Maior saída" value={rangeInsights.topExpense ? formatMoney(rangeInsights.topExpense.amount) : 'Sem saída'} tone={CHART_COLORS.expense} />
                        </div>
                    </div>
                </div>
            </div>

            <div className="finance-grid-2" style={{ marginBottom: 24 }}>
                <div className="liquid-card finance-panel" style={styles.sectionCard}>
                    <div style={styles.sectionHeader}>
                        <h3 style={styles.sectionTitle}>Saídas por categoria</h3>
                    </div>

                    <div style={{ width: '100%', height: 320 }}>
                        {rangeInsights.expenseCategoryData.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={rangeInsights.expenseCategoryData} layout="vertical" margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--dark-border, #E2E8F0)" />
                                    <XAxis type="number" tickFormatter={formatCompactMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                                    <YAxis dataKey="name" type="category" tick={{ fill: 'var(--dark-ink, #334155)', fontSize: 12 }} axisLine={false} tickLine={false} width={150} />
                                    <Tooltip formatter={(value) => formatMoney(value)} contentStyle={styles.tooltipCard} />
                                    <Bar isAnimationActive={preview ? false : undefined} dataKey="total" fill={CHART_COLORS.expense} radius={[0, 10, 10, 0]} barSize={22} />
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div style={styles.emptyState}>Nenhuma saída categorizada neste período.</div>
                        )}
                    </div>
                </div>

                <div className="liquid-card finance-panel" style={styles.sectionCard}>
                    <div style={styles.sectionHeader}>
                        <h3 style={styles.sectionTitle}>Movimentos recentes</h3>
                        <button className="preset-button" onClick={() => navigate('/finance/transactions')} style={styles.inlineButton}>
                            Ver mais {Icons.ArrowRight()}
                        </button>
                    </div>

                    <div style={styles.movementList}>
                        {rangeInsights.recentMovements.length > 0 ? (
                            rangeInsights.recentMovements.map((item) => (
                                <MovementItem key={item.id} item={item} />
                            ))
                        ) : (
                            <div style={styles.emptyState}>Nenhuma entrada ou saída recente neste período.</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="liquid-card finance-panel" style={styles.sectionCard}>
                <div style={styles.sectionHeader}>
                    <h3 style={styles.sectionTitle}>Painel anual</h3>
                    <div style={styles.yearSelectWrap}>
                        <span style={styles.yearLabel}>Ano</span>
                        <select value={metaYear} onChange={(event) => setMetaYear(event.target.value)} style={styles.yearSelect}>
                            {annualYears.map((year) => (
                                <option key={year} value={year}>{year}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div style={{ width: '100%', height: 360 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={annualChartData} margin={{ top: 16, right: 20, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--dark-border, #E2E8F0)" />
                            <XAxis dataKey="name" tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <YAxis tickFormatter={formatCompactMoney} tick={{ fill: 'var(--dark-muted, #64748B)', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip formatter={(value) => formatMoney(value)} contentStyle={styles.tooltipCard} />
                            <ReferenceLine y={0} stroke="var(--dark-border, #CBD5E1)" strokeDasharray="4 4" />
                            <Line isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Meta" className="finance-chart-reference" stroke={CHART_COLORS.goal} strokeWidth={2} strokeDasharray="6 6" dot={false} />
                            <Line isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Receitas" className="finance-chart-brand" stroke={CHART_COLORS.income} strokeWidth={3} dot={{ r: 4, fill: CHART_COLORS.income }} />
                            <Line isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Despesas" className="finance-chart-expense" stroke={CHART_COLORS.expense} strokeWidth={3} dot={{ r: 4, fill: CHART_COLORS.expense }} />
                            <Line isAnimationActive={preview ? false : undefined} type="monotone" dataKey="Resultado" className="finance-chart-reference" name="Variação do caixa" stroke={CHART_COLORS.result} strokeWidth={3} dot={{ r: 4, fill: CHART_COLORS.result }} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>

                <div className="finance-grid-2" style={{ marginTop: 24 }}>
                    <div style={{ ...styles.goalCard, ...styles.goalCardPeriod }}>
                        <div style={styles.goalHeader}>
                            <div>
                                <span style={styles.goalLabel}>Meta do período</span>
                                <strong style={styles.goalValue}>
                                    {formatMoney(rangeInsights.receitas)} <span style={styles.goalMuted}>de {formatMoney(targetForPeriod)}</span>
                                </strong>
                            </div>
                            <span style={{ ...styles.goalPercent, color: progressPeriod >= 100 ? 'var(--dark-green, #16A34A)' : CHART_COLORS.result }}>
                                {displayPercent(progressPeriod)}
                            </span>
                        </div>
                        <div style={styles.goalTrack}>
                            <div style={{ ...styles.goalFill, width: `${clampPercentage(progressPeriod)}%`, background: 'linear-gradient(90deg, var(--brand, #1D4ED8) 0%, #38BDF8 100%)' }} />
                        </div>
                        <p style={styles.goalHelper}>
                            {progressPeriod >= 100 ? 'Meta do período alcançada.' : `Faltam ${formatMoney(remainingPeriod)} para atingir a referência.`}
                        </p>
                    </div>

                    <div style={{ ...styles.goalCard, ...styles.goalCardAnnual }}>
                        <div style={styles.goalHeader}>
                            <div>
                                <span style={styles.goalLabel}>Meta anual</span>
                                <strong style={styles.goalValue}>
                                    {formatMoney(annualRevenue)} <span style={styles.goalMuted}>de {formatMoney(metaAnual)}</span>
                                </strong>
                            </div>
                            <span style={{ ...styles.goalPercent, color: annualProgress >= 100 ? 'var(--dark-green, #16A34A)' : 'var(--dark-link, var(--brand-link, #1D4ED8))' }}>
                                {displayPercent(annualProgress)}
                            </span>
                        </div>
                        <div style={styles.goalTrack}>
                            <div style={{ ...styles.goalFill, width: `${clampPercentage(annualProgress)}%`, background: 'linear-gradient(90deg, var(--brand, #1D4ED8) 0%, #38BDF8 100%)' }} />
                        </div>
                        <p style={styles.goalHelper}>
                            {annualProgress >= 100 ? `Meta anual atingida. Variação de caixa acumulada: ${formatMoney(annualResult)}.` : `Faltam ${formatMoney(remainingAnnual)} para a meta anual.`}
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

const styles = {
    mainContainer: {
        fontFamily: "'Inter', sans-serif",
        maxWidth: '100%',
        margin: '0 auto',
        paddingBottom: '40px',
        color: 'var(--dark-ink, #0F172A)'
    },
    loadingState: {
        padding: '60px',
        textAlign: 'center',
        color: 'var(--dark-muted, #64748B)'
    },
    reconciliationBanner: {
        background: 'var(--dark-amber-bg, #FFFBEB)', border: '1px solid var(--dark-amber-bg, #FDE68A)', color: 'var(--dark-amber, #78350F)',
        borderRadius: 16, padding: '14px 18px', marginBottom: 24, lineHeight: 1.6
    },
    errorBanner: {
        backgroundColor: 'var(--dark-red-bg, #FEF2F2)',
        border: '1px solid var(--dark-red-bg, #FECACA)',
        color: 'var(--dark-red, #B91C1C)',
        borderRadius: '16px',
        padding: '14px 18px',
        marginBottom: '24px',
        fontWeight: '700'
    },
    inlineButton: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        borderRadius: '12px',
        border: '1px solid rgba(148,163,184,0.22)',
        backgroundColor: 'var(--dark-glass, rgba(255,255,255,0.58))',
        color: 'var(--dark-ink, #0F172A)',
        padding: '10px 12px',
        fontWeight: '700',
        cursor: 'pointer'
    },
    sectionCard: {
        borderRadius: '24px',
        padding: '22px'
    },
    sectionHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '14px',
        flexWrap: 'wrap',
        marginBottom: '18px'
    },
    sectionTitle: {
        margin: 0,
        fontSize: '16px',
        fontWeight: 600,
        color: 'var(--dark-ink, #0F172A)'
    },
    tooltipCard: {
        borderRadius: '14px',
        border: '1px solid var(--dark-border, #E2E8F0)',
        boxShadow: '0 16px 30px rgba(15, 23, 42, 0.08)'
    },
    emptyState: {
        minHeight: '180px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        color: 'var(--dark-muted, #94A3B8)',
        fontStyle: 'italic',
        padding: '12px'
    },
    summaryLayout: {
        display: 'flex',
        gap: '20px',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap'
    },
    donutCenter: {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        textAlign: 'center'
    },
    donutLabel: {
        display: 'block',
        fontSize: '0.78rem',
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        color: 'var(--dark-muted, #64748B)',
        marginBottom: '4px'
    },
    donutValue: {
        display: 'block',
        fontWeight: '800',
        fontSize: '1.3rem',
        color: 'var(--dark-ink, #0F172A)'
    },
    metricsStack: {
        flex: 1,
        minWidth: '240px'
    },
    metricRow: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '14px',
        padding: '10px 0',
        borderBottom: '1px solid var(--dark-glass, rgba(241,245,249,0.8))'
    },
    metricLabel: {
        color: 'var(--dark-muted, #64748B)',
        fontSize: '0.88rem',
        fontWeight: '600'
    },
    metricValue: {
        fontWeight: '800',
        fontSize: '0.92rem',
        textAlign: 'right'
    },
    movementList: {
        display: 'grid',
        gap: '12px'
    },
    movementIcon: {
        width: '42px',
        height: '42px',
        borderRadius: '14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
    },
    movementBody: {
        flex: 1,
        minWidth: 0
    },
    movementHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        gap: '12px',
        marginBottom: '6px'
    },
    movementTitle: {
        color: 'var(--dark-ink, #0F172A)',
        fontWeight: '700',
        lineHeight: 1.5
    },
    movementAmount: {
        fontWeight: '800',
        whiteSpace: 'nowrap'
    },
    movementMeta: {
        display: 'flex',
        justifyContent: 'space-between',
        gap: '12px',
        flexWrap: 'wrap',
        color: 'var(--dark-muted, #64748B)',
        fontSize: '0.84rem'
    },
    yearSelectWrap: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: '8px',
        borderRadius: '12px',
        padding: '10px 12px',
        border: '1px solid var(--dark-glass, rgba(226,232,240,0.86))',
        backgroundColor: 'var(--dark-glass, rgba(255,255,255,0.58))'
    },
    yearLabel: {
        fontSize: '0.84rem',
        color: 'var(--dark-muted, #64748B)',
        fontWeight: '700'
    },
    yearSelect: {
        border: 'none',
        backgroundColor: 'transparent',
        color: 'var(--dark-ink, #0F172A)',
        fontWeight: '800',
        outline: 'none',
        cursor: 'pointer'
    },
    goalCard: {
        borderRadius: '20px',
        padding: '18px',
        border: '1px solid var(--dark-glass, rgba(255,255,255,0.52))',
        boxShadow: '0 4px 6px -1px rgba(15, 23, 42, 0.05), 0 2px 4px rgba(15, 23, 42, 0.04)'
    },
    goalCardPeriod: {
        background: 'linear-gradient(180deg, var(--dark-glass, rgba(239,246,255,0.98)), var(--dark-glass, rgba(219,234,254,0.82)))'
    },
    goalCardAnnual: {
        background: 'linear-gradient(180deg, var(--dark-glass, rgba(240,253,250,0.98)), var(--dark-glass, rgba(204,251,241,0.82)))'
    },
    goalHeader: {
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: '14px',
        marginBottom: '12px'
    },
    goalLabel: {
        display: 'block',
        textTransform: 'uppercase',
        letterSpacing: '0.06em',
        fontSize: '0.78rem',
        color: 'var(--dark-muted, #64748B)',
        marginBottom: '6px',
        fontWeight: '800'
    },
    goalValue: {
        display: 'block',
        color: 'var(--dark-ink, #0F172A)',
        fontSize: '1.1rem',
        fontWeight: '800'
    },
    goalMuted: {
        color: 'var(--dark-muted, #64748B)',
        fontWeight: '600',
        fontSize: '0.88rem'
    },
    goalPercent: {
        fontSize: '0.98rem',
        fontWeight: '800'
    },
    goalTrack: {
        width: '100%',
        height: '10px',
        borderRadius: '999px',
        overflow: 'hidden',
        backgroundColor: 'var(--dark-glass, rgba(226,232,240,0.92))',
        marginBottom: '12px'
    },
    goalFill: {
        height: '100%',
        borderRadius: '999px',
        transition: 'width 0.45s ease'
    },
    goalHelper: {
        margin: 0,
        color: 'var(--dark-muted, #64748B)',
        lineHeight: 1.55,
        fontSize: '0.9rem'
    }
};

export default FinanceDashboard;
