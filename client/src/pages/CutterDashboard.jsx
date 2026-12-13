import { pluralize } from '../utils/format.js';
import { PageHeader, KpiCard } from '../components/oryon/ui';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { Icons } from '../components/Icons';
import { appConfig } from '../config/appConfig';
import { useAuth } from '../context/AuthContext';
import { buildCuttingFabricTabs, normalizeCuttingKey } from '../utils/cuttingGrouping';
import { buildCuttingPlan, buildCuttingPlanProposals, getEffectiveCuttingArea } from '../utils/cuttingPlanner';
import { buildCuttingPlanPrintHtml } from '../utils/cuttingPlanPrint';
import { chooseCuttingLayersAlert, chooseCuttingPlanAlert } from '../utils/alerts';
import '../styles/CutterPreview.css';

const DEFAULT_CUTTING_SETTINGS = {
    table: { width: 180, height: 280 },
    fabricWidths: {}
};
function formatCentimeters(value) {
    return Number(value || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
}

function parseCentimeters(value) {
    const parsed = Number(String(value ?? '').trim().replace(',', '.'));
    return Math.round(parsed * 10) / 10;
}

function parseDate(value) {
    if (!value) return null;
    const parts = String(value).split('-');
    const date = parts.length === 3
        ? new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]), 12, 0, 0))
        : new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value) {
    const date = parseDate(value);
    return date ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : 'Sem prazo';
}

function getDeadlineState(value) {
    const date = parseDate(value);
    if (!date) return { label: 'Sem prazo', tone: 'neutral' };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(date);
    target.setHours(0, 0, 0, 0);
    const diffDays = Math.round((target.getTime() - today.getTime()) / 86400000);

    if (diffDays < 0) return { label: 'Atrasado', tone: 'danger' };
    if (diffDays === 0) return { label: 'Hoje', tone: 'danger' };
    if (diffDays === 1) return { label: 'Amanhã', tone: 'warning' };
    return { label: formatDate(value), tone: 'neutral' };
}

function getOrderUrgency(order) {
    const deadline = getDeadlineState(order.delivery_date);
    if (order.priority === 'high') return { label: 'Urgente', tone: 'danger' };
    if (deadline.tone === 'danger') return { label: deadline.label, tone: 'danger' };
    if (deadline.tone === 'warning') return { label: deadline.label, tone: 'warning' };
    return null;
}

function gradeTotal(grade = []) {
    return grade.reduce((sum, item) => sum + (Number(item.quantidade) || 0), 0);
}

function getOrderSelectionKey(order) {
    return `${order.id_pedido}-${order.modelingLabel || ''}-${order.fabricLabel || ''}-${order.produto?.nome_produto || ''}-${order.produto?.tecido || ''}`;
}

function GradePills({ grade, compact = false }) {
    if (!grade || grade.length === 0) {
        return (
            <span className={`inline-flex rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 font-black text-amber-700 dark:text-amber-300 ${
                compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm'
            }`}>
                Grade não informada
            </span>
        );
    }

    return (
        <div className="flex flex-wrap gap-1.5">
            {(grade || []).map(({ tamanho, quantidade }) => (
                <span
                    key={tamanho}
                    className={`inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 font-black text-slate-800 dark:text-slate-100 ${
                        compact ? 'px-2 py-1 text-xs' : 'px-2.5 py-1.5 text-sm'
                    }`}
                >
                    <span>{tamanho}</span>
                    <span className="cutter-accent-text text-brandLink">{quantidade}</span>
                </span>
            ))}
        </div>
    );
}

function DeadlineBadge({ order }) {
    const deadline = getDeadlineState(order.delivery_date);
    const urgency = getOrderUrgency(order);
    const tone = urgency?.tone || deadline.tone;
    const label = urgency?.label || deadline.label;
    const className = tone === 'danger'
        ? 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'
        : tone === 'warning'
          ? 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
          : 'border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

    return (
        <span className={`rounded-md border px-2 py-1 text-[11px] font-black uppercase ${className}`}>
            {label}
        </span>
    );
}

