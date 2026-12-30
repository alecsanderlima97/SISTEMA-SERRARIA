// Relatório de custos da frota: quem mais consome insumos (diesel/lubrificante), quem mais tem
// manutenção e quem mais gasta com peças. Lê os dados já carregados pelo módulo de frotas.
import { hojeISO } from './data-local.js?v=1';

const RF = { periodo: '90', setor: 'TODOS', graficos: [] };
const moeda = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (v, d = 0) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CORES = { diesel: '#b45309', posto: '#2563eb', lub: '#7c3aed', pecas: '#dc2626', corretiva: '#dc2626', preventiva: '#16a34a', outra: '#64748b' };

function inicioPeriodo() {
    if (RF.periodo === 'TODOS') return '';
    if (RF.periodo === 'ANO') return `${new Date().getFullYear()}-01-01`;
    return hojeISO(-Number(RF.periodo));
}
const nomeVeiculo = v => v ? `${v.codigo ? v.codigo + ' · ' : ''}${v.modelo || 'Veículo'}${v.placa ? ` (${v.placa})` : ''}` : 'Veículo excluído';

/**
 * Consumo pelo horímetro/KM. O diesel do primeiro abastecimento com leitura (e o de antes dele)
 * foi gasto antes dessa leitura, por isso fica de fora; o de depois da última também.
 */
export function consumoPorLeitura(abastecimentos) {
    const lista = [...abastecimentos].sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')) || Number(a.horimetro || 0) - Number(b.horimetro || 0));
    const comLeitura = lista.map((a, i) => (Number(a.horimetro) > 0 ? i : -1)).filter(i => i >= 0);
    const primeiro = comLeitura[0], ultimo = comLeitura[comLeitura.length - 1];
    if (comLeitura.length < 2) return { rodado: 0, consumo: 0 };
    const rodado = Number(lista[ultimo].horimetro) - Number(lista[primeiro].horimetro);
    if (rodado <= 0) return { rodado: 0, consumo: 0 };
    const litros = lista.slice(primeiro + 1, ultimo + 1).reduce((t, a) => t + Number(a.qtd || 0), 0);
    return { rodado, consumo: litros / rodado };
}

function calcular() {
    const { frota = [], abastecimentos = [], manutencoes = [] } = window.obterDadosFrotaRelatorio?.() || {};
    const ini = inicioPeriodo();
    const noPeriodo = x => !ini || String(x.data || '').slice(0, 10) >= ini;
    const porId = new Map(frota.map(v => [v.id, v]));
    const doSetor = id => RF.setor === 'TODOS' || (porId.get(id)?.grupo || '') === RF.setor;
    const linhas = new Map();
    const linha = id => {
        if (!linhas.has(id)) linhas.set(id, { id, v: porId.get(id), litrosDiesel: 0, rsDiesel: 0, rsPosto: 0, qtdLub: 0, rsLub: 0, manut: 0, corretivas: 0, preventivas: 0, rsPecas: 0, diesel: [] });
        return linhas.get(id);
    };
    const meses = new Map();
    const mes = d => { const k = String(d || '').slice(0, 7) || 'sem data'; if (!meses.has(k)) meses.set(k, { insumos: 0, pecas: 0 }); return meses.get(k); };
    const pecasUsadas = new Map();

    abastecimentos.filter(a => noPeriodo(a) && doSetor(a.veiculoId)).forEach(a => {
        const l = linha(a.veiculoId);
        const total = Number(a.total || 0);
        if (a.tipo === 'LUBRIFICANTE') { l.qtdLub += Number(a.qtd || 0); l.rsLub += total; }
        else if (a.tipo === 'DIESEL_POSTO') { l.litrosDiesel += Number(a.qtd || 0); l.rsPosto += total; }
        else { l.litrosDiesel += Number(a.qtd || 0); l.rsDiesel += total; }
        if (a.tipo !== 'LUBRIFICANTE') l.diesel.push(a);
        mes(a.data).insumos += total;
    });
    manutencoes.filter(m => noPeriodo(m) && doSetor(m.veiculoId)).forEach(m => {
        const l = linha(m.veiculoId);
        l.manut++;
        if (/PREVENT/i.test(m.tipo || '')) l.preventivas++; else if (/CORRET/i.test(m.tipo || '')) l.corretivas++;
        const tot = Number(m.totalPecas || 0);
        l.rsPecas += tot;
        mes(m.data).pecas += tot;
        (m.pecas || []).forEach(p => {
            const k = String(p.nome || 'PEÇA').toUpperCase();
            const atual = pecasUsadas.get(k) || { nome: k, qtd: 0, total: 0 };
            atual.qtd += Number(p.qtd || 0);
            atual.total += Number(p.subtotal ?? (Number(p.qtd || 0) * Number(p.preco || 0)));
            pecasUsadas.set(k, atual);
        });
    });
    const lista = [...linhas.values()].map(l => {
        const insumos = l.rsDiesel + l.rsPosto + l.rsLub;
        return { ...l, insumos, total: insumos + l.rsPecas, consumo: consumoPorLeitura(l.diesel).consumo };
    }).sort((a, b) => b.total - a.total);
    return { lista, meses: [...meses.entries()].filter(([k]) => k !== 'sem data').sort(([a], [b]) => a.localeCompare(b)), pecas: [...pecasUsadas.values()].sort((a, b) => b.total - a.total) };
}

