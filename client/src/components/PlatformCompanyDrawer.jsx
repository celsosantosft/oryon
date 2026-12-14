import { FiscalModeField } from './PlatformFiscalAccess';
import { darkAccent, luminance } from '../config/brandColors.js';
import { themeColorFields, resolveThemeColors, sidebarPalette } from '../utils/themeColors.js';
import React, { useEffect, useRef, useState } from 'react';
import { Upload, X, Copy, WandSparkles, Check, Building2 } from 'lucide-react';
import { Button, Drawer, FormField, Input, Select } from './oryon/ui';
import { contrastText, companyLogo, billingCycles, today, planPrice } from '../utils/platformDomain';
import { catalog } from '../utils/moduleAccess';

const palette = ['#0056B3', '#171717', '#7C3AED', '#0F766E', '#0369A1', '#BE123C', '#B45309', '#4338CA', '#047857', '#475569'];
const tabs = ['Dados da empresa', 'Identidade visual', 'Plano e cobrança', 'Administrador'];
export function ColorPicker({ label, value, onChange }) {
    return <fieldset className="pa-color"><legend>{label}</legend><div className="pa-swatches">{palette.map(color => <button key={color} type="button" aria-label={`${label}: ${color}`} aria-pressed={value.toLowerCase() === color.toLowerCase()} style={{ background: color }} onClick={() => onChange(color)}>{value.toLowerCase() === color.toLowerCase() && <Check size={14} color={contrastText(color)} />}</button>)}</div><div className="pa-color-input"><input type="color" aria-label={`Escolher ${label.toLowerCase()}`} value={/^#[a-f0-9]{6}$/i.test(value) ? value : '#0056B3'} onChange={event => onChange(event.target.value)} /><Input aria-label={`${label} em HEX`} value={value} maxLength={7} onChange={event => onChange(event.target.value)} /><small>Texto {contrastText(value) === '#ffffff' ? 'branco' : 'escuro'}</small></div></fieldset>;
}

function AssetField({ label, kind, value, onFile, onRemove }) {
    const accept = kind === 'favicon' ? '.png,.svg,.ico,.webp' : '.png,.svg,.webp,.jpg,.jpeg';
    return <div className="pa-asset" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (event.dataTransfer.files[0]) onFile(event.dataTransfer.files[0]); }}>
        <div className="pa-asset-preview">{value ? <img src={value} alt={label} /> : <Upload size={22} />}</div><div><strong>{label}</strong><p>Arraste a imagem ou selecione um arquivo · até 2 MB</p><label className="pa-file-button">{value ? 'Trocar imagem' : 'Selecionar imagem'}<input type="file" accept={accept} aria-label={label} onChange={event => { if (event.target.files[0]) onFile(event.target.files[0]); event.target.value = ''; }} /></label></div>{value && <Button variant="ghost" aria-label={`Remover ${label.toLowerCase()}`} onClick={onRemove}><X size={16} /></Button>}
    </div>;
}

