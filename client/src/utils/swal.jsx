import React from 'react';
import SweetAlert from 'sweetalert2';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Icons } from '../components/Icons';

// Render the same SVG components once for SweetAlert's HTML slots.
const icons = { success: Icons.Check, error: Icons.Close, warning: Icons.Alert, info: Icons.Info, question: Icons.Help, close: Icons.Close, check: Icons.Check, design: Icons.Design };
const markup = {};
if (typeof document !== 'undefined') {
    const container = document.createElement('div');
    const root = createRoot(container);
    flushSync(() => root.render(<>{Object.entries(icons).map(([name, Icon]) => <span key={name} data-icon={name}>{React.createElement(Icon, { size: ['close', 'check', 'design'].includes(name) ? 16 : 20 })}</span>)}</>));
    for (const name of Object.keys(icons)) markup[name] = container.querySelector(`[data-icon="${name}"]`).innerHTML;
    root.unmount();
}

export const alertIcon = name => markup[name] || '';

export default class Swal extends SweetAlert {
    static fire(...args) {
        const options = typeof args[0] === 'object' ? args[0] : { title: args[0], html: args[1], icon: args[2] };
        const primary = !options?.confirmButtonColor || /^#(?:2563eb|3b82f6)$/i.test(options.confirmButtonColor);
        return super.fire({
            ...options,
            ...(primary && {
                customClass: {
                    ...options?.customClass,
                    confirmButton: [options?.customClass?.confirmButton, 'oryon-confirm'].flat().filter(Boolean).join(' ')
                }
            }),
            ...(markup[options?.icon] && { iconHtml: options.iconHtml ?? markup[options.icon] }),
            closeButtonHtml: options?.closeButtonHtml ?? markup.close,
        });
    }
}
