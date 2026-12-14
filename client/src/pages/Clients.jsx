import { pageVisuals } from '../components/oryon/pageVisuals';
import { Button, EmptyState, IconButton, PageHeader, MobileHeaderAction } from '../components/oryon/ui';
import { Icons } from '../components/Icons';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';
import Swal from '../utils/swal.jsx';
import './Clients.css';

// --- Ícones SVG ---


const SEGMENTS = ['Corporativo / Empresas', 'Escolar / Faculdades', 'Igrejas / Eventos Religiosos', 'Interclasse / Esportivo', 'Pessoa Física / Varejo', 'Outros'];

// --- Utilitários de Máscara ---
const maskPhone = (val) => val.replace(/\D/g, '').replace(/^(\d{2})(\d)/g, '($1) $2').replace(/(\d)(\d{4})$/, '$1-$2').slice(0, 15);
const maskCEP = (val) => val.replace(/\D/g, '').replace(/^(\d{5})(\d)/, '$1-$2').slice(0, 9);
const maskDoc = (val) => {
    let v = val.replace(/\D/g, '');
    if (v.length <= 11) { return v.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2'); } 
    else { return v.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2').slice(0, 18); }
};

// ============================================================================
// ⭐ DESEMPACOTADOR DE DADOS (Compatibilidade com Banco de Dados) ⭐
// ============================================================================
const packAddressData = (formData) => {
    return JSON.stringify({
        addr: formData.address || '',
        cep: formData.cep || '',
        doc: formData.document || '',
        seg: formData.segment || ''
    });
};

const unpackAddressData = (addressString) => {
    try {
        if (!addressString) throw new Error("Vazio");
        const parsed = JSON.parse(addressString);
        return {
            address: parsed.addr || '',
            cep: parsed.cep || '',
            document: parsed.doc || '',
            segment: parsed.seg || ''
        };
    } catch (e) {
        return { address: addressString || '', cep: '', document: '', segment: '' };
    }
};

// --- Cores Dinâmicas ---
const getSegmentStyle = (segment) => {
    switch (segment) {
        case 'Corporativo / Empresas': return { bg: 'var(--dark-sky-bg, #e0f2fe)', color: 'var(--dark-sky, #0369a1)', border: '1px solid var(--dark-sky-bg, #bae6fd)' };
        case 'Interclasse / Esportivo': return { bg: 'var(--dark-green-bg, #dcfce7)', color: 'var(--dark-green, #15803d)', border: '1px solid var(--dark-green-bg, #86efac)' };
        case 'Igrejas / Eventos Religiosos': return { bg: 'var(--dark-purple-bg, #f3e8ff)', color: 'var(--dark-purple, #7e22ce)', border: '1px solid var(--dark-purple-bg, #d8b4fe)' };
        case 'Escolar / Faculdades': return { bg: 'var(--dark-amber-bg, #fef3c7)', color: 'var(--dark-amber, #b45309)', border: '1px solid var(--dark-amber-bg, #fde68a)' };
        case 'Pessoa Física / Varejo': return { bg: 'var(--dark-subtle, #f1f5f9)', color: 'var(--dark-muted, #475569)', border: '1px solid var(--dark-border, #e2e8f0)' };
        default: return { bg: 'var(--dark-subtle, #f8fafc)', color: 'var(--dark-muted, #64748b)', border: '1px solid var(--dark-border, #e2e8f0)' };
    }
};

const initialState = { name: '', phone: '', email: '', document: '', cep: '', address: '', segment: '' };

const Clients = () => {
    const { token, API_BASE_URL } = useAuth();
    
    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [filterSegment, setFilterSegment] = useState('');
    const [hoveredRowId, setHoveredRowId] = useState(null);
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [clientToEdit, setClientToEdit] = useState(null);
    const [formData, setFormData] = useState(initialState);
    const [isCepLoading, setIsCepLoading] = useState(false);

    // =======================
    // Buscar clientes
    // =======================
    const fetchClients = async () => {
        setLoading(true);
        setLoadError(false);
        try {
            const res = await axios.get(`${API_BASE_URL}/api/clients`, { headers: { Authorization: `Bearer ${token}` } });
            
            const processedClients = (res.data.clients || []).map(c => {
                const unpacked = unpackAddressData(c.address);
                return {
                    ...c,
                    address: unpacked.address,
                    cep: unpacked.cep,
                    document: unpacked.document,
                    segment: unpacked.segment
                };
            });
            
            // ⭐ ORDEM ALFABÉTICA FORÇADA (A-Z) ⭐
            processedClients.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
            
            setClients(processedClients);
        } catch {
            setLoadError(true);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchClients(); }, []);

    const handleSearchChange = (e) => { setSearchTerm(e.target.value); };

    // ⭐ BUSCA AUTOMÁTICA DE CEP ⭐
    const searchCep = async (cepStr) => {
        const cleanCep = cepStr.replace(/\D/g, '');
        if (cleanCep.length !== 8) return;
        
        setIsCepLoading(true);
        try {
            const response = await axios.get(`https://viacep.com.br/ws/${cleanCep}/json/`);
            if (response.data && !response.data.erro) {
                setFormData(prev => ({
                    ...prev,
                    address: `${response.data.logradouro}, Bairro: ${response.data.bairro}, ${response.data.localidade} - ${response.data.uf}`
                }));
            }
        } catch (error) {
            console.error('Erro ao buscar CEP', error);
        } finally {
            setIsCepLoading(false);
        }
    };

    const handleFormChange = (e) => {
        let { name, value } = e.target;
        if (name === 'phone') value = maskPhone(value);
        if (name === 'document') value = maskDoc(value);
        if (name === 'cep') {
            value = maskCEP(value);
            if (value.replace(/\D/g, '').length === 8) searchCep(value);
        }
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleOpenModal = (client = null) => {
        setClientToEdit(client);
        setFormData(client || initialState);
        setIsModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // TRAVA: Exige o Segmento
        if (!formData.segment) {
            Swal.fire({
                title: 'Campo Obrigatório',
                text: 'Por favor, selecione um Segmento/Nicho antes de salvar.',
                icon: 'warning',
                confirmButtonText: 'Entendi',
                buttonsStyling: false,
                customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title', confirmButton: 'premium-btn-solid-blue' }
            });
            return;
        }

        const endpoint = clientToEdit ? `${API_BASE_URL}/api/clients/${clientToEdit.id}` : `${API_BASE_URL}/api/clients`;
        const method = clientToEdit ? 'PUT' : 'POST';
        const payload = { name: formData.name, phone: formData.phone, email: formData.email, address: packAddressData(formData) };

        // ⭐ ANIMAÇÃO DE LOADING DO SWEETALERT ⭐
        Swal.fire({
            title: 'Salvando...',
            text: 'Aguarde enquanto sincronizamos os dados.',
            allowOutsideClick: false,
            showConfirmButton: false,
            customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' },
            didOpen: () => {
                Swal.showLoading();
            }
        });

        try {
            await axios({ method, url: endpoint, data: payload, headers: { Authorization: `Bearer ${token}` } });
            await fetchClients();
            setIsModalOpen(false);
            
            // ⭐ TRANSIÇÃO PARA SUCESSO ANIMADO ⭐
            Swal.fire({ 
                title: clientToEdit ? 'Atualizado!' : 'Cadastrado!', 
                text: 'Cliente salvo com sucesso no CRM.', 
                icon: 'success', 
                timer: 2500, 
                showConfirmButton: false, 
                customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' } 
            });
        } catch (error) {
            Swal.fire({ title: 'Erro', text: 'Falha ao salvar dados.', icon: 'error', customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' } });
        }
    };

    const handleDelete = async (id, name) => {
        const result = await Swal.fire({
            title: 'Excluir Cliente?',
            text: `Remover ${name} do sistema? Esta ação apagará o cadastro.`,
            icon: 'warning',
            width: '540px', padding: '32px', showCancelButton: true, reverseButtons: true, buttonsStyling: false, focusCancel: true,
            confirmButtonText: `Sim, Excluir`, cancelButtonText: `Cancelar`,
            customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title', actions: 'premium-swal-actions', confirmButton: 'premium-btn-danger-solid', cancelButton: 'premium-btn-outline-gray' }
        });

        if (result.isConfirmed) {
            try {
                await axios.delete(`${API_BASE_URL}/api/clients/${id}`, { headers: { Authorization: `Bearer ${token}` } });
                fetchClients();
                Swal.fire({ title: 'Excluído!', text: 'O cliente foi removido.', icon: 'success', timer: 2500, showConfirmButton: false, customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' } });
            } catch (error) {
                Swal.fire({ title: 'Falha', text: 'Erro ao tentar excluir.', icon: 'error', customClass: { popup: 'premium-swal-popup', title: 'premium-swal-title' } });
            }
        }
    };

    const normalizedName = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR');
    const query = searchTerm.trim();
    const nameQuery = normalizedName(query);
    const phoneQuery = /^[+\d\s().-]+$/.test(query) ? query.replace(/\D/g, '') : '';
    const filteredClients = clients.filter(c => {
        const matchesSearch = normalizedName(c.name).includes(nameQuery)
            || (phoneQuery && String(c.phone ?? '').replace(/\D/g, '').includes(phoneQuery));
        const matchesSegment = filterSegment === '' || c.segment === filterSegment;
        return matchesSearch && matchesSegment;
    });

    return (
        <div className="clients-page" style={styles.mainContainer}>
            
            {/* INJEÇÃO DE MICROINTERAÇÕES E ESTILOS PREMIUM */}
            <style>{`
                .premium-input { transition: all 0.2s ease-in-out; }
                .clients-page .premium-input:not(.ds-embedded-field):focus { outline: none !important; border-color: var(--oryon-focus) !important; box-shadow: 0 0 0 3px var(--oryon-accent-bg) !important; background-color: var(--oryon-surface) !important; }
                
                /* NOVOS BOTÕES PADRÃO "APROVAR ORÇAMENTO" PARA O MODAL */
                .premium-btn-solid-green {
                    background-color: var(--oryon-primary) !important; color: var(--oryon-primary-text) !important; border: none !important;
                    border-radius: 8px !important; font-weight: 600 !important; font-size: 0.95rem !important;
                    transition: all 0.2s ease !important; cursor: pointer !important; outline: none !important;
                }
                .premium-btn-solid-green:hover { background-color: var(--oryon-primary-hover) !important; transform: translateY(-1px); box-shadow: 0 4px 12px var(--oryon-accent-bg) !important; }
                
                .premium-btn-solid-blue { background-color: var(--brand, #3B82F6) !important; color: var(--brand-ink, white) !important; border: none !important; padding: 12px 24px !important; border-radius: 8px !important; cursor: pointer; font-weight: 600 !important; font-size: 0.95rem !important; }
                
                .premium-btn { transition: all 0.2s ease; }
                .premium-btn:hover { transform: translateY(-1px); box-shadow: 0 6px 12px -2px color-mix(in srgb, var(--dark-link, var(--brand, rgb(37, 99, 235))) 25%, transparent); background-color: var(--brand, #1D4ED8) !important; }
                .premium-btn:active { transform: translateY(0); box-shadow: none; }
                
                .premium-swal-popup { border-radius: 24px !important; font-family: 'Inter', sans-serif !important; }
                .premium-swal-title { font-size: 1.6rem !important; color: var(--dark-ink, #0F172A) !important; font-weight: 800 !important; }
                .premium-swal-actions { display: flex !important; flex-direction: row !important; gap: 16px !important; width: 100% !important; justify-content: center !important; margin-top: 36px !important; }
                .premium-btn-danger-solid, .premium-btn-outline-gray { display: flex !important; align-items: center !important; justify-content: center !important; padding: 12px 28px !important; border-radius: 8px !important; font-weight: 600 !important; font-size: 0.95rem !important; transition: all 0.2s ease !important; cursor: pointer !important; outline: none !important; flex: 1 !important; }
                .premium-btn-danger-solid { background-color: var(--dark-danger-solid, #EF4444) !important; color: white !important; border: none !important; }
                .premium-btn-danger-solid:hover { background-color: #DC2626 !important; box-shadow: 0 4px 12px rgba(239, 68, 68, 0.3) !important; transform: translateY(-1px); }
                .premium-btn-outline-gray { background-color: transparent !important; border: 1.5px solid var(--dark-border, #CBD5E1) !important; color: var(--dark-muted, #64748B) !important; }
                .premium-btn-outline-gray:hover { background-color: var(--dark-subtle, #F8FAFC) !important; color: var(--dark-ink, #0F172A) !important; border-color: #94A3B8 !important; }
            `}</style>

            {/* CABEÇALHO */}
            <PageHeader title="Clientes" description="Gestão de contatos e segmentos" icon={<Icons.Client />} actions={<><MobileHeaderAction ariaLabel="Novo cliente"><button onClick={() => handleOpenModal()} className="premium-btn" style={styles.addButton}>
                    <span style={{marginRight:'8px', display:'flex'}}>{Icons.Plus()}</span> Novo Cliente
                </button></MobileHeaderAction></>} />

            {/* BARRA DE PESQUISA E FILTROS */}
            <div className="mobile-list-filters clients-filters" style={{ display: 'flex', gap: '16px', marginBottom: '24px', flexWrap: 'wrap' }}>
                <div className="ds-embedded-box" style={styles.searchBox}>
                    <span aria-hidden="true" style={{marginRight:'10px', color:"var(--oryon-muted)"}}>{Icons.Search()}</span>
                    <input type="search" aria-label="Buscar por nome ou WhatsApp" className="premium-input ds-embedded-field" placeholder="Nome ou WhatsApp" value={searchTerm} onChange={handleSearchChange} style={styles.searchInput} />
                </div>
                <div className={`mobile-select-filter ds-embedded-box${filterSegment ? ' is-active' : ''}`} style={styles.filterBox}>
                    <span className="mobile-select-filter-icon" aria-hidden="true"><Icons.Filter /> Segmento</span>
                    <select aria-label="Filtrar por segmento" className="premium-input ds-embedded-field" value={filterSegment} onChange={(e) => setFilterSegment(e.target.value)} style={styles.filterSelect}>
                        <option value="">Todos os Segmentos</option>
                        {SEGMENTS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                </div>
                {filterSegment && (
                    <Button className="clients-active-filter" variant="ghost" onClick={() => setFilterSegment('')} aria-label={`Limpar filtro ${filterSegment}`}>
                        {filterSegment}<Icons.Close size={14} />
                    </Button>
                )}
            </div>

            {/* TABELA DE CLIENTES */}
            <div className="clients-results" style={styles.tableContainer}>
                <table role="table" aria-label="Clientes" style={styles.table}>
                    <thead role="rowgroup">
                        <tr role="row">
                            <th scope="col" style={styles.th}>Nome / Empresa</th>
                            <th scope="col" style={styles.th}>Segmento</th>
                            <th scope="col" style={styles.th}>Contato</th>
                            <th scope="col" style={styles.th}>Localização</th>
                            <th scope="col" style={{...styles.th, textAlign:'right'}}>Ações</th>
                        </tr>
                    </thead>
                    <tbody role="rowgroup">
                        {loading ? (
                            <tr className="clients-feedback"><td colSpan="5" style={styles.emptyMessage}><span role="status">Carregando clientes…</span></td></tr>
                        ) : loadError ? (
                            <tr className="clients-feedback"><td colSpan="5" style={styles.emptyMessage}>
                                <p role="alert">Não foi possível carregar os clientes.</p>
                                <Button variant="outline" onClick={fetchClients}>Tentar novamente</Button>
                            </td></tr>
                        ) : filteredClients.length === 0 ? (
                            <tr className="clients-feedback"><td colSpan="5" style={styles.emptyMessage}>
                                <EmptyState title={query || filterSegment ? 'Nenhum cliente encontrado' : 'Nenhum cliente cadastrado'}
                                    action={query || filterSegment ? <Button variant="outline" onClick={() => {
                                        setSearchTerm('');
                                        setFilterSegment('');
                                    }}>Limpar filtros</Button> : undefined} />
                            </td></tr>
                        ) : (
                            filteredClients.map(c => {
                                const isHovered = hoveredRowId === c.id;
                                const segStyle = getSegmentStyle(c.segment);
                                return (
                                    <tr role="row" className="clients-card" key={c.id} style={{ ...styles.tr, ...(isHovered ? styles.trHover : {}) }} onMouseEnter={() => setHoveredRowId(c.id)} onMouseLeave={() => setHoveredRowId(null)}>
                                        <td role="cell" className="clients-card-name" style={{...styles.td, fontWeight:600}}>
                                            {c.name}
                                            {c.document && <span style={{display: 'block', fontSize: '0.75rem', color: "var(--oryon-muted)", fontWeight: '500'}}>{c.document}</span>}
                                        </td>
                                        <td role="cell" className="clients-card-segment" data-empty={!c.segment} style={styles.td}>
                                            <span style={{ padding: '6px 12px', borderRadius: '6px', fontSize: '0.75rem', fontWeight: '700', backgroundColor: segStyle.bg, color: segStyle.color, border: segStyle.border, ...pageVisuals.pill }}>
                                                {c.segment || 'Geral'}
                                            </span>
                                        </td>
                                        <td role="cell" className="clients-card-contact" data-empty={!c.phone && !c.email} style={styles.td}>
                                            {c.phone || <span className="clients-desktop-placeholder">-</span>}
                                            {c.email && <span style={{display: 'block', fontSize: '0.75rem', color: "var(--oryon-muted)"}}>{c.email}</span>}
                                        </td>
                                        <td role="cell" className="clients-card-address" data-empty={!c.address} style={styles.td}>
                                            <div style={{ maxWidth: '250px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={c.address}>
                                                {c.address || '-'}
                                            </div>
                                        </td>
                                        <td role="cell" className="clients-card-actions" style={{...styles.td, textAlign:'right'}}>
                                            <div>
                                                <Button variant="ghost" icon={<Icons.Edit />} onClick={() => handleOpenModal(c)} aria-label={`Editar ${c.name}`}>
                                                    <span className="clients-mobile-label">Editar</span>
                                                </Button>
                                                <IconButton label={`Excluir ${c.name}`} icon={<Icons.Trash />} className="clients-delete"
                                                    onClick={() => handleDelete(c.id, c.name)} />
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>

            {/* ⭐ MODAL DE CADASTRO/EDIÇÃO (GRID COMPACTO SEM ROLAGEM) ⭐ */}
            <Modal manageFocus className="clients-dialog" isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={clientToEdit ? 'Ficha do Cliente' : 'Novo Cadastro'}>
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    
                    <h4 style={styles.sectionTitle}>Dados Principais</h4>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-name" style={styles.label}>Nome ou Razão Social *</label>
                            <input id="client-form-name" className="premium-input" name="name" value={formData.name} onChange={handleFormChange} style={styles.input} required placeholder="Ex: Colégio Santa Maria" />
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-segment" style={styles.label}>Segmento / Nicho *</label>
                            <select id="client-form-segment" className="premium-input" name="segment" value={formData.segment || ''} onChange={handleFormChange} style={styles.select} required>
                                <option value="">Selecione...</option>
                                {SEGMENTS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-document" style={styles.label}>CPF / CNPJ</label>
                            <input id="client-form-document" inputMode="numeric" className="premium-input" name="document" value={formData.document || ''} onChange={handleFormChange} style={styles.input} placeholder="000.000.000-00" />
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-phone" style={styles.label}>Telefone / WhatsApp</label>
                            <input id="client-form-phone" type="tel" className="premium-input" name="phone" value={formData.phone} onChange={handleFormChange} style={styles.input} placeholder="(00) 00000-0000" />
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-email" style={styles.label}>E-mail</label>
                            <input id="client-form-email" className="premium-input" name="email" value={formData.email} onChange={handleFormChange} style={styles.input} type="email" placeholder="contato@empresa.com" />
                        </div>
                    </div>

                    <h4 style={styles.sectionTitle}>Localização</h4>
                    
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-cep" style={styles.label}>CEP <span style={{fontSize: '0.65rem', color: "var(--oryon-muted)", fontWeight: '400'}}>(Automático)</span></label>
                            <div className="ds-embedded-box" style={{ display: 'flex', width: '100%', border: "1px solid var(--oryon-border)", borderRadius: '8px', overflow: 'hidden', backgroundColor: "var(--oryon-surface-subtle)" }}>
                                <input id="client-form-cep" inputMode="numeric" className="premium-input ds-embedded-field" name="cep" value={formData.cep || ''} onChange={handleFormChange} style={{...styles.input, border: 'none', borderRadius: '0', flex: 1, backgroundColor: 'transparent'}} placeholder="00000-000" />
                                <div style={{ display: 'flex', alignItems: 'center', padding: '0 12px', color: isCepLoading ? 'var(--dark-link, var(--brand-link, #2563EB))' : 'var(--dark-muted, #94A3B8)' }}>
                                    {isCepLoading ? '...' : Icons.MapPin()}
                                </div>
                            </div>
                        </div>
                        <div style={styles.formGroup}>
                            <label htmlFor="client-form-address" style={styles.label}>Endereço Completo</label>
                            <input id="client-form-address" className="premium-input" name="address" value={formData.address} onChange={handleFormChange} style={styles.input} placeholder="Rua, Número, Bairro, Cidade - UF" />
                        </div>
                    </div>

                    {/* ⭐ BOTÕES LADO A LADO PADRÃO 'APROVAR ORÇAMENTO' COM ÍCONES SVG ⭐ */}
                    <div className="clients-form-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: "1px solid var(--oryon-border)", marginTop: '16px', paddingTop: '20px', flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => setIsModalOpen(false)} className="premium-btn-outline-gray" style={{ flex: 'none' }}>
                            Cancelar
                        </button>
                        <button type="submit" className="premium-btn-solid-green" style={{ flex: 'none', padding: '12px 24px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {clientToEdit ? Icons.Edit() : Icons.Check()}
                            {clientToEdit ? 'Salvar Alterações' : 'Cadastrar Cliente'}
                        </button>
                    </div>
                </form>
            </Modal>
        </div>
    );
};

// --- ESTILOS GLOBAIS ---
const styles = {
    mainContainer: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '40px' },




    searchBox: { display: 'flex', alignItems: 'center', backgroundColor: "var(--oryon-surface)", border: "1px solid var(--oryon-border)", borderRadius: '8px', padding: '10px 14px', width: 'min(100%, 350px)' , ...pageVisuals.filter },
    searchInput: { border: 'none', outline: 'none', width: '100%', fontSize: '0.95rem', color: "var(--oryon-ink)", backgroundColor: 'transparent' , ...pageVisuals.embeddedField },
    filterBox: { display: 'flex', alignItems: 'center', backgroundColor: "var(--oryon-surface)", border: "1px solid var(--oryon-border)", borderRadius: '8px', padding: '10px 14px', minWidth: '220px', maxWidth: '100%' , ...pageVisuals.filter },
    filterSelect: { border: 'none', outline: 'none', width: '100%', fontSize: '0.95rem', color: "var(--oryon-ink)", backgroundColor: 'transparent', cursor: 'pointer' , ...pageVisuals.embeddedField },
    addButton: { backgroundColor: 'var(--brand, #2563eb)', color: 'var(--brand-ink, white)', border: 'none', padding: '12px 24px', borderRadius: '8px', cursor: 'pointer', fontWeight: '600', display: 'flex', alignItems: 'center', fontSize: '0.95rem' , ...pageVisuals.primary },
    tableContainer: { backgroundColor: "var(--oryon-surface)", borderRadius: '12px', boxShadow: "var(--oryon-shadow)", overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', border: "1px solid var(--oryon-border)" , ...pageVisuals.surface },
    table: { width: '100%', borderCollapse: 'collapse', minWidth: '760px' },
    th: { backgroundColor: "var(--oryon-surface-subtle)", padding: '16px 24px', textAlign: 'left', borderBottom: "1px solid var(--oryon-border)", color: "var(--oryon-muted)", fontWeight: 600, fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' , ...pageVisuals.tableHead },
    td: { padding: '16px 24px', borderBottom: "1px solid var(--oryon-border)", color: "var(--oryon-ink)", fontSize: '0.95rem' , ...pageVisuals.tableCell },
    tr: { transition: 'background-color 0.15s ease' },
    trHover: { backgroundColor: "var(--oryon-surface-subtle)" },
    emptyMessage: { padding: '40px', textAlign: 'center', color: "var(--oryon-muted)", fontSize: '0.95rem' },
    
    // Form adjustments
    sectionTitle: { margin: '10px 0 0 0', fontSize: '16px', fontWeight: 600, color: "var(--oryon-muted)", textTransform: 'uppercase', letterSpacing: '0.05em', borderBottom: "1px solid var(--oryon-border)", paddingBottom: '6px' , ...pageVisuals.sectionTitle },
    formGroup: { display: 'flex', flexDirection: 'column' },
    label: { marginBottom: '4px', fontWeight: '700', fontSize: '0.8rem', color: "var(--oryon-ink)" },
    input: { width: '100%', padding: '10px 12px', border: "1px solid var(--oryon-border)", borderRadius: '8px', fontSize: '0.95rem', outline: 'none', backgroundColor: "var(--oryon-surface-subtle)", color: "var(--oryon-ink)", boxSizing: 'border-box' , ...pageVisuals.field },
    select: { width: '100%', padding: '10px 12px', border: "1px solid var(--oryon-border)", borderRadius: '8px', fontSize: '0.95rem', outline: 'none', backgroundColor: "var(--oryon-surface-subtle)", color: "var(--oryon-ink)", boxSizing: 'border-box' , ...pageVisuals.field }
};

export default Clients;
