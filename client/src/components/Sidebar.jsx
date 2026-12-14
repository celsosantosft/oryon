import ThemeToggle from './ThemeToggle';
import { Icons } from './Icons';
import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { appConfig, normalizeTrackingCode } from '../config/appConfig';
import { financePreviewLabels, financePreviewPath, isFinancePreviewPath } from '../utils/financePreview';

const fireSidebarAlert = async (...args) => {
    const Swal = (await import('../utils/swal.jsx')).default;
    return Swal.fire(...args);
};

// --- 1. COMPONENTE DE LINK NORMAL ---
const SidebarLink = ({ to, icon, label, onLinkClick, isBackLink = false, preview = false, financePreview = false }) => {
    const location = useLocation();
    const isActive = location.pathname === to;
    const [isHovered, setIsHovered] = useState(false);

    const handleClick = () => { if (onLinkClick) onLinkClick(); };

    const style = {
        display: 'flex', alignItems: 'center', padding: '12px 16px', textDecoration: 'none', 
        width: '100%', borderRadius: '6px', marginBottom: '2px', whiteSpace: 'nowrap', 
        cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: '0.9rem', transition: 'all 0.2s ease-in-out',
        backgroundColor: isActive ? 'var(--brand, #2563eb)' : (isHovered ? 'rgba(255, 255, 255, 0.05)' : 'transparent'),
        color: isActive ? 'var(--brand-ink, #fff)' : isHovered ? '#ffffff' : (isBackLink ? '#94A3B8' : '#94a3b8'),
        transform: isHovered && !isActive ? 'translateX(4px)' : 'translateX(0)',
        fontWeight: isActive ? '600' : '400',
        border: isBackLink ? '1px dashed #334155' : 'none',
        marginTop: isBackLink ? '16px' : '0'
    };

    return (
        <Link aria-label={label} title={label} to={to} style={style} className={preview ? 'dashboard-preview-nav-item' : undefined}
            aria-current={isActive ? 'page' : undefined} onMouseEnter={preview || financePreview ? undefined : () => setIsHovered(true)}
            onMouseLeave={preview || financePreview ? undefined : () => setIsHovered(false)} onClick={handleClick}>
            <span style={{ marginRight: '12px', display: 'flex', alignItems: 'center', opacity: isActive ? 1 : 0.8 }}>{icon}</span><span>{label}</span>
        </Link>
    );
};

// --- 2. COMPONENTE DE BOTÃO DE AÇÃO (Para o Portal) ---
const SidebarActionBtn = ({ icon, label, onClick, preview }) => {
    const [isHovered, setIsHovered] = useState(false);

    const style = {
        display: 'flex', alignItems: 'center', padding: '12px 16px', textDecoration: 'none', 
        width: '100%', borderRadius: '6px', marginBottom: '2px', whiteSpace: 'nowrap', 
        cursor: 'pointer', fontFamily: "'Inter', sans-serif", fontSize: '0.9rem', transition: 'all 0.2s ease-in-out',
        backgroundColor: isHovered ? 'rgba(56, 189, 248, 0.1)' : 'transparent', // Um azulzinho mais claro no hover
        color: isHovered ? '#38bdf8' : '#94a3b8',
        transform: isHovered ? 'translateX(4px)' : 'translateX(0)',
        fontWeight: '600', border: '1px dashed #334155', textAlign: 'left', outline: 'none'
    };

    return (
        <button aria-label={label} title={label} style={style} className={preview ? 'dashboard-preview-nav-item' : undefined}
            onMouseEnter={preview ? undefined : () => setIsHovered(true)} onMouseLeave={preview ? undefined : () => setIsHovered(false)} onClick={onClick}>
            <span style={{ marginRight: '12px', display: 'flex', alignItems: 'center', opacity: isHovered ? 1 : 0.8 }}>{icon}</span><span>{label}</span>
        </button>
    );
};

