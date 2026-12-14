import React from 'react';
import { createPortal } from 'react-dom';
import { MobileHeaderSlotContext } from '../../context/MobileHeaderSlotContext';
import Modal from '../Modal';
import { Icons } from '../Icons';
import './ui.css';

const classes = (...values) => values.filter(Boolean).join(' ');

export function Button({ variant = 'primary', busy = false, busyLabel, disabled, icon, type = 'button', className, children, ...props }) {
    return (
        <button {...props} type={type} className={classes('ds-button', `ds-button--${variant}`, className)} disabled={disabled || busy} aria-busy={busy || undefined}>
            {busy ? <span className="ds-button-spinner" aria-hidden="true" /> : icon && <span className="ds-icon" aria-hidden="true">{icon}</span>}
            {busy && busyLabel ? busyLabel : children}
        </button>
    );
}

export function IconButton({ label, icon, variant = 'ghost', className, ...props }) {
    return <Button {...props} variant={variant} className={classes('ds-icon-button', className)} icon={icon} aria-label={label} title={label} />;
}

export function PageContainer({ as = 'div', className, ...props }) {
    return React.createElement(as, { ...props, className: classes('ds-page-container', className) });
}

export function PageHeader({ title, mobileTitle, description, icon = <Icons.Home />, actions, children, className }) {
    const mobileHeaderSlot = React.useContext(MobileHeaderSlotContext);
    const mobileHeading = mobileTitle || title;
    return (
        <>
        {mobileHeaderSlot && createPortal(
            <h1 className="ds-mobile-page-heading"><span className="ds-page-icon" aria-hidden="true">{icon}</span><span title={typeof title === 'string' ? title : undefined}>{mobileHeading}</span></h1>,
            mobileHeaderSlot
        )}
        <header className={classes('ds-page-header', mobileHeaderSlot && 'ds-page-header--mobile', className)}>
            <div className="ds-page-heading">
                <span className="ds-page-icon" aria-hidden="true">{icon}</span>
                <div className="ds-page-copy">
                    <h1>{title}</h1>
                    {description && <p>{description}</p>}
                    {children}
                </div>
            </div>
            {actions && <div className="ds-actions">{actions}</div>}
        </header>
        </>
    );
}

// Keep the original control and handler; only its mobile presentation moves to the app bar.
export function MobileHeaderAction({ children, label = 'Novo', ariaLabel, icon = children.props.icon || <Icons.Plus />, iconOnly = false }) {
    const mobileHeaderSlot = React.useContext(MobileHeaderSlotContext);
    if (!mobileHeaderSlot) return children;
    const portalProps = iconOnly
        ? { className: classes(children.props.className, 'shell-mobile-icon'), 'aria-label': ariaLabel || children.props.label }
        : {
            className: 'ds-button ds-button--primary shell-mobile-primary', style: undefined, icon: undefined,
            'aria-label': ariaLabel,
            children: <><span className="ds-icon" aria-hidden="true">{icon}</span>{label}</>,
        };
    return <>
        {React.cloneElement(children, { className: classes(children.props.className, 'ds-mobile-action-source') })}
        {createPortal(React.cloneElement(children, portalProps), mobileHeaderSlot)}
    </>;
}

export function SectionHeader({ title, description, actions }) {
    return (
        <header className="ds-section-header">
            <div><h2>{title}</h2>{description && <p>{description}</p>}</div>
            {actions && <div className="ds-actions">{actions}</div>}
        </header>
    );
}

export function Card({ as = 'div', className, ...props }) {
    return React.createElement(as, { ...props, className: classes('ds-card', className) });
}

export function KpiCard({ label, value, detail, children, icon, iconColor, className, onClick, ...props }) {
    return (
        <Card {...props} as={onClick ? 'button' : 'div'} type={onClick ? 'button' : undefined} onClick={onClick} className={classes('ds-metric', className)}>
            <div className="ds-metric-top"><span className="ds-metric-label">{label}</span>{icon && <span className="ds-metric-icon" style={{ color: iconColor }} aria-hidden="true">{icon}</span>}</div>
            <strong className="ds-metric-value">{value}</strong>
            {detail && <div className="ds-metric-detail">{detail}</div>}
            {children}
        </Card>
    );
}

