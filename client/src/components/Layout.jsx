import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appConfig } from '../config/appConfig';
import { MobileHeaderSlotContext } from '../context/MobileHeaderSlotContext';
import { Icons } from './Icons';
import LoadingSpinner from './oryon/LoadingSpinner';
import Sidebar from './Sidebar';
import { PageContainer, Toast } from './oryon/ui';
import '../styles/app-shell.css';
import '../styles/internal-pages.css';

const drawerMediaQuery = '(width < 1000px), (hover: none) and (pointer: coarse)';

const Layout = ({ children }) => {
    const { notification } = useAuth();
    const { pathname } = useLocation();
    const [mobileHeaderSlot, setMobileHeaderSlot] = useState(null);
    const isOrdersPage = pathname === '/orders' || pathname === '/orders-preview';
    const [isMobile, setIsMobile] = useState(() => window.matchMedia(drawerMediaQuery).matches);
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(() => {
        try { return localStorage.getItem('oryon.sidebar.collapsed') === 'true'; } catch { return false; }
    });
    const drawer = useRef(null);
    const menuTrigger = useRef(null);
    const drawerOpen = isMobile && isMenuOpen;

    useEffect(() => {
        const media = window.matchMedia(drawerMediaQuery);
        const updateLayout = () => {
            setIsMobile(media.matches);
            if (!media.matches) setIsMenuOpen(false);
        };
        updateLayout();
        media.addEventListener('change', updateLayout);
        return () => media.removeEventListener('change', updateLayout);
    }, []);

    useEffect(() => {
        if (drawerOpen) drawer.current?.querySelector('button, a[href]')?.focus();
    }, [drawerOpen]);

    const closeMenu = () => {
        setIsMenuOpen(false);
        requestAnimationFrame(() => menuTrigger.current?.focus());
    };
    const toggleCollapsed = () => {
        setCollapsed(value => {
            const next = !value;
            try { localStorage.setItem('oryon.sidebar.collapsed', String(next)); } catch { /* Preference is optional. */ }
            return next;
        });
    };
    const handleDrawerKey = event => {
        if (event.key === 'Escape') { event.preventDefault(); closeMenu(); }
        if (event.key !== 'Tab') return;
        const controls = drawer.current.querySelectorAll('button:not(:disabled), a[href]');
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && event.target === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && event.target === last) { event.preventDefault(); first?.focus(); }
    };

    return (
        <MobileHeaderSlotContext.Provider value={mobileHeaderSlot}>
        <div className={`oryon-shell${isMobile ? ' is-drawer-layout' : collapsed ? ' is-collapsed' : ''}${drawerOpen ? ' is-drawer-open' : ''}${pathname === '/visao' ? ' dashboard-preview' : ''}${isOrdersPage ? ' shell-orders-page' : ''}`}>
            {notification && <div className="ds-shell-toast"><Toast tone={notification.type === 'error' ? 'danger' : 'success'}>{notification.message}</Toast></div>}
            <div className="shell-sidebar-slot" id="oryon-sidebar" ref={drawer}
                inert={(isMobile && !drawerOpen) || undefined} role={drawerOpen ? 'dialog' : undefined}
                aria-modal={drawerOpen || undefined} aria-label={drawerOpen ? 'Menu lateral' : undefined}
                onKeyDown={drawerOpen ? handleDrawerKey : undefined}>
                <Sidebar isMobile={isMobile} collapsed={collapsed && !isMobile} onToggleCollapse={toggleCollapsed}
                    setIsMenuOpen={setIsMenuOpen} onClose={closeMenu} />
            </div>
            <div className="shell-drawer-backdrop" onClick={closeMenu} aria-hidden="true" />
            <main className="shell-main" inert={drawerOpen || undefined}>
                <div className="shell-mobile-bar">
                    <button type="button" className="shell-icon-button" ref={menuTrigger} onClick={() => setIsMenuOpen(true)}
                        aria-label="Abrir menu lateral" aria-expanded={drawerOpen} aria-controls="oryon-sidebar"><Icons.Menu /></button>
                    <span>{appConfig.brandName}</span>
                    <div className="shell-mobile-page-header" ref={setMobileHeaderSlot} />
                </div>
                <div className="shell-page-scroll"><PageContainer>
                    <Suspense fallback={<LoadingSpinner fullScreen={false} />}>{children}</Suspense>
                </PageContainer></div>
            </main>
        </div>
        </MobileHeaderSlotContext.Provider>
    );
};

export default Layout;
