import { FiscalAccessButton, FiscalAccessModal } from '../components/PlatformFiscalAccess';
import ThemeToggle from '../components/ThemeToggle';
import { darkAccent, luminance } from '../config/brandColors.js';
import React, { useCallback, useState } from 'react';
import { appConfig } from '../config/appConfig';
import { Icons } from '../components/Icons';
import { formatMoney, pluralize } from '../utils/format.js';
import { Button, Card, PageContainer, PageHeader, SectionHeader, MetricCard, FormField, Input, Select, StatusBadge, EmptyState } from '../components/oryon/ui';
import '../styles/oryon-tokens.css';
import './Platform.css';

const blank = { fiscalMode: 'disabled', slug: '', hostname: '', brandName: '', legalName: '', systemName: '', companyDocument: '', companyAddress: '', companyPhone: '', supportEmail: '', primaryColor: '#1d4ed8', theme: 'default', monthly_cents: 0, due_day: 10 };
const money = cents => formatMoney(cents / 100);
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Fortaleza' }).format(new Date());

export default function Platform() {
    const [token, setToken] = useState('');
    const [mustChangePassword, setMustChangePassword] = useState(false);
    const [changingPassword, setChangingPassword] = useState(false);
    const [passwordForm, setPasswordForm] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
    const [credentials, setCredentials] = useState({ email: '', password: '' });
    const [companies, setCompanies] = useState([]);
    const [invoices, setInvoices] = useState([]);
    const [form, setForm] = useState(null);
    const [fiscalCompany, setFiscalCompany] = useState(null);
    const [editing, setEditing] = useState(null);
    const [admin, setAdmin] = useState({ name: '', email: '', password: '' });
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [period, setPeriod] = useState(today().slice(0, 7));
    const [search, setSearch] = useState('');
    const request = useCallback(async (path, options = {}, sessionToken = token) => {
        const response = await fetch(`${appConfig.apiBaseUrl}/platform${path}`, {
            ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Authorization: `Bearer ${sessionToken}` },
        });
        const data = await response.json();
        if (response.status === 401 && path !== '/session') setToken('');
        if (!response.ok) throw new Error(data.message || 'Não foi possível concluir.');
        return data;
    }, [token]);
    const refresh = useCallback(async () => {
        const data = await request('/companies');
        setCompanies(data.companies); setInvoices(data.invoices);
    }, [request]);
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
    async function action(work) {
        if (busy) return;
        setBusy(true); setError(''); setNotice('');
        try { await work(); } catch (err) { setError(err.message); } finally { setBusy(false); }
    }
    const update = event => setForm(current => ({ ...current, [event.target.name]: event.target.value }));
    const overdue = invoices.filter(invoice => !invoice.paid_at && invoice.due_date < today());
    const selected = companies.find(company => company.slug === editing);
    const existingInstallation = selected?.installation_mode === 'external';
    const adminFields = <>
        <FormField label="Nome do administrador"><Input required maxLength={200} autoComplete="off" value={admin.name} onChange={e => setAdmin({ ...admin, name: e.target.value })} /></FormField>
        <FormField label="E-mail do administrador"><Input required type="email" maxLength={200} autoComplete="off" value={admin.email} onChange={e => setAdmin({ ...admin, email: e.target.value })} /></FormField>
        <FormField label="Senha inicial (12 a 72 caracteres)"><Input required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={admin.password} onChange={e => setAdmin({ ...admin, password: e.target.value })} /></FormField>
    </>;
    return <PageContainer as="main" className="platform-page">
        <PageHeader icon={<Icons.Settings />} title="Painel do desenvolvedor" description="Empresas, identidade visual e mensalidades do Oryon." actions={<><ThemeToggle />{token && <><Button variant="outline" onClick={() => setChangingPassword(true)}>Alterar senha</Button><Button variant="outline" onClick={() => { setToken(''); setForm(null); setAdmin({ name: '', email: '', password: '' }); setPasswordForm({ currentPassword: '', newPassword: '', confirmation: '' }); setCompanies([]); setInvoices([]); }}>Sair do painel</Button></>}</>} />
        {error && <div role="alert" className="platform-error">{error}</div>}
        {notice && <div role="status" className="platform-notice">{notice}</div>}
        {!token ? <Card as="form" className="platform-login" onSubmit={event => { event.preventDefault(); action(async () => {
            const data = await request('/session', { method: 'POST', body: JSON.stringify(credentials) });
            if (!data.mustChangePassword) {
                const records = await request('/companies', {}, data.token);
                setCompanies(records.companies); setInvoices(records.invoices);
            }
            setMustChangePassword(data.mustChangePassword); setChangingPassword(false);
            setCredentials({ email: '', password: '' }); setToken(data.token);
        }); }}>
            <SectionHeader title="Acesso do proprietário" description="Use as credenciais próprias do painel, configuradas no servidor." />
            <FormField label="E-mail"><Input required type="email" autoComplete="username" value={credentials.email} onChange={e => setCredentials({ ...credentials, email: e.target.value })} /></FormField>
            <FormField label="Senha"><Input required type="password" autoComplete="current-password" value={credentials.password} onChange={e => setCredentials({ ...credentials, password: e.target.value })} /></FormField>
            <Button type="submit" busy={busy}>{busy ? 'Entrando…' : 'Entrar no painel'}</Button>
        </Card> : <>
            {(mustChangePassword || changingPassword) && <Card as="form" className="platform-login" onSubmit={event => { event.preventDefault(); action(async () => {
                if (passwordForm.newPassword !== passwordForm.confirmation) throw new Error('A confirmação da nova senha não confere.');
                const data = await request('/account/password', { method: 'POST', body: JSON.stringify(passwordForm) });
                setToken(data.token); setMustChangePassword(false); setChangingPassword(false);
                setPasswordForm({ currentPassword: '', newPassword: '', confirmation: '' }); setNotice(data.message);
                const records = await request('/companies', {}, data.token);
                setCompanies(records.companies); setInvoices(records.invoices);
            }); }}>
                <SectionHeader title={mustChangePassword ? 'Troque sua senha temporária' : 'Alterar senha do painel'} description="Use pelo menos 12 caracteres. As outras sessões serão encerradas após a troca." />
                <FormField label="Senha atual"><Input required type="password" autoComplete="current-password" value={passwordForm.currentPassword} onChange={e => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })} /></FormField>
                <FormField label="Nova senha"><Input required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={passwordForm.newPassword} onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} /></FormField>
                <FormField label="Confirmar nova senha"><Input required type="password" minLength={12} maxLength={72} autoComplete="new-password" value={passwordForm.confirmation} onChange={e => setPasswordForm({ ...passwordForm, confirmation: e.target.value })} /></FormField>
                <Button type="submit" busy={busy}>{busy ? 'Alterando…' : 'Salvar nova senha'}</Button>
                {!mustChangePassword && <Button variant="outline" disabled={busy} onClick={() => { setChangingPassword(false); setPasswordForm({ currentPassword: '', newPassword: '', confirmation: '' }); }}>Cancelar</Button>}
            </Card>}
            {!mustChangePassword && <>
            <div className="platform-metrics">
                <MetricCard icon={<Icons.Users />} label="Empresas ativas" value={companies.filter(c => c.status === 'active' && c.provisioned).length} detail="Com ambiente criado" />
                <MetricCard icon={<Icons.Dollar />} label="Mensalidade contratada" value={money(companies.filter(c => c.status === 'active' && c.provisioned && c.billing_configured).reduce((sum, c) => sum + c.monthly_cents, 0))} detail="Somente mensalidades configuradas; não representa recebimentos" />
                <MetricCard icon={<Icons.Clock />} label="Mensalidades vencidas" value={money(overdue.reduce((sum, i) => sum + i.amount_cents, 0))} detail={`${pluralize(overdue.length, 'cobrança')} em aberto`} />
            </div>
            <Card>
                <SectionHeader title="Empresas" actions={<Button disabled={busy} onClick={() => { setForm({ ...blank }); setEditing(null); setAdmin({ name: '', email: '', password: '' }); setError(''); }}>Nova empresa</Button>} />
                <Input type="search" aria-label="Pesquisar empresas" placeholder="Pesquisar por nome ou CNPJ" value={search} onChange={e => setSearch(e.target.value)} />
                {companies.length === 0 ? <EmptyState title="Nenhuma empresa cadastrada" description="Cadastre a primeira empresa para criar seu ambiente." /> : <div className="platform-companies">
                    {companies.filter(c => `${c.profile.brandName} ${c.profile.companyDocument}`.toLowerCase().includes(search.toLowerCase())).map(company => <article className="platform-company" key={company.slug}>
                        <div><strong>{company.profile.brandName}</strong><p>{company.hostname}</p><p>{company.billing_configured ? `${money(company.monthly_cents)}/mês · dia ${company.due_day}` : 'Mensalidade não configurada'}</p>{company.installation_mode === 'external' && <p>Instalação existente</p>}</div>
                        <StatusBadge tone={!company.provisioned ? 'warning' : company.status === 'active' ? 'success' : 'danger'}>{!company.provisioned ? 'Criação pendente' : company.status === 'active' ? 'Ativa' : 'Suspensa'}</StatusBadge>
                        <div className="platform-actions">
                            <FiscalAccessButton company={company} disabled={busy || !!form} onOpen={() => setFiscalCompany(company)} />
                            <Button variant="outline" disabled={busy} onClick={() => { setForm({ ...company.profile, ...company, primaryColor: company.profile.primaryColor || blank.primaryColor, ...(!company.billing_configured ? { monthly_amount: '', due_day: '', monthly_cents: '' } : {}) }); setEditing(company.slug); setAdmin({ name: '', email: '', password: '' }); }}>{company.installation_mode === 'external' ? 'Configurar mensalidade' : 'Configurar'}</Button>
                            {company.provisioned === 1 && <a className="ds-button ds-button--outline" href={`https://${company.hostname}/login`} target="_blank" rel="noreferrer">Abrir sistema</a>}
                            {company.installation_mode !== 'external' && <Button variant="outline" disabled={busy} onClick={() => {
                                if (!window.confirm(company.status === 'active' ? `Suspender o acesso de ${company.profile.brandName}? Os dados serão preservados.` : `Reativar ${company.profile.brandName}?`)) return;
                                action(async () => { const data = await request(`/companies/${company.slug}/status`, { method: 'POST', body: JSON.stringify({ status: company.status === 'active' ? 'suspended' : 'active' }) }); await refresh(); setNotice(data.message); });
                            }}>{company.status === 'active' ? 'Suspender acesso' : 'Reativar acesso'}</Button>}
                        </div>
                    </article>)}
                </div>}
                <Button variant="ghost" busy={busy} onClick={() => action(refresh)}>Atualizar lista</Button>
            </Card>
            {fiscalCompany && <FiscalAccessModal company={fiscalCompany} onClose={() => setFiscalCompany(null)} onSave={saveFiscalAccess} />}
            {form && <Card>
                <SectionHeader title={editing ? `Configurar ${form.brandName}` : 'Nova empresa'} description={existingInstallation ? 'Defina a mensalidade e o vencimento desta empresa. Seu sistema atual permanece preservado.' : 'Os dados comerciais serão usados nos pedidos e orçamentos desta empresa.'} />
                <form onSubmit={event => { event.preventDefault(); action(async () => {
                    const payload = { ...form, monthly_cents: Number(form.monthly_cents), due_day: Number(form.due_day), ...(!editing ? { admin } : {}) };
                    const data = await request(editing ? `/companies/${editing}${existingInstallation ? '/subscription' : ''}` : '/companies', { method: editing ? 'PUT' : 'POST', body: JSON.stringify(payload) });
                    await refresh(); setForm(null); setAdmin({ name: '', email: '', password: '' }); setNotice(data.message);
                }); }}>
                    <fieldset disabled={busy} className="platform-fields">
                        {!editing && <><FormField label="Identificador (ex.: minha-empresa)"><Input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={48} value={form.slug} onChange={update} /></FormField><FormField label="Domínio do sistema (sem https)"><Input name="hostname" required placeholder="empresa.seudominio.com.br" value={form.hostname} onChange={update} /></FormField></>}
                        {!existingInstallation && <>{[['brandName', 'Nome fantasia', true], ['legalName', 'Razão social', true], ['systemName', 'Nome do sistema'], ['companyDocument', 'CNPJ'], ['companyAddress', 'Endereço completo'], ['companyPhone', 'Telefone / WhatsApp'], ['supportEmail', 'E-mail comercial']].map(([key, label, required]) => <FormField key={key} label={label}><Input name={key} required={required} type={key === 'supportEmail' ? 'email' : 'text'} maxLength={key === 'companyAddress' ? 500 : 200} value={form[key]} onChange={update} /></FormField>)}
                        <FormField label="Cor principal"><Input name="primaryColor" type="color" value={form.primaryColor} onChange={update} /></FormField>
                        <FormField label="Notas fiscais"><Select name="fiscalMode" value={form.fiscalMode ?? 'auto'} onChange={update}>
                            {editing && !selected?.profile.fiscalControl && <option value="auto" disabled>Automático anterior · Defina o acesso</option>}
                            <option value="disabled">Desativadas</option>
                            <option value="history">Somente histórico e downloads</option>
                            <option value="enabled">Ativadas</option>
                        </Select><small>O acesso muda ao recarregar o sistema. Ativar não libera emissão real.</small></FormField>
                        <FormField label="Tema"><Select name="theme" value={form.theme} onChange={update}><option value="default">Colorido</option><option value="monochrome">Monocromático</option></Select></FormField>
                        <div className="platform-color-preview" aria-label="Prévia da cor principal">
                            <span style={{ background: '#fff', color: luminance(form.primaryColor) > 0.179 ? '#0f172a' : form.primaryColor }}>Modo Claro</span>
                            <span style={{ background: '#0f172a', color: darkAccent(form.primaryColor) }}>Modo Escuro</span>
                        </div></>}
                        <FormField label="Mensalidade (R$)"><Input type="number" min="0" max="1000000" step="0.01" required value={form.monthly_amount ?? (form.monthly_cents / 100).toFixed(2)} onChange={e => setForm({ ...form, monthly_amount: e.target.value, monthly_cents: Math.round(Number(e.target.value) * 100) })} /></FormField>
                        <FormField label="Dia do vencimento (1 a 28)"><Input name="due_day" type="number" min="1" max="28" required value={form.due_day} onChange={update} /></FormField>
                        {!editing && adminFields}
                    </fieldset>
                    <div className="platform-actions"><Button type="submit" busy={busy}>{busy ? 'Salvando…' : editing ? 'Salvar alterações' : 'Criar empresa e acesso'}</Button><Button variant="outline" disabled={busy} onClick={() => setForm(null)}>Fechar</Button></div>
                </form>
                {editing && !existingInstallation && <div className="platform-extra">
                    <FormField label="Logo (PNG, JPEG ou WebP, até 2 MB)"><Input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => { const file = event.target.files[0]; if (!file) return; action(async () => { const body = new FormData(); body.append('logo', file); const data = await request(`/companies/${editing}/logo`, { method: 'POST', body }); await refresh(); setNotice(data.message); }); event.target.value = ''; }} /></FormField>
                    {!selected?.provisioned && <form onSubmit={event => { event.preventDefault(); action(async () => { const data = await request(`/companies/${editing}/resume`, { method: 'POST', body: JSON.stringify({ admin }) }); await refresh(); setAdmin({ name: '', email: '', password: '' }); setNotice(data.message); }); }}><fieldset className="platform-fields" disabled={busy}>{adminFields}</fieldset><Button type="submit" busy={busy}>Retomar criação</Button></form>}
                    <p>Domínio e HTTPS devem apontar para este servidor. Alterações aparecem no sistema ao recarregar a página.</p>
                </div>}
            </Card>}
            <Card>
                <SectionHeader title="Mensalidades" description="Registre a competência e confirme os pagamentos recebidos. Este controle é separado do financeiro das empresas." />
                <FormField label="Competência"><Input type="month" min="2020-01" max="2100-12" value={period} onChange={e => setPeriod(e.target.value)} /></FormField>
                <div className="platform-actions">{companies.filter(c => c.provisioned && c.status === 'active' && c.billing_configured).map(company => <Button key={company.slug} variant="outline" disabled={busy || !period} onClick={() => action(async () => { const data = await request(`/companies/${company.slug}/invoices`, { method: 'POST', body: JSON.stringify({ period }) }); await refresh(); setNotice(data.message); })}>Registrar {company.profile.brandName}</Button>)}</div>
                {invoices.length === 0 ? <EmptyState title="Nenhuma mensalidade registrada" /> : <div className="platform-companies">{invoices.map(invoice => <article className="platform-company" key={invoice.id}>
                    <div><strong>{companies.find(c => c.slug === invoice.company_slug)?.profile.brandName || invoice.company_slug}</strong><p>{invoice.period} · vence {invoice.due_date.split('-').reverse().join('/')} · {money(invoice.amount_cents)}</p></div>
                    <StatusBadge tone={invoice.paid_at ? 'success' : invoice.due_date < today() ? 'danger' : 'warning'}>{invoice.paid_at ? 'Paga' : invoice.due_date < today() ? 'Vencida' : 'Em aberto'}</StatusBadge>
                    {!invoice.paid_at && <Button variant="outline" disabled={busy} onClick={() => { if (window.confirm(`Confirmar o recebimento integral de ${money(invoice.amount_cents)}?`)) action(async () => { const data = await request(`/invoices/${invoice.id}/pay`, { method: 'POST', body: '{}' }); await refresh(); setNotice(data.message); }); }}>Confirmar pagamento</Button>}
                    {invoice.paid_at && <small>Confirmado em {invoice.paid_at} por {invoice.paid_by}</small>}
                </article>)}</div>}
            </Card>
            </>}
        </>}
    </PageContainer>;
}
