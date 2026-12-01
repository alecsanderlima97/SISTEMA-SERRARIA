export function statusConferenciaAposLeitura(statusAtual, leituraIncompleta) {
    if (statusAtual === 'pendente' || leituraIncompleta) return 'pendente';
    return 'conferido';
}

export function deveRestaurarImportadoSemAprovacao(item = {}) {
    const observacao = String(item.observacao || '');
    const tipo = String(item.tipo || '').toUpperCase();
    const importadoAutomaticamente = /IMPORTADO RAPIDO (?:DE|DA)\b/i.test(observacao);

    return importadoAutomaticamente
        && item.conferenciaStatus !== 'pendente'
        && !item.conferidoEm
        && !tipo.includes('COMPROVANTE');
}
