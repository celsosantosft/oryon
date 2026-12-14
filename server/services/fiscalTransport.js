const https = require('node:https');
const { NFSeHttpTransport } = require('@brasil-fiscal/nfse');

// Keep the SDK's JSON and binary adapters, but abort the underlying request
// rather than leaving a transmission running after an application timeout.
class TimedNFSeTransport extends NFSeHttpTransport {
    send(method, url, cert, payload) {
        const headers = { Accept: 'application/json' };
        if (payload) {
            headers['Content-Type'] = 'application/json';
            headers['Content-Length'] = payload.length;
        }
        return new Promise((resolve, reject) => {
            const request = https.request(url, {
                method, headers, pfx: cert.pfx, passphrase: cert.password,
                rejectUnauthorized: true, signal: AbortSignal.timeout(30000)
            }, response => {
                const chunks = [];
                response.on('data', chunk => chunks.push(chunk));
                response.on('error', reject);
                response.on('end', () => resolve({ statusCode: response.statusCode, body: Buffer.concat(chunks) }));
            });
            request.on('error', reject);
            request.end(payload);
        });
    }
}

module.exports = { TimedNFSeTransport };
