const express = require('express');

function createFiscalRouter({ db, authenticateToken, authorizeRole, tenantKey, encryptionKey, service, access }) {
    const router = express.Router();
    let fiscal = service;
    router.use('/fiscal', authenticateToken, authorizeRole(['admin']));
    router.use('/fiscal', async (req, res, next) => {
        res.set('Cache-Control', 'no-store');
        const mode = await access();
        const history = req.method === 'GET' && /^\/documents(?:\/\d+(?:\/download\/(?:xml|pdf))?)?\/?$/.test(req.path);
        if (mode !== 'enabled' && !(mode === 'history' && history)) {
            return res.status(403).json({ message: 'Operação fiscal indisponível para esta empresa. Atualize a página.' });
        }
        fiscal ||= require('../services/fiscal').createFiscalService({ db, tenantKey, encryptionKey,
            productionPolicy: require('../services/fiscalAccess').productionPolicy });
        next();
    });
    const endpoint = handler => async (req, res) => {
        try { await handler(req, res); }
        catch (error) {
            if (res.headersSent) return res.destroy();
            // SDK/OpenSSL errors may include certificate material or complete HTTP payloads.
            res.status(error.fiscalPublic ? error.status : 502).json({ message: error.fiscalPublic ? error.message : 'Não foi possível concluir a operação fiscal. Consulte o status antes de repetir um envio.' });
        }
    };
    router.get('/fiscal/settings', endpoint(async (_req, res) => res.json(await fiscal.getSettings())));
    router.put('/fiscal/settings', endpoint(async (req, res) => res.json(await fiscal.saveSettings(req.body))));
    router.post('/fiscal/certificate', endpoint(async (req, res) => res.json(await fiscal.saveCertificate(req.body, req.user.id))));
    router.post('/fiscal/connection-test', endpoint(async (req, res) => res.json(await fiscal.testConnection(req.body.type))));
    router.get('/fiscal/validation-history', endpoint(async (_req, res) => res.json(await fiscal.validationHistory())));
    router.get('/fiscal/alerts', endpoint(async (req, res) => res.json(await fiscal.alerts(req.user.id))));
    router.put('/fiscal/alerts', endpoint(async (req, res) => res.json(await fiscal.alerts(req.user.id, req.body || {}))));
    router.get('/fiscal/profiles', endpoint(async (_req, res) => res.json(await fiscal.profiles())));
    router.post('/fiscal/profiles', endpoint(async (req, res) => res.status(201).json(await fiscal.saveProfile(req.body, req.user.id))));
    router.put('/fiscal/profiles/:id', endpoint(async (req, res) => res.json(await fiscal.saveProfile(req.body, req.user.id, req.params.id))));
    router.get('/fiscal/documents', endpoint(async (req, res) => res.json(await fiscal.history(req.query))));
    router.get('/fiscal/accounting', endpoint(async (req, res) => {
        const files = await fiscal.accounting(req.query);
        const archive = require('archiver')('zip', { zlib: { level: 5 } });
        res.attachment('documentos-fiscais.zip');
        archive.on('error', () => res.destroy());
        res.on('close', () => archive.abort());
        archive.pipe(res);
        for (const file of files) archive.append(file.data, { name:file.name });
        await archive.finalize();
    }));
    router.get('/fiscal/orders', endpoint(async (req, res) => res.json({ orders: await fiscal.orders(req.query.q) })));
    router.get('/fiscal/orders/:id', endpoint(async (req, res) => res.json(await fiscal.orderDetails(req.params.id))));
    router.post('/fiscal/documents', endpoint(async (req, res) => res.status(201).json(await fiscal.create(req.body, req.user.id))));
    router.get('/fiscal/documents/:id', endpoint(async (req, res) => res.json(await fiscal.detail(req.params.id))));
    router.put('/fiscal/documents/:id', endpoint(async (req, res) => res.json(await fiscal.updateDraft(req.params.id, req.body))));
    router.get('/fiscal/documents/:id/correction', endpoint(async (req, res) => res.json(await fiscal.correction(req.params.id))));
    router.post('/fiscal/documents/:id/correction', endpoint(async (req, res) => res.status(201).json(await fiscal.create(req.body, req.user.id, req.params.id))));
    router.delete('/fiscal/documents/:id', endpoint(async (req, res) => res.json(await fiscal.discard(req.params.id, req.body?.revision ?? null))));
    router.post('/fiscal/documents/:id/emit', endpoint(async (req, res) => res.json(await fiscal.emit(req.params.id, req.body.confirmation, req.body.revision ?? null))));
    router.post('/fiscal/documents/:id/consult', endpoint(async (req, res) => res.json(await fiscal.consult(req.params.id, req.user.id))));
    router.post('/fiscal/documents/:id/cancel', endpoint(async (req, res) => res.json(await fiscal.cancel(req.params.id, req.body.reason, req.user.id))));
    router.post('/fiscal/documents/:id/retire', endpoint(async (req, res) => res.json(await fiscal.retire(req.params.id, req.user.id))));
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
