export const formatCurrencyInput = (value) => {
    const digits = String(value ?? '').replace(/\D/g, '').slice(0, 15);
    if (!digits) return '';

    return (Number(digits) / 100).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
};

export const parseCurrencyInput = (value) => {
    const digits = String(value ?? '').replace(/\D/g, '');
    if (!digits) return 0;
    return Number((Number(digits) / 100).toFixed(2));
};

export const formatCurrencyValueInput = (value) => Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

// Used by fields where typing 1000 means a thousand reais, without moving the decimal automatically.
export function formatCurrencyDecimalDraft(value, { pasted = false, allowNegative = true } = {}) {
    let text = String(value).replace(/[R$\s]/g, '');
    if (pasted && /^-?\d+\.\d{1,2}$/.test(text)) text = text.replace('.', ',');
    const negative = allowNegative && text.startsWith('-') ? '-' : '';
    const [whole, ...fraction] = text.replace(/[^\d,]/g, '').split(',');
    const integers = whole.replace(/^0+(?=\d)/, '') || (fraction.length ? '0' : '');
    const cents = fraction.join('').slice(0, 2);
    const grouped = integers.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return {
        display: negative + grouped + (fraction.length ? ',' + cents : ''),
        decimal: integers ? negative + integers + (cents ? '.' + cents : '') : ''
    };
}
