const express = require('express');
const { createFiscalService } = require('../services/fiscal');

function createFiscalRouter({ db, authenticateToken, authorizeRole, tenantKey, encryptionKey, service }) {
    const router = express.Router();
    const fiscal = service || createFiscalService({ db, tenantKey, encryptionKey,
        productionEnabled: process.env.FISCAL_PRODUCTION_ENABLED === '1' });
    router.use('/fiscal', authenticateToken, authorizeRole(['admin']));
    router.use('/fiscal', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
    const endpoint = handler => async (req, res) => {
        try { await handler(req, res); }
        catch (error) {
            // SDK/OpenSSL errors may include certificate material or complete HTTP payloads.
            res.status(error.status || 502).json({ message: error.status ? error.message : 'Não foi possível concluir a operação fiscal. Consulte o status antes de repetir um envio.' });
        }
    };
    router.get('/fiscal/settings', endpoint(async (_req, res) => res.json(await fiscal.getSettings())));
    router.put('/fiscal/settings', endpoint(async (req, res) => res.json(await fiscal.saveSettings(req.body))));
    router.post('/fiscal/certificate', endpoint(async (req, res) => res.json(await fiscal.saveCertificate(req.body))));
    router.get('/fiscal/documents', endpoint(async (req, res) => res.json({ documents: await fiscal.list(req.query.type || 'nfe') })));
    router.get('/fiscal/orders', endpoint(async (_req, res) => res.json({ orders: await fiscal.orders() })));
    router.post('/fiscal/documents', endpoint(async (req, res) => res.status(201).json(await fiscal.create(req.body, req.user.id))));
    router.delete('/fiscal/documents/:id', endpoint(async (req, res) => res.json(await fiscal.discard(req.params.id))));
    router.post('/fiscal/documents/:id/emit', endpoint(async (req, res) => res.json(await fiscal.emit(req.params.id, req.body.confirmation))));
    router.post('/fiscal/documents/:id/consult', endpoint(async (req, res) => res.json(await fiscal.consult(req.params.id))));
    router.post('/fiscal/documents/:id/cancel', endpoint(async (req, res) => res.json(await fiscal.cancel(req.params.id, req.body.reason))));
    router.get('/fiscal/documents/:id/download/:format', endpoint(async (req, res) => {
        const format = req.params.format;
        if (!['xml', 'pdf'].includes(format)) return res.status(400).json({ message: 'Formato inválido.' });
        const content = await fiscal.download(req.params.id, format);
        res.type(format === 'xml' ? 'application/xml' : 'application/pdf');
        res.attachment(`nota-${Number(req.params.id)}.${format}`).send(content);
    }));
    return router;
}

module.exports = { createFiscalRouter };
