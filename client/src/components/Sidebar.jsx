import ThemeToggle from './ThemeToggle';
import { useTheme } from '../context/useTheme';
import { Icons } from './Icons';
import providerLogo from '../assets/provider-logo.svg';
import React, { useEffect, useState } from 'react';
import { Icons as FiscalIcons } from './Icons';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { today, planExpiryProgress } from '../utils/platformDomain';
import axios from 'axios';
import { appConfig, normalizeTrackingCode } from '../config/appConfig';
import { canVisit, hasModule, catalog } from '../utils/moduleAccess';

const fireSidebarAlert = async (...args) => {
    const Swal = (await import('../utils/swal.jsx')).default;
    return Swal.fire(...args);
};

const SidebarLink = ({ to, icon, label, onLinkClick, collapsed, isBackLink = false }) => {
    const { pathname } = useLocation();
    const path = pathname.replace('/finance/preview/', '/finance/');
    const isActive = path === to || (to === '/' && pathname === '/visao');
    return <Link to={to} onClick={onLinkClick} className={`shell-nav-item${isActive ? ' is-active' : ''}${isBackLink ? ' is-back-link' : ''}`}
        aria-current={isActive ? 'page' : undefined} aria-label={label} title={collapsed ? label : undefined}>
        <span className="shell-nav-icon" aria-hidden="true">{icon}</span><span className="shell-nav-label">{label}</span>
    </Link>;
};

