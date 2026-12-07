// Fase 3 do ciclo do mato: producao e venda atribuidas a cada mato e fechamento (lucro estimado).
// A tora dos matos se mistura no patio, entao a producao e uma ESTIMATIVA:
//  - dias do Controle de Producao com "Mato da tora serrada" informado -> vai direto para o mato;
//  - dias sem mato informado -> rateio proporcional a tora recebida de cada mato no mesmo mes.
// Preco de venda = media real dos romaneios (R$ da madeira / m³ vendido) no periodo do mato.

const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = v => Math.round(v * 100) / 100;
export const normMato = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const mes = d => String(d || '').slice(0, 7);

export function chaveCubagem(item) {
    const classe = String(item.classe || item.qualidade || '').replace(/\D/g, '') || '0';
    return `${classe}|${Number(item.espessura ?? item.esp ?? 0).toFixed(1)}|${Number(item.largura ?? item.larg ?? 0).toFixed(1)}|${Number(item.comprimento ?? item.compV ?? 0).toFixed(2)}`;
}

// volume produzido no dia = saldo atual + vendido no dia - estoque inicial (por cubagem)
export function producaoDoDia(rel, vendidosPorData) {
    const mapa = new Map();
    const pegar = k => { if (!mapa.has(k)) mapa.set(k, { ini: 0, atual: 0, vend: 0 }); return mapa.get(k); };
    (Array.isArray(rel.estoqueInicialDia) ? rel.estoqueInicialDia : []).forEach(it => { pegar(chaveCubagem(it)).ini += n(it.volume); });
    (Array.isArray(rel.itens) ? rel.itens : []).forEach(it => { pegar(chaveCubagem(it)).atual += n(it.volume); });
    (vendidosPorData.get(rel.data) || []).forEach(p => { pegar(chaveCubagem(p)).vend += n(p.m3VendaTotal); });
    let total = 0;
    mapa.forEach(l => { total += Math.max(0, l.atual + l.vend - l.ini); });
    return total;
}

export function vendidosDoPatioPorData(romaneios = []) {
    const m = new Map();
    romaneios.forEach(rom => {
        const d = rom.logistica?.dataCarregamento || rom.data || '';
        (rom.pacotes || []).filter(p => p.origemPatio).forEach(p => {
            if (!m.has(d)) m.set(d, []);
            m.get(d).push(p);
        });
    });
    return m;
}

/** Dias de producao: [{data, volume, matos:[nomes]}] a partir dos relatorios do patio (1 por dia, o mais recente). */
export function diasDeProducao(relatorios = [], romaneios = []) {
    const vendidos = vendidosDoPatioPorData(romaneios);
    const porDia = new Map();
    relatorios.forEach(rel => {
        if (!rel.data) return;
        const atual = porDia.get(rel.data);
        if (!atual || String(rel.atualizadoEm || '') > String(atual.atualizadoEm || '')) porDia.set(rel.data, rel);
    });
    return [...porDia.values()].map(rel => ({
        data: rel.data,
        volume: producaoDoDia(rel, vendidos),
        matos: String(rel.matoSerrado || '').split(/\s*[\/+,;]\s*/).map(s => s.trim()).filter(Boolean)
    }));
}

/**
 * Producao atribuida por mato.
 * entradas: cargas com {data, volume, mato}; dias: saida de diasDeProducao.
 * Retorna Map(chaveMato -> {direto, rateado, porMes: Map(YYYY-MM -> {tora, direto, rateado})}) e o volume sem destino.
 */
export function producaoPorMato({ entradas = [], dias = [] }) {
    const res = new Map();
    const pegar = k => { if (!res.has(k)) res.set(k, { direto: 0, rateado: 0, tora: 0, porMes: new Map() }); return res.get(k); };
    const pegarMes = (o, m) => { if (!o.porMes.has(m)) o.porMes.set(m, { tora: 0, direto: 0, rateado: 0 }); return o.porMes.get(m); };
    const toraMes = new Map(); // mes -> Map(chave -> m3)
    entradas.forEach(e => {
        const k = normMato(e.mato || e.mapaMatoNome);
        if (!k || !e.data) return;
        const o = pegar(k); o.tora += n(e.volume); pegarMes(o, mes(e.data)).tora += n(e.volume);
        if (!toraMes.has(mes(e.data))) toraMes.set(mes(e.data), new Map());
        const tm = toraMes.get(mes(e.data)); tm.set(k, (tm.get(k) || 0) + n(e.volume));
    });
    const achar = nome => {
        const k = normMato(nome);
        if (res.has(k)) return k;
        return [...res.keys()].find(c => c.includes(k) || k.includes(c)) || k;
    };
    let semDestino = 0;
    dias.forEach(d => {
        if (!(d.volume > 0)) return;
        const m = mes(d.data);
        if (d.matos.length) {
            d.matos.forEach(nome => { const o = pegar(achar(nome)); o.direto += d.volume / d.matos.length; pegarMes(o, m).direto += d.volume / d.matos.length; });
            return;
        }
        const tm = toraMes.get(m);
        const total = tm ? [...tm.values()].reduce((s, v) => s + v, 0) : 0;
        if (!total) { semDestino += d.volume; return; }
        tm.forEach((v, k) => { const o = pegar(k); const parte = d.volume * v / total; o.rateado += parte; pegarMes(o, m).rateado += parte; });
    });
    return { porMato: res, semDestino };
}

