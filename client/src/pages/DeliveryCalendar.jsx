import React, { useEffect, useId, useState } from 'react';
import axios from 'axios';
import { Icons } from '../components/Icons';
import { Button, Card, IconButton } from '../components/oryon/ui';
import './DeliveryCalendar.css';

const weekdays = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' });
const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' });

export default function DeliveryCalendar({ apiBaseUrl, token }) {
    const today = localDay.format(new Date());
    const [month, setMonth] = useState(() => today.slice(0, 7));
    const [selectedDate, setSelectedDate] = useState(null);
    const [result, setResult] = useState(null);
    const [retry, setRetry] = useState(0);
    const titleId = useId();
    const [year, monthNumber] = month.split('-').map(Number);
    const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
    const dayCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const monthResult = result?.month === month && result?.retry === retry ? result : null;

    useEffect(() => {
        const controller = new AbortController();
        axios.get(`${apiBaseUrl}/api/dashboard/deliveries`, {
            params: { month }, headers: { Authorization: `Bearer ${token}` }, signal: controller.signal,
        }).then(({ data }) => {
            if (!controller.signal.aborted) setResult({ month, retry, deliveries: data.deliveries });
        }).catch(() => {
            if (!controller.signal.aborted) setResult({ month, retry, error: true });
        });
        return () => controller.abort();
    }, [apiBaseUrl, token, month, retry]);

    const navigateMonth = offset => {
        setSelectedDate(null);
        setResult(null);
        setMonth(new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7));
    };
    const byDate = new Map();
    for (const delivery of monthResult?.deliveries || []) {
        const day = byDate.get(delivery.delivery_date) || [];
        day.push(delivery);
        byDate.set(delivery.delivery_date, day);
    }
    const selectedDeliveries = byDate.get(selectedDate) || [];

    return (
        <Card as="section" className="overview-card delivery-calendar" aria-labelledby={titleId}>
            <div className="delivery-calendar-header">
                <h2 id={titleId}><Icons.Calendar aria-hidden="true" />Calendário de Entregas</h2>
                <div className="delivery-calendar-navigation">
                    <IconButton label="Mês anterior" variant="outline" icon={<Icons.ChevronRight className="delivery-calendar-previous" />} onClick={() => navigateMonth(-1)} />
                    <span aria-live="polite" className="delivery-calendar-month">{monthLabel.format(firstDay)} {year}</span>
                    <IconButton label="Próximo mês" variant="outline" icon={<Icons.ChevronRight />} onClick={() => navigateMonth(1)} />
                </div>
            </div>
            <div className="delivery-calendar-grid" aria-busy={!monthResult}>
                {weekdays.map(label => <abbr key={label} title={label}>{label[0]}</abbr>)}
                {Array.from({ length: firstDay.getUTCDay() }, (_, index) => <span key={`empty-${index}`} aria-hidden="true" />)}
                {Array.from({ length: dayCount }, (_, index) => {
                    const day = index + 1;
                    const date = `${month}-${String(day).padStart(2, '0')}`;
                    const count = byDate.get(date)?.length || 0;
                    return (
                        <button key={date} type="button" className="delivery-calendar-day"
                            aria-current={date === today ? 'date' : undefined} aria-pressed={date === selectedDate}
                            aria-label={`${dateLabel.format(new Date(`${date}T00:00:00Z`))}${monthResult?.deliveries ? `, ${count} ${count === 1 ? 'entrega' : 'entregas'}` : ''}`}
                            onClick={() => setSelectedDate(date)}>
                            <span>{day}</span>
                            {count > 0 && <span className="delivery-calendar-count" aria-hidden="true">{count}</span>}
                        </button>
                    );
                })}
            </div>
            {!monthResult && <p className="delivery-calendar-feedback" role="status">Carregando entregas…</p>}
            {monthResult?.error && <div className="delivery-calendar-feedback" role="alert">
                <span>Não foi possível carregar as entregas.</span>
                <Button variant="outline" onClick={() => setRetry(value => value + 1)}>Tentar novamente</Button>
            </div>}
            {monthResult?.deliveries && selectedDate && <div className="delivery-calendar-details" aria-live="polite">
                <h3>{dateLabel.format(new Date(`${selectedDate}T00:00:00Z`))}</h3>
                {selectedDeliveries.length ? <ul>{selectedDeliveries.map(delivery => (
                    <li key={delivery.id}>
                        <strong>{delivery.client_name}</strong>
                        <span>{[delivery.tracking_code, delivery.status].filter(Boolean).join(' · ')}</span>
                    </li>
                ))}</ul> : <p>Nenhuma entrega prevista para este dia.</p>}
            </div>}
        </Card>
    );
}
