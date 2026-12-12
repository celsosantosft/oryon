import { useId, useRef } from 'react';
import { Icons } from '../Icons';
import { Button, IconButton } from './ui';

export default function RowActionsMenu({ label, items, className }) {
    const panel = useRef(null);
    const id = useId();

    function position(event) {
        const rect = event.currentTarget.getBoundingClientRect();
        const width = Math.min(208, window.innerWidth - 16);
        const below = window.innerHeight - rect.bottom;
        const up = below < items.length * 44 + 12 && rect.top > below;
        Object.assign(panel.current.style, {
            width: `${width}px`,
            left: `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`,
            top: up ? 'auto' : `${rect.bottom + 4}px`,
            bottom: up ? `${window.innerHeight - rect.top + 4}px` : 'auto',
            maxHeight: `${Math.max(0, (up ? rect.top : below) - 12)}px`
        });
    }

    return <>
        <IconButton label="Mais ações" className={className} icon={<Icons.More />} popoverTarget={id} onClick={position} />
        <div id={id} ref={panel} popover="auto" className="ds-row-actions-menu ds-card" role="group" aria-label={label}>
            {items.map(({ label: itemLabel, icon, run, disabled }) => <Button key={itemLabel} variant="ghost" icon={icon} disabled={disabled}
                onClick={() => { panel.current.hidePopover(); run(); }}>{itemLabel}</Button>)}
        </div>
    </>;
}
