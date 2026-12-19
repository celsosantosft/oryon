const path = require('path');
const sqlite3 = require('sqlite3');
const { authenticateToken, authorizeRole } = require('../middlewares/auth');
const { upgradeOptions } = require('./plans');
const { checkoutAvailable } = require('./mercadoPago');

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
            const all = (sql) => new Promise((resolve, reject) => {
                db.all(sql, (err, rows) => err ? reject(err) : resolve(rows));
            });
            try {
                const subscription = await read(
                    'SELECT c.monthly_cents, c.due_day, c.billing_status, c.billing_cycle, c.billing_start_period, p.name AS plan_name, p.id AS plan_id, p.modules AS plan_modules, c.module_overrides FROM companies c LEFT JOIN plans p ON p.id=c.plan_id WHERE c.slug=? AND c.billing_configured=1', [slug]
                );
                if (!subscription) return res.json({ subscription: null });
                const invoice = await read(
                    'SELECT period, due_date, amount_cents, billing_cycle FROM invoices WHERE company_slug=? AND paid_at IS NULL ORDER BY due_date, id LIMIT 1', [slug]
                );
                const lastPaidInvoice = !invoice ? await read(
                    'SELECT period, due_date, billing_cycle FROM invoices WHERE company_slug=? AND paid_at IS NOT NULL ORDER BY period DESC, id DESC LIMIT 1', [slug]
                ) : null;
                const settings = invoice && await read('SELECT value FROM platform_settings WHERE id=1');
                const pixKey = settings ? JSON.parse(settings.value).pixKey || '' : '';
                const plans = subscription.plan_id && subscription.billing_status === 'active'
                    ? await all('SELECT id,name,prices,modules FROM plans') : [];
                const upgrades = upgradeOptions(subscription, plans);
                const { plan_modules, module_overrides, ...contract } = subscription;
                res.json({ subscription: contract, upgrades, invoice: invoice || null, lastPaidInvoice: lastPaidInvoice || null, pixKey,
                    mercadoPago: checkoutAvailable() && subscription.billing_status === 'active' && invoice?.amount_cents > 0,
                    mercadoPagoPix: checkoutAvailable('pix') && subscription.billing_status === 'active' && invoice?.amount_cents > 0 });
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
