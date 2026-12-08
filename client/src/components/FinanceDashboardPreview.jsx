import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Icons } from './Icons';
import { Button, Card, DataTable, EmptyState, FormField, MetricCard, PageHeader, ProgressBar, SectionHeader, Select, StatusBadge } from './oryon/ui';
import { FinancePeriodFilter } from './FinanceOverviewHeader';
import { formatCalendarDate, formatCompactMoney, formatMoney, formatPercentPtBr } from '../utils/financeIntelligence';
import { pluralize } from '../utils/format';
import './finance-dashboard-preview.css';

// Visual review guided by unslop, Damir Sokolovsky (@heydamir), CC BY 4.0.
const incomeColor = 'var(--oryon-accent)';
const expenseColor = 'var(--oryon-muted)';
const tooltipStyle = { background: 'var(--oryon-surface)', border: '1px solid var(--oryon-border)', borderRadius: 8, color: 'var(--oryon-ink)' };
const seriesName = (name) => ({ Receitas: 'Entradas', Despesas: 'Saídas', Resultado: 'Variação do caixa', Meta: 'Meta de entradas' }[name] || name);

function CashTooltip({ active, payload, label, annual = false }) {
    if (!active || !payload?.length) return null;
    return <div className="cash-tooltip" style={tooltipStyle}>
        <strong>{annual ? label : payload[0]?.payload.fullLabel}</strong>
        {payload.map(item => <div key={item.dataKey}><span>{seriesName(item.dataKey)}</span><b>{formatMoney(item.value)}</b></div>)}
    </div>;
}

function CashChart({ data, mode, annual = false }) {
    const chartProps = { data, margin: { top: 16, right: 12, bottom: 0, left: 4 } };
    const axes = <>
        <CartesianGrid vertical={false} stroke="var(--oryon-border)" strokeDasharray="3 5" />
        <XAxis dataKey={annual ? 'name' : 'label'} axisLine={false} tickLine={false} tickMargin={12} minTickGap={24} tick={{ fill: 'var(--oryon-muted)', fontSize: 12 }} />
        <YAxis width={80} axisLine={false} tickLine={false} tickFormatter={formatCompactMoney} tick={{ fill: 'var(--oryon-muted)', fontSize: 12 }} />
        <Tooltip content={<CashTooltip annual={annual} />} cursor={{ stroke: 'var(--oryon-border-strong)' }} />
    </>;
    return <div className="cash-chart" role="img" aria-label={annual ? 'Entradas, saídas, variação de caixa e meta por mês. Valores na tabela abaixo.' : 'Entradas e saídas por data. Valores na tabela abaixo.'}>
        <ResponsiveContainer width="100%" height="100%">
            {mode === 'monthly' && !annual ? <BarChart {...chartProps}>
                {axes}
                <Bar name="Entradas" dataKey="Receitas" fill={incomeColor} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                <Bar name="Saídas" dataKey="Despesas" fill={expenseColor} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
            </BarChart> : <LineChart {...chartProps}>
                {axes}
                <Line name="Entradas" dataKey="Receitas" stroke={incomeColor} strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                <Line name="Saídas" dataKey="Despesas" stroke={expenseColor} strokeDasharray="5 4" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
                {annual && <Line name="Variação do caixa" dataKey="Resultado" stroke="var(--oryon-success)" strokeWidth={2} dot={false} isAnimationActive={false} />}
                {annual && <Line name="Meta de entradas" dataKey="Meta" stroke="var(--oryon-border-strong)" strokeDasharray="2 4" dot={false} isAnimationActive={false} />}
            </LineChart>}
        </ResponsiveContainer>
    </div>;
}

function ChartValues({ data, annual = false }) {
    return <details className="cash-data">
        <summary>Consultar valores do gráfico</summary>
        <DataTable label={annual ? 'Valores mensais do caixa' : 'Valores do caixa por data'}>
            <thead><tr><th>{annual ? 'Mês' : 'Data'}</th><th>Entradas</th><th>Saídas</th>{annual && <><th>Variação</th><th>Meta</th></>}</tr></thead>
            <tbody>{data.map(item => <tr key={item.key}><td>{annual ? item.name : item.fullLabel}</td><td>{formatMoney(item.Receitas)}</td><td>{formatMoney(item.Despesas)}</td>{annual && <><td>{formatMoney(item.Resultado)}</td><td>{formatMoney(item.Meta)}</td></>}</tr>)}</tbody>
        </DataTable>
    </details>;
}