function OrderCard({ order, selected, onToggle, onOpen }) {
    const urgent = Boolean(getOrderUrgency(order));

    return (
        <article
            role="button"
            tabIndex={0}
            onClick={() => onOpen(order)}
            onKeyDown={(event) => {
                if (event.key === 'Enter') onOpen(order);
            }}
            className={`cutter-order-card w-full rounded-lg border bg-white dark:bg-slate-900 p-4 text-left shadow-sm transition active:scale-[0.99] ${
                urgent ? 'border-red-200 dark:border-red-500/30 ring-1 ring-red-100 dark:ring-red-500/30' : 'border-slate-200 dark:border-slate-700/80'
            }`}
        >
            <div className="mb-3 flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="cutter-accent-text text-xs font-black uppercase tracking-wide text-brandLink">
                        {order.tracking_code || `#${order.id_pedido}`}
                    </p>
                    <h4 className="mt-0.5 truncate text-base font-black text-slate-950 dark:text-slate-100">{order.cliente || 'Cliente não informado'}</h4>
                    <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-300">{order.modelingLabel || order.produto?.nome_produto || 'Produto não informado'}</p>
                </div>
                <div className="flex shrink-0 items-start gap-2">
                    <DeadlineBadge order={order} />
                    <span
                        role="checkbox"
                        aria-checked={selected}
                        tabIndex={0}
                        onClick={(event) => {
                            event.stopPropagation();
                            onToggle(order);
                        }}
                        onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                event.stopPropagation();
                                onToggle(order);
                            }
                        }}
                        className={`flex h-9 w-9 items-center justify-center rounded-md border text-base font-black ${
                            selected ? 'cutter-accent-button border-brandLink bg-brand text-brandInk' : 'border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-transparent'
                        }`}
                    >
                        <Icons.Check />
                    </span>
                </div>
            </div>

            <div className="cutter-order-meta mb-3 grid grid-cols-2 gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                <span className="rounded-md bg-slate-50 dark:bg-slate-800 px-2 py-1">Malha: {order.produto?.tecido || order.fabricLabel || '-'}</span>
                <span className="rounded-md bg-slate-50 dark:bg-slate-800 px-2 py-1">Cor: {order.cor_tecido || 'Não informada'}</span>
            </div>

            <GradePills grade={order.grade} compact />

            <div className="cutter-order-footer mt-3 flex items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-700/80 pt-3">
                <span className="text-sm font-black text-slate-900 dark:text-slate-100">{pluralize(order.totalPieces || gradeTotal(order.grade), 'peça')}</span>
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">Prazo {formatDate(order.delivery_date)}</span>
            </div>
        </article>
    );
}

function printCuttingPlan(plan, selectedOrders) {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return false;

    printWindow.document.write(buildCuttingPlanPrintHtml(plan, selectedOrders));
    printWindow.document.close();
    return true;
}

function OrderDetails({ order, apiBaseUrl, completing, onClose, onComplete }) {
    if (!order) return null;

    const imageUrl = order.layout_path ? `${apiBaseUrl}/uploads/${order.layout_path}` : '';
    const finishes = order.produto?.acabamentos || [];
    const canCompleteCutting = order.can_concluir_corte !== false;

    return (
        <div className="fixed inset-0 z-[1000] flex items-end bg-slate-950/60 sm:items-center sm:p-6" onClick={onClose}>
            <section
                className="max-h-[94dvh] w-full overflow-y-auto rounded-t-2xl bg-white dark:bg-slate-900 shadow-2xl sm:mx-auto sm:max-w-3xl sm:rounded-2xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-4 py-4">
                    <div className="min-w-0">
                        <p className="cutter-accent-text text-xs font-black uppercase tracking-wider text-brandLink">{order.tracking_code || `#${order.id_pedido}`}</p>
                        <h3 className="truncate text-lg font-black text-slate-950 dark:text-slate-100">{order.cliente || 'Cliente não informado'}</h3>
                        <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{order.modelingLabel || order.produto?.nome_produto || 'Produto não informado'}</p>
                    </div>
                    <button type="button" onClick={onClose} className="h-10 w-10 rounded-md text-2xl font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
                        x
                    </button>
                </div>

                <div className="grid gap-5 p-4 sm:p-5 md:grid-cols-[minmax(0,1fr)_290px]">
                    <div>
                        <p className="mb-2 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Layout / anexo</p>
                        {imageUrl ? (
                            <img
                                src={imageUrl}
                                alt={`Layout do pedido ${order.tracking_code || order.id_pedido}`}
                                className="max-h-[430px] w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 object-contain"
                            />
                        ) : (
                            <div className="flex min-h-[220px] items-center justify-center rounded-lg border border-dashed border-slate-300 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-6 text-center text-sm font-bold text-slate-400">
                                Nenhum layout anexado a este pedido.
                            </div>
                        )}
                    </div>

                    <aside className="space-y-4">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 p-3">
                            <p className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Produção</p>
                            <p className="mt-1 font-black text-slate-950 dark:text-slate-100">{order.produto?.nome_produto || order.modelingLabel || '-'}</p>
                            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{order.produto?.tecido || order.fabricLabel || '-'}</p>
                            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Cor: {order.cor_tecido || 'Não informada'}</p>
                            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">Status: {order.status || '-'}</p>
                            {finishes.length > 0 && <p className="mt-1 text-xs font-bold text-slate-500 dark:text-slate-400">{finishes.join(' | ')}</p>}
                        </div>

                        <div>
                            <p className="mb-2 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Grade completa</p>
                            <GradePills grade={order.grade} />
                        </div>

                        <div className="grid grid-cols-2 gap-3 rounded-lg bg-slate-50 dark:bg-slate-800 p-3">
                            <div>
                                <p className="text-[11px] font-black uppercase text-slate-400">Prazo</p>
                                <p className="font-black text-slate-900 dark:text-slate-100">{formatDate(order.delivery_date)}</p>
                            </div>
                            <div>
                                <p className="text-[11px] font-black uppercase text-slate-400">Peças</p>
                                <p className="font-black text-slate-900 dark:text-slate-100">{order.totalPieces || gradeTotal(order.grade)}</p>
                            </div>
                        </div>

                        {order.observacao && (
                            <div>
                                <p className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Observações</p>
                                <p className="mt-1 whitespace-pre-wrap rounded-lg border border-slate-200 dark:border-slate-700/80 p-3 text-sm text-slate-700 dark:text-slate-300">{order.observacao}</p>
                            </div>
                        )}

                        {order.url_referencia && (
                            <a
                                href={order.url_referencia}
                                target="_blank"
                                rel="noreferrer"
                                className="cutter-accent-soft block rounded-lg border border-brandLink bg-brandSoft px-4 py-3 text-center text-sm font-black text-brandLink"
                            >
                                Abrir referência
                            </a>
                        )}
                    </aside>
                </div>

                <div className="sticky bottom-0 border-t border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4">
                    {!canCompleteCutting && (
                        <p className="mb-3 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-sm font-bold text-amber-800 dark:text-amber-300">
                            Este pedido está em outra etapa da produção. Ele aparece porque é real, mas não pode ser concluído pelo corte neste status.
                        </p>
                    )}
                    <button
                        type="button"
                        disabled={completing || !canCompleteCutting}
                        onClick={() => onComplete(order)}
                        className="h-12 w-full rounded-lg bg-green-600 px-4 text-base font-black uppercase text-white shadow-sm hover:bg-green-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                    >
                        {completing ? 'Concluindo corte...' : 'Concluir corte deste pedido'}
                    </button>
                </div>
            </section>
        </div>
    );
}