function destruirGraficos() { RF.graficos.forEach(g => { try { g.destroy(); } catch (_) { /* ok */ } }); RF.graficos = []; }

function grafico(id, config) {
    const el = document.getElementById(id);
    if (!el || typeof window.Chart !== 'function') return;
    const cor = getComputedStyle(document.body).color || '#334155';
    const extraPlugins = config.options?.plugins || {};
    // Na barra em pé o valor está em y; x é só a posição da barra.
    const valorDica = c => { const v = config.options.indexAxis === 'y' ? c.parsed.x : c.parsed.y; return `${c.dataset.label}: ${config._fmt ? config._fmt(v) : moeda(v)}`; };
    config.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: false,
        plugins: { legend: { labels: { color: cor, boxWidth: 12 } }, tooltip: { callbacks: { label: valorDica } } },
        scales: { x: { stacked: Boolean(config._stack), ticks: { color: cor }, grid: { color: 'rgba(148,163,184,.15)' } }, y: { stacked: Boolean(config._stack), ticks: { color: cor }, grid: { color: 'rgba(148,163,184,.15)' } } } }, config.options || {});
    config.options.plugins = Object.assign({ legend: { labels: { color: cor, boxWidth: 12 } }, tooltip: { callbacks: { label: valorDica } } }, extraPlugins);
    if (config._fmt) config.options.scales.x.ticks.precision = 0; // contagem não tem meia manutenção
    if (config.options.indexAxis === 'y') {
        // nomes longos de veículo: corta no celular para o gráfico caber
        const max = window.innerWidth < 600 ? 14 : 34;
        const labels = config.data.labels;
        config.options.scales.y.ticks.callback = (v, i) => { const t = String(labels[i] ?? ''); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
        config.options.plugins.tooltip.callbacks.title = items => labels[items[0]?.dataIndex] ?? '';
    }
    RF.graficos.push(new window.Chart(el, config));
}

