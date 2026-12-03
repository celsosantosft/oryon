// Shared presentation for legacy inline styles. Components, handlers and data stay local.
const surface = { backgroundColor: 'var(--oryon-surface)', border: '1px solid var(--oryon-border)', borderRadius: '16px', boxShadow: 'var(--oryon-shadow)' };
const field = { minHeight: '40px', border: '1px solid var(--oryon-border)', borderRadius: '12px', backgroundColor: 'var(--oryon-surface)', color: 'var(--oryon-ink)', padding: '8px 12px', fontSize: '14px', lineHeight: '20px', boxSizing: 'border-box' };
const action = { minHeight: '40px', borderRadius: '12px', fontSize: '14px', fontWeight: 500, boxShadow: 'var(--oryon-shadow)' };
export const pageVisuals = {
    surface, field,
    primary: { ...action, background: 'var(--oryon-primary)', backgroundColor: 'var(--oryon-primary)', color: 'var(--oryon-primary-text)', border: '1px solid transparent' },
    secondary: { ...action, background: 'var(--oryon-surface)', backgroundColor: 'var(--oryon-surface)', color: 'var(--oryon-ink)', border: '1px solid var(--oryon-border)' },
    tableHead: { backgroundColor: 'var(--oryon-surface-subtle)', color: 'var(--oryon-muted)', fontSize: '12px', fontWeight: 500, textTransform: 'none', letterSpacing: 0, borderBottom: '1px solid var(--oryon-border)' },
    tableCell: { borderBottom: '1px solid var(--oryon-border)', fontVariantNumeric: 'tabular-nums' },
    pill: { borderRadius: '999px', fontSize: '12px', fontWeight: 500 },
    filter: { minHeight: '40px', padding: '0 12px', borderRadius: '12px', border: '1px solid var(--oryon-border)', backgroundColor: 'var(--oryon-surface)' },
    embeddedField: { minHeight: '38px', padding: '8px 0', fontSize: '14px', lineHeight: '20px', backgroundColor: 'transparent', color: 'var(--oryon-ink)' },
    meta: { borderRadius: '999px', backgroundColor: 'var(--oryon-surface-subtle)', color: 'var(--oryon-muted)', border: '1px solid var(--oryon-border)', fontWeight: 500 },
    metricLabel: { fontSize: '11px', fontWeight: 600, color: 'var(--oryon-muted)' },
    metricValue: { fontSize: '24px', fontWeight: 700, fontVariantNumeric: 'tabular-nums', color: 'var(--oryon-ink)' },
    sectionTitle: { fontSize: '16px', fontWeight: 600 },
};