export default function CutterDashboard({ preview = false, modern = false }) {
    const { token, API_BASE_URL } = useAuth();
    const [orders, setOrders] = useState([]);
    const [selectedFabricId, setSelectedFabricId] = useState('');
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [notice, setNotice] = useState('');
    const [completingOrderId, setCompletingOrderId] = useState(null);
    const [selectedCuttingKeys, setSelectedCuttingKeys] = useState([]);
    const [cuttingSettings, setCuttingSettings] = useState(DEFAULT_CUTTING_SETTINGS);
    const [settingsLoaded, setSettingsLoaded] = useState(false);
    const [settingsLoadError, setSettingsLoadError] = useState('');
    const [settingsOpen, setSettingsOpen] = useState(false);
    const [settingsSaving, setSettingsSaving] = useState(false);
    const [settingsError, setSettingsError] = useState('');
    const [settingsDraft, setSettingsDraft] = useState({
        fabricId: '',
        fabricName: '',
        fabricWidth: '180',
        tableWidth: '180',
        tableLength: '280',
        originalFabricWidth: 180,
        originalTableWidth: 180,
        originalTableLength: 280
    });
    const settingsRevisionRef = useRef(0);
    const fabricTabsRef = useRef(null);
    const useModernCutting = preview || modern;
    const previewTheme = appConfig.theme === 'monochrome'
        ? 'cutter-preview--monochrome'
        : 'cutter-preview--default';

    const centerFabricTab = (button) => {
        if (!useModernCutting || !fabricTabsRef.current || !button) return;

        const containerRect = fabricTabsRef.current.getBoundingClientRect();
        const buttonRect = button.getBoundingClientRect();
        const left = Math.max(0, fabricTabsRef.current.scrollLeft
            + buttonRect.left
            - containerRect.left
            - ((fabricTabsRef.current.clientWidth - buttonRect.width) / 2));
        const reduceMotion = typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        fabricTabsRef.current.scrollTo({
            left,
            behavior: reduceMotion ? 'auto' : 'smooth'
        });
    };

    useEffect(() => {
        let isActive = true;
        let requestInFlight = false;

        const loadOrders = async () => {
            if (requestInFlight) return;
            requestInFlight = true;

            try {
                const response = await axios.get(`${API_BASE_URL}/corte/pedidos`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (!isActive) return;
                const loadedOrders = Array.isArray(response.data) ? response.data : [];
                const availableFabrics = buildCuttingFabricTabs(loadedOrders);
                setOrders(loadedOrders);
                setSelectedFabricId((current) => (
                    availableFabrics.some((fabric) => fabric.id === current)
                        ? current
                        : (availableFabrics[0]?.id || '')
                ));
                setLoadError('');
            } catch (error) {
                if (!isActive) return;
                console.error('Erro ao carregar pedidos reais do corte:', error);
                setOrders([]);
                setLoadError('Não foi possível carregar os pedidos reais do corte. Verifique a conexão com a API.');
            } finally {
                if (isActive) setLoading(false);
                requestInFlight = false;
            }
        };

        if (token) {
            loadOrders();
            const pollingId = window.setInterval(loadOrders, 15000);
            return () => {
                isActive = false;
                window.clearInterval(pollingId);
            };
        }

        return () => {
            isActive = false;
        };
    }, [API_BASE_URL, token]);

    useEffect(() => {
        let isActive = true;
        let requestInFlight = false;
        let hasLoadedSettings = false;

        const loadCuttingSettings = async () => {
            if (requestInFlight) return;
            requestInFlight = true;
            const requestRevision = settingsRevisionRef.current;
            try {
                const response = await axios.get(`${API_BASE_URL}/corte/configuracoes`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (!isActive || requestRevision !== settingsRevisionRef.current) return;

                const table = response.data?.mesa || {};
                const fabricWidths = Object.fromEntries((response.data?.malhas || []).map((fabric) => [
                    fabric.malha_key,
                    Number(fabric.largura_cm) || 180
                ]));
                setCuttingSettings({
                    table: {
                        width: Number(table.largura_cm) || 180,
                        height: Number(table.comprimento_cm) || 280
                    },
                    fabricWidths
                });
                hasLoadedSettings = true;
                setSettingsLoaded(true);
                setSettingsLoadError('');
            } catch (error) {
                if (!isActive) return;
                console.error('Erro ao carregar medidas do corte:', error);
                if (hasLoadedSettings) {
                    setSettingsLoadError('Não foi possível atualizar as medidas agora. O sistema mantém a última configuração carregada.');
                } else {
                    setSettingsLoaded(false);
                    setSettingsLoadError('Não foi possível carregar as medidas da mesa e das malhas. O PDF está bloqueado para evitar um corte incorreto.');
                }
            } finally {
                requestInFlight = false;
            }
        };

        if (token) {
            loadCuttingSettings();
            const pollingId = window.setInterval(loadCuttingSettings, 15000);
            return () => {
                isActive = false;
                window.clearInterval(pollingId);
            };
        }

        return () => {
            isActive = false;
        };
    }, [API_BASE_URL, token]);

    const fabricTabs = useMemo(() => buildCuttingFabricTabs(orders), [orders]);
    const activeFabric = fabricTabs.find((tab) => tab.id === selectedFabricId) || fabricTabs[0] || null;
    const totalOrders = useMemo(() => new Set(fabricTabs.flatMap((tab) => (
        tab.modelings.flatMap((group) => group.orders.map((order) => order.id_pedido))
    ))).size, [fabricTabs]);
    const totalPieces = fabricTabs.reduce((sum, tab) => sum + tab.totalPieces, 0);
    const urgentOrders = fabricTabs.reduce((sum, tab) => sum + tab.modelings.reduce((groupSum, group) => (
        groupSum + group.orders.filter((order) => Boolean(getOrderUrgency(order))).length
    ), 0), 0);
    const selectedCuttingOrders = useMemo(() => {
        const keys = new Set(selectedCuttingKeys);
        return fabricTabs.flatMap((tab) => tab.modelings.flatMap((group) => group.orders)).filter((order) => keys.has(getOrderSelectionKey(order)));
    }, [fabricTabs, selectedCuttingKeys]);
    const selectedPlanFabricKey = selectedCuttingOrders[0]
        ? normalizeCuttingKey(selectedCuttingOrders[0].fabricLabel)
        : activeFabric?.id;
    const selectedFabricWidth = cuttingSettings.fabricWidths[selectedPlanFabricKey] || 180;
    const effectiveCuttingArea = useMemo(() => (
        getEffectiveCuttingArea(cuttingSettings.table, selectedFabricWidth)
    ), [cuttingSettings.table, selectedFabricWidth]);
    const cuttingPlans = useMemo(() => (
        selectedCuttingOrders.length && settingsLoaded
            ? buildCuttingPlanProposals(selectedCuttingOrders, effectiveCuttingArea)
            : null
    ), [effectiveCuttingArea, selectedCuttingOrders, settingsLoaded]);
    const cuttingPlan = cuttingPlans?.economy || null;
    const activeFabricWidth = activeFabric ? (cuttingSettings.fabricWidths[activeFabric.id] || 180) : 180;
    const activeCuttingArea = getEffectiveCuttingArea(cuttingSettings.table, activeFabricWidth);
    const isEditingActiveFabric = Boolean(
        settingsOpen && activeFabric && settingsDraft.fabricId === activeFabric.id
    );
    const hasUnsavedSettings = isEditingActiveFabric && (
        settingsDraft.fabricWidth !== String(settingsDraft.originalFabricWidth)
        || settingsDraft.tableWidth !== String(settingsDraft.originalTableWidth)
        || settingsDraft.tableLength !== String(settingsDraft.originalTableLength)
    );

    const saveCuttingSettings = async (event) => {
        event.preventDefault();
        if (!activeFabric || settingsDraft.fabricId !== activeFabric.id) {
            setSettingsOpen(false);
            setSettingsError('');
            setNotice('A malha ativa mudou. Abra novamente os ajustes antes de salvar.');
            return;
        }

        const fabricWidth = parseCentimeters(settingsDraft.fabricWidth);
        const tableWidth = parseCentimeters(settingsDraft.tableWidth);
        const tableLength = parseCentimeters(settingsDraft.tableLength);
        const dimensions = [fabricWidth, tableWidth, tableLength];
        if (dimensions.some((value) => !Number.isFinite(value) || value < 30 || value > 5000)) {
            setSettingsError('Informe medidas válidas entre 30 e 5000 cm.');
            return;
        }

        const tableChanged = tableWidth !== settingsDraft.originalTableWidth
            || tableLength !== settingsDraft.originalTableLength;
        const fabricChanged = fabricWidth !== settingsDraft.originalFabricWidth;
        if (!tableChanged && !fabricChanged) {
            setSettingsOpen(false);
            return;
        }

        setSettingsSaving(true);
        setSettingsError('');
        settingsRevisionRef.current += 1;
        try {
            const requests = [];
            if (tableChanged) {
                requests.push(axios.put(`${API_BASE_URL}/corte/configuracoes/mesa`, {
                    mesa_largura_cm: tableWidth,
                    mesa_comprimento_cm: tableLength
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                }).then(() => ({ type: 'table' })));
            }
            if (fabricChanged) {
                requests.push(axios.put(`${API_BASE_URL}/corte/configuracoes/malha`, {
                    malha_nome: settingsDraft.fabricName,
                    malha_largura_cm: fabricWidth
                }, {
                    headers: { Authorization: `Bearer ${token}` }
                }).then(() => ({ type: 'fabric' })));
            }

            const results = await Promise.allSettled(requests);
            settingsRevisionRef.current += 1;
            const savedTypes = results
                .filter((result) => result.status === 'fulfilled')
                .map((result) => result.value.type);
            const failed = results.find((result) => result.status === 'rejected');

            if (savedTypes.includes('table')) {
                setCuttingSettings((current) => ({
                    ...current,
                    table: { width: tableWidth, height: tableLength }
                }));
            }
            if (savedTypes.includes('fabric')) {
                setCuttingSettings((current) => ({
                    ...current,
                    fabricWidths: { ...current.fabricWidths, [settingsDraft.fabricId]: fabricWidth }
                }));
            }

            if (failed) {
                const message = failed.reason?.response?.data?.error || 'Não foi possível salvar todas as medidas do corte.';
                setSettingsError(savedTypes.length ? `Uma parte foi salva. ${message}` : message);
                return;
            }

            setSettingsLoaded(true);
            setSettingsLoadError('');
            setSettingsOpen(false);
            setNotice(`Medidas atualizadas para ${settingsDraft.fabricName}.`);
        } catch (error) {
            console.error('Erro ao salvar medidas do corte:', error);
            setSettingsError(error.response?.data?.error || 'Não foi possível salvar as medidas do corte.');
        } finally {
            setSettingsSaving(false);
        }
    };

    const completeOrder = async (order) => {
        const label = order.tracking_code || `#${order.id_pedido}`;
        const confirmed = window.confirm(`Confirmar corte concluído do pedido ${label}? Ele sairá da fila de corte e irá para Costura Iniciada.`);
        if (!confirmed) return;

        setCompletingOrderId(order.id_pedido);
        setNotice('');

        try {
            await axios.post(
                `${API_BASE_URL}/corte/arquivar`,
                { id_pedido: order.id_pedido },
                { headers: { Authorization: `Bearer ${token}` } }
            );

            setOrders((current) => current.filter((item) => item.id_pedido !== order.id_pedido));
            setSelectedOrder(null);
            setSelectedCuttingKeys((current) => current.filter((key) => key !== getOrderSelectionKey(order)));
            setNotice(`Pedido ${label} concluído e enviado para Costura Iniciada.`);
        } catch (error) {
            console.error('Erro ao concluir pedido no corte:', error);
            setNotice('Não foi possível concluir este pedido. Tente novamente.');
        } finally {
            setCompletingOrderId(null);
        }
    };

    const toggleCuttingSelection = (order) => {
        const key = getOrderSelectionKey(order);
        const alreadySelected = selectedCuttingKeys.includes(key);
        const firstSelected = selectedCuttingOrders[0];
        if (!alreadySelected && firstSelected && (
            firstSelected.fabricLabel !== order.fabricLabel || firstSelected.modelingLabel !== order.modelingLabel
        )) {
            setNotice('Selecione apenas pedidos da mesma malha e modelagem para gerar um plano de corte.');
            return;
        }

        setSelectedCuttingKeys((current) => (
            current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
        ));
        setNotice('');
    };

    const handlePrintCuttingPlan = async () => {
        if (settingsSaving || hasUnsavedSettings) {
            setNotice('Salve ou cancele os ajustes de medida antes de gerar o PDF.');
            return;
        }

        if (!cuttingPlan || cuttingPlan.shortages.length > 0) {
            setNotice('Não foi possível gerar o PDF porque ainda existem peças sem encaixe no plano.');
            return;
        }

        const strategy = await chooseCuttingPlanAlert(cuttingPlans);
        if (!strategy) return;

        const automaticPlan = cuttingPlans[strategy];
        const layerCounts = await chooseCuttingLayersAlert(automaticPlan);
        if (layerCounts === null) return;

        const layersUnchanged = layerCounts.length === automaticPlan.spreads.length
            && layerCounts.every((layers, index) => layers === automaticPlan.spreads[index].layers);
        const selectedPlan = layersUnchanged
            ? automaticPlan
            : buildCuttingPlan(
                selectedCuttingOrders,
                'manual-layers',
                effectiveCuttingArea,
                {
                    layerCounts,
                    sizeGroups: automaticPlan.spreads.map((spread) => spread.sizes),
                    allowTransformations: automaticPlan.allowTransformations
                }
            );
        if (selectedPlan.shortages.length > 0) {
            setNotice('Não foi possível gerar o PDF porque ainda existem peças sem encaixe no plano escolhido.');
            return;
        }

        const opened = printCuttingPlan(selectedPlan, selectedCuttingOrders);
        if (!opened) setNotice('O navegador bloqueou a janela de impressão. Libere pop-ups para gerar o PDF do corte.');
    };

    return (
        <main className={`${useModernCutting ? `cutter-preview ${previewTheme}` : ''} min-h-screen bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 ${cuttingPlan ? 'pb-44' : ''}`}>
            <div className="cutter-workspace">
                <PageHeader title="Corte PCP" description="Planejamento e acompanhamento da fila de corte" icon={<Icons.Cutter />} actions={<>{preview && <span className="cutter-preview-badge">Ambiente de teste</span>}</>} />

                <section className="ds-kpi-grid max-md:pt-4">
                    <KpiCard label="Pedidos" value={totalOrders} icon={<Icons.Orders />} />
                    <KpiCard label="Peças" value={totalPieces} icon={<Icons.Box />} />
                    <KpiCard label="Atenção" value={urgentOrders} icon={<Icons.Alert />} />
                </section>

                {notice && (
                    <p className={`mb-4 rounded-lg border px-4 py-3 text-sm font-bold ${
                        notice.startsWith('Não') ? 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300' : 'border-green-200 dark:border-green-500/30 bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-300'
                    }`}>
                        {notice}
                    </p>
                )}

                {loadError && (
                    <p className="mb-4 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3 text-sm font-bold text-red-700 dark:text-red-300">
                        {loadError}
                    </p>
                )}

                {loading && <p className="cutter-accent-soft rounded-lg bg-brandSoft p-4 text-sm font-bold text-brandLink">Carregando pedidos reais liberados para corte...</p>}

                {!loading && !loadError && fabricTabs.length === 0 && (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-8 text-center text-sm font-bold text-slate-500 dark:text-slate-400">
                        Nenhum pedido liberado para corte.
                    </div>
                )}

                {fabricTabs.length > 0 && (
                    <>
                        <nav ref={fabricTabsRef} className="cutter-fabric-tabs -mx-3 mb-4 overflow-x-auto px-3" aria-label="Malhas com pedidos ativos no corte">
                            <div className="flex min-w-max gap-2">
                                {fabricTabs.map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={(event) => {
                                            setSelectedFabricId(tab.id);
                                            setSettingsOpen(false);
                                            setSettingsError('');
                                            centerFabricTab(event.currentTarget);
                                        }}
                                        className={`rounded-lg border px-4 py-3 text-sm font-black transition ${
                                            activeFabric?.id === tab.id
                                                ? 'cutter-accent-button border-brandLink bg-brand text-brandInk shadow-sm'
                                                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                                        }`}
                                    >
                                        {tab.label}
                                        <span className={`ml-2 rounded-md px-2 py-1 text-xs ${activeFabric?.id === tab.id ? 'bg-white/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                                            {tab.orderCount}
                                        </span>
                                    </button>
                                ))}
                            </div>
                        </nav>

                        {activeFabric && (
                            <section className="cutter-active-fabric space-y-4">
                                <div className="cutter-fabric-summary rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-sm">
                                    <div className="mb-3 flex items-center justify-between gap-3">
                                        <div>
                                            <p className="cutter-accent-text text-xs font-black uppercase tracking-widest text-brandLink">Malha na mesa</p>
                                            <h2 className="text-2xl font-black text-slate-950 dark:text-slate-100">{activeFabric.label}</h2>
                                        </div>
                                        <span className="cutter-accent-soft rounded-md bg-brandSoft px-3 py-2 text-sm font-black text-brandLink">
                                            {pluralize(activeFabric.totalPieces, 'peça')}
                                        </span>
                                    </div>
                                    <GradePills grade={activeFabric.gradeTotals} compact />

                                    <div className="mt-4 border-t border-slate-200 dark:border-slate-700/80 pt-4">
                                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                            <div>
                                                <p className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">Área útil do corte</p>
                                                <p className="mt-1 text-base font-black text-slate-950 dark:text-slate-100">
                                                    {formatCentimeters(activeCuttingArea.width)} × {formatCentimeters(activeCuttingArea.height)} cm
                                                </p>
                                                <p className="mt-0.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                                                    Malha {formatCentimeters(activeFabricWidth)} cm · Mesa {formatCentimeters(cuttingSettings.table.width)} × {formatCentimeters(cuttingSettings.table.height)} cm
                                                </p>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={!settingsLoaded}
                                                onClick={() => {
                                                    if (!isEditingActiveFabric) {
                                                        setSettingsDraft({
                                                            fabricId: activeFabric.id,
                                                            fabricName: activeFabric.label,
                                                            fabricWidth: String(activeFabricWidth),
                                                            tableWidth: String(cuttingSettings.table.width),
                                                            tableLength: String(cuttingSettings.table.height),
                                                            originalFabricWidth: activeFabricWidth,
                                                            originalTableWidth: cuttingSettings.table.width,
                                                            originalTableLength: cuttingSettings.table.height
                                                        });
                                                    }
                                                    setSettingsOpen(!isEditingActiveFabric);
                                                    setSettingsError('');
                                                }}
                                                className="cutter-settings-trigger inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-4 text-sm font-black text-slate-700 dark:text-slate-300 transition hover:border-brandLink hover:bg-brandSoft hover:text-brandLink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                                            >
                                                <Icons.Edit />
                                                Ajustar medidas
                                            </button>
                                        </div>

                                        {settingsLoadError && (
                                            <p className="mt-3 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2 text-sm font-bold text-red-700 dark:text-red-300">
                                                {settingsLoadError}
                                            </p>
                                        )}

                                        {isEditingActiveFabric && (
                                            <form onSubmit={saveCuttingSettings} className="cutter-settings-form mt-4 border-t border-slate-200 dark:border-slate-700/80 pt-4">
                                                <div className="grid gap-3 sm:grid-cols-3">
                                                    <label className="block text-sm font-black text-slate-700 dark:text-slate-300">
                                                        Largura da malha
                                                        <span className="relative mt-1 block">
                                                            <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                value={settingsDraft.fabricWidth}
                                                                onChange={(event) => setSettingsDraft((current) => ({ ...current, fabricWidth: event.target.value }))}
                                                                className="cutter-accent-field h-12 w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 pr-12 text-base font-black text-slate-950 dark:text-slate-100 outline-none transition focus:border-brandLink focus:ring-2 focus:ring-brandSoft"
                                                                aria-label={`Largura da malha ${activeFabric.label} em centímetros`}
                                                            />
                                                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-slate-400">cm</span>
                                                        </span>
                                                    </label>
                                                    <label className="block text-sm font-black text-slate-700 dark:text-slate-300">
                                                        Largura da mesa
                                                        <span className="relative mt-1 block">
                                                            <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                value={settingsDraft.tableWidth}
                                                                onChange={(event) => setSettingsDraft((current) => ({ ...current, tableWidth: event.target.value }))}
                                                                className="cutter-accent-field h-12 w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 pr-12 text-base font-black text-slate-950 dark:text-slate-100 outline-none transition focus:border-brandLink focus:ring-2 focus:ring-brandSoft"
                                                                aria-label="Largura da mesa em centímetros"
                                                            />
                                                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-slate-400">cm</span>
                                                        </span>
                                                    </label>
                                                    <label className="block text-sm font-black text-slate-700 dark:text-slate-300">
                                                        Comprimento da mesa
                                                        <span className="relative mt-1 block">
                                                            <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                value={settingsDraft.tableLength}
                                                                onChange={(event) => setSettingsDraft((current) => ({ ...current, tableLength: event.target.value }))}
                                                                className="cutter-accent-field h-12 w-full rounded-lg border border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 pr-12 text-base font-black text-slate-950 dark:text-slate-100 outline-none transition focus:border-brandLink focus:ring-2 focus:ring-brandSoft"
                                                                aria-label="Comprimento da mesa em centímetros"
                                                            />
                                                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-bold text-slate-400">cm</span>
                                                        </span>
                                                    </label>
                                                </div>

                                                {settingsError && (
                                                    <p className="mt-3 text-sm font-bold text-red-700 dark:text-red-300">{settingsError}</p>
                                                )}

                                                <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setSettingsDraft({
                                                                fabricId: activeFabric.id,
                                                                fabricName: activeFabric.label,
                                                                fabricWidth: String(activeFabricWidth),
                                                                tableWidth: String(cuttingSettings.table.width),
                                                                tableLength: String(cuttingSettings.table.height),
                                                                originalFabricWidth: activeFabricWidth,
                                                                originalTableWidth: cuttingSettings.table.width,
                                                                originalTableLength: cuttingSettings.table.height
                                                            });
                                                            setSettingsOpen(false);
                                                            setSettingsError('');
                                                        }}
                                                        className="h-11 rounded-lg border border-slate-300 dark:border-slate-700/80 px-4 text-sm font-black text-slate-700 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.98]"
                                                    >
                                                        Cancelar
                                                    </button>
                                                    <button
                                                        type="submit"
                                                        disabled={settingsSaving}
                                                        className="cutter-accent-button h-11 rounded-lg bg-brand px-5 text-sm font-black text-brandInk shadow-sm transition hover:bg-brand active:scale-[0.98] disabled:cursor-wait disabled:bg-slate-400"
                                                    >
                                                        {settingsSaving ? 'Salvando...' : 'Salvar medidas'}
                                                    </button>
                                                </div>
                                            </form>
                                        )}
                                    </div>
                                </div>

                                {activeFabric.modelings.map((group) => (
                                    <article key={group.id} className="cutter-modeling rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-100 dark:bg-slate-800 p-3 shadow-sm">
                                        <div className="mb-3 flex items-start justify-between gap-3">
                                            <div>
                                                <h3 className="text-xl font-black text-slate-950 dark:text-slate-100">{group.label}</h3>
                                                <p className="text-sm font-bold text-slate-500 dark:text-slate-400">
                                                    {group.orderCount} pedido{group.orderCount === 1 ? '' : 's'} · {pluralize(group.totalPieces, 'peça')}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="mb-3">
                                            <GradePills grade={group.gradeTotals} compact />
                                        </div>

                                        <div className="cutter-order-grid grid gap-3 lg:grid-cols-2">
                                            {group.orders.map((order) => (
                                                <OrderCard
                                                    key={`${order.id_pedido}-${order.produto?.nome_produto}-${order.produto?.tecido}`}
                                                    order={order}
                                                    selected={selectedCuttingKeys.includes(getOrderSelectionKey(order))}
                                                    onToggle={toggleCuttingSelection}
                                                    onOpen={setSelectedOrder}
                                                />
                                            ))}
                                        </div>
                                    </article>
                                ))}
                            </section>
                        )}
                    </>
                )}
            </div>

            {cuttingPlan && (
                <aside className="cutter-selection-bar fixed inset-x-0 bottom-0 z-[900] border-t border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 shadow-2xl">
                    <div className="mx-auto grid max-w-6xl gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                        <div>
                            <p className="cutter-accent-text text-xs font-black uppercase tracking-widest text-brandLink">Plano de enfesto</p>
                            <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                                {selectedCuttingOrders.length} pedido{selectedCuttingOrders.length === 1 ? '' : 's'} · {pluralize(cuttingPlan.totalPieces, 'peça')} · {cuttingPlan.spreads.length} enfesto{cuttingPlan.spreads.length === 1 ? '' : 's'}
                            </p>
                            <GradePills grade={cuttingPlan.gradeTotals} compact />
                            {cuttingPlan.shortages.length > 0 && (
                                <p className="mt-2 rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                                    Sem encaixe para: {cuttingPlan.shortages.map((item) => `${item.tamanho} ${item.quantidade}`).join(', ')}
                                </p>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => setSelectedCuttingKeys([])} className="h-11 rounded-lg border border-slate-300 dark:border-slate-700/80 px-4 text-sm font-black text-slate-700 dark:text-slate-300">
                                Limpar
                            </button>
                            <button
                                type="button"
                                disabled={settingsSaving || hasUnsavedSettings}
                                onClick={handlePrintCuttingPlan}
                                className="cutter-accent-button h-11 rounded-lg bg-brand px-4 text-sm font-black text-brandInk shadow-sm hover:bg-brand disabled:cursor-not-allowed disabled:bg-slate-400"
                            >
                                Gerar PDF
                            </button>
                        </div>
                    </div>
                </aside>
            )}

            <OrderDetails
                order={selectedOrder}
                apiBaseUrl={API_BASE_URL}
                completing={selectedOrder && completingOrderId === selectedOrder.id_pedido}
                onClose={() => setSelectedOrder(null)}
                onComplete={completeOrder}
            />
        </main>
    );
}
