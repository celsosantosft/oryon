import React, { useRef, useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Navigate, useSearchParams } from 'react-router-dom';
import { appConfig } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { Icons } from '../components/Icons';
import { formatMoney as currency } from '../utils/format';
import { Button, Card, ConfirmDialog, MobileHeaderAction, DataTable, EmptyState, FormField, Input, KpiCard, Modal, PageHeader, Pagination, ProgressBar, SectionHeader, Select, Skeleton, StatusBadge, Tabs, Toast } from '../components/oryon/ui';
import './Fiscal.css';

const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const blankAddress = () => ({ logradouro: '', numero: '', bairro: '', municipio: '', codigoMunicipio: '', uf: '', cep: '' });
const blankItem = () => ({ codigo: '', descricao: '', ncm: '', cfop: '', unidade: 'UN', quantidade: '', valorUnitario: '', origem: '', csosn: '', pisCst: '', cofinsCst: '' });
const statuses = {
    rejected: ['Rejeitada', 'danger'], corrected: ['Rejeitada · correção criada', 'neutral'],
    preparing: ['Preparando envio', 'info'], cancelling: ['Cancelamento em andamento', 'warning'],
    retired: ['Encerrada sem envio', 'neutral'],
    draft: ['Rascunho', 'neutral'], processing: ['Em envio', 'info'], authorized: ['Autorizada', 'success'],
    review: ['Conferir autorização', 'warning'], blocked: ['Emissão bloqueada', 'danger'], cancelled: ['Cancelada', 'neutral']
};
function DocumentNumber({ doc }) {
    if (doc.status === 'draft') return <strong>Rascunho {doc.id}</strong>;
    if (doc.type === 'nfse') return <>
        <strong>{doc.number ? `NFS-e ${doc.number}` : 'NFS-e sem número confirmado'}</strong>
        {doc.dps_number && <small>DPS {doc.dps_number} / série {doc.dps_serie}</small>}
    </>;
    return <strong>{doc.number ? `${doc.number} / série ${doc.serie}` : 'Sem número reservado'}</strong>;
}
const errorText = error => error.response?.data?.message || 'Não foi possível conectar ao módulo fiscal. Tente novamente.';
const certificateLabels = {
    missing: ['Aguardando instalação', 'warning'],
    unknown: ['Validade desconhecida', 'warning'],
    expired: ['Vencido', 'danger'],
    expiring: ['Próximo do vencimento', 'warning'],
    valid: ['Válido', 'success']
};
const certificateUsable = cert => ['valid', 'expiring'].includes(cert?.status);
const fiscalDate = value => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });

