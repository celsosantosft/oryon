const { createHmac, timingSafeEqual, randomUUID } = require('node:crypto');
const path = require('node:path');
const sqlite3 = require('sqlite3');
const { authenticateToken, authorizeRole } = require('../middlewares/auth');
const { appConfig } = require('../config/appConfig');

function validSignature(secret, orderId, requestId, signature) {
    const fields = new URLSearchParams(String(signature || '').replace(/,\s*/g, '&'));
    const timestamp = fields.get('ts');
    const digest = fields.get('v1');
    if (!/^\d+$/.test(timestamp || '') || !/^[a-f\d]{64}$/i.test(digest || '')) return false;
    const received = Buffer.from(digest, 'hex');
    return [...new Set([orderId.toLowerCase(), orderId])].some(id => {
        const manifest = `id:${id};${requestId ? `request-id:${requestId};` : ''}ts:${timestamp};`;
        return timingSafeEqual(createHmac('sha256', secret).update(manifest).digest(), received);
    });
}

function isCredited(order, amountCents) {
    return order.status === 'processed' && order.status_detail === 'accredited'
        && order.currency === 'BRL' && Number(order.total_paid_amount) === amountCents / 100;
}

function credentials(method) {
    return method === 'pix'
        ? { token: process.env.MERCADO_PAGO_PIX_ACCESS_TOKEN, secret: process.env.MERCADO_PAGO_PIX_WEBHOOK_SECRET }
        : { token: process.env.MERCADO_PAGO_ACCESS_TOKEN, secret: process.env.MERCADO_PAGO_WEBHOOK_SECRET };
}

function checkoutEnabled(method = 'checkout') {
    const { token, secret } = credentials(method);
    return Boolean(process.env.APP_PROFILE_PATH && token && secret);
}

function isLive(method) {
    const mode = method === 'pix'
        ? (process.env.MERCADO_PAGO_PIX_LIVE ?? process.env.MERCADO_PAGO_LIVE)
        : process.env.MERCADO_PAGO_LIVE;
    return mode === '1';
}

function checkoutAvailable(method = 'checkout') {
    return checkoutEnabled(method)
        && (isLive(method) || !(checkoutEnabled('pix') && isLive('pix')));
}

async function withBillingDb(action) {
    const companyDir = path.dirname(process.env.APP_PROFILE_PATH);
    const slug = path.basename(companyDir);
    const database = path.resolve(companyDir, '..', '..', 'platform.sqlite');
    const db = await new Promise((resolve, reject) => {
        const connection = new sqlite3.Database(database, sqlite3.OPEN_READWRITE, error => error ? reject(error) : resolve(connection));
    });
    db.configure('busyTimeout', 3000);
    const get = (sql, args) => new Promise((resolve, reject) => db.get(sql, args, (error, row) => error ? reject(error) : resolve(row)));
    const run = (sql, args) => new Promise((resolve, reject) => db.run(sql, args, function (error) {
        if (error) reject(error); else resolve({ changes: this.changes });
    }));
    try { return await action({ slug, get, run }); }
    finally { db.close(); }
}

async function orderRequest(endpoint, options = {}, method = 'checkout') {
    const response = await fetch(`https://api.mercadopago.com/v1/orders${endpoint}`, {
        ...options, signal: AbortSignal.timeout(9000),
        headers: { Authorization: `Bearer ${credentials(method).token}`, ...options.headers }
    });
    if (!response.ok) throw new Error(`Mercado Pago HTTP ${response.status}`);
    return response.json();
}

