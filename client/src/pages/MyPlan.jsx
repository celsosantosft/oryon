import { useEffect, useState } from 'react';
import LoadingSpinner from '../components/oryon/LoadingSpinner';
import { createPortal } from 'react-dom';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Card, EmptyState, Input, Modal, PageHeader, SectionHeader, StatusBadge } from '../components/oryon/ui';
import '../styles/oryon-tokens.css';
import { dateLabel, elapsedDays, money, today, billingCycle, invoicePeriodLabel } from '../utils/platformDomain';
import planArtwork from '../assets/my-plan-tudo-no-verde.png';
import './MyPlan.css';

export default function MyPlan() {
    const { API_BASE_URL, token, user } = useAuth();
    const [data, setData] = useState(null);
    const [error, setError] = useState(false);
    const [retry, setRetry] = useState(0);
    const [paying, setPaying] = useState(false);
    const [feedback, setFeedback] = useState('');
    const [checkoutBusy, setCheckoutBusy] = useState(false);
    const [checkoutError, setCheckoutError] = useState('');
    const [pix, setPix] = useState(null);
    const isAdmin = user?.role === 'admin';
    const [search] = useSearchParams();
    const section = search.get('secao');

    useEffect(() => {
        if (data && section === 'cobranca') document.getElementById('cobranca-do-plano')?.focus();
    }, [data, section]);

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
    const { subscription, invoice, pixKey, mercadoPago, mercadoPagoPix } = data || {};
    const currentDay = today();
    const overdue = invoice && invoice.due_date < currentDay;
    const daysLeft = invoice && elapsedDays(currentDay, invoice.due_date);
    const cancelled = subscription?.billing_status === 'cancelled';
    const status = cancelled ? 'Cancelada' : overdue ? 'Em atraso' : subscription?.billing_status === 'exempt' ? 'Isenta'
        : subscription?.billing_status === 'trial' ? 'Em teste' : 'Em dia';

    async function openCheckout(method) {
        setCheckoutBusy(true);
        setCheckoutError('');
        try {
            const response = await fetch(`${API_BASE_URL}/my-plan/checkout`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ period: invoice.period, method })
            });
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            if (method === 'pix' && result.pix) {
                setFeedback('');
                setPix(result.pix);
            } else if (result.checkoutUrl) {
                window.location.assign(result.checkoutUrl);
            } else {
                throw new Error('O Mercado Pago não retornou os dados do pagamento.');
            }
        } catch (error) {
            setCheckoutError(error.message || 'Não foi possível abrir o checkout.');
        } finally {
            setCheckoutBusy(false);
        }
    }

    async function copyPix() {
        try {
            await navigator.clipboard.writeText(pix?.code || pixKey);
            setFeedback(pix ? 'Código Pix copiado.' : 'Chave Pix copiada.');
        } catch {
            setFeedback(pix ? 'Selecione o código Pix para copiar manualmente.' : 'Selecione a chave Pix para copiar manualmente.');
        }
    }

    return <div className="ds-page my-plan">
        <PageHeader title="Meu plano" description="Consulte sua assinatura e acompanhe as cobranças da empresa." />
        {error ? <EmptyState title="Não foi possível consultar a assinatura" action={
            <Button onClick={() => { setError(false); setRetry(value => value + 1); }}>Tentar novamente</Button>
        } /> : !data ? <LoadingSpinner fullScreen={false} /> : !subscription ?
            <EmptyState title="Assinatura ainda não configurada" description="A mensalidade será exibida aqui quando estiver disponível." /> :
            <div className="my-plan-layout">
                <div className="my-plan-details">
                    {section === 'upgrade' && <Card as="section" className="my-plan-card my-plan-upgrades">
                        <SectionHeader title="Compare os planos" description="Os valores abaixo são do mesmo ciclo da sua assinatura." />
                        {data.upgrades?.length ? <>
                            <div className="my-plan-upgrade-option">
                                <strong>{subscription.plan_name} · Plano atual</strong>
                                <span>{money(subscription.monthly_cents)} {billingCycle(subscription.billing_cycle).suffix}</span>
                            </div>
                            {data.upgrades.map(option => <article className="my-plan-upgrade-option" key={option.id}>
                                <strong>{option.name} · {money(option.priceCents)} {billingCycle(subscription.billing_cycle).suffix}</strong>
                                <ul>{option.added.map(name => <li key={name}>{name}</li>)}</ul>
                                <Link className="ds-button ds-button--outline" to="/suporte" state={{ upgrade: option.name }}>
                                    Solicitar upgrade
                                </Link>
                            </article>)}
                        </> : <EmptyState title="Nenhum upgrade disponível para seu plano" />}
                    </Card>}
                    <Card as="section" className="my-plan-card">
                        <SectionHeader title="Assinatura" actions={
                            <StatusBadge tone={cancelled || overdue ? 'danger' : status === 'Em dia' ? 'success' : 'neutral'}>{status}</StatusBadge>
                        } />
                        <div className="my-plan-row my-plan-summary">
                            <div><span>Plano contratado</span><strong>{subscription.plan_name || 'Plano ainda não definido'}</strong></div>
                            <div><span>Cobrança {billingCycle(subscription.billing_cycle).label.toLowerCase()}</span><strong className="my-plan-price">{money(subscription.monthly_cents)} <small>{billingCycle(subscription.billing_cycle).suffix}</small></strong></div>
                        </div>
                    </Card>
                    <Card as="section" className="my-plan-card" id="cobranca-do-plano" tabIndex={-1}>
                        <SectionHeader title="Cobrança" />
                        <div className="my-plan-row my-plan-billing">
                            <div>
                                <strong>{invoice ? `Vencimento · ${dateLabel(invoice.due_date)}` : 'Nenhuma cobrança em aberto'}</strong>
                                {invoice && <p>{overdue ? `Vencida há ${elapsedDays(invoice.due_date, currentDay)} dia(s)`
                                    : daysLeft === 0 ? 'Vence hoje' : daysLeft === 1 ? 'Falta 1 dia para vencer' : `Faltam ${daysLeft} dias para vencer`}</p>}
                                {invoice && !pixKey && !mercadoPago && !mercadoPagoPix && <p>Pagamento online indisponível.</p>}
                                {invoice && <p>Período {invoicePeriodLabel(invoice)} · {money(invoice.amount_cents)}</p>}
                            </div>
                            {mercadoPagoPix && <Button busy={checkoutBusy} onClick={() => openCheckout('pix')}>Gerar Pix</Button>}
                            {mercadoPago && <Button variant={mercadoPagoPix ? 'outline' : 'primary'} busy={checkoutBusy} onClick={() => openCheckout('checkout')}>Pagar com Mercado Pago</Button>}
                            {invoice && pixKey && <Button variant={mercadoPago || mercadoPagoPix ? 'outline' : 'primary'} onClick={() => { setFeedback(''); setPaying(true); }}>{mercadoPago || mercadoPagoPix ? 'Pix manual' : 'Pagar assinatura'}</Button>}
                        </div>
                        {checkoutError && <p role="alert">{checkoutError}</p>}
                    </Card>
                </div>
                <img className="my-plan-artwork" src={planArtwork} width={1254} height={1254} loading="lazy" decoding="async" alt="Sua empresa na palma da sua mão" />
            </div>}
        {pix && createPortal(
            <div className="my-plan-pix">
                <Modal isOpen title="Pagar com Pix" manageFocus onClose={() => setPix(null)}>
                    <div className="my-plan-pix-content">
                        <div className="my-plan-pix-summary">
                            <strong>{money(pix.amountCents)}</strong>
                            {pix.sandbox && <StatusBadge tone="neutral">Modo de teste</StatusBadge>}
                        </div>
                        <img className="my-plan-pix-qr" width="192" height="192"
                            src={`data:image/png;base64,${pix.image}`} alt="QR Code do Pix" />
                        <p className="my-plan-pix-hint">Escaneie o QR Code ou cole o código no app do seu banco.</p>
                        <label className="my-plan-pix-code">
                            Pix Copia e Cola
                            <Input value={pix.code} readOnly onFocus={event => event.target.select()} />
                        </label>
                        <Button onClick={copyPix}>Copiar código Pix</Button>
                        <p className="my-plan-pix-feedback" role="status">{feedback}</p>
                    </div>
                </Modal>
            </div>,
            document.body
        )}
        {invoice && pixKey && <Modal isOpen={paying} title="Pagar assinatura via Pix" manageFocus onClose={() => setPaying(false)}>
            <p>Valor da cobrança <strong>{money(invoice.amount_cents)}</strong></p>
            <p>Vencimento {dateLabel(invoice.due_date)}</p>
            <label>Chave Pix <input className="ds-field" value={pixKey} readOnly /></label>
            <p role="status">{feedback}</p>
            <Button onClick={copyPix}>Copiar chave Pix</Button>
        </Modal>}
    </div>;
}
