const getSwal = async () => (await import('./swal.jsx')).default;

const escapeAlertHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const pluralize = (quantity, singular, plural) => `${quantity} ${quantity === 1 ? singular : plural}`;

const formatSurplus = (parts = []) => parts.map((item) => (
    `${escapeAlertHtml(item.tamanho)}: ${item.front} frente${item.front === 1 ? '' : 's'}, `
    + `${item.back} costa${item.back === 1 ? '' : 's'}, `
    + `${item.sleeve} manga${item.sleeve === 1 ? '' : 's'}`
)).join(' · ');

const formatPlanCard = (strategy, title, description, plan, recommended = false) => {
    const metrics = plan?.metrics || {};
    const surplus = formatSurplus(plan?.surplusParts);
    return `
        <label style="display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 11px; align-items: start; border: 1px solid ${recommended ? 'var(--dark-active, var(--brand-soft, #93c5fd))' : 'var(--dark-border, #cbd5e1)'}; background: ${recommended ? 'var(--dark-active, var(--brand-soft, #eff6ff))' : 'var(--dark-subtle, #f8fafc)'}; padding: 14px; border-radius: 8px; text-align: left; cursor: pointer;">
            <input type="radio" name="cutting-plan" value="${strategy}" ${recommended ? 'checked' : ''} style="width: 18px; height: 18px; margin-top: 2px; accent-color: var(--dark-link, var(--brand-link, #2563eb));" />
            <span>
                <strong style="display: block; color: var(--dark-ink, #0f172a); margin-bottom: 3px;">${escapeAlertHtml(title)}${recommended ? ' · Recomendado' : ''}</strong>
                <small style="display: block; color: var(--dark-muted, #64748b); margin-bottom: 7px; line-height: 1.4;">${escapeAlertHtml(description)}</small>
                <span style="display: block; color: var(--dark-ink, #334155); line-height: 1.55;">
                    ${pluralize(metrics.spreadCount || 0, 'enfesto', 'enfestos')} ·
                    ${pluralize(metrics.totalLayers || 0, 'folha somada', 'folhas somadas')} ·
                    ${Number(metrics.fabricMeters || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m ·
                    ${pluralize(metrics.looseCutPieces || 0, 'componente em retalho', 'componentes em retalho')} ·
                    ${pluralize(metrics.surplusPieces || 0, 'componente excedente', 'componentes excedentes')}
                </span>
                ${surplus ? `<small style="display: block; color: var(--dark-amber, #92400e); margin-top: 7px; line-height: 1.45;">Sobras: ${surplus}</small>` : ''}
            </span>
        </label>
    `;
};

export const buildCuttingPlanChoiceHtml = ({ economy, balanced, fewerSpreads, noTransform }) => `
    <div style="display: grid; gap: 10px; max-height: min(62dvh, 560px); margin-top: 8px; padding-right: 2px; overflow-y: auto; overscroll-behavior: contain;">
        ${formatPlanCard('economy', 'Economizar malha', 'Prioriza menor sobra e usa retalhos para quantidades pequenas.', economy)}
        ${formatPlanCard('balanced', 'Equilibrado', 'Reduz enfestos e folhas quando o impacto de malha e a sobra permanecem controlados.', balanced, true)}
        ${formatPlanCard('fewer-spreads', 'Reduzir trabalho', 'Prioriza menos enfestos e menos folhas, usando mais repetições de moldes quando couber.', fewerSpreads)}
        ${formatPlanCard('noTransform', 'Enfesto sem transformação', 'Mantém frentes e costas separadas, sem converter nenhuma peça.', noTransform)}
    </div>
`;

export const normalizeCuttingLayerCounts = (values) => {
    const normalized = (values || []).map((value) => Number(value));
    return normalized.every((value) => (
        Number.isSafeInteger(value) && value >= 1
    )) ? normalized : null;
};

