import React, { useState } from 'react';
import { Button, Card, Drawer, EmptyState, FormField, Input, Select, Skeleton, StatusBadge, Tabs } from './oryon/ui';
import { Icons } from './Icons';
import { post, timestamp, useSupportQuery } from './supportApi';
import './support.css';

function Load({ query, children }) {
    if (query.error) return <EmptyState title="Não foi possível carregar os dados" action={<Button variant="outline" onClick={query.refresh}>Tentar novamente</Button>} />;
    return query.data ? children : <Skeleton />;
}

function MessageField({ value, onChange, label = 'Mensagem' }) {
    return <FormField label={label}><textarea required className="ds-field" maxLength={3000} rows={4}
        value={value} onChange={event => onChange(event.target.value)} /></FormField>;
}

function Composer({ request, companies, upgrade, onDone, onClose }) {
    const [title, setTitle] = useState(upgrade ? `Upgrade para ${upgrade}` : '');
    const [body, setBody] = useState(upgrade ? `Gostaria de solicitar um upgrade para o plano ${upgrade}.` : '');
    const [target, setTarget] = useState('');
    const [kind, setKind] = useState('team');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async event => {
        event.preventDefault();
        setBusy(true);
        try {
            const result = companies ? await post(request, '/notices', { target, title, body, kind })
                : await post(request, '/tickets', { subject: title, body });
            onDone(result.id);
        } catch { setError('Não foi possível enviar. Confira a conexão e tente novamente.'); setBusy(false); }
    };
    return <Drawer isOpen title={companies ? 'Novo comunicado' : 'Novo chamado'} onClose={onClose} className="support-overlay" closeDisabled={busy}>
        <form className="support-stack" onSubmit={submit}>
            {companies && <>
                <FormField label="Destinatários"><Select required value={target} onChange={event => setTarget(event.target.value)}>
                    <option value="">Selecione quem vai receber</option>
                    {companies.map(c => <option key={c.slug} value={c.slug}>{c.profile.brandName} · {c.hostname}</option>)}
                    <option value="*">Todas as empresas</option>
                </Select></FormField>
                <FormField label="Tipo"><Select value={kind} onChange={event => setKind(event.target.value)}>
                    <option value="team">Mensagem da equipe</option><option value="update">Atualização do sistema</option>
                </Select></FormField>
            </>}
            <FormField label="Assunto"><Input required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} /></FormField>
            <MessageField value={body} onChange={setBody} />
            <small>{companies ? 'O texto ficará visível no sino de notificações dos destinatários.' : 'Descreva o que aconteceu e em qual tela. Evite incluir senhas ou dados de pagamento.'}</small>
            {companies && target === '*' && <label className="support-broadcast">
                <input type="checkbox" required />Confirmo o envio a todas as empresas
            </label>}
            {error && <p role="alert">{error}</p>}
            <Button type="submit" busy={busy} busyLabel="Enviando…" disabled={!title.trim() || !body.trim() || (companies && !target)} icon={<Icons.SendPaperPlane />}>
                {companies ? target === '*' ? 'Publicar para todas as empresas' : 'Publicar comunicado' : 'Enviar chamado'}
            </Button>
        </form>
    </Drawer>;
}

function Conversation({ request, owner, id, companyName, onClose, onChange }) {
    const query = useSupportQuery(request, '/tickets/' + id);
    const { ticket, messages } = query.data || {};
    const [body, setBody] = useState('');
    const [busy, setBusy] = useState(false);
    const [failed, setFailed] = useState(false);
    const send = async close => {
        setBusy(true);
        setFailed(false);
        try {
            await post(request, '/tickets/' + id + '/messages', { body, close });
            setBody('');
            onChange();
        } catch { setFailed(true); }
        finally { setBusy(false); query.refresh(); }
    };
    return <Drawer isOpen title={'Chamado #' + id} onClose={onClose} closeDisabled={busy} className="support-overlay">
        <Load query={query}>
            {ticket && <div className="support-stack">
                <div><strong>{ticket.subject}</strong>{owner && <small>{companyName(ticket.company_slug)} · {ticket.requester}</small>}</div>
                {[{ id: 0, kind: 'customer', body: ticket.body, created_at: ticket.created_at }, ...messages].map(message =>
                    <article key={message.id} className={'support-message ' + message.kind}>
                        <div className="support-meta">{message.kind === 'customer' ? ticket.requester : 'Equipe Tudo no Verde'}
                            <time>{timestamp(message.created_at)}</time></div>
                        <p>{message.body}</p>
                    </article>)}
                {failed && <p role="alert">Não foi possível enviar. Confira a situação do chamado e tente novamente.</p>}
                {ticket.state !== 'closed' && <form className="support-stack" onSubmit={event => { event.preventDefault(); send(false); }}>
                    <MessageField label="Sua resposta" value={body} onChange={setBody} />
                    <div className="support-between">
                        {owner && <Button variant="outline" disabled={busy || Boolean(body.trim())} onClick={() => send(true)} icon={<Icons.Check />}>Resolver chamado</Button>}
                        <Button type="submit" busy={busy} busyLabel="Enviando…" disabled={!body.trim()} icon={<Icons.SendPaperPlane />}>Responder</Button>
                    </div>
                </form>}
            </div>}
        </Load>
    </Drawer>;
}

