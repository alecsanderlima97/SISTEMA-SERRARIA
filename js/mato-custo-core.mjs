// Custo real de um mato a partir das cargas conferidas (Fase 2 do ciclo do mato).
// So usa dados registrados: compra do mato (contrato), empreiteiro e descarga das cargas,
// e frete estimado pela distancia x custo/km cadastrados no mato. Nada e inventado:
// o que nao foi informado entra como zero e fica sinalizado em "faltando".
import { parcelasContrato } from './mato-geo-core.mjs?v=1';

const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = v => Math.round(v * 100) / 100;

export function custoRealMato({ mato = {}, entradas = [], hoje = new Date() } = {}) {
    const hojeISO = (hoje instanceof Date ? hoje : new Date(hoje)).toISOString().slice(0, 10);
    const cargas = entradas.length;
    const volume = entradas.reduce((s, e) => s + n(e.volume), 0);
    const faltando = [];

    // empreiteiro: valor lancado na carga; se a carga nao tiver valor, usa o R$/m3 do contrato do mato
    let empreiteiro = 0;
    let empreiteiroEstimado = 0;
    entradas.forEach(e => {
        const real = n(e.totalEmpreiteiro);
        if (real > 0) empreiteiro += real;
        else if (n(mato.valorEmpreiteiroM3) > 0) empreiteiroEstimado += n(e.volume) * n(mato.valorEmpreiteiroM3);
    });

    const descarga = entradas.reduce((s, e) => s + n(e.totalDescarga), 0);

    // frete por carga = km x custo/km (o custo/km cadastrado ja inclui ida e volta)
    const km = n(mato.distanciaKm);
    const custoKm = n(mato.custoKm);
    const fretePorCarga = km > 0 && custoKm > 0 ? km * custoKm : 0;
    const frete = fretePorCarga * cargas;
    if (cargas && !fretePorCarga) faltando.push('distância e custo por km do mato (frete)');

    const compra = n(mato.precoMato);
    if (!compra) faltando.push('preço do mato no contrato');

    const variavel = empreiteiro + empreiteiroEstimado + frete + descarga;
    const total = compra + variavel;
    const estimado = n(mato.volumeEstimado);
    if (!estimado) faltando.push('volume estimado do mato');

    // projecao ao fim do mato: compra diluida no volume estimado + custo variavel medio por m3
    const variavelM3 = volume > 0 ? variavel / volume : 0;
    const projecaoM3 = estimado > 0 && volume > 0 ? compra / estimado + variavelM3 : null;

    const pagas = new Set((Array.isArray(mato.parcelasPagas) ? mato.parcelasPagas : []).map(Number));
    const parcelas = parcelasContrato({ valor: compra, parcelas: mato.parcelas || 1, primeiroVencimento: mato.primeiroVencimento, intervaloDias: mato.intervaloDias || 30 })
        .map(p => ({ ...p, paga: pagas.has(p.numero), vencida: !pagas.has(p.numero) && p.vencimento < hojeISO }));
    const pago = parcelas.filter(p => p.paga).reduce((s, p) => s + p.valor, 0);

    return {
        cargas,
        volume: r2(volume),
        compra: r2(compra),
        empreiteiro: r2(empreiteiro),
        empreiteiroEstimado: r2(empreiteiroEstimado),
        frete: r2(frete),
        fretePorCarga: r2(fretePorCarga),
        descarga: r2(descarga),
        total: r2(total),
        custoM3Atual: volume > 0 ? r2(total / volume) : null,
        variavelM3: r2(variavelM3),
        projecaoM3: projecaoM3 === null ? null : r2(projecaoM3),
        volumeEstimado: estimado,
        saldoM3: estimado > 0 ? r2(Math.max(0, estimado - volume)) : null,
        pctExtraido: estimado > 0 ? r2(Math.min(100, (volume / estimado) * 100)) : null,
        parcelas,
        pago: r2(pago),
        aPagar: r2(Math.max(0, compra - pago)),
        vencidas: parcelas.filter(p => p.vencida).length,
        faltando
    };
}

/** Numeros das parcelas pagas: marcadas no mato + pagas no Financeiro (lancamentos gerados pelo mato). */
export function parcelasPagasMato(mato = {}, lancamentos = []) {
    const pagas = new Set((Array.isArray(mato.parcelasPagas) ? mato.parcelasPagas : []).map(Number));
    const lancadas = new Set();
    lancamentos.forEach(l => {
        if (l.origem !== 'MAPA_MATO_PARCELA' || String(l.matoId) !== String(mato.id)) return;
        lancadas.add(Number(l.parcelaNumero));
        if (l.pago) pagas.add(Number(l.parcelaNumero)); else pagas.delete(Number(l.parcelaNumero));
    });
    return { pagas: [...pagas].sort((a, b) => a - b), lancadas: [...lancadas].sort((a, b) => a - b) };
}

/** Avisos do mato: prazo de corte e parcelas vencidas / vencendo em ate `dias` dias. */
export function avisosMato(mato = {}, hoje = new Date(), dias = 7) {
    const avisos = [];
    const finalizado = /FINALIZ|ENCERR|CONCLU/i.test(String(mato.status || ''));
    if (mato.prazoCorte && !finalizado) {
        const d = Math.ceil((new Date(`${mato.prazoCorte}T23:59:59`) - hoje) / 86400000);
        if (d < 0) avisos.push({ tipo: 'vencido', texto: `Prazo de corte vencido há ${-d} dia(s)` });
        else if (d <= 30) avisos.push({ tipo: 'alerta', texto: `Prazo de corte acaba em ${d} dia(s)` });
    }
    const c = custoRealMato({ mato, entradas: [], hoje });
    const hojeISO = (hoje instanceof Date ? hoje : new Date(hoje)).toISOString().slice(0, 10);
    const limite = new Date((hoje instanceof Date ? hoje : new Date(hoje)).getTime() + dias * 86400000).toISOString().slice(0, 10);
    c.parcelas.filter(p => !p.paga).forEach(p => {
        if (p.vencimento < hojeISO) avisos.push({ tipo: 'vencido', texto: `Parcela ${p.numero} vencida (${p.vencimento.split('-').reverse().join('/')}) · R$ ${p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` });
        else if (p.vencimento <= limite) avisos.push({ tipo: 'alerta', texto: `Parcela ${p.numero} vence ${p.vencimento.split('-').reverse().join('/')} · R$ ${p.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` });
    });
    return avisos;
}
