import { Icons } from './Icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Modal from './Modal';
import { Button, IconButton, Input, Skeleton, StatusBadge } from './oryon/ui';
import { getCalendarConnectionLabel, getCalendarConnectionTone, normalizeCalendarReminderInputs } from '../utils/calendarIntegration';
import './GoogleCalendarIntegrationPanel.css';

const CalendarIcon = Icons.Calendar;

const initialIntegration = {
    configured: false,
    server_ready: false,
    credentials_configured: false,
    client_id: '',
    redirect_uri: '',
    reminder_days: [7, 5, 3, 1, 0],
    health: 'disconnected',
    pending_count: 0,
    failed_count: 0
};

export default function GoogleCalendarIntegrationPanel({ token, apiBaseUrl, label = 'Google Agenda' }) {
    const [open, setOpen] = useState(false);
    const [integration, setIntegration] = useState(initialIntegration);
    const [reminders, setReminders] = useState(initialIntegration.reminder_days.map(String));
    const [busy, setBusy] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [message, setMessage] = useState('');
    const [showCredentialForm, setShowCredentialForm] = useState(false);
    const [clientId, setClientId] = useState('');
    const [clientSecret, setClientSecret] = useState('');

    const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);
    const endpoint = `${apiBaseUrl}/calendar/integration`;

    const load = useCallback(async (refreshDrafts = true) => {
        try {
            const { data } = await axios.get(endpoint, { headers });
            setLoadError('');
            setIntegration(data);
            if (refreshDrafts) {
                setReminders((data.reminder_days || initialIntegration.reminder_days).map(String));
                setClientId(data.client_id || '');
                if (!data.credentials_configured) setShowCredentialForm(true);
            }
        } catch (error) {
            setLoadError(error.response?.data?.message || 'Não foi possível consultar o Google Agenda.');
        } finally {
            setLoading(false);
        }
    }, [endpoint, headers]);

    // eslint-disable-next-line react-hooks/set-state-in-effect
    useEffect(() => { load(); }, [load]);

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const result = params.get('calendar');
        if (!result) return;
        // O retorno do OAuth precisa restaurar o painel e o resultado da ação.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setOpen(true);
        setMessage(result === 'connected' ? 'Google Agenda conectado com sucesso.' : 'A conexão com o Google não foi concluída.');
        params.delete('calendar');
        const query = params.toString();
        window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
    }, []);

    useEffect(() => {
        if (!open || !integration.pending_count) return undefined;
        const timer = window.setInterval(() => load(false), 5000);
        return () => window.clearInterval(timer);
    }, [open, integration.pending_count, load]);

    const run = async (action, successMessage) => {
        setBusy(true);
        setMessage('');
        try {
            await action();
            setMessage(successMessage);
            await load();
        } catch (error) {
            setMessage(error.response?.data?.message || error.message || 'Não foi possível concluir esta ação.');
        } finally { setBusy(false); }
    };

    const connect = () => run(async () => {
        const { data } = await axios.post(`${apiBaseUrl}/calendar/oauth/start`, {}, { headers });
        window.location.assign(data.authorization_url);
    }, 'Abrindo o Google...');

    const saveConfiguration = () => run(async () => {
        await axios.put(`${apiBaseUrl}/calendar/configuration`, {
            client_id: clientId,
            client_secret: clientSecret
        }, { headers });
        setClientSecret('');
        setShowCredentialForm(false);
    }, 'Configuração salva. Agora conecte o e-mail da empresa.');

    const copyRedirectUri = async () => {
        try {
            await navigator.clipboard.writeText(integration.redirect_uri);
            setMessage('URI de redirecionamento copiada.');
        } catch {
            setMessage('Selecione e copie a URI de redirecionamento.');
        }
    };

    const save = () => run(async () => {
        const reminder_days = normalizeCalendarReminderInputs(reminders);
        await axios.put(endpoint, { reminder_days }, { headers });
    }, 'Lembretes salvos. Os pedidos ativos serão atualizados.');

    const sync = () => run(
        () => axios.post(`${endpoint}/sync-active`, {}, { headers }),
        'Pedidos ativos adicionados à fila de sincronização.'
    );

    const retry = () => run(
        () => axios.post(`${endpoint}/retry`, {}, { headers }),
        'Sincronizações com erro foram reenfileiradas.'
    );

    const disconnect = () => {
        if (!window.confirm('Desconectar o Google Agenda desta empresa?')) return;
        run(() => axios.delete(endpoint, { headers }), 'Google Agenda desconectado.');
    };

    const updateReminder = (index, value) => setReminders(current => current.map((item, itemIndex) => itemIndex === index ? value : item));
    const addReminder = () => setReminders(current => {
        if (current.length >= 5) return current;
        const next = [7, 5, 3, 1, 0, 2, 4, 6].find(value => !current.includes(String(value))) ?? 0;
        return [...current, String(next)];
    });
    const removeReminder = (index) => setReminders(current => current.length > 1 ? current.filter((_, itemIndex) => itemIndex !== index) : current);
    const tone = loading ? 'neutral' : loadError ? 'danger' : getCalendarConnectionTone(integration);
    const connectionLabel = loading ? 'Consultando' : loadError ? 'Indisponível' : getCalendarConnectionLabel(integration);
    const needsReconnect = integration.configured && integration.health === 'reconnect_required';
    const savedReminders = integration.reminder_days || initialIntegration.reminder_days;
    const refreshStatus = () => {
        setLoading(true);
        load();
    };

    return (
        <>
            <Button variant="outline" className={`calendar-trigger calendar-trigger--${tone}`} onClick={() => setOpen(true)}
                aria-label={`${label}, ${connectionLabel}`} aria-haspopup="dialog" icon={<CalendarIcon />}>
                <span className="calendar-trigger-text">
                    <span>{label}</span>
                    <small><i aria-hidden="true" />{connectionLabel}</small>
                </span>
            </Button>

            <Modal manageFocus isOpen={open} onClose={() => setOpen(false)} title="Google Agenda" className="calendar-dialog">
                <div className="calendar-panel">
                    {message && <div className="calendar-message" role="status">{message}</div>}

                    {loading ? <Skeleton label="Consultando Google Agenda" /> : loadError ? (
                        <div className="calendar-empty">
                            <p role="alert" className="calendar-warning">{loadError}</p>
                            <Button variant="outline" onClick={refreshStatus}>Consultar novamente</Button>
                        </div>
                    ) : <>
                        <section className="calendar-account" aria-label="Conta Google">
                            <div className="calendar-account-heading">
                                <span className="calendar-account-icon" aria-hidden="true"><CalendarIcon size={20} /></span>
                                <div className="calendar-account-copy">
                                    <h4>Conta Google</h4>
                                    {integration.account_email && <p>{integration.account_email}</p>}
                                </div>
                                <StatusBadge tone={tone}>{needsReconnect ? 'Reconexão necessária' : connectionLabel}</StatusBadge>
                            </div>
                            {needsReconnect && <>
                                <p>Autorize novamente a conta para retomar a sincronização das entregas.</p>
                                {integration.last_error && integration.last_error !== 'Reconecte a conta Google.' && (
                                    <p className="calendar-warning">{integration.last_error}</p>
                                )}
                                <Button variant="primary" icon={<Icons.Refresh />} onClick={connect} busy={busy}
                                    busyLabel="Abrindo o Google…" disabled={!integration.server_ready}>Reconectar conta Google</Button>
                            </>}
                        </section>
                        {!integration.configured ? (
                            <div className="calendar-empty">
                                {(showCredentialForm || !integration.credentials_configured) ? (
                                    <section className="calendar-credentials">
                                        <div className="calendar-credentials__heading">
                                            <div>
                                                <strong>Configuração do Google</strong>
                                                <p>Crie uma credencial “Aplicativo da Web” no Google Cloud e informe os dados abaixo.</p>
                                            </div>
                                            <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">Abrir Google Cloud</a>
                                        </div>

                                        <label className="calendar-field">
                                            <span>Client ID</span>
                                            <Input type="text" value={clientId} onChange={event => setClientId(event.target.value)} placeholder="000000000000-xxxx.apps.googleusercontent.com" autoComplete="off" />
                                        </label>
                                        <label className="calendar-field">
                                            <span>Client Secret</span>
                                            <Input type="password" value={clientSecret} onChange={event => setClientSecret(event.target.value)} placeholder={integration.credentials_configured ? 'Deixe vazio para manter o atual' : 'Cole o Client Secret'} autoComplete="new-password" />
                                        </label>
                                        <label className="calendar-field">
                                            <span>URI de redirecionamento autorizada</span>
                                            <div className="calendar-copy-field">
                                                <Input type="text" value={integration.redirect_uri || ''} readOnly />
                                                <Button variant="outline" onClick={copyRedirectUri}>Copiar URI</Button>
                                            </div>
                                            <small>Cadastre esta URI exatamente igual no Google Cloud.</small>
                                        </label>

                                        <div className="calendar-credential-actions">
                                            {integration.credentials_configured && <Button variant="outline" onClick={() => setShowCredentialForm(false)}>Cancelar</Button>}
                                            <Button onClick={saveConfiguration} busy={busy} busyLabel="Salvando…"
                                                disabled={!clientId.trim() || (!clientSecret && !integration.credentials_configured)}>Salvar configuração</Button>
                                        </div>
                                    </section>
                                ) : (
                                    <>
                                        <div className="calendar-ready"><strong>Configuração pronta</strong><span>Agora escolha o e-mail Google da empresa.</span></div>
                                        <div className="calendar-connect-actions">
                                            <Button icon={<CalendarIcon />} onClick={connect} busy={busy} busyLabel="Abrindo o Google…"
                                                disabled={!integration.server_ready}>Conectar e-mail Google</Button>
                                            <Button variant="outline" onClick={() => setShowCredentialForm(true)}>Alterar configuração</Button>
                                        </div>
                                    </>
                                )}
                            </div>
                        ) : (
                            <>
                                <details className="calendar-disclosure calendar-reminder-editor">
                                    <summary tabIndex={0}>
                                        <span className="calendar-disclosure-label"><Icons.Clock size={18} /> Lembretes</span>
                                        <span className="calendar-disclosure-action">Editar <Icons.ChevronDown size={16} /></span>
                                        <span className="calendar-reminder-preview">{savedReminders.map(day => (
                                            <span key={day}>{Number(day) === 0 ? 'No dia' : Number(day) === 1 ? '1 dia' : `${day} dias`}</span>
                                        ))}</span>
                                    </summary>
                                    <div className="calendar-disclosure-body">
                                        <p>Dias antes da entrega. Use 0 para receber no dia.</p>
                                        <div className="calendar-reminders">
                                            {reminders.map((value, index) => (
                                                <div className="calendar-reminder-input" key={index}>
                                                    <Input type="number" inputMode="numeric" min="0" max="28" step="1" value={value}
                                                        onChange={event => updateReminder(index, event.target.value)} aria-label={`Lembrete ${index + 1} em dias`} />
                                                    <IconButton icon={<Icons.Close size={16} />} disabled={reminders.length === 1}
                                                        onClick={() => removeReminder(index)} label={`Remover lembrete ${index + 1}`} />
                                                </div>
                                            ))}
                                        </div>
                                        <div className="calendar-actions">
                                            {reminders.length < 5 && <Button variant="outline" icon={<Icons.Plus />} onClick={addReminder}>Adicionar lembrete</Button>}
                                            <Button onClick={save} busy={busy} busyLabel="Salvando…">Salvar lembretes</Button>
                                        </div>
                                    </div>
                                </details>

                                <section className="calendar-sync" aria-labelledby="calendar-sync-title">
                                    <h4 id="calendar-sync-title"><Icons.Refresh size={18} /> Sincronização</h4>
                                    <dl className="calendar-health">
                                        <div><dt>Pendentes</dt><dd>{integration.pending_count || 0}</dd></div>
                                        <div><dt>Com erro</dt><dd data-error={integration.failed_count > 0}>{integration.failed_count || 0}</dd></div>
                                    </dl>
                                    <p className="calendar-last-sync">
                                        Última sincronização <strong>{integration.last_synced_at
                                            ? new Date(integration.last_synced_at).toLocaleString('pt-BR')
                                            : 'Ainda não ocorreu'}</strong>
                                    </p>
                                    {!needsReconnect && integration.last_error && <p className="calendar-warning" role="status">{integration.last_error}</p>}
                                    {!needsReconnect && <div className="calendar-actions">
                                        <Button variant="outline" onClick={sync} disabled={busy}>Sincronizar pedidos ativos</Button>
                                        {integration.failed_count > 0 && <Button variant="outline" onClick={retry} disabled={busy}>Tentar novamente</Button>}
                                    </div>}
                                </section>

                                <details className="calendar-disclosure">
                                    <summary tabIndex={0}>
                                        <span className="calendar-disclosure-label">Gerenciar conexão</span>
                                        <span className="calendar-disclosure-action"><Icons.ChevronDown size={16} /></span>
                                    </summary>
                                    <div className="calendar-disclosure-body calendar-actions">
                                        {integration.calendar_url && <a className="ds-button ds-button--outline" href={integration.calendar_url} target="_blank" rel="noreferrer">
                                            <Icons.ExternalLink size={16} /> Abrir agenda
                                        </a>}
                                        <Button variant="destructive" onClick={disconnect} disabled={busy}>Desconectar</Button>
                                    </div>
                                </details>
                            </>
                        )}
                    </>}
                </div>
            </Modal>
        </>
    );
}
