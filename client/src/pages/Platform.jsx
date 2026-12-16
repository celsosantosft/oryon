import { FiscalAccessButton, FiscalAccessModal } from '../components/PlatformFiscalAccess';
import ThemeToggle from '../components/ThemeToggle';
import { PLATFORM_SESSION_KEY, readPlatformSession, savePlatformSession } from '../utils/platformSession';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Headset, LayoutDashboard, Building2, CreditCard, Settings, Search, Plus, Menu, X, LogOut, ArrowUpRight, MoreHorizontal, Palette, Check, CircleAlert, TrendingUp, Wallet, ShieldCheck, ChevronRight, MessageCircle, Copy, Ban, Clock3 } from 'lucide-react';
import { appConfig } from '../config/appConfig';
import { Button, Input, Select, FormField, Modal, ConfirmDialog, StatusBadge, EmptyState, Tabs } from '../components/oryon/ui';
import SupportDesk from '../components/SupportDesk';
import { useSupportQuery } from '../components/supportApi';
import PlatformCompanyDrawer from '../components/PlatformCompanyDrawer';
import PlatformPlans, { PlanEditor } from '../components/PlatformPlans';
import { money, today, dateLabel, billingCycle, invoicePeriodLabel, paidDay, elapsedDays, invoiceState, companyState, companyLogo, contrastText, platformMetrics, defaultBillingTemplate, billingMessage, whatsappUrl } from '../utils/platformDomain';
import '../styles/oryon-tokens.css';
import platformLogo from '../assets/tudo-no-verde-platform.svg';
import './Platform.css';

const systemName = 'Tudo no Verde';
const isProviderDomain = window.location.hostname === 'tudonoverde.com.br';

function PlatformBrand() {
    return isProviderDomain
        ? <img className='pa-provider-logo' src={platformLogo} alt={systemName} />
        : <><span className='pa-brand-mark'>O</span><span>oryon<span className='pa-admin-label'>ADMIN</span></span></>;
}

const sections = [{ key: 'overview', label: 'Visão geral', icon: LayoutDashboard }, { key: 'companies', label: 'Empresas', icon: Building2 }, { key: 'plans', label: 'Planos e recursos', icon: ShieldCheck }, { key: 'billing', label: 'Cobranças', icon: CreditCard }, { key: 'support', label: 'Suporte', icon: Headset }, { key: 'settings', label: 'Configurações', icon: Settings }];
const sectionTitle = key => sections.find(section => section.key === key)?.label || 'Visão geral';
function Avatar({ company, large = false }) {
    const color = company.profile.primaryColor || '#0056B3';
    return <span className={`pa-avatar${large ? ' pa-avatar-large' : ''}`} style={{ backgroundColor: color, color: contrastText(color) }}><span>{company.profile.brandName.split(/\s+/).slice(0, 2).map(part => part[0]).join('')}</span>{companyLogo(company) && <img key={companyLogo(company)} src={companyLogo(company)} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true; }} />}</span>;
}
function CompanyIdentity({ company }) {
    return <div className="pa-company-identity"><Avatar company={company} /><div><strong>{company.profile.brandName}</strong><a href={`https://${company.hostname}/login`} target="_blank" rel="noreferrer">{company.hostname}<ArrowUpRight size={12} /></a></div></div>;
}
function InvoiceBadge({ invoice }) {
    const state = invoiceState(invoice);
    return <StatusBadge tone={state === 'paid' ? 'success' : state === 'overdue' ? 'danger' : 'warning'}>{state === 'paid' ? 'Paga' : state === 'overdue' ? `Vencida há ${elapsedDays(invoice.due_date)} dias` : 'Pendente'}</StatusBadge>;
}