function Field({ label, value, onChange, className, ...props }) {
    return <FormField label={label} className={className}><Input {...props} value={value ?? ''} onChange={event => onChange(event.target.value)} /></FormField>;
}
function Choice({ label, value, onChange, options, ...props }) {
    return <FormField label={label}><Select {...props} aria-label={label} value={value ?? ''} onChange={event => onChange(event.target.value)}>
        <option value="">Selecione</option>{options.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
    </Select></FormField>;
}
function AddressFields({ value, onChange }) {
    const set = (key, next) => onChange({ ...value, [key]: next });
    return <div className="fiscal-grid fiscal-address-grid">
        <Field label="CEP" required inputMode="numeric" maxLength={9} placeholder="00000-000" value={value.cep} onChange={v => set('cep', v)} />
        <Field label="Logradouro" className="fiscal-field-wide" required value={value.logradouro} onChange={v => set('logradouro', v)} />
        <Field label="Número" required value={value.numero} onChange={v => set('numero', v)} />
        <Field label="Bairro" required value={value.bairro} onChange={v => set('bairro', v)} />
        <Field label="Cidade" required value={value.municipio} onChange={v => set('municipio', v)} />
        <Choice label="UF" required value={value.uf} onChange={v => set('uf', v)} options={UFS.map(uf => [uf, uf])} />
        <Field label="Código IBGE do município" required inputMode="numeric" pattern="[0-9]{7}" value={value.codigoMunicipio} onChange={v => set('codigoMunicipio', v)} />
    </div>;
}

function ProductionStatus({ data }) {
    const active = data.settings?.ambiente === 'producao';
    const types = data.production_types || [];
    let message;
    if (!data.production_enabled) message = 'Acesso limitado à homologação. A liberação de produção é feita pelo proprietário do Tudo no Verde.';
    else if (data.production_cnpj_mismatch) message = 'O CNPJ fiscal diverge do cadastro no painel. Confira o emitente antes de usar produção.';
    else if (!types.length) message = 'Produção liberada pelo proprietário. Para selecionar esse ambiente, obtenha uma autorização em homologação com o CNPJ e município do emitente.';
    else message = 'Produção disponível para ' + types.map(t => t === 'nfe' ? 'NF-e' : 'NFS-e').join(' e ') + '.'
        + (types.length === 1 ? ' Para o outro tipo, obtenha uma autorização em homologação.' : '')
        + (active ? '' : ' Para emitir notas reais, selecione Produção na configuração e salve.');
    return <p className="fiscal-muted">{message} {active && !types.length && 'Volte à configuração e salve o ambiente de homologação.'}</p>;
}

function FiscalSettings({ data, request, onSaved }) {
    const [form, setForm] = useState(data.settings ? { ...data.settings, ambiente:data.production_types?.length ? data.settings.ambiente : 'homologacao' } : { cnpj: '', razaoSocial: '', inscricaoEstadual: '', inscricaoMunicipal: '',
        regimeTributario: '', optanteSimplesNacional: '', endereco: blankAddress(), nfeSerie: 1, nfseSerie: 1,
        nfeNextNumber: 1, nfseNextNumber: 1, ambiente: 'homologacao' });
    const [file, setFile] = useState(null);
    const [password, setPassword] = useState('');
    const [passwordVisible, setPasswordVisible] = useState(false);
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState(null);
    const [connectionNotice, setConnectionNotice] = useState(null);
    const firstSetup = useRef(!data.settings);
    useEffect(() => {
        if (firstSetup.current && data.settings) {
            firstSetup.current = false;
            document.getElementById('fiscal-certificate')?.focus();
        }
    }, [data.settings]);
    const cert = data.certificate;
    const [certificateLabel, certificateTone] = certificateLabels[cert?.status] || certificateLabels.unknown;
    const completed = (data.settings ? 2 : 0) + (certificateUsable(cert) ? 1 : 0);
    const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
    const save = async event => {
        event.preventDefault(); setBusy(true); setNotice(null);
        try { const result = await request('put', '/settings', form); onSaved(result); setForm(result.settings); setConnectionNotice(null); setNotice({ text: 'Configuração fiscal salva.', tone: 'success' }); }
        catch (error) { setNotice({ text: errorText(error), tone: 'danger' }); }
        finally { setBusy(false); }
    };
    const installCertificate = async event => {
        event.preventDefault(); setBusy(true); setNotice(null);
        try {
            if (!file?.size || !/\.(pfx|p12)$/i.test(file.name) || file.size > 48 * 1024) { setNotice({ text: 'Selecione um arquivo A1 .pfx ou .p12 de até 48 KB.', tone: 'danger' }); return; }
            const bytes = new Uint8Array(await file.arrayBuffer());
            const result = await request('post', '/certificate', { pfx_base64: btoa(String.fromCharCode(...bytes)), password });
            setPassword(''); setPasswordVisible(false); setFile(null); event.target.reset(); onSaved(result); setConnectionNotice(null);
            setNotice({ text: 'Certificado validado e armazenado com criptografia.', tone: 'success' });
        } catch (error) { setNotice({ text: errorText(error), tone: 'danger' }); }
        finally { setBusy(false); }
    };
    const testConnection = async type => {
        setBusy(true); setConnectionNotice(null);
        try {
            const result = await request('post', '/connection-test', { type });
            const label = type === 'nfe' ? 'SEFAZ' : 'Portal técnico da SEFIN Nacional';
            const status = result.ok ? 'respondeu ao teste' : 'retornou uma resposta sem confirmação de disponibilidade';
            setConnectionNotice({ text: `${label} ${status}${result.code ? ` (código ${result.code})` : ''}.`, tone: result.ok ? 'success' : 'warning' });
        } catch (error) { setConnectionNotice({ text: errorText(error), tone: 'danger' }); }
        finally { setBusy(false); }
    };
    return <div className="fiscal-stack">
        {notice && <Toast tone={notice.tone}>{notice.text}</Toast>}
        {data.settings && <Card as="section" aria-label="Prontidão fiscal">
            <SectionHeader title="Configuração inicial" description={`${completed} de 3 etapas concluídas. O credenciamento é confirmado em homologação.`} />
            <ProgressBar value={completed / 3 * 100} label="Progresso da configuração fiscal" />
            <ul>
                {Object.entries(data.readiness || {}).map(([type, info]) => <li key={type}>
                    <strong>{type === 'nfe' ? 'NF-e' : 'NFS-e'}</strong>{' — '}
                    {info.issues.length ? info.issues.join(' ') : certificateUsable(cert) ? 'Configuração local pronta.' : 'Instale um certificado válido.'}
                    {info.nextNumber != null && info.nextNumber <= 999999999 && ` Próximo número previsto: ${info.nextNumber}.`}
                </li>)}
            </ul>
        </Card>}
        {data.settings && <nav className="fiscal-setup-nav" aria-label="Etapas da configuração fiscal">
            {[
                { id: 'fiscal-company', title: 'Dados da empresa', status: 'Dados salvos', icon: Icons.Client },
                { id: 'fiscal-numbering', title: 'Ambiente e numeração', status: 'Configuração salva', icon: Icons.Settings },
                { id: 'fiscal-certificate', title: 'Certificado digital A1', status: certificateLabel, icon: Icons.ShieldCheck },
            ].map(({ id, title, status, icon }) => <a key={id} href={`#${id}`} className="fiscal-setup-link">
                <span className="fiscal-setup-icon" aria-hidden="true">{React.createElement(icon)}</span>
                <span><strong>{title}</strong><small>{status}</small></span>
            </a>)}
        </nav>}
        <div className={data.settings ? 'fiscal-settings-layout' : 'fiscal-setup-form'}>
            <form onSubmit={save} className="fiscal-stack fiscal-settings-form" aria-label={data.settings ? "Dados e numeração fiscal" : "Dados fiscais da empresa"}>
                <Card as="section" id="fiscal-company" tabIndex={-1} className="fiscal-card fiscal-settings-card">
                    <div className="fiscal-card-heading">
                        <span className="ds-page-icon" aria-hidden="true"><Icons.Client /></span>
                        <SectionHeader title="Empresa emitente" description="Use os dados e o enquadramento confirmados pelo contador." />
                    </div>
                    <div className="fiscal-grid fiscal-company-grid">
                        <Field label="CNPJ" required inputMode="numeric" placeholder="00.000.000/0000-00" value={form.cnpj} onChange={v => set('cnpj', v)} />
                        <Field label="Razão social" required value={form.razaoSocial} onChange={v => set('razaoSocial', v)} />
                        <Field label="Inscrição estadual (NF-e)" value={form.inscricaoEstadual} onChange={v => set('inscricaoEstadual', v)} />
                        <Field label="Inscrição municipal (NFS-e)" value={form.inscricaoMunicipal} onChange={v => set('inscricaoMunicipal', v)} />
                        <Choice label="Regime tributário da NF-e" required value={form.regimeTributario} onChange={v => set('regimeTributario', v)} options={[[1,'Simples Nacional'],[2,'Simples — excesso de sublimite'],[3,'Regime normal'],[4,'MEI']]} />
                        <Choice label="Simples Nacional na NFS-e" required value={form.optanteSimplesNacional} onChange={v => set('optanteSimplesNacional', v)} options={[[1,'Não optante'],[2,'MEI'],[3,'ME/EPP optante']]} />
                    </div>
                    <fieldset className="fiscal-section"><legend>Endereço fiscal</legend>
                        <AddressFields value={form.endereco} onChange={v => set('endereco', v)} />
                    </fieldset>
                    {!data.settings && <div className="fiscal-settings-footer">
                        <Button type="submit" busy={busy} busyLabel="Salvando…">Salvar configuração</Button>
                    </div>}
                </Card>
                {data.settings && <Card as="section" id="fiscal-numbering" tabIndex={-1} className="fiscal-card fiscal-settings-card">
                    <div className="fiscal-card-heading">
                        <span className="ds-page-icon" aria-hidden="true"><Icons.Settings /></span>
                        <SectionHeader title="Ambiente e numeração" description="Confirme série e próxima numeração com o contador, inclusive as notas emitidas em outro sistema." />
                    </div>
                    <Choice label="Ambiente de emissão" required value={form.ambiente} onChange={v => set('ambiente', v)} options={data.production_types?.length ? [['homologacao','Homologação — sem valor fiscal'],['producao','Produção — documento fiscal real']] : [['homologacao','Homologação — sem valor fiscal']]} />
                    <div className="fiscal-numbering-grid">
                        <fieldset className="fiscal-number-group"><legend>NF-e · Produtos</legend>
                            <div className="fiscal-grid">
                                <Field label="Série da NF-e" required type="number" min="0" max="889" value={form.nfeSerie} onChange={v => set('nfeSerie', v)} />
                                <Field label="Próximo número da NF-e" required type="number" min="1" max="999999999" value={form.nfeNextNumber} onChange={v => set('nfeNextNumber', v)} />
                            </div>
                        </fieldset>
                        <fieldset className="fiscal-number-group"><legend>DPS / NFS-e · Serviços</legend>
                            <div className="fiscal-grid">
                                <Field label="Série da DPS (serviços)" required type="number" min="1" max="49999" value={form.nfseSerie} onChange={v => set('nfseSerie', v)} />
                                <Field label="Próximo número da DPS" required type="number" min="1" max="999999999" value={form.nfseNextNumber} onChange={v => set('nfseNextNumber', v)} />
                            </div>
                        </fieldset>
                    </div>
                    <div className="fiscal-settings-footer">
                        <p className="fiscal-muted">Números já reservados pelo Oryon não são reutilizados.</p>
                        <Button type="submit" disabled={busy}>{'Salvar configuração'}</Button>
                    </div>
                </Card>}
            </form>
            {data.settings && <Card as="form" id="fiscal-certificate" tabIndex={-1} onSubmit={installCertificate} className="fiscal-card fiscal-settings-card fiscal-certificate" aria-label="Instalação do certificado digital A1">
                <div className="fiscal-card-heading">
                    <span className="ds-page-icon" aria-hidden="true"><Icons.ShieldCheck /></span>
                    <SectionHeader title="Certificado digital A1" />
                </div>
                <div className="fiscal-certificate-status">
                    <StatusBadge tone={certificateTone}>{certificateLabel}</StatusBadge>
                    <p className="fiscal-muted">{data.certificate_configured
                        ? (cert?.expiresAt ? `Vencimento em ${fiscalDate(cert.expiresAt)}.` : 'Validade não informada.')
                        : 'Instale o certificado A1 do mesmo CNPJ da empresa.'}</p>
                </div>
                <FormField label={data.certificate_configured ? 'Substituir arquivo .pfx ou .p12' : 'Arquivo .pfx ou .p12'} className="fiscal-file-picker">
                    <span className="fiscal-upload-icon" aria-hidden="true"><Icons.ArrowUp /></span>
                    <strong className="fiscal-file-name">{file ? file.name : 'Selecionar certificado'}</strong>
                    <Input className="fiscal-file-input" type="file" accept=".pfx,.p12" required aria-label="Arquivo do certificado A1" aria-describedby="fiscal-certificate-help" onChange={event => setFile(event.target.files[0])} />
                    <span id="fiscal-certificate-help" className="fiscal-muted">.pfx ou .p12 · Até 48 KB</span>
                </FormField>
                <div className="fiscal-password-row">
                    <Field label="Senha do certificado" type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={setPassword} />
                    <Button variant="ghost" aria-label={passwordVisible ? 'Ocultar senha do certificado' : 'Mostrar senha do certificado'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible(!passwordVisible)}>{passwordVisible ? 'Ocultar' : 'Mostrar'}</Button>
                </div>
                <p className="fiscal-muted">Arquivo e senha ficam criptografados no servidor e não são devolvidos ao navegador.</p>
                <Button type="submit" disabled={!data.settings || busy}>{data.certificate_configured ? 'Validar e substituir certificado' : 'Validar e instalar certificado'}</Button>
                {data.certificate_history?.length > 0 && <details>
                    <summary>Últimas instalações</summary>
                    <ul>{data.certificate_history.map((entry, index) => <li key={index}>
                        {fiscalDate(entry.installed_at.replace(' ', 'T') + 'Z')} · Validade até {fiscalDate(entry.expires_at)}
                    </li>)}</ul>
                </details>}
                <SectionHeader title="Teste de conexão" description="Consulta de status da NF-e e acesso ao portal técnico da NFS-e. O teste não emite documentos." />
                <div className="ds-actions">
                    <Button type="button" variant="outline" disabled={busy || !certificateUsable(cert)} onClick={() => testConnection('nfe')}>Testar NF-e</Button>
                    <Button type="button" variant="outline" disabled={busy || !certificateUsable(cert)} onClick={() => testConnection('nfse')}>Testar NFS-e</Button>
                </div>
                {connectionNotice && <Toast tone={connectionNotice.tone}>{connectionNotice.text}</Toast>}
            </Card>}
        </div>
    </div>;
}

function TaxFields({ type, entry, change }) {
    return type === 'nfse' ? <>
                <Field label="Código nacional do serviço (6 dígitos)" required inputMode="numeric" pattern="[0-9]{6}" value={entry.codigoTributacaoNacional} onChange={v => change('codigoTributacaoNacional', v)} />
                <Field label="IBGE do município da prestação" required inputMode="numeric" pattern="[0-9]{7}" value={entry.codigoMunicipioPrestacao} onChange={v => change('codigoMunicipioPrestacao', v)} />
                <Field label="Total de tributos do Simples (%)" required type="number" min="0" max="100" step="0.01" value={entry.percentualTributos} onChange={v => change('percentualTributos', v)} />
    </> : <>
        <Field label="NCM (8 dígitos)" required inputMode="numeric" pattern="[0-9]{8}" value={entry.ncm} onChange={v => change('ncm', v)} />
        <Field label="CFOP" required inputMode="numeric" pattern="[56][0-9]{3}" value={entry.cfop} onChange={v => change('cfop', v)} />
        <Field label="Unidade" required maxLength={6} value={entry.unidade} onChange={v => change('unidade', v)} />
        <Choice label="Origem da mercadoria" required value={entry.origem} onChange={v => change('origem', v)} options={[[0,'0 — Nacional'],[1,'1 — Estrangeira, importação direta'],[2,'2 — Estrangeira, adquirida no país'],[3,'3 — Nacional, importação acima de 40%'],[4,'4 — Nacional, processo produtivo básico'],[5,'5 — Nacional, importação até 40%'],[6,'6 — Importação direta, sem similar'],[7,'7 — Adquirida no país, sem similar'],[8,'8 — Nacional, importação acima de 70%']]} />
        <Choice label="CSOSN do ICMS" required value={entry.csosn} onChange={v => change('csosn', v)} options={[[102,'102 — Sem permissão de crédito'],[103,'103 — Isenção por faixa de receita'],[300,'300 — Imune'],[400,'400 — Não tributada pelo Simples']]} />
        {['pisCst','cofinsCst'].map(key => <Choice key={key} label={`CST ${key === 'pisCst' ? 'PIS' : 'COFINS'}`} required value={entry[key]} onChange={v => change(key, v)} options={[[ '04','04 — Monofásica, revenda a alíquota zero'],['06','06 — Alíquota zero'],['07','07 — Isenta'],['08','08 — Sem incidência'],['09','09 — Suspensão']]} />)}
    </>;
}

function useProfiles(request, cnpj) {
    const [profiles, setProfiles] = useState(null);
    const [error, setError] = useState('');
    useEffect(() => {
        const controller = new AbortController();
        request('get', '/profiles', undefined, { signal: controller.signal }).then(setProfiles)
            .catch(e => { if (!controller.signal.aborted) setError(errorText(e)); });
        return () => controller.abort();
    }, [request, cnpj]);
    return { profiles, setProfiles, error, setError };
}

function ProfileManager({ request, cnpj }) {
    const { profiles, setProfiles, error, setError } = useProfiles(request, cnpj);
    const [form, edit] = useState(null);
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    async function save(event) {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true;
        setBusy(true); setError('');
        try {
            setProfiles(await request(form.id ? 'put' : 'post', form.id ? '/profiles/' + form.id : '/profiles', { ...form, cnpj }));
            edit(null);
        } catch (e) { setError(errorText(e)); }
        finally { lock.current = false; setBusy(false); }
    }
    return <Card className="fiscal-card">
        <SectionHeader title="Perfis tributários" description="Cadastre os códigos confirmados pela contabilidade. Cada aplicação copia os campos para o rascunho. Alterações posteriores preservam as notas existentes." />
        {error && <Toast tone="danger">{error}</Toast>}
        {form ? <form className="fiscal-stack" onSubmit={save}>
            <div className="fiscal-grid">
                <Field label="Nome do perfil" required maxLength={80} value={form.name} onChange={name => edit({ ...form, name })} />
                <Choice label="Tipo de nota" required disabled={!!form.id} options={noteOptions} value={form.type} onChange={type => edit({ ...form, type, fields: {} })} />
                <Choice label="Disponibilidade" required value={form.active ? 'yes' : 'no'} options={[['yes','Ativo'],['no','Arquivado']]} onChange={v => edit({ ...form, active: v === 'yes' })} />
                {form.type && <TaxFields type={form.type} entry={form.fields} change={(key, v) => edit({ ...form, fields: { ...form.fields, [key]: v } })} />}
            </div>
            <div className="fiscal-actions"><Button type="submit" busy={busy} busyLabel="Salvando…">Salvar perfil</Button><Button variant="ghost" disabled={busy} onClick={() => edit(null)}>Voltar</Button></div>
        </form> : profiles ? <>
            {!profiles.length && <p className="fiscal-muted">Nenhum perfil cadastrado. Você também pode informar os códigos diretamente no rascunho.</p>}
            {profiles.map(p => <div key={p.id} className="fiscal-total"><span>{p.name} · {p.type === 'nfe' ? 'NF-e' : 'NFS-e'} · {p.active ? 'Ativo' : 'Arquivado'}</span>
                <Button variant="outline" onClick={() => edit(p)} aria-label={'Editar ' + p.name}>Editar</Button></div>)}
            <div><Button variant="outline" onClick={() => edit({ name: '', type: '', active: true, fields: {} })}>Novo perfil</Button></div>
        </> : !error && <Skeleton label="Carregando perfis" />}
    </Card>;
}

const noteOptions = [['nfe','Produtos · NF-e'],['nfse','Serviços · NFS-e']];
function ApplyProfile({ profiles, apply }) {
    if (!profiles.length) return null;
    return <Choice label="Copiar dados tributários de um perfil" value="" options={profiles.map(p => [p.id,p.name])}
        onChange={id => { if (id) apply(profiles.find(p => String(p.id) === id).fields); }} />;
}

function DraftForm({ type, request, onSaved, onClose, correction, sourceOrder, issuer }) {
    const { profiles, error: profileError } = useProfiles(request);
    const available = (profiles || []).filter(p => p.active && p.type === type);
    const [form, setForm] = useState(() => ({ type, issuerCnpj:issuer.cnpj, environment:issuer.ambiente, request_key: crypto.randomUUID(), orderId: '', description: '',
        recipient: { nome: '', document: '', endereco: blankAddress() }, items: [blankItem()], payment: '', presence: '',
        service: { codigoTributacaoNacional: '', codigoMunicipioPrestacao: '', valor: '', percentualTributos: '' },
        ...correction?.form }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const saving = useRef(false);
    const [orders, setOrders] = useState([]);
    const [search, setSearch] = useState('');
    const [selected, select] = useState(sourceOrder || '');
    const [order, showOrder] = useState(null);
    const [importing, setImporting] = useState(Boolean(sourceOrder));
    useEffect(() => {
        if (correction || sourceOrder) return;
        const controller = new AbortController();
        const timer = setTimeout(() => {
            request('get', '/orders', undefined, { signal: controller.signal, params: { q: search } })
                .then(result => setOrders(result.orders)).catch(e => { if (!controller.signal.aborted) setError(errorText(e)); });
        }, 250);
        return () => { clearTimeout(timer); controller.abort(); };
    }, [request, correction, search, sourceOrder]);
    useEffect(() => {
        if (!selected) return;
        const controller = new AbortController();
        request('get', '/orders/' + selected, undefined, { signal: controller.signal }).then(data => {
            if (controller.signal.aborted) return;
            showOrder(data);
            setForm(old => ({ ...old, orderId: data.id, orderFingerprint: data.fingerprint,
                recipient: { nome: data.name, document: data.document, endereco: blankAddress() },
                items: data.items.map(line => ({ ...blankItem(), ...line })),
                service: { ...old.service, valor: data.total } }));
        }).catch(e => { if (!controller.signal.aborted) setError(errorText(e)); })
            .finally(() => { if (!controller.signal.aborted) setImporting(false); });
        return () => controller.abort();
    }, [request, selected]);
    const set = (key, value) => setForm(old => ({ ...old, [key]: value }));
    const recipient = (key, value) => setForm(old => ({ ...old, recipient: { ...old.recipient, [key]: value } }));
    const item = (index, key, value) => setForm(old => ({ ...old, items: old.items.map((entry, i) => i === index ? { ...entry, [key]: value } : entry) }));
    const save = async event => {
        event.preventDefault();
        if (saving.current || (selected && (!order || (type === 'nfe' && Number(order.discount) > 0)))) return;
        setBusy(true); setError('');
        saving.current = true;
        try {
            if (correction?.editing) await request('put', '/documents/' + correction.id, { ...form, revision: correction.revision });
            else await request('post', correction ? `/documents/${correction.id}/correction` : '/documents', form);
            onSaved();
        }
        catch (e) { setError(errorText(e)); }
        finally { saving.current = false; setBusy(false); }
    };
    return <form onSubmit={save} className="fiscal-stack">
        {error && <Toast tone="danger">{error}</Toast>}
        {profileError && <Toast tone="danger">{profileError}</Toast>}
        <p className="fiscal-muted">Salvar o rascunho não transmite a nota. Revise os dados antes de confirmar a emissão no histórico.</p>
        {correction?.editing ? <p className="fiscal-muted">Editando rascunho #{correction.id}{form.orderId ? ' · Pedido vinculado' : ''}</p> : correction ? <Card>
            <strong>Rejeição da tentativa #{correction.id}</strong>
            <p>{correction.message}</p>
            <p>Revise os dados antes de salvar. A tentativa anterior ficará no histórico. A próxima emissão usará outra numeração.</p>
            {form.orderId && <small>O vínculo com o pedido será mantido.</small>}
        </Card> : selected ? order ? <Card className="fiscal-card">
            <strong>{order.code} · {order.name} · {currency(order.total)}</strong>
            <p className="fiscal-muted">Confira os itens e complete os dados fiscais. O vínculo será mantido ao salvar.</p>
            {Number(order.discount) > 0 && type === 'nfe' && <Toast tone="warning">O pedido tem desconto. A emissão com desconto ainda não está disponível.</Toast>}
        </Card> : importing ? <Skeleton label="Importando pedido" /> : <p>Feche o rascunho e confira o pedido antes de tentar novamente.</p> : <>
            <Field label="Buscar pedido por código ou cliente (opcional)" value={search} onChange={setSearch} />
            <p className="fiscal-muted">Selecionar um pedido substitui o destinatário, os produtos e o valor do serviço pelos dados do pedido.</p>
            <Choice label="Importar pedido (até 100 resultados)" value="" onChange={v => {
                if (v) { setImporting(true); select(v); setError(''); }
            }} options={orders.map(entry => [entry.id, `${entry.tracking_code} · ${entry.client_name} · ${currency(entry.total_price)}`])} />
        </>}
        <fieldset className="fiscal-stack fiscal-body" disabled={busy || (!!selected && !order)}>
        <fieldset className="fiscal-section"><legend>Destinatário</legend>
        <div className="fiscal-grid">
            <Field label="Nome ou razão social" required value={form.recipient.nome} onChange={v => recipient('nome', v)} />
            <Field label="CPF ou CNPJ" required inputMode="numeric" value={form.recipient.document} onChange={v => recipient('document', v)} />
        </div>
        <AddressFields value={form.recipient.endereco} onChange={v => recipient('endereco', v)} />
        </fieldset>
        <Field label={type === 'nfe' ? 'Natureza da operação' : 'Descrição do serviço'} required maxLength={type === 'nfe' ? 60 : 1000} value={form.description} onChange={v => set('description', v)} />
        {type === 'nfe' ? <>
            <p className="fiscal-muted">Escopo inicial: vendas nacionais a consumidor final, Simples Nacional, sem frete, descontos ou tributos destacados. Informe a classificação validada pelo contador.</p>
            {form.items.map((entry, index) => <fieldset key={index} className="fiscal-item"><legend>Produto {index + 1}</legend>
                <ApplyProfile profiles={available} apply={fields => set('items', form.items.map((row, i) => i === index ? { ...row, ...fields } : row))} />
                <div className="fiscal-grid">
                    {[['codigo','Código'],['descricao','Descrição']].map(([key,label]) => <Field key={key} label={label} required value={entry[key]} onChange={v => item(index, key, v)} />)}
                    <Field label="Quantidade" required type="number" min="0.0001" step="0.0001" value={entry.quantidade} onChange={v => item(index, 'quantidade', v)} />
                    <Field label="Valor unitário (R$)" required type="number" min="0.01" step="0.01" value={entry.valorUnitario} onChange={v => item(index, 'valorUnitario', v)} />
                    <TaxFields type={type} entry={entry} change={(key,v) => item(index,key,v)} />
                </div>
                {form.items.length > 1 && <Button variant="ghost" onClick={() => set('items', form.items.filter((_, i) => i !== index))}>Remover produto {index + 1}</Button>}
            </fieldset>)}
            <Button variant="outline" disabled={form.items.length >= 100} onClick={() => set('items', [...form.items, blankItem()])}>Adicionar produto</Button>
            <div className="fiscal-grid">
                <Choice label="Forma de pagamento" required value={form.payment} onChange={v => set('payment', v)} options={[[ '01','Dinheiro'],['02','Cheque'],['03','Cartão de crédito'],['04','Cartão de débito'],['05','Crédito loja'],['15','Boleto'],['16','Depósito bancário'],['17','Pix'],['18','Transferência bancária']]} />
                <Choice label="Presença do comprador" required value={form.presence} onChange={v => set('presence', v)} options={[[1,'Presencial'],[2,'Internet'],[3,'Teleatendimento'],[4,'Entrega em domicílio'],[9,'Não presencial — outros']]} />
            </div>
            <div className="fiscal-total"><span>Total dos produtos</span><strong>{currency(form.items.reduce((sum, entry) => sum + Math.round(Number(entry.quantidade || 0) * Number(entry.valorUnitario || 0) * 100) / 100, 0))}</strong></div>
        </> : <>
            <p className="fiscal-muted">Padrão nacional, ME/EPP optante pelo Simples, serviço tributável sem retenção de ISS. Confirme se o município atende este fluxo.</p>
            <ApplyProfile profiles={available} apply={fields => set('service', { ...form.service, ...fields })} />
            <div className="fiscal-grid">
                <TaxFields type={type} entry={form.service} change={(key,v) => set('service', { ...form.service, [key]: v })} />
                <Field label="Valor do serviço (R$)" required type="number" min="0.01" step="0.01" value={form.service.valor} onChange={v => set('service', { ...form.service, valor: v })} />
            </div>
        </>}
        </fieldset>
        <div className="ds-actions fiscal-form-actions"><Button variant="secondary" disabled={busy} onClick={onClose}>Voltar</Button><Button type="submit" disabled={!!selected && (!order || (type === 'nfe' && Number(order.discount) > 0))} busy={busy}>{busy ? 'Salvando…' : 'Salvar rascunho'}</Button></div>
    </form>;
}

function Review({ doc }) {
    const { form, issuer } = doc;
    const { endereco: address } = form.recipient;
    return <div className="fiscal-stack fiscal-review">
        <strong>{doc.environment === 'producao' ? 'Produção' : 'Homologação'} · {doc.type === 'nfe' ? 'NF-e' : 'NFS-e'}</strong>
        <div>Emitente · {issuer.razaoSocial} · {issuer.cnpj}</div>
        <div>Destinatário · {form.recipient.nome} · {form.recipient.document}<br />
            {address.logradouro}, {address.numero} · {address.bairro} · {address.municipio}/{address.uf} · CEP {address.cep} · IBGE {address.codigoMunicipio}</div>
        <div>{form.description}</div>
        {form.items ? <>
            {form.items.map((item,i) => <div key={i} className="fiscal-item">
                <strong>{item.codigo} · {item.descricao}</strong>
                <div>{item.quantidade} {item.unidade} × {currency(item.valorUnitario)}</div>
                <div className="fiscal-muted">NCM {item.ncm} · CFOP {item.cfop} · Origem {item.origem} · CSOSN {item.csosn} · PIS {item.pisCst} · COFINS {item.cofinsCst}</div>
            </div>)}
            <div>Pagamento {form.payment} · Presença {form.presence}</div>
        </> : <div>Serviço {form.service.codigoTributacaoNacional} · IBGE {form.service.codigoMunicipioPrestacao} · Tributos {form.service.percentualTributos}%</div>}
        <div className="fiscal-total">Total <strong>{currency(doc.total)}</strong></div>
    </div>;
}

const eventTitles = { consult: 'Consulta realizada', consult_pending: 'Consulta pendente', cancel: 'Solicitação de cancelamento', retired: 'Encerramento manual' };
const timestamp = value => new Date(value.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Fortaleza' });
function Timeline({ doc }) {
    return <div className="fiscal-stack">
        <SectionHeader title="Histórico de eventos" description="Horário de Fortaleza. Registros antigos podem ter histórico parcial." />
        <div>Rascunho criado em {timestamp(doc.created_at)}</div>
        {doc.order_id && <div>Pedido {doc.order_code || '#' + doc.order_id}</div>}
        {doc.correction_of && <div>Corrige a tentativa #{doc.correction_of}</div>}
        {doc.corrected_by && <div>Correção registrada em #{doc.corrected_by}</div>}
        {doc.events.map((event,index) => <div key={index} className="fiscal-item">
            <strong>{eventTitles[event.kind] || statuses[event.kind.split(':')[1]]?.[0] || 'Evento registrado'}</strong>
            <div className="fiscal-muted">{timestamp(event.created_at)}{event.created_by && ' · Usuário #' + event.created_by}</div>
            {event.reason && <div>{event.reason}</div>}
            {event.result_code && <div>Retorno · {event.result_code}</div>}
            {event.protocol && <div>Protocolo do evento · {event.protocol}</div>}
        </div>)}
        <div><DocumentNumber doc={doc} /> · {statuses[doc.status]?.[0]}</div>
        {doc.message && <div>{doc.message}</div>}
        {doc.protocol && <div>Protocolo da nota · {doc.protocol}</div>}
        {doc.access_key && <div className="fiscal-key">{doc.access_key}</div>}
        {['review','processing','cancelling'].includes(doc.status) && <Toast tone="warning">Consulte a mesma nota antes de tentar outra operação.</Toast>}
    </div>;
}

function saveFile(content, name) {
    const url = URL.createObjectURL(content);
    const link = document.createElement('a');
    link.href = url; link.download = name; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Accounting({ request, type }) {
    const [params, setParams] = useState({ type, basis: 'document' });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const lock = useRef(false);
    async function download(event) {
        event.preventDefault();
        if (lock.current) return;
        lock.current = true; setBusy(true); setError('');
        try {
            const content = await request('get','/accounting',undefined,{ params, responseType:'blob' });
            saveFile(content, `${params.type}-${params.environment}-${params.from}-${params.to}.zip`);
        } catch (e) {
            try { setError(JSON.parse(await e.response.data.text()).message); }
            catch { setError(errorText(e)); }
        } finally { lock.current = false; setBusy(false); }
    }
    return <form className="fiscal-stack" onSubmit={download}>
        <p className="fiscal-muted">Pacote ZIP com índice e XMLs autorizados e cancelados. Os filtros do histórico não se aplicam.</p>
        <Choice label="Tipo de nota" required options={noteOptions} value={params.type} onChange={type => setParams({ ...params, type })} />
        <Choice label="Ambiente" required options={[['homologacao','Homologação · sem valor fiscal'],['producao','Produção']]} value={params.environment} onChange={environment => setParams({ ...params, environment })} />
        <Choice label="Referência do período" required options={[[ 'document',params.type === 'nfe' ? 'Emissão da NF-e no XML' : 'Competência da NFS-e no XML'],['created','Criação do rascunho em Fortaleza']]} value={params.basis} onChange={basis => setParams({ ...params, basis })} />
        <div className="fiscal-grid">
            <Field label="Data inicial" required type="date" max={params.to} value={params.from} onChange={from => setParams({ ...params, from })} />
            <Field label="Data final" required type="date" min={params.from} value={params.to} onChange={to => setParams({ ...params, to })} />
        </div>
        <p className="fiscal-muted">Até 500 documentos e 20 MB por lote. Confira no índice os cancelamentos sem anexo. O arquivo contém dados pessoais e deve ser guardado em local seguro.</p>
        {error && <Toast tone="danger">{error}</Toast>}
        <Button type="submit" busy={busy} busyLabel="Preparando…">Baixar pacote ZIP</Button>
    </form>;
}

function ValidationHistory({ request }) {
    const [rows, setRows] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function load() {
        setBusy(true); setError('');
        try { setRows(await request('get','/validation-history')); }
        catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
    }
    return <Card className="fiscal-card">
        <SectionHeader title="Testes de homologação" description="Até 50 testes autorizados com XML para este CNPJ e município emissor. A conferência é local e não libera produção." actions={<Button variant="outline" busy={busy} onClick={load}>Conferir testes</Button>} />
        <p className="fiscal-muted">Antes de ampliar o uso, valide cada operação com a contabilidade. Confira a autorização, a consulta, o XML, o PDF e o cancelamento em homologação.</p>
        {error && <Toast tone="danger">{error}</Toast>}
        {rows && !rows.length && <EmptyState title="Nenhum teste autorizado encontrado" description="Confira certificado, ambiente, credenciamento e configuração antes de emitir um teste." />}
        {rows?.map(row => <div key={row.id} className="fiscal-stack fiscal-item">
            <strong>{row.type === 'nfe' ? 'NF-e' : 'NFS-e'} · Registro #{row.id} · Criado em {timestamp(row.created_at)}</strong>
            {row.operations.map(operation => <div key={operation}>{operation}</div>)}
            <div className="fiscal-actions"><StatusBadge tone="success">XML autorizado</StatusBadge>
                <StatusBadge tone={row.consulted ? 'success' : 'neutral'}>{row.consulted ? 'Consulta registrada' : 'Sem registro de consulta'}</StatusBadge>
                <StatusBadge tone={row.status === 'cancelled' ? 'success' : 'neutral'}>{row.status === 'cancelled' ? 'Cancelada' : 'Sem cancelamento'}</StatusBadge>
            </div>
        </div>)}
    </Card>;
}

function FiscalAlerts({ request, cnpj, configure, show }) {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const lock = useRef(false);
    const refresh = useCallback(async (signal, enabled) => {
        if (lock.current) return;
        lock.current = true;
        const save = enabled !== undefined;
        if (save) setBusy(true);
        try {
            const next = await request(save ? 'put' : 'get', '/alerts', save ? { cnpj, enabled } : undefined, { signal });
            if (!signal?.aborted) { setData(next); setError(''); }
        } catch (e) { if (!signal?.aborted) setError(errorText(e)); }
        finally { lock.current = false; if (save) setBusy(false); }
    }, [request, cnpj]);
    useEffect(() => {
        const controller = new AbortController();
        Promise.resolve().then(() => { if (!controller.signal.aborted) refresh(controller.signal); });
        return () => controller.abort();
    }, [refresh]);
    useEffect(() => {
        if (!data?.enabled) return;
        const controller = new AbortController();
        const timer = setInterval(() => { if (!document.hidden) refresh(controller.signal); }, 300000);
        return () => { clearInterval(timer); controller.abort(); };
    }, [refresh, data?.enabled]);
    if (error) return <Toast tone="danger">{error}<Button variant="outline" onClick={() => refresh()}>Atualizar lembretes</Button></Toast>;
    if (!configure && !data?.enabled) return null;
    return <Card className="fiscal-card">
        <SectionHeader title="Lembretes fiscais" description={configure ? 'A cada cinco minutos com esta tela visível, confira pendências locais e a validade do certificado. Preferência individual nesta empresa. Nenhuma transmissão ou consulta externa.' : 'Pendências da empresa no ambiente atual. Atualização a cada cinco minutos.'}
            actions={configure && <Button variant="outline" aria-pressed={!!data?.enabled} disabled={!data} busy={busy} onClick={() => refresh(undefined,!data.enabled)}>{data?.enabled ? 'Desativar lembretes' : 'Ativar lembretes'}</Button>} />
        {data?.enabled && <>
            {data.certificate.status !== 'valid' && <p>Certificado A1 · {certificateLabels[data.certificate.status]?.[0]} {data.certificate.expiresAt && fiscalDate(data.certificate.expiresAt)}</p>}
            {!data.pending.length ? <p className="fiscal-muted">Nenhuma nota pendente de acompanhamento.</p> : <div className="fiscal-actions">
                {data.pending.map(row => <Button variant="outline" key={row.type+row.status} onClick={() => show(row, data.environment)}>{row.type === 'nfe' ? 'NF-e' : 'NFS-e'} · {row.status === 'draft' ? 'Rascunho com 7 dias ou mais' : statuses[row.status][0]} · {row.count}</Button>)}
            </div>}
        </>}
    </Card>;
}

function FiscalOverview({ groups, select }) {
    return [...new Set(groups.map(g => g.environment))].map(environment => {
        const rows = groups.filter(g => g.environment === environment);
        const count = key => rows.find(g => g.status === key)?.count || 0;
        const authorized = rows.find(g => g.status === 'authorized');
        const pending = ['rejected','review','blocked','processing','preparing','cancelling'];
        return <section className="fiscal-stack" key={environment}>
            <SectionHeader title={environment === 'producao' ? 'Produção' : 'Homologação · sem valor fiscal'} description="Totais do tipo e dos filtros aplicados em todas as páginas." />
            <div className="fiscal-grid">
                <KpiCard label="Valor autorizado" value={currency((authorized?.cents || 0) / 100)} detail={count('authorized') + ' autorizada(s)'} onClick={() => select(environment,'authorized')} />
                <KpiCard label="Rascunhos" value={count('draft')} onClick={() => select(environment,'draft')} />
                <KpiCard label="Acompanhar" value={pending.reduce((n,k) => n + count(k),0)} detail="Envios, cancelamentos em curso e pendências" />
                <KpiCard label="Canceladas" value={count('cancelled')} onClick={() => select(environment,'cancelled')} />
            </div>
            {pending.some(count) && <div className="fiscal-actions">{pending.filter(count).map(k => <Button key={k} variant="outline" onClick={() => select(environment,k)}>{statuses[k][0]} · {count(k)}</Button>)}</div>}
        </section>;
    });
}

function HistoryFilters({ filters, apply }) {
    const [values, setValues] = useState(filters);
    const set = (key,value) => setValues(old => ({ ...old, [key]: value }));
    return <form className="fiscal-stack" onSubmit={event => { event.preventDefault(); apply(values); }}>
        <div className="fiscal-grid">
            <Field label="Cliente, pedido, número ou chave" maxLength={100} value={values.q} onChange={v => set('q',v)} />
            <Choice label="Situação" value={values.status} onChange={v => set('status',v)} options={Object.entries(statuses).map(([k,[v]]) => [k,v])} />
            <Choice label="Ambiente" value={values.environment} onChange={v => set('environment',v)} options={[['homologacao','Homologação'],['producao','Produção']]} />
            <Field label="Criada a partir de" type="date" max={values.to || undefined} value={values.from} onChange={v => set('from',v)} />
            <Field label="Criada até" type="date" min={values.from || undefined} value={values.to} onChange={v => set('to',v)} />
        </div>
        <div className="fiscal-actions"><Button type="submit" variant="outline">Aplicar filtros</Button><Button variant="ghost" onClick={() => { setValues({}); apply({}); }}>Limpar filtros</Button></div>
    </form>;
}

export default function Fiscal() {
    const [params, setParams] = useSearchParams();
    const sourceOrder = /^[1-9]\d{0,8}$/.test(params.get('pedido')) ? params.get('pedido') : '';
    const historyOnly = appConfig.fiscalMode === 'history';
    const { user, token, API_BASE_URL } = useAuth();
    const [type, setType] = useState('nfe');
    const [filters, setFilters] = useState({});
    const [page, setPage] = useState(1);
    const [result, setResult] = useState(null);
    const loadId = useRef(0);
    const [settings, setSettings] = useState(null);
    const [documents, setDocuments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [configuration, setConfiguration] = useState(false);
    const [accounting, openAccounting] = useState(false);
    const [editor, setEditor] = useState(false);
    const [action, setAction] = useState(null);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const request = useCallback(async (method, path, data, extra = {}) => {
        const response = await axios({ method, url: `${API_BASE_URL}/fiscal${path}`, data,
            headers: { Authorization: `Bearer ${token}` }, ...extra });
        return response.data;
    }, [token, API_BASE_URL]);
    const load = useCallback(async signal => {
        if (user?.role !== 'admin') return;
        const sequence = ++loadId.current;
        setLoading(true); setError('');
        try {
            const config = historyOnly ? null : await request('get', '/settings', undefined, { signal });
            if (sequence !== loadId.current || signal?.aborted) return;
            const list = historyOnly || config?.settings
                ? await request('get', '/documents', undefined, { signal, params: { ...filters, type, page, orderId: sourceOrder } })
                : null;
            if (sequence !== loadId.current || signal?.aborted) return;
            setSettings(config); setDocuments(list?.documents ?? []); setResult(list);
        } catch (e) {
            if (!signal?.aborted && sequence === loadId.current) { setError(errorText(e)); setDocuments([]); setResult(null); }
        } finally { if (!signal?.aborted && sequence === loadId.current) setLoading(false); }
    }, [request, type, user?.role, historyOnly, filters, page, sourceOrder]);
    useEffect(() => {
        const controller = new AbortController();
        Promise.resolve().then(() => { if (!controller.signal.aborted) load(controller.signal); });
        return () => controller.abort();
    }, [load]);
    const inspect = async (doc, kind) => {
        setBusy(true); setError('');
        try {
            const current = await request('get', '/documents/' + doc.id);
            if (kind !== 'view' && current.status !== 'draft') { await load(); return; }
            if (kind === 'edit') setEditor({ ...current, editing: true });
            else setAction({ kind, document: current });
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
    };
    const execute = async () => {
        setBusy(true); setError('');
        try {
            await request(action.kind === 'discard' ? 'delete' : 'post', `/documents/${action.document.id}${action.kind === 'discard' ? '' : `/${action.kind}`}`, action.kind === 'emit'
                ? { revision: action.document.revision, confirmation: action.document.environment === 'producao' ? 'EMITIR NOTA FISCAL' : 'EMITIR TESTE' } : { reason, revision: action.document.revision });
            setAction(null); await load();
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
    };
    const consult = async doc => {
        setBusy(true); setError('');
        try { await request('post', `/documents/${doc.id}/consult`); await load(); }
        catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
    };
    const correct = async doc => {
        setBusy(true); setError('');
        try {
            const form = await request('get', `/documents/${doc.id}/correction`);
            setEditor({ id: doc.id, message: doc.message, form });
        } catch (e) { setError(errorText(e)); }
        finally { setBusy(false); }
    };
    const correction = editor?.form ? editor : null;
    const draftType = correction?.form.type || type;
    const download = async (doc, format) => {
        setBusy(true); setError('');
        try {
            const content = await request('get', `/documents/${doc.id}/download/${format}`, undefined, { responseType: 'blob' });
            saveFile(content, `${doc.number ? 'nota-' + doc.number : 'registro-' + doc.id}.${format}`);
        } catch (e) {
            if (e.response?.data instanceof Blob) { try { setError(JSON.parse(await e.response.data.text()).message); } catch { setError(errorText(e)); } }
            else setError(errorText(e));
        } finally { setBusy(false); }
    };
    const production = settings?.settings?.ambiente === 'producao';
    const typeBlocked = production && !settings?.production_types?.includes(type);
    const restricted = doc => doc.environment === 'producao' && (!settings?.production_enabled || settings.production_cnpj_mismatch);
    if (user?.role !== 'admin') return <Navigate to="/" replace />;
    const retry = error && <Toast tone="danger">{error}<Button variant="outline" onClick={() => load()}>Tentar novamente</Button></Toast>;
    if (!historyOnly && !settings?.settings && !configuration) {
        return <div className="ds-page fiscal-page">
            <PageHeader title="Notas fiscais" icon={<Icons.Printer />} />
            {loading ? <Skeleton label="Carregando configuração fiscal" /> : retry || (
                <Card as="section" className="fiscal-welcome" aria-labelledby="fiscal-welcome-title">
                    <span className="ds-page-icon" aria-hidden="true"><Icons.Note /></span>
                    <h2 id="fiscal-welcome-title">Configuração inicial</h2>
                    <p>Informe os dados fiscais da empresa. Depois, instale o certificado digital A1.</p>
                    <Button icon={<Icons.Settings />} onClick={() => setConfiguration(true)}>Configurar empresa</Button>
                </Card>
            )}
        </div>;
    }
    const toggleConfiguration = () => {
        if (configuration && settings?.settings && !result) load();
        setConfiguration(!configuration);
    };
    return <div className="ds-page fiscal-page">
        {historyOnly ? <PageHeader title="Histórico fiscal" description="Somente consulta e download dos documentos disponíveis." icon={<Icons.Printer />} /> : <PageHeader title={configuration ? 'Configuração fiscal' : 'Notas fiscais'} description={configuration ? (settings?.settings ? 'Dados da empresa, numeração e certificado para emissão.' : 'Preencha os dados fiscais da empresa para começar.') : 'Emissão de produtos e serviços vinculada à sua empresa.'} icon={<Icons.Printer />} actions={<>
            <Button variant="outline" icon={configuration ? <Icons.Back /> : <Icons.Settings />} aria-pressed={configuration} onClick={toggleConfiguration}>{configuration ? (settings?.settings ? 'Voltar às notas' : 'Voltar') : 'Configuração fiscal'}</Button>
            {!configuration && <MobileHeaderAction ariaLabel="Novo rascunho"><Button icon={<Icons.Add />} disabled={!settings?.settings || loading || typeBlocked} onClick={() => setEditor(true)}>Novo rascunho</Button></MobileHeaderAction>}
        </>} />}
        {retry}
        {!!sourceOrder && !historyOnly && !configuration && <Card className="fiscal-banner"><p className="fiscal-muted">Escolha produtos ou serviços e abra um novo rascunho para importar o pedido selecionado.</p><Button variant="ghost" onClick={() => { setPage(1); setParams({}); }}>Ver todos os pedidos</Button></Card>}
        {settings?.settings && <Card className="fiscal-banner">
            <StatusBadge tone={settings.settings?.ambiente === 'producao' ? 'warning' : 'info'}>{typeBlocked ? 'Produção indisponível para este tipo' : production ? 'Produção — notas com valor fiscal' : 'Homologação — sem valor fiscal'}</StatusBadge>
            <div className="fiscal-banner-copy">
                <p>{settings.certificate?.status === 'expiring'
                    ? `O certificado A1 vence em até ${settings.certificate.alertDays} ${settings.certificate.alertDays === 1 ? 'dia' : 'dias'}. Programe a renovação.`
                    : certificateUsable(settings.certificate) ? 'Certificado A1 válido.' : 'Instale um certificado A1 válido para transmitir as notas.'}</p>
                <ProductionStatus data={settings} />
            </div>
        </Card>}
        {settings?.settings && !historyOnly && <FiscalAlerts key={settings.settings.cnpj + settings.settings.ambiente} request={request} cnpj={settings.settings.cnpj} configure={configuration}
            show={(row, environment) => { setParams({}); setConfiguration(false); setType(row.type); setPage(1); setFilters({ status:row.status, environment }); }} />}
        {loading ? <Skeleton label="Carregando notas fiscais" /> : configuration && settings ? <><FiscalSettings data={settings} request={request} onSaved={setSettings} />{settings.settings && <><ProfileManager key={settings.settings.cnpj} cnpj={settings.settings.cnpj} request={request} /><ValidationHistory key={settings.settings.cnpj + settings.settings.endereco.codigoMunicipio} request={request} /></>}</> : <>
            <Card className="fiscal-history">
                <div className="fiscal-history-heading"><SectionHeader title="Histórico de notas" description={`${result?.total ?? 0} registro(s) · Datas de criação no horário de Fortaleza`} actions={<>{!historyOnly && <Button variant="outline" disabled={busy} onClick={() => openAccounting(true)}>Contabilidade</Button>}<Button variant="outline" disabled={busy} onClick={() => load()}>Atualizar lista</Button></>} />
                    <HistoryFilters filters={filters} apply={v => { setPage(1); setFilters(v); }} />
                    <Tabs label="Tipo de nota" value={type} onChange={v => { setPage(1); setType(v); }} items={[{value:'nfe',label:'Produtos · NF-e'},{value:'nfse',label:'Serviços · NFS-e'}]} />
                </div>
                {!!result?.groups?.length && <div className="fiscal-overview fiscal-stack"><FiscalOverview groups={result.groups} select={(environment,status) => { setPage(1); setFilters({ ...filters, environment, status }); }} /></div>}
            {!error && !documents.length ? historyOnly || Object.values(filters).some(Boolean) || sourceOrder ? <EmptyState title="Nenhum documento encontrado" description="Confira os filtros e o tipo de nota." /> : <EmptyState title="Nenhuma nota cadastrada" description="Crie um rascunho para revisar os dados antes de transmitir a nota." action={<Button variant="outline" onClick={() => settings?.settings && !typeBlocked ? setEditor(true) : setConfiguration(true)}>{settings?.settings && !typeBlocked ? 'Criar rascunho' : 'Configurar empresa'}</Button>} /> : !!documents.length &&
                <DataTable className="fiscal-documents" tableClassName="fiscal-table" label="Histórico de notas fiscais"><thead><tr><th scope="col">Nota / pedido</th><th scope="col">Destinatário</th><th scope="col">Valor</th><th scope="col">Situação</th><th scope="col">Ações</th></tr></thead><tbody>
                    {documents.map(doc => <tr key={doc.id}>
                        <td data-label="Nota / pedido"><DocumentNumber doc={doc} /><small>{doc.environment === 'producao' ? 'Produção' : 'Homologação'}{doc.order_id ? ` · Pedido ${doc.order_code || '#' + doc.order_id}` : ''}</small></td>
                        <td data-label="Destinatário">{doc.recipient}{doc.correction_of && <small>Correção da tentativa #{doc.correction_of}</small>}{doc.message && <small>{doc.message}</small>}{doc.access_key && <small className="fiscal-key">{doc.access_key}</small>}</td>
                        <td data-label="Valor" className="fiscal-amount">{currency(doc.total)}</td><td data-label="Situação"><StatusBadge tone={statuses[doc.status]?.[1]}>{statuses[doc.status]?.[0] || doc.status}</StatusBadge></td>
                        <td data-label="Ações"><div className="fiscal-actions">
                            <Button variant="outline" disabled={busy} onClick={() => inspect(doc,'view')}>Detalhes</Button>
                            {!historyOnly && doc.status === 'draft' && <Button variant="outline" disabled={busy} onClick={() => inspect(doc, 'edit')}>Editar</Button>}
                            {!historyOnly && doc.status === 'rejected' && <Button disabled={busy} onClick={() => correct(doc)}>Corrigir</Button>}
                            {!historyOnly && doc.status === 'draft' && <Button disabled={busy || !certificateUsable(settings?.certificate) || restricted(doc) || typeBlocked || doc.environment !== settings?.settings?.ambiente} onClick={() => inspect(doc,'emit')}>Emitir {doc.environment === 'producao' ? 'nota' : 'teste'}</Button>}
                            {!historyOnly && doc.status === 'draft' && <Button variant="ghost" disabled={busy} onClick={() => setAction({kind:'discard',document:doc})}>Excluir rascunho</Button>}
                            {!historyOnly && doc.can_retire && <Button variant="outline" disabled={busy} onClick={() => setAction({kind:'retire', document:doc})}>Encerrar tentativa</Button>}
                            {!historyOnly && !doc.can_retire && ['processing','cancelling','review','authorized','cancelled'].includes(doc.status) && <Button variant="outline" disabled={busy || restricted(doc)} onClick={() => consult(doc)}>Consultar</Button>}
                            {doc.has_xml && <><Button variant="outline" disabled={busy} onClick={() => download(doc, 'xml')}>XML</Button><Button variant="outline" disabled={busy} onClick={() => download(doc, 'pdf')}>{type === 'nfe' ? 'DANFE' : 'DANFSe'}</Button></>}
                            {!historyOnly && doc.status === 'authorized' && <Button variant="ghost" disabled={busy || restricted(doc)} onClick={() => {setReason('');setAction({kind:'cancel',document:doc});}}>Cancelar nota</Button>}
                        </div></td>
                    </tr>)}
                </tbody></DataTable>}
                {result?.pages > 1 && <Pagination page={result.page} totalPages={result.pages} onChange={setPage} />}
            </Card>
        </>}
        <Modal title={`${correction?.editing ? 'Editar' : correction ? 'Corrigir' : 'Novo rascunho de'} ${draftType === 'nfe' ? 'NF-e de produtos' : 'NFS-e de serviços'}`} isOpen={Boolean(editor)} onClose={() => setEditor(false)} manageFocus>
            {editor && <DraftForm issuer={settings.settings} sourceOrder={correction ? null : sourceOrder} type={draftType} correction={correction} request={request} onClose={() => setEditor(false)} onSaved={() => {setEditor(false);load();}} />}
        </Modal>
        <Modal title="Exportar para a contabilidade" isOpen={accounting} onClose={() => openAccounting(false)} manageFocus>
            {accounting && <Accounting request={request} type={type} />}
        </Modal>
        <Modal title="Detalhes da nota" isOpen={action?.kind === 'view'} onClose={() => setAction(null)} manageFocus>
            {action?.kind === 'view' && <div className="fiscal-stack fiscal-review"><Timeline doc={action.document} /><Review doc={action.document} /></div>}
        </Modal>
        <ConfirmDialog title={{discard:'Excluir rascunho',cancel:'Cancelar nota fiscal',retire:'Encerrar tentativa sem envio'}[action?.kind] || 'Confirmar emissão'} isOpen={Boolean(action && action.kind !== 'view')} onClose={() => {if (!busy) setAction(null);}}
            onConfirm={execute} busy={busy} destructive={action?.kind !== 'emit'} confirmLabel={{discard:'Excluir rascunho',cancel:'Confirmar cancelamento',retire:'Encerrar tentativa'}[action?.kind] || (action?.document.environment === 'producao' ? 'Emitir nota fiscal real' : 'Emitir teste sem valor fiscal')}>
            {action?.kind === 'emit' ? <Review doc={action.document} /> : <p>{action?.document.recipient} · {currency(action?.document.total || 0)}</p>}
            {action?.kind === 'retire' ? <>
                <DocumentNumber doc={action.document} />
                <p>A tentativa ficará no histórico. Você poderá criar outro rascunho. O número reservado não será reutilizado. Confira com a contabilidade se é preciso regularizá-lo.</p>
            </> : action?.kind === 'discard' ? <p>O rascunho ainda não foi enviado e será excluído.</p> : action?.kind === 'cancel' ? <Field label="Justificativa do cancelamento (15 a 255 caracteres)" minLength={15} maxLength={255} value={reason} onChange={setReason} /> : <p>{action?.document.environment === 'producao' ? 'Esta ação transmite um documento fiscal real. Confira os dados e a tributação antes de emitir.' : 'A nota será enviada ao ambiente de homologação e não terá valor fiscal.'}</p>}
            {error && <Toast tone="danger">{error}</Toast>}
        </ConfirmDialog>
    </div>;
}