export const MetricCard = KpiCard;

export function DataTable({ label, children, className, tableClassName, tableStyle, scroll = true }) {
    return (
        <div className={classes('ds-table-region', scroll && 'ds-table-scroll', className)} role={scroll ? 'region' : undefined} aria-label={scroll ? label : undefined} tabIndex={scroll ? 0 : undefined}>
            <table role="table" className={classes('ds-table', tableClassName)} style={tableStyle} aria-label={label}>{children}</table>
        </div>
    );
}

export function FilterBar({ label = 'Filtros', className, children }) {
    return <div className={classes('ds-filter-bar', className)} role="group" aria-label={label}>{children}</div>;
}

export function FormField({ label, children, className }) {
    const labelId = React.useId();
    return <label className={classes('ds-form-field', className)}><span id={labelId}>{label}</span>{React.isValidElement(children) ? React.cloneElement(children, { 'aria-labelledby': children.props['aria-labelledby'] || labelId }) : children}</label>;
}

export function ProgressBar({ value, label }) {
    const bounded = Math.max(0, Math.min(100, Number(value) || 0));
    return <div className="ds-progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={bounded}>
        <span style={{ width: `${bounded}%` }} />
    </div>;
}

export function Input({ className, ...props }) {
    return <input {...props} className={classes('ds-field', className)} />;
}

export function Select({ className, ...props }) {
    return <select {...props} className={classes('ds-field', className)} />;
}

export function DatePicker(props) {
    return <Input {...props} type="date" />;
}

export function SearchInput({ label = 'Pesquisar', className, placeholder = label, ...props }) {
    return <Input {...props} type="search" className={className} aria-label={label} placeholder={placeholder} />;
}

// Segmented filter. Pressed buttons, rather than ARIA tabs, when filtering a single list.
export function Tabs({ label, items, value, onChange, className }) {
    return (
        <div role="group" aria-label={label} className={classes('ds-tabs', className)}>
            {items.map(item => <Button key={item.value} variant="ghost" aria-pressed={item.value === value} onClick={() => onChange(item.value)}>{item.label}</Button>)}
        </div>
    );
}

export function Drawer(props) {
    return <Modal {...props} presentation="drawer" manageFocus />;
}

export function Dropdown({ label, children }) {
    return <details className="ds-dropdown" onKeyDown={event => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return;
        event.stopPropagation();
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
    }}><summary className="ds-button ds-button--outline">{label}</summary><div className="ds-dropdown-content">{children}</div></details>;
}

export function StatusBadge({ tone = 'neutral', children }) {
    return <span className={`ds-badge ds-badge--${tone}`}>{children}</span>;
}

export function EmptyState({ title, description, action }) {
    return <div className="ds-empty"><span className="ds-empty-icon" aria-hidden="true"><Icons.Box /></span><strong>{title}</strong>{description && <p>{description}</p>}{action}</div>;
}

export function Skeleton({ label = 'Carregando conteúdo' }) {
    return <div className="ds-skeleton" role="status" aria-label={label} />;
}

export function Toast({ tone = 'success', children, onClose }) {
    return <div className={`ds-toast ds-badge--${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
        {children}
        {onClose && <IconButton label="Fechar aviso" icon={<Icons.Close />} onClick={onClose} />}
    </div>;
}

export function Pagination({ page, totalPages, onChange }) {
    return <nav aria-label="Paginação" className="ds-pagination">
        <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</Button>
        <span aria-live="polite">Página {page} de {totalPages}</span>
        <Button variant="outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Próxima</Button>
    </nav>;
}

export function ConfirmDialog({ title, children, isOpen, onClose, onConfirm, confirmLabel = 'Confirmar', busyLabel = 'Processando…', destructive = false, busy = false }) {
    return <Modal title={title} isOpen={isOpen} onClose={onClose} closeDisabled={busy} manageFocus>
        <div className="ds-confirm">{children}
            <div className="ds-actions">
                <Button variant="secondary" disabled={busy} onClick={onClose}>Cancelar</Button>
                <Button variant={destructive ? 'destructive' : 'primary'} busy={busy} busyLabel={busyLabel} onClick={onConfirm}>{confirmLabel}</Button>
            </div>
        </div>
    </Modal>;
}

export { Modal };
