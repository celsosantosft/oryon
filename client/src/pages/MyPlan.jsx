import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Card, EmptyState, Modal, PageHeader, Skeleton, StatusBadge } from '../components/oryon/ui';
import { dateLabel, elapsedDays, money, today, billingCycle, invoicePeriodLabel } from '../utils/platformDomain';
import './MyPlan.css';

export default function MyPlan() {
    const { API_BASE_URL, token, user } = useAuth();
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);
    const [paying, setPaying] = useState(false);
    const [feedback, setFeedback] = useState('');
    const isAdmin = user?.role === 'admin';

    useEffect(() => {
        if (!isAdmin) return;
        const controller = new AbortController();
        fetch(`${API_BASE_URL}/my-plan`, {
            headers: { Authorization: `Bearer ${token}` }, signal: controller.signal
        }).then(response => {
            if (!response.ok) throw new Error('Falha ao consultar assinatura.');
            return response.json();
        }).then(setData).catch(error => {
            if (error.name !== 'AbortError') setError(true);
        });
        return () => controller.abort();
    }, [API_BASE_URL, token, isAdmin, retry]);

    if (!isAdmin) return <Navigate to="/" replace />;
    const { subscription, invoice, pixKey } = data || {};
    const currentDay = today();
    const overdue = invoice && invoice.due_date < currentDay;
    const daysLeft = invoice && elapsedDays(currentDay, invoice.due_date);
    const status = overdue ? 'Em atraso' : subscription?.billing_status === 'exempt' ? 'Isenta'
        : subscription?.billing_status === 'trial' ? 'Em teste' : 'Em dia';

    async function copyPix() {
        try {
            await navigator.clipboard.writeText(pixKey);
            setFeedback('Chave Pix copiada.');
        } catch {
            setFeedback('Selecione a chave Pix para copiar manualmente.');
        }
    }

    return <div className="my-plan">
        <PageHeader title="Meu plano" />
        {error ? <EmptyState title="Não foi possível consultar a assinatura" action={
            <Button onClick={() => { setError(false); setRetry(value => value + 1); }}>Tentar novamente</Button>
        } /> : !data ? <Skeleton label="Carregando assinatura" /> : !subscription ?
            <EmptyState title="Assinatura ainda não configurada" description="A mensalidade será exibida aqui quando estiver disponível." /> :
            <Card as="section" className="my-plan-card">
                <div className="my-plan-row">
                    <div><h2>Seu plano</h2><strong>{subscription.plan_name || 'Plano ainda não definido'}</strong></div>
                    <StatusBadge tone={overdue ? 'danger' : status === 'Em dia' ? 'success' : 'neutral'}>{status}</StatusBadge>
                </div>
                <p className="my-plan-price">{money(subscription.monthly_cents)}<small>{billingCycle(subscription.billing_cycle).suffix}</small></p>
                <p>Cobrança {billingCycle(subscription.billing_cycle).label.toLowerCase()}{invoice && ` · Período ${invoicePeriodLabel(invoice)}`}</p>
                <div className="my-plan-row my-plan-billing">
                    <div>
                        <strong>{invoice ? `Vencimento · ${dateLabel(invoice.due_date)}` : 'Nenhuma cobrança em aberto'}</strong>
                        {invoice && <p>{overdue ? `Vencida há ${elapsedDays(invoice.due_date, currentDay)} dia(s)`
                            : daysLeft === 0 ? 'Vence hoje' : daysLeft === 1 ? 'Falta 1 dia para vencer' : `Faltam ${daysLeft} dias para vencer`}</p>}
                        {invoice && !pixKey && <p>A chave Pix ainda não foi disponibilizada.</p>}
                    </div>
                    {invoice && pixKey && <Button onClick={() => { setFeedback(''); setPaying(true); }}>Pagar assinatura</Button>}
                </div>
            </Card>}
        {invoice && pixKey && <Modal isOpen={paying} title="Pagar assinatura via Pix" manageFocus onClose={() => setPaying(false)}>
            <p>Valor da cobrança <strong>{money(invoice.amount_cents)}</strong></p>
            <p>Vencimento {dateLabel(invoice.due_date)}</p>
            <label>Chave Pix <input className="ds-field" value={pixKey} readOnly /></label>
            <p role="status">{feedback}</p>
            <Button onClick={copyPix}>Copiar chave Pix</Button>
        </Modal>}
    </div>;
}
