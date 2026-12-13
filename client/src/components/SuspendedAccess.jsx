import React from 'react';
import { appConfig } from '../config/appConfig';

export default function SuspendedAccess() {
    return <main className="app-suspended" style={{ width: '100%', minHeight: '100dvh', display: 'grid', placeItems: 'center', background: 'var(--dark-subtle, #f8fafc)', padding: 24 }}>
        <section style={{ maxWidth: 480, padding: 32, background: 'var(--dark-surface, #fff)', border: '1px solid var(--dark-border, #e2e8f0)', borderRadius: 16, color: 'var(--dark-ink, #0f172a)' }}>
            {appConfig.logoUrl && <img src={appConfig.logoUrl} alt={appConfig.brandName} style={{ maxWidth: 160, maxHeight: 64, objectFit: 'contain', marginBottom: 24 }} />}
            <h1 style={{ fontSize: 24, marginBottom: 16 }}>Acesso temporariamente suspenso</h1>
            <p style={{ color: 'var(--dark-muted, #475569)', lineHeight: 1.6 }}>Entre em contato com o responsável pelo sistema para regularizar sua mensalidade. Seus dados permanecem preservados.</p>
            {appConfig.supportEmail && <a href={`mailto:${appConfig.supportEmail}`} style={{ display: 'inline-block', marginTop: 24 }}>Falar com o suporte</a>}
        </section>
    </main>;
}