export const buildCuttingLayersEditorHtml = (plan) => `
    <div style="display: grid; gap: 10px; max-height: min(52dvh, 440px); margin-top: 8px; padding-right: 2px; overflow-y: auto; overscroll-behavior: contain; text-align: left;">
        <p style="margin: 0 0 2px; color: var(--dark-muted, #475569); font-size: 0.875rem; line-height: 1.45;">
            Ajuste livremente as folhas de cada enfesto. Informe qualquer número inteiro positivo compatível com sua operação.
        </p>
        ${(plan?.spreads || []).map((spread, index) => `
            <label style="display: grid; grid-template-columns: minmax(0, 1fr) 92px; align-items: center; gap: 12px; border: 1px solid var(--dark-border, #cbd5e1); border-radius: 8px; padding: 11px 12px; background: var(--dark-subtle, #f8fafc);">
                <span>
                    <strong style="display: block; color: var(--dark-ink, #0f172a);">Enfesto ${index + 1}</strong>
                    <small style="display: block; margin-top: 2px; color: var(--dark-muted, #64748b);">${escapeAlertHtml((spread.sizes || []).join(' · ') || 'Grade selecionada')}</small>
                </span>
                <span style="position: relative;">
                    <input
                        class="cutting-layer-input"
                        type="number"
                        inputmode="numeric"
                        min="1"
                        step="1"
                        value="${spread.layers}"
                        aria-label="Folhas do enfesto ${index + 1}"
                        style="box-sizing: border-box; width: 100%; min-height: 44px; border: 1px solid #94a3b8; border-radius: 7px; padding: 8px 34px 8px 10px; font-size: 16px; font-weight: 800; color: var(--dark-ink, #0f172a); background: var(--dark-surface, white);"
                    />
                    <small style="position: absolute; right: 8px; top: 50%; transform: translateY(-50%); color: var(--dark-muted, #64748b); pointer-events: none;">fls.</small>
                </span>
            </label>
        `).join('')}
    </div>
`;

export const chooseCuttingPlanAlert = async (plans) => {
    const Swal = await getSwal();
    const result = await Swal.fire({
        title: 'Como deseja preparar o corte?',
        html: buildCuttingPlanChoiceHtml(plans),
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        cancelButtonColor: '#94A3B8',
        confirmButtonText: 'Usar proposta selecionada',
        cancelButtonText: 'Cancelar',
        focusConfirm: true,
        preConfirm: () => {
            const selected = Swal.getPopup().querySelector('input[name="cutting-plan"]:checked');
            if (!selected) {
                Swal.showValidationMessage('Selecione uma das quatro propostas.');
                return false;
            }
            return selected.value;
        }
    });

    return result.isConfirmed ? result.value : null;
};

export const chooseCuttingLayersAlert = async (plan) => {
    if (!plan?.spreads?.length) return [];

    const Swal = await getSwal();
    const result = await Swal.fire({
        title: 'Quantas folhas em cada enfesto?',
        html: buildCuttingLayersEditorHtml(plan),
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        cancelButtonColor: '#94A3B8',
        confirmButtonText: 'Recalcular e gerar PDF',
        cancelButtonText: 'Cancelar',
        focusConfirm: false,
        preConfirm: () => {
            const values = Array.from(Swal.getPopup().querySelectorAll('.cutting-layer-input'))
                .map((input) => input.value);
            const layerCounts = normalizeCuttingLayerCounts(values);
            if (!layerCounts) {
                Swal.showValidationMessage('Informe números inteiros a partir de 1 folha.');
                return false;
            }
            return layerCounts;
        }
    });

    return result.isConfirmed ? result.value : null;
};

// Toast Verde para "Adicionado com Sucesso"
export const showToastSuccess = async (title = 'Adicionado com sucesso!') => {
    const Swal = await getSwal();
    Swal.fire({
        toast: true,
        position: 'top',
        icon: 'success',
        title: title,
        showConfirmButton: false,
        timer: 1500,
        background: '#10B981', // Verde
        color: '#ffffff',
        iconColor: '#ffffff'
    });
};

// Toast Azul para "Alteração Salva"
export const showToastEdit = async (title = 'Alteração salva!') => {
    const Swal = await getSwal();
    Swal.fire({
        toast: true,
        position: 'top',
        icon: 'success',
        title: title,
        showConfirmButton: false,
        timer: 1500,
        background: 'var(--brand, #2563EB)', // Azul
        color: '#ffffff',
        iconColor: '#ffffff'
    });
};