export default function PlatformCompanyDrawer({ company, initialTab = 0, defaults, plans = [], busy, onClose, onSave }) {
    const [tab, setTab] = useState(initialTab);
    const needsAdmin = !company || !company.provisioned;
    const [form, setForm] = useState(() => ({ fiscalMode: company ? 'auto' : 'disabled', slug: '', hostname: '', brandName: '', legalName: '', companyDocument: '', companyAddress: '', companyPhone: '', supportEmail: '', systemName: '', primaryColor: '#0056B3', secondaryColor: '#38BDF8', billing_status: 'active', billing_cycle: 'monthly', billing_start_period: today().slice(0, 7), grace_days: 0, notes: '', due_day: defaults.defaultDueDay || 10, ...company?.profile, ...company, themeColors: company?.profile?.themeColors || {}, themeMode: company?.profile?.themeMode || 'light', monthlyAmount: company ? (company.billing_configured ? (company.monthly_cents / 100).toFixed(2) : '') : ((defaults.defaultMonthlyCents || 0) / 100).toFixed(2) }));
    const [admin, setAdmin] = useState({ name: '', email: '', password: '' });
    const [planId, setPlanId] = useState(company?.plan_id ?? null);
    const [overrides, setOverrides] = useState(company?.module_overrides || {});
    const selectedPlan = plans.find(plan => plan.id === planId);
    const [assets, setAssets] = useState({});
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const slugTouched = useRef(Boolean(company));
    const urls = useRef([]);
    useEffect(() => () => urls.current.forEach(url => URL.revokeObjectURL(url)), []);
    const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));
    const choosePlan = id => {
        setPlanId(id);
        const price = planPrice(plans.find(plan => plan.id === id), form.billing_cycle);
        if (id !== null) update('monthlyAmount', price === null ? '' : (price / 100).toFixed(2));
    };
    const chooseCycle = cycle => setForm(previous => {
        const price = planPrice(selectedPlan, cycle);
        return { ...previous, billing_cycle: cycle, billing_start_period: previous.billing_start_period || today().slice(0, 7), ...(selectedPlan ? { monthlyAmount: price === null ? '' : (price / 100).toFixed(2) } : {}) };
    });
    const image = kind => {
        const value = assets[kind]?.preview ?? (kind === 'logo' ? companyLogo(company) : kind === 'logo_dark' ? form.logoDarkUrl : form.faviconUrl) ?? '';
        if (!value) return '';
        try { return new URL(value, company ? `https://${company.hostname}` : window.location.origin).href; } catch { return ''; }
    };
    const setAsset = (kind, file) => {
        if (file.size > 2 * 1024 * 1024) { setError('A imagem deve ter até 2 MB.'); return; }
        const preview = URL.createObjectURL(file); urls.current.push(preview);
        setAssets(previous => ({ ...previous, [kind]: { file, preview } })); setError('');
    };
    const dataFields = [['hostname', 'Domínio', 'empresa.seudominio.com.br'], ['brandName', 'Nome fantasia', ''], ['legalName', 'Razão social', ''], ['companyDocument', 'CNPJ', '00.000.000/0000-00'], ['companyPhone', 'WhatsApp', ''], ['supportEmail', 'E-mail comercial', ''], ['companyAddress', 'Endereço completo', '']];
    const generatePassword = () => { const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'; const bytes = crypto.getRandomValues(new Uint8Array(18)); setAdmin({ ...admin, password: `Oy!${Array.from(bytes, number => alphabet[number % alphabet.length]).join('')}` }); };
    const copyAccess = async () => {
        try { await navigator.clipboard.writeText(`${form.brandName}\nAcesse: https://${form.hostname}/login\nE-mail: ${admin.email}\nSenha inicial: ${admin.password}`); setCopied(true); } catch { setError('Não foi possível copiar os dados de acesso.'); }
    };
    const submit = async event => {
        event.preventDefault(); setError('');
        if (!form.brandName.trim() || (!company && !form.legalName.trim()) || !form.hostname.trim() || !form.slug) { setTab(0); setError('Preencha nome fantasia, razão social, domínio e identificador.'); return; }
        if (!/^#[a-f0-9]{6}$/i.test(form.primaryColor) || !/^#[a-f0-9]{6}$/i.test(form.secondaryColor)) { setTab(1); setError('Informe cores no formato #RRGGBB.'); return; }
        if (Object.values(form.themeColors).some(color => !/^#[a-f0-9]{6}$/i.test(color))) { setTab(1); setError('Informe cores no formato #RRGGBB.'); return; }
        if (((!company || company.billing_configured) && form.monthlyAmount === '') || !Number.isFinite(Number(form.monthlyAmount)) || Number(form.monthlyAmount) < 0) { setTab(2); setError('Informe o valor total do período.'); return; }
        if (form.billing_cycle !== 'monthly' && !form.billing_start_period) { setTab(2); setError('Informe o mês da primeira cobrança do ciclo.'); return; }
        if (needsAdmin && (!admin.name || !admin.email || admin.password.length < 12)) { setTab(3); setError('Preencha o administrador e uma senha de pelo menos 12 caracteres.'); return; }
        const unchanged = company && form.fiscalMode === (company.profile.fiscalMode ?? 'auto');
        try { await onSave({ ...form, fiscalMode: unchanged ? undefined : form.fiscalMode, plan_id: planId, module_overrides: overrides, systemName: form.systemName || form.brandName, billing_configured: !(company && form.monthlyAmount === ''), monthly_cents: Math.round(Number(form.monthlyAmount) * 100), due_day: Number(form.due_day), grace_days: Number(form.grace_days), admin }, assets); } catch (err) { setError(err.message); }
    };
    const theme = Object.fromEntries(themeColorFields.map(field => [field.key, resolveThemeColors(form)[field.key] || field.default]));
    const previewPrimary = /^#[a-f0-9]{6}$/i.test(form.primaryColor) ? form.primaryColor : '#0056b3';
    const previewBackground = theme.sidebar;
    const updateColor = (key, value) => setForm(previous => ({ ...previous, themeColors: { ...previous.themeColors, ...(key === 'sidebar' ? sidebarPalette(value) : {}), [key]: value } }));
    const chooseSidebar = mode => setForm(previous => ({ ...previous, themeMode: mode, themeColors: { ...previous.themeColors,
        sidebar: mode === 'light' ? '#ffffff' : mode === 'brand' ? previous.primaryColor : '#0f172a',
        sidebarText: mode === 'light' ? '#475569' : contrastText(mode === 'brand' ? previous.primaryColor : '#0f172a'),
        sidebarActive: mode === 'light' ? '#eff6ff' : '#334155', sidebarActiveText: mode === 'light' ? previous.primaryColor : '#ffffff',
    } }));
    const previewLogo = contrastText(previewBackground) === '#ffffff' ? image('logo_dark') || image('logo') : image('logo');
    return <Drawer isOpen onClose={busy ? () => {} : onClose} title={company ? company.profile.brandName : 'Nova empresa'}>
        <form className="pa-company-form" onSubmit={submit}>
            <div role="tablist" aria-label="Configuração da empresa" className="pa-drawer-tabs">{tabs.map((label, index) => <button type="button" role="tab" id={`company-tab-${index}`} aria-controls={`company-panel-${index}`} aria-selected={tab === index} key={label} onClick={() => setTab(index)} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + 4) % 4; setTab(next); document.getElementById(`company-tab-${next}`)?.focus(); } }} tabIndex={tab === index ? 0 : -1}><span>{index + 1}</span>{label}</button>)}</div>
            {error && <div className="pa-error" role="alert">{error}</div>}
            <fieldset disabled={busy} className="pa-drawer-fields" role="tabpanel" id={`company-panel-${tab}`} aria-labelledby={`company-tab-${tab}`}>
                {tab === 0 && <><div className="pa-section-intro"><h3>Dados da empresa</h3><p>Essas informações identificam a empresa nos pedidos, orçamentos e documentos.</p></div><div className="pa-form-grid">
                    <FormField label="Identificador"><Input value={form.slug} disabled={Boolean(company)} maxLength={48} onChange={event => { slugTouched.current = true; update('slug', event.target.value); }} /></FormField>
                    <FiscalModeField value={form.fiscalMode} legacy={(company?.profile.fiscalMode ?? 'auto') === 'auto' && !!company} onChange={value => update('fiscalMode',value)} />
                    {dataFields.map(([key, label, placeholder]) => <FormField key={key} label={label}><Input type={key === 'supportEmail' ? 'email' : 'text'} value={form[key]} placeholder={placeholder} disabled={key === 'hostname' && Boolean(company)} maxLength={key === 'companyAddress' ? 500 : 200} onChange={event => {
                        const value = event.target.value;
                        if (key === 'brandName' && !slugTouched.current) setForm(previous => ({ ...previous, brandName: value, slug: value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) }));
                        else if (key === 'companyDocument') update(key, value.replace(/\D/g, '').slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2'));
                        else update(key, value);
                    }} /></FormField>)}
                </div></>}
                {tab === 1 && <><div className="pa-section-intro"><h3>Uma identidade para cada empresa</h3><p>Personalize a marca e confira a prévia antes de salvar.</p></div><div className="pa-brand-grid"><div className="pa-brand-controls">
                    {[['logo', 'Logo principal'], ['logo_dark', 'Logo para fundo escuro'], ['favicon', 'Favicon']].map(([kind, label]) => <AssetField key={kind} label={label} kind={kind} value={image(kind)} onFile={file => setAsset(kind, file)} onRemove={() => setAssets(previous => ({ ...previous, [kind]: { remove: true, preview: '' } }))} />)}
                    <FormField label="Nome do sistema"><Input value={form.systemName} maxLength={100} placeholder={form.brandName} onChange={event => update('systemName', event.target.value)} /></FormField>
                    <ColorPicker label="Cor principal" value={form.primaryColor} onChange={value => update('primaryColor', value)} /><ColorPicker label="Cor de destaque" value={form.secondaryColor} onChange={value => update('secondaryColor', value)} />
                    <FormField label="Estilo da sidebar"><Select value={form.themeMode} onChange={event => chooseSidebar(event.target.value)}><option value="dark">Sidebar escura</option><option value="brand">Sidebar colorida</option><option value="light">Claro clean</option></Select></FormField>
                    <div className="pa-theme-palette"><div className="pa-section-intro"><h3>Cores do sistema</h3><p>A cor de fundo da sidebar combina automaticamente texto, item ativo, linhas e rolagem. Depois, ajuste cada cor como preferir.</p></div>
                        {['Menu lateral', ...new Set(themeColorFields.filter(field => field.group !== 'Menu lateral').map(field => field.group))].map(group => <details key={group} className="pa-theme-group" open={group === 'Menu lateral'}><summary>{group}</summary>
                            <div className="pa-theme-group-fields">{themeColorFields.filter(field => field.group === group).map(field => <ColorPicker key={field.key} label={field.label} value={theme[field.key]} onChange={value => updateColor(field.key, value)} />)}</div>
                        </details>)}
                        <Button variant="outline" onClick={() => setForm(previous => ({ ...previous, themeColors: {}, themeMode: 'light' }))}>Restaurar cores padrão</Button>
                    </div>
                </div><aside className="pa-live-preview"><span className="pa-eyebrow">PRÉVIA AO VIVO</span>
                    <div className="platform-color-preview">
                        <span style={{ background: '#fff', color: luminance(previewPrimary) > 0.179 ? '#0f172a' : previewPrimary }}>Modo Claro</span>
                        <span style={{ background: '#0f172a', color: darkAccent(previewPrimary) }}>Modo Escuro</span>
                    </div>
                    <div className="pa-mini-app" aria-label="Prévia da identidade visual" style={{ background: theme.background, borderColor: theme.border, color: theme.text }}><div className="pa-mini-sidebar" style={{ background: previewBackground, color: theme.sidebarText, borderRight: `1px solid ${theme.sidebarBorder}` }}>{previewLogo ? <img src={previewLogo} alt="Logo na prévia" /> : <Building2 size={25} />}<strong>{form.systemName || form.brandName || 'Nome do sistema'}</strong><span style={{ background: theme.sidebarActive, color: theme.sidebarActiveText }}>Visão geral</span><div className="pa-mini-nav" style={{ borderColor: theme.sidebarBorder, '--preview-thumb': theme.sidebarScrollbar, '--preview-track': theme.sidebarScrollbarTrack }}>{['Pedidos', 'Produção', 'Entregas', 'Clientes', 'Orçamentos', 'Produtos', 'Financeiro'].map(label => <small key={label}>{label}</small>)}</div></div><div className="pa-mini-main"><div className="pa-mini-topbar" style={{ background: theme.header, borderColor: theme.border }} /><h4>Visão geral</h4><div className="pa-mini-lines">{[0, 1, 2].map(item => <i key={item} style={{ background: theme.surface, borderColor: theme.border }} />)}</div><span className="pa-mini-button" style={{ background: form.primaryColor, color: contrastText(form.primaryColor) }}>Novo pedido</span><div className="pa-mini-chart" style={{ background: theme.surface, borderColor: theme.border }}>{[25, 45, 30, 70, 55, 85].map((height, index) => <i key={index} style={{ height, background: form.secondaryColor }} />)}</div></div></div><p>A marca será aplicada ao sistema e aos documentos da empresa.</p></aside></div></>}
                {tab === 2 && <><div className="pa-section-intro"><h3>Plano e recursos</h3><p>Escolha o plano e ajuste as exceções apenas desta empresa.</p></div><FiscalModeField value={form.fiscalMode} legacy={(company?.profile.fiscalMode ?? 'auto') === 'auto' && !!company} onChange={value => update('fiscalMode',value)} /><FormField label="Plano da empresa"><Select value={planId ?? ''} onChange={event => choosePlan(event.target.value ? Number(event.target.value) : null)}><option value="">Sem plano — acesso atual completo</option>{plans.map(plan => <option value={plan.id} key={plan.id}>{plan.name}</option>)}</Select></FormField><p className="pa-muted">Sem plano, os recursos abaixo começam liberados. Notas fiscais têm permissão própria. As exceções abaixo prevalecem sobre o plano. O preço do plano preenche o valor ao escolher o plano ou mudar a periodicidade; você pode negociar um valor específico abaixo.</p><div className="pa-module-list">{catalog.map(module => { const inherited = selectedPlan ? selectedPlan.modules[module.id] === true : true; const enabled = overrides[module.id] ?? inherited; return <div className="pa-module-override" key={module.id}><div><strong>{module.name}</strong><small>{enabled ? 'Liberado' : 'Bloqueado'}{Object.hasOwn(overrides, module.id) ? ' · exceção desta empresa' : ' · segue o plano'}</small></div><Select aria-label={`Acesso: ${module.name}`} value={Object.hasOwn(overrides, module.id) ? String(overrides[module.id]) : 'inherit'} onChange={event => setOverrides(previous => { const next = { ...previous }; if (event.target.value === 'inherit') delete next[module.id]; else next[module.id] = event.target.value === 'true'; return next; })}><option value="inherit">Herdar ({inherited ? 'liberado' : 'bloqueado'})</option><option value="true">Liberar para esta empresa</option><option value="false">Bloquear para esta empresa</option></Select></div>; })}</div><div className="pa-section-intro"><h3>Periodicidade e valor</h3><p>Informe o valor total do período escolhido. Descontos podem ser definidos nesse valor.</p></div><div className="pa-form-grid"><FormField label="Periodicidade da cobrança"><Select value={form.billing_cycle} onChange={event => chooseCycle(event.target.value)}>{billingCycles.map(cycle => <option value={cycle.id} key={cycle.id}>{cycle.label}</option>)}</Select></FormField>{form.billing_cycle !== 'monthly' && <FormField label="Primeira cobrança do ciclo"><Input type="month" min="2020-01" max="2100-12" value={form.billing_start_period || ''} onChange={event => update('billing_start_period', event.target.value)} /></FormField>}<FormField label="Valor total do período (R$)"><Input type="number" min="0" max="1000000" step="0.01" value={form.monthlyAmount} onChange={event => update('monthlyAmount', event.target.value)} /></FormField><FormField label="Dia de vencimento"><Input type="number" min="1" max="28" value={form.due_day} onChange={event => update('due_day', event.target.value)} /></FormField><FormField label="Tolerância para alerta (dias)"><Input type="number" min="0" max="90" value={form.grace_days} onChange={event => update('grace_days', event.target.value)} /></FormField><FormField label="Situação da cobrança"><Select value={form.billing_status} onChange={event => update('billing_status', event.target.value)}><option value="active">Ativa</option><option value="exempt">Isenta</option><option value="trial">Período de teste</option><option value="cancelled">Cancelada</option></Select></FormField></div><FormField label="Observações internas"><textarea className="ds-field" rows={4} maxLength={2000} value={form.notes} onChange={event => update('notes', event.target.value)} /></FormField><p className="pa-muted">O bloqueio de acesso é uma ação manual. Os dias de tolerância ajudam a priorizar os alertas.</p></>}
                {tab === 3 && <><div className="pa-section-intro"><h3>Administrador da empresa</h3><p>{company?.provisioned ? 'Os usuários atuais e suas senhas serão preservados. Gerencie a equipe no sistema da empresa.' : 'Crie o primeiro acesso e copie os dados para entregar ao responsável.'}</p></div>{company?.provisioned ? <a className="ds-button ds-button--outline" href={`https://${company.hostname}/users`} target="_blank" rel="noreferrer">Gerenciar equipe no sistema</a> : <><FormField label="Nome do administrador"><Input value={admin.name} onChange={event => setAdmin({ ...admin, name: event.target.value })} autoComplete="off" /></FormField><FormField label="E-mail do administrador"><Input type="email" value={admin.email} onChange={event => setAdmin({ ...admin, email: event.target.value })} autoComplete="off" /></FormField><FormField label="Senha inicial"><Input type="password" minLength={12} maxLength={72} value={admin.password} onChange={event => setAdmin({ ...admin, password: event.target.value })} autoComplete="new-password" /></FormField><div className="pa-actions"><Button variant="outline" onClick={generatePassword}><WandSparkles size={16} />Gerar senha forte</Button><Button variant="outline" disabled={!admin.email || !admin.password || !form.hostname} onClick={copyAccess}><Copy size={16} />{copied ? 'Dados copiados' : 'Copiar dados de acesso'}</Button></div><p className="pa-muted">O acesso estará disponível após salvar a empresa e configurar seu domínio.</p></>}</>}
            </fieldset>
            <footer className="pa-drawer-footer"><span>{company ? 'Alterações aplicadas ao salvar' : 'Novo ambiente com dados separados'}</span><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" busy={busy}>{busy ? 'Salvando…' : company ? (company.provisioned ? 'Salvar alterações' : 'Retomar criação') : 'Criar empresa'}</Button></footer>
        </form>
    </Drawer>;
}