export default function SupportDesk({ request, companies, selected, onSelect, onActivity, upgrade }) {
    const owner = Boolean(companies);
    const [view, setView] = useState('tickets');
    const [filter, setFilter] = useState('all');
    const [current, setCurrent] = useState(null);
    const [compose, setCompose] = useState(upgrade || false);
    const [feedback, setFeedback] = useState('');
    const id = owner ? current : selected;
    const select = owner ? setCurrent : onSelect;
    const notices = view === 'notices';
    const query = useSupportQuery(request, '/' + view);
    const refresh = () => { query.refresh(); onActivity?.(); };
    const companyName = slug => companies?.find(c => c.slug === slug)?.profile.brandName || slug;
    const states = {
        customer: [owner ? 'A responder' : 'Aguardando suporte', 'warning'],
        staff: [owner ? 'Respondido' : 'Resposta do suporte', 'info'],
        closed: ['Resolvido', 'success'],
    };
    const tickets = (query.data?.tickets || []).filter(t => filter === 'all' || t.state === filter);
    const published = query.data?.notices || [];
    return <Card className="support-desk">
        <div className="support-between support-tools">
            {owner ? <Tabs label="Área do suporte" value={view} onChange={value => { setView(value); setFeedback(''); }}
                items={[{ value: 'tickets', label: 'Chamados' }, { value: 'notices', label: 'Comunicados' }]} /> : <h2>Meus chamados</h2>}
            {!notices && <Select aria-label="Filtrar chamados" value={filter} onChange={event => setFilter(event.target.value)}>
                <option value="all">Todos os chamados</option>
                {Object.entries(states).map(([value, [name]]) => <option key={value} value={value}>{name}</option>)}
            </Select>}
            {(!owner || notices) && <Button icon={<Icons.Add />} onClick={() => { setCompose(true); setFeedback(''); }}>
                {owner ? 'Novo comunicado' : 'Novo chamado'}
            </Button>}
        </div>
        {feedback && <p role="status">{feedback}</p>}
        <Load query={query}>
            {notices ? published.length ? published.map(n => <article className="support-notice" key={n.id}>
                <div className="support-meta">{n.kind === 'team' ? 'Mensagem' : 'Atualização'} · {n.company_slug ? companyName(n.company_slug) : 'Todas as empresas'}<time>{timestamp(n.created_at)}</time></div>
                <strong>{n.title}</strong><p>{n.body}</p>
            </article>) : <EmptyState title="Nenhum comunicado publicado" description="Publique novidades do sistema e recados da equipe." />
                : tickets.length ? tickets.map(ticket => <button key={ticket.id} type="button" className="support-row" onClick={() => select(ticket.id)}>
                    <span className="support-emblem"><Icons.Headset size={20} /></span>
                    <span className="support-summary"><strong>{ticket.subject}</strong>
                        <small>#{ticket.id} · {owner && companyName(ticket.company_slug) + ' · ' + ticket.requester + ' · '}{timestamp(ticket.updated_at)}</small>
                    </span>
                    <StatusBadge tone={states[ticket.state][1]}>{states[ticket.state][0]}</StatusBadge><Icons.ChevronRight />
                </button>) : <EmptyState title={filter !== 'all' ? 'Nenhum chamado neste filtro' : 'Nenhum chamado até agora'}
                    description={filter !== 'all' ? 'Escolha outra situação para ver mais chamados.' : owner ? 'As solicitações das empresas aparecerão aqui.' : 'Use Novo chamado para falar com a equipe.'} />}
        </Load>
        {compose && <Composer request={request} companies={companies} upgrade={typeof compose === 'string' ? compose : ''} onClose={() => setCompose(false)} onDone={newId => {
            setCompose(false); refresh(); setFilter('all');
            if (owner) setFeedback('Comunicado publicado.');
            else select(newId);
        }} />}
        {id && <Conversation key={id} id={id} request={request} owner={owner} onClose={() => select(null)} companyName={companyName} onChange={refresh} />}
    </Card>;
}