// Alerta de Envio de Lista Nominal
export const confirmSubmitListAlert = async (quantidade) => {
    const Swal = await getSwal();
    return await Swal.fire({
        title: 'Confirmar e Enviar?',
        html: `
            <div style="font-size: 0.95rem; color: var(--dark-ink, #334155); text-align: left; margin-top: 10px;">
                <div style="background-color: var(--dark-active, var(--brand-soft, #EFF6FF)); border: 1px solid var(--dark-active, var(--brand-border, #BFDBFE)); padding: 16px; border-radius: 8px; margin-bottom: 20px;">
                    <strong style="color: var(--dark-link, var(--brand-link, #1E40AF)); display: block; margin-bottom: 8px; font-size: 1rem;">Termo de Responsabilidade</strong>
                    <span style="color: var(--dark-link, var(--brand-link, #1E40AF)); font-size: 0.85rem; line-height: 1.5; display: block;">
                        Revisei e aprovo todos os nomes, números e tamanhos adicionados. Estou ciente de que a confecção copiará exatamente o que digitei, isentando-a de responsabilidade por erros de ortografia.
                    </span>
                </div>
                <p style="margin: 0; text-align: center;">Serão enviadas <strong>${quantidade} camisa(s)</strong>.<br/>Após o envio, a lista será bloqueada.</p>
            </div>
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        cancelButtonColor: '#94A3B8',
        confirmButtonText: 'Aceitar Termo e Enviar',
        cancelButtonText: 'Revisar Novamente'
    });
};

// Alerta de Envio de Grade Fechada
export const confirmBulkSubmitAlert = async (quantidade) => {
    const Swal = await getSwal();
    return await Swal.fire({
        title: 'Confirmar Grade Final?',
        html: `
            <div style="font-size: 0.95rem; color: var(--dark-ink, #334155); text-align: left; margin-top: 10px;">
                <div style="background-color: var(--dark-active, var(--brand-soft, #EFF6FF)); border: 1px solid var(--dark-active, var(--brand-border, #BFDBFE)); padding: 16px; border-radius: 8px; margin-bottom: 20px;">
                    <strong style="color: var(--dark-link, var(--brand-link, #1E40AF)); display: block; margin-bottom: 8px; font-size: 1rem;">Termo de Responsabilidade</strong>
                    <span style="color: var(--dark-link, var(--brand-link, #1E40AF)); font-size: 0.85rem; line-height: 1.5; display: block;">
                        Confirmo as quantidades exatas. Assumo a responsabilidade pela grade escolhida e estou ciente de que não poderei alterá-la após o envio para a produção.
                    </span>
                </div>
                <p style="margin: 0; text-align: center;">Serão enviadas <strong>${quantidade} peças</strong> SEM nome.<br/>Deseja confirmar?</p>
            </div>
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#2563EB',
        cancelButtonColor: '#94A3B8',
        confirmButtonText: 'Aceitar Termo e Enviar',
        cancelButtonText: 'Revisar'
    });
};

// Alerta de Aprovação de Arte
export const confirmApproveArtAlert = async () => {
    const Swal = await getSwal();
    return await Swal.fire({
        title: 'Aprovação de Arte',
        html: `
            <div style="font-size: 0.95rem; color: var(--dark-ink, #334155); text-align: left; margin-top: 10px;">
                <div style="background-color: var(--dark-amber-bg, #FFFBEB); border: 1px solid var(--dark-amber-bg, #FDE68A); padding: 16px; border-radius: 8px; margin-bottom: 20px;">
                    <strong style="color: var(--dark-amber, #92400E); display: block; margin-bottom: 8px; font-size: 1rem;">Termo de Responsabilidade</strong>
                    <span style="color: var(--dark-amber, #92400E); font-size: 0.85rem; line-height: 1.5; display: block;">
                        Eu li, conferi e aprovo a arte apresentada. Estou ciente de que após esta confirmação não haverá alterações, assumindo responsabilidade total pelo layout que será produzido.
                    </span>
                </div>
                <p style="margin: 0; text-align: center;">Deseja assinar o termo e autorizar a produção?</p>
            </div>
        `,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#D97706',
        cancelButtonColor: '#94A3B8',
        confirmButtonText: 'Sim, Aprovar Arte',
        cancelButtonText: 'Cancelar'
    });
};
