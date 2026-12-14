import { Icons } from './Icons';
import React, { useEffect, useId, useRef } from 'react';
import { shouldCloseFromOverlayPointer } from '../utils/modalInteraction';

const Modal = ({ isOpen, onClose, title, children, manageFocus = false, closeDisabled = false, presentation, className = '', headerActions, footer }) => {
    const overlayPointerDownTarget = useRef(null);
    const cardRef = useRef(null);
    const titleId = useId();

    useEffect(() => {
        if (!isOpen || !manageFocus) return;
        const previous = document.activeElement;
        const card = cardRef.current;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        card.focus({ preventScroll: true });

        const containFocus = (event) => {
            if (event.key !== 'Tab' || document.querySelector('.swal2-container')) return;
            const controls = Array.from(card.querySelectorAll(
                'button, input, textarea, select, a[href], [tabindex]'
            )).filter(element => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
            const edge = event.shiftKey ? controls.at(-1) : controls[0];
            const opposite = event.shiftKey ? controls[0] : controls.at(-1);
            if (!edge || !card.contains(document.activeElement) || document.activeElement === opposite ||
                (event.shiftKey && document.activeElement === card)) {
                event.preventDefault();
                (edge || card).focus();
            }
        };
        document.addEventListener('keydown', containFocus);
        return () => {
            document.removeEventListener('keydown', containFocus);
            document.body.style.overflow = previousOverflow;
            if (previous?.isConnected) previous.focus({ preventScroll: true });
        };
    }, [isOpen, manageFocus]);
    
    // --- LÓGICA DO ESC E SCROLL ---
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (!closeDisabled && e.key === 'Escape' && (!manageFocus || !document.querySelector('.swal2-container'))) {
                onClose();
            }
        };

        if (isOpen) {
            document.addEventListener('keydown', handleKeyDown);
            if (!manageFocus) document.body.style.overflow = 'hidden';
        }

        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            if (!manageFocus) document.body.style.overflow = 'unset';
        };
    }, [isOpen, onClose, manageFocus, closeDisabled]);
    // -----------------------------

    if (!isOpen) return null;

    const handleOverlayPointerDown = (event) => {
        overlayPointerDownTarget.current = event.target;
    };

    const handleOverlayPointerUp = (event) => {
        if (!closeDisabled && shouldCloseFromOverlayPointer(event.currentTarget, overlayPointerDownTarget.current, event.target)) {
            onClose();
        }
        overlayPointerDownTarget.current = null;
    };

    return (
        <div
            className={`oryon-modal-overlay${presentation === 'drawer' ? ' oryon-drawer-overlay' : ''}${className ? ` ${className}` : ''}`}
            style={presentation === 'drawer' ? { ...styles.overlay, padding: 0, justifyContent: 'flex-end' } : styles.overlay}
            onPointerDown={handleOverlayPointerDown}
            onPointerUp={handleOverlayPointerUp}
        >
            <div className="oryon-modal-card" style={presentation === 'drawer' ? { ...styles.modal, maxWidth: 960, height: '100dvh', maxHeight: '100dvh', borderRadius: 0 } : styles.modal} ref={cardRef} role={manageFocus ? "dialog" : undefined} aria-modal={manageFocus || undefined} aria-labelledby={manageFocus ? titleId : undefined} tabIndex={manageFocus ? -1 : undefined}>
                
                {/* Cabeçalho */}
                <div className="oryon-modal-header" style={styles.header}>
                    <h3 id={manageFocus ? titleId : undefined} className="oryon-modal-title" style={styles.title}>{title}</h3>
                    {headerActions && <div className="oryon-modal-header-actions">{headerActions}</div>}
                    <button type="button" disabled={closeDisabled} onClick={onClose} style={{ ...styles.closeButton, opacity: closeDisabled ? .5 : 1, cursor: closeDisabled ? 'default' : 'pointer' }} aria-label="Fechar (ESC)" title={closeDisabled ? 'Aguarde a conclusão' : 'Fechar (ESC)'}>
                        <Icons.Close />
                    </button>
                </div>

                {/* Conteúdo */}
                <div className="oryon-modal-body" style={styles.content}>
                    {children} 
                </div>
                {footer && <div className="oryon-modal-footer">{footer}</div>}
            </div>
        </div>
    );
};

const styles = {
    overlay: {
        position: 'fixed',
        top: 0, left: 0, right: 0, bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 1000,
        padding: '20px',
        animation: 'fadeIn var(--oryon-motion-overlay, 200ms) var(--oryon-ease-out, ease-out)'
    },
    modal: {
        backgroundColor: 'var(--oryon-surface)',
        border: '1px solid var(--oryon-border)',
        borderRadius: '16px',          // mais moderno e “premium”
        width: '100%',
        maxWidth: '820px',             // AQUI: mais largo para formulários profissionais
        maxHeight: '90dvh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: 'var(--oryon-shadow-overlay)',
        animation: 'slideUp var(--oryon-motion-overlay, 200ms) var(--oryon-ease-out, ease-out)'
    },
    header: {
        padding: '20px 24px',
        borderBottom: '1px solid var(--oryon-border)',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexShrink: 0
    },
    title: {
        margin: 0,
        fontSize: '1.25rem',
        fontWeight: '700',
        color: 'var(--oryon-ink)'
    },
    closeButton: {
        background: 'transparent',
        border: 'none',
        cursor: 'pointer',
        color: 'var(--oryon-muted)',
        width: 'var(--oryon-control, 44px)',
        minHeight: 'var(--oryon-control, 44px)',
        borderRadius: '4px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    },
    content: {
        padding: '24px',
        overflowY: 'auto',
        overflowX: 'hidden',
        flex: 1
    }
};

if (typeof document !== 'undefined') {
const styleSheet = document.createElement("style");
styleSheet.innerText = `
    .oryon-modal-overlay--drawer {
        align-items: stretch !important;
        justify-content: flex-end !important;
        padding: 0 !important;
    }
    .oryon-modal-overlay--drawer .oryon-modal-card {
        width: min(100%, 440px) !important;
        max-height: 100dvh !important;
        border-radius: var(--oryon-radius) 0 0 var(--oryon-radius) !important;
        animation: none;
    }
    @keyframes fadeIn { 
        from { opacity: 0; } 
        to { opacity: 1; } 
    }
    @keyframes slideUp { 
        from { opacity: 0; transform: translateY(20px) scale(0.95); } 
        to { opacity: 1; transform: translateY(0) scale(1); } 
    }

    .oryon-modal-footer {
        flex-shrink: 0;
        padding: 16px 24px;
        border-top: 1px solid var(--oryon-border);
        background: var(--oryon-surface);
        border-radius: 0 0 16px 16px;
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 12px;
    }

    @media (max-width: 640px) {
        .oryon-modal-overlay {
            align-items: flex-end !important;
            padding: 8px !important;
            padding-bottom: env(safe-area-inset-bottom) !important;
        }

        .oryon-modal-card {
            max-height: calc(100dvh - 16px) !important;
            border-radius: 16px 16px 0 0 !important;
            max-width: none !important;
        }

        .oryon-modal-header {
            padding: 16px !important;
        }

        .oryon-modal-title {
            font-size: 1.05rem !important;
            line-height: 1.25 !important;
        }

        .oryon-modal-body {
            padding: 16px !important;
        }

        .oryon-modal-footer {
            padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
            border-radius: 0;
        }
    }
`;
document.head.appendChild(styleSheet);
}

export default Modal;