// Replace a reservation only after Mercado Pago confirms the original order cannot be paid.
async function prepareOrder({ invoice, live, method, get, run, createOrder }) {
    for (let pass = 0; pass < 2; pass++) {
        const attempt = await get(`SELECT o.request_key,o.order_id,o.method FROM mercado_pago_orders o
            JOIN invoices i ON i.id=o.invoice_id WHERE o.invoice_id=? AND o.live=? AND i.paid_at IS NULL`, [invoice.id, live]);
        if (!attempt) return null;

        const endpoint = attempt.order_id && `/${encodeURIComponent(attempt.order_id)}`;
        let order = endpoint ? await orderRequest(endpoint, {}, attempt.method) : await createOrder(attempt);
        if (!endpoint) {
            await run('UPDATE mercado_pago_orders SET order_id=? WHERE request_key=? AND order_id IS NULL', [order.id, attempt.request_key]);
        }
        const payable = ['created', 'action_required'].includes(order.status);
        if (payable && attempt.method === method) return order;
        if (payable && pass === 0) {
            order = await orderRequest(`/${encodeURIComponent(order.id)}/cancel`, {
                method: 'POST', headers: { 'X-Idempotency-Key': `cancel-${attempt.request_key}` }
            }, attempt.method);
        }
        if (pass > 0 || !['expired', 'canceled', 'failed'].includes(order.status)) return null;

        await run(`UPDATE mercado_pago_orders SET request_key=?,order_id=NULL,method=?
            WHERE request_key=? AND order_id=? AND EXISTS (SELECT 1 FROM invoices WHERE id=? AND paid_at IS NULL)`,
        [randomUUID(), method, attempt.request_key, order.id, invoice.id]);
    }
    return null;
}

