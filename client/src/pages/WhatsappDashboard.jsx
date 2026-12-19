import ThemeToggle from '../components/ThemeToggle';
import LoadingSpinner from '../components/oryon/LoadingSpinner';
import { PageContainer, PageHeader } from '../components/oryon/ui';
import { MobileHeaderSlotContext } from '../context/MobileHeaderSlotContext';
import '../styles/app-shell.css';
import { Icons } from '../components/Icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Modal from '../components/Modal';
import MetaPurchasesPanel from '../components/MetaPurchasesPanel';
import { compressImageSafe } from '../utils/helpers';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { appConfig } from '../config/appConfig';
import { filterMetaLeads, formatMetaDate } from '../utils/metaDashboard';

const IS_ATOS = appConfig.orderPrefix === 'ATOS';



const STATUS_META = {
    open: {
        label: 'Conectado',
        badge: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-500/30',
        dot: 'bg-emerald-500',
        panel: 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    },
    connecting: {
        label: 'Aguardando Leitura',
        badge: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-200 dark:ring-amber-500/30',
        dot: 'bg-amber-500',
        panel: 'border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
    },
    close: {
        label: 'Desconectado',
        badge: 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 ring-red-200 dark:ring-red-500/30',
        dot: 'bg-red-500',
        panel: 'border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300'
    }
};

function normalizeStatus(value) {
    const status = String(value || 'close').toLowerCase();
    if (status.includes('open') || status.includes('connected')) return 'open';
    if (status.includes('connecting') || status.includes('pairing') || status.includes('qrcode')) return 'connecting';
    return 'close';
}

function normalizeQrImage(value) {
    if (!value) return '';
    if (value.startsWith('data:image')) return value;
    return `data:image/png;base64,${value.replace(/^base64,/, '')}`;
}

function formatPhone(phone) {
    const digits = String(phone || '').replace(/\D/g, '');
    const match = digits.match(/^55(\d{2})(\d{4,5})(\d{4})$/);
    if (match) return `+55 (${match[1]}) ${match[2]}-${match[3]}`;
    return digits || 'Sem telefone';
}

function onlyDigits(value) {
    return String(value || '').replace(/\D/g, '');
}

function getManualLeadPhone(value) {
    const digits = onlyDigits(value);
    if (!digits) return '';

    if (digits.startsWith('55') && digits.length >= 12 && digits.length <= 13) return digits;
    if (digits.length >= 10 && digits.length <= 11) return `55${digits}`;

    return '';
}

