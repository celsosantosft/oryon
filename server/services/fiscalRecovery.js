// Only documented validation errors can open a correction. The SDK also
// throws RejectError for duplicates, outages and pending responses.
const nfeGuidance = new Map([
    ['215', 'Confira o leiaute XML com o suporte.'],
    ['610', 'Confira a soma dos itens e o total da nota.'],
    ['629', 'Confira a quantidade e o valor unitário do item.'],
    ['732', 'Revise o CFOP interestadual e a UF de destino.'],
    ['733', 'Revise o CFOP interno e a UF de destino.'],
    ['778', 'Confira o NCM do item indicado com a contabilidade.']
]);
const nfseGuidance = new Map([
    ['E0037', 'Confira o município emissor e a disponibilidade do convênio.'],
    ['E0039', 'Confira a habilitação do município para esta competência.'],
    ['E0312', 'Confira o código do serviço e sua vigência para o município.'],
    ['E0540', 'Confira a tributação do serviço com a contabilidade.']
]);
const clean = value => String(value || '').replace(/[\x00-\x1f]/g, ' ').trim().slice(0, 300);
const pending = 'Consulte a mesma nota antes de qualquer nova emissão.';

function transmissionFailure(error, row, protocol) {
    const review = message => ({ status: 'review', message: message + ' ' + pending });
    if (row.type === 'nfe' && error.name === 'SefazRejectError' && /^\d{3,4}$/.test(error.cStat)) {
        const code = error.cStat;
        const reason = clean(error.xMotivo);
        const official = `SEFAZ ${code} — ${reason}`;
        if (['204','539'].includes(code)) return review(official + ' Possível duplicidade. Confira a chave e a numeração.');
        if (['103','104','105','106'].includes(code)) return review(official + ' Processamento ainda sem confirmação.');
        if (['108','109'].includes(code)) return review(official + ' Aguarde a normalização do serviço.');
        if (nfeGuidance.has(code) && reason && protocol?.includes(`<chNFe>${row.access_key}</chNFe>`) &&
            protocol.includes(`<tpAmb>${row.environment === 'producao' ? 1 : 2}</tpAmb>`) &&
            protocol.includes(`<cStat>${code}</cStat>`) && !protocol.includes('<nProt>')) {
            return { status: 'rejected', message: official + ' ' + nfeGuidance.get(code) };
        }
        return review(official);
    }
    if (row.type === 'nfse' && error.name === 'NFSeRejectError' && Array.isArray(error.erros)) {
        // The SDK can include the entire HTTP body as an unstructured error.
        const errors = error.erros.filter(item => /^E\d{4}$/.test(item?.codigo) && clean(item.descricao));
        const official = errors.slice(0, 5).map(item => `${item.codigo} — ${clean(item.descricao)}`).join(' · ');
        if (errors.length && errors.length === error.erros.length && [400,422].includes(error.statusCode) &&
            errors.every(item => nfseGuidance.has(item.codigo))) {
            return { status: 'rejected', message: official + ' ' + nfseGuidance.get(errors[0].codigo) };
        }
        if (official) return review(official);
    }
    return review('Envio sem confirmação de autorização.');
}

function correctionForm(row) {
    const draft = JSON.parse(row.draft_json);
    const { nome, cpf, cnpj, endereco } = draft.recipient;
    const form = { type: row.type, orderId: row.order_id || '', description: draft.description,
        recipient: { nome, document: cpf || cnpj, endereco } };
    if (row.type === 'nfse') return { ...form, service: draft.service };
    return { ...form, payment: draft.payment, presence: draft.presence,
        items: draft.items.map(({ codigo, descricao, ncm, cfop, unidade, quantidade, valorUnitario, icms, pis, cofins }) =>
            ({ codigo, descricao, ncm, cfop, unidade, quantidade, valorUnitario,
                origem: icms.origem, csosn: icms.csosn, pisCst: pis.cst, cofinsCst: cofins.cst })) };
}

module.exports = { transmissionFailure, correctionForm };
