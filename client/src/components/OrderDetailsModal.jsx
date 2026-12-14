import React, { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { canVisit } from '../utils/moduleAccess';
import { appConfig } from '../config/appConfig';
import Modal from './Modal';
import { Icons } from './Icons';
import { Button, EmptyState, SearchInput, Skeleton, StatusBadge } from './oryon/ui';
import { formatMoney } from '../utils/format';
import { filterSubmittedItems, hasShirtNumber, normalizeOrderDetailSize, productDetailDescription, productDetailQuantity, submittedOrderItems, submittedSizes } from '../utils/orderDetails';
import './OrderDetailsModal.css';

function OrderFiscalAction({ id, disabled }) {
    const navigate = useNavigate();
    return <Button variant="outline" disabled={disabled} onClick={() => navigate('/fiscal?pedido=' + id)}>Notas fiscais</Button>;
}

function OrderArtwork({ path, apiBaseUrl, label }) {
    const [failed, setFailed] = useState(false);
    const url = `${apiBaseUrl}/uploads/${path}`;
    return <div className="order-detail-art"><a href={url} target="_blank" rel="noreferrer">Ver imagem original {Icons.ExternalLink()}</a>
        {failed ? <p className="order-detail-art-error"><Icons.Image />Não foi possível carregar a arte. Tente abrir a imagem original.</p> : <img src={url} alt={label} onError={() => setFailed(true)} />}
    </div>;
}

export default function OrderDetailsModal({ isOpen, onClose, order, onReset, onExportTxt, onOpenPortal, onCopyPortal, onUnlockClient,
    onRevertToQuote, API_BASE_URL, userRole, canRevert, renderSizes, getPrintingTypes, formatDateTime }) {
    const [activeTab, setActiveTab] = useState('products');
    const [query, setQuery] = useState('');
    const [size, setSize] = useState('');
    const [pendingAction, setPendingAction] = useState(null);
    const actionLock = useRef(false);
    const tabId = useId();
    const tabRefs = useRef({});
    const bodyRef = useRef(null);
    const scrollPositions = useRef({});
    useEffect(() => {
        if (isOpen && bodyRef.current) bodyRef.current.scrollTop = scrollPositions.current[activeTab] || 0;
    }, [isOpen, activeTab]);
    const runAction = async (key, action) => {
        if (actionLock.current) return;
        actionLock.current = true;
        setPendingAction(key);
        try { await action(); }
        finally { actionLock.current = false; setPendingAction(null); }
    };
    const lines = order ? (Array.isArray(order.product_lines) && order.product_lines.length ? order.product_lines : [order]) : [];
    const items = submittedOrderItems(order?.items || []);
    const sizes = submittedSizes(items);
    const visibleItems = filterSubmittedItems(items, query, size);
    const history = [...(order?.history || [])].sort((a, b) => (Date.parse(b.change_timestamp) || 0) - (Date.parse(a.change_timestamp) || 0));
    const tabs = [{ key: 'products', label: 'Produtos', count: lines.length }, { key: 'list', label: 'Lista', count: items.length }, { key: 'history', label: 'Histórico', count: history.length }];
    const selectTab = key => {
        scrollPositions.current[activeTab] = bodyRef.current?.scrollTop || 0;
        setActiveTab(key);
    };
    const handleTabKey = (event, index) => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next === undefined) return;
        event.preventDefault();
        selectTab(tabs[next].key);
        tabRefs.current[tabs[next].key]?.focus();
    };
    const footer = order && (userRole === 'admin' || (userRole === 'gerente' && canRevert)) ? <>
        {userRole === 'admin' && appConfig.fiscalMode === 'enabled' && canVisit('/fiscal') && order.id && !/cancelad|arquivad/i.test(order.status) &&
            <OrderFiscalAction id={order.id} disabled={!!pendingAction} />}
        {canRevert && <Button variant="outline" icon={Icons.Return()} disabled={!!pendingAction} busy={pendingAction === 'revert'} busyLabel="Aguarde…" onClick={() => runAction('revert', () => onRevertToQuote(order))}>Retornar para orçamento</Button>}
        {userRole === 'admin' && <Button variant="ghost" className="order-details-reset" icon={Icons.History()} disabled={!!pendingAction} busy={pendingAction === 'reset'} busyLabel="Aguarde…" onClick={() => runAction('reset', onReset)}>Resetar histórico</Button>}
    </> : null;
    return <Modal className="order-details-overlay" manageFocus isOpen={isOpen} closeDisabled={['reset', 'unlock', 'revert'].includes(pendingAction)} onClose={onClose}
        title={order ? <><span className="order-details-client" title={order.client_name}>{order.client_name}</span><span className="order-details-meta"><span className="order-details-code">{order.tracking_code}</span>{order.status && <StatusBadge tone="neutral">{order.status}</StatusBadge>}</span></> : 'Detalhes do pedido'}
        headerActions={order && <>
            <Button variant="outline" disabled={!!pendingAction} busy={pendingAction === 'portal'} busyLabel="Abrindo…" onClick={() => runAction('portal', () => onOpenPortal(order))} aria-label="Acessar portal do cliente"><span>{Icons.Eye()}</span> Portal</Button>
            <Button variant="outline" disabled={!!pendingAction} busy={pendingAction === 'link'} busyLabel="Copiando…" onClick={() => runAction('link', () => onCopyPortal(order))} aria-label="Copiar link do portal para o WhatsApp"><span>{Icons.Link()}</span> Link</Button>
        </>} footer={footer}>
        {order ? <>
            <div className="order-details-tabs" role="tablist" aria-label="Detalhes do pedido">
                {tabs.map((tab, index) => <button key={tab.key} ref={el => { tabRefs.current[tab.key] = el; }} type="button" role="tab" id={`${tabId}-${tab.key}`} aria-controls={`${tabId}-${tab.key}-panel`} aria-selected={activeTab === tab.key} tabIndex={activeTab === tab.key ? 0 : -1} onKeyDown={event => handleTabKey(event, index)} onClick={() => selectTab(tab.key)}>{tab.label} <span>({tab.count})</span></button>)}
            </div>
            <div className="order-details-content" ref={bodyRef} onScroll={event => { scrollPositions.current[activeTab] = event.currentTarget.scrollTop; }}>
                {tabs.map(tab => <section key={tab.key} role="tabpanel" id={`${tabId}-${tab.key}-panel`} aria-labelledby={`${tabId}-${tab.key}`} hidden={activeTab !== tab.key} tabIndex={0}>
                    {tab.key === 'products' && <div className="order-details-products">{lines.map((line, index) => {
                        const printingTypes = getPrintingTypes(line.printing_types_json);
                        const description = productDetailDescription(line, printingTypes);
                        return <article className="order-detail-product" key={line.id || line.line_key || index}>
                            <div className="order-detail-product-heading"><div><span className="order-details-item-label">Item {index + 1}</span><h4>{line.product_type || 'Produto do pedido'}</h4>{description && <p>{description}</p>}</div>
                                <div className="order-detail-price"><strong>{formatMoney(Number(line.total_price || 0))}</strong><span>{productDetailQuantity(line.sizes_json)} un · Unit. {formatMoney(Number(line.unit_price || 0))}</span></div></div>
                            {printingTypes.length > 0 && <div className="order-detail-finishes">{printingTypes.map(type => <span key={type}>{type}</span>)}</div>}
                            {renderSizes(line, index)}
                            {line.production_notes && <div className="order-detail-notes"><strong>Observações do item</strong><p>{line.production_notes}</p></div>}
                            {line.layout_path && <OrderArtwork key={line.layout_path} path={line.layout_path} apiBaseUrl={API_BASE_URL} label={`Arte do item ${index + 1}: ${line.product_type || 'produto'}`} />}
                        </article>;
                    })}</div>}
                    {tab.key === 'list' && <>
                        <div className="order-details-list-actions"><Button icon={Icons.Download()} disabled={!!pendingAction} busy={pendingAction === 'export'} busyLabel="Preparando ZIP…" onClick={() => runAction('export', () => onExportTxt(order.id))}>Baixar TXT para produção (ZIP)</Button>
                            {order.is_locked_by_client === 1 && (userRole === 'admin' || userRole === 'gerente') && <Button variant="outline" icon={Icons.Unlock()} disabled={!!pendingAction} busy={pendingAction === 'unlock'} busyLabel="Aguarde…" onClick={() => runAction('unlock', () => onUnlockClient(order.id))}>Permitir nova edição</Button>}</div>
                        {items.length > 0 ? <><SearchInput label="Buscar nome ou número" value={query} onChange={event => setQuery(event.target.value)} />
                            <div className="order-details-size-filters" role="group" aria-label="Filtrar lista por tamanho"><button type="button" aria-pressed={!size} onClick={() => setSize('')}>Todos</button>{sizes.map(value => <button type="button" key={value} aria-pressed={size === value} onClick={() => setSize(value)}>{value}</button>)}</div>
                            <p className="order-details-list-count" role="status">{visibleItems.length} de {items.length} peças</p>
                            {visibleItems.length ? <div className="order-details-shirt-grid">{visibleItems.map(({ item, sequence }, index) => <article key={item.id || sequence} className="order-detail-shirt"><div><span>#{String(index + 1).padStart(2, '0')}</span>{item.size && <b>{normalizeOrderDetailSize(item.size)}</b>}</div><strong>{item.player_name || 'Sem nome informado'}</strong>{hasShirtNumber(item.player_number) && <p>Nº {item.player_number}</p>}</article>)}</div> : <EmptyState title="Nenhuma peça encontrada" description="Tente outro nome, número ou tamanho." action={<Button variant="ghost" onClick={() => { setQuery(''); setSize(''); }}>Limpar filtros</Button>} />}
                        </> : <div className="order-details-empty"><EmptyState title="Lista ainda não preenchida" description="Os nomes, números e tamanhos aparecem aqui após o preenchimento pelo cliente." /></div>}
                    </>}
                    {tab.key === 'history' && (history.length ? <ol className="order-details-timeline">{history.map((event, index) => <li key={event.id || `${event.change_timestamp}-${index}`}><span className="order-details-event-dot" aria-hidden="true" /><strong>{event.status_text}</strong><div><span>{event.changed_by_name}</span><time dateTime={event.change_timestamp || undefined}>{formatDateTime(event.change_timestamp)}</time></div></li>)}</ol> : <EmptyState title="Sem eventos no histórico" description="As mudanças de status deste pedido aparecem aqui." />)}
                </section>)}
            </div>
        </> : <div className="order-details-content"><Skeleton label="Carregando detalhes do pedido" /></div>}
    </Modal>;
}
