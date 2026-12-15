import React from 'react';
import { EmptyState } from './oryon/ui';
import './OrderHistory.css';

export default function OrderHistory({ history, formatDateTime }) {
    if (!history.length) {
        return <EmptyState title="Sem eventos no histórico" description="As mudanças de status deste pedido aparecem aqui." />;
    }

    return (
        <ol className="order-details-timeline">
            {history.map((event, index) => (
                <li key={event.id || `${event.change_timestamp}-${index}`}>
                    <span className="order-details-event-dot" aria-hidden="true" />
                    <strong>{event.status_text}</strong>
                    <div>
                        <span>{event.changed_by_name}</span>
                        <time dateTime={event.change_timestamp || undefined}>{formatDateTime(event.change_timestamp)}</time>
                    </div>
                </li>
            ))}
        </ol>
    );
}
