import { Icons } from '../components/Icons';
import { useFinancePreview, useFinanceApi, notifyFinancePreview } from '../utils/financePreview';
import '../components/finance-overview.css';
import { Button, Card, ConfirmDialog, Input, PageHeader, SectionHeader, Select } from '../components/oryon/ui';
import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import Swal from '../utils/swal.jsx';

// --- ÍCONES PREMIUM ---


const FinanceSettings = () => {
    const preview = useFinancePreview();
    const api = useFinanceApi();
    const [categoryToConfirm, setCategoryToConfirm] = useState(null);
    const { token, API_BASE_URL } = useAuth();

    // --- ESTADOS DO PLANO DE CONTAS ---
    const [accounts, setAccounts] = useState([]);
    const [newAccountData, setNewAccountData] = useState({ name: '', type: 'Despesa' });

    // --- ESTADOS PARA EDIÇÃO ---
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [accountToEdit, setAccountToEdit] = useState({ id: null, name: '', type: 'Despesa' });

    useEffect(() => {
        fetchAccounts();
    }, []); // eslint-disable-line

    // ==========================================
    // FUNÇÕES DE COMUNICAÇÃO COM O BANCO DE DADOS
    // ==========================================

    const fetchAccounts = async () => {
        try {
            const res = await api.get(`${API_BASE_URL}/api/finance/accounts`, { headers: { Authorization: `Bearer ${token}` } });
            setAccounts(res.data);
        } catch (error) { console.error("Erro ao buscar categorias:", error); }
    };

    const handleAddAccount = async (e) => {
        e.preventDefault();
        if (!newAccountData.name.trim()) return;

        try {
            await api.post(`${API_BASE_URL}/api/finance/accounts`, newAccountData, { headers: { Authorization: `Bearer ${token}` } });
            setNewAccountData({ name: '', type: 'Despesa' }); // Limpa o formulário
            fetchAccounts(); // Atualiza a lista
            Swal.fire({ title: 'Adicionada!', text: 'Nova categoria criada com sucesso.', icon: 'success', timer: 1500, showConfirmButton: false });
        } catch (error) { Swal.fire('Erro', 'Falha ao adicionar categoria.', 'error'); }
    };

    const handleDeleteAccount = async (id) => {
        const result = await Swal.fire({
            title: 'Excluir categoria?',
            text: 'Lançamentos antigos vinculados a esta categoria ficarão sem categoria (Geral).',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#EF4444',
            confirmButtonText: 'Sim, excluir',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            try {
                await api.delete(`${API_BASE_URL}/api/finance/accounts/${id}`, { headers: { Authorization: `Bearer ${token}` } });
                fetchAccounts();
                Swal.fire({ title: 'Excluída!', icon: 'success', timer: 1500, showConfirmButton: false });
            } catch (error) { Swal.fire('Erro', 'Não foi possível excluir.', 'error'); }
        }
    };

    const openEditModal = (account) => {
        setAccountToEdit({ id: account.id, name: account.name, type: account.type });
        setIsEditModalOpen(true);
    };

    const handleUpdateAccount = async (e) => {
        e.preventDefault();
        if (!accountToEdit.name.trim()) return;

        try {
            await api.put(`${API_BASE_URL}/api/finance/accounts/${accountToEdit.id}`,
                { name: accountToEdit.name, type: accountToEdit.type },
                { headers: { Authorization: `Bearer ${token}` } }
            );
            setIsEditModalOpen(false);
            fetchAccounts();
            Swal.fire({ title: 'Atualizada!', text: 'Categoria alterada com sucesso.', icon: 'success', timer: 1500, showConfirmButton: false });
        } catch (error) { Swal.fire('Erro', 'Falha ao atualizar categoria.', 'error'); }
    };

    return (
        <div className="finance-page" style={styles.mainContainer}>
            <style>{`
                .premium-input:focus { border-color: #6366F1 !important; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15) !important; outline: none; }
                .list-item { transition: background-color 0.2s; }
                .list-item:hover { background-color: var(--dark-subtle, #F8FAFC); }
                .icon-btn { color: var(--dark-muted, #94A3B8); transition: all 0.2s; }
                .icon-btn.edit:hover { color: var(--dark-link, var(--brand-link, #3B82F6)); transform: scale(1.1); }
                .icon-btn.trash:hover { color: #EF4444; transform: scale(1.1); }
            `}</style>

            <PageHeader icon={<Icons.Settings />} title="Plano de contas" description="Cadastre as categorias usadas em receitas e despesas." />

            {/* ÁREA CENTRALIZADA: PLANO DE CONTAS */}
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '20px' }}>
                <Card className="ds-finance-accounts">
                    <SectionHeader title="Categorias" />

                    {/* FORMULÁRIO DE ADIÇÃO (NO TOPO) */}
                    <div style={styles.addFormContainer}>
                        <form onSubmit={handleAddAccount} className="ds-finance-accounts-form">
                            <Select aria-label="Tipo da categoria"

                                value={newAccountData.type}
                                onChange={(e) => setNewAccountData({...newAccountData, type: e.target.value})}

                            >
                                <option value="Despesa">Despesa</option>
                                <option value="Receita">Receita</option>
                            </Select>

                            <Input aria-label="Nome da categoria"
                                type="text"

                                placeholder="Ex: Compra de Tecido, Energia..."
                                value={newAccountData.name}
                                onChange={(e) => setNewAccountData({...newAccountData, name: e.target.value})}

                                required
                            />

                            <Button type="submit" icon={Icons.Plus()}>{preview ? "Nova categoria" : "Adicionar categoria"}</Button>
                        </form>
                    </div>

                    {/* LISTA DE CATEGORIAS CADASTRADAS */}
                    <div style={styles.listContainer}>
                        {accounts.length === 0 ? (
                            <div style={{ padding: '40px', textAlign: 'center', color: 'var(--dark-muted, #94A3B8)', fontStyle: 'italic' }}>
                                Nenhuma categoria cadastrada ainda.
                            </div>
                        ) : (
                            accounts.map(acc => (
                                <div key={acc.id} className="list-item" style={styles.listItem}>
                                    <span style={styles.itemName}>{acc.name}</span>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                                        <span style={{
                                            fontSize: '0.7rem',
                                            fontWeight: '800',
                                            padding: '4px 8px',
                                            borderRadius: '6px',
                                            letterSpacing: '0.05em',
                                            backgroundColor: acc.type === 'Receita' ? 'var(--dark-emerald-bg, #D1FAE5)' : 'var(--dark-red-bg, #FEE2E2)',
                                            color: acc.type === 'Receita' ? 'var(--dark-emerald, #059669)' : 'var(--dark-red, #DC2626)'
                                        }}>
                                            {acc.type.toUpperCase()}
                                        </span>

                                        {/* ⭐ BOTÕES SVG (EDITAR E EXCLUIR) ⭐ */}
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <button onClick={() => openEditModal(acc)} className="icon-btn edit finance-action finance-action--icon" aria-label="Editar categoria" style={styles.actionBtn} title="Editar">
                                                {Icons.Edit()}
                                            </button>
                                            <button onClick={() => preview ? setCategoryToConfirm(acc) : handleDeleteAccount(acc.id)} className="icon-btn trash finance-action finance-action--icon finance-action--danger" aria-label="Excluir categoria" style={styles.actionBtn} title="Excluir">
                                                {Icons.Trash()}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>

                </Card>
            </div>

            {/* MODAL DE EDIÇÃO */}
            <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title={preview ? "Editar categoria" : "Editar Categoria"} manageFocus={preview}>
                <form onSubmit={handleUpdateAccount} style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--dark-ink, #334155)' }}>Tipo da Conta</label>
                        <select
                            className="premium-input" aria-label="Tipo da categoria"
                            value={accountToEdit.type}
                            onChange={(e) => setAccountToEdit({...accountToEdit, type: e.target.value})}
                            style={{ ...styles.selectInput, width: '100%' }}
                        >
                            <option value="Despesa">Despesa (Saída)</option>
                            <option value="Receita">Receita (Entrada)</option>
                        </select>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                        <label style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--dark-ink, #334155)' }}>Nome da Categoria</label>
                        <input
                            type="text"
                            className="premium-input"
                            aria-label="Nome da categoria" value={accountToEdit.name}
                            onChange={(e) => setAccountToEdit({...accountToEdit, name: e.target.value})}
                            style={styles.textInput}
                            required
                        />
                    </div>

                    {preview ? <Button type="submit">Salvar alterações</Button> : <button type="submit" style={{ padding: '14px', backgroundColor: 'var(--brand, #3B82F6)', color: 'var(--brand-ink, white)', border: 'none', borderRadius: '10px', fontWeight: '700', fontSize: '1rem', cursor: 'pointer', marginTop: '10px' }}>
                        Salvar Alterações
                    </button>}
                </form>
            </Modal>

            {preview && <ConfirmDialog isOpen={Boolean(categoryToConfirm)} title="Excluir categoria?"
                onClose={() => setCategoryToConfirm(null)} onConfirm={() => { setCategoryToConfirm(null); notifyFinancePreview(); }}
                confirmLabel="Excluir categoria" destructive>
                <p>Categoria selecionada: {categoryToConfirm?.name}</p>
            </ConfirmDialog>}

        </div>
    );
};

// =========================================================
// ESTILOS (CSS in JS)
// =========================================================
const styles = {
    mainContainer: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '40px' },


    // Deixei o Card com max-width para ficar elegante e centralizado no meio da tela

    addFormContainer: { padding: '20px 24px', backgroundColor: 'var(--dark-subtle, #F8FAFC)', borderBottom: '1px solid var(--dark-border, #E2E8F0)' },

    listContainer: { display: 'flex', flexDirection: 'column' },
    listItem: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid var(--dark-border, #F1F5F9)' },
    itemName: { fontSize: '0.95rem', fontWeight: '600', color: 'var(--dark-ink, #334155)' },

    actionBtn: { background: 'none', border: 'none', cursor: 'pointer', padding: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }
};

export default FinanceSettings;
