import React, { useState } from 'react';
import { Plus, Pencil, Layers } from 'lucide-react';
import { Button, Drawer, EmptyState, FormField, Input, Tabs } from './oryon/ui';
import { catalog } from '../utils/moduleAccess';
import { billingCycles, billingCycle, planPrice, money } from '../utils/platformDomain';

export function PlanEditor({ plan, count, busy, onClose, onSave }) {
    const [form, setForm] = useState(() => ({ name: plan?.name || '', description: plan?.description || '', modules: plan?.modules || Object.fromEntries(catalog.map(module => [module.id, false])) }));
    const [prices, setPrices] = useState(() => Object.fromEntries(billingCycles.map(cycle => [cycle.id, planPrice(plan, cycle.id) === null ? '' : (planPrice(plan, cycle.id) / 100).toFixed(2)])));
    const [error, setError] = useState('');
    const submit = async event => {
        event.preventDefault(); setError('');
        try {
            const cents = Object.fromEntries(billingCycles.map(cycle => [cycle.id, prices[cycle.id] === '' ? null : Math.round(Number(prices[cycle.id]) * 100)]));
            if (Object.values(cents).some(value => value !== null && (!Number.isSafeInteger(value) || value < 0 || value > 100000000))) throw new Error('Informe preços válidos para cada periodicidade.');
            await onSave({ ...form, prices: cents });
        } catch (err) { setError(err.message); }
    };
    return <Drawer isOpen onClose={busy ? () => {} : onClose} title={plan ? `Editar ${plan.name}` : 'Novo plano'}>
        <form className="pa-company-form" onSubmit={submit}>
            <fieldset disabled={busy} className="pa-drawer-fields">
                <FormField label="Nome do plano"><Input required maxLength={80} placeholder="Ex.: Básico" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></FormField>
                <FormField label="Descrição"><textarea className="ds-field" rows={3} maxLength={500} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></FormField>
                <div className="pa-section-intro"><h3>Preços por periodicidade</h3><p>Informe o valor total de cada período. Em branco significa preço ainda não definido.</p></div>
                <div className="pa-plan-price-fields">{billingCycles.map(cycle => <FormField key={cycle.id} label={`${cycle.label} (R$)`}><Input type="number" min="0" max="1000000" step="0.01" placeholder="Não definido" value={prices[cycle.id]} onChange={event => setPrices(previous => ({ ...previous, [cycle.id]: event.target.value }))} /></FormField>)}</div>
                <p className="pa-muted">Os preços preenchem o valor ao escolher plano e periodicidade na empresa. Contratos existentes mantêm o valor combinado.</p>
                <div className="pa-section-intro"><h3>Recursos incluídos</h3><p>Marque as seções disponíveis neste plano. Os cargos da equipe continuam limitando o acesso de cada usuário.</p></div>
                <div className="pa-actions"><Button variant="outline" onClick={() => setForm({ ...form, modules: Object.fromEntries(catalog.map(module => [module.id, true])) })}>Marcar todos</Button><Button variant="ghost" onClick={() => setForm({ ...form, modules: Object.fromEntries(catalog.map(module => [module.id, false])) })}>Desmarcar todos</Button></div>
                <div className="pa-module-list">{catalog.map(module => <label className="pa-module-check" key={module.id}><input type="checkbox" checked={Boolean(form.modules[module.id])} onChange={event => setForm({ ...form, modules: { ...form.modules, [module.id]: event.target.checked } })} /><span>{module.name}</span></label>)}</div>
                <p className="pa-muted">{plan ? `Ao salvar, os recursos serão atualizados em ${count} empresa(s). Exceções individuais serão mantidas.` : 'Depois de criar, vincule este plano na configuração de cada empresa.'}</p>
                {error && <div className="pa-error" role="alert">{error}</div>}
            </fieldset>
            <footer className="pa-drawer-footer"><Button variant="outline" disabled={busy} onClick={onClose}>Cancelar</Button><Button type="submit" busy={busy}>Salvar plano</Button></footer>
        </form>
    </Drawer>;
}

export default function PlatformPlans({ plans, companies, onEdit }) {
    const [cycle, setCycle] = useState('monthly');
    return <>
        <div className="pa-plan-toolbar"><Tabs label="Periodicidade dos planos" items={billingCycles.map(item => ({ value: item.id, label: item.label }))} value={cycle} onChange={setCycle} /><Button onClick={() => onEdit(null)}><Plus size={18} />Novo plano</Button></div>
        {plans.length ? <div className="pa-plan-grid">{plans.map(plan => {
            const price = planPrice(plan, cycle);
            const companyCount = companies.filter(company => company.plan_id === plan.id).length;
            return <section className="pa-card pa-plan-card" key={plan.id}>
                <div className="pa-card-header"><div className="pa-plan-identity"><span className="pa-plan-icon"><Layers size={20} /></span><div><h2>{plan.name}</h2>{plan.description && <p>{plan.description}</p>}</div></div><Button variant="outline" aria-label={`Editar ${plan.name}`} onClick={() => onEdit(plan)}><Pencil size={16} />Editar</Button></div>
                <div className="pa-plan-price"><span>{billingCycle(cycle).label}</span><div><strong>{price === null ? 'Preço não definido' : money(price)}</strong>{price !== null && <small>{billingCycle(cycle).suffix}</small>}</div><p>{price === null ? 'Defina o valor em Editar plano.' : `Valor total para ${billingCycle(cycle).months === 1 ? '1 mês' : `${billingCycle(cycle).months} meses`}.`}</p></div>
                <footer className="pa-plan-meta"><span>{catalog.filter(module => plan.modules[module.id]).length} de {catalog.length} recursos</span><span>{companyCount} {companyCount === 1 ? 'empresa' : 'empresas'}</span></footer>
            </section>;
        })}</div> : <section className="pa-card"><EmptyState title="Crie seu primeiro plano" description="Defina os preços e recursos de cada plano. Depois, escolha o plano de cada empresa." /></section>}
    </>;
}