// --- COMPONENTE PRINCIPAL SIDEBAR ---
const Sidebar = ({ setIsMenuOpen, isMobile, preview = false, onClose }) => {
    const { logout, user, token, API_BASE_URL } = useAuth();
    const location = useLocation();
    const userRole = user?.role || ''; 

    const isFinanceModule = location.pathname.startsWith('/finance');
    const financePreview = isFinancePreviewPath(location.pathname);
    const handleLinkClick = () => { if (isMobile && setIsMenuOpen) setIsMenuOpen(false); };

    // ⭐ FUNÇÃO MÁGICA PARA ABRIR O PORTAL ⭐
    const handleOpenPortal = async () => {
        if (isMobile && setIsMenuOpen) setIsMenuOpen(false); // Fecha o menu no celular

        const { value: code } = await fireSidebarAlert({
            title: 'Portal do Cliente',
            text: 'Digite apenas o número do pedido ou o código completo:',
            input: 'text',
            inputPlaceholder: `Ex: 6620 ou #${appConfig.orderPrefix}-6620`,
            icon: 'info',
            showCancelButton: true,
            confirmButtonColor: '#2563EB',
            cancelButtonColor: '#475569',
            confirmButtonText: 'Abrir Portal',
            cancelButtonText: 'Cancelar'
        });

        if (code) {
            const safeCode = normalizeTrackingCode(code);
            
            try {
                const response = await axios.get(
                    `${API_BASE_URL}/api/portal-link/${encodeURIComponent(safeCode)}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );

                window.open(response.data.portal_direct_path || response.data.portal_path, '_blank');
            } catch {
                fireSidebarAlert({
                    title: 'Portal não encontrado',
                    text: 'Confira o código informado e tente novamente.',
                    icon: 'error',
                    confirmButtonColor: '#2563EB'
                });
            }
        }
    };



    const mainConfig = [
        { to: "/", icon: Icons.Dashboard(), label: "Painel de Controle", roles: ['admin', 'gerente_producao', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/design", icon: Icons.Design(), label: "Criação", roles: ['admin', 'designer'] },
        { to: "/production", icon: Icons.Kanban(), label: "Produção", roles: ['admin', 'gerente_producao', 'gerente_operacoes'] },
        { to: "/corte", icon: Icons.Cutter(), label: "Corte PCP", roles: ['admin', 'gerente', 'gerente_producao', 'gerente_operacoes', 'corte'] },
        { to: "/clients", icon: Icons.Client(), label: "Clientes", roles: ['admin', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/quotes", icon: Icons.Quote(), label: "Orçamentos", roles: ['admin', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/products", icon: Icons.Box(), label: "Produtos", roles: ['admin', 'gerente_producao', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/orders", icon: Icons.Orders(), label: "Pedidos", roles: ['admin', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/deliveries", icon: Icons.Truck(), label: "Entregas da Semana", roles: ['admin', 'gerente_producao', 'gerente_operacoes'] },
        { to: "/whatsapp", icon: Icons.Whatsapp(), label: "WhatsApp", roles: ['admin', 'gerente_vendas', 'gerente_operacoes'] },
        { to: "/finance/dashboard", icon: Icons.Finance(), label: "Financeiro", roles: ['admin'] },
        ...(appConfig.fiscalMode === 'disabled' ? [] : [{ to: "/fiscal", icon: Icons.Printer(), label: appConfig.fiscalMode === 'history' ? "Histórico fiscal" : "Notas fiscais", roles: ['admin'] }]),
        { to: "/users", icon: Icons.Users(), label: "Gestão de Usuários", roles: ['admin'] },
        { action: handleOpenPortal, icon: Icons.PortalLink(), label: "Acessar Portal do Cliente", roles: ['admin', 'gerente_vendas', 'gerente_operacoes', 'designer'] }
    ];

    const financeConfig = [
        { to: "/finance/dashboard", icon: Icons.Chart(), label: "Painel de caixa", roles: ['admin'] },
        { to: "/finance/transactions", icon: Icons.Finance(), label: "Contas a Pagar/Receber", roles: ['admin'] },
        { to: "/finance/expenses", icon: Icons.Statement(), label: "Relatório de Saídas", roles: ['admin'] },
        { to: "/finance/settings", icon: Icons.Settings(), label: "Plano de Contas", roles: ['admin'] },
        { to: "/finance/marketing", icon: Icons.Marketing(), label: "Marketing & Tráfego", roles: ['admin'] },
        { to: "/finance/goals", icon: Icons.Target(), label: "Objetivos", roles: ['admin', 'gerente_operacoes'] }
    ];

    const activeMenu = financePreview
        ? financeConfig.map(item => ({ ...item, to: financePreviewPath(item.to), label: financePreviewLabels[item.to.split('/').at(-1)] }))
        : isFinanceModule ? financeConfig : mainConfig;

    return (
        <aside style={{ ...styles.sidebar, ...(isMobile ? styles.sidebarMobile : {}) }} className={`ds-sidebar ${financePreview ? 'finance-preview-sidebar' : preview ? 'dashboard-preview-sidebar' : ''}`}>
            <style>
                {`
                    .hide-scrollbar::-webkit-scrollbar { display: none; }
                    .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
                `}
            </style>

            {isMobile && setIsMenuOpen && (
                <button onClick={onClose ?? (() => setIsMenuOpen(false))} style={styles.closeBtnMobile}
                    className={preview ? 'dashboard-preview-toggle' : undefined} aria-label="Fechar menu lateral" onMouseEnter={(e) => e.currentTarget.style.color = '#ffffff'} onMouseLeave={(e) => e.currentTarget.style.color = '#94a3b8'}>
                    {Icons.Close()}
                </button>
            )}

            <div style={styles.logoContainer}>
                <img className={appConfig.logoWhiteUrl === appConfig.logoUrl ? "tenant-logo" : undefined} src={appConfig.logoWhiteUrl} alt={appConfig.brandName} width="581" height="581" decoding="async" style={{ ...styles.logoImage, ...(isMobile ? styles.logoImageMobile : {}) }} onError={(e) => { e.target.style.display = 'none'; document.getElementById('sidebar-logo-text')?.style.setProperty('display', 'block'); }} />
                <h2 id="sidebar-logo-text" style={styles.logoText}>{appConfig.systemName}</h2>
                <span style={styles.systemSubtitle}>
                    {isFinanceModule ? 'MÓDULO FINANCEIRO' : (userRole === 'admin' ? 'ADMINISTRADOR' : (userRole === 'corte' ? 'CORTE' : 'GESTÃO'))}
                </span>
            </div>
            
            <nav style={styles.nav} className={preview ? 'dashboard-preview-nav' : 'hide-scrollbar'} aria-label={preview ? 'Módulos do Oryon' : undefined}>
                <ul style={styles.menu}>
                    {activeMenu.map((item, index) => {
                        if (item.roles.includes(userRole)) {
                            return (
                                <li key={index} style={styles.menuItem}>
                                    {item.to ? (
                                        <SidebarLink to={item.to} preview={preview} financePreview={financePreview} icon={item.icon}
                                            label={item.label} onLinkClick={handleLinkClick} />
                                    ) : (
                                        <div style={{ marginTop: '24px' }}> 
                                            <SidebarActionBtn preview={preview} icon={item.icon} label={item.label} onClick={item.action} />
                                        </div>
                                    )}
                                </li>
                            );
                        }
                        return null;
                    })}

                    {isFinanceModule && (
                        <li style={styles.menuItem}>
                            <SidebarLink to="/" icon={Icons.Back()} label="Voltar ao ERP Principal" onLinkClick={handleLinkClick} isBackLink={true} />
                        </li>
                    )}
                </ul>
            </nav>

            <div style={styles.footer}>
                <ThemeToggle style={{ ...styles.logoutButton, marginBottom: 8 }} />
                <button aria-label="Sair" title="Sair" onClick={logout} style={styles.logoutButton} className={preview ? 'dashboard-preview-nav-item' : undefined}>
                    <span style={styles.icon}>{Icons.Logout()}</span><span>Sair</span>
                </button>
            </div>
        </aside>
    );
};

const styles = {
    sidebar: { position: 'relative', width: '280px', backgroundColor: '#0f172a', color: '#f8fafc', padding: '24px 20px', display: 'flex', flexDirection: 'column', height: '100%', flexShrink: 0, boxShadow: '1px 0 0 rgba(255,255,255,0.05)', fontFamily: "'Inter', sans-serif", userSelect: 'none', caretColor: 'transparent', outline: 'none' },
    sidebarMobile: {
        width: '100%', height: '100%',
        padding: 'calc(24px + env(safe-area-inset-top, 0px)) max(12px, env(safe-area-inset-right, 0px)) calc(20px + env(safe-area-inset-bottom, 0px)) max(12px, env(safe-area-inset-left, 0px))'
    },
    closeBtnMobile: { position: 'absolute', top: 'calc(18px + env(safe-area-inset-top, 0px))', right: 'max(12px, env(safe-area-inset-right, 0px))', minWidth: '44px', minHeight: '44px', touchAction: 'manipulation', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px', transition: 'color 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center' },
    logoContainer: { marginBottom: '24px', paddingBottom: '16px', borderBottom: '1px solid #1e293b', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '80px' },
    logoImage: { maxWidth: '180px', maxHeight: '60px', objectFit: 'contain', marginBottom: '4px' },
    logoImageMobile: { maxWidth: 'min(180px, calc(100% - 88px))' },
    logoText: { display: 'none', color: '#ffffff', fontSize: '1.25rem', letterSpacing: '1px', margin: '0 0 5px 0', fontWeight: '800' },
    systemSubtitle: { color: '#64748b', fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '1.5px', fontWeight: '600' },
    nav: { flexGrow: 1, overflowY: 'auto', overflowX: 'hidden' }, 
    menu: { listStyle: 'none', padding: 0, margin: 0 },
    menuItem: { marginBottom: '0px' },
    footer: { borderTop: '1px solid #1e293b', paddingTop: '16px', marginTop: 'auto' },
    icon: { marginRight: '12px', display: 'flex', alignItems: 'center' },
    logoutButton: { width: '100%', padding: '12px 16px', backgroundColor: 'transparent', border: '1px solid #334155', color: '#94a3b8', borderRadius: '6px', cursor: 'pointer', transition: 'all 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '500', fontSize: '0.9rem', fontFamily: "'Inter', sans-serif" }
};

export default Sidebar;
