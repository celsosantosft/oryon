import React, { useRef, useState } from 'react';
import { Button, FormField, Modal, Select } from './oryon/ui';

const modes = {
    disabled: ['Desativado', 'Ocultar notas fiscais', 'O menu fica oculto e a API fiscal fica bloqueada. Os documentos são preservados.'],
    history: ['Só histórico', 'Somente histórico e downloads', 'O administrador poderá consultar o histórico e baixar os arquivos, sem criar ou emitir notas.'],
    enabled: ['Liberado', 'Liberar emissão de notas fiscais', 'O administrador poderá configurar e usar NF-e e NFS-e. Para emitir com valor fiscal, o ambiente de produção e o certificado precisam estar válidos.']
};

export function FiscalModeField({ value, onChange, legacy }) {
    return <div className="pa-fiscal-field">
        <FormField label="Notas fiscais"><Select required aria-label="Notas fiscais" value={value} onChange={event => onChange(event.target.value)}>
            {legacy && <option value="auto" disabled>Automático anterior · Defina o acesso</option>}
            {Object.entries(modes).map(([id, labels]) => <option key={id} value={id}>{labels[1]}</option>)}
        </Select></FormField>
        <p className="pa-muted">{modes[value]?.[2] || 'No modo anterior, o menu pode ficar oculto quando a empresa ainda não configurou o módulo.'}</p>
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
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const lock = useRef(false);
    async function submit(event) {
        event.preventDefault();
        if (lock.current || !modes[value]) return;
        lock.current = true;
        setSaving(true); setError('');
        try { await onSave({ fiscalMode:value, previousMode }); }
        catch (err) { setError(err.message); }
        finally { lock.current = false; setSaving(false); }
    }
    return <Modal isOpen manageFocus closeDisabled={saving} title="Acesso às notas fiscais" onClose={onClose}>
        <form className="pa-fiscal-form" onSubmit={submit}>
            <div><strong>{company.profile.brandName}</strong><p className="pa-muted">{company.hostname}</p></div>
            <fieldset disabled={saving}>
                <FiscalModeField value={value} onChange={setValue} legacy={previousMode === 'auto'} />
            </fieldset>
            <p className="pa-muted">A escolha vale apenas para esta empresa e independe do plano financeiro. Recarregue a página do cliente para atualizar o menu.</p>
            {error && <div role="alert" className="pa-error">{error}</div>}
            <div className="ds-actions">
                <Button variant="outline" disabled={saving} onClick={onClose}>Cancelar</Button>
                <Button type="submit" disabled={!modes[value]} busy={saving} busyLabel="Salvando…">Salvar acesso</Button>
            </div>
        </form>
    </Modal>;
}
