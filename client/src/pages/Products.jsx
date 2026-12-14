import { pageVisuals } from '../components/oryon/pageVisuals';
import { formatMoney } from '../utils/format';
import { PageHeader, EmptyState, IconButton, MobileHeaderAction } from '../components/oryon/ui';
import { productListDetails } from '../utils/productListDetails';
import { Icons } from '../components/Icons';
import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import Modal from '../components/Modal';

function CatalogCard({ name, metadata, onEdit, onDelete, children }) {
    return (
        <li className="catalog-mobile-card rounded-lg border border-[var(--oryon-border)] bg-[var(--oryon-surface)] p-3 shadow-[var(--oryon-shadow)]">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    <h3 className="text-sm font-semibold leading-snug text-[var(--oryon-ink)]">{name}</h3>
                    {metadata && <p className="mt-1 text-xs text-[var(--oryon-muted)]">{metadata}</p>}
                </div>
                <div className="flex shrink-0">
                    <IconButton label={`Editar ${name}`} icon={<Icons.Edit />} onClick={onEdit} />
                    <IconButton label={`Excluir ${name}`} icon={<Icons.Trash />} onClick={onDelete} style={{ color: 'var(--oryon-danger)' }} />
                </div>
            </div>
            {children}
        </li>
    );
}

// =====================================================================================
// 🧵 ABA 2: GESTÃO DE MALHAS
// =====================================================================================
const FabricsManager = () => {
    const { API_BASE_URL, token, showNotification } = useAuth();
    const [fabrics, setFabrics] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [fabricToEdit, setFabricToEdit] = useState(null);
    const [formData, setFormData] = useState({ name: '', description: '' });
    const [hoveredRowId, setHoveredRowId] = useState(null);

    useEffect(() => { fetchFabrics(); }, []);

    const fetchFabrics = async () => {
        setLoading(true);
        try {
            const res = await axios.get(`${API_BASE_URL}/api/fabrics`, { headers: { Authorization: `Bearer ${token}` } });
            setFabrics(res.data.fabrics || []);
        } catch (err) { showNotification('Erro ao carregar malhas.', 'error'); } finally { setLoading(false); }
    };

    const handleDelete = async (e, id) => {
        e.stopPropagation();
        if (!window.confirm('Tem certeza que deseja excluir esta malha?')) return;
        try {
            await axios.delete(`${API_BASE_URL}/api/fabrics/${id}`, { headers: { Authorization: `Bearer ${token}` } });
            fetchFabrics();
            showNotification('Malha excluída com sucesso.');
        } catch (err) { showNotification('Erro ao excluir malha.', 'error'); }
    };

    const handleEditClick = (e, fabric) => {
        if(e) e.stopPropagation();
        setFabricToEdit(fabric);
        setFormData(fabric);
        setIsModalOpen(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const endpoint = fabricToEdit ? `${API_BASE_URL}/api/fabrics/${fabricToEdit.id}` : `${API_BASE_URL}/api/fabrics`;
        const method = fabricToEdit ? 'PUT' : 'POST';
        try {
            await axios({ method, url: endpoint, data: formData, headers: { Authorization: `Bearer ${token}` } });
            fetchFabrics();
            setIsModalOpen(false);
            showNotification('Malha salva com sucesso!');
        } catch (err) { showNotification('Erro ao salvar malha.', 'error'); }
    };

    return (
        <div>
            <div className="mobile-primary-only" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '20px' }}>
                <MobileHeaderAction ariaLabel="Nova malha" label="Nova"><button onClick={() => { setFabricToEdit(null); setFormData({ name: '', description: '' }); setIsModalOpen(true); }} style={styles.addButton}>
                    <span style={{marginRight:'8px', display:'flex'}}>{Icons.Plus()}</span> Nova Malha
                </button></MobileHeaderAction>
            </div>
            <div className="hidden md:block" style={styles.tableContainer}>
                <table style={styles.table}>
                    <thead>
                        <tr>
                            <th style={styles.th}>Nome da Malha</th>
                            <th style={styles.th}>Descrição</th>
                            <th style={{...styles.th, textAlign:'right'}}>Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        {fabrics.length === 0 ? ( <tr><td colSpan="3" style={{padding:'30px', textAlign:'center', color:"var(--oryon-muted)"}}><EmptyState title="Nenhuma malha cadastrada" /></td></tr> ) : (
                            fabrics.map(f => (
                                <tr 
                                    key={f.id} 
                                    onClick={(e) => handleEditClick(e, f)}
                                    onMouseEnter={() => setHoveredRowId(f.id)}
                                    onMouseLeave={() => setHoveredRowId(null)}
                                    style={{ ...styles.tr, ...(hoveredRowId === f.id ? styles.trHover : {}) }}
                                >
                                    <td style={styles.td}><strong>{f.name}</strong></td>
                                    <td style={styles.td}>{f.description || '-'}</td>
                                    <td style={{...styles.td, textAlign:'right'}}>
                                        <div style={styles.actionButtons}>
                                            <button onClick={(e) => handleEditClick(e, f)} style={styles.iconButton} title="Editar">{Icons.Edit()}</button>
                                            <button onClick={(e) => handleDelete(e, f.id)} style={{...styles.iconButton, color:'var(--dark-red, #DC2626)'}} title="Excluir">{Icons.Trash()}</button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
            <div className="block md:hidden">
                {fabrics.length ? (
                    <ul className="space-y-3 pb-24" aria-label="Malhas">
                        {fabrics.map(fabric => (
                            <CatalogCard
                                key={fabric.id}
                                name={fabric.name}
                                metadata={fabric.description?.trim()}
                                onEdit={event => handleEditClick(event, fabric)}
                                onDelete={event => handleDelete(event, fabric.id)}
                            />
                        ))}
                    </ul>
                ) : <EmptyState title={loading ? 'Carregando malhas…' : 'Nenhuma malha cadastrada'} />}
            </div>
            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={fabricToEdit ? 'Editar Malha' : 'Nova Malha'}>
                <form onSubmit={handleSubmit} style={styles.form}>
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Nome da Malha *</label>
                        <input value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} style={styles.input} required placeholder="Ex: DryFit, Algodão 30.1" />
                    </div>
                    <div style={styles.formGroup}>
                        <label style={styles.label}>Descrição</label>
                        <textarea value={formData.description} onChange={e => setFormData({...formData, description: e.target.value})} style={styles.input} />
                    </div>
                    <button type="submit" style={styles.submitButton}>Salvar</button>
                </form>
            </Modal>
        </div>
    );
};

// =====================================================================================
// 📦 ABA 1: GESTÃO DE PRODUTOS
// =====================================================================================

const TYPE_PECA_OPTIONS = ['camisa', 'short', 'bermuda', 'calça', 'jaleco', 'avental', 'outro'];
const TYPE_GOLA_OPTIONS = ['Gola Redonda', 'Gola V', 'Gola Polo', 'Gola Canoa', 'Sem Gola'];
const COLLAR_COMPATIBLE_TYPES = ['camisa', 'jaleco', 'outro'];
const PRINTING_TYPE_PRESETS = [
    '100% Sublimada',
    'Com Friso',
    'Bordado',
    'DTF',
    'Silk Screen',
    'Transfer',
    'Estampa Localizada',
    'Recorte',
    'Viés'
];

const normalizePrintingTypes = (value) => {
    if (Array.isArray(value)) {
        return value.map((item) => String(item || '').trim()).filter(Boolean);
    }

    if (typeof value === 'string' && value.trim()) {
        try {
            const parsed = JSON.parse(value);
            if (Array.isArray(parsed)) {
                return parsed.map((item) => String(item || '').trim()).filter(Boolean);
            }
        } catch (error) {
            return value.split(',').map((item) => item.trim()).filter(Boolean);
        }
    }

    return [];
};

const buildInitialProductFormState = (product = null) => {
    const merged = {
        name: '',
        type_peca: TYPE_PECA_OPTIONS[0],
        has_collar: false,
        type_gola: '',
        printing_types_json: [],
        sale_price: '',
        tecido_principal_id: '',
        observations: '',
        ...(product || {})
    };

    return {
        ...merged,
        has_collar: Boolean(merged.type_gola),
        printing_types_json: normalizePrintingTypes(merged.printing_types_json)
    };
};

const ProductForm = ({ productToEdit, onClose, onSave }) => {
    const { API_BASE_URL, token, showNotification } = useAuth();
    const isEditing = !!productToEdit;
    const [availableFabrics, setAvailableFabrics] = useState([]);
    const [customPrintingType, setCustomPrintingType] = useState('');
    
    const [formData, setFormData] = useState(buildInitialProductFormState(productToEdit));
    const [isSubmitting, setIsSubmitting] = useState(false);
    const supportsCollar = COLLAR_COMPATIBLE_TYPES.includes(formData.type_peca);

    useEffect(() => {
        setFormData(buildInitialProductFormState(productToEdit));
        setCustomPrintingType('');
    }, [productToEdit]);

    useEffect(() => {
        axios.get(`${API_BASE_URL}/api/fabrics`, { headers: { Authorization: `Bearer ${token}` } }).then(res => setAvailableFabrics(res.data.fabrics || []));
        if (isEditing && productToEdit?.id) {
            axios.get(`${API_BASE_URL}/api/products/${productToEdit.id}`, { headers: { Authorization: `Bearer ${token}` } }).then(res => {
                setFormData(prev => ({
                    ...prev,
                    ...res.data.product,
                    has_collar: Boolean(res.data.product?.type_gola),
                    printing_types_json: normalizePrintingTypes(res.data.product?.printing_types_json)
                }));
            });
        }
    }, [isEditing, productToEdit, API_BASE_URL, token]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => {
            if (name === 'type_peca' && !COLLAR_COMPATIBLE_TYPES.includes(value)) {
                return { ...prev, type_peca: value, has_collar: false, type_gola: '' };
            }
            return { ...prev, [name]: value };
        });
    };

    const handleTogglePrintingType = (printingType) => {
        setFormData((prev) => {
            const current = normalizePrintingTypes(prev.printing_types_json);
            const next = current.includes(printingType)
                ? current.filter((item) => item !== printingType)
                : [...current, printingType];
            return { ...prev, printing_types_json: next };
        });
    };

    const handleAddCustomPrintingType = () => {
        const normalized = customPrintingType.trim();
        if (!normalized) return;

        setFormData((prev) => {
            const current = normalizePrintingTypes(prev.printing_types_json);
            if (current.some((item) => item.toLowerCase() === normalized.toLowerCase())) {
                return prev;
            }
            return { ...prev, printing_types_json: [...current, normalized] };
        });
        setCustomPrintingType('');
    };

    const handleRemovePrintingType = (printingType) => {
        setFormData((prev) => ({
            ...prev,
            printing_types_json: normalizePrintingTypes(prev.printing_types_json).filter((item) => item !== printingType)
        }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsSubmitting(true);
        const endpoint = isEditing ? `${API_BASE_URL}/api/products/${productToEdit.id}` : `${API_BASE_URL}/api/products`;
        const method = isEditing ? 'PUT' : 'POST';
        
        // Envia production_cost 0 e consumption vazio silenciosamente para não quebrar o backend antigo
        const payload = {
            ...formData,
            type_gola: formData.has_collar ? formData.type_gola : null,
            printing_types_json: normalizePrintingTypes(formData.printing_types_json),
            production_cost: 0,
            consumption: []
        };
        delete payload.has_collar;
        
        try {
            await axios({ method, url: endpoint, data: payload, headers: { Authorization: `Bearer ${token}` } });
            showNotification('Produto salvo com sucesso!'); onSave(); onClose();
        } catch (error) { showNotification('Erro ao salvar produto.', 'error'); } finally { setIsSubmitting(false); }
    };

    return (
        <form onSubmit={handleSubmit} style={styles.form}>
            <div style={styles.formGrid}>
                <div style={styles.formGroup}><label style={styles.label}>Nome do Produto *</label><input name="name" value={formData.name || ''} onChange={handleChange} style={styles.input} required /></div>
                <div style={styles.formGroup}><label style={styles.label}>Tipo de Peça</label><select name="type_peca" value={formData.type_peca || ''} onChange={handleChange} style={styles.select}>{TYPE_PECA_OPTIONS.map(t => <option key={t} value={t}>{t}</option>)}</select></div>
                <div style={styles.formGroup}>
                    <label style={styles.label}>Estrutura da Peça</label>
                    {supportsCollar ? (
                        <div style={styles.inlineToggleCard}>
                            <label style={styles.checkboxRow}>
                                <input
                                    type="checkbox"
                                    checked={Boolean(formData.has_collar)}
                                    onChange={(event) => setFormData((prev) => ({ ...prev, has_collar: event.target.checked, type_gola: event.target.checked ? prev.type_gola : '' }))}
                                />
                                <span>Este produto usa gola</span>
                            </label>
                            {formData.has_collar && (
                                <select name="type_gola" value={formData.type_gola || ''} onChange={handleChange} style={styles.select} required>
                                    <option value="">Selecione o tipo...</option>
                                    {TYPE_GOLA_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                                </select>
                            )}
                            {!formData.has_collar && <small style={styles.helperText}>A gola fica opcional e some da ficha quando este produto não usar.</small>}
                        </div>
                    ) : (
                        <div style={styles.disabledInfoCard}>
                            <strong style={{ color: "var(--oryon-ink)" }}>Sem gola por padrão</strong>
                            <small style={styles.helperText}>Esse tipo de peça normalmente não usa gola, então a ficha fica mais limpa.</small>
                        </div>
                    )}
                </div>
            </div>
            
            <h4 style={styles.sectionTitle}>Material e Preço (Opcional)</h4>
            <div style={styles.formGrid}>
                <div style={styles.formGroup}>
                    <label style={styles.label}>Malha / Tecido Padrão</label>
                    <select name="tecido_principal_id" value={formData.tecido_principal_id || ''} onChange={handleChange} style={styles.select}>
                        <option value="">-- Selecione --</option>
                        {availableFabrics.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                </div>
                <div style={styles.formGroup}>
                    <label style={styles.label}>Preço Base / Sugerido (R$)</label>
                    <input type="number" step="0.01" name="sale_price" value={formData.sale_price || ''} onChange={handleChange} style={styles.input} placeholder="0.00" />
                </div>
            </div>

            <h4 style={styles.sectionTitle}>Tipo de Impressão e Acabamentos</h4>
            <div style={styles.formGroup}>
                <label style={styles.label}>Composição produtiva do item</label>
                <p style={styles.helperText}>Você pode combinar vários acabamentos no mesmo produto. Exemplo: 100% Sublimada, Com Friso, Bordado e DTF.</p>
                <div style={styles.presetTagsWrap}>
                    {PRINTING_TYPE_PRESETS.map((item) => {
                        const isActive = normalizePrintingTypes(formData.printing_types_json).includes(item);
                        return (
                            <button
                                key={item}
                                type="button"
                                onClick={() => handleTogglePrintingType(item)}
                                style={{
                                    ...styles.presetTag,
                                    ...(isActive ? styles.presetTagActive : {})
                                }}
                            >
                                {item}
                            </button>
                        );
                    })}
                </div>
                <div style={styles.customTagRow}>
                    <input
                        value={customPrintingType}
                        onChange={(e) => setCustomPrintingType(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddCustomPrintingType();
                            }
                        }}
                        style={styles.input}
                        placeholder="Adicionar acabamento personalizado"
                    />
                    <button type="button" onClick={handleAddCustomPrintingType} style={styles.secondaryButton}>Adicionar</button>
                </div>
                <div style={styles.selectedTagsWrap}>
                    {normalizePrintingTypes(formData.printing_types_json).length > 0 ? normalizePrintingTypes(formData.printing_types_json).map((item) => (
                        <span key={item} style={styles.selectedTag}>
                            {item}
                            <button type="button" aria-label={`Remover ${item}`} onClick={() => handleRemovePrintingType(item)} style={styles.selectedTagRemove}><Icons.Close /></button>
                        </span>
                    )) : <small style={styles.helperText}>Nenhum tipo de impressão ou acabamento selecionado.</small>}
                </div>
            </div>

            <div style={styles.formGroup}>
                <label style={styles.label}>Observações de Produção</label>
                <textarea
                    name="observations"
                    value={formData.observations || ''}
                    onChange={handleChange}
                    style={{ ...styles.input, minHeight: '96px', resize: 'vertical' }}
                    placeholder="Detalhes internos do produto, instruções de acabamento, observações do corte, costura ou estampa."
                />
            </div>

            <div style={styles.formActions}>
                <button type="button" onClick={onClose} style={styles.cancelButton}>Cancelar</button>
                <button type="submit" style={styles.submitButton} disabled={isSubmitting}>{isSubmitting ? 'Salvando...' : 'Salvar Produto'}</button>
            </div>
        </form>
    );
};

const ProductsManager = () => {
    const { token, API_BASE_URL, showNotification } = useAuth();
    const [products, setProducts] = useState([]);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [productToEdit, setProductToEdit] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [fabricsMap, setFabricsMap] = useState({});
    const [hoveredRowId, setHoveredRowId] = useState(null);

    useEffect(() => { fetchProducts(); fetchFabricsMap(); }, []);

    const fetchFabricsMap = async () => { try { const res = await axios.get(`${API_BASE_URL}/api/fabrics`, { headers: { Authorization: `Bearer ${token}` } }); const map = {}; res.data.fabrics.forEach(f => map[f.id] = f.name); setFabricsMap(map); } catch (e) {} };
    const fetchProducts = async (search = searchTerm) => { try { const res = await axios.get(`${API_BASE_URL}/api/products`, { headers: { Authorization: `Bearer ${token}` }, params: { search } }); setProducts(res.data.products || []); } catch (err) { console.error(err); } };
    
    const handleDelete = async (e, id) => {
        e.stopPropagation();
        if (!window.confirm('Deletar produto?')) return;
        try { await axios.delete(`${API_BASE_URL}/api/products/${id}`, { headers: { Authorization: `Bearer ${token}` } }); fetchProducts(); showNotification('Produto excluído.'); } catch (err) { showNotification('Erro ao excluir.', 'error'); }
    };

    const handleEditClick = (e, product) => {
        if (e) e.stopPropagation();
        setProductToEdit(product);
        setIsModalOpen(true);
    };

    const productRows = products.map(product => {
        const fabricName = fabricsMap[product.tecido_principal_id];
        const printingTypes = normalizePrintingTypes(product.printing_types_json);
        return { product, fabricName, printingTypes, details: productListDetails(product, fabricName, printingTypes) };
    });

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '20px', gap: '12px', flexWrap: 'wrap' }}>
                <div className="ds-embedded-box" style={styles.searchBox}><span style={{marginRight:'10px', color:"var(--oryon-muted)"}}>{Icons.Search()}</span><input className="ds-embedded-field" placeholder="Buscar produto..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} onKeyUp={e => e.key === 'Enter' && fetchProducts(searchTerm)} style={styles.searchInput} /></div>
                <MobileHeaderAction ariaLabel="Novo produto"><button onClick={() => { setProductToEdit(null); setIsModalOpen(true); }} style={styles.addButton}><span style={{marginRight:'8px', display:'flex'}}>{Icons.Plus()}</span> Novo Produto</button></MobileHeaderAction>
            </div>
            <div className="hidden md:block" style={styles.tableContainer}>
                <table style={styles.table}>
                    <thead>
                        <tr>
                            <th style={styles.th}>Nome</th>
                            <th style={styles.th}>Estrutura</th>
                            <th style={styles.th}>Impressão / Acabamento</th>
                            <th style={styles.th}>Malha Padrão</th>
                            <th style={styles.th}>Preço Base Sugerido</th>
                            <th style={{...styles.th, textAlign:'right'}}>Ações</th>
                        </tr>
                    </thead>
                    <tbody>
                        {products.length === 0 ? <tr><td colSpan="6" style={{padding:'30px', textAlign:'center', color:"var(--oryon-muted)"}}><EmptyState title="Nenhum produto" /></td></tr> :
                        productRows.map(({ product: p, fabricName, printingTypes, details }) => (
                                <tr 
                                    key={p.id} 
                                    onClick={(e) => handleEditClick(e, p)} 
                                    onMouseEnter={() => setHoveredRowId(p.id)}
                                    onMouseLeave={() => setHoveredRowId(null)}
                                    style={{ ...styles.tr, ...(hoveredRowId === p.id ? styles.trHover : {}) }}
                                >
                                    <td style={{...styles.td, fontWeight:600}}>{p.name}</td>
                                    <td style={styles.td}>
                                        <div style={{ fontWeight: 600, color: "var(--oryon-ink)" }}>{details.structure || '—'}</div>
                                    </td>
                                    <td style={styles.td}>
                                        {printingTypes.length > 0 ? (
                                            <div style={styles.tableTagsWrap}>
                                                {printingTypes.map((item) => <span key={item} style={styles.tableTag}>{item}</span>)}
                                            </div>
                                        ) : <span style={{color:"var(--oryon-border)"}}>-</span>}
                                    </td>
                                    <td style={styles.td}>{p.tecido_principal_id ? fabricName : <span style={{color:"var(--oryon-border)"}}>-</span>}</td>
                                    <td style={styles.td}>{formatMoney(Number(p.sale_price))}</td>
                                    <td style={{...styles.td, textAlign:'right'}}>
                                        <div style={styles.actionButtons}>
                                            <button onClick={(e) => handleEditClick(e, p)} style={styles.iconButton} title="Editar">{Icons.Edit()}</button>
                                            <button onClick={(e) => handleDelete(e, p.id)} style={{...styles.iconButton, color:'var(--dark-red, #DC2626)'}} title="Excluir">{Icons.Trash()}</button>
                                        </div>
                                    </td>
                                </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="block md:hidden">
                {productRows.length ? (
                    <ul className="space-y-3 pb-24" aria-label="Produtos">
                        {productRows.map(({ product, details }) => {
                            const hasPrice = String(product.sale_price ?? '').trim() !== '' && Number.isFinite(Number(product.sale_price));
                            return (
                                <CatalogCard
                                    key={product.id}
                                    name={product.name}
                                    metadata={details.metadata}
                                    onEdit={event => handleEditClick(event, product)}
                                    onDelete={event => handleDelete(event, product.id)}
                                >
                                    {hasPrice && (
                                        <p className="mt-2 text-xs text-[var(--oryon-muted)]">
                                            Preço base <strong className="whitespace-nowrap tabular-nums text-[var(--oryon-ink)]">{formatMoney(Number(product.sale_price))}</strong>
                                        </p>
                                    )}
                                    {details.finishes.length > 0 && (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                            {details.finishes.map(finish => (
                                                <span key={finish} title={finish} className="inline-flex max-w-full items-center justify-center whitespace-nowrap rounded-full border border-[var(--oryon-accent-border)] bg-[var(--oryon-accent-bg)] px-2 py-0.5 text-xs font-medium text-[var(--oryon-accent)]">
                                                    <span className="min-w-0 truncate">{finish}</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </CatalogCard>
                            );
                        })}
                    </ul>
                ) : <EmptyState title="Nenhum produto" />}
            </div>
            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={productToEdit ? 'Editar Produto' : 'Novo Produto'}>
                <ProductForm productToEdit={productToEdit} onClose={() => setIsModalOpen(false)} onSave={() => fetchProducts(searchTerm)} />
            </Modal>
        </div>
    );
};

// =====================================================================================
// 🚀 PÁGINA PRINCIPAL
// =====================================================================================
const Products = () => {
    const [activeTab, setActiveTab] = useState('products');
    return (
        <div style={styles.mainContainer}>
            <PageHeader title="Produtos" description="Gestão de produtos e materiais" icon={<Icons.Box />}  />
            <div style={styles.tabsBar}>
                <button onClick={() => setActiveTab('products')} style={{ ...styles.tabButton, borderBottom: activeTab === 'products' ? '3px solid var(--dark-link, var(--brand-link, #2563eb))' : '3px solid transparent', color: activeTab === 'products' ? 'var(--dark-link, var(--brand-link, #2563eb))' : 'var(--dark-muted, #64748b)' }}><span style={{marginRight:'8px', display:'inline-flex', alignItems:'center'}}>{Icons.Box()}</span> Produtos (Peças)</button>
                <button onClick={() => setActiveTab('fabrics')} style={{ ...styles.tabButton, borderBottom: activeTab === 'fabrics' ? '3px solid var(--dark-link, var(--brand-link, #2563eb))' : '3px solid transparent', color: activeTab === 'fabrics' ? 'var(--dark-link, var(--brand-link, #2563eb))' : 'var(--dark-muted, #64748b)' }}><span style={{marginRight:'8px', display:'inline-flex', alignItems:'center'}}>{Icons.Fabric()}</span> Malhas (Tecidos)</button>
            </div>
            {activeTab === 'products' ? <ProductsManager /> : <FabricsManager />}
        </div>
    );
};

const styles = {
    mainContainer: { fontFamily: "'Inter', sans-serif", maxWidth: '100%', margin: '0 auto', paddingBottom: '40px' },




    tabsBar: { display: 'flex', gap: '16px', marginBottom: '20px', borderBottom: "1px solid var(--oryon-border)", overflowX: 'auto', WebkitOverflowScrolling: 'touch' },
    tabButton: { background: 'none', border: 'none', padding: '10px 14px', fontSize: '14px', fontWeight: 500, cursor: 'pointer', transition: 'all 0.2s', display:'flex', alignItems:'center', whiteSpace: 'nowrap' },
    addButton: { backgroundColor: 'var(--brand, #2563eb)', color: 'var(--brand-ink, white)', border: 'none', padding: '10px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: '600', display:'flex', alignItems:'center', minHeight: '44px' , ...pageVisuals.primary },
    submitButton: { padding: '12px 24px', backgroundColor: 'var(--brand, #2563EB)', color: 'var(--brand-ink, white)', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: '700' , ...pageVisuals.primary },
    cancelButton: { padding: '12px 24px', border: "1px solid var(--oryon-border)", borderRadius: '6px', backgroundColor: "var(--oryon-surface)", color: "var(--oryon-muted)", cursor: 'pointer', fontWeight: '600' , ...pageVisuals.secondary },
    input: { width: '100%', padding: '12px', border: "1px solid var(--oryon-border)", borderRadius: '6px', fontSize: '0.95rem', outline: 'none' , ...pageVisuals.field },
    select: { width: '100%', padding: '12px', border: "1px solid var(--oryon-border)", borderRadius: '6px', fontSize: '0.95rem', backgroundColor:"var(--oryon-surface)", outline: 'none' , ...pageVisuals.field },
    secondaryButton: { padding: '12px 18px', backgroundColor: 'var(--dark-active, var(--brand-soft, #EFF6FF))', color: 'var(--dark-link, var(--brand-link, #1D4ED8))', border: '1px solid var(--dark-active, var(--brand-border, #BFDBFE))', borderRadius: '8px', cursor: 'pointer', fontWeight: '700', whiteSpace: 'nowrap' },
    searchBox: { display: 'flex', alignItems: 'center', backgroundColor: "var(--oryon-surface)", border: "1px solid var(--oryon-border)", borderRadius: '6px', padding: '0 10px', width: 'min(100%, 300px)', flex: '1 1 220px' , ...pageVisuals.filter },
    searchInput: { border: 'none', outline: 'none', width: '100%', padding: '10px 0', fontSize: '0.9rem' , ...pageVisuals.embeddedField },
    tableContainer: { backgroundColor: "var(--oryon-surface)", borderRadius: '8px', boxShadow: "var(--oryon-shadow)", overflowX: 'auto', overflowY: 'hidden', WebkitOverflowScrolling: 'touch', border: "1px solid var(--oryon-border)" , ...pageVisuals.surface },
    table: { width: '100%', borderCollapse: 'collapse', minWidth: '600px' },
    th: { backgroundColor: "var(--oryon-surface-subtle)", padding: '16px', textAlign: 'left', borderBottom: "1px solid var(--oryon-border)", color: "var(--oryon-muted)", fontWeight: 600, fontSize: '11px', textTransform: 'uppercase' , ...pageVisuals.tableHead },
    td: { padding: '16px', borderBottom: "1px solid var(--oryon-border)", color: "var(--oryon-ink)", fontSize: '0.9rem' , ...pageVisuals.tableCell },
    
    tr: { transition: 'all 0.1s ease-in-out', cursor: 'pointer' },
    trHover: { backgroundColor: "var(--oryon-surface-subtle)", transform: 'scale(1)' },
    
    actionButtons: { display: 'flex', gap: '8px', justifyContent: 'flex-end' },
    iconButton: { backgroundColor: 'transparent', border: 'none', cursor: 'pointer', padding: '6px', fontSize:'1.1rem', color:"var(--oryon-muted)", transition:'color 0.2s', ':hover':{color:'var(--dark-link, var(--brand-link, #2563eb))'} },
    
    form: { display: 'flex', flexDirection: 'column', gap: '20px' },
    formGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '15px' },
    formGroup: { display: 'flex', flexDirection: 'column' },
    label: { marginBottom: '6px', fontWeight: '700', fontSize: '0.85rem', color: "var(--oryon-ink)" },
    helperText: { margin: '4px 0 0 0', fontSize: '0.8rem', color: "var(--oryon-muted)", lineHeight: 1.5 },
    inlineToggleCard: { display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '10px', border: "1px solid var(--oryon-border)", background: "var(--oryon-background)" },
    disabledInfoCard: { display: 'flex', flexDirection: 'column', gap: '6px', padding: '12px', borderRadius: '10px', border: "1px dashed var(--oryon-border)", background: "var(--oryon-background)" },
    checkboxRow: { display: 'flex', alignItems: 'center', gap: '10px', fontWeight: '700', color: "var(--oryon-ink)" },
    presetTagsWrap: { display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '10px' },
    presetTag: { padding: '10px 14px', borderRadius: '999px', border: "1px solid var(--oryon-border)", background: "var(--oryon-surface)", color: "var(--oryon-ink)", fontWeight: '700', cursor: 'pointer', transition: 'all 0.2s ease' },
    presetTagActive: { background: 'var(--dark-active, var(--brand-soft, #DBEAFE))', border: '1px solid var(--dark-link, var(--brand-link, #60A5FA))', color: 'var(--dark-link, var(--brand-link, #1D4ED8))' },
    customTagRow: { display: 'flex', gap: '10px', marginTop: '12px', alignItems: 'center', flexWrap: 'wrap' },
    selectedTagsWrap: { display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px', minHeight: '28px', alignItems: 'center' },
    selectedTag: { display: 'inline-flex', alignItems: 'center', gap: '8px', background: "var(--oryon-ink)", color: '#FFFFFF', borderRadius: '999px', padding: '8px 12px', fontSize: '0.82rem', fontWeight: '700' },
    selectedTagRemove: { border: 'none', background: 'transparent', color: '#FFFFFF', cursor: 'pointer', fontSize: '1rem', lineHeight: 1, padding: 0 },
    tableTagsWrap: { display: 'flex', flexWrap: 'wrap', gap: '6px' },
    tableTag: { display: 'inline-flex', alignItems: 'center', padding: '4px 8px', borderRadius: '999px', background: 'var(--dark-active, var(--brand-soft, #EFF6FF))', color: 'var(--dark-link, var(--brand-link, #1D4ED8))', fontSize: '0.75rem', fontWeight: '700', border: '1px solid var(--dark-active, var(--brand-border, #BFDBFE))' },
    sectionTitle: { margin: '20px 0 10px 0', fontSize: '16px', color: "var(--oryon-ink)", fontWeight: 600, borderBottom: "1px solid var(--oryon-border)", paddingBottom: '8px' , ...pageVisuals.sectionTitle },
    formActions: { display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: "1px solid var(--oryon-border)", paddingTop: '20px', marginTop: '10px', flexWrap: 'wrap' }
};

export default Products;
