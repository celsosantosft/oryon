import React, { useState } from 'react';
import { Icons } from '../components/Icons';
import {
    Button, IconButton, PageHeader, SectionHeader, Card, MetricCard, DataTable, FilterBar,
    SearchInput, Input, Select, DatePicker, Tabs, Modal, Drawer, Dropdown, StatusBadge,
    EmptyState, Skeleton, Toast, Pagination, ConfirmDialog
} from '../components/oryon/ui';
import './DesignSystem.css';

const themes = [{ value: 'atos', label: 'Atos Fardamentos' }, { value: 'pd', label: 'PD Fardamentos' }];

export default function DesignSystem() {
    const [theme, setTheme] = useState(document.documentElement.dataset.oryonTheme || 'atos');
    const [section, setSection] = useState('Recebimentos');
    const [page, setPage] = useState(1);
    const [overlay, setOverlay] = useState(null);
    const [notice, setNotice] = useState(false);
    const close = () => setOverlay(null);

    return (
        <div className="ds-page ds-preview" data-oryon-theme={theme}>
            <PageHeader title="Design System do Oryon" description="Componentes compartilhados e estados de interação em cada identidade visual."
                actions={<Tabs label="Identidade visual" items={themes} value={theme} onChange={setTheme} />} />

            <Card>
                <SectionHeader title="Botões e ações" />
                <div className="ds-actions">
                    <Button icon={<Icons.Add />} onClick={() => setOverlay('modal')}>Nova transação</Button>
                    <Button variant="secondary" onClick={() => setNotice(true)}>Salvar alterações</Button>
                    <Button variant="outline" onClick={() => setOverlay('drawer')}>Aplicar filtros</Button>
                    <Button variant="ghost" onClick={() => setNotice(false)}>Limpar filtros</Button>
                    <Button variant="destructive" onClick={() => setOverlay('confirm')}>Excluir</Button>
                    <IconButton label="Editar" icon={<Icons.Edit />} onClick={() => setOverlay('modal')} />
                    <Button busy>Salvando…</Button>
                    <Button variant="outline" disabled>Exportar</Button>
                </div>
                {notice && <Toast onClose={() => setNotice(false)}>Alterações salvas.</Toast>}
            </Card>

            <div className="ds-preview-grid">
                <MetricCard label="Entradas do período" value="R$ 12.840,00" icon={<Icons.Dollar />} detail="Exemplo visual" />
                <MetricCard label="Saídas do período" value="R$ 4.600,00" icon={<Icons.Wallet />} detail="Exemplo visual" />
            </div>

            <Card>
                <SectionHeader title="Filtros e campos" />
                <FilterBar>
                    <SearchInput label="Pesquisar lançamentos" />
                    <label>Descrição<Input placeholder="Ex.: material de produção" /></label>
                    <label>Vencimento<DatePicker /></label>
                    <label>Situação<Select defaultValue="Todas"><option>Todas</option><option>Pendente</option><option>Pago</option></Select></label>
                    <Dropdown label="Mais ações"><Button variant="ghost" onClick={() => setOverlay('drawer')}>Ver detalhes</Button></Dropdown>
                </FilterBar>
            </Card>

            <Card>
                <SectionHeader title="Lista e estados"
                    actions={<Tabs label="Tipo de lançamento" items={['Recebimentos', 'Pagamentos'].map(value => ({ value, label: value }))}
                        value={section} onChange={setSection} />} />
                <DataTable label={section}>
                    <thead><tr><th scope="col">Descrição</th><th scope="col">Situação</th><th scope="col">Valor</th></tr></thead>
                    <tbody>
                        <tr><td>{section === 'Recebimentos' ? 'Sinal do pedido' : 'Compra de material'}</td><td><StatusBadge tone="success">Pago</StatusBadge></td><td>R$ 500,00</td></tr>
                        <tr><td>{section === 'Recebimentos' ? 'Saldo do pedido' : 'Serviço de acabamento'}</td><td><StatusBadge tone="warning">Pendente</StatusBadge></td><td>R$ 150,00</td></tr>
                    </tbody>
                </DataTable>
                <Pagination page={page} totalPages={3} onChange={setPage} />
            </Card>

            <div className="ds-preview-grid">
                <Card><SectionHeader title="Lista vazia" /><EmptyState title="Nenhum lançamento encontrado" description="Ajuste os filtros para ampliar a busca." /></Card>
                <Card><SectionHeader title="Carregamento" /><Skeleton /><Skeleton label="Carregando indicadores" /></Card>
            </div>

            <Modal title="Nova transação" isOpen={overlay === 'modal'} onClose={close} manageFocus>
                <div className="ds-preview-dialog"><label>Descrição<Input /></label><Button onClick={close}>Concluir demonstração</Button></div>
            </Modal>
            <Drawer title="Filtros do período" isOpen={overlay === 'drawer'} onClose={close}>
                <div className="ds-preview-dialog"><label>Data inicial<DatePicker /></label><Button onClick={close}>Aplicar filtros</Button></div>
            </Drawer>
            <ConfirmDialog title="Excluir lançamento?" isOpen={overlay === 'confirm'} onClose={close} onConfirm={() => { close(); setNotice(true); }} confirmLabel="Excluir lançamento" destructive>
                <p>Exemplo de confirmação para uma ação definitiva.</p>
            </ConfirmDialog>
        </div>
    );
}
