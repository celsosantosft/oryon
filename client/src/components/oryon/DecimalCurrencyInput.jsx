import { useState } from 'react';
import { Input } from './ui';
import { formatCurrencyDecimalDraft, formatCurrencyValueInput } from '../../utils/currencyInput';

export default function DecimalCurrencyInput({ value, onValueChange, allowNegative = true, className, ...props }) {
    const [draft, setDraft] = useState(null);
    const visibleValue = draft ?? (value === '' || value == null ? '' : formatCurrencyValueInput(value));

    function handleChange(event) {
        const input = event.currentTarget;
        const caret = input.selectionStart;
        let text = input.value;
        if (event.nativeEvent.data === '.' && caret > 0 && !text.includes(',')) {
            text = text.slice(0, caret - 1) + ',' + text.slice(caret);
        }
        const { display, decimal } = formatCurrencyDecimalDraft(text, {
            pasted: event.nativeEvent.inputType === 'insertFromPaste', allowNegative
        });
        setDraft(display);
        onValueChange(decimal);
        if (caret === null || display === text) return;

        const beforeCaret = text.slice(0, caret).replace(/[^\d,-]/g, '').length;
        let cursor = 0;
        let remaining = beforeCaret;
        while (cursor < display.length && remaining > 0) {
            if (display[cursor++] !== '.') remaining--;
        }
        requestAnimationFrame(() => {
            if (input === document.activeElement && input.value === display) input.setSelectionRange(cursor, cursor);
        });
    }

    return <Input {...props} type="text" inputMode="decimal" className={className}
        value={visibleValue} onChange={handleChange} onBlur={() => setDraft(null)} />;
}