function Goal({ label, received, target, progress }) {
    return <div className="cash-goal">
        <div className="cash-goal-heading"><span>{label}</span><strong>{formatPercentPtBr(progress)}</strong></div>
        <ProgressBar value={progress} label={label} />
        <p><b>{formatMoney(received)}</b> de {formatMoney(target)}</p>
        <span>{progress >= 100 ? 'Meta alcançada' : `Faltam ${formatMoney(Math.max(target - received, 0))}`}</span>
    </div>;
}

export default function FinanceDashboardPreview({ insights, range, periodLabel, preset, onPresetChange, customRange, onRangeChange,
    lastUpdated, onRefresh, busy, annualData, annualYears, year, onYearChange, annualRevenue, annualResult, annualTarget,
    periodTarget, periodProgress, annualProgress, undated, errorMessage, onNavigate }) {
    const [annualExpanded, setAnnualExpanded] = useState(false);
    const summary = [
        ['Média por entrada', insights.revenueCount ? formatMoney(insights.averageRevenue) : 'Sem entradas'],
        ['Média por saída', insights.expenseCount ? formatMoney(insights.averageExpense) : 'Sem saídas'],
        ['Maior entrada', insights.topRevenue ? formatMoney(insights.topRevenue.amount) : 'Sem entradas'],
        ['Maior saída', insights.topExpense ? formatMoney(insights.topExpense.amount) : 'Sem saídas'],
        ['Variação / entradas', insights.cashChangePercent === null ? 'Indisponível' : formatPercentPtBr(insights.cashChangePercent)]
    ];
    return <div className="cash-workspace">
        <PageHeader icon={<Icons.Chart />} title="Visão geral do caixa" description="Recebimentos e pagamentos confirmados" actions={<>
            <Button variant="outline" icon={Icons.Refresh()} onClick={onRefresh} busy={busy}>{busy ? 'Atualizando…' : 'Atualizar'}</Button>
            <Button onClick={() => onNavigate('/finance/transactions')}>Ver transações {Icons.ArrowRight()}</Button>
        </>} />
        <div className="cash-period-context"><span>{formatCalendarDate(range.startDate)} — {formatCalendarDate(range.endDate)}</span><span>{lastUpdated ? `Atualizado em ${lastUpdated}` : 'Atualização pendente'}</span></div>
        <FinancePeriodFilter compact preset={preset} onPresetChange={onPresetChange} customRange={customRange} onRangeChange={onRangeChange}
            linkLabel="Marketing e tráfego" onNavigate={() => onNavigate('/finance/marketing')} />
        {errorMessage && <div className="cash-notice cash-notice--error" role="alert"><strong>Consulta incompleta</strong><p>{errorMessage} Os valores disponíveis podem estar desatualizados.</p><Button variant="outline" onClick={onRefresh} busy={busy}>Tentar novamente</Button></div>}
        {undated?.count > 0 && <div className="cash-notice" role="status"><strong>Baixas aguardando conciliação</strong><p>{pluralize(undated.count, 'lançamento')}: {formatMoney(undated.income)} em entradas e {formatMoney(undated.expense)} em saídas sem data válida, fora dos totais de caixa.</p><Button variant="ghost" onClick={() => onNavigate('/finance/transactions?sem_data=1')}>Conferir lançamentos {Icons.ArrowRight()}</Button></div>}
        <div className="cash-kpis">
            <MetricCard className="cash-kpi-primary" label="Movimento líquido" value={formatMoney(insights.saldo)} detail="Entradas menos saídas no período">
                <StatusBadge tone={insights.saldo < 0 ? 'warning' : 'neutral'}>{insights.saldo < 0 ? 'Saídas acima das entradas' : insights.saldo > 0 ? 'Entradas acima das saídas' : 'Sem variação líquida'}</StatusBadge>
            </MetricCard>
            <MetricCard label="Entradas recebidas" value={formatMoney(insights.receitas)} detail={`${pluralize(insights.revenueCount, 'lançamento')} ${insights.revenueCount === 1 ? 'confirmado' : 'confirmados'}`} />
            <MetricCard label="Saídas pagas" value={formatMoney(insights.despesas)} detail={`${pluralize(insights.expenseCount, 'lançamento')} ${insights.expenseCount === 1 ? 'pago' : 'pagos'}`} />
            <MetricCard label="Meta de entradas" value={formatPercentPtBr(periodProgress)} detail={`Referência: ${formatMoney(periodTarget)}`} />
        </div>
        <p className="cash-definition">Caixa realizado · considera as datas de baixa. Não representa lucro nem saldo bancário.</p>
        <div className="cash-analysis">
            <Card className="cash-trend">
                <SectionHeader title="Entradas e saídas" description={periodLabel} actions={<div className="cash-legend"><span>Entradas</span><span>Saídas</span></div>} />
                {insights.trendData.length ? <><CashChart data={insights.trendData} mode={insights.trendMode} /><ChartValues data={insights.trendData} /></> : <EmptyState title="Sem movimentações no período" description="Selecione outro intervalo para consultar o caixa." />}
            </Card>
            <Card className="cash-summary"><SectionHeader title="Resumo do período" />
                <dl>{summary.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
                <Goal label="Meta do período" received={insights.receitas} target={periodTarget} progress={periodProgress} />
            </Card>
        </div>
        <div className="cash-activity">
            <Card className="cash-categories"><SectionHeader title="Saídas por categoria" description="Distribuição dos pagamentos" />
                {insights.expenseCategoryData.length ? <ul>{insights.expenseCategoryData.map(category => <li key={category.name}>
                    <div><span>{category.name}</span><strong>{formatMoney(category.total)}</strong></div>
                    <ProgressBar value={category.share} label={`${category.name}: ${formatPercentPtBr(category.share)} das saídas`} />
                    <small>{formatPercentPtBr(category.share)} das saídas</small>
                </li>)}</ul> : <div className="cash-empty"><Icons.TrendDown /><strong>Nenhuma saída neste período</strong><p>Os pagamentos aparecem aqui conforme as baixas são registradas.</p></div>}
            </Card>
            <Card className="cash-movements"><SectionHeader title="Movimentos recentes" description="Últimas baixas do período" actions={<Button variant="ghost" onClick={() => onNavigate('/finance/transactions')}>Ver todos {Icons.ArrowRight()}</Button>} />
                {insights.recentMovements.length ? <DataTable className="cash-movement-table" label="Movimentos recentes">
                    <thead><tr><th>Descrição / categoria</th><th>Baixa</th><th>Tipo</th><th>Valor</th></tr></thead>
                    <tbody>{insights.recentMovements.map(item => <tr key={item.id}>
                        <td><strong>{item.description}</strong><span>{item.account_name || 'Sem categoria'}</span></td>
                        <td>{formatCalendarDate(item.displayDate)}</td>
                        <td><StatusBadge tone="neutral">{item.type === 'Receita' ? 'Entrada' : 'Saída'}</StatusBadge></td>
                        <td>{item.type === 'Receita' ? '+ ' : '− '}{formatMoney(item.amount)}</td>
                    </tr>)}</tbody>
                </DataTable> : <EmptyState title="Nenhuma baixa no período" description="Os últimos recebimentos e pagamentos serão exibidos aqui." />}
            </Card>
        </div>
        <Card className="cash-annual"><details onToggle={event => setAnnualExpanded(event.currentTarget.open)}>
            <summary><span><strong>Análise anual</strong><span>Entradas, saídas e metas por mês</span></span><span className="cash-annual-toggle">{Icons.ChevronDown()}</span></summary>
            {annualExpanded && <div className="cash-annual-content">
                <div className="cash-annual-toolbar"><FormField label="Ano"><Select value={year} onChange={event => onYearChange(event.target.value)}>{annualYears.map(value => <option key={value} value={value}>{value}</option>)}</Select></FormField>
                    <div className="cash-legend"><span>Entradas</span><span>Saídas</span><span>Variação</span><span>Meta</span></div></div>
                <CashChart data={annualData} annual />
                <ChartValues data={annualData} annual />
                <div className="cash-annual-summary"><Goal label="Meta anual de entradas" received={annualRevenue} target={annualTarget} progress={annualProgress} /><div><span>Movimento líquido em {year}</span><strong>{formatMoney(annualResult)}</strong><p>Recebimentos menos pagamentos do ano selecionado</p></div></div>
            </div>}
        </details></Card>
    </div>;
}
