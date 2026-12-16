import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Icons } from './Icons';
import { Button, Drawer, EmptyState, MobileHeaderAction, Skeleton } from './oryon/ui';
import { post, timestamp, useSupportQuery, useTenantRequest } from './supportApi';
import './support.css';

const types = {
    team: ['Mensagem da equipe', Icons.Megaphone],
    update: ['Atualização do sistema', Icons.Sparkles],
    support: ['Suporte', Icons.Headset],
    plan: ['Meu plano', Icons.Clock],
};

export function NotificationBell() {
    const request = useTenantRequest();
    const navigate = useNavigate();
    const { data, error, refresh } = useSupportQuery(request, '/inbox');
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [failed, setFailed] = useState(false);
    const unread = data?.items.filter(item => !item.read) || [];
    const label = unread.length ? 'Notificações pendentes (' + unread.length + ')' : 'Notificações';
    async function mark(items, to) {
        setSaving(true);
        setFailed(false);
        try {
            await post(request, '/read', { keys: items.map(item => item.key) });
            refresh();
        } catch { setFailed(true); }
        finally { setSaving(false); }
        if (to) { setOpen(false); navigate(to); }
    }
    return <>
        <MobileHeaderAction iconOnly ariaLabel={label}>
            <Button className="ds-icon-button support-bell" variant="outline" aria-label={label} title={label}
                aria-haspopup="dialog" onClick={() => { refresh(); setOpen(true); }} icon={<Icons.Bell />}>
                {unread.length > 0 && <span aria-hidden="true">{unread.length > 99 ? '99+' : unread.length}</span>}
            </Button>
        </MobileHeaderAction>
        {open && createPortal(<Drawer isOpen title="Notificações" className="support-overlay" onClose={() => setOpen(false)}>
            {error ? <EmptyState title="Não foi possível carregar os avisos" action={<Button onClick={refresh}>Tentar novamente</Button>} />
                : !data ? <Skeleton /> : !data.items.length ? <EmptyState title="Nenhuma notificação" description="Os novos avisos aparecerão aqui." />
                    : <div className="support-stack">
                        {unread.length > 0 && <div className="support-between">
                            <strong>{unread.length} {unread.length === 1 ? 'não lida' : 'não lidas'}</strong>
                            <Button variant="ghost" busy={saving} onClick={() => mark(unread)}>Marcar todas como lidas</Button>
                        </div>}
                        {failed && <p role="alert">Não foi possível salvar a leitura. Tente novamente.</p>}
                        {data.items.map(item => {
                            const [type, Icon] = types[item.kind];
                            const to = item.kind === 'plan' ? '/meu-plano' : item.ticketId ? '/suporte?chamado=' + item.ticketId : null;
                            return <article className={'support-notice' + (item.read ? '' : ' is-unread')} key={item.key}>
                                <div className="support-meta"><Icon />{type}{item.created_at && <time>{timestamp(item.created_at)}</time>}</div>
                                <strong>{item.title}</strong><p>{item.body}</p>
                                {to ? <Button variant="ghost" disabled={saving} onClick={() => mark([item], to)}>
                                    {item.ticketId ? 'Ver chamado' : 'Ver meu plano'}<Icons.ArrowRight /></Button>
                                    : !item.read && <Button variant="ghost" disabled={saving} onClick={() => mark([item])}>Marcar como lida</Button>}
                            </article>;
                        })}
                    </div>}
        </Drawer>, document.body)}
    </>;
}
