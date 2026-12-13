import { formatMoney as formatBRL } from '../utils/format';
import { Icons } from '../components/Icons';
import { useFinancePreview, useFinanceApi, notifyFinancePreview } from '../utils/financePreview';
import { Button, DatePicker, DataTable, EmptyState, FilterBar, IconButton, Input, MetricCard, PageHeader, SearchInput, Select, StatusBadge, Tabs } from '../components/oryon/ui';
import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { financeDay, seriesRequestId } from '../utils/financeEntry';
import './FinanceTransactions.css';
import Modal from '../components/Modal';
import Swal from '../utils/swal.jsx';
import { appConfig } from '../config/appConfig';
import {
    formatCurrencyInput,
    formatCurrencyValueInput,
    parseCurrencyInput
} from '../utils/currencyInput';

const isOpenAccount = transaction => ['Pendente', 'Parcial'].includes(transaction.status);

const escapeRegExp = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const ORDER_CODE_PATTERN = new RegExp(`(#${escapeRegExp(appConfig.orderPrefix)}-\\d+)`, 'i');
const ORDER_CODE_WITH_CLIENT_PATTERN = new RegExp(`(#${escapeRegExp(appConfig.orderPrefix)}-\\d+)(?:\\s*(?:-|–)\\s*(.*))?`, 'i');