window.renderRelatorioFrota = function() {
    const painel = document.getElementById('panelRelatorioFrota');
    if (!painel) return;
    destruirGraficos();
    const { lista, meses, pecas } = calcular();
    const soma = k => lista.reduce((t, l) => t + Number(l[k] || 0), 0);
    const maiorInsumo = [...lista].sort((a, b) => b.insumos - a.insumos)[0];
    const maisManut = [...lista].sort((a, b) => b.manut - a.manut)[0];
    const maisPecas = [...lista].sort((a, b) => b.rsPecas - a.rsPecas)[0];
    const altura = Math.max(220, Math.min(lista.length, 10) * 34 + 60);
    const botoesPeriodo = [['30', '30 dias'], ['90', '90 dias'], ['ANO', 'Este ano'], ['TODOS', 'Tudo']]
        .map(([v, t]) => `<button type="button" class="frel-chip${RF.periodo === v ? ' ativo' : ''}" aria-pressed="${RF.periodo === v}" onclick="window.frelPeriodo('${v}')">${t}</button>`).join('');

    painel.innerHTML = `
    <div class="frel-barra hide-on-print">
        <div class="frel-chips" role="group" aria-label="Período">${botoesPeriodo}</div>
        <label class="frel-setor">Setor
            <select onchange="window.frelSetor(this.value)">
                ${['TODOS', 'SERRARIA', 'FLORESTAL', 'TERRAPLANAGEM'].map(s => `<option value="${s}"${RF.setor === s ? ' selected' : ''}>${s === 'TODOS' ? 'Todos' : s.charAt(0) + s.slice(1).toLowerCase()}</option>`).join('')}
            </select>
        </label>
        <button type="button" class="btn-primary" onclick="window.verRelatorioFrota()"${lista.length ? '' : ' disabled'}><i class="fa-solid fa-file-lines" aria-hidden="true"></i> Ver relatório</button>
    </div>
    ${!lista.length ? '<div class="glass-panel frel-vazio">Nenhum abastecimento ou manutenção lançado neste período.</div>' : `
    <div class="frel-kpis">
        <div class="glass-panel frel-kpi"><span>Custo total da frota</span><strong>${moeda(soma('total'))}</strong><small>insumos + peças</small></div>
        <div class="glass-panel frel-kpi"><span>Insumos (diesel + lubrificante)</span><strong>${moeda(soma('insumos'))}</strong><small>${num(soma('litrosDiesel'))} L de diesel</small></div>
        <div class="glass-panel frel-kpi"><span>Peças em manutenções</span><strong>${moeda(soma('rsPecas'))}</strong><small>${num(soma('manut'))} manutenção(ões)</small></div>
        <div class="glass-panel frel-kpi"><span>Destaques</span>
            <small>Mais insumo: <b>${esc(nomeVeiculo(maiorInsumo?.v))}</b></small>
            <small>Mais manutenção: <b>${maisManut?.manut ? esc(nomeVeiculo(maisManut.v)) : '—'}</b></small>
            <small>Mais peças: <b>${maisPecas?.rsPecas ? esc(nomeVeiculo(maisPecas.v)) : '—'}</b></small>
        </div>
    </div>
    <div class="frel-grid">
        <div class="glass-panel frel-card"><h3>Consumo de insumos por veículo (R$)</h3><div style="height:${altura}px"><canvas id="frelInsumos" role="img" aria-label="Gasto com insumos por veículo"></canvas></div></div>
        <div class="glass-panel frel-card"><h3>Gasto com peças por veículo (R$)</h3><div style="height:${altura}px"><canvas id="frelPecas" role="img" aria-label="Gasto com peças por veículo"></canvas></div></div>
        <div class="glass-panel frel-card"><h3>Quantidade de manutenções por veículo</h3><div style="height:${altura}px"><canvas id="frelManut" role="img" aria-label="Manutenções por veículo"></canvas></div></div>
        <div class="glass-panel frel-card"><h3>Custo por mês</h3><div style="height:${altura}px"><canvas id="frelMeses" role="img" aria-label="Custo da frota por mês"></canvas></div></div>
    </div>
    <div class="glass-panel frel-card">
        <h3>Ranking da frota</h3>
        <div class="frel-tabela-wrap"><table class="frel-tabela" data-no-column-resize="true">
            <thead><tr><th>#</th><th>Veículo</th><th>Setor</th><th>Diesel (L)</th><th>L por hora/km</th><th>Insumos</th><th>Manut.</th><th>Peças</th><th>Custo total</th></tr></thead>
            <tbody>${lista.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(nomeVeiculo(l.v))}</td><td>${esc(l.v?.grupo || '-')}</td><td>${num(l.litrosDiesel)}</td><td>${l.consumo ? num(l.consumo, l.consumo < 1 ? 2 : 1) : '—'}</td><td>${moeda(l.insumos)}</td><td>${l.manut}${l.corretivas ? ` <small>(${l.corretivas} corr.)</small>` : ''}</td><td>${moeda(l.rsPecas)}</td><td><b>${moeda(l.total)}</b></td></tr>`).join('')}</tbody>
        </table></div>
        <p class="frel-nota">L por hora/km = diesel abastecido depois da primeira leitura ÷ horas ou km rodados entre a primeira e a última leitura do período.</p>
    </div>
    ${pecas.length ? `<div class="glass-panel frel-card"><h3>Peças que mais pesaram</h3><div class="frel-tabela-wrap"><table class="frel-tabela" data-no-column-resize="true">
        <thead><tr><th>Peça</th><th>Quantidade</th><th>Total</th></tr></thead>
        <tbody>${pecas.slice(0, 15).map(p => `<tr><td>${esc(p.nome)}</td><td>${num(p.qtd)}</td><td>${moeda(p.total)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`}`;

    if (!lista.length) return;
    const topInsumos = [...lista].sort((a, b) => b.insumos - a.insumos).slice(0, 10);
    grafico('frelInsumos', { type: 'bar', _stack: true, data: { labels: topInsumos.map(l => nomeVeiculo(l.v)), datasets: [
        { label: 'Diesel (tanque)', data: topInsumos.map(l => l.rsDiesel), backgroundColor: CORES.diesel },
        { label: 'Diesel (posto)', data: topInsumos.map(l => l.rsPosto), backgroundColor: CORES.posto },
        { label: 'Lubrificante', data: topInsumos.map(l => l.rsLub), backgroundColor: CORES.lub }
    ] }, options: { indexAxis: 'y' } });
    const topPecas = [...lista].sort((a, b) => b.rsPecas - a.rsPecas).slice(0, 10);
    grafico('frelPecas', { type: 'bar', data: { labels: topPecas.map(l => nomeVeiculo(l.v)), datasets: [{ label: 'Peças', data: topPecas.map(l => l.rsPecas), backgroundColor: CORES.pecas }] }, options: { indexAxis: 'y', plugins: { legend: { display: false } } } });
    const topManut = [...lista].sort((a, b) => b.manut - a.manut).slice(0, 10);
    grafico('frelManut', { type: 'bar', _stack: true, _fmt: v => `${v}`, data: { labels: topManut.map(l => nomeVeiculo(l.v)), datasets: [
        { label: 'Corretiva', data: topManut.map(l => l.corretivas), backgroundColor: CORES.corretiva },
        { label: 'Preventiva', data: topManut.map(l => l.preventivas), backgroundColor: CORES.preventiva },
        { label: 'Outras', data: topManut.map(l => l.manut - l.corretivas - l.preventivas), backgroundColor: CORES.outra }
    ] }, options: { indexAxis: 'y' } });
    const rotMes = meses.map(([k]) => { const [a, m] = k.split('-'); return `${m}/${a.slice(2)}`; });
    grafico('frelMeses', { type: 'bar', _stack: true, data: { labels: rotMes, datasets: [
        { label: 'Insumos', data: meses.map(([, v]) => v.insumos), backgroundColor: CORES.diesel },
        { label: 'Peças', data: meses.map(([, v]) => v.pecas), backgroundColor: CORES.pecas }
    ] } });
};

window.frelPeriodo = v => { RF.periodo = v; window.renderRelatorioFrota(); };
window.frelSetor = v => { RF.setor = v; window.renderRelatorioFrota(); };

window.verRelatorioFrota = function() {
    const R = window.Relatorio;
    const { lista, pecas } = calcular();
    if (!lista.length) return;
    const soma = k => lista.reduce((t, l) => t + Number(l[k] || 0), 0);
    const totalPecas = pecas.reduce((t, p) => t + p.total, 0);
    const inicio = inicioPeriodo();
    R.abrir({
        titulo: 'Custos da frota',
        periodo: R.periodo(inicio, inicio ? hojeISO() : ''),
        filtros: [RF.setor === 'TODOS' ? '' : `Setor: ${RF.setor.charAt(0) + RF.setor.slice(1).toLowerCase()}`],
        arquivo: `custos-frota-${inicio || 'geral'}`,
        paisagem: true,
        kpis: [
            { rotulo: 'Custo total', valor: moeda(soma('total')), nota: `${lista.length} veículo(s)` },
            { rotulo: 'Diesel e lubrificante', valor: moeda(soma('insumos')), nota: `${num(soma('litrosDiesel'))} L de diesel` },
            { rotulo: 'Peças', valor: moeda(soma('rsPecas')) },
            { rotulo: 'Manutenções', valor: num(soma('manut')), nota: `${num(soma('corretivas'))} corretiva(s)` }
        ],
        graficos: [...document.querySelectorAll('#panelRelatorioFrota canvas')].map(c => ({ titulo: c.closest('.frel-card')?.querySelector('h3')?.textContent || '', src: c.toDataURL('image/png') })),
        secoes: [
            { titulo: 'Custo por veículo', colunas: ['Veículo', 'Setor', { t: 'Diesel (L)', num: true }, { t: 'L por hora/km', num: true }, { t: 'Diesel e lubrificante', num: true }, { t: 'Manutenções', num: true }, { t: 'Peças', num: true }, { t: 'Custo total', num: true }],
                linhas: lista.map(l => [nomeVeiculo(l.v), l.v?.grupo, num(l.litrosDiesel), l.consumo ? num(l.consumo, l.consumo < 1 ? 2 : 1) : '-', moeda(l.insumos), { v: l.manut, sub: l.corretivas ? `${l.corretivas} corretiva(s)` : '' }, moeda(l.rsPecas), { v: moeda(l.total), forte: true }]),
                total: [{ v: 'Total', colunas: 2 }, num(soma('litrosDiesel')), '', moeda(soma('insumos')), num(soma('manut')), moeda(soma('rsPecas')), moeda(soma('total'))],
                nota: 'L por hora/km: diesel abastecido depois da primeira leitura dividido pelas horas ou km rodados até a última leitura do período.' },
            pecas.length ? { titulo: pecas.length > 15 ? 'As 15 peças que mais pesaram' : 'Peças usadas', colunas: ['Peça', { t: 'Quantidade', num: true }, { t: 'Total', num: true }],
                linhas: pecas.slice(0, 15).map(p => [p.nome, num(p.qtd), moeda(p.total)]),
                total: pecas.length > 15 ? null : ['Total', '', moeda(totalPecas)] } : null
        ]
    });
};
