import React, { useRef, useState } from 'react';
import { Button, FormField, Modal, Select } from './oryon/ui';

const modes = {
    disabled: ['Desativado', 'Ocultar notas fiscais', 'O menu fica oculto e a API fiscal fica bloqueada. Os documentos são preservados.'],
    history: ['Só histórico', 'Somente histórico e downloads', 'O administrador poderá consultar o histórico e baixar os arquivos, sem criar ou emitir notas.'],
    enabled: ['Homologação', 'Homologação · apenas testes', 'Permite configurar o certificado e emitir notas de teste sem valor fiscal.'],
    production: ['Produção', 'Produção · notas com valor fiscal', 'O cliente poderá selecionar produção para os tipos de nota já autorizados em homologação. É necessário um certificado A1 válido.']
};

export function FiscalModeField({ value, onChange, legacy, direct = false }) {
    if (!direct && value === 'production') return <div className="pa-fiscal-field">
        <strong>Notas fiscais · Produção</strong>
        <p className="pa-muted">Para mudar o acesso de produção, use o botão Notas fiscais na lista de empresas.</p>
    </div>;
    return <div className="pa-fiscal-field">
        <FormField label="Notas fiscais"><Select required aria-label="Notas fiscais" value={value} onChange={event => onChange(event.target.value)}>
            {legacy && <option value="auto" disabled>Automático anterior · Defina o acesso</option>}
            {Object.entries(modes).filter(([id]) => direct || id !== 'production').map(([id, labels]) => <option key={id} value={id}>{labels[1]}</option>)}
        </Select></FormField>
        <p className="pa-muted">{modes[value]?.[2] || 'No modo anterior, o menu pode ficar oculto quando a empresa ainda não configurou o módulo.'}</p>
        {!direct && <p className="pa-muted">Para liberar produção, use Notas fiscais na lista de empresas após o cadastro.</p>}
    </div>;
}

export function FiscalAccessButton({ company, onOpen, disabled }) {
    const label = company.profile.fiscalControl === 'owner' ? modes[company.profile.fiscalMode]?.[0] : null;
    return <Button variant="outline" className="pa-fiscal-access" disabled={disabled} onClick={onOpen}
        aria-label={`Notas fiscais de ${company.profile.brandName} · ${label || 'Definir acesso'}`}>
        Notas fiscais · {label || 'Definir acesso'}
    </Button>;
}

export function FiscalAccessModal({ company, onClose, onSave }) {
    const previousMode = company.profile.fiscalMode ?? 'auto';
    const [value, setValue] = useState(previousMode);
    const [confirmed, setConfirmed] = useState(false);
    const production = value === 'production';
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const lock = useRef(false);
    async function submit(event) {
        event.preventDefault();
        if (lock.current || !modes[value] || (production && !confirmed)) return;
        lock.current = true;
        setSaving(true); setError('');
        try { await onSave({ fiscalMode:value, previousMode, confirmation: production ? 'PRODUCAO:' + company.slug : undefined }); }
        catch (err) { setError(err.message); }
        finally { lock.current = false; setSaving(false); }
    }
    return <Modal isOpen manageFocus closeDisabled={saving} title="Acesso às notas fiscais" onClose={onClose}>
        <form className="pa-fiscal-form" onSubmit={submit}>
            <div><strong>{company.profile.brandName}</strong><p className="pa-muted">{company.hostname}</p></div>
            <fieldset disabled={saving}>
                <FiscalModeField direct value={value} onChange={mode => { setValue(mode); setConfirmed(false); }} legacy={previousMode === 'auto'} />
                {production && <label className="pa-production-confirm">
                    <input type="checkbox" checked={confirmed} required onChange={event => setConfirmed(event.target.checked)} />
                    <span>Confirmo que <strong>{company.profile.brandName}</strong>{company.profile.companyDocument && ' (' + company.profile.companyDocument + ')'} poderá emitir documentos com valor fiscal.</span>
                </label>}
                {previousMode === 'production' && !production && <p className="pa-muted">Ao salvar, esta empresa perde a permissão para transmitir e cancelar notas reais. Os documentos já emitidos serão preservados.</p>}
            </fieldset>
            <p className="pa-muted">A escolha vale apenas para esta empresa e independe do plano financeiro. Recarregue a página do cliente para atualizar o menu.</p>
            {error && <div role="alert" className="pa-error">{error}</div>}
            <div className="ds-actions">
                <Button variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
                <Button type="submit" disabled={!modes[value] || (production && !confirmed)} busy={saving} busyLabel="Salvando…">{production ? 'Confirmar produção' : 'Salvar acesso'}</Button>
            </div>
        </form>
    </Modal>;
}
