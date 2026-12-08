import React from 'react';
import paths from '../../assets/uicons-rounded.json' with { type: 'json' };

// Flaticon Uicons 3.3.1: Regular Rounded, with its official WhatsApp brand mark.
// Selected font outlines converted to SVG; no icon font or external request at runtime.
function Glyph({ name, size = 16, ...props }) {
    return <svg {...props} width={size === 20 ? 20 : 16} height={size === 20 ? 20 : 16}
        viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden="true" focusable="false"
        data-icon-family={name === 'Whatsapp' ? 'flaticon-brands' : 'flaticon-rr'}>
        <path d={paths[name]} />
    </svg>;
}

export const RoundedIcons = Object.fromEntries(Object.keys(paths).map(name => [name, props => <Glyph {...props} name={name} />]));