function installMercadoPago(app) {
    app.post('/api/my-plan/checkout', authenticateToken, authorizeRole(['admin']), async (req, res) => {
        res.set('Cache-Control', 'no-store');
        const method = req.body?.method === 'pix' ? 'pix' : 'checkout';
        if (!checkoutAvailable(method)) return res.sendStatus(503);
        if (method === 'pix' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.user.email || '')) {
            return res.status(422).json({ message: 'Cadastre um e-mail válido no seu usuário para gerar o Pix.' });
        }
        try {
            await withBillingDb(async ({ slug, get, run }) => {
                const invoice = await get(`SELECT i.id,i.period,i.amount_cents FROM invoices i JOIN companies c ON c.slug=i.company_slug
                    WHERE i.company_slug=? AND i.paid_at IS NULL AND c.status='active' AND c.billing_status='active'
                    AND c.billing_configured=1 ORDER BY i.due_date,i.id LIMIT 1`, [slug]);
                if (!invoice || invoice.amount_cents <= 0 || invoice.period !== req.body?.period) {
                    return res.status(409).json({ message: 'A cobrança mudou. Atualize a página para consultar o valor atual.' });
                }
                const live = Number(isLive(method));
                const blocked = () => get(`SELECT 1 FROM mercado_pago_subscriptions
                    WHERE company_slug=? AND live=1 AND status IN ('pending','authorized','paused')`, [slug]);
                if (live && await blocked()) {
                    return res.status(409).json({ message: 'A cobrança está vinculada à renovação no cartão.' });
                }
                await run(`INSERT OR IGNORE INTO mercado_pago_orders(invoice_id, live, request_key, method)
                    SELECT ?,?,?,? WHERE ?=0 OR NOT EXISTS (SELECT 1 FROM mercado_pago_subscriptions
                    WHERE company_slug=? AND live=1 AND status IN ('pending','authorized','paused'))`,
                [invoice.id, live, randomUUID(), method, live, slug]);
                if (live && await blocked()) {
                    return res.status(409).json({ message: 'A cobrança está vinculada à renovação no cartão.' });
                }
                const amount = (invoice.amount_cents / 100).toFixed(2);
                const returnUrl = new URL('/meu-plano', appConfig.publicAppUrl).href;
                const pix = method === 'pix';
                const createOrder = attempt => {
                    const orderPix = attempt.method === 'pix';
                    return orderRequest('', {
                        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': attempt.request_key },
                        body: JSON.stringify({
                            type: 'online', processing_mode: orderPix ? 'automatic' : 'manual', total_amount: amount,
                            external_reference: attempt.request_key,
                            ...(orderPix ? {
                                payer: { email: req.user.email },
                                transactions: { payments: [{ amount, expiration_time: 'PT30M', payment_method: { id: 'pix', type: 'bank_transfer' } }] }
                            } : {
                                items: [{ title: 'Assinatura Oryon', quantity: 1, unit_price: amount }],
                                config: { online: { success_url: returnUrl, pending_url: returnUrl, failure_url: returnUrl, auto_return: 'all' } }
                            })
                        })
                    }, attempt.method);
                };
                const order = await prepareOrder({ invoice, live, method, get, run, createOrder });
                if (!order) {
                    return res.status(409).json({ message: 'Confira o status da cobrança em instantes antes de gerar outro pagamento.' });
                }
                if (pix) {
                    const payment = order.transactions?.payments?.[0]?.payment_method;
                    if (!payment?.qr_code || !/^[A-Za-z0-9+/=]+$/.test(payment.qr_code_base64 || '')) throw new Error('Pix inválido');
                    return res.json({ pix: { code: payment.qr_code, image: payment.qr_code_base64, amountCents: invoice.amount_cents, sandbox: !live } });
                }
                const checkout = new URL(order.checkout_url);
                if (checkout.protocol !== 'https:' || checkout.hostname !== 'www.mercadopago.com.br') throw new Error('Checkout inválido');
                res.json({ checkoutUrl: checkout.href });
            });
        } catch {
            res.status(502).json({ message: 'Não foi possível preparar o pagamento no Mercado Pago agora.' });
        }
    });

    app.post(['/api/my-plan/mercado-pago/webhook', '/api/my-plan/mercado-pago/pix/webhook'], async (req, res) => {
        const method = req.path.endsWith('/pix/webhook') ? 'pix' : 'checkout';
        if (!checkoutEnabled(method)) return res.sendStatus(503);
        const orderId = req.query['data.id'];
        if (typeof orderId !== 'string' || !/^ORD[A-Z0-9]{8,60}$/i.test(orderId)
            || !validSignature(credentials(method).secret, orderId, req.get('x-request-id'), req.get('x-signature'))) {
            console.warn('[Mercado Pago] Webhook rejeitado', { method, validOrderId: typeof orderId === 'string' && /^ORD[A-Z0-9]{8,60}$/i.test(orderId), hasSignature: Boolean(req.get('x-signature')), hasRequestId: Boolean(req.get('x-request-id')) });
            return res.sendStatus(401);
        }
        if (req.query.type !== 'order' || req.body?.live_mode !== true || !isLive(method)) return res.sendStatus(200);
        try {
            await withBillingDb(async ({ slug, get, run }) => {
                const invoice = await get(`SELECT i.id,i.amount_cents,i.paid_at,o.request_key FROM invoices i JOIN mercado_pago_orders o ON o.invoice_id=i.id
                    WHERE i.company_slug=? AND o.order_id=? AND o.live=1 AND o.method=?`, [slug, orderId, method]);
                if (!invoice || invoice.paid_at) return;
                const order = await orderRequest(`/${encodeURIComponent(orderId)}`, {}, method);
                if (order.id !== orderId || order.external_reference !== invoice.request_key || !isCredited(order, invoice.amount_cents)) return;
                const paidAt = new Date(order.last_updated_date);
                if (Number.isNaN(paidAt.getTime())) throw new Error('Data de pagamento inválida');
                const paidDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(paidAt);
                const method = order.transactions?.payments?.find(payment => payment.status === 'processed')?.payment_method;
                const paymentMethod = method?.id === 'pix' ? 'pix' : ({ credit_card: 'card', debit_card: 'card', ticket: 'boleto' })[method?.type] || 'other';
                await run(`UPDATE invoices SET paid_at=CURRENT_TIMESTAMP, paid_date=?, paid_by='Mercado Pago', payment_method=?, note=?
                    WHERE id=? AND company_slug=? AND paid_at IS NULL`, [paidDate, paymentMethod, orderId, invoice.id, slug]);
            });
            res.sendStatus(200);
        } catch {
            res.sendStatus(503);
        }
    });
}

module.exports = { checkoutAvailable, installMercadoPago, validSignature, isCredited, withBillingDb };
