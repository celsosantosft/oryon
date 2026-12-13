import { Icons } from './Icons';
import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useLocation } from 'react-router-dom'; // <--- IMPORTANTE: Adicionado para detectar a rota
import Sidebar from './Sidebar';
import { PageContainer, Toast } from './oryon/ui';
import '../styles/dashboard-preview.css';

// Ícones Mobile / Toggle
const MenuIcon = <Icons.Menu />;
const CloseIcon = <Icons.Close />;

const Layout = ({ children }) => {
    const { user, notification } = useAuth();
    const location = useLocation(); // Hook para saber a rota atual
    
    // 1. Estados
    const [isMobile, setIsMobile] = useState(window.innerWidth < 1000);
    const [isMenuOpen, setIsMenuOpen] = useState(false);

    const [collapsed, setCollapsed] = useState(false);
    const preview = location.pathname === '/visao';
    const drawerOpen = isMobile && isMenuOpen;
    const drawer = useRef(null);
    const menuTrigger = useRef(null);

    useEffect(() => {
        if (drawerOpen) drawer.current?.querySelector('button')?.focus();
    }, [drawerOpen]);

    const closeMenu = () => {
        setIsMenuOpen(false);
        requestAnimationFrame(() => menuTrigger.current?.focus());
    };

    const handleDrawerKey = (event) => {
        if (event.key === 'Escape') {
            event.preventDefault();
            closeMenu();
        }
        if (event.key !== 'Tab') return;
        const controls = drawer.current.querySelectorAll('button, a[href]');
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && event.target === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && event.target === last) {
            event.preventDefault();
            first.focus();
        }
    };

    // Efeito de Resize
    useEffect(() => {
        const handleResize = () => {
            const mobile = window.innerWidth < 1000;
            setIsMobile(mobile);
            
            // Se passar de mobile para desktop, fecha o menu (reset)
            if (!mobile && isMenuOpen) {
                setIsMenuOpen(false); 
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, [isMenuOpen]);

    const sidebarStyle = {
        ...styles.sidebarBase,
        position: isMobile ? 'fixed' : 'relative',
        left: 0,
        top: 0,
        height: '100dvh',
        // Desktop routes share a stable sidebar width.
        width: isMobile ? 'min(86vw, 320px)' : collapsed ? '88px' : '280px',
        overflow: 'hidden',
        
        // Transformação apenas para mobile
        transform: isMobile 
            ? (!isMenuOpen ? 'translateX(-100%)' : 'translateX(0)') 
            : 'none',
            
        transition: isMobile
            ? 'transform var(--oryon-motion-overlay) var(--oryon-ease-out)'
            : 'none',
        pointerEvents: isMobile && !isMenuOpen ? 'none' : undefined,
        zIndex: 100
    };

    return (
        <div style={styles.container} className={preview ? 'dashboard-preview' : undefined}>
            
            {notification && <div className="ds-shell-toast"><Toast tone={notification.type === 'error' ? 'danger' : 'success'}>{notification.message}</Toast></div>}

            {/* 1. SIDEBAR */}
            <div style={sidebarStyle} ref={drawer} className={preview ? 'dashboard-preview-drawer' : undefined}
                id="oryon-sidebar" data-collapsed={!isMobile && collapsed} inert={(isMobile && !drawerOpen) || undefined}
                role={drawerOpen ? 'dialog' : undefined} aria-modal={drawerOpen || undefined}
                aria-label={drawerOpen ? 'Menu lateral' : undefined} onKeyDown={drawerOpen ? handleDrawerKey : undefined}>
                <Sidebar setIsMenuOpen={setIsMenuOpen} isMobile={isMobile} preview={preview} onClose={closeMenu} />
            </div>
            
            {/* 1b. Overlay em Mobile */}
            {isMobile && isMenuOpen && (
                <div style={styles.mobileOverlay} onClick={closeMenu} />
            )}

            {/* 2. ÁREA DE CONTEÚDO */}
            <main style={styles.mainContent} inert={drawerOpen || undefined}>
                
                {/* Barra de Topo */}
                <header className={preview ? 'dashboard-preview-topbar' : undefined} style={{ ...styles.topBar, ...(isMobile ? styles.topBarMobile : {}) }}>
                    
                    {!isMobile && (
                        <button type="button" style={styles.menuButton} onClick={() => setCollapsed(!collapsed)}
                            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
                            aria-expanded={!collapsed} aria-controls="oryon-sidebar">{MenuIcon}</button>
                    )}
                    {isMobile && (
                        <button onClick={() => setIsMenuOpen(!isMenuOpen)} style={{ ...styles.menuButton, ...(isMobile ? styles.menuButtonMobile : {}) }} ref={menuTrigger}
                            className={preview ? 'dashboard-preview-toggle' : undefined}
                            aria-label={isMenuOpen ? 'Fechar menu lateral' : 'Abrir menu lateral'}
                            aria-expanded={isMenuOpen}
                            aria-controls="oryon-sidebar">
                            {isMenuOpen ? CloseIcon : MenuIcon}
                        </button>
                    )}

                    <div style={{...styles.userInfo, ...(isMobile ? styles.userInfoMobile : {}), marginLeft: 'auto'}}>
                        <span style={{ ...styles.userRole, ...(isMobile ? styles.userRoleMobile : {}) }}>{user?.role === 'admin' ? 'ADMINISTRADOR' : (user?.role === 'corte' ? 'CORTE' : 'COLABORADOR')}</span>
                        <span style={{ ...styles.userName, ...(isMobile ? styles.userNameMobile : {}) }}>{user?.name}</span>
                    </div>
                </header>

                {/* Conteúdo da Página */}
                <div style={styles.pageScrollArea}>
                    <PageContainer>
                        {children}
                    </PageContainer>
                </div>

            </main>
        </div>
    );
};

const styles = {
    container: {
        display: 'flex',
        height: '100dvh',
        width: '100vw',
        backgroundColor: 'var(--oryon-background)',
        overflow: 'hidden'
    },

    sidebarBase: {
        flexShrink: 0, 
        zIndex: 10,
        backgroundColor: '#0f172a', // Garante fundo escuro durante a transição
        whiteSpace: 'nowrap' // Evita que texto quebre feio na animação
    },

    mainContent: {
        flex: 1, 
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minWidth: 0 
    },

    topBar: {
        height: '64px',
        backgroundColor: 'var(--oryon-surface)',
        borderBottom: '1px solid var(--oryon-border)',
        display: 'flex',
        alignItems: 'center',
        padding: '0 20px', 
        flexShrink: 0 
    },

    topBarMobile: {
        height: 'calc(56px + env(safe-area-inset-top, 0px))',
        padding: 'env(safe-area-inset-top, 0px) max(12px, env(safe-area-inset-right, 0px)) 0 max(12px, env(safe-area-inset-left, 0px))',
        boxShadow: '0 1px 0 rgba(15, 23, 42, 0.04)'
    },

    menuButton: {
        background: 'none',
        border: 'none',
        color: 'var(--dark-ink, #0f172a)',
        cursor: 'pointer',
        padding: '8px',
        marginRight: '16px', // Espaço entre botão e o resto
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10
    },

    menuButtonMobile: {
        minWidth: '44px',
        minHeight: '44px',
        touchAction: 'manipulation'
    },

    userInfo: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        lineHeight: '1.2'
    },

    userInfoMobile: {
        maxWidth: '58vw'
    },
    
    userName: {
        fontSize: '0.9rem',
        fontWeight: '600',
        color: 'var(--dark-ink, #0f172a)'
    },

    userNameMobile: {
        fontSize: '0.82rem',
        maxWidth: '100%',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap'
    },
    
    userRole: {
        fontSize: '0.7rem',
        fontWeight: '700',
        color: 'var(--dark-muted, #64748b)',
        letterSpacing: '0.5px'
    },

    userRoleMobile: {
        fontSize: '0.62rem',
        letterSpacing: '0.3px'
    },

    pageScrollArea: {
        flex: 1, 
        overflowY: 'auto', 
        overflowX: 'hidden'
    },




    
    mobileOverlay: {
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        zIndex: 50
    }
};

export default Layout;
