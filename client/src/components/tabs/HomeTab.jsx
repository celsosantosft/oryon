import { formatMoney } from '../../utils/format.js';
import React from 'react';
import { Icons } from '../Icons';
import { styles } from '../../utils/ClientPortalStyles';

const getLineQuantity = (sizes) => Object.values(sizes || {}).reduce((total, qty) => total + (Number(qty) || 0), 0);

export const HomeTab = ({ preview = false, order, API_BASE_URL, needsArtApproval, artIsApproved, onApproveArt, pendingAction }) => {
    const productLines = Array.isArray(order?.product_lines) ? order.product_lines : [];

    const hasDetailedLines = productLines.length > 0;
    const hasGeneralNotes = Boolean(String(order?.observacao || '').trim());
    const isQuote = String(order?.tracking_code || '').startsWith('#ORC-');

    return (
        <div className={`animate-fade-in${preview ? ' portal-tab portal-home-tab' : ''}`} style={{ width: '100%', boxSizing: 'border-box' }}>
            <div className={preview ? 'portal-card' : undefined} style={styles.cardPremium}>
                <h3 style={styles.cardTitle}>Sua Arte e Layout</h3>

                {hasDetailedLines ? (
                    <div style={{ display: 'grid', gap: '16px' }}>
                        {productLines.map((line, index) => {
                            const quantity = getLineQuantity(line.sizes_json);
                            const hasImage = Boolean(line.layout_path);

                            return (
                                <div
                                    key={line.id || `${line.product_type || 'produto'}-${index}`}
                                    className={preview ? 'portal-product-row' : undefined}
                                    style={{
                                        background: 'var(--dark-glass, rgba(255, 255, 255, 0.68))',
                                        border: '1px solid var(--dark-glass, rgba(226, 232, 240, 0.9))',
                                        borderRadius: '18px',
                                        overflow: 'hidden',
                                        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.04)'
                                    }}
                                >
                                    {hasImage ? (
                                        <img
                                            src={`${API_BASE_URL}/uploads/${line.layout_path}`}
                                            alt={line.product_type || `Produto ${index + 1}`}
                                            style={{
                                                width: '100%',
                                                height: 'auto',
                                                maxHeight: '320px',
                                                objectFit: 'contain',
                                                display: 'block',
                                                backgroundColor: 'rgba(15, 23, 42, 0.02)'
                                            }}
                                        />
                                    ) : (
                                        <div style={{ ...styles.noMockup, margin: 0, borderRadius: 0 }}>
                                            Layout deste item ainda não foi enviado.
                                        </div>
                                    )}

                                    <div style={{ padding: '16px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'flex-start', marginBottom: '10px' }}>
                                            <div>
                                                <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--dark-muted, #64748B)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
                                                    Produto {index + 1}
                                                </div>
                                                <div style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--dark-ink, #0F172A)', lineHeight: 1.35 }}>
                                                    {line.product_type || 'Produto personalizado'}
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right' }}>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--dark-muted, #64748B)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                                    Subtotal
                                                </div>
                                                <div style={{ fontSize: '1rem', color: 'var(--dark-ink, #0F172A)', fontWeight: '800' }}>
                                                    {formatMoney(line.total_price)}
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                            <div style={{ backgroundColor: 'color-mix(in srgb, var(--dark-link, var(--brand, rgb(37, 99, 235))) 8%, transparent)', color: 'var(--dark-link, var(--brand-link, #1D4ED8))', border: '1px solid color-mix(in srgb, var(--dark-link, var(--brand, rgb(37, 99, 235))) 16%, transparent)', borderRadius: '999px', padding: '6px 12px', fontSize: '0.82rem', fontWeight: '700' }}>
                                                {quantity} peça(s)
                                            </div>
                                            {line.fabric_type ? (
                                                <div style={{ backgroundColor: 'rgba(15, 23, 42, 0.04)', color: 'var(--dark-muted, #475569)', border: '1px solid var(--dark-glass, rgba(203, 213, 225, 0.9))', borderRadius: '999px', padding: '6px 12px', fontSize: '0.82rem', fontWeight: '700' }}>
                                                    {line.fabric_type}
                                                </div>
                                            ) : null}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : order.layout_path ? (
                    <img src={`${API_BASE_URL}/uploads/${order.layout_path}`} alt="Arte do Fardamento" style={styles.mockupImage} />
                ) : (
                    <div style={styles.noMockup}>Nenhuma imagem vinculada a este pedido ainda.</div>
                )}

                {hasGeneralNotes ? (
                    <div
                        className={preview ? 'portal-notice portal-notice-warning' : undefined}
                        style={{
                            marginTop: '16px',
                            border: '1px solid rgba(253, 224, 71, 0.55)',
                            background: 'linear-gradient(135deg, var(--dark-glass, rgba(254, 249, 195, 0.95)), var(--dark-glass, rgba(255, 247, 237, 0.92)))',
                            borderRadius: '16px',
                            padding: '16px'
                        }}
                    >
                        <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--dark-amber, #92400E)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '8px' }}>
                            {isQuote ? 'Observações Gerais do Orçamento' : 'Observações Gerais'}
                        </div>
                        <div style={{ color: 'var(--dark-amber, #78350F)', fontSize: '0.92rem', lineHeight: 1.6, fontWeight: '600', whiteSpace: 'pre-wrap' }}>
                            {order.observacao}
                        </div>
                    </div>
                ) : null}
                
                {needsArtApproval && (
                    <button onClick={onApproveArt} disabled={pendingAction === 'approve-art'} className="btn-amber" style={{ marginTop: '16px' }}>
                        <Icons.Check /> {preview && pendingAction === 'approve-art' ? 'A aprovar...' : 'Aprovar Arte e Layout'}
                    </button>
                )}

                {artIsApproved && (
                    <div className={preview ? 'portal-notice portal-notice-success' : undefined} style={{ marginTop: '24px', backgroundColor: 'var(--dark-emerald-bg, #ECFDF5)', padding: '16px', borderRadius: '12px', border: '1px solid var(--dark-emerald-bg, #A7F3D0)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--dark-emerald, #065F46)', marginBottom: '4px' }}>
                            <Icons.Check /> <span style={{ fontWeight: '800', fontSize: '0.95rem' }}>Termo de Responsabilidade Assinado (Arte)</span>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--dark-emerald, #065F46)', lineHeight: '1.5', margin: 0 }}>Você aprovou eletronicamente esta arte. A produção foi autorizada a seguir o layout acima.</p>
                    </div>
                )}
            </div>
        </div>
    );
};