export default function Platform() {
    useEffect(() => {
        if (!isProviderDomain) return;
        const previousTitle = document.title;
        document.title = systemName;
        return () => { document.title = previousTitle; };
    }, []);
    const [restored] = useState(() => readPlatformSession());
    const [token, setToken] = useState(restored?.token || '');
    const restorePending = useRef(Boolean(restored));
    const [credentials, setCredentials] = useState({ email: '', password: '' });
    const [ownerEmail, setOwnerEmail] = useState(restored?.email || '');
    const [mustChange, setMustChange] = useState(restored?.mustChangePassword || false);
    const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
    const [companies, setCompanies] = useState([]);
    const [plans, setPlans] = useState([]);
    const [editingPlan, setEditingPlan] = useState(undefined);
    const [invoices, setInvoices] = useState([]);
    const [settings, setSettings] = useState({});
    const [settingsForm, setSettingsForm] = useState({ pixKey: '', billingTemplate: '', defaultDueDay: 10, defaultMonthlyAmount: '0.00' });
    const [section, setSection] = useState(() => new URLSearchParams(window.location.search).get('section') || 'overview');
    const [mobileOpen, setMobileOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState('all');
    const [billingFilter, setBillingFilter] = useState('all');
    const [period, setPeriod] = useState(today().slice(0, 7));
    const [companyFilter, setCompanyFilter] = useState('');
    const [fiscalCompany, setFiscalCompany] = useState(null);
    const [editing, setEditing] = useState(null);
    const [paying, setPaying] = useState(null);
    const [payment, setPayment] = useState({ paid_date: today(), payment_method: 'pix', note: '' });
    const [confirm, setConfirm] = useState(null);
    const [rowMenu, setRowMenu] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const searchRef = useRef(null);
    const mobileRef = useRef(null);
    const menuButtonRef = useRef(null);
    const createdSlugRef = useRef(null);
    useEffect(() => { if (!editing) createdSlugRef.current = null; }, [editing]);
    const metrics = platformMetrics(companies, invoices);
    const navigate = key => { setSection(key); setRowMenu(null); setMobileOpen(false); window.history.replaceState(null, '', `/platform?section=${key}`); };
    useEffect(() => {
        const key = event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); searchRef.current?.focus(); } if (event.key === 'Escape') { setRowMenu(null); setMobileOpen(false); } };
        const click = event => { if (!event.target.closest('.pa-row-menu') && !event.target.closest('[data-company-menu]')) setRowMenu(null); };
        document.addEventListener('keydown', key); document.addEventListener('pointerdown', click);
        return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', click); };
    }, []);
    useEffect(() => { if (mobileOpen) mobileRef.current?.querySelector('button')?.focus(); }, [mobileOpen]);
    const request = useCallback(async (path, options = {}, auth = token) => {
        const response = await fetch(`${appConfig.apiBaseUrl}/platform${path}`, { ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: `Bearer ${auth}` } });
        let data; try { data = await response.json(); } catch { throw new Error('O servidor não respondeu. Tente novamente em instantes.'); }
        if (response.status === 401 && path !== '/session') { localStorage.removeItem(PLATFORM_SESSION_KEY); setToken(''); }
        if (!response.ok) throw new Error(data.message || 'Não foi possível concluir a operação.');
        return data;
    }, [token]);
    const pending = useSupportQuery(request, token && !mustChange ? '/pending' : null);
    function snapshot(data) {
        setCompanies(data.companies); setPlans(data.plans || []); setInvoices(data.invoices); setSettings(data.settings || {});
        setSettingsForm({ pixKey: data.settings?.pixKey || '', billingTemplate: data.settings?.billingTemplate || defaultBillingTemplate, defaultDueDay: data.settings?.defaultDueDay || 10, defaultMonthlyAmount: ((data.settings?.defaultMonthlyCents || 0) / 100).toFixed(2) });
    }
    const refresh = async (auth = token) => snapshot(await request('/companies', {}, auth));
    async function action(work) {
        if (busy) return;
        setBusy(true); setError(''); setNotice('');
        try { await work(); } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    async function login(event) {
        event.preventDefault(); action(async () => { const data = await request('/session', { method: 'POST', body: JSON.stringify(credentials) }); if (!data.mustChangePassword) await refresh(data.token); savePlatformSession({ ...data, email: credentials.email, lastActivity: Date.now() }); setOwnerEmail(credentials.email); setCredentials({ email: '', password: '' }); setMustChange(data.mustChangePassword); setToken(data.token); });
    }
    const logout = () => { localStorage.removeItem(PLATFORM_SESSION_KEY); setToken(''); setCompanies([]); setFiscalCompany(null); setPlans([]); setEditingPlan(undefined); setInvoices([]); setEditing(null); setPassword({ currentPassword: '', newPassword: '', confirmation: '' }); setMustChange(false); };
    async function changePassword(event) {
        event.preventDefault(); action(async () => { if (password.newPassword !== password.confirmation) throw new Error('A confirmação da nova senha não confere.'); const data = await request('/account/password', { method: 'POST', body: JSON.stringify(password) }); savePlatformSession({ ...data, email: ownerEmail, lastActivity: Date.now() }); setToken(data.token); setMustChange(false); setPassword({ currentPassword: '', newPassword: '', confirmation: '' }); await refresh(data.token); setNotice(data.message); });
    }
    async function saveFiscalAccess(body) {
        const slug = fiscalCompany.slug;
        const data = await request(`/companies/${slug}/fiscal`, { method:'PUT', body:JSON.stringify(body) });
        setCompanies(current => current.map(company => company.slug !== slug ? company : {
            ...company, profile: { ...company.profile, fiscalMode:data.fiscalMode, fiscalControl:'owner' }
        }));
        setFiscalCompany(null);
        setError('');
        setNotice(data.message);
    }
    async function saveCompany(form, assets) {
        setBusy(true); setError('');
        try {
            let slug = editing.company?.slug || createdSlugRef.current;
            if (slug) await request(`/companies/${slug}`, { method: 'PUT', body: JSON.stringify(form) });
            else {
                const created = await request('/companies', { method: 'POST', body: JSON.stringify(form) });
                slug = created.slug || form.slug;
                if (created.slug) createdSlugRef.current = created.slug;
                if (!created.slug) { await refresh(); setNotice(created.message); setEditing(null); return; }
            }
            if (editing.company && !editing.company.provisioned) await request(`/companies/${slug}/resume`, { method: 'POST', body: JSON.stringify({ admin: form.admin }) });
            await request(`/companies/${slug}/access`, { method: 'PUT', body: JSON.stringify({ plan_id: form.plan_id, module_overrides: form.module_overrides }) });
            await request(`/companies/${slug}/branding`, { method: 'PATCH', body: JSON.stringify({ primaryColor: form.primaryColor, secondaryColor: form.secondaryColor, themeMode: form.themeMode, themeColors: form.themeColors, systemName: form.systemName }) });
            for (const [kind, asset] of Object.entries(assets)) {
                if (asset.remove) await request(`/companies/${slug}/assets/${kind}`, { method: 'DELETE' });
                else { const body = new FormData(); body.append('kind', kind); body.append('file', asset.file); await request(`/companies/${slug}/assets`, { method: 'POST', body }); }
            }
            await refresh(); setEditing(null); setNotice('Empresa salva. Recursos e identidade serão aplicados ao recarregar o sistema do cliente.');
        } finally { setBusy(false); }
    }
    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        let renewing = false;
        let lastRenewal = Date.now();
        const expire = () => { if (!cancelled) { localStorage.removeItem(PLATFORM_SESSION_KEY); setToken(''); setCompanies([]); setFiscalCompany(null); setEditing(null); setError('Sessão encerrada após 4 horas de inatividade. Entre novamente.'); } };
        const check = () => { const session = readPlatformSession(); if (!session) expire(); return session; };
        const activity = () => {
            const session = check();
            if (!session) return;
            const now = Date.now();
            savePlatformSession({ ...session, lastActivity: now });
            if (!mustChange && !renewing && now - lastRenewal >= 5 * 60 * 1000) {
                renewing = true;
                request('/session/refresh', { method: 'POST' }, session.token).then(data => {
                    const current = readPlatformSession();
                    if (!cancelled && current) { savePlatformSession({ ...current, ...data }); setToken(data.token); }
                    lastRenewal = Date.now();
                }).catch(err => { if (!cancelled) setError(err.message); }).finally(() => { renewing = false; });
            }
        };
        if (!mustChange) Promise.resolve().then(async () => {
            if (cancelled) return;
            const session = check();
            if (!session) return;
            let auth = session.token;
            if (restorePending.current) {
                restorePending.current = false;
                const data = await request('/session/refresh', { method: 'POST' }, auth);
                if (cancelled || !readPlatformSession()) return;
                savePlatformSession({ ...session, ...data, lastActivity: Date.now() });
                auth = data.token;
                setToken(auth);
            }
            return request('/companies', {}, auth);
        }).then(data => { if (!cancelled && data) snapshot(data); }).catch(err => { if (!cancelled) setError(err.message); });
        const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
        events.forEach(event => document.addEventListener(event, activity, { capture: true, passive: true }));
        const visible = () => { if (document.visibilityState === 'visible') check(); };
        const sync = event => { if (event.key === PLATFORM_SESSION_KEY) { const session = check(); if (session) setToken(session.token); } };
        document.addEventListener('visibilitychange', visible);
        window.addEventListener('focus', check);
        window.addEventListener('storage', sync);
        const timer = window.setInterval(check, 15000);
        return () => { cancelled = true; events.forEach(event => document.removeEventListener(event, activity, true)); document.removeEventListener('visibilitychange', visible); window.removeEventListener('focus', check); window.removeEventListener('storage', sync); window.clearInterval(timer); };
    }, [token, mustChange, request]);
    function setAccess(company) {
        setConfirm({ title: company.status === 'active' ? `Suspender ${company.profile.brandName}?` : `Reativar ${company.profile.brandName}?`, description: company.status === 'active' ? 'O acesso ao sistema desta empresa ficará suspenso. Seus dados serão preservados e o painel do desenvolvedor continuará acessível.' : 'A equipe poderá voltar a acessar o sistema com os usuários atuais.', label: company.status === 'active' ? 'Suspender acesso' : 'Reativar acesso', destructive: company.status === 'active', execute: async () => { const data = await request(`/companies/${company.slug}/status`, { method: 'POST', body: JSON.stringify({ status: company.status === 'active' ? 'suspended' : 'active' }) }); await refresh(); setNotice(data.message); setConfirm(null); } });
    }
    const openPayment = invoice => { setError(''); setPayment({ paid_date: today(), payment_method: 'pix', note: '' }); setPaying(invoice); };
    const companyFor = invoice => companies.find(company => company.slug === invoice.company_slug);
    const openWhatsApp = (company, invoice) => { const url = whatsappUrl(company, invoice, settings); if (url) window.open(url, '_blank', 'noopener,noreferrer'); };
    const copyCharge = async (company, invoice) => { await navigator.clipboard.writeText(billingMessage(company, invoice, settings)); setNotice('Mensagem de cobrança copiada.'); };
    const passwordFields = <><FormField label="Senha atual"><Input type="password" autoComplete="current-password" required value={password.currentPassword} onChange={event => setPassword({ ...password, currentPassword: event.target.value })} /></FormField><FormField label="Nova senha"><Input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={password.newPassword} onChange={event => setPassword({ ...password, newPassword: event.target.value })} /></FormField><FormField label="Confirmar nova senha"><Input type="password" autoComplete="new-password" minLength={12} maxLength={72} required value={password.confirmation} onChange={event => setPassword({ ...password, confirmation: event.target.value })} /></FormField><Button type="submit" busy={busy}>{busy ? 'Alterando…' : 'Salvar nova senha'}</Button></>;
    const feedback = <>{error && <div className="pa-error" role="alert"><CircleAlert size={18} />{error}<button onClick={() => setError('')} aria-label="Fechar erro"><X size={16} /></button></div>}{notice && <div className="pa-notice" role="status"><Check size={18} />{notice}<button onClick={() => setNotice('')} aria-label="Fechar aviso"><X size={16} /></button></div>}</>;
    if (!token || mustChange) return <main className="pa-shell pa-auth"><div className="pa-auth-brand"><PlatformBrand /><ThemeToggle /></div><div className="pa-auth-card"><span className="pa-eyebrow">PAINEL DO DESENVOLVEDOR</span><h1>{mustChange ? 'Defina sua nova senha' : 'Sua operação, em um só lugar.'}</h1><p>{mustChange ? 'Substitua a senha temporária para continuar com segurança.' : 'Gerencie suas empresas, acompanhe mensalidades e personalize cada sistema.'}</p>{feedback}<form onSubmit={mustChange ? changePassword : login}>{mustChange ? passwordFields : <><FormField label="E-mail"><Input required type="email" autoComplete="username" placeholder="seu@email.com" value={credentials.email} onChange={event => setCredentials({ ...credentials, email: event.target.value })} /></FormField><FormField label="Senha"><Input required type="password" autoComplete="current-password" value={credentials.password} onChange={event => setCredentials({ ...credentials, password: event.target.value })} /></FormField><Button type="submit" busy={busy}>{busy ? 'Entrando…' : 'Entrar no painel'}<ArrowUpRight size={17} /></Button></>}</form>{mustChange && <Button variant="ghost" onClick={logout}>Sair do painel</Button>}<div className="pa-auth-security"><ShieldCheck size={16} />Acesso exclusivo do proprietário</div></div><p className="pa-auth-footer">Oryon · Administração da plataforma</p></main>;
    const visibleCompanies = companies.filter(company => {
        const matches = `${company.profile.brandName} ${company.profile.companyDocument} ${company.hostname}`.toLowerCase().includes(search.toLowerCase());
        const overdue = invoices.some(invoice => invoice.company_slug === company.slug && invoiceState(invoice) === 'overdue');
        return matches && (filter === 'all' || (filter === 'overdue' ? overdue : company.status === filter));
    });
    const visibleInvoices = invoices.filter(invoice => invoice.period === period && (!companyFilter || invoice.company_slug === companyFilter) && (billingFilter === 'all' || invoiceState(invoice) === billingFilter));
    const pendingValue = visibleInvoices.filter(invoice => !invoice.paid_at).reduce((sum, invoice) => sum + invoice.amount_cents, 0);
    const showCompanyMenu = (event, company) => { const rect = event.currentTarget.getBoundingClientRect(); setRowMenu({ company, trigger: event.currentTarget, top: Math.min(rect.bottom + 6, window.innerHeight - 190), left: Math.max(12, Math.min(rect.right - 210, window.innerWidth - 222)) }); requestAnimationFrame(() => document.querySelector('.pa-row-menu button')?.focus()); };
    const invoiceActions = (invoice, compact = false) => {
        const company = companyFor(invoice); if (!company) return null;
        return <div className="pa-actions pa-actions-compact">{!invoice.paid_at && <><Button variant="outline" disabled={busy} onClick={() => openPayment(invoice)}><Check size={15} />{compact ? 'Dar baixa' : 'Confirmar pagamento'}</Button><Button variant="ghost" disabled={!whatsappUrl(company, invoice, settings)} title={company.profile.companyPhone ? 'Abrir cobrança no WhatsApp' : 'Cadastre o WhatsApp da empresa'} onClick={() => openWhatsApp(company, invoice)} aria-label={`Cobrar ${company.profile.brandName} no WhatsApp`}><MessageCircle size={17} /></Button><Button variant="ghost" aria-label={`Copiar cobrança de ${company.profile.brandName}`} onClick={() => action(() => copyCharge(company, invoice))}><Copy size={15} /></Button>{compact && company.status === 'active' && <Button variant="ghost" disabled={busy} onClick={() => setAccess(company)} aria-label={`Bloquear ${company.profile.brandName}`}><Ban size={16} /></Button>}</>}</div>;
    };
    return <div className="pa-shell">
        {mobileOpen && <button className="pa-nav-backdrop" aria-label="Fechar navegação" onClick={() => { setMobileOpen(false); menuButtonRef.current?.focus(); }} />}
        <aside className={`pa-nav${mobileOpen ? ' is-open' : ''}`} ref={mobileRef} aria-label="Navegação do painel" onKeyDown={event => { if (event.key === 'Escape') { setMobileOpen(false); menuButtonRef.current?.focus(); } if (mobileOpen && event.key === 'Tab') { const buttons = Array.from(event.currentTarget.querySelectorAll('button')); const first = buttons[0], last = buttons.at(-1); if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } } }}>
            <div className="pa-auth-brand"><PlatformBrand /><button className="pa-mobile-close" aria-label="Fechar menu" onClick={() => { setMobileOpen(false); menuButtonRef.current?.focus(); }}><X size={20} /></button></div>
            <span className="pa-nav-caption">ADMINISTRAÇÃO</span><nav>{sections.map(item => { const Icon = item.icon; return <button key={item.key} aria-current={section === item.key ? 'page' : undefined} onClick={() => navigate(item.key)}><Icon size={19} /><span>{item.label}</span>{item.key === 'companies' && <small>{companies.length}</small>}{item.key === 'support' && pending.data?.count > 0 && <small className="pa-nav-count">{pending.data.count}</small>}{item.key === 'billing' && metrics.debtors > 0 && <small className="pa-nav-count">{metrics.debtors}</small>}</button>; })}</nav>
            <div className="pa-nav-bottom"><ThemeToggle /><div className="pa-owner"><span>OP</span><div><strong>Proprietário</strong><small>{ownerEmail}</small></div></div><button onClick={logout}><LogOut size={17} />Sair do painel</button></div>
        </aside>
        <div className="pa-workspace"><header className="pa-topbar"><div className="pa-topbar-title"><button className="pa-menu-toggle" ref={menuButtonRef} aria-label="Abrir navegação" onClick={() => setMobileOpen(true)}><Menu size={22} /></button><span>Administração</span><ChevronRight size={14} /><strong>{sectionTitle(section)}</strong></div><div className="pa-topbar-actions"><label className="pa-global-search"><Search size={16} /><input ref={searchRef} aria-label="Busca global" placeholder="Buscar empresa…" value={search} onChange={event => { setSearch(event.target.value); navigate('companies'); }} /><kbd>Ctrl K</kbd></label><Button onClick={() => setEditing({ company: null, tab: 0 })}><Plus size={17} /><span>Nova empresa</span></Button></div></header>
        <main className="pa-main"><div className="pa-page-heading"><div><span className="pa-eyebrow">PAINEL DO DESENVOLVEDOR</span><h1>{sectionTitle(section)}</h1><p>{section === 'overview' ? 'Acompanhe suas empresas e saiba o que precisa da sua atenção.' : section === 'companies' ? 'Todas as empresas, cada uma com sua identidade.' : section === 'plans' ? 'Defina os recursos de cada plano e personalize o acesso por empresa.' : section === 'billing' ? 'Cobranças mensais, trimestrais e anuais, conforme o ciclo de cada empresa.' : section === 'support' ? 'Responda aos chamados das empresas e publique comunicados no painel dos clientes.' : 'Personalize sua operação e mantenha seu acesso seguro.'}</p></div><span className="pa-date">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Fortaleza' }).format(new Date())}</span></div>{feedback}
        {section === 'overview' && <><div className="pa-kpis">{[
            { label: 'Empresas ativas', value: metrics.active, detail: `${metrics.suspended} suspensas · ${metrics.trial} em teste`, icon: Building2, tone: 'blue' },
            { label: 'MRR contratado', value: money(metrics.mrr), detail: 'Receita equivalente por mês', icon: TrendingUp, tone: 'blue' },
            { label: 'Recebido no mês', value: money(metrics.received), detail: metrics.compliance === null ? 'Nenhuma cobrança na competência atual' : `${metrics.compliance}% das cobranças do mês pagas`, icon: Wallet, tone: 'green' },
            { label: 'Inadimplência em aberto', value: money(metrics.debt), detail: `${metrics.debtors} empresas com cobrança vencida`, icon: CircleAlert, tone: metrics.debt ? 'rose' : 'neutral' }
        ].map(item => { const Icon = item.icon; return <section className={`pa-kpi pa-kpi-${item.tone}`} key={item.label}><div><span>{item.label}</span><Icon size={18} /></div><strong>{item.value}</strong><small>{item.detail}</small></section>; })}</div>
        <div className="pa-overview-grid"><section className="pa-card"><div className="pa-card-header"><div><h2>Atenção imediata</h2><p>Vencidas ou vencendo nos próximos 5 dias</p></div><span className="pa-number-badge">{metrics.attention.length}</span></div>{metrics.attention.length ? <div className="pa-attention-list">{metrics.attention.map(invoice => { const company = companyFor(invoice); return company && <article className="pa-attention-row" key={invoice.id}><div className="pa-attention-heading"><CompanyIdentity company={company} /><strong>{money(invoice.amount_cents)}</strong></div><div className="pa-attention-meta"><InvoiceBadge invoice={invoice} /><span>Vencimento {dateLabel(invoice.due_date)}</span>{company.grace_days > 0 && <small>Tolerância: {company.grace_days} dias</small>}</div>{invoiceActions(invoice, true)}</article>; })}</div> : <EmptyState title="Tudo em dia por aqui" description="Nenhuma cobrança vencida ou próxima do vencimento." />}</section>
        <section className="pa-card"><div className="pa-card-header"><div><h2>Empresas recentes</h2><p>Últimos cadastros da plataforma</p></div><Button variant="ghost" onClick={() => navigate('companies')}>Ver todas<ArrowUpRight size={15} /></Button></div><div className="pa-recent-list">{companies.slice(0, 5).map(company => <article key={company.slug}><CompanyIdentity company={company} /><StatusBadge tone={company.status === 'active' ? 'success' : 'neutral'}>{company.status === 'active' ? 'Ativa' : 'Suspensa'}</StatusBadge><a aria-label={`Abrir ${company.profile.brandName}`} href={`https://${company.hostname}/login`} target="_blank" rel="noreferrer"><ArrowUpRight size={17} /></a></article>)}</div>{!companies.length && <EmptyState title="Sua primeira empresa começa aqui" action={<Button onClick={() => setEditing({ company: null, tab: 0 })}>Cadastrar empresa</Button>} />}</section></div></>}
        {section === 'companies' && <section className="pa-card"><div className="pa-company-toolbar"><Tabs label="Filtrar empresas" items={[{ value: 'all', label: `Todas (${companies.length})` }, { value: 'active', label: 'Ativas' }, { value: 'overdue', label: 'Inadimplentes' }, { value: 'suspended', label: 'Suspensas' }]} value={filter} onChange={setFilter} /><label className="pa-table-search"><Search size={17} /><input aria-label="Buscar empresas" placeholder="Nome, CNPJ ou domínio" value={search} onChange={event => setSearch(event.target.value)} /></label></div>
        <div className="pa-table-wrap"><table className="pa-table pa-company-table"><thead><tr><th>Empresa</th><th>Identidade</th><th>Plano e cobrança</th><th>Financeiro e acesso</th><th className="pa-right">Ações</th></tr></thead><tbody>{visibleCompanies.map(company => { const state = companyState(company, invoices); return <tr key={company.slug}><td><CompanyIdentity company={company} />{company.installation_mode === 'external' && <small className="pa-existing-tag">Instalação existente</small>}<FiscalAccessButton company={company} disabled={busy} onOpen={() => setFiscalCompany(company)} /></td><td><div className="pa-brand-swatch"><i style={{ background: company.profile.primaryColor || '#0056B3' }} /><code>{(company.profile.primaryColor || '#0056B3').toUpperCase()}</code></div><small>{({ dark: 'Sidebar escura', brand: 'Sidebar colorida', light: 'Claro clean' })[company.profile.themeMode] || (company.profile.theme === 'monochrome' ? 'Monocromático' : 'Sidebar escura')}</small></td><td><strong>{company.profile.subscription?.planName || 'Sem plano vinculado'}</strong>{company.billing_configured ? <><strong>{money(company.monthly_cents)}</strong><small>Dia {company.due_day} · {company.billing_status === 'exempt' ? 'Isenta' : company.billing_status === 'trial' ? 'Em teste' : billingCycle(company.billing_cycle).label}</small></> : <><strong>—</strong><small>Não configurada</small></>}</td><td><StatusBadge tone={state.tone}>{state.label}</StatusBadge>{!company.provisioned && <small>Criação pendente</small>}</td><td><div className="pa-row-actions"><Button variant="outline" disabled={busy} onClick={() => setEditing({ company, tab: 1 })}><Palette size={15} />Personalizar</Button><a className="pa-icon-link" href={`https://${company.hostname}/login`} target="_blank" rel="noreferrer" aria-label={`Abrir sistema de ${company.profile.brandName}`}><ArrowUpRight size={18} /></a><button data-company-menu aria-label={`Mais ações de ${company.profile.brandName}`} className="pa-icon-link" onClick={event => showCompanyMenu(event, company)}><MoreHorizontal size={20} /></button></div></td></tr>; })}</tbody></table></div>{!visibleCompanies.length && <EmptyState title="Nenhuma empresa encontrada" description="Tente outro nome ou ajuste os filtros." />}<div className="pa-table-footer"><span>{visibleCompanies.length} de {companies.length} empresas</span><Button variant="ghost" busy={busy} onClick={() => action(refresh)}>Atualizar lista</Button></div></section>}
        {section === 'billing' && <section className="pa-card"><div className="pa-billing-toolbar"><FormField label="Competência"><Input type="month" min="2020-01" max="2100-12" value={period} onChange={event => setPeriod(event.target.value)} /></FormField><FormField label="Empresa"><Select value={companyFilter} onChange={event => setCompanyFilter(event.target.value)}><option value="">Todas as empresas</option>{companies.map(company => <option value={company.slug} key={company.slug}>{company.profile.brandName}</option>)}</Select></FormField><Button disabled={busy || !period} onClick={() => action(async () => { const data = await request('/billing/generate-month', { method: 'POST', body: JSON.stringify({ period }) }); await refresh(); setNotice(data.message); })}><Plus size={17} />Gerar cobranças do mês</Button></div><div className="pa-billing-summary"><span>{visibleInvoices.length} cobranças nesta seleção</span><strong>{money(pendingValue)} <small>em aberto</small></strong></div><Tabs label="Filtrar cobranças" value={billingFilter} onChange={setBillingFilter} items={[{ value: 'all', label: 'Todas' }, { value: 'overdue', label: 'Em atraso' }, { value: 'pending', label: 'Pendentes' }, { value: 'paid', label: 'Pagas' }]} />
        <div className="pa-table-wrap"><table className="pa-table pa-invoice-table"><thead><tr><th>Empresa</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Pagamento</th><th>Ações</th></tr></thead><tbody>{visibleInvoices.map(invoice => { const company = companyFor(invoice); return <tr key={invoice.id}><td>{company && <CompanyIdentity company={company} />}</td><td>{dateLabel(invoice.due_date)}<small>Ref. {invoicePeriodLabel(invoice)}</small></td><td><strong>{money(invoice.amount_cents)}</strong></td><td><InvoiceBadge invoice={invoice} /></td><td>{invoice.paid_at ? <>{dateLabel(paidDay(invoice))}<small>{({ pix: 'Pix', card: 'Cartão', boleto: 'Boleto', transfer: 'Transferência', other: 'Outro' })[invoice.payment_method] || 'Confirmado'}</small></> : '—'}</td><td>{invoiceActions(invoice)}</td></tr>; })}</tbody></table></div>{!visibleInvoices.length && <EmptyState title="Nenhuma cobrança nesta seleção" description="Gere as cobranças previstas no mês ou ajuste os filtros." />}</section>}
        {section === 'support' && <SupportDesk request={request} companies={companies} onActivity={pending.refresh} />}
        {section === 'plans' && <PlatformPlans plans={plans} companies={companies} onEdit={setEditingPlan} />}
        {section === 'settings' && <div className="pa-settings-grid"><section className="pa-card pa-settings-card"><div className="pa-card-header"><div><h2>Segurança do proprietário</h2><p>Altere sua senha de acesso ao painel</p></div><ShieldCheck size={20} /></div><form onSubmit={changePassword}>{passwordFields}</form></section><section className="pa-card pa-settings-card"><div className="pa-card-header"><div><h2>Cobrança e padrões</h2><p>Dados usados nas mensagens e novos cadastros</p></div><Settings size={20} /></div><form onSubmit={event => { event.preventDefault(); action(async () => { const data = await request('/settings', { method: 'PUT', body: JSON.stringify({ ...settingsForm, defaultMonthlyCents: Math.round(Number(settingsForm.defaultMonthlyAmount) * 100), defaultDueDay: Number(settingsForm.defaultDueDay) }) }); await refresh(); setNotice(data.message); }); }}><div className="pa-form-grid"><FormField label="Mensalidade padrão (R$)"><Input type="number" min="0" step="0.01" required value={settingsForm.defaultMonthlyAmount} onChange={event => setSettingsForm({ ...settingsForm, defaultMonthlyAmount: event.target.value })} /></FormField><FormField label="Vencimento padrão"><Input type="number" min="1" max="28" required value={settingsForm.defaultDueDay} onChange={event => setSettingsForm({ ...settingsForm, defaultDueDay: event.target.value })} /></FormField></div><FormField label="Chave Pix para cobrança"><Input maxLength={200} value={settingsForm.pixKey} onChange={event => setSettingsForm({ ...settingsForm, pixKey: event.target.value })} /></FormField><FormField label="Mensagem de cobrança no WhatsApp"><textarea className="ds-field" rows={6} maxLength={2000} value={settingsForm.billingTemplate} onChange={event => setSettingsForm({ ...settingsForm, billingTemplate: event.target.value })} /></FormField><p className="pa-muted">Variáveis: {'{empresa}, {competencia}, {valor}, {vencimento}, {pix}'}. A mensagem só é aberta ou copiada quando você escolhe cobrar.</p><Button type="submit" busy={busy}>Salvar configurações</Button></form></section></div>}
        </main><footer className="pa-main-footer"><span>{isProviderDomain ? systemName : 'Oryon Admin'}</span><span><ShieldCheck size={13} />Ambientes separados por empresa</span></footer></div>
        {fiscalCompany && <FiscalAccessModal company={fiscalCompany} onClose={() => setFiscalCompany(null)} onSave={saveFiscalAccess} />}
        {editing && <PlatformCompanyDrawer key={editing.company?.slug || 'new'} company={editing.company} initialTab={editing.tab} defaults={settings} plans={plans} busy={busy} onClose={() => setEditing(null)} onSave={saveCompany} />}
        {editingPlan !== undefined && <PlanEditor key={editingPlan?.id || 'new'} plan={editingPlan} count={companies.filter(company => company.plan_id === editingPlan?.id).length} busy={busy} onClose={() => setEditingPlan(undefined)} onSave={async form => { setBusy(true); try { const data = await request(editingPlan ? `/plans/${editingPlan.id}` : '/plans', { method: editingPlan ? 'PUT' : 'POST', body: JSON.stringify(form) }); await refresh(); setEditingPlan(undefined); setNotice(data.message); } finally { setBusy(false); } }} />}
        {rowMenu && <div className="pa-row-menu" role="menu" aria-label={`Ações de ${rowMenu.company.profile.brandName}`} style={{ top: rowMenu.top, left: rowMenu.left }} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); rowMenu.trigger?.focus(); setRowMenu(null); } if (['ArrowDown', 'ArrowUp'].includes(event.key)) { event.preventDefault(); const buttons = [...event.currentTarget.querySelectorAll('button')]; const index = buttons.indexOf(document.activeElement); buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus(); } }}><button role="menuitem" onClick={() => { setEditing({ company: rowMenu.company, tab: 0 }); setRowMenu(null); }}>Editar dados</button><button role="menuitem" onClick={() => { setEditing({ company: rowMenu.company, tab: 2 }); setRowMenu(null); }}>Plano e recursos</button><button role="menuitem" onClick={() => { setCompanyFilter(rowMenu.company.slug); navigate('billing'); }}>Ver cobranças</button>{!rowMenu.company.provisioned && <button role="menuitem" onClick={() => { setEditing({ company: rowMenu.company, tab: 3 }); setRowMenu(null); }}>Ver pendência de criação</button>}<button role="menuitem" onClick={() => { setAccess(rowMenu.company); setRowMenu(null); }}>{rowMenu.company.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}</button></div>}
        <ConfirmDialog isOpen={Boolean(confirm)} title={confirm?.title} onClose={() => { if (!busy) setConfirm(null); }} onConfirm={() => action(confirm.execute)} confirmLabel={confirm?.label} destructive={confirm?.destructive} busy={busy}>{confirm?.description}</ConfirmDialog>
        <Modal isOpen={Boolean(paying)} title="Confirmar pagamento" onClose={() => { if (!busy) setPaying(null); }} manageFocus>{paying && <form className="pa-payment-form" onSubmit={event => { event.preventDefault(); action(async () => { const data = await request(`/invoices/${paying.id}/pay`, { method: 'POST', body: JSON.stringify(payment) }); await refresh(); setPaying(null); setNotice(data.message); }); }}>{error && <div role="alert" className="pa-error">{error}</div>}<div className="pa-payment-summary"><span>{companyFor(paying)?.profile.brandName}</span><strong>{money(paying.amount_cents)}</strong><small>Competência {invoicePeriodLabel(paying)}</small></div><FormField label="Data do pagamento"><Input required type="date" max={today()} value={payment.paid_date} onChange={event => setPayment({ ...payment, paid_date: event.target.value })} /></FormField><FormField label="Método de pagamento"><Select value={payment.payment_method} onChange={event => setPayment({ ...payment, payment_method: event.target.value })}><option value="pix">Pix</option><option value="card">Cartão</option><option value="boleto">Boleto</option><option value="transfer">Transferência</option><option value="other">Outro</option></Select></FormField><FormField label="Observação"><textarea className="ds-field" rows={3} maxLength={1000} value={payment.note} onChange={event => setPayment({ ...payment, note: event.target.value })} /></FormField><div className="pa-actions"><Button variant="outline" disabled={busy} onClick={() => setPaying(null)}>Cancelar</Button><Button type="submit" busy={busy}>Confirmar recebimento</Button></div></form>}</Modal>
    </div>;
}