/** Preco medio real da madeira vendida (R$/m³) nos romaneios entre inicio e fim (YYYY-MM-DD). */
export function precoMedioVenda(romaneios = [], inicio = '', fim = '9999-12-31') {
    let valor = 0, m3 = 0, qtd = 0;
    romaneios.forEach(rom => {
        if (/CANCEL/i.test(String(rom.status || ''))) return;
        const d = String(rom.logistica?.dataCarregamento || rom.data || '').slice(0, 10);
        if (!d || (inicio && d < inicio) || d > fim) return;
        let usou = false;
        (rom.pacotes || []).forEach(p => {
            const v = n(p.valorTotalWood), q = n(p.m3VendaExato ?? p.m3VendaTotal);
            if (v > 0 && q > 0) { valor += v; m3 += q; usou = true; }
        });
        if (usou) qtd++;
    });
    return { precoM3: m3 > 0 ? r2(valor / m3) : null, m3: r2(m3), valor: r2(valor), romaneios: qtd };
}

/**
 * Fechamento do mato. custo = saida de custoRealMato. cfg (do Fluxo de custo): rendCavaco, rendPo (% da tora),
 * precoCavacoM3, precoPoM3, funcionarios, energia, outrosFixos, volumeToraMes.
 */
export function fechamentoMato({ custo, toraM3 = 0, serradaM3 = 0, precoM3 = null, cfg = {}, alqueires = null, finalizado = true }) {
    const tora = n(toraM3);
    // mato em andamento: so a parte da compra ja extraida (extraido / estimado); finalizado: compra inteira
    const estimado = n(custo?.volumeEstimado);
    const compra = n(custo?.compra);
    const compraApropriada = !finalizado && estimado > 0 ? compra * Math.min(1, tora / estimado) : compra;
    const custoMato = n(custo?.total) - compra + compraApropriada;
    const fixosMes = n(cfg.funcionarios) + n(cfg.energia) + n(cfg.outrosFixos);
    const fixosM3 = n(cfg.volumeToraMes) > 0 ? fixosMes / n(cfg.volumeToraMes) : 0;
    const fixos = fixosM3 * tora;
    const cavacoM3 = tora * n(cfg.rendCavaco) / 100;
    const poM3 = tora * n(cfg.rendPo) / 100;
    const receitaSerrada = precoM3 ? n(serradaM3) * precoM3 : 0;
    const receitaCavaco = cavacoM3 * n(cfg.precoCavacoM3);
    const receitaPo = poM3 * n(cfg.precoPoM3);
    const receita = receitaSerrada + receitaCavaco + receitaPo;
    const custoTotal = custoMato + fixos;
    const lucro = receita - custoTotal;
    const faltando = [];
    if (!precoM3) faltando.push('romaneios com preço no período (preço médio de venda)');
    if (!fixosM3) faltando.push('custos fixos do mês e m³ serrados no mês (Fluxo de custo)');
    if (!n(cfg.rendCavaco) && !n(cfg.rendPo)) faltando.push('rendimento de cavaco/pó (Fluxo de custo)');
    const alq = n(alqueires);
    return {
        toraM3: r2(tora), serradaM3: r2(serradaM3), aproveitamento: tora > 0 && serradaM3 > 0 ? r2(serradaM3 / tora * 100) : null,
        cavacoM3: r2(cavacoM3), poM3: r2(poM3), precoM3,
        receitaSerrada: r2(receitaSerrada), receitaCavaco: r2(receitaCavaco), receitaPo: r2(receitaPo), receita: r2(receita),
        compraApropriada: r2(compraApropriada), custoMato: r2(custoMato), fixos: r2(fixos), fixosM3: r2(fixosM3), custoTotal: r2(custoTotal), lucro: r2(lucro),
        margem: receita > 0 ? r2(lucro / receita * 100) : null,
        lucroM3Tora: tora > 0 ? r2(lucro / tora) : null,
        toraPorAlqueire: alq > 0 ? r2(tora / alq) : null,
        serradaPorAlqueire: alq > 0 ? r2(n(serradaM3) / alq) : null,
        lucroPorAlqueire: alq > 0 ? r2(lucro / alq) : null,
        faltando
    };
}
