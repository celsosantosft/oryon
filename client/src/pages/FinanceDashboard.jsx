import React, { useEffect, useMemo, useState } from 'react';
import { Icons } from '../components/Icons';
import { PageHeader, Skeleton } from '../components/oryon/ui';
import FinanceDashboardPreview from '../components/FinanceDashboardPreview';
import { useFinanceApi, useFinanceNavigate } from '../utils/financePreview';
import { useAuth } from '../context/AuthContext';
import { INITIAL_DRE, buildPresetRange, calculateRangeInsights, getDaysBetweenInclusive, getPeriodLabel, normalizeNumber, sanitizeCustomRange } from '../utils/financeIntelligence';

const FinanceDashboard = () => {
    const api = useFinanceApi();
    const { token, API_BASE_URL } = useAuth();
    const navigate = useFinanceNavigate();

    const [annualCash, setAnnualCash] = useState(INITIAL_DRE);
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
                const response = await api.get(`${API_BASE_URL}/api/finance/dre`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (!cancelled) {
                    setAnnualCash(response.data || INITIAL_DRE);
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
                api.get(`${API_BASE_URL}/api/finance/dre`, {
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

            setAnnualCash(annualResponse.data || INITIAL_DRE);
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
        () => {
            const insights = calculateRangeInsights(transactions, rangeDays);
            return { ...insights, cashChangePercent: insights.receitas > 0 ? insights.margem : null };
        },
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
    const loading = (loadingAnnual || loadingTransactions) && annualCash.monthlyData.length === 0 && transactions.length === 0;
    const errorMessage = annualError || transactionsError;
    if (loading) return <div className="ds-page">
        <PageHeader icon={<Icons.Chart />} title="Visão geral do caixa" />
        <Skeleton label="Carregando indicadores do caixa" />
        <Skeleton label="Carregando movimentações do período" />
    </div>;

    return <FinanceDashboardPreview
        insights={rangeInsights} range={activeRange} periodLabel={periodLabel}
        preset={selectedPreset} onPresetChange={setSelectedPreset}
        customRange={customRange} onRangeChange={setCustomRange}
        lastUpdated={lastUpdated} onRefresh={handleRefresh} busy={loadingAnnual || loadingTransactions}
        annualData={annualChartData} annualYears={annualYears} year={metaYear} onYearChange={setMetaYear}
        annualRevenue={annualRevenue} annualResult={annualResult} annualTarget={metaAnual}
        periodTarget={targetForPeriod} periodProgress={progressPeriod} annualProgress={annualProgress}
        undated={annualCash.undated} errorMessage={errorMessage} onNavigate={navigate}
    />;

};

export default FinanceDashboard;
