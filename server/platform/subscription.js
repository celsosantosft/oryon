const path = require('path');
const sqlite3 = require('sqlite3');
const { authenticateToken, authorizeRole } = require('../middlewares/auth');
const { checkoutAvailable } = require('./mercadoPago');
const { subscriptionsEnabled, subscriptionsLive } = require('./mercadoPagoSubscriptions');

function installSubscription(app) {
    app.get('/api/my-plan', authenticateToken, authorizeRole(['admin']), async (_req, res) => {
        res.set('Cache-Control', 'no-store');
        const profilePath = process.env.APP_PROFILE_PATH;
        if (!profilePath) return res.json({ subscription: null });

        // The provisioning process assigns this path to the installation.
        const companyDir = path.dirname(profilePath);
        const slug = path.basename(companyDir);
        const database = path.resolve(companyDir, '..', '..', 'platform.sqlite');
        const db = new sqlite3.Database(database, sqlite3.OPEN_READONLY, async error => {
            if (error) return res.status(503).json({ message: 'Assinatura indisponível no momento.' });
            const read = (sql, params = []) => new Promise((resolve, reject) => {
                db.get(sql, params, (err, row) => err ? reject(err) : resolve(row));
            });
            try {
                const subscription = await read(
                    'SELECT c.monthly_cents, c.due_day, c.billing_status, c.billing_cycle, c.billing_start_period, p.name AS plan_name FROM companies c LEFT JOIN plans p ON p.id=c.plan_id WHERE c.slug=? AND c.billing_configured=1', [slug]
                );
                if (!subscription) return res.json({ subscription: null });
                const invoice = await read(
                    'SELECT period, due_date, amount_cents, billing_cycle FROM invoices WHERE company_slug=? AND paid_at IS NULL ORDER BY due_date, id LIMIT 1', [slug]
                );
                const settings = invoice && await read('SELECT value FROM platform_settings WHERE id=1');
                const liveCard = await read(`SELECT status,provider_id FROM mercado_pago_subscriptions
                    WHERE company_slug=? AND live=1 AND status IN ('pending','authorized','paused')`, [slug]);
                const card = subscriptionsEnabled() && (subscriptionsLive() ? liveCard : await read(`SELECT status,provider_id
                    FROM mercado_pago_subscriptions WHERE company_slug=? AND live=0 AND status IN ('pending','authorized','paused')`, [slug]));
                const pixKey = settings && !liveCard ? JSON.parse(settings.value).pixKey || '' : '';
                res.json({ subscription, invoice: invoice || null, pixKey,
                    recurringCard: subscriptionsEnabled() ? {
                        status: card?.status || null,
                        cancelable: Boolean(card?.provider_id),
                        sandbox: !subscriptionsLive(),
                        available: !liveCard && subscription.billing_status === 'active' && invoice?.amount_cents > 0
                    } : null,
                    mercadoPago: !liveCard && checkoutAvailable() && subscription.billing_status === 'active' && invoice?.amount_cents > 0,
                    mercadoPagoPix: !liveCard && checkoutAvailable('pix') && subscription.billing_status === 'active' && invoice?.amount_cents > 0 });
            } catch {
                res.status(503).json({ message: 'Assinatura indisponível no momento.' });
            } finally {
                db.close();
            }
        });
        db.configure('busyTimeout', 3000);
    });
}

module.exports = { installSubscription };