function formatDateTime(value) {
    if (!value) return '';

    const date = new Date(String(value).includes('T') ? value : String(value).replace(' ', 'T'));
    if (Number.isNaN(date.getTime())) return String(value);

    return new Intl.DateTimeFormat('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

function getLeadHistoryStatus(status) {
    if (status === 'skipped') return { label: 'Não enviado', className: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-100 dark:ring-amber-500/30' };
    if (status === 'review') {
        return {
            label: 'Recebimento incerto — revisar',
            className: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-100 dark:ring-amber-500/30'
        };
    }
    if (status === 'sent') {
        return {
            label: 'Enviado',
            className: 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-emerald-100 dark:ring-emerald-500/30'
        };
    }

    if (status === 'failed') {
        return {
            label: 'Falhou',
            className: 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-300 ring-red-100 dark:ring-red-500/30'
        };
    }

    return {
        label: 'Processando',
        className: 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-amber-100 dark:ring-amber-500/30'
    };
}

function getMetaCapiFeedback(metaCapi) {
    if (!metaCapi) return '';
    if (metaCapi.sent) return ' Evento enviado para a Meta.';
    if (metaCapi.reason === 'already_sent') return ' Evento da Meta já enviado antes.';
    if (metaCapi.reason === 'missing_config') return ' Meta sem Pixel ID ou token.';
    if (metaCapi.reason === 'missing_user_data') return ' Meta sem telefone ou e-mail válido.';
    if (metaCapi.reason === 'expired_event_requires_review') return ' O evento antigo precisa de revisão; a data não será alterada para reenviar.';
    if (metaCapi.reason === 'uncertain_delivery_requires_review') return ' Recebimento incerto: confira o Gerenciador de Eventos antes de reenviar.';
    if (metaCapi.reason === 'label_not_qualified') return '';
    if (metaCapi.skipped) return ' Meta não enviada.';
    return ' Meta falhou; confira os logs do servidor.';
}

const WhatsappDashboard = () => {
    const [mobileHeaderSlot, setMobileHeaderSlot] = useState(null);
    const { token, API_BASE_URL, user } = useAuth();
    const navigate = useNavigate();

    const [activeView, setActiveView] = useState(IS_ATOS ? 'history' : 'labels');
    const [historyQuery, setHistoryQuery] = useState('');
    const [historyFilter, setHistoryFilter] = useState('all');
    const [historyError, setHistoryError] = useState('');
    const [status, setStatus] = useState('close');
    const [qrcode, setQrcode] = useState('');
    const [statusLoading, setStatusLoading] = useState(true);
    const [actionLoading, setActionLoading] = useState('');
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [evolutionInfo, setEvolutionInfo] = useState(null);
    const [metaInfo, setMetaInfo] = useState(null);
    const [webhookInfo, setWebhookInfo] = useState(null);
    const [conversationSearch, setConversationSearch] = useState('');
    const [conversationLeadLoading, setConversationLeadLoading] = useState('');
    const [leadHistory, setLeadHistory] = useState([]);
    const [leadHistorySummary, setLeadHistorySummary] = useState({ total: 0, sent: 0, failed: 0 });
    const [loadingLeadHistory, setLoadingLeadHistory] = useState(false);
    const [autoReplies, setAutoReplies] = useState([]);
    const [loadingAutoReplies, setLoadingAutoReplies] = useState(false);
    const [editingRule, setEditingRule] = useState(null);
    const [typebotConfig, setTypebotConfig] = useState(null);
    const [loadingTypebot, setLoadingTypebot] = useState(false);

    const authConfig = useMemo(() => ({
        headers: { Authorization: `Bearer ${token}` }
    }), [token]);

    const currentStatus = STATUS_META[status] || STATUS_META.close;
    const isConnected = status === 'open';
    const sentLeadsTotal = Number(leadHistorySummary.sent || 0);
    const manualLeadPhone = useMemo(() => getManualLeadPhone(conversationSearch), [conversationSearch]);
    const manualLeadSent = useMemo(() => (
        Boolean(manualLeadPhone) && leadHistory.some(item => onlyDigits(item.phone || item.source_id) === manualLeadPhone && item.status === 'sent')
    ), [leadHistory, manualLeadPhone]);

    const navigationItems = useMemo(() => (IS_ATOS ? [
        { id: 'history', label: 'Histórico de leads', icon: Icons.List() },
        { id: 'labels', label: 'Enviar lead', icon: Icons.Tag() },
        { id: 'purchases', label: 'Compras automáticas', icon: Icons.Check() },
        { id: 'settings', label: 'Conexão', icon: Icons.Settings() }
    ] : [
        { id: 'labels', label: 'Novo Envio', icon: Icons.Tag() },
        { id: 'history', label: 'Histórico', icon: Icons.List() },
        { id: 'auto_reply', label: 'Robô de Áudio', icon: Icons.Audio() },
        { id: 'typebot', label: 'Typebot (Fluxos)', icon: Icons.List() },
        { id: 'settings', label: 'Conexão', icon: Icons.Settings() }
    ]), []);

    const fetchStatus = useCallback(async () => {
        if (!token) return;

        try {
            const response = await axios.get(`${API_BASE_URL}/whatsapp/status`, authConfig);
            if (response.data?.config) setEvolutionInfo(response.data.config);
            if (response.data?.meta) setMetaInfo(response.data.meta);
            if (response.data?.webhook) setWebhookInfo(response.data.webhook);
            setStatus(normalizeStatus(response.data?.status));
            if (response.data?.configured === false && response.data?.error) {
                setError(previous => previous || response.data.error);
            }
        } catch (requestError) {
            if (requestError.response?.data?.config) setEvolutionInfo(requestError.response.data.config);
            if (requestError.response?.data?.meta) setMetaInfo(requestError.response.data.meta);
            setStatus('close');
            setError(requestError.response?.data?.error || 'Não foi possível consultar o WhatsApp agora.');
        } finally {
            setStatusLoading(false);
        }
    }, [API_BASE_URL, authConfig, token]);

    const fetchLeadHistory = useCallback(async (silent = false) => {
        if (!token) return;
        if (!silent) setLoadingLeadHistory(true);

        try {
            const response = await axios.get(`${API_BASE_URL}/whatsapp/meta/qualified-leads/history`, {
                ...authConfig,
                params: { limit: IS_ATOS ? 50 : 20 }
            });

            setLeadHistory(Array.isArray(response.data?.history) ? response.data.history : []);
            setLeadHistorySummary(response.data?.summary || { total: 0, sent: 0, failed: 0 });
            setHistoryError('');
        } catch (requestError) {
            setHistoryError('Não foi possível atualizar o histórico. Tente novamente.');
        } finally {
            if (!silent) setLoadingLeadHistory(false);
        }
    }, [API_BASE_URL, authConfig, token]);

    const fetchAutoReplies = useCallback(async () => {
        if (!token) return;
        setLoadingAutoReplies(true);
        try {
            const response = await axios.get(`${API_BASE_URL}/whatsapp/auto-replies`, authConfig);
            setAutoReplies(response.data?.auto_replies || []);
        } catch (requestError) {
            console.error('Erro ao buscar auto-replies:', requestError);
        } finally {
            setLoadingAutoReplies(false);
        }
    }, [API_BASE_URL, authConfig, token]);

    const fetchTypebotConfig = useCallback(async () => {
        if (!token) return;
        setLoadingTypebot(true);
        try {
            const response = await axios.get(`${API_BASE_URL}/whatsapp/typebot/config`, authConfig);
            if (Array.isArray(response.data) && response.data.length > 0) {
                setTypebotConfig(response.data[0]);
            } else if (response.data?.typebot && Array.isArray(response.data.typebot) && response.data.typebot.length > 0) {
                setTypebotConfig(response.data.typebot[0]);
            } else if (response.data?.typebot && !Array.isArray(response.data.typebot)) {
                setTypebotConfig(response.data.typebot);
            } else {
                setTypebotConfig(null);
            }
        } catch (requestError) {
            console.error('Erro ao buscar config typebot:', requestError);
        } finally {
            setLoadingTypebot(false);
        }
    }, [API_BASE_URL, authConfig, token]);

    useEffect(() => {
        const initialLoad = window.setTimeout(() => {
            fetchStatus();
            fetchLeadHistory();
            if (!IS_ATOS) { fetchAutoReplies(); fetchTypebotConfig(); }
        }, 0);

        const statusInterval = window.setInterval(fetchStatus, 30000);
        const historyRefreshInterval = window.setInterval(() => fetchLeadHistory(true), 60000);

        return () => {
            window.clearTimeout(initialLoad);
            window.clearInterval(statusInterval);
            window.clearInterval(historyRefreshInterval);
        };
    }, [fetchLeadHistory, fetchStatus, fetchAutoReplies, fetchTypebotConfig]);

    const handleConnect = async () => {
        setActionLoading('connect');
        setError('');
        setSuccess('');
        setQrcode('');

        try {
            const response = await axios.post(`${API_BASE_URL}/whatsapp/connect`, {}, authConfig);
            if (response.data?.config) setEvolutionInfo(response.data.config);

            const nextQrCode = normalizeQrImage(response.data?.qrcode || response.data?.base64 || '');
            const nextStatus = normalizeStatus(response.data?.status || (nextQrCode ? 'connecting' : 'close'));

            setQrcode(nextQrCode);
            setStatus(nextStatus);

            if (nextStatus === 'open') {
                setSuccess('Instância WhatsApp já conectada.');
            } else if (nextQrCode) {
                setSuccess('QR Code gerado.');
            } else {
                setError(response.data?.message || 'A Evolution API respondeu, mas não retornou um QR Code.');
            }
        } catch (requestError) {
            if (requestError.response?.data?.config) setEvolutionInfo(requestError.response.data.config);
            setError(requestError.response?.data?.error || 'Erro ao gerar QR Code.');
        } finally {
            setActionLoading('');
        }
    };

    const handleLogout = async () => {
        setActionLoading('logout');
        setError('');
        setSuccess('');

        try {
            await axios.delete(`${API_BASE_URL}/whatsapp/logout`, authConfig);
            setStatus('close');
            setQrcode('');
            setSuccess('WhatsApp desconectado com sucesso.');
        } catch (requestError) {
            setError(requestError.response?.data?.error || 'Erro ao desconectar o WhatsApp.');
        } finally {
            setActionLoading('');
        }
    };

    const sendQualifiedLeadPayload = async (leadData) => {
        setError('');
        setSuccess('');

        const response = await axios.post(
            `${API_BASE_URL}/whatsapp/meta/qualified-lead`,
            leadData,
            authConfig
        );
        const metaCapi = response.data?.meta_capi;

        if (IS_ATOS && !metaCapi?.sent && metaCapi?.reason !== 'already_sent') {
            setError(`O lead não foi enviado.${getMetaCapiFeedback(metaCapi)}`);
        } else {
            setSuccess(IS_ATOS
                ? `${formatPhone(leadData.phone)}: ${metaCapi?.sent ? 'lead recebido pela Meta.' : 'lead já enviado anteriormente.'}`
                : `${response.data?.message || 'Lead qualificado processado.'}${getMetaCapiFeedback(metaCapi)}`);
        }
        await fetchLeadHistory(true);

        return response.data;
    };

    const handleSendSearchQualifiedLead = async () => {
        if (!manualLeadPhone || manualLeadSent || conversationLeadLoading) return;

        setConversationLeadLoading(`manual-${manualLeadPhone}`);

        try {
            await sendQualifiedLeadPayload({
                name: formatPhone(manualLeadPhone),
                phone: manualLeadPhone,
                email: ''
            });
        } catch (requestError) {
            const metaCapi = requestError.response?.data?.meta_capi;
            setError(`${requestError.response?.data?.error || 'Não foi possível enviar o lead qualificado.'}${getMetaCapiFeedback(metaCapi)}`);
        } finally {
            setConversationLeadLoading('');
        }
    };

    const handleClearHistory = async () => {
        if (!window.confirm('Tem certeza que deseja apagar todo o histórico de testes da Meta?')) return;
        
        setActionLoading('clear_history');
        try {
            await axios.delete(`${API_BASE_URL}/whatsapp/meta/qualified-leads/history`, authConfig);
            setSuccess('Histórico apagado com sucesso.');
            await fetchLeadHistory(true);
        } catch (requestError) {
            setError(requestError.response?.data?.error || 'Erro ao apagar histórico.');
        } finally {
            setActionLoading('');
        }
    };

    const handleSaveAutoReply = async (event) => {
        event.preventDefault();
        const formData = new FormData(event.target);
        let image = formData.get('image');
        
        if (image && image.size > 0) {
            image = await compressImageSafe(image);
            formData.set('image', image);
        }

        const keyword = formData.get('keyword');
        const audio = formData.get('audio');
        const replyText = formData.get('reply_text');
        
        // Em modo de edição, se já existia áudio/imagem e nenhum novo foi enviado, o backend manterá os antigos
        const isEditing = !!editingRule;
        const hasExistingMedia = isEditing && (editingRule.audio_filename || editingRule.image_filename);

        if (!keyword || (!audio?.size && !image?.size && !replyText && !hasExistingMedia)) {
            setError('Preencha a palavra-chave e pelo menos um tipo de resposta (áudio, texto ou imagem).');
            return;
        }

        setActionLoading('save_auto_reply');
        setError('');
        setSuccess('');

        try {
            let response;
            if (isEditing) {
                response = await axios.put(`${API_BASE_URL}/whatsapp/auto-replies/${editingRule.id}`, formData, {
                    ...authConfig,
                    headers: { ...authConfig.headers, 'Content-Type': 'multipart/form-data' }
                });
                setEditingRule(null);
            } else {
                response = await axios.post(`${API_BASE_URL}/whatsapp/auto-replies`, formData, {
                    ...authConfig,
                    headers: { ...authConfig.headers, 'Content-Type': 'multipart/form-data' }
                });
            }
            
            setAutoReplies(response.data.auto_replies || []);
            setSuccess(response.data.message || (isEditing ? 'Regra atualizada com sucesso.' : 'Regra salva com sucesso.'));
            event.target.reset();
        } catch (requestError) {
            setError(requestError.response?.data?.error || 'Erro ao salvar a regra.');
        } finally {
            setActionLoading('');
        }
    };

    const handleEditAutoReply = (rule) => {
        setEditingRule(rule);
        setError('');
        setSuccess('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleCancelEditAutoReply = () => {
        setEditingRule(null);
        setError('');
        setSuccess('');
    };

    const handleSaveTypebotConfig = async (event) => {
        event.preventDefault();
        const formData = new FormData(event.target);
        const payload = {
            id: typebotConfig?.id,
            oncePerContact: formData.get('oncePerContact') === 'on',
            enabled: formData.get('enabled') === 'on' || formData.get('enabled') === 'true',
            url: formData.get('url'),
            typebot: formData.get('typebot')
        };

        if (payload.enabled && (!payload.url || !payload.typebot)) {
            setError('Preencha a URL e o Nome do Fluxo (Typebot ID) para ativar.');
            return;
        }

        setActionLoading('save_typebot');
        setError('');
        setSuccess('');

        try {
            const response = await axios.post(`${API_BASE_URL}/whatsapp/typebot/config`, payload, authConfig);
            setTypebotConfig(response.data?.id ? response.data : payload);
            setSuccess('Configurações do Typebot salvas com sucesso!');
        } catch (requestError) {
            setError(requestError.response?.data?.error || 'Erro ao salvar configurações do Typebot.');
        } finally {
            setActionLoading('');
        }
    };

    const handleDeleteAutoReply = async (id) => {
        if (!window.confirm('Tem certeza que deseja excluir esta regra? O áudio e/ou imagem também serão apagados do servidor.')) return;
        
        setActionLoading(`delete_auto_reply_${id}`);
        setError('');
        setSuccess('');

        try {
            const response = await axios.delete(`${API_BASE_URL}/whatsapp/auto-replies/${id}`, authConfig);
            setAutoReplies(response.data.auto_replies || []);
            setSuccess(response.data.message || 'Regra excluída com sucesso.');
            if (editingRule && editingRule.id === id) {
                setEditingRule(null);
            }
        } catch (requestError) {
            setError(requestError.response?.data?.error || 'Erro ao excluir a regra.');
        } finally {
            setActionLoading('');
        }
    };

    const renderAutoReplyView = () => (
        <div className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto">
            <section className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
                <div className="border-b border-slate-100 dark:border-slate-700/80 p-5">
                    <h2 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Robô Híbrido de Respostas</h2>
                    <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
                        Responda automaticamente com áudios, textos ou imagens simulando que você está no celular.
                    </p>
                </div>
                
                <form key={editingRule ? editingRule.id : 'new'} onSubmit={handleSaveAutoReply} className="p-5 flex flex-col gap-4">
                    <div className="grid gap-4 md:grid-cols-2">
                        <label className="block">
                            <span className="text-xs font-semibold uppercase text-slate-400">Palavras-Chave (separadas por vírgula)</span>
                            <input
                                required
                                name="keyword"
                                type="text"
                                defaultValue={editingRule?.keyword || ''}
                                placeholder="Ex: preço, valor, qt custa"
                                className="mt-2 block w-full rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 h-12 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-brandLink focus:ring-4 focus:ring-brandSoft outline-none transition"
                            />
                        </label>

                        <label className="block">
                            <span className="text-xs font-semibold uppercase text-slate-400">Delay (segundos simulando gravação/digitação)</span>
                            <input
                                name="delay_seconds"
                                type="number"
                                defaultValue={editingRule?.delay_seconds ?? 3}
                                min="0"
                                max="60"
                                className="mt-2 block w-full rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 h-12 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-brandLink focus:ring-4 focus:ring-brandSoft outline-none transition"
                            />
                        </label>
                    </div>

                    <label className="block">
                        <span className="text-xs font-semibold uppercase text-slate-400">Mensagem de Texto (opcional)</span>
                        <textarea
                            name="reply_text"
                            defaultValue={editingRule?.reply_text || ''}
                            placeholder="Sua mensagem de texto que será enviada. (Pode ser usada sozinha ou como legenda para a imagem)"
                            className="mt-2 block w-full rounded-lg border border-slate-200 dark:border-slate-700/80 p-3 h-24 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:border-brandLink focus:ring-4 focus:ring-brandSoft outline-none transition resize-y"
                        />
                    </label>

                    <div className="grid gap-4 md:grid-cols-2">
                        <label className="block">
                            <span className="text-xs font-semibold uppercase text-slate-400">
                                Arquivo de Áudio (.ogg - opcional){editingRule?.audio_filename && ' (Deixe vazio para manter)'}
                            </span>
                            <input
                                name="audio"
                                type="file"
                                accept=".ogg,audio/ogg"
                                className="mt-2 block w-full rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 h-12 text-sm font-semibold text-slate-500 dark:text-slate-400 file:mr-4 file:h-full file:border-0 file:bg-slate-50 dark:file:bg-slate-800 file:px-4 file:text-sm file:font-semibold file:text-brandLink hover:file:bg-slate-100 dark:hover:file:bg-slate-800 focus:outline-none"
                            />
                        </label>

                        <label className="block">
                            <span className="text-xs font-semibold uppercase text-slate-400">
                                Imagem (.jpg, .png - opcional){editingRule?.image_filename && ' (Deixe vazio para manter)'}
                            </span>
                            <input
                                name="image"
                                type="file"
                                accept="image/jpeg,image/png,image/jpg"
                                className="mt-2 block w-full rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 h-12 text-sm font-semibold text-slate-500 dark:text-slate-400 file:mr-4 file:h-full file:border-0 file:bg-slate-50 dark:file:bg-slate-800 file:px-4 file:text-sm file:font-semibold file:text-brandLink hover:file:bg-slate-100 dark:hover:file:bg-slate-800 focus:outline-none"
                            />
                        </label>
                    </div>

                    <div className="flex justify-end gap-3 mt-2">
                        {editingRule && (
                            <button
                                type="button"
                                onClick={handleCancelEditAutoReply}
                                disabled={actionLoading === 'save_auto_reply'}
                                className="h-12 w-full md:w-32 inline-flex items-center justify-center gap-2 rounded-lg bg-slate-100 dark:bg-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 shadow-sm transition hover:bg-slate-200 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                Cancelar
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={actionLoading === 'save_auto_reply'}
                            className="h-12 w-full md:w-64 inline-flex items-center justify-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brandInk shadow-sm transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {actionLoading === 'save_auto_reply' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : Icons.Check()}
                            {editingRule ? 'Atualizar Regra' : 'Salvar Regra'}
                        </button>
                    </div>
                </form>
            </section>

            <section className="flex flex-col flex-1 min-h-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
                <div className="shrink-0 border-b border-slate-100 dark:border-slate-700/80 p-5">
                    <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Regras Ativas</h2>
                </div>
                <div className="flex-1 overflow-y-auto">
                    {loadingAutoReplies ? (
                        <LoadingSpinner fullScreen={false} size="sm" className="h-32" />
                    ) : autoReplies.length > 0 ? (
                        <div className="divide-y divide-slate-100 dark:divide-slate-700/80">
                            {autoReplies.map((reply) => {
                                const badges = [];
                                if (reply.audio_filename) badges.push('Áudio');
                                if (reply.image_filename) badges.push('Imagem');
                                if (reply.reply_text) badges.push('Texto');
                                
                                return (
                                    <div key={reply.id} className="grid sm:grid-cols-[1fr_auto_auto] gap-4 p-5 items-center hover:bg-slate-50 dark:hover:bg-slate-800 transition">
                                        <div>
                                            <p className="text-xs font-semibold uppercase text-slate-400">Palavras-chave</p>
                                            <p className="mt-1 text-base font-semibold text-slate-950 dark:text-slate-100">"{reply.keyword}"</p>
                                            <div className="mt-2 flex gap-2 flex-wrap">
                                                {badges.map(b => (
                                                    <span key={b} className="px-2 py-0.5 rounded bg-brandSoft text-brandLink border border-brandLink text-xs font-bold uppercase">{b}</span>
                                                ))}
                                            </div>
                                        </div>
                                        <div>
                                            <p className="text-xs font-semibold uppercase text-slate-400">Comportamento</p>
                                            <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
                                                Delay de {reply.delay_seconds}s
                                            </p>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                type="button"
                                                onClick={() => handleEditAutoReply(reply)}
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                                                title="Editar"
                                            >
                                                {Icons.Edit()}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleDeleteAutoReply(reply.id)}
                                                disabled={actionLoading === `delete_auto_reply_${reply.id}`}
                                                className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-300 transition hover:bg-red-100 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                                                title="Excluir"
                                            >
                                                {actionLoading === `delete_auto_reply_${reply.id}` ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-200 dark:border-red-500/30 border-t-red-600" /> : Icons.Trash()}
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="p-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">Nenhuma regra cadastrada.</div>
                    )}
                </div>
            </section>
        </div>
    );

    const renderTypebotView = () => (
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
            <div className="shrink-0 flex flex-col gap-2 border-b border-slate-100 dark:border-slate-700/80 p-5">
                <h2 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Integração Typebot</h2>
                <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
                    Crie fluxos de conversa complexos arrastando blocos e conecte-os aqui.
                </p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-5">
                {loadingTypebot ? (
                    <div className="flex h-40 items-center justify-center text-sm font-bold text-slate-500 dark:text-slate-400">Carregando configurações...</div>
                ) : (
                    <form onSubmit={handleSaveTypebotConfig} className="grid max-w-2xl gap-5">
                        {error && (
                            <div className="rounded-lg bg-red-50 dark:bg-red-500/10 p-4 text-sm font-semibold text-red-700 dark:text-red-300">
                                {error}
                            </div>
                        )}
                        {success && (
                            <div className="rounded-lg bg-emerald-50 dark:bg-emerald-500/10 p-4 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                                {success}
                            </div>
                        )}

                        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-4">
                            <label className="flex cursor-pointer items-center gap-3">
                                <input
                                    type="checkbox"
                                    name="enabled"
                                    defaultChecked={typebotConfig?.enabled === true}
                                    className="h-5 w-5 rounded border-slate-300 dark:border-slate-700/80 text-brandLink focus:ring-brandSoft"
                                />
                                <span className="font-semibold text-slate-900 dark:text-slate-100">Ativar Integração Typebot</span>
                            </label>
                            <p className="pl-8 text-sm font-medium text-slate-500 dark:text-slate-400">
                                Quando ativado, a Evolution API irá rotear as conversas para o seu Typebot.
                            </p>
                            <label className="flex cursor-pointer items-center gap-3">
                                <input
                                    type="checkbox"
                                    name="oncePerContact"
                                    defaultChecked={typebotConfig?.keepOpen === true}
                                    className="h-5 w-5 rounded border-slate-300 dark:border-slate-700/80 text-brandLink focus:ring-brandSoft"
                                />
                                <span className="font-semibold text-slate-900 dark:text-slate-100">Iniciar apenas uma vez por contato</span>
                            </label>
                            <p className="pl-8 text-sm font-medium text-slate-500 dark:text-slate-400">
                                Ao terminar o fluxo, novas mensagens não reiniciam o bot. O histórico é mantido ao salvar esta configuração.
                            </p>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-slate-950 dark:text-slate-100">URL do Typebot</label>
                                <input
                                    type="url"
                                    name="url"
                                    defaultValue={typebotConfig?.url || 'https://viewer.typebot.io'}
                                    placeholder="https://viewer.typebot.io"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 px-3 py-2.5 font-medium transition focus:border-brandLink focus:outline-none focus:ring-1 focus:ring-brandSoft"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-slate-950 dark:text-slate-100">Nome do Fluxo (Typebot ID)</label>
                                <input
                                    type="text"
                                    name="typebot"
                                    defaultValue={typebotConfig?.typebot || ''}
                                    placeholder="meu-fluxo-123"
                                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700/80 px-3 py-2.5 font-medium transition focus:border-brandLink focus:outline-none focus:ring-1 focus:ring-brandSoft"
                                />
                            </div>
                        </div>

                        <div className="pt-4">
                            <button
                                type="submit"
                                disabled={actionLoading === 'save_typebot'}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-brandInk shadow-sm transition hover:bg-brand disabled:opacity-60 sm:w-auto"
                            >
                                {actionLoading === 'save_typebot' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/20 border-t-white" /> : Icons.Check()}
                                Salvar Configuração Typebot
                            </button>
                        </div>
                    </form>
                )}
            </div>
        </section>
    );

    const renderHistoryView = () => {
        const visible = IS_ATOS ? filterMetaLeads(leadHistory, historyQuery, historyFilter) : leadHistory;
        return (
        <section className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
            <div className="shrink-0 flex flex-col gap-2 border-b border-slate-100 dark:border-slate-700/80 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h2 className="text-xl font-semibold text-slate-950 dark:text-slate-100">{IS_ATOS ? 'Histórico de leads' : 'Histórico de envios Meta'}</h2>
                    <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
                        {IS_ATOS ? 'Últimos 50 registros de envio da ATOS.' : `${leadHistorySummary.sent || 0} lead(s) processado(s)`}
                    </p>
                </div>
                <div className="flex gap-2">
                    {!IS_ATOS && <button
                        type="button"
                        onClick={handleClearHistory}
                        disabled={actionLoading === 'clear_history'}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 text-sm font-semibold text-red-700 dark:text-red-300 transition hover:bg-red-100 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {actionLoading === 'clear_history' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-200 dark:border-red-500/30 border-t-red-700" /> : Icons.Trash()}
                        Limpar Histórico
                    </button>}
                    <button
                        type="button"
                        onClick={() => fetchLeadHistory()}
                        disabled={loadingLeadHistory}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 text-sm font-semibold text-slate-600 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {loadingLeadHistory ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 dark:border-slate-700/80 border-t-slate-700" /> : Icons.Refresh()}
                        Atualizar
                    </button>
                </div>
            </div>

            {IS_ATOS && <div className="grid shrink-0 gap-3 border-b border-slate-100 dark:border-slate-700/80 p-4 sm:grid-cols-[1fr_200px]">
                <label className="flex h-11 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 text-slate-500 dark:text-slate-400 focus-within:ring-2 focus-within:ring-brandSoft">
                    {Icons.Search()}<input type="search" aria-label="Buscar lead por nome ou telefone" value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} placeholder="Buscar por nome ou telefone" className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 outline-none" />
                </label>
                <select aria-label="Filtrar status dos leads" value={historyFilter} onChange={event => setHistoryFilter(event.target.value)} className="h-11 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 text-sm text-slate-700 dark:text-slate-300">
                    <option value="all">Todos os status</option><option value="sent">Recebidos pela Meta</option><option value="attention">Precisam de atenção</option><option value="pending">Aguardando envio</option>
                </select>
            </div>}
            {historyError && <p role="alert" className="m-4 rounded-lg bg-red-50 dark:bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{historyError}</p>}
            <div className="min-h-0 flex-1 overflow-y-auto">
                {loadingLeadHistory ? (
                    <div className="flex h-40 items-center justify-center text-sm font-bold text-slate-500 dark:text-slate-400">Carregando histórico...</div>
                ) : visible.length ? (
                    <div className="divide-y divide-slate-100 dark:divide-slate-700/80 p-2">
                        {visible.map(item => {
                            const statusMeta = getLeadHistoryStatus(item.status);

                            return (
                                <div key={item.id} className="grid gap-3 p-4 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition sm:grid-cols-[1fr_auto] sm:items-center">
                                    <div className="min-w-0">
                                        <p className="truncate text-base font-semibold text-slate-950 dark:text-slate-100">{item.display_name || formatPhone(item.phone)}</p>
                                        <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">
                                            {formatPhone(item.phone)}{item.updated_at ? ` · ${IS_ATOS ? formatMetaDate(item.updated_at) : formatDateTime(item.updated_at)}` : ''}
                                        </p>
                                    </div>
                                    <span className={`inline-flex w-fit items-center rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${statusMeta.className}`}>
                                        {IS_ATOS && item.status === 'sent' ? 'Recebido pela Meta' : statusMeta.label}
                                    </span>
                                </div>
                            );
                        })}
                    </div>
                ) : !historyError ? (
                    <div className="p-10 text-center text-base font-semibold text-slate-500 dark:text-slate-400">
                        {IS_ATOS && leadHistory.length ? 'Nenhum registro corresponde aos filtros.' : 'Nenhum lead enviado para a Meta ainda.'}
                    </div>
                ) : null}
            </div>
        </section>
    );
    };

    const renderLabelsView = () => {
        const lastLead = leadHistory.length > 0 ? leadHistory[0] : null;

        if (IS_ATOS) return <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-7">
                <h2 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Enviar lead qualificado</h2>
                <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-300">Use para contatos que vieram dos anúncios da ATOS e demonstraram interesse. O envio registra um lead, não uma venda.</p>
                <form className="mt-7 max-w-xl space-y-5" onSubmit={event => { event.preventDefault(); handleSendSearchQualifiedLead(); }}>
                    <label className="block text-sm font-semibold text-slate-800 dark:text-slate-100" htmlFor="atos-meta-phone">WhatsApp do contato
                        <input id="atos-meta-phone" type="tel" autoComplete="tel" inputMode="tel" disabled={Boolean(conversationLeadLoading)} value={conversationSearch} onChange={event => { setConversationSearch(event.target.value); setError(''); setSuccess(''); }} placeholder="DDD e número, por exemplo 81 99999-9999" className="mt-2 block h-12 w-full rounded-lg border border-slate-300 dark:border-slate-700/80 px-4 text-base font-normal outline-none focus:border-brandLink focus:ring-2 focus:ring-brandSoft" />
                    </label>
                    {manualLeadPhone && <p className="text-sm text-slate-600 dark:text-slate-300">Contato: <strong className="text-slate-950 dark:text-slate-100">{formatPhone(manualLeadPhone)}</strong></p>}
                    <button type="submit" disabled={!manualLeadPhone || manualLeadSent || Boolean(conversationLeadLoading) || !metaInfo?.hasAccessToken || !(metaInfo?.hasPixelId || metaInfo?.hasMessagingDatasetId)} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-brandInk hover:bg-brand disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto">
                        {manualLeadSent ? Icons.Check() : Icons.Tag()}{manualLeadSent ? 'Lead já recebido pela Meta' : conversationLeadLoading ? 'Enviando…' : 'Enviar lead à Meta'}
                    </button>
                    <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">O resultado do envio aparece no Histórico de leads.</p>
                </form>
            </section>
            <aside className="self-start rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <h3 className="font-semibold text-slate-950 dark:text-slate-100">Fechou uma venda?</h3>
                <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">No pedido, escolha a origem “Anúncio Facebook/Instagram” e registre o sinal pago. O sistema cuida do envio da compra.</p>
                <button type="button" onClick={() => navigate('/orders')} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brandLink hover:underline">Abrir pedidos <Icons.ArrowRight /></button>
                <button type="button" onClick={() => setActiveView('purchases')} className="block min-h-11 text-sm font-semibold text-brandLink hover:underline">Acompanhar compras <Icons.ArrowRight /></button>
            </aside>
        </div>;

        return (
        <div className="flex h-full min-h-0 flex-col gap-4">
            <MetaPurchasesPanel apiBaseUrl={API_BASE_URL} authConfig={authConfig} />
            <section className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 shadow-sm">
                <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                    <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                            <p className="text-xs font-semibold uppercase text-slate-400">Modo</p>
                            <strong className="mt-1 block text-lg text-slate-950 dark:text-slate-100">Manual</strong>
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase text-slate-400">Leads Meta</p>
                            <strong className="mt-1 block text-2xl text-slate-950 dark:text-slate-100">{sentLeadsTotal}</strong>
                        </div>
                        <div>
                            <p className="text-xs font-semibold uppercase text-slate-400">WhatsApp</p>
                            <strong className={`mt-1 block text-lg ${isConnected ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                                {currentStatus.label}
                            </strong>
                        </div>
                    </div>
                </div>
            </section>

            <div className="grid min-h-0 flex-1 gap-4 xl:grid-cols-[1fr_360px]">
                <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm">
                    <div className="shrink-0 border-b border-slate-100 dark:border-slate-700/80 p-5">
                        <h2 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Enviar lead para Meta</h2>
                        <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">Use para qualificar um contato. Para registrar uma compra, lance o sinal pago no pedido.</p>
                    </div>

                    <div className="min-h-0 flex-1 overflow-y-auto p-5">
                        <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
                            <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-5">
                                <label className="block">
                                    <span className="text-xs font-semibold uppercase text-slate-400">Telefone</span>
                                    <div className="mt-2 flex h-12 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 px-3 text-slate-400 focus-within:border-brandLink focus-within:ring-4 focus-within:ring-brandSoft">
                                        {Icons.Phone()}
                                        <input
                                            value={conversationSearch}
                                            onChange={(event) => setConversationSearch(event.target.value)}
                                            placeholder="Ex: 81999999999"
                                            inputMode="tel"
                                            className="h-full min-w-0 flex-1 border-0 bg-transparent text-base font-semibold text-slate-800 dark:text-slate-100 outline-none placeholder:text-slate-400"
                                        />
                                    </div>
                                </label>

                                <div className="mt-5 rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4">
                                    <p className="text-xs font-semibold uppercase text-slate-400">Número que será enviado</p>
                                    <h3 className="mt-2 text-2xl font-semibold text-slate-950 dark:text-slate-100">
                                        {manualLeadPhone ? formatPhone(manualLeadPhone) : 'Digite DDD e número'}
                                    </h3>
                                    <p className="mt-2 text-sm font-semibold leading-6 text-slate-500 dark:text-slate-400">
                                        O envio é manual. Nenhuma conversa será importada para escolher o lead.
                                    </p>
                                </div>
                            </div>

                            <div className={`rounded-lg border p-5 ${manualLeadSent ? 'border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10' : 'border-brandLink bg-brandSoft'}`}>
                                <p className={`text-xs font-semibold uppercase ${manualLeadSent ? 'text-emerald-700 dark:text-emerald-300' : 'text-brandLink'}`}>Meta CAPI</p>
                                <p className={`mt-2 text-sm font-semibold leading-6 ${manualLeadSent ? 'text-emerald-900 dark:text-emerald-300' : 'text-brandLink'}`}>
                                    {manualLeadSent
                                        ? 'Este telefone já foi enviado para o Pixel da Meta.'
                                        : 'O telefone será normalizado, hasheado e enviado como evento padrão Lead.'}
                                </p>
                                <button
                                    type="button"
                                    onClick={handleSendSearchQualifiedLead}
                                    disabled={!manualLeadPhone || manualLeadSent || conversationLeadLoading === `manual-${manualLeadPhone}`}
                                    className={`mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-white shadow-sm transition disabled:cursor-not-allowed disabled:opacity-70 ${manualLeadSent ? 'bg-emerald-600' : 'bg-brand hover:bg-brand'}`}
                                >
                                    {manualLeadSent
                                        ? Icons.Check()
                                        : conversationLeadLoading === `manual-${manualLeadPhone}`
                                        ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                                        : Icons.Tag()}
                                    {manualLeadSent ? 'Já enviado' : 'Enviar Meta'}
                                </button>
                            </div>
                        </div>
                    </div>
                </section>

                <aside className="flex flex-col gap-4">
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Último envio</h2>
                        {lastLead ? (
                            <div className="mt-4 rounded-lg border border-slate-100 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-4">
                                <p className="text-xs font-semibold uppercase text-slate-400">Telefone</p>
                                <strong className="mt-1 block text-lg text-slate-950 dark:text-slate-100">{formatPhone(lastLead.phone)}</strong>
                                <p className="mt-3 text-xs font-semibold uppercase text-slate-400">Status</p>
                                <span className={`mt-2 inline-flex w-fit items-center rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${getLeadHistoryStatus(lastLead.status).className}`}>
                                    {getLeadHistoryStatus(lastLead.status).label}
                                </span>
                                <p className="mt-4 text-xs font-bold text-slate-500 dark:text-slate-400">
                                    Enviado em: {formatDateTime(lastLead.updated_at || lastLead.created_at)}
                                </p>
                            </div>
                        ) : (
                            <p className="mt-4 text-sm font-semibold text-slate-500 dark:text-slate-400">Nenhum envio recente.</p>
                        )}
                    </div>

                    <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm">
                        <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Fluxo atual</h2>
                        <div className="mt-4 space-y-3 text-sm font-semibold leading-6 text-slate-600 dark:text-slate-300">
                            <p>1. Digite o telefone do cliente.</p>
                            <p>2. Clique em Enviar Meta.</p>
                            <p>3. Veja o status acima ou no Histórico.</p>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
        );
    };

    const renderSettingsView = () => (
        <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
            <section className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <div className="mb-5 flex items-center justify-between gap-4">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Conexão WhatsApp</h2>
                        <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">Instância {evolutionInfo?.instance || 'configurada'}</p>
                    </div>
                    <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${currentStatus.badge}`}>
                        <span className={`h-2 w-2 rounded-full ${currentStatus.dot}`} />
                        {statusLoading ? 'Consultando...' : currentStatus.label}
                    </div>
                </div>

                <div className={`mb-5 rounded-lg border px-4 py-4 ${currentStatus.panel}`}>
                    <p className="text-xs font-semibold uppercase opacity-80">Status</p>
                    <strong className="mt-1 block text-xl">{currentStatus.label}</strong>
                </div>

                <div className="flex min-h-[320px] flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-6 text-center">
                    {qrcode && !isConnected ? (
                        <>
                            <img src={qrcode} alt="QR Code WhatsApp" className="h-64 w-64 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-3 shadow-sm" />
                            <p className="mt-4 max-w-sm text-sm font-semibold leading-6 text-slate-500 dark:text-slate-400">
                                Leia o QR Code no WhatsApp Business.
                            </p>
                        </>
                    ) : isConnected ? (
                        <div className="max-w-sm">
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                {Icons.Power()}
                            </div>
                            <h3 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Sessão ativa</h3>
                            <p className="mt-2 text-sm font-semibold leading-6 text-slate-500 dark:text-slate-400">
                                Leads manuais e compras automáticas após o sinal.
                            </p>
                        </div>
                    ) : (
                        <div className="max-w-sm">
                            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-brandSoft text-brandLink">
                                {Icons.Qr()}
                            </div>
                            <h3 className="text-xl font-semibold text-slate-950 dark:text-slate-100">Aguardando conexão</h3>
                            <p className="mt-2 text-sm font-semibold leading-6 text-slate-500 dark:text-slate-400">
                                Gere um QR Code somente se a instância precisar conectar.
                            </p>
                        </div>
                    )}
                </div>

                <div className="mt-5">
                    {isConnected ? (
                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={actionLoading === 'logout'}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-5 py-3 text-sm font-semibold text-red-700 dark:text-red-300 transition hover:bg-red-100 dark:hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {actionLoading === 'logout' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-red-200 dark:border-red-500/30 border-t-red-700" /> : Icons.Power()}
                            Desconectar
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={handleConnect}
                            disabled={actionLoading === 'connect'}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-brand px-5 py-3 text-sm font-semibold text-brandInk shadow-sm transition hover:bg-brand disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {actionLoading === 'connect' ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : Icons.Qr()}
                            Gerar QR Code
                        </button>
                    )}
                </div>
            </section>

            <section className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-5 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Configuração</h2>

                {evolutionInfo ? (
                    <div className="mt-5 grid gap-3">
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Base</p>
                            <p className="mt-1 break-all text-sm font-bold text-slate-700 dark:text-slate-300">{evolutionInfo.baseUrl || 'Não definida'}</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Instância</p>
                            <p className="mt-1 break-all text-sm font-bold text-slate-700 dark:text-slate-300">{evolutionInfo.instance || 'Não definida'}</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Webhook</p>
                            <p className="mt-1 break-all text-sm font-bold text-slate-700 dark:text-slate-300">{evolutionInfo.webhookUrl || 'Não definido'}</p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Chave</p>
                            <p className={`mt-1 text-sm font-bold ${evolutionInfo.hasApiKey ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                                {evolutionInfo.hasApiKey ? `Carregada (${evolutionInfo.apiKeySource || 'ambiente'})` : 'Não encontrada'}
                            </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Webhook ativo</p>
                            <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-300">
                                {webhookInfo?.lastConfiguredAt || webhookInfo?.configured_at || 'Aguardando confirmação'}
                            </p>
                            <p className="mt-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                {(webhookInfo?.events || []).join(', ') || 'CHATS_UPDATE, LABELS_EDIT, LABELS_ASSOCIATION'}
                            </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Evento Meta</p>
                            <p className="mt-1 text-sm font-bold text-slate-700 dark:text-slate-300">
                                {(metaInfo?.qualifiedLeadLabels || []).join(', ') || 'Não carregadas'}
                            </p>
                            {metaInfo?.qualifiedLeadLabelIds?.length ? (
                                <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    IDs: {metaInfo.qualifiedLeadLabelIds.join(', ')}
                                </p>
                            ) : null}
                            <p className={`mt-2 text-xs font-bold ${metaInfo?.hasPixelId && metaInfo?.hasAccessToken ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                                {metaInfo?.hasPixelId && metaInfo?.hasAccessToken ? 'Pixel e token carregados' : 'Pixel ID ou token ausente'}
                            </p>
                            <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                                {metaInfo?.messagingConfigured
                                    ? 'Configuração de conversões do WhatsApp carregada. Valide o recebimento no Gerenciador de Eventos.'
                                    : 'Conversões específicas do WhatsApp ainda não configuradas. O envio atual não comprova atribuição ao anúncio.'}
                            </p>
                        </div>
                        <div className="rounded-lg bg-slate-50 dark:bg-slate-800 p-4 ring-1 ring-slate-200 dark:ring-slate-700/80">
                            <p className="text-xs font-semibold uppercase text-slate-400">Banco da Evolution</p>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {[
                                    ['labels', 'Labels'],
                                    ['chats', 'Chats'],
                                    ['contacts', 'Contatos']
                                ].map(([key, label]) => {
                                    const enabled = evolutionInfo?.dataStorage?.[key]?.value === true;
                                    const configured = evolutionInfo?.dataStorage?.[key]?.configured;

                                    return (
                                        <span
                                            key={key}
                                            className={`rounded-md px-2 py-1 text-xs font-semibold ${enabled ? 'bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-300'}`}
                                        >
                                            {label}: {configured ? (enabled ? 'ON' : 'OFF') : 'N/D'}
                                        </span>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                ) : (
                    <p className="mt-5 rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800 p-4 text-sm font-semibold text-slate-500 dark:text-slate-400">
                        Configuração ainda não carregada.
                    </p>
                )}

                <div className="mt-5 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-4 text-sm font-semibold leading-6 text-emerald-800 dark:text-emerald-300">
                    Qualifique leads em Novo Envio. Pedidos com WhatsApp são vinculados automaticamente ao contato; somente a origem “Anúncio Facebook/Instagram” com sinal pago envia a compra à Meta. O rastreamento guarda apenas metadados de contato e anúncio, sem importar o conteúdo completo das conversas.
                </div>
            </section>
        </div>
    );

    const renderAtosSettings = () => <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">WhatsApp da ATOS</h2>
            <span className={`mt-4 inline-flex rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ${currentStatus.badge}`}>{statusLoading ? 'Consultando…' : currentStatus.label}</span>
            <p className="mt-4 text-sm leading-6 text-slate-600 dark:text-slate-300">{isConnected ? 'A conexão está ativa. Os sinais de contato e de anúncio podem ser recebidos pelo sistema.' : 'Conecte o WhatsApp para receber os sinais de contato e anúncio.'}</p>
            <button type="button" onClick={isConnected ? fetchStatus : handleConnect} disabled={statusLoading || Boolean(actionLoading)} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50">{Icons.Refresh()}{isConnected ? 'Atualizar conexão' : actionLoading ? 'Conectando…' : 'Conectar WhatsApp'}</button>
            {qrcode && !isConnected && <img src={qrcode} alt="QR Code para conectar o WhatsApp da ATOS" className="mt-5 h-56 w-56 max-w-full" />}
            {isConnected && <details className="mt-6 border-t border-slate-100 dark:border-slate-700/80 pt-4 text-sm text-slate-500 dark:text-slate-400"><summary className="cursor-pointer py-2">Opções da conexão</summary><button type="button" onClick={handleLogout} disabled={Boolean(actionLoading)} className="mt-2 min-h-11 rounded-lg border border-red-200 dark:border-red-500/30 px-4 text-red-700 dark:text-red-300 disabled:opacity-50">Desconectar WhatsApp</button></details>}
        </section>
        <section className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-950 dark:text-slate-100">Envio para a Meta</h2>
            <p className="mt-4 text-sm font-semibold text-slate-800 dark:text-slate-100">{!metaInfo ? 'Consultando configuração…' : metaInfo.hasAccessToken && (metaInfo.hasPixelId || metaInfo.hasMessagingDatasetId) ? 'Credenciais de envio carregadas' : 'Configuração de envio pendente'}</p>
            <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">{metaInfo?.messagingConfigured ? 'Configuração de conversões do WhatsApp carregada. Confira o recebimento dos eventos na Meta.' : 'A conexão específica de conversões do WhatsApp ainda precisa ser concluída na Meta.'}</p>
            <a href="https://business.facebook.com/events_manager2" target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-brandLink hover:underline">Abrir Gerenciador de Eventos <Icons.ExternalLink /></a>
            <p className="mt-4 border-t border-slate-100 dark:border-slate-700/80 pt-4 text-xs leading-5 text-slate-500 dark:text-slate-400">Credenciais carregadas não comprovam recebimento ou atribuição. Consulte os resultados em Histórico de leads e Compras automáticas.</p>
        </section>
    </div>;

    const renderMainContent = () => {
        if (IS_ATOS && activeView === 'purchases') return <MetaPurchasesPanel apiBaseUrl={API_BASE_URL} authConfig={authConfig} expanded onSettings={() => setActiveView('settings')} onOrders={() => navigate('/orders')} />;
        if (activeView === 'settings') {
            return (
                <div className="h-full overflow-y-auto">
                    {IS_ATOS ? renderAtosSettings() : renderSettingsView()}
                </div>
            );
        }

        if (activeView === 'auto_reply') {
            return (
                <div className="h-full overflow-y-auto">
                    {renderAutoReplyView()}
                </div>
            );
        }

        if (activeView === 'typebot') {
            return (
                <div className="h-full overflow-y-auto">
                    {renderTypebotView()}
                </div>
            );
        }

        if (activeView === 'history') {
            return (
                <div className="h-full overflow-y-auto">
                    {renderHistoryView()}
                </div>
            );
        }

        return IS_ATOS ? <div className="h-full overflow-y-auto">{renderLabelsView()}</div> : renderLabelsView();
    };

    return (
        <MobileHeaderSlotContext.Provider value={mobileHeaderSlot}>
        <div className="whatsapp-shell flex h-dvh w-full flex-col overflow-hidden bg-slate-50 dark:bg-slate-800 lg:w-screen lg:flex-row">
            <div className="shell-mobile-bar">
                <button type="button" className="shell-icon-button" onClick={() => navigate('/')} aria-label="Voltar ao ERP"><Icons.Back /></button>
                <div className="shell-mobile-page-header" ref={setMobileHeaderSlot} />
            </div>
            <aside className="ds-sidebar flex shrink-0 flex-col bg-[#091A2D] px-3 py-3 text-slate-100 lg:h-full lg:w-[280px] lg:px-5 lg:py-6">
                <div className="hidden shrink-0 border-b border-slate-800 pb-5 text-center lg:block">
                    <img
                        src={appConfig.logoWhiteUrl}
                        alt={appConfig.brandName}
                        className={`mx-auto h-12 max-w-[180px] object-contain ${appConfig.logoWhiteUrl === appConfig.logoUrl ? "tenant-logo" : ""}`}
                        onError={(event) => {
                            event.currentTarget.style.display = 'none';
                            const fallback = document.getElementById('whatsapp-sidebar-logo-text');
                            if (fallback) fallback.style.display = 'block';
                        }}
                    />
                    <h1 id="whatsapp-sidebar-logo-text" className="mt-3 hidden text-lg font-semibold tracking-wide text-white">{appConfig.orderPrefix}</h1>
                    <span className="mt-2 block text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">
                        {IS_ATOS ? 'LEADS E VENDAS' : 'MÓDULO WHATSAPP'}
                    </span>
                    <div className={`mt-4 inline-flex w-fit items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ${currentStatus.badge}`}>
                        <span className={`h-2 w-2 rounded-full ${currentStatus.dot}`} />
                        {statusLoading ? 'Consultando...' : currentStatus.label}
                    </div>
                </div>

                <nav className="flex shrink-0 gap-2 overflow-x-auto pb-1 lg:block lg:flex-1 lg:space-y-2 lg:overflow-visible lg:py-5">
                    {navigationItems.map(item => {
                        const active = item.id === activeView;

                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActiveView(item.id)}
                                aria-current={active ? 'page' : undefined}
                                className={`inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition lg:w-full lg:gap-3 lg:px-4 lg:py-3 lg:text-sm ${active ? 'bg-brand text-brandInk shadow-sm' : 'text-slate-300 hover:bg-slate-800 hover:text-white'}`}
                            >
                                {item.icon}
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                    <ThemeToggle className="shrink-0 text-slate-300 lg:w-full" />
                </nav>

                <div className="hidden shrink-0 border-t border-slate-800 pt-5 lg:block">
                    <button
                        type="button"
                        onClick={() => navigate('/')}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-300 transition hover:border-brandLink hover:bg-slate-800 hover:text-white"
                    >
                        {Icons.Back()}
                        <span>Voltar ao ERP Principal</span>
                    </button>
                </div>
            </aside>

            <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-slate-50 dark:bg-slate-800 lg:h-screen">
                <div className="ds-whatsapp-userbar"><span>{user?.role === 'admin' ? 'ADMINISTRADOR' : 'COLABORADOR'}</span><strong>{user?.name}</strong></div>
                <PageContainer className="ds-whatsapp-heading"><PageHeader title="WhatsApp" description="Gestão de conversas, leads e integrações" icon={<Icons.Whatsapp />}
    actions={<div className="ds-actions">{IS_ATOS && <span className="text-sm text-slate-600 dark:text-slate-300"><strong>{loadingLeadHistory ? '…' : sentLeadsTotal}</strong> leads recebidos pela Meta</span>}<button type="button" onClick={() => navigate('/')} aria-label="Voltar ao ERP" className="whatsapp-back-source inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 lg:hidden"><Icons.Back /></button></div>} /></PageContainer>
                {IS_ATOS && error && <p role="alert" className="mx-4 mt-3 shrink-0 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-3 text-sm text-red-800 dark:text-red-300">{error}</p>}
                {IS_ATOS && success && <p role="status" className="mx-4 mt-3 shrink-0 rounded-lg border border-emerald-200 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-300">{success}</p>}
                <div className="ds-whatsapp-content min-h-0 flex-1 overflow-hidden">
                    {renderMainContent()}
                </div>
            </main>
        </div>
        </MobileHeaderSlotContext.Provider>
    );
};

export default WhatsappDashboard;
