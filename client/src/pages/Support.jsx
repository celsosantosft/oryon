import React from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import SupportDesk from '../components/SupportDesk';
import { NotificationBell } from '../components/NotificationBell';
import { useTenantRequest } from '../components/supportApi';

export default function Support() {
    const request = useTenantRequest();
    const upgrade = useLocation().state?.upgrade;
    const [search, setSearch] = useSearchParams();
    const ticket = Number(search.get('chamado'));
    return <>
        <PageHeader title="Suporte" icon={<Icons.Headset />} description="Fale com a equipe do Tudo no Verde e acompanhe suas solicitações."
            actions={<NotificationBell />} />
        <SupportDesk request={request} upgrade={typeof upgrade === 'string' ? upgrade : ''} selected={Number.isSafeInteger(ticket) && ticket > 0 ? ticket : null}
            onSelect={id => setSearch(id ? { chamado: id } : {}, { replace: true })} />
    </>;
}
