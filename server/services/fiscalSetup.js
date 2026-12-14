function certificateStatus(row, now = Date.now()) {
    const expiresAt = row?.certificate_expires || null;
    const expires = Date.parse(expiresAt);
    if (!row?.certificate_encrypted) return { status: 'missing', expiresAt };
    if (!Number.isFinite(expires)) return { status: 'unknown', expiresAt: null };
    const daysRemaining = Math.ceil((expires - now) / 86400000);
    const status = expires <= now ? 'expired' : daysRemaining <= 30 ? 'expiring' : 'valid';
    return { status, expiresAt, daysRemaining, alertDays: [1, 7, 15, 30].find(days => daysRemaining > 0 && daysRemaining <= days) ?? null };
}

function documentRequirements(type, settings) {
    if (!settings) return ['Salve os dados fiscais da empresa.'];
    const issues = [];
    if (type === 'nfe') {
        if (!settings.inscricaoEstadual) issues.push('Informe a inscrição estadual.');
        if (settings.regimeTributario !== 1) issues.push('A emissão de NF-e disponível atende ao Simples Nacional (CRT 1).');
    } else {
        if (!settings.inscricaoMunicipal) issues.push('Informe a inscrição municipal.');
        if (settings.optanteSimplesNacional !== 3) issues.push('A emissão de NFS-e disponível atende a ME/EPP optante pelo Simples Nacional.');
    }
    return issues;
}

module.exports = { certificateStatus, documentRequirements };
