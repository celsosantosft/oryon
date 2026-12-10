const { randomUUID } = require('node:crypto');
const { authenticateToken, authorizeRole } = require('../middlewares/auth');
const { appConfig } = require('../config/appConfig');
const { cycleMonths, generateInvoice, isBillingPeriod } = require('./billing');
const { validSignature, withBillingDb } = require('./mercadoPago');

const dateFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' });
const activeStatuses = ['pending', 'authorized', 'paused'];

function subscriptionsEnabled() {
    return Boolean(process.env.APP_PROFILE_PATH && process.env.MERCADO_PAGO_SUBSCRIPTIONS_ACCESS_TOKEN
        && process.env.MERCADO_PAGO_SUBSCRIPTIONS_WEBHOOK_SECRET);
}

function subscriptionsLive() {
    return process.env.MERCADO_PAGO_SUBSCRIPTIONS_LIVE === '1';
}

async function request(endpoint, method = 'GET', body) {
    const response = await fetch(`https://api.mercadopago.com${endpoint}`, {
        method,
        signal: AbortSignal.timeout(9000),
        headers: {
            Authorization: `Bearer ${process.env.MERCADO_PAGO_SUBSCRIPTIONS_ACCESS_TOKEN}`,
            'Content-Type': 'application/json'
        },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (!response.ok) {
        const error = new Error(`Mercado Pago Subscriptions HTTP ${response.status}`);
        error.providerStatus = response.status;
        const details = await response.json().catch(() => null);
        error.providerUserRejected = response.status === 400 && details?.message === 'User bad request';
        const requestId = response.headers.get('x-request-id');
        error.providerRequestId = /^[a-zA-Z0-9-]{1,80}$/.test(requestId || '') ? requestId : undefined;
        throw error;
    }
    return response.json();
}

function checkoutUrl(value, providerId) {
    const url = new URL(value);
    if (url.origin !== 'https://www.mercadopago.com.br' || url.pathname !== '/subscriptions/checkout'
        || url.searchParams.get('preapproval_id') !== providerId) throw new Error('Checkout de assinatura inválido');
    return url.href;
}

function paymentDate(value) {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : dateFormat.format(date);
}

async function reconcile({ slug, get, run }, charge, payment) {
    if (charge.type !== 'scheduled' || charge.status !== 'processed' || charge.payment?.status !== 'approved'
        || charge.payment.status_detail !== 'accredited' || String(charge.payment.id) !== String(payment.id)
        || payment.live_mode !== true || payment.status !== 'approved' || payment.status_detail !== 'accredited'
        || charge.currency_id !== 'BRL' || payment.currency_id !== 'BRL' || payment.payment_type_id !== 'credit_card'
        || Number(charge.transaction_amount) !== Number(payment.transaction_amount)) return false;
    const debitDate = paymentDate(charge.debit_date);
    const paidDate = paymentDate(payment.date_approved);
    if (!debitDate || !paidDate) return false;
    const subscription = await get(`SELECT c.*, s.request_key, i.period AS first_period FROM mercado_pago_subscriptions s
        JOIN companies c ON c.slug=s.company_slug JOIN invoices i ON i.id=s.invoice_id AND i.company_slug=s.company_slug
        WHERE s.company_slug=? AND s.provider_id=? AND s.live=1`, [slug, charge.preapproval_id]);
    const period = debitDate.slice(0, 7);
    if (!subscription || String(charge.external_reference) !== subscription.request_key
        || period < subscription.first_period || !isBillingPeriod(subscription, period)) return false;
    const amountCents = Math.round(Number(payment.transaction_amount) * 100);
    if (subscription.monthly_cents !== amountCents) return false;
    const note = `Mercado Pago cartão recorrente · ${payment.id}`;
    const recorded = await get("SELECT company_slug,period FROM invoices WHERE note=? AND paid_by='Mercado Pago' AND payment_method='card'", [note]);
    if (recorded) return recorded.company_slug === slug && recorded.period === period;
    await generateInvoice({ run }, subscription, period);
    const updated = await run(`UPDATE invoices SET paid_at=CURRENT_TIMESTAMP, paid_date=?, paid_by='Mercado Pago',
        payment_method='card', note=? WHERE company_slug=? AND period=? AND amount_cents=? AND paid_at IS NULL
        AND NOT EXISTS (SELECT 1 FROM invoices WHERE note=? AND paid_by='Mercado Pago' AND payment_method='card')`,
    [paidDate, note, slug, period, amountCents, note]);
    if (updated.changes) return true;
    const existing = await get('SELECT note FROM invoices WHERE company_slug=? AND period=?', [slug, period]);
    return existing?.note === note;
}

function installMercadoPagoSubscriptions(app) {
    const admin = [authenticateToken, authorizeRole(['admin'])];
    app.post('/api/my-plan/recurring-card', ...admin, async (req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!subscriptionsEnabled()) return res.sendStatus(503);
        try {
            return await withBillingDb(async ({ slug, get, run }) => {
                const live = Number(subscriptionsLive());
                const existing = await get(`SELECT * FROM mercado_pago_subscriptions WHERE company_slug=? AND live=?
                    AND status IN ('pending','authorized','paused')`, [slug, live]);
                if (existing) {
                    if (existing.status === 'pending' && existing.checkout_url) return res.json({ checkoutUrl: existing.checkout_url });
                    return res.status(409).json({ message: 'Já existe uma autorização de cartão para esta empresa. Confira o status antes de tentar novamente.' });
                }
                const payerEmail = typeof req.body?.payerEmail === 'string' ? req.body.payerEmail.trim() : '';
                if (payerEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payerEmail)) {
                    return res.status(422).json({ message: 'Informe o e-mail da conta que vai autorizar o cartão no Mercado Pago.' });
                }
                const invoice = await get(`SELECT i.id,i.period,i.due_date,i.amount_cents,i.billing_cycle
                    FROM invoices i JOIN companies c ON c.slug=i.company_slug
                    WHERE i.company_slug=? AND i.paid_at IS NULL AND c.status='active' AND c.billing_status='active'
                    AND c.billing_configured=1 AND c.monthly_cents=i.amount_cents AND c.billing_cycle=i.billing_cycle
                    ORDER BY i.due_date,i.id LIMIT 1`, [slug]);
                const today = dateFormat.format(new Date());
                if (!invoice || invoice.amount_cents <= 0 || invoice.period !== req.body?.period || invoice.due_date < today) {
                    return res.status(409).json({ message: 'A renovação no cartão exige uma fatura em aberto, com valor e ciclo atuais e vencimento a partir de hoje.' });
                }
                const reference = randomUUID();
                const result = await run(`INSERT OR IGNORE INTO mercado_pago_subscriptions(company_slug,live,invoice_id,request_key)
                    SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM invoices WHERE id=? AND paid_at IS NULL)
                    AND (?=0 OR NOT EXISTS (SELECT 1 FROM mercado_pago_orders WHERE invoice_id=? AND live=1))`,
                [slug, live, invoice.id, reference, invoice.id, live, invoice.id]);
                if (!result.changes) return res.status(409).json({ message: 'Já existe um pagamento iniciado para esta fatura.' });
                const start = new Date(`${invoice.due_date}T23:59:00-03:00`);
                const subscription = await request('/preapproval', 'POST', {
                    reason: 'Assinatura Tudo no Verde',
                    external_reference: reference,
                    payer_email: payerEmail,
                    status: 'pending',
                    auto_recurring: {
                        frequency: cycleMonths(invoice.billing_cycle), frequency_type: 'months',
                        transaction_amount: invoice.amount_cents / 100, currency_id: 'BRL', start_date: start.toISOString()
                    },
                    back_url: new URL('/meu-plano', appConfig.publicAppUrl).href
                }).catch(async error => {
                    // Release only a request the provider definitively rejected before authorization.
                    if ([400, 401, 403, 422].includes(error.providerStatus)) {
                        await run("UPDATE mercado_pago_subscriptions SET status='cancelled' WHERE request_key=? AND provider_id IS NULL", [reference]);
                    }
                    throw error;
                });
                if (!/^[a-f0-9]{32}$/i.test(subscription.id || '') || subscription.external_reference !== reference
                    || subscription.status !== 'pending') throw new Error('Assinatura inesperada');
                const url = checkoutUrl(subscription.init_point, subscription.id);
                await run("UPDATE mercado_pago_subscriptions SET provider_id=?,checkout_url=? WHERE request_key=? AND status='pending'",
                    [subscription.id, url, reference]);
                return res.json({ checkoutUrl: url });
            });
        } catch (error) {
            if (error.providerStatus) {
                console.warn('[Mercado Pago] Autorização recorrente recusada', {
                    status: error.providerStatus, requestId: error.providerRequestId
                });
            }
            if (error.providerUserRejected) {
                return res.status(422).json({ message: 'O Mercado Pago recusou os dados da conta pagadora. Confira o e-mail usado para entrar no Mercado Pago e tente novamente.' });
            }
            return res.status(502).json({ message: 'Não foi possível verificar a autorização no Mercado Pago. Confira o status antes de tentar novamente.' });
        }
    });

    app.post('/api/my-plan/recurring-card/cancel', ...admin, async (_req, res) => {
        res.set('Cache-Control', 'no-store');
        if (!subscriptionsEnabled()) return res.sendStatus(503);
        try {
            return await withBillingDb(async ({ slug, get, run }) => {
                const record = await get('SELECT provider_id,request_key FROM mercado_pago_subscriptions WHERE company_slug=? AND live=? AND status<>?',
                    [slug, Number(subscriptionsLive()), 'cancelled']);
                if (!record?.provider_id) return res.status(409).json({ message: 'Não há uma autorização confirmada para cancelar.' });
                const result = await request(`/preapproval/${record.provider_id}`, 'PUT', { status: 'cancelled' });
                if (result.status !== 'cancelled' || result.id !== record.provider_id) throw new Error('Cancelamento não confirmado');
                await run('UPDATE mercado_pago_subscriptions SET status=?,checkout_url=NULL WHERE request_key=?', ['cancelled', record.request_key]);
                return res.sendStatus(204);
            });
        } catch {
            return res.status(502).json({ message: 'O Mercado Pago ainda não confirmou o cancelamento.' });
        }
    });

    app.post('/api/my-plan/mercado-pago/subscriptions/webhook', async (req, res) => {
        if (!subscriptionsEnabled()) return res.sendStatus(503);
        const id = req.query['data.id'];
        const type = req.query.type || req.body?.type;
        if (typeof id !== 'string' || !/^[a-z0-9]{1,64}$/i.test(id)
            || !validSignature(process.env.MERCADO_PAGO_SUBSCRIPTIONS_WEBHOOK_SECRET, id, req.get('x-request-id'), req.get('x-signature'))) {
            return res.sendStatus(401);
        }
        if (req.body?.live_mode !== subscriptionsLive()) return res.sendStatus(200);
        try {
            if (type === 'subscription_preapproval') {
                const data = await request(`/preapproval/${id}`);
                if (data.id === id && [...activeStatuses, 'cancelled'].includes(data.status)) {
                    const url = data.status === 'pending' ? checkoutUrl(data.init_point, id) : null;
                    await withBillingDb(({ slug, run }) => run(`UPDATE mercado_pago_subscriptions SET status=?,provider_id=?,checkout_url=?
                        WHERE company_slug=? AND live=? AND (provider_id=? OR provider_id IS NULL)
                        AND request_key=? AND status<>'cancelled'`,
                    [data.status, id, url, slug, Number(subscriptionsLive()), id, data.external_reference]));
                }
            }
            if (type === 'subscription_authorized_payment' && subscriptionsLive() && /^\d+$/.test(id)) {
                const charge = await request(`/authorized_payments/${id}`);
                if (String(charge.id) === id && charge.payment?.status === 'approved' && /^\d+$/.test(String(charge.payment.id))) {
                    const payment = await request(`/v1/payments/${charge.payment.id}`);
                    const recorded = await withBillingDb(db => reconcile(db, charge, payment));
                    if (!recorded) return res.sendStatus(503);
                }
            }
            return res.sendStatus(200);
        } catch {
            return res.sendStatus(503);
        }
    });
}

module.exports = { installMercadoPagoSubscriptions, subscriptionsEnabled, subscriptionsLive, reconcile };
