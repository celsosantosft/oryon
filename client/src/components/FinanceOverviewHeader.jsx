import React, { useEffect, useId, useRef, useState } from 'react';
import { Icons } from './Icons';
import { Button, Card, DatePicker, FilterBar, FormField, PageHeader, SectionHeader, Tabs } from './oryon/ui';
import { appConfig } from '../config/appConfig';
import { PRESET_OPTIONS, buildFinanceGradient, getStoredFinanceTheme, saveFinanceTheme, formatCalendarDate } from '../utils/financeIntelligence';
import './finance-overview.css';

const pdPalette = { primary: '#171717', secondary: '#09090b', accent: '#71717a' };
const colorFields = [['primary', 'Primária'], ['secondary', 'Secundária'], ['accent', 'Destaque']];

export default function FinanceOverviewHeader({ title, icon, period, range, lastUpdated, onRefresh, busy, linkLabel, onNavigate, refreshIcon, compact = false }) {
    const panelId = useId();
    const [theme, setTheme] = useState(() => getStoredFinanceTheme(appConfig.theme === 'monochrome' ? pdPalette : undefined));
    const [draft, setDraft] = useState(null);

    return (
        <div className="ds-finance-overview">
            <PageHeader icon={icon} title={title} description={period} actions={<>
                <Button variant="outline" onClick={onNavigate}>{linkLabel}</Button>
                <Button variant="secondary" icon={refreshIcon} onClick={onRefresh} busy={busy}>{busy ? 'Atualizando…' : 'Atualizar'}</Button>
                {!compact && <Button variant="ghost" icon={<Icons.Palette />} onClick={() => setDraft(draft ? null : theme)}
                    aria-expanded={Boolean(draft)} aria-controls={panelId}>Personalizar cor</Button>}
            </>} />
            <div className="ds-finance-period">
                <span>{formatCalendarDate(range.startDate)} até {formatCalendarDate(range.endDate)}</span>
                {lastUpdated && <span>Atualizado em {lastUpdated}</span>}
                {!compact && <span className="ds-finance-swatch" aria-hidden="true" style={{ background: buildFinanceGradient(theme) }} />}
            </div>
            {draft && <form id={panelId} className="ds-finance-colors" onSubmit={event => {
                event.preventDefault();
                saveFinanceTheme(draft);
                setTheme(draft);
                setDraft(null);
            }}>
                {colorFields.map(([key, label]) => <label key={key}>{label}
                    <input type="color" value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })} />
                </label>)}
                <div className="ds-actions">
                    <Button variant="ghost" onClick={() => setDraft(null)}>Cancelar</Button>
                    <Button type="submit">Salvar cores</Button>
                </div>
            </form>}
        </div>
    );
}

const periodOptions = PRESET_OPTIONS.map(({ id, label }) => ({ value: id, label }));

export function FinancePeriodFilter({ preset, onPresetChange, customRange, onRangeChange, linkLabel, onNavigate, compact = false }) {
    const start = useRef(null);
    useEffect(() => {
        if (preset === 'custom') start.current?.focus();
    }, [preset]);
    return <Card className={`ds-finance-period-filter${compact ? ' ds-finance-period-filter--compact' : ''}`}>
        {!compact && <SectionHeader title="Período" actions={<Button variant="outline" onClick={onNavigate}>{linkLabel}</Button>} />}
        <Tabs label="Período do relatório" items={periodOptions} value={preset} onChange={onPresetChange} />
        {compact && <Button variant="ghost" onClick={onNavigate}>{linkLabel} {Icons.ArrowRight()}</Button>}
        {preset === 'custom' && <FilterBar label="Intervalo personalizado">
            <FormField label="Data inicial"><DatePicker ref={start} value={customRange.startDate}
                onChange={event => onRangeChange({ ...customRange, startDate: event.target.value })} /></FormField>
            <FormField label="Data final"><DatePicker value={customRange.endDate}
                onChange={event => onRangeChange({ ...customRange, endDate: event.target.value })} /></FormField>
        </FilterBar>}
    </Card>;
}
