// Fluxo de custo da madeira: do mato até a madeira serrada (cálculo puro, sem dados inventados).
// Etapas: compra do mato / tora posta -> transporte (diesel do caminhão, ida e volta) -> empreiteiro
// -> diesel das máquinas no mato -> descarga na serraria -> custos fixos do mês (funcionários, energia...)
// -> rendimento (serrada, cavaco, pó) -> custo por m³ de produto e preço sugerido.

const n = v => { const x = Number(v); return Number.isFinite(x) && x > 0 ? x : 0; };
const r2 = v => Math.round((Number(v) || 0) * 100) / 100;

/**
 * @param {object} p
 * @param {'PROPRIO'|'TERCEIRO'} p.origem   PROPRIO = mato nosso (compra + empreiteiro + transporte nosso);
 *                                           TERCEIRO = empreiteiro com mato dele entrega a tora na serraria (R$/m³ posto)
 * @param {number} p.volumeTora              m³ de tora do lote/mês
 * PROPRIO: valorMatoTotal (R$ pago pelo mato) ou valorMatoM3; empreiteiroM3; distanciaKm (só ida); kmPorLitro;
 *          m3PorViagem; precoDiesel; litrosMaquinasPorM3
 * TERCEIRO: precoToraPostaM3
 * Ambos: descargaM3, outrosM3, fixosMes {funcionarios, energia, outros}, volumeToraMes (para ratear os fixos),
 *        rendSerrada, rendCavaco, rendPo (% de m³ de produto por m³ de tora), precoCavacoM3, precoPoM3, margem (%)
 */
export function calcularCustoMadeira(p) {
    const vol = n(p.volumeTora);
    const etapas = [];
    const add = (id, rotulo, total) => etapas.push({ id, rotulo, total: r2(total), porM3: vol ? r2(total / vol) : 0 });

    let viagens = 0, litrosCaminhao = 0;
    if (p.origem === 'TERCEIRO') {
        add('tora_posta', 'Tora posta na serraria (empreiteiro com mato dele)', n(p.precoToraPostaM3) * vol);
    } else {
        const matoTotal = n(p.valorMatoTotal) || n(p.valorMatoM3) * vol;
        add('mato', 'Compra do mato', matoTotal);
        add('empreiteiro', 'Empreiteiro (corte e carregamento)', n(p.empreiteiroM3) * vol);
        if (n(p.m3PorViagem) && n(p.kmPorLitro)) {
            viagens = Math.ceil(vol / n(p.m3PorViagem));
            litrosCaminhao = (viagens * n(p.distanciaKm) * 2) / n(p.kmPorLitro);
        }
        add('transporte', 'Diesel do caminhão (serraria ↔ mato, ida e volta)', litrosCaminhao * n(p.precoDiesel));
        add('maquinas', 'Diesel das máquinas no mato', n(p.litrosMaquinasPorM3) * vol * n(p.precoDiesel));
    }
    add('descarga', 'Descarga na serraria', n(p.descargaM3) * vol);
    if (n(p.outrosM3)) add('outros', 'Outros custos por m³', n(p.outrosM3) * vol);

    const custoToraPosta = etapas.reduce((t, e) => t + e.total, 0);
    const fixos = p.fixosMes || {};
    const fixosMes = n(fixos.funcionarios) + n(fixos.energia) + n(fixos.outros);
    const volMes = n(p.volumeToraMes) || vol;
    const fixosRateados = volMes ? fixosMes * (vol / volMes) : 0;
    const custoTotal = custoToraPosta + fixosRateados;

    const m3Serrada = vol * n(p.rendSerrada) / 100;
    const m3Cavaco = vol * n(p.rendCavaco) / 100;
    const m3Po = vol * n(p.rendPo) / 100;
    const m3Produtos = m3Serrada + m3Cavaco + m3Po;
    const receitaSub = m3Cavaco * n(p.precoCavacoM3) + m3Po * n(p.precoPoM3);
    const margem = n(p.margem) / 100;

    // (a) rateio por volume: mesmo custo por m³ para tudo que sai da tora
    const custoM3Produto = m3Produtos ? custoTotal / m3Produtos : 0;
    // (b) madeira serrada carrega o custo, abatendo o que entra com cavaco e pó
    const custoM3SerradaLiquido = m3Serrada ? (custoTotal - receitaSub) / m3Serrada : 0;

    return {
        etapas,
        viagens, litrosCaminhao: r2(litrosCaminhao),
        custoToraPosta: r2(custoToraPosta), custoToraPostaM3: vol ? r2(custoToraPosta / vol) : 0,
        fixosMes: r2(fixosMes), fixosRateados: r2(fixosRateados), fixosPorM3Tora: volMes ? r2(fixosMes / volMes) : 0,
        custoTotal: r2(custoTotal), custoTotalPorM3Tora: vol ? r2(custoTotal / vol) : 0,
        m3Serrada: r2(m3Serrada), m3Cavaco: r2(m3Cavaco), m3Po: r2(m3Po),
        receitaSub: r2(receitaSub),
        custoM3Produto: r2(custoM3Produto),
        custoM3SerradaLiquido: r2(custoM3SerradaLiquido),
        precoSugeridoSerrada: r2(custoM3SerradaLiquido * (1 + margem)),
        precoSugeridoPorVolume: r2(custoM3Produto * (1 + margem)),
        rendimentoTotal: r2(n(p.rendSerrada) + n(p.rendCavaco) + n(p.rendPo))
    };
}
