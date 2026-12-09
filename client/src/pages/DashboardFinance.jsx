import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useAuth } from '../context/AuthContext';
import { Card, SectionHeader, KpiCard, FilterBar, FormField, DatePicker, Button, EmptyState, Skeleton } from '../components/oryon/ui';
import { buildPresetRange } from '../utils/financeIntelligence';
import { formatMoney } from '../utils/format';

const percent = value => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const calendar = day => day.split('-').reverse().join('/');

export default function DashboardFinance({ amountsHidden, refreshKey }) {
    const { token, API_BASE_URL } = useAuth();
    const [range, setRange] = useState(() => buildPresetRange('last-30'));
    const [draft, setDraft] = useState(range);
    const [result, setResult] = useState(null);
    const [attempt, setAttempt] = useState(0);
    const [chartOpen, setChartOpen] = useState(false);
    const key = `${range.startDate}/${range.endDate}/${attempt}/${refreshKey}`;

    useEffect(() => {
        const controller = new AbortController();
        let inFlight = false;
        const refresh = async () => {
            if (inFlight || document.hidden) return;
            inFlight = true;
            try {
                const { data } = await axios.get(`${API_BASE_URL}/api/dashboard/financial`, {
                    params: { start_date: range.startDate, end_date: range.endDate },
                    headers: { Authorization: `Bearer ${token}` }, signal: controller.signal, timeout: 15000
                });
                if (!controller.signal.aborted) setResult({ key, data });
            } catch (error) {
                if (!controller.signal.aborted) setResult({ key, error: error.response?.status === 400
                    ? error.response.data.message : error.response?.status === 403
                        ? 'Seu acesso ao resumo financeiro não está disponível.' : 'Não foi possível consultar o financeiro. Tente novamente.' });
            } finally { inFlight = false; }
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
    }, [API_BASE_URL, token, range.startDate, range.endDate, key]);

    const response = result?.key === key ? result : null;
    const data = response?.data;
    const money = value => amountsHidden ? 'R$ •••••' : value === null ? 'Indisponível' : formatMoney(value);
    return <Card as="section" className="overview-card overview-financial">
        <SectionHeader title="Resumo gerencial financeiro" description="Este período se aplica somente ao resumo financeiro abaixo." />
        <form onSubmit={event => { event.preventDefault(); setRange({ ...draft }); }}>
            <FilterBar label="Período do resumo financeiro">
                <FormField label="Data inicial"><DatePicker required value={draft.startDate} max={draft.endDate}
                    onChange={event => setDraft({ ...draft, startDate: event.target.value })} /></FormField>
                <FormField label="Data final"><DatePicker required value={draft.endDate} min={draft.startDate}
                    onChange={event => setDraft({ ...draft, endDate: event.target.value })} /></FormField>
                <Button type="submit">Aplicar período</Button>
                <Button variant="outline" onClick={() => { const next = buildPresetRange('last-30'); setDraft(next); setRange(next); }}>Últimos 30 dias</Button>
                <Button variant="outline" onClick={() => setAttempt(value => value + 1)}>Atualizar financeiro</Button>
            </FilterBar>
        </form>
        {!response ? <Skeleton label="Consultando o financeiro deste período" /> : response.error ? <div role="alert"><EmptyState title="Resumo financeiro indisponível" description={response.error} /></div> : <>
            <p className="overview-plan-note">De {calendar(data.range.start)} a {calendar(data.range.end)}. Comparação: {calendar(data.range.previousStart)} a {calendar(data.range.previousEnd)} ({data.range.days} dias em cada intervalo).</p>
            <div className="overview-kpis">
                <KpiCard label="Vendas contratadas" value={money(data.current.sales)} detail={amountsHidden ? 'Comparativo oculto' : data.salesChange === null ? 'Sem base positiva no período anterior' : `${data.salesChange > 0 ? '+' : ''}${percent(data.salesChange)} sobre o período anterior`} />
                <KpiCard label="Recebido no caixa" value={money(data.current.received)} detail="Receitas pagas por data de pagamento" />
                <KpiCard label="A receber no período" value={money(data.current.pending)} detail="Receitas pendentes por vencimento" />
                <KpiCard label="Ticket médio" value={money(data.current.averageTicket)} detail={`${data.current.orders.toLocaleString('pt-BR')} pedido(s) cadastrados no período`} />
            </div>
            <div className="overview-finance-details">
                <span>Vendas anteriores: <strong>{money(data.previous.sales)}</strong></span>
                <span>Saídas pagas: <strong>{money(data.current.expenses)}</strong></span>
                <span>Custo cadastrado: <strong>{money(data.current.cost)}</strong></span>
                <span>Margem bruta estimada: <strong>{amountsHidden ? '•••••' : data.current.grossMargin === null ? 'Indisponível' : percent(data.current.grossMargin)}</strong></span>
            </div>
            <p className="overview-plan-note">Vendas: cadastro em Fortaleza, sem cancelados/arquivados. Caixa: baixas com data de pagamento, inclusive de pedidos antigos ou cancelados. A receber: pendências por vencimento, conforme Contas a Receber.</p>
            <p className="overview-plan-note">Custos em {data.current.costCoverage.known} de {data.current.costCoverage.orders} pedidos. Margem sobre custos cadastrados, sem despesas operacionais; exige cobertura completa.</p>
            {amountsHidden ? <EmptyState title="Valores financeiros ocultos" description="Use o controle de valores do painel para visualizar também o gráfico e os comparativos." /> : data.current.orders === 0 ? <EmptyState title="Nenhuma venda registrada neste período" description="Recebimentos e pendências podem existir para pedidos de outros períodos." /> : <>
                <details className="overview-sales-table" open={chartOpen} onToggle={event => setChartOpen(event.currentTarget.open)}>
                    <summary>Evolução das vendas por dia</summary>
                    {chartOpen && <><div className="overview-sales-chart" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                        <LineChart accessibilityLayer={false} data={data.daily} margin={{ top: 12, right: 12, left: 12, bottom: 12 }}>
                            <CartesianGrid stroke="var(--oryon-border)" vertical={false} />
                            <XAxis dataKey="day" tickFormatter={day => calendar(day).slice(0, 5)} minTickGap={32} tick={{ fill: 'var(--oryon-muted)', fontSize: 12 }} />
                            <YAxis width={90} tickFormatter={formatMoney} tick={{ fill: 'var(--oryon-muted)', fontSize: 11 }} />
                            <Tooltip formatter={value => [formatMoney(value), 'Vendas contratadas']} labelFormatter={calendar} />
                            <Line dataKey="sales" name="Vendas contratadas" type="linear" stroke="var(--oryon-accent)" strokeWidth={2} dot={false} isAnimationActive={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
                <details className="overview-sales-table"><summary>Consultar valores por dia</summary><div className="ds-table-scroll">
                    <table><caption>Vendas por data de cadastro dos pedidos</caption><thead><tr><th scope="col">Data</th><th scope="col">Pedidos</th><th scope="col">Vendas</th></tr></thead>
                        <tbody>{data.daily.map(day => <tr key={day.day}><td>{calendar(day.day)}</td><td>{day.orders}</td><td>{formatMoney(day.sales)}</td></tr>)}</tbody>
                    </table></div></details></>}
                </details>
            </>}
        </>}
    </Card>;
}