const FinanceTransactions = () => {
    const preview = useFinancePreview();
    const api = useFinanceApi();
    const { token, user, API_BASE_URL } = useAuth();
    const [transactions, setTransactions] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [orders, setOrders] = useState([]);

    const openUndated = new URLSearchParams(window.location.search).get('sem_data') === '1';
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState(openUndated ? 'Histórico' : 'A Receber');

    const [historyType, setHistoryType] = useState('Todas');
    const [searchQuery, setSearchQuery] = useState('');
    const [monthFilter, setMonthFilter] = useState(financeDay().slice(0, 7));
    const [onlyUndated, setOnlyUndated] = useState(openUndated);
    const [saving, setSaving] = useState(false);
    const [expandedOrders, setExpandedOrders] = useState({});
    const [selectedTransactionIds, setSelectedTransactionIds] = useState([]);

    // Centro de custo removido do estado inicial visível (mantido como vazio por segurança de banco)
    const initialFormState = {
        description: '',
        type: 'Despesa',
        amount: '',
        chart_of_account_id: '',
        cost_center_id: '',
        status: 'Pendente',
        repeat_count: '1',
        repeat_interval: 'monthly'
    };
    const [formData, setFormData] = useState(initialFormState);

    const fetchTransactions = () => {
        api.get(`${API_BASE_URL}/api/finance/transactions`, { headers: { Authorization: `Bearer ${token}` } })
            .then(res => {
                setTransactions(res.data);
                setSelectedTransactionIds((current) => current.filter((id) =>
                    res.data.some((transaction) => transaction.id === id && isOpenAccount(transaction))
                ));
            })
            .catch(err => console.error("Erro", err));
    };

    useEffect(() => {
        fetchTransactions();
        const config = { headers: { Authorization: `Bearer ${token}` } };
        api.get(`${API_BASE_URL}/api/finance/accounts`, config)
            .then(response => setAccounts(response.data))
            .catch(error => console.error(error));
        api.get(`${API_BASE_URL}/api/orders`, config)
            .then(response => setOrders(response.data.orders || []))
            .catch(error => console.error("Erro ao buscar pedidos para nomes", error));
    }, [API_BASE_URL, token]); // eslint-disable-line react-hooks/exhaustive-deps

    const formatISODate = (year, month, day) => {
        const safeMonth = String(month).padStart(2, '0');
        const safeDay = String(day).padStart(2, '0');
        return `${year}-${safeMonth}-${safeDay}`;
    };

    const getDaysInMonth = (year, monthIndex) => new Date(year, monthIndex + 1, 0).getDate();

    const shiftDateByInterval = (dateString, index, interval) => {
        if (!dateString || index === 0) return dateString;

        const [baseYear, baseMonth, baseDay] = dateString.split('-').map(Number);

        if (interval === 'monthly') {
            const monthOffset = (baseMonth - 1) + index;
            const targetYear = baseYear + Math.floor(monthOffset / 12);
            const targetMonthIndex = ((monthOffset % 12) + 12) % 12;
            const safeDay = Math.min(baseDay, getDaysInMonth(targetYear, targetMonthIndex));
            return formatISODate(targetYear, targetMonthIndex + 1, safeDay);
        }

        if (interval === 'yearly') {
            const targetYear = baseYear + index;
            const safeDay = Math.min(baseDay, getDaysInMonth(targetYear, baseMonth - 1));
            return formatISODate(targetYear, baseMonth, safeDay);
        }

        const nextDate = new Date(baseYear, baseMonth - 1, baseDay);
        const increment = interval === 'weekly' ? 7 * index : index;
        nextDate.setDate(nextDate.getDate() + increment);
        return formatISODate(nextDate.getFullYear(), nextDate.getMonth() + 1, nextDate.getDate());
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (preview) return notifyFinancePreview();
        if (saving) return;
        setSaving(true);
        try {
            const repeatCount = Math.max(1, parseInt(formData.repeat_count || '1', 10) || 1);
            const repeatInterval = formData.repeat_interval || 'monthly';
            const basePayload = {
                description: formData.description.trim(),
                type: formData.type,
                status: formData.status,
                amount: parseCurrencyInput(formData.amount),
                due_date: new FormData(e.currentTarget).get('due_date'),
                chart_of_account_id: formData.chart_of_account_id || '',
                cost_center_id: formData.cost_center_id || ''
            };

            const launches = Array.from({ length: repeatCount }, (_, index) => {
                const dueDate = shiftDateByInterval(basePayload.due_date, index, repeatInterval);
                return {
                    ...basePayload,
                    description: repeatCount > 1 ? `${basePayload.description} (${index + 1}/${repeatCount})` : basePayload.description,
                    due_date: dueDate,
                    payment_date: basePayload.status === 'Pago' ? dueDate : null
                };
            });

            const slot = `oryon:finance:request:${user?.id || ''}`;
            const requestId = seriesRequestId(sessionStorage, slot, launches);
            await api.post(`${API_BASE_URL}/api/finance/transactions/series`, {
                request_id: requestId, entries: launches
            }, { headers: { Authorization: `Bearer ${token}` } });
            sessionStorage.removeItem(slot);

            Swal.fire({
                title: 'Sucesso',
                text: repeatCount > 1 ? `${repeatCount} lançamentos registrados com sucesso!` : 'Lançamento registrado!',
                icon: 'success',
                timer: 1700,
                showConfirmButton: false
            });
            fetchTransactions();
            setIsModalOpen(false);
            setFormData(initialFormState);
        } catch (error) {
            Swal.fire('Erro', error.response?.data?.error || 'Não foi possível confirmar. Reenvie com os mesmos dados para conferir o registro.', 'error');
        } finally {
            setSaving(false);
        }
    };

    const handlePay = async (transaction) => {
        const today = financeDay();
        const pendingAmount = Number(transaction?.amount || 0);
        const actionLabel = transaction?.type === 'Receita' ? 'receber' : 'pagar';

        const result = await Swal.fire({
            title: transaction?.type === 'Receita' ? 'Registrar recebimento' : 'Registrar pagamento',
            customClass: { popup: 'finance-settlement-popup' },
            html: `
                <div style="text-align:left; display:flex; flex-direction:column; gap:12px;">
                    <div style="font-size:0.9rem; color:var(--dark-muted, #475569);">
                        Valor pendente: <strong>${formatMoney(pendingAmount)}</strong>
                    </div>
                    <label for="swal-paid-amount">Valor da baixa</label>
                    <input id="swal-paid-amount" class="swal2-input" type="text" inputmode="decimal" value="${formatCurrencyValueInput(pendingAmount)}">
                    <label for="swal-payment-date">Data da baixa</label>
                    <input id="swal-payment-date" class="swal2-input" type="date" value="${today}">
                    <label for="swal-payment-method">Forma de pagamento</label>
                    <input id="swal-payment-method" class="swal2-input" type="text" value="Dinheiro/PIX">
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: 'Confirmar baixa',
            cancelButtonText: 'Cancelar',
            focusConfirm: false,
            didOpen: () => {
                const amountInput = document.getElementById('swal-paid-amount');
                amountInput?.addEventListener('input', (event) => {
                    event.target.value = formatCurrencyInput(event.target.value);
                });
            },
            preConfirm: () => {
                const paidAmount = parseCurrencyInput(document.getElementById('swal-paid-amount')?.value || '');
                const paymentDate = document.getElementById('swal-payment-date')?.value || '';
                const paymentMethod = (document.getElementById('swal-payment-method')?.value || '').trim();

                if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
                    Swal.showValidationMessage(`Informe um valor válido para ${actionLabel}.`);
                    return false;
                }

                if (paidAmount > pendingAmount) {
                    Swal.showValidationMessage('O valor informado não pode ser maior que o valor pendente.');
                    return false;
                }

                if (!paymentDate) {
                    Swal.showValidationMessage('Informe a data da baixa.');
                    return false;
                }

                return {
                    paid_amount: Number(paidAmount.toFixed(2)),
                    payment_date: paymentDate,
                    payment_method: paymentMethod || 'Dinheiro/PIX'
                };
            }
        });

        if (!result.isConfirmed || !result.value) return;

        try {
            await api.put(
                `${API_BASE_URL}/api/finance/transactions/${transaction.id}/pay`,
                result.value,
                { headers: { Authorization: `Bearer ${token}` } }
            );

            fetchTransactions();

            const isPartial = result.value.paid_amount < pendingAmount;
            Swal.fire({
                title: isPartial ? 'Baixa parcial!' : 'Baixada!',
                text: isPartial
                    ? `Foi baixado ${formatMoney(result.value.paid_amount)} e o restante continuou pendente.`
                    : 'Conta marcada como paga.',
                icon: 'success',
                timer: 1800,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('Erro', error.response?.data?.error || 'Falha ao baixar conta.', 'error');
        }
    };

    const reconcilePaymentDate = async (id) => {
        const { isConfirmed, value } = await Swal.fire({
            title: 'Data da baixa',
            input: 'date',
            inputLabel: 'Informe a data de pagamento que consta no comprovante.',
            inputValidator: (date) => !date && 'Informe a data do comprovante.',
            showCancelButton: true,
            confirmButtonText: 'Salvar data',
            cancelButtonText: 'Cancelar'
        });
        if (!isConfirmed) return;
        try {
            await api.put(`${API_BASE_URL}/api/finance/transactions/${id}/payment-date`,
                { payment_date: value }, { headers: { Authorization: `Bearer ${token}` } });
            fetchTransactions();
        } catch (error) {
            Swal.fire('Data não registrada', error.response?.data?.error || 'Não foi possível salvar a data.', 'error');
        }
    };

    const handleDelete = async (id) => {
        const result = await Swal.fire({ title: 'Excluir?', text: 'Deseja apagar este registro?', icon: 'warning', showCancelButton: true, confirmButtonColor: '#EF4444', confirmButtonText: 'Sim' });
        if (result.isConfirmed) {
            if (preview) return notifyFinancePreview();
            await api.delete(`${API_BASE_URL}/api/finance/transactions/${id}`, { headers: { Authorization: `Bearer ${token}` } });
            fetchTransactions();
        }
    };

    const toggleAccordion = (orderId) => {
        setExpandedOrders(prev => ({ ...prev, [orderId]: !prev[orderId] }));
    };

    const formatMoney = (val) => formatBRL(val);
    const formatDate = (dateStr) => { if (!dateStr) return '-'; const [y, m, d] = dateStr.split('-'); return `${d}/${m}/${y}`; };

    const summary = useMemo(() => {
        let receitas = 0; let despesas = 0;
        transactions.forEach(t => {
            if (t.status === 'Pago' && t.movement_date) {
                if (t.type === 'Receita') receitas += parseFloat(t.amount);
                if (t.type === 'Despesa') despesas += parseFloat(t.amount);
            }
        });
        return { receitas, despesas, saldo: receitas - despesas };
    }, [transactions]);

    const processedData = useMemo(() => {
        const searchLower = searchQuery.toLowerCase();

        if (activeTab === 'Histórico') {
            const historyItems = transactions.filter(t => {
                if (t.status !== 'Pago') return false;
                if (historyType === 'Receitas' && t.type !== 'Receita') return false;
                if (historyType === 'Despesas' && t.type !== 'Despesa') return false;
                const itemMonth = t.movement_date?.slice(0, 7);
                if (onlyUndated ? itemMonth : monthFilter && itemMonth !== monthFilter) return false;
                if (searchQuery && !t.description.toLowerCase().includes(searchLower)) return false;
                return true;
            }).sort((a, b) => (b.movement_date || '').localeCompare(a.movement_date || ''));
            return { type: 'history', items: historyItems };
        }

        if (activeTab === 'A Pagar') {
            const pendingDespesas = transactions.filter(t => {
                if (t.type !== 'Despesa' || !isOpenAccount(t)) return false;
                if (searchQuery && !t.description.toLowerCase().includes(searchLower)) return false;
                return true;
            }).sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
            return { type: 'payable', items: pendingDespesas };
        }

        if (activeTab === 'A Receber') {
            const pendingReceitas = transactions.filter(t => t.type === 'Receita' && (t.status === 'Pago' || isOpenAccount(t)));
            const groups = {};
            const avulsas = [];

            pendingReceitas.forEach(t => {
                const match = t.description.match(ORDER_CODE_PATTERN);
                let orderId = match ? match[1].toUpperCase() : null;

                let resolvedClientName = 'Cliente Avulso/Não Localizado';

                if (orderId) {
                    const linkedOrder = orders.find(o => o.tracking_code === orderId);
                    if (linkedOrder && linkedOrder.client_name) {
                        resolvedClientName = linkedOrder.client_name;
                    } else {
                        const regexFallback = t.description.match(ORDER_CODE_WITH_CLIENT_PATTERN);
                        if (regexFallback && regexFallback[2]) resolvedClientName = regexFallback[2].trim();
                    }
                }

                const matchesSearch = !searchQuery ||
                    t.description.toLowerCase().includes(searchLower) ||
                    resolvedClientName.toLowerCase().includes(searchLower) ||
                    (orderId && orderId.toLowerCase().includes(searchLower));

                if (orderId) {
                    if (!groups[orderId]) {
                        groups[orderId] = { orderId, clientName: resolvedClientName, total: 0, paid: 0, pending: 0, transactions: [], matchesSearch: false };
                    }
                    if (matchesSearch) groups[orderId].matchesSearch = true;

                    const val = parseFloat(t.amount);
                    groups[orderId].transactions.push(t);
                    groups[orderId].total += val;
                    if (t.status === 'Pago') groups[orderId].paid += val;
                    else groups[orderId].pending += val;
                } else {
                    if (matchesSearch && isOpenAccount(t)) avulsas.push(t);
                }
            });

            const groupedArray = Object.values(groups)
                .map(g => {
                    let overallStatus = 'Pendente';
                    if (g.pending === 0 && g.paid > 0) overallStatus = 'Pago';
                    else if (g.paid > 0 && g.pending > 0) overallStatus = 'Parcial';
                    return { ...g, overallStatus };
                })
                .filter(g => g.overallStatus !== 'Pago' && g.matchesSearch);

            return { type: 'receivable', groups: groupedArray, avulsas };
        }
    }, [transactions, activeTab, searchQuery, monthFilter, onlyUndated, orders, historyType]);

    const selectableTransactionIds = useMemo(() => {
        if (activeTab === 'A Receber') {
            return [
                ...processedData.groups.flatMap((group) => group.transactions
                    .filter((transaction) => isOpenAccount(transaction))
                    .map((transaction) => transaction.id)),
                ...processedData.avulsas.map((transaction) => transaction.id)
            ];
        }

        if (activeTab === 'A Pagar') {
            return processedData.items.map((transaction) => transaction.id);
        }

        return [];
    }, [activeTab, processedData]);

    const selectedTransactions = useMemo(() => transactions.filter((transaction) =>
        selectedTransactionIds.includes(transaction.id) && isOpenAccount(transaction)
    ), [transactions, selectedTransactionIds]);

    const selectedTotal = useMemo(() => selectedTransactions.reduce(
        (total, transaction) => total + Number(transaction.amount || 0),
        0
    ), [selectedTransactions]);

    const allVisibleSelected = selectableTransactionIds.length > 0
        && selectableTransactionIds.every((id) => selectedTransactionIds.includes(id));

    const toggleSelection = (ids) => {
        const safeIds = [...new Set(ids)];
        setSelectedTransactionIds((current) => {
            const allSelected = safeIds.every((id) => current.includes(id));
            if (allSelected) return current.filter((id) => !safeIds.includes(id));
            return [...new Set([...current, ...safeIds])];
        });
    };

    const handleBatchPay = async () => {
        if (selectedTransactions.length === 0) return;

        const today = financeDay();
        const isReceivable = activeTab === 'A Receber';
        const result = await Swal.fire({
            title: isReceivable ? 'Dar baixa nos recebimentos?' : 'Pagar contas selecionadas?',
            customClass: { popup: 'finance-settlement-popup' },
            html: `
                <div style="text-align:left; display:flex; flex-direction:column; gap:12px;">
                    <div style="font-size:0.9rem; color:var(--dark-muted, #475569);">
                        <strong>${selectedTransactions.length}</strong> conta(s) selecionada(s), total de
                        <strong> ${formatMoney(selectedTotal)}</strong>.
                    </div>
                    <div style="font-size:0.82rem; color:var(--dark-muted, #64748B);">A baixa em lote será integral. Para baixa parcial, use o botão individual da conta.</div>
                    <label for="swal-batch-payment-date">Data da baixa</label>
                    <input id="swal-batch-payment-date" class="swal2-input" type="date" value="${today}">
                    <label for="swal-batch-payment-method">Forma de pagamento</label>
                    <input id="swal-batch-payment-method" class="swal2-input" type="text" value="Dinheiro/PIX">
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: isReceivable ? 'Confirmar baixa' : 'Confirmar pagamento',
            cancelButtonText: 'Cancelar',
            focusConfirm: false,
            preConfirm: () => {
                const paymentDate = document.getElementById('swal-batch-payment-date')?.value || '';
                const paymentMethod = (document.getElementById('swal-batch-payment-method')?.value || '').trim();
                if (!paymentDate) {
                    Swal.showValidationMessage('Informe a data da baixa.');
                    return false;
                }
                return {
                    payment_date: paymentDate,
                    payment_method: paymentMethod || 'Dinheiro/PIX'
                };
            }
        });

        if (!result.isConfirmed || !result.value) return;

        try {
            const response = await api.put(
                `${API_BASE_URL}/api/finance/transactions/pay-batch`,
                {
                    ids: selectedTransactions.map((transaction) => transaction.id),
                    ...result.value
                },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setSelectedTransactionIds([]);
            fetchTransactions();
            Swal.fire({
                title: 'Baixa concluída!',
                text: response.data?.message || 'Contas baixadas com sucesso.',
                icon: 'success',
                timer: 1800,
                showConfirmButton: false
            });
        } catch (error) {
            Swal.fire('Erro', error.response?.data?.error || 'Falha ao baixar as contas selecionadas.', 'error');
        }
    };

    const openNewTransactionModal = () => {
        setFormData({
            ...initialFormState,
            type: activeTab === 'A Receber' ? 'Receita' : 'Despesa'
        });
        setIsModalOpen(true);
    };

    return (
        <div className="finance-transactions finance-page" style={styles.mainContainer}>

            <PageHeader icon={<Icons.Finance />} className="finance-entry-header" title={preview ? "Contas a pagar e receber" : "Contas a pagar e a receber"}
                actions={<Button icon={Icons.Plus()} onClick={openNewTransactionModal}>{preview ? "Novo lançamento" : "Nova transação"}</Button>} />

            <div className="finance-entry-summary" style={styles.cardsGrid}>
                <MetricCard icon={<Icons.Wallet />} label="Saldo das movimentações" value={formatMoney(summary.saldo)}
                    className={summary.saldo < 0 ? 'finance-entry-balance finance-entry-balance--negative' : 'finance-entry-balance'} />
                <MetricCard icon={<Icons.ArrowUp />} label="Receitas recebidas" value={formatMoney(summary.receitas)} />
                <MetricCard icon={<Icons.ArrowDown />} label="Despesas pagas" value={formatMoney(summary.despesas)} />
            </div>

            <div className="finance-entry-controls" style={styles.controlsCard}>
                <Tabs className="finance-entry-tabs" label="Visão de lançamentos"
                    items={[{ value: 'A Receber', label: 'A receber' }, { value: 'A Pagar', label: 'A pagar' }, { value: 'Histórico', label: 'Histórico' }]}
                    value={activeTab} onChange={tab => {
                        setActiveTab(tab);
                        setSelectedTransactionIds([]);
                        if (tab === 'Histórico') setHistoryType('Todas');
                    }} />

                <FilterBar className="finance-entry-filters">
                    <SearchInput className="finance-entry-search" label={activeTab === 'A Receber' ? 'Pesquisar cliente ou pedido' : 'Pesquisar descrição'}
                        value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />

                    {activeTab === 'Histórico' && (
                        <div style={styles.subTabsContainer}>
                            <button onClick={() => setHistoryType('Todas')} style={{...styles.subTabBtn, backgroundColor: historyType === 'Todas' ? 'var(--dark-active, white)' : 'transparent', color: historyType === 'Todas' ? 'var(--dark-ink, #0F172A)' : 'var(--dark-muted, #64748B)', boxShadow: historyType === 'Todas' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'}}>Todas</button>
                            <button onClick={() => setHistoryType('Receitas')} style={{...styles.subTabBtn, backgroundColor: historyType === 'Receitas' ? 'var(--dark-active, white)' : 'transparent', color: historyType === 'Receitas' ? '#10B981' : 'var(--dark-muted, #64748B)', boxShadow: historyType === 'Receitas' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'}}>Receitas</button>
                            <button onClick={() => setHistoryType('Despesas')} style={{...styles.subTabBtn, backgroundColor: historyType === 'Despesas' ? 'var(--dark-active, white)' : 'transparent', color: historyType === 'Despesas' ? '#EF4444' : 'var(--dark-muted, #64748B)', boxShadow: historyType === 'Despesas' ? '0 1px 2px rgba(0,0,0,0.05)' : 'none'}}>Despesas</button>
                        </div>
                    )}

                    {activeTab === 'Histórico' && (
                        <div style={styles.monthFilterBox}>
                            <span style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--dark-muted, #64748B)' }}>Mês:</span>
                            <input type="month" aria-label="Mês da baixa" disabled={onlyUndated} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} style={{ border: 'none', outline: 'none', backgroundColor: 'transparent', fontWeight: '700', color: 'var(--dark-ink, #0F172A)', cursor: 'pointer' }} />
                        </div>
                    )}
                    {activeTab === 'Histórico' && (onlyUndated || transactions.some(t => t.status === 'Pago' && !t.movement_date)) && (
                        <label><input type="checkbox" checked={onlyUndated} onChange={e => setOnlyUndated(e.target.checked)} /> Só baixas sem data válida</label>
                    )}
                </FilterBar>
            </div>

            <div className="finance-entry-list" style={styles.tableCard}>
                {activeTab !== 'Histórico' && selectedTransactions.length > 0 && (
                    <div className="finance-entry-batch" style={styles.batchBar}>
                        <div>
                            <strong>{selectedTransactions.length} selecionada(s)</strong>
                            <span style={styles.batchTotal}>Total: {formatMoney(selectedTotal)}</span>
                        </div>
                        <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                            <button type="button" onClick={() => setSelectedTransactionIds([])} style={styles.batchClearButton}>Limpar</button>
                            <button className="finance-action finance-action--primary" type="button" onClick={handleBatchPay} style={styles.batchPayButton}>
                                {Icons.Check()} {activeTab === 'A Receber' ? 'Dar baixa' : 'Pagar selecionadas'}
                            </button>
                        </div>
                    </div>
                )}
                <DataTable tableClassName="finance-entry-table" label={activeTab} tableStyle={styles.table} scroll={false}>
                    <thead role="rowgroup">
                        {activeTab === 'A Receber' && (
                            <tr role="row">
                                <th role="columnheader" style={{...styles.th, width: '68px'}}>
                                    <input
                                        type="checkbox"
                                        aria-label="Selecionar todos os recebimentos visíveis"
                                        checked={allVisibleSelected}
                                        onChange={() => toggleSelection(selectableTransactionIds)}
                                        style={styles.checkbox}
                                    />
                                </th>
                                <th role="columnheader" style={styles.th}>Cliente / Origem</th>
                                <th role="columnheader" style={styles.th}>Nº Pedido</th>
                                <th role="columnheader" style={styles.th}>Situação</th>
                                <th role="columnheader" style={styles.th}>Progresso do Pgto</th>
                                <th role="columnheader" style={{...styles.th, textAlign: 'right'}}>Valor Total</th>
                            </tr>
                        )}
                        {activeTab === 'A Pagar' && (
                            <tr role="row">
                                <th role="columnheader" style={{...styles.th, width: '44px'}}>
                                    <input
                                        type="checkbox"
                                        aria-label="Selecionar todas as contas a pagar visíveis"
                                        checked={allVisibleSelected}
                                        onChange={() => toggleSelection(selectableTransactionIds)}
                                        style={styles.checkbox}
                                    />
                                </th>
                                <th role="columnheader" style={styles.th}>Descrição (A Pagar)</th>
                                <th role="columnheader" style={styles.th}>Situação</th>
                                <th role="columnheader" style={styles.th}>Categoria</th>
                                <th role="columnheader" style={{...styles.th, textAlign: 'right'}}>Valor</th>
                                <th role="columnheader" style={{...styles.th, textAlign: 'center'}}>Ações</th>
                            </tr>
                        )}
                        {activeTab === 'Histórico' && (
                            <tr role="row">
                                <th role="columnheader" style={styles.th}>Data de Pgto</th>
                                <th role="columnheader" style={styles.th}>Descrição (Concluídos)</th>
                                <th role="columnheader" style={styles.th}>Tipo</th>
                                <th role="columnheader" style={styles.th}>Categoria</th>
                                <th role="columnheader" style={{...styles.th, textAlign: 'right'}}>Valor</th>
                                <th role="columnheader" style={{...styles.th, textAlign: 'center'}}>Ações</th>
                            </tr>
                        )}
                    </thead>
                    <tbody role="rowgroup">

                        {/* ================= ABA 1: A RECEBER (SANFONA) ================= */}
                        {activeTab === 'A Receber' && processedData.groups.map(group => {
                            const isExpanded = expandedOrders[group.orderId];
                            const percent = (group.paid / group.total) * 100;
                            const pendingIds = group.transactions
                                .filter((transaction) => isOpenAccount(transaction))
                                .map((transaction) => transaction.id);
                            const groupSelected = pendingIds.length > 0
                                && pendingIds.every((id) => selectedTransactionIds.includes(id));
                            return (
                                <React.Fragment key={group.orderId}>
                                    <tr role="row" className="finance-entry-order row-hover" onClick={() => toggleAccordion(group.orderId)} style={{backgroundColor: isExpanded ? 'var(--dark-subtle, #F8FAFC)' : 'var(--dark-surface, white)'}}>
                                        <td role="cell" style={{...styles.td, color: 'var(--dark-muted, #94A3B8)'}}>
                                            <div style={{display: 'flex', alignItems: 'center', gap: '10px'}}>
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Selecionar pendências do pedido ${group.orderId}`}
                                                    checked={groupSelected}
                                                    onClick={(event) => event.stopPropagation()}
                                                    onChange={() => toggleSelection(pendingIds)}
                                                    style={styles.checkbox}
                                                />
                                                <button type="button" className="finance-entry-expand" aria-label={`Detalhes do pedido ${group.orderId}`} aria-expanded={Boolean(isExpanded)} onClick={(event) => { event.stopPropagation(); toggleAccordion(group.orderId); }}>
                                                    {isExpanded ? Icons.ChevronUp() : Icons.ChevronDown()}
                                                </button>
                                            </div>
                                        </td>
                                        <td role="cell" style={{...styles.td, fontWeight: '600', color: 'var(--dark-ink, #334155)', display:'flex', alignItems:'center', gap:'10px'}}>
                                            <span className="finance-entry-client-icon" style={{color: 'var(--dark-muted, #94A3B8)', display: 'flex'}}>{Icons.User()}</span> {group.clientName}
                                        </td>
                                        <td role="cell" style={{...styles.td, fontWeight: '700', color: 'var(--dark-link, var(--brand-link, #3B82F6))'}}>{group.orderId}</td>
                                        <td role="cell" style={styles.td}><FinanceStatus status={group.overallStatus} /></td>
                                        <td role="cell" style={styles.td}>
                                            <div style={{width:'130px', backgroundColor:'var(--dark-border, #E2E8F0)', height:'8px', borderRadius:'4px', overflow:'hidden', marginBottom: '4px'}}>
                                                <div style={{width:`${percent}%`, backgroundColor: percent === 100 ? '#10B981' : 'var(--dark-link, var(--brand-link, #3B82F6))', height:'100%'}}></div>
                                            </div>
                                            <span style={{fontSize:'0.75rem', color:'var(--dark-muted, #64748B)', fontWeight:'500'}}>{formatMoney(group.paid)} de {formatMoney(group.total)}</span>
                                        </td>
                                        <td role="cell" style={{...styles.td, textAlign: 'right', fontWeight: '700', color: 'var(--dark-ink, #0F172A)'}}><span className="finance-entry-desktop">{formatMoney(group.total)}</span><span className="finance-entry-mobile">Em aberto <strong>{formatMoney(group.pending)}</strong></span></td>
                                    </tr>

                                    {isExpanded && group.transactions.map(t => (
                                        <tr role="row" key={t.id} className="finance-entry-installment sub-row" style={{ backgroundColor: 'var(--dark-subtle, #F8FAFC)', borderBottom: '1px solid var(--dark-border, #E2E8F0)' }}>
                                            <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                                {isOpenAccount(t) && (
                                                    <input
                                                        type="checkbox"
                                                        aria-label={`Selecionar ${t.description}`}
                                                        checked={selectedTransactionIds.includes(t.id)}
                                                        onChange={() => toggleSelection([t.id])}
                                                        style={styles.checkbox}
                                                    />
                                                )}
                                            </td>
                                            <td role="cell" colSpan="2" style={{padding: '12px 24px', fontSize: '0.85rem', color: 'var(--dark-muted, #475569)', display:'flex', alignItems:'center'}}>
                                                <div style={{width:'2px', height:'20px', backgroundColor:'var(--dark-border, #CBD5E1)', marginRight:'12px'}}></div>
                                                {t.description.split('- Pedido')[0].trim()}
                                                <span style={{marginLeft:'10px', color:'var(--dark-muted, #94A3B8)', fontWeight: '500'}}>Venc: {formatDate(t.due_date)}</span>
                                            </td>
                                            <td role="cell" style={{padding: '12px 24px'}}><span style={{fontSize: '0.75rem', fontWeight:'700', color: t.status === 'Pago' ? '#10B981' : '#F59E0B'}}>{t.status.toUpperCase()}</span></td>
                                            <td role="cell" style={{padding: '12px 24px'}}></td>
                                            <td role="cell" style={{padding: '12px 24px', textAlign: 'right'}}>
                                                <div style={{display:'flex', alignItems:'center', justifyContent:'flex-end', gap:'16px'}}>
                                                    <span style={{fontWeight: '600', color: 'var(--dark-ink, #334155)'}}>{formatMoney(t.amount)}</span>
                                                    {isOpenAccount(t) && <button onClick={(e) => { e.stopPropagation(); handlePay(t); }} style={{...styles.iconButton, color: '#10B981', backgroundColor: 'var(--dark-emerald-bg, #ECFDF5)', padding: '4px 10px'}} title="Dar Baixa"><span style={{marginRight: '4px', display: 'flex'}}>{Icons.Check()}</span> Baixar</button>}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </React.Fragment>
                            );
                        })}

                        {/* Receitas Avulsas */}
                        {activeTab === 'A Receber' && processedData.avulsas.map(t => (
                            <tr role="row" key={t.id} className="finance-entry-credit">
                                <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                    <input
                                        type="checkbox"
                                        aria-label={`Selecionar ${t.description}`}
                                        checked={selectedTransactionIds.includes(t.id)}
                                        onChange={() => toggleSelection([t.id])}
                                        style={styles.checkbox}
                                    />
                                </td>
                                <td role="cell" colSpan="2" style={{...styles.td, fontWeight: '600', color: 'var(--dark-ink, #334155)'}}>{t.description} <span style={{fontSize:'0.75rem', color:'var(--dark-muted, #64748B)', fontWeight:'500', marginLeft:'8px'}}>{formatDate(t.due_date)}</span></td>
                                <td role="cell" style={styles.td}><FinanceStatus status={t.status} /></td>
                                <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                    <div style={{display:'flex', gap:'8px', justifyContent:'flex-end'}}>
                                        {isOpenAccount(t) && <button onClick={() => handlePay(t)} style={{...styles.iconButton, color: '#10B981', backgroundColor: 'var(--dark-emerald-bg, #ECFDF5)'}}><span style={{marginRight: '4px', display: 'flex'}}>{Icons.Check()}</span> Baixar</button>}
                                        <IconButton label={`Excluir ${t.description}`} icon={Icons.Trash()} onClick={() => handleDelete(t.id)} />
                                    </div>
                                </td>
                                <td role="cell" style={{...styles.td, textAlign: 'right', fontWeight: '700', color: '#10B981'}}>{formatMoney(t.amount)}</td>
                            </tr>
                        ))}

                        {/* ================= ABA 2: A PAGAR ================= */}
                        {activeTab === 'A Pagar' && processedData.items.map(t => (
                            <tr role="row" key={t.id} className="finance-entry-expense">
                                <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                    <input
                                        type="checkbox"
                                        aria-label={`Selecionar ${t.description}`}
                                        checked={selectedTransactionIds.includes(t.id)}
                                        onChange={() => toggleSelection([t.id])}
                                        style={styles.checkbox}
                                    />
                                </td>
                                <td role="cell" style={{...styles.td, fontWeight: '600', color: 'var(--dark-ink, #334155)'}}>{t.description} <br/><span style={{fontSize:'0.75rem', color:'var(--dark-red, #DC2626)', fontWeight:'600'}}>Vence: {formatDate(t.due_date)}</span></td>
                                <td role="cell" style={styles.td}><FinanceStatus status={t.status} /></td>
                                <td role="cell" style={styles.td}><span style={{fontSize:'0.85rem', color:'var(--dark-muted, #64748B)'}}>{t.account_name || 'Geral'}</span></td>
                                <td role="cell" style={{...styles.td, textAlign: 'right', fontWeight: '700', color: '#EF4444'}}>- {formatMoney(t.amount)}</td>
                                <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                    <div style={{display:'flex', gap:'8px', justifyContent:'center'}}>
                                        {isOpenAccount(t) && <button onClick={() => handlePay(t)} style={{...styles.iconButton, color: '#10B981', backgroundColor: 'var(--dark-emerald-bg, #ECFDF5)'}} title="Dar Baixa"><span style={{marginRight: '4px', display: 'flex'}}>{Icons.Check()}</span> Pagar</button>}
                                        <IconButton label={`Excluir ${t.description}`} icon={Icons.Trash()} onClick={() => handleDelete(t.id)} />
                                    </div>
                                </td>
                            </tr>
                        ))}

                        {/* ================= ABA 3: HISTÓRICO ================= */}
                        {activeTab === 'Histórico' && processedData.items.map(t => (
                            <tr role="row" key={t.id} className="finance-entry-history">
                                <td role="cell" style={{...styles.td, fontWeight: '600', color: 'var(--dark-ink, #0F172A)'}}>{t.movement_date ? formatDate(t.movement_date) : 'Sem data de baixa válida'}</td>
                                <td role="cell" style={{...styles.td, fontWeight: '500', color: 'var(--dark-ink, #334155)'}}>{t.description}</td>
                                <td role="cell" style={styles.td}>
                                    <span style={{ color: t.type === 'Receita' ? '#10B981' : '#EF4444', fontWeight: '700', fontSize: '0.85rem' }}>
                                        {t.type === 'Receita' ? <><Icons.ArrowUp /> Receita</> : <><Icons.ArrowDown /> Despesa</>}
                                    </span>
                                </td>
                                <td role="cell" style={styles.td}><span style={{fontSize:'0.85rem', color:'var(--dark-muted, #64748B)'}}>{t.account_name || 'Geral'}</span></td>
                                <td role="cell" style={{...styles.td, textAlign: 'right', fontWeight: '700', color: t.type === 'Receita' ? '#10B981' : 'var(--dark-ink, #0F172A)'}}>{t.type === 'Despesa' ? '- ' : ''}{formatMoney(t.amount)}</td>
                                <td role="cell" style={{...styles.td, textAlign: 'center'}}>
                                    {!t.movement_date && <button onClick={() => reconcilePaymentDate(t.id)} style={styles.iconButton}>Informar data</button>}
                                    <IconButton label={`Excluir ${t.description}`} icon={Icons.Trash()} onClick={() => handleDelete(t.id)} />
                                </td>
                            </tr>
                        ))}

                        {/* MENSAGENS VAZIAS */}
                        {activeTab === 'A Receber' && processedData.groups.length === 0 && processedData.avulsas.length === 0 && <tr role="row"><td role="cell" colSpan="6"><EmptyState title="Nenhuma pendência de recebimento" /></td></tr>}
                        {activeTab === 'A Pagar' && processedData.items.length === 0 && <tr role="row"><td role="cell" colSpan="6"><EmptyState title="Nenhuma conta a pagar" /></td></tr>}
                        {activeTab === 'Histórico' && processedData.items.length === 0 && <tr role="row"><td role="cell" colSpan="6"><EmptyState title="Nenhuma transação encontrada" description="Confira o mês e os filtros selecionados." /></td></tr>}
                    </tbody>
                </DataTable>
            </div>

            <Modal isOpen={isModalOpen} onClose={() => { if (!saving) setIsModalOpen(false); }} title={preview ? "Novo lançamento avulso" : "Nova transação avulsa"} manageFocus>
                <form className="finance-entry-form" onSubmit={handleSubmit} style={styles.form}>
                    <p className="finance-entry-help">Para baixar um recebimento vinculado a um pedido, use a aba A receber.</p>
                    <div style={styles.formGroup}>
                        <label htmlFor="finance-entry-description" style={styles.label}>Descrição *</label>
                        <Input id="finance-entry-description" type="text" value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} placeholder="Ex: Conta de Luz, Fio/Linha..." required />
                    </div>

                    <div style={styles.formGrid}>
                        <div style={styles.formGroup}>
                            <label htmlFor="finance-entry-type" style={styles.label}>Tipo *</label>
                            <Select id="finance-entry-type" value={formData.type} onChange={e => setFormData({...formData, type: e.target.value, chart_of_account_id: ''})}>
                                <option value="Receita">Entrada (Receita)</option>
                                <option value="Despesa">Saída (Despesa)</option>
                            </Select>
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="finance-entry-amount" style={styles.label}>{Number(formData.repeat_count) > 1 ? 'Valor de cada parcela (R$) *' : 'Valor (R$) *'}</label>
                            <Input

                                id="finance-entry-amount"
                                type="text"
                                inputMode="decimal"
                                value={formData.amount}
                                onChange={e => setFormData({...formData, amount: formatCurrencyInput(e.target.value)})}

                                placeholder="0,00"
                                required
                            />
                        </div>
                    </div>

                    <div style={styles.formGrid}>
                        <div style={styles.formGroup}>
                            <label htmlFor="finance-entry-status" style={styles.label}>Situação Inicial *</label>
                            <Select id="finance-entry-status" value={formData.status} onChange={e => setFormData({...formData, status: e.target.value})}>
                                <option value="Pendente">A Pagar / A Receber (Pendente)</option>
                                <option value="Pago">Já Pago / Recebido</option>
                            </Select>
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="finance-entry-date" style={styles.label}>Data *</label>
                            <DatePicker id="finance-entry-date" name="due_date" required />
                        </div>
                    </div>

                    {/* ⭐ CAMPO PLANO DE CONTAS SOZINHO E CENTRALIZADO (SÓ APARECE EM DESPESA) ⭐ */}
                    {formData.type === 'Despesa' && (
                        <div style={styles.formGroup}>
                            <label htmlFor="finance-entry-category" style={styles.label}>Plano de Contas / Categoria</label>
                            <Select id="finance-entry-category" value={formData.chart_of_account_id} onChange={e => setFormData({...formData, chart_of_account_id: e.target.value})}>
                                <option value="">Geral / Sem Categoria</option>
                                {accounts.filter(a => a.type === 'Despesa').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                            </Select>
                        </div>
                    )}

                    <div style={{ ...styles.formGroup, marginTop: '4px' }}>
                        <label style={styles.label}>Parcelamento / recorrência</label>
                        <div style={styles.recurrenceGrid}>
                            <div>
                                <Input

                                    type="number"
                                    aria-label="Quantidade de parcelas"
                                    min="1"
                                    max="60"
                                    value={formData.repeat_count}
                                    onChange={e => setFormData({ ...formData, repeat_count: e.target.value })}

                                />
                            </div>
                            <div>
                                <Select

                                    aria-label="Intervalo entre parcelas"
                                    value={formData.repeat_interval}
                                    onChange={e => setFormData({ ...formData, repeat_interval: e.target.value })}

                                >
                                    <option value="monthly">Mensal</option>
                                    <option value="weekly">Semanal</option>
                                    <option value="daily">Diária</option>
                                    <option value="yearly">Anual</option>
                                </Select>
                            </div>
                        </div>
                        {Number(formData.repeat_count) > 1 && (
                            <span style={styles.formHint}>Total de {formData.repeat_count} parcelas de {formatMoney(parseCurrencyInput(formData.amount))}: <strong>{formatMoney(parseCurrencyInput(formData.amount) * Number(formData.repeat_count))}</strong></span>
                        )}
                    </div>

                    <div className="finance-entry-form-footer">
                        <Button type="submit" busy={saving}>
                            {saving ? 'Registrando…' : Number(formData.repeat_count || 1) > 1 ? 'Registrar transações' : 'Registrar transação'}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

const FinanceStatus = ({ status }) => (
    <StatusBadge tone={{ Pago: 'success', Pendente: 'warning', Parcial: 'info' }[status]}>
        {status === 'Parcial' ? 'Pagamento parcial' : status}
    </StatusBadge>
);

const styles = {
    mainContainer: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '40px' },

    cardsGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '16px', marginBottom: '20px' },

    controlsCard: { backgroundColor: 'var(--dark-surface, white)', borderRadius: '16px', padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', border: '1px solid var(--dark-border, #E2E8F0)', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', flexWrap: 'wrap', gap: '16px' },

    subTabsContainer: { display: 'flex', gap: '4px', backgroundColor: 'var(--dark-subtle, #F8FAFC)', padding: '4px', borderRadius: '8px', border: '1px solid var(--dark-border, #E2E8F0)', overflowX: 'auto', maxWidth: '100%' },
    subTabBtn: { padding: '8px 12px', border: 'none', borderRadius: '6px', fontSize: '0.85rem', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' },
    monthFilterBox: { display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: 'var(--dark-subtle, #F8FAFC)', padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--dark-border, #E2E8F0)', maxWidth: '100%' },

    tableCard: { backgroundColor: 'var(--dark-surface, white)', borderRadius: '16px', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', border: '1px solid var(--dark-border, #E2E8F0)', overflowX: 'auto', WebkitOverflowScrolling: 'touch' },
    batchBar: { minWidth: '760px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px', padding: '12px 18px', backgroundColor: 'var(--dark-active, var(--brand-soft, #EFF6FF))', borderBottom: '1px solid var(--dark-active, var(--brand-border, #BFDBFE))', color: 'var(--dark-link, var(--brand-link, #1E3A8A))', fontSize: '0.9rem' },
    batchTotal: { marginLeft: '12px', color: 'var(--dark-muted, #475569)', fontWeight: '600' },
    batchClearButton: { border: 'none', backgroundColor: 'transparent', color: 'var(--dark-muted, #64748B)', fontWeight: '700', cursor: 'pointer', padding: '8px 10px' },
    batchPayButton: { display: 'flex', alignItems: 'center', gap: '6px', border: 'none', borderRadius: '8px', backgroundColor: '#10B981', color: 'white', fontWeight: '800', cursor: 'pointer', padding: '9px 14px' },
    checkbox: { width: '18px', height: '18px', accentColor: 'var(--dark-link, var(--brand-link, #2563EB))', cursor: 'pointer' },
    table: { width: '100%', borderCollapse: 'collapse', minWidth: '800px' },
    th: { backgroundColor: 'var(--dark-subtle, #F8FAFC)', padding: '16px 24px', textAlign: 'left', borderBottom: '1px solid var(--dark-border, #E2E8F0)', color: 'var(--dark-muted, #64748B)', fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' },
    td: { padding: '16px 24px', borderBottom: '1px solid var(--dark-border, #F1F5F9)', color: 'var(--dark-ink, #334155)', fontSize: '0.95rem' },
    recurrenceGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '16px' },
    formHint: { display: 'block', marginTop: '10px', color: 'var(--dark-muted, #64748B)', fontSize: '0.8rem', lineHeight: 1.5 },
    iconButton: { backgroundColor: 'transparent', border: 'none', cursor: 'pointer', padding: '6px 12px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: '600', fontSize: '0.85rem' },

    form: { display: 'flex', flexDirection: 'column', gap: '16px' },
    formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '16px' },
    formGroup: { display: 'flex', flexDirection: 'column' },
    label: { marginBottom: '6px', fontWeight: '700', fontSize: '0.85rem', color: 'var(--dark-ink, #334155)' },
};

export default FinanceTransactions;