const Sidebar = ({ setIsMenuOpen, isMobile, collapsed = false, onToggleCollapse, onClose }) => {
    const { logout, user, token, API_BASE_URL } = useAuth();
    const location = useLocation();
    const userRole = user?.role || ''; 

    const isFinanceModule = location.pathname.startsWith('/finance');
    const handleLinkClick = () => { if (isMobile) onClose?.(); };
    const [logoFailed, setLogoFailed] = useState(false);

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

        if (isMobile) onClose?.();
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
        { to: catalog.find(module => module.id.startsWith('finance_') && hasModule(module.id) && module.roles.includes(userRole))?.path || "/finance/dashboard", icon: Icons.Finance(), label: "Financeiro", roles: ['admin', 'gerente_operacoes'] },
        ...(appConfig.fiscalMode === "disabled" ? [] : [{ to: "/fiscal", icon: <FiscalIcons.Printer />, label: appConfig.fiscalMode === "history" ? "Histórico fiscal" : "Notas fiscais", roles: ['admin'] }]),
        { to: "/users", icon: Icons.Users(), label: "Gestão de Usuários", roles: ['admin'] },
        { action: handleOpenPortal, icon: Icons.PortalLink(), label: "Acessar Portal do Cliente", roles: ['gerente_vendas', 'gerente_operacoes', 'designer'] }
    ];

    const financeConfig = [
        { to: "/finance/dashboard", icon: Icons.Chart(), label: "Dashboard & DRE", roles: ['admin'] },
        { to: "/finance/transactions", icon: Icons.Finance(), label: "Contas a Pagar/Receber", roles: ['admin'] },
        ...(appConfig.fiscalMode === "disabled" ? [] : [{ to: "/fiscal", icon: <FiscalIcons.Printer />, label: appConfig.fiscalMode === "history" ? "Histórico fiscal" : "Notas fiscais", roles: ['admin'] }]),
        { to: "/finance/expenses", icon: Icons.Statement(), label: "Relatório de Saídas", roles: ['admin'] },
        { to: "/finance/settings", icon: Icons.Settings(), label: "Plano de Contas", roles: ['admin'] },
        { to: "/finance/marketing", icon: Icons.Marketing(), label: "Marketing & Tráfego", roles: ['admin'] },
        { to: "/finance/goals", icon: Icons.Target(), label: "Objetivos", roles: ['admin', 'gerente_operacoes'] }
    ];

    const activeMenu = isFinanceModule ? financeConfig : mainConfig;
    const planPath = '/meu-plano';
    const canOpenPlan = !isFinanceModule && userRole === 'admin' && canVisit(planPath);
    const planName = appConfig.subscription?.planName?.trim().replace(/^(?:plano\s+)+/i, '').trim();
    const isPlanActive = location.pathname === planPath;
    const [planStatus, setPlanStatus] = useState(null);

    useEffect(() => {
        if (!canOpenPlan || !token) return;
        let request;
        const refresh = async () => {
            if (document.hidden) return;
            request?.abort();
            const controller = new AbortController();
            request = controller;
            try {
                const response = await fetch(`${API_BASE_URL}/my-plan`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                });
                if (!response.ok) throw new Error('Assinatura indisponível');
                const { subscription, invoice, lastPaidInvoice, upgrades } = await response.json();
                if (!controller.signal.aborted) setPlanStatus({ subscription, invoice, lastPaidInvoice, upgrades });
            } catch {
                if (!controller.signal.aborted) setPlanStatus(null);
            }
        };
        refresh();
        const interval = window.setInterval(refresh, 60_000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            request?.abort();
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [API_BASE_URL, canOpenPlan, token]);

    const billingStatus = planStatus?.subscription?.billing_status;
    let indicator = { label: 'Situação indisponível', color: '#94a3b8' };
    if (billingStatus === 'cancelled') indicator = { label: 'Assinatura cancelada', color: '#f87171' };
    else if (billingStatus === 'exempt') indicator.label = 'Assinatura isenta';
    else if (billingStatus === 'trial') indicator.label = 'Assinatura em teste';
    else if (billingStatus === 'active') {
        indicator = planStatus.invoice?.due_date < today()
            ? { label: 'Pagamento atrasado', color: '#fb923c' }
            : { label: 'Pagamento em dia', color: '#4ade80' };
    }
    const planProgress = planExpiryProgress(planStatus);
    const overdue = billingStatus === 'active' && planStatus.invoice?.due_date < today();
    const planStatusLabel = planProgress?.label || indicator.label;
    const planAction = overdue ? { label: 'Regularizar', section: 'cobranca' }
        : planStatus?.upgrades?.length ? { label: 'Upgrade', section: 'upgrade' } : null;
    const ringPercent = overdue || billingStatus === 'cancelled' ? 100 : planProgress ? 100 - planProgress.percent : 0;

    const visibleMenu = activeMenu.filter(item => item.roles.includes(userRole) && (item.to ? canVisit(item.to) : hasModule('portal')));
    const operationPaths = ['/', '/design', '/production', '/corte', '/orders', '/deliveries'];
    const commercialPaths = ['/clients', '/quotes', '/products', '/whatsapp'];
    const sections = isFinanceModule ? [{ label: 'Financeiro', items: visibleMenu }] : [
        { label: 'Operação', items: visibleMenu.filter(item => operationPaths.includes(item.to)) },
        { label: 'Comercial', items: visibleMenu.filter(item => commercialPaths.includes(item.to)) },
        { label: 'Gestão', items: visibleMenu.filter(item => item.to && !operationPaths.includes(item.to) && !commercialPaths.includes(item.to)) },
        { label: 'Portal', items: visibleMenu.filter(item => !item.to) },
    ];
    const initials = (user?.name || '').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    const roleLabel = userRole === 'admin' ? 'Administrador' : userRole === 'corte' ? 'Corte' : 'Colaborador';
    const resolvedPlanName = planStatus?.subscription?.plan_name?.trim().replace(/^(?:plano\s+)+/i, '').trim() || planName || '';
    const currentPlanName = resolvedPlanName ? `Plano ${resolvedPlanName}` : 'Meu plano';
    const sidebarColor = appConfig.themeColors?.sidebar || '#ffffff';
    const rgb = /^#[a-f0-9]{6}$/i.test(sidebarColor) ? sidebarColor.slice(1).match(/../g).map(part => parseInt(part, 16)) : [255, 255, 255];
    const { theme } = useTheme();
    const darkSidebar = theme === 'dark' || (rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 < 128;
    const logoSource = darkSidebar ? appConfig.logoDarkUrl || appConfig.logoWhiteUrl || appConfig.logoUrl : appConfig.logoUrl || appConfig.logoMediumUrl || appConfig.logoWhiteUrl;

    return <aside className="ds-sidebar shell-sidebar">
        <div className="shell-brand-row">
            <div className="shell-brand" title={appConfig.brandName}>
                {logoSource && !logoFailed ? <img className={logoSource === appConfig.logoUrl ? "tenant-logo" : undefined} src={logoSource}
                    alt={appConfig.brandName} width="160" height="44" onError={() => setLogoFailed(true)} />
                    : <span className="shell-brand-fallback">{collapsed ? appConfig.orderPrefix : appConfig.systemName}</span>}
            </div>
            <div className="shell-brand-copy"><span className="shell-provider-logo" role="img" aria-label="Tudo no Verde" style={{ maskImage: `url(${providerLogo})` }} /></div>
            <button type="button" className="shell-icon-button shell-collapse-button" onClick={isMobile ? onClose : onToggleCollapse}
                aria-label={isMobile ? 'Fechar menu lateral' : collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
                aria-expanded={isMobile ? undefined : !collapsed} aria-controls="oryon-sidebar"
                title={isMobile ? 'Fechar menu' : collapsed ? 'Expandir menu' : 'Recolher menu'}>
                {isMobile ? <Icons.Close /> : <Icons.PanelCollapse />}
            </button>
        </div>
        <nav className="shell-nav" aria-label="Módulos do Oryon">
            {sections.filter(section => section.items.length).map(section => <div className="shell-nav-section" key={section.label}>
                <span className="shell-nav-section-label">{section.label}</span>
                <ul>{section.items.map(item => <li key={item.to || item.label}>
                    {item.to ? <SidebarLink {...item} onLinkClick={handleLinkClick} collapsed={collapsed} />
                        : <button type="button" className="shell-nav-item" onClick={item.action} aria-label={item.label} title={collapsed ? item.label : undefined}>
                            <span className="shell-nav-icon" aria-hidden="true">{item.icon}</span><span className="shell-nav-label">{item.label}</span>
                        </button>}
                </li>)}</ul>
            </div>)}
            <div className="shell-nav-section"><SidebarLink to="/suporte" icon={<Icons.Headset />}
                label="Suporte" collapsed={collapsed} onLinkClick={handleLinkClick} /></div>
            {isFinanceModule && <div className="shell-nav-section"><SidebarLink to="/" icon={<Icons.Back />}
                label="Voltar ao ERP Principal" collapsed={collapsed} onLinkClick={handleLinkClick} isBackLink /></div>}
        </nav>
        <div className="shell-sidebar-footer">
            <div className="shell-user" title={collapsed ? user?.name : undefined}>
                <span className="shell-user-avatar" aria-hidden="true">{initials}</span>
                <div className="shell-user-copy"><strong>{user?.name}</strong><span>{roleLabel}</span></div>
            </div>
            {canOpenPlan ? <div data-sidebar-plan className={`shell-plan-card${isPlanActive ? ' is-active' : ''}`}>
                <Link to={planPath} onClick={handleLinkClick} className="shell-plan-link"
                    aria-current={isPlanActive ? 'page' : undefined} aria-label={`${currentPlanName}. ${planStatusLabel}. Abrir Meu plano`}
                    title={`${currentPlanName} · ${planStatusLabel}`}>
                    <span className="shell-plan-ring" style={{ '--plan-ring': indicator.color }} aria-hidden="true">
                        <svg viewBox="0 0 36 36" fill="none">
                            <circle cx="18" cy="18" r="15" />
                            <circle className="shell-plan-ring-fill" cx="18" cy="18" r="15" pathLength="100"
                                strokeDasharray={`${ringPercent} 100`} transform="rotate(-90 18 18)" />
                        </svg>
                        <Icons.Wallet />
                    </span>
                    <span className="shell-plan-copy"><strong>{currentPlanName}</strong><span>{planStatusLabel}</span></span>
                    {!planAction && <span className="shell-plan-arrow" aria-hidden="true"><Icons.ChevronRight /></span>}
                </Link>
                {planAction && <Link to={`${planPath}?secao=${planAction.section}`} onClick={handleLinkClick}
                    className="shell-plan-action" aria-label={overdue ? 'Regularizar assinatura' : 'Fazer upgrade de plano'}>
                    {planAction.label}
                </Link>}
            </div> : planName && <p className="shell-plan-name">Plano: <strong>{planName}</strong></p>}
            <div className="shell-footer-actions">
                <ThemeToggle className="shell-nav-item" shortLabel={isMobile} />
                <button type="button" className="shell-nav-item shell-logout" onClick={logout} aria-label="Sair" title={collapsed ? 'Sair' : undefined}>
                    <span className="shell-nav-icon" aria-hidden="true"><Icons.Logout /></span><span className="shell-nav-label">Sair</span>
                </button>
            </div>
        </div>
    </aside>;
};

export default Sidebar;
