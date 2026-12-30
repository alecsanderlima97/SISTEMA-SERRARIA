import { db, getDocs, collection } from './js/firebase-init.js';
import {
    normalizarDataISO, mesCompleto, salariosDoPeriodo, horasExtrasParaDespesa, despesasPorDia,
    rotuloChave, maioresComOutros, resumoSerie, minimoEstoque, percentualDoMinimo
} from './js/dashboard-core.js?v=1';

let chartVendasInstance = null;
let chartVolumeInstance = null;
let dashboardData = {
    romaneios: [],
    entradas: [],
    subprodutos: [],
    funcionarios: [],
    estoque: [],
    financeiro: [],
    contasReceber: [],
    fechamentosSubprodutos: [],
    relatoriosFinanceiros: []
};
let dashboardPeriodo = null;
let dashboardViewAtual = 'madeira';

const formatBRL = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatM3 = (v) => `${(Number(v) || 0).toFixed(2).replace('.', ',')} m³`;

const dashboardLoader = window.SectionLoader?.register('view-dashboard', initDashboard);
document.addEventListener('historicoUpdated', () => {
    dashboardLoader?.invalidate();
    if (document.getElementById('view-dashboard')?.classList.contains('active-section')) {
        dashboardLoader?.load(true);
    }
});

async function initDashboard() {
    try {
        const [snapRomaneios, snapClientes, snapEntradas, snapSubprodutos, snapFuncionarios, snapEstoque, snapFinanceiro, snapContasReceber, snapFechamentosSubprodutos, snapRelatoriosFinanceiros] = await Promise.all([
            obterSnapshotDashboard('romaneios'),
            obterSnapshotDashboard('clientes'),
            obterSnapshotDashboard('entradas'),
            obterSnapshotDashboard('vendas_subprodutos'),
            obterSnapshotDashboard('funcionarios'),
            obterSnapshotDashboard('estoque'),
            obterSnapshotDashboard('financeiro_lancamentos'),
            obterSnapshotDashboard('contas_receber'),
            obterSnapshotDashboard('fechamentos_subprodutos'),
            obterSnapshotDashboard('financeiro_relatorios_mensais')
        ]);

        dashboardData = {
            romaneios: docsToArray(snapRomaneios),
            entradas: docsToArray(snapEntradas),
            subprodutos: docsToArray(snapSubprodutos),
            funcionarios: docsToArray(snapFuncionarios),
            estoque: docsToArray(snapEstoque),
            financeiro: docsToArray(snapFinanceiro),
            contasReceber: docsToArray(snapContasReceber),
            fechamentosSubprodutos: docsToArray(snapFechamentosSubprodutos),
            relatoriosFinanceiros: docsToArray(snapRelatoriosFinanceiros)
        };

        configurarFiltroDashboard();
        atualizarKpisDashboard(snapClientes ? snapClientes.size : null);

        bindKpiClicks();
        renderDashboardView('madeira');
        renderRelatorioMensalDashboard();
    } catch (err) {
        console.error('Erro ao carregar dados do dashboard:', err);
    }
}

async function obterSnapshotDashboard(nomeColecao) {
    try {
        return await getDocs(collection(db, nomeColecao));
    } catch (error) {
        console.warn(`Dashboard: fonte ${nomeColecao} indisponivel; mantendo o restante do painel.`, error);
        return null;
    }
}

async function atualizarFontesFinanceirasDashboard() {
    const [snapFinanceiro, snapContasReceber, snapFechamentosSubprodutos] = await Promise.all([
        obterSnapshotDashboard('financeiro_lancamentos'),
        obterSnapshotDashboard('contas_receber'),
        obterSnapshotDashboard('fechamentos_subprodutos')
    ]);
    if (snapFinanceiro) dashboardData.financeiro = docsToArray(snapFinanceiro);
    if (snapContasReceber) dashboardData.contasReceber = docsToArray(snapContasReceber);
    if (snapFechamentosSubprodutos) dashboardData.fechamentosSubprodutos = docsToArray(snapFechamentosSubprodutos);
}

document.addEventListener('financeiroUpdated', () => {
    atualizarFontesFinanceirasDashboard().finally(() => {
        atualizarKpisDashboard();
        renderRelatorioMensalDashboard();
    });
});

document.addEventListener('themeChanged', () => {
    renderDashboardView(dashboardViewAtual);
});

function docsToArray(snapshot) {
    const list = [];
    if (!snapshot) return list;
    snapshot.forEach(doc => list.push({ id: doc.id, ...doc.data() }));
    return list;
}

function configurarFiltroDashboard() {
    const mesInput = document.getElementById('dashFiltroMes');
    const inicioInput = document.getElementById('dashFiltroInicio');
    const fimInput = document.getElementById('dashFiltroFim');
    if (!mesInput || mesInput.dataset.bound === '1') return;
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
    mesInput.value = mesInput.value || mesAtual;
    dashboardPeriodo = periodoPorMes(mesInput.value);
    mesInput.dataset.bound = '1';
    mesInput.addEventListener('change', () => {
        if (!mesInput.value) return;
        dashboardPeriodo = periodoPorMes(mesInput.value);
        if (inicioInput) inicioInput.value = '';
        if (fimInput) fimInput.value = '';
        atualizarKpisDashboard();
        renderDashboardView(dashboardViewAtual);
        renderRelatorioMensalDashboard();
    });
}

function atualizarKpisDashboard(totalClientes = null) {
    const periodo = getDashboardPeriodoSelecionado();
    const romaneiosPeriodo = dashboardData.romaneios.filter(item => itemDentroPeriodo(item, periodo));
    const entradasPeriodo = dashboardData.entradas.filter(item => itemDentroPeriodo(item, periodo));
    const subprodutosPeriodo = dashboardData.subprodutos.filter(item => itemDentroPeriodo(item, periodo));
    const totalCargas = romaneiosPeriodo.length;
    const volumeMadeira = romaneiosPeriodo.reduce((acc, r) => acc + getVolumeRomaneio(r), 0);
    const faturamentoMadeira = romaneiosPeriodo.reduce((acc, r) => acc + getValorRomaneio(r), 0);
    const volumeToras = entradasPeriodo.reduce((acc, e) => acc + (Number(e.volume) || 0), 0);
    const volumeSub = subprodutosPeriodo.reduce((acc, s) => acc + getVolumeSubprodutoM3(s), 0);
    const faturamentoSub = subprodutosPeriodo.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    const faturamentoTotal = faturamentoMadeira + faturamentoSub;
    const resumoFinanceiro = getResumoFinanceiroLocal(periodo.inicio, periodo.fim);
    const comparativoFinanceiro = faturamentoTotal - resumoFinanceiro.despesas;
    const contasReceberPeriodo = dashboardData.contasReceber.filter(item => itemDentroPeriodo(item, periodo, ['vencimento', 'data']));
    const aReceber = contasReceberPeriodo
        .filter(item => !item.pago && String(item.status || '').toUpperCase() !== 'CANCELADO')
        .reduce((acc, item) => acc + Number(item.valor || 0), 0);
    const recebido = contasReceberPeriodo
        .filter(item => Boolean(item.pago))
        .reduce((acc, item) => acc + Number(item.valor || 0), 0);
    window.dashboardFinanceiroResumo = {
        faturamentoTotal,
        faturamentoMadeira,
        faturamentoSub,
        despesasMes: resumoFinanceiro.despesas,
        comparativoFinanceiro,
        aReceber,
        recebido,
        fontesDespesas: resumoFinanceiro.detalhes.fontes
    };
    // Rendimento = madeira serrada vendida / toras recebidas no periodo.
    // (A formula antiga somava o proprio saldo e sempre dava 100% ou mais.)
    const aproveitamentoTotal = volumeToras > 0 ? (volumeMadeira / volumeToras) * 100 : 0;
    const itensAcabando = getItensAlmoxarifadoAcabando();

    setText('dash-total-cargas', totalCargas);
    setText('dash-volume-total', formatM3(volumeMadeira));
    setText('dash-entrada-toras', formatM3(volumeToras));
    setText('dash-faturamento-madeira', formatBRL(faturamentoMadeira));
    setText('dash-faturamento-sub', formatBRL(faturamentoSub));
    setText('dash-faturamento-geral', formatBRL(faturamentoMadeira + faturamentoSub));
    setText('dash-despesas-mes', formatBRL(resumoFinanceiro.despesas));
    setText('dash-comparativo-financeiro', formatBRL(comparativoFinanceiro));
    setText('dash-volume-sub', formatM3(volumeSub));
    setText('dash-rendimento-serraria', `${aproveitamentoTotal.toFixed(1).replace('.', ',')}%`);
    if (totalClientes !== null) setText('dash-total-clientes', totalClientes);
    setText('dash-total-estoque', itensAcabando.length);
    setText('dashPeriodoInfo', `KPIs de ${formatDataBR(periodo.inicio)} ate ${formatDataBR(periodo.fim)}.`);
}

function getDashboardPeriodoSelecionado() {
    if (dashboardPeriodo) return dashboardPeriodo;
    const hoje = new Date();
    return periodoPorMes(`${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`);
}

function periodoPorMes(mes) {
    const [ano, mesNum] = String(mes || '').split('-').map(Number);
    const base = ano && mesNum ? new Date(ano, mesNum - 1, 1) : new Date();
    const inicio = `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-01`;
    const fimDate = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    const fim = `${fimDate.getFullYear()}-${String(fimDate.getMonth() + 1).padStart(2, '0')}-${String(fimDate.getDate()).padStart(2, '0')}`;
    return { inicio, fim, mes: inicio.slice(0, 7) };
}

function itemDentroPeriodo(item, periodo, camposData = null) {
    const data = normalizarDataISO(item, camposData);
    return !!data && data >= periodo.inicio && data <= periodo.fim;
}


function formatDataBR(iso) {
    if (!iso) return '-';
    const [ano, mes, dia] = iso.split('-');
    return `${dia}/${mes}/${ano}`;
}

window.aplicarFiltroDashboard = function() {
    const mes = document.getElementById('dashFiltroMes')?.value || '';
    const inicio = document.getElementById('dashFiltroInicio')?.value || '';
    const fim = document.getElementById('dashFiltroFim')?.value || '';
    dashboardPeriodo = inicio || fim
        ? { inicio: inicio || fim, fim: fim || inicio, mes: '' }
        : periodoPorMes(mes);
    atualizarKpisDashboard();
    renderDashboardView(dashboardViewAtual);
    renderRelatorioMensalDashboard();
};

window.voltarMesAtualDashboard = function() {
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
    const mesInput = document.getElementById('dashFiltroMes');
    const inicioInput = document.getElementById('dashFiltroInicio');
    const fimInput = document.getElementById('dashFiltroFim');
    if (mesInput) mesInput.value = mesAtual;
    if (inicioInput) inicioInput.value = '';
    if (fimInput) fimInput.value = '';
    dashboardPeriodo = periodoPorMes(mesAtual);
    atualizarKpisDashboard();
    renderDashboardView(dashboardViewAtual);
    renderRelatorioMensalDashboard();
};

function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}

function bindKpiClicks() {
    document.querySelectorAll('[data-dashboard-view]').forEach(card => {
        if (card.dataset.dashboardBound === '1') return;
        card.dataset.dashboardBound = '1';
        card.style.cursor = 'pointer';
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.addEventListener('click', () => renderDashboardView(card.dataset.dashboardView));
        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                renderDashboardView(card.dataset.dashboardView);
            }
        });
    });
}

function renderDashboardView(view) {
    dashboardViewAtual = view || 'madeira';
    marcarKpiAtivo(dashboardViewAtual);
    window.renderAnaliseMadeiraDashboard?.(dashboardViewAtual === 'madeira' ? dadosPeriodo('romaneios') : null, dashboardData.romaneios, getPeriodoLabel());
    window.renderAnaliseDashboardExtra?.(dashboardViewAtual, {
        periodo: getDashboardPeriodoSelecionado(),
        periodoLabel: getPeriodoLabel(),
        entradas: dadosPeriodo('entradas'),
        subprodutos: dadosPeriodo('subprodutos'),
        subprodutosTodos: dashboardData.subprodutos,
        romaneios: dadosPeriodo('romaneios'),
        despesas: ['despesas', 'financeiro'].includes(dashboardViewAtual) ? calcularDespesasDetalhadasPeriodo() : null,
        estoque: dashboardViewAtual === 'estoque' ? (dashboardData.estoque.length ? dashboardData.estoque : JSON.parse(localStorage.getItem('orquestra_estoque') || '[]')) : [],
        itensAcabando: dashboardViewAtual === 'estoque' ? getItensAlmoxarifadoAcabando() : []
    });
    if (view === 'subprodutos') {
        renderLineChart('Cavaco/Po por dia', agruparSubprodutosPorDia(), 'm3');
        renderBarChart('Volume por tipo de subproduto', agruparSubprodutosPorTipo(), 'm3');
        renderResumoSubprodutos();
        return;
    }

    if (view === 'toras') {
        renderLineChart('Entrada de toras por dia', agruparEntradasPorDia(), 'm3');
        renderBarChart('Entrada por empreiteiro', agruparEntradasPorEmpreiteiro(), 'm3');
        renderResumoToras();
        return;
    }

    if (view === 'rendimento') {
        renderLineChart('Volumes por mês', agruparRendimentoPorMes(), 'm3', { categorias: true, frase: 'Tora recebida, madeira e subproduto vendidos em cada mês' });
        const volumes = calcularRendimentoSerraria();
        const toras = volumes['Toras recebidas'];
        renderBarChart('Rendimento da serraria em m³', volumes, 'm3', {
            frase: toras > 0 ? `Rendimento: ${(volumes['Madeira serrada vendida'] / toras * 100).toFixed(1).replace('.', ',')}% (madeira vendida ÷ tora recebida)` : 'Sem tora recebida no período'
        });
        renderResumoRendimento();
        return;
    }

    if (view === 'financeiro') {
        renderLineChart('Resultado por dia', agruparResultadoPorDia(), 'brl');
        renderBarChart('Despesas por origem', calcularDespesasDetalhadasPeriodo().porOrigem, 'brl');
        renderResumoFinanceiroDashboard();
        return;
    }

    if (view === 'despesas') {
        const detalhes = calcularDespesasDetalhadasPeriodo();
        renderBarChart('Despesas por origem', detalhes.porOrigem, 'brl');
        renderLineChart('Despesas por dia', agruparDespesasPorDia(), 'brl');
        renderResumoDespesasDashboard(detalhes);
        return;
    }

    if (view === 'estoque') {
        const itens = getItensAlmoxarifadoAcabando();
        renderBarChart('Itens acabando: saldo em % do mínimo', agruparItensAcabando(itens), 'pct', { menores: true });
        renderLineChart('Itens acabando por categoria', itens.reduce((acc, i) => addGroup(acc, i.categoria || 'Sem categoria', 1), {}), 'num', { categorias: true });
        renderResumoEstoqueAcabando(itens);
        return;
    }

    renderLineChart('Faturamento de madeira por dia', agruparMadeiraPorDia(), 'brl');
    renderBarChart('Madeiras mais vendidas', agruparMadeiraPorTipo(), 'm3');
    renderResumoMadeira();
}

function getItensAlmoxarifadoAcabando() {
    try {
        const itens = dashboardData.estoque.length
            ? dashboardData.estoque
            : JSON.parse(localStorage.getItem('orquestra_estoque') || '[]');
        return itens.filter(item => (Number(item.quantidade) || 0) <= minimoEstoque(item));
    } catch (error) {
        console.warn('Nao foi possivel ler o estoque local do almoxarifado.', error);
        return [];
    }
}

// Datas viram linha, em ordem; categorias viram barras, na ordem recebida.
// Se cada valor for um grupo ({ Toras, Madeira... }), sai uma barra por item do grupo, com legenda.
const CORES_GRUPO = ['#b45309', '#047857', '#1d4ed8'];
function renderLineChart(label, dados, tipo = 'num', { categorias = false, frase = '' } = {}) {
    const canvas = document.getElementById('chartVendasPeriodo');
    if (!canvas || typeof Chart === 'undefined') return;
    setChartTitle('chartDashboardLineTitle', `${label} - ${getPeriodoLabel()}`, categorias ? 'chart-column' : 'chart-line');
    const entries = Object.entries(dados || {});
    if (!categorias) entries.sort(([a], [b]) => a.localeCompare(b));
    const grupos = Object.keys(Object(entries[0]?.[1]));
    const hasData = entries.some(([, value]) => (grupos.length ? Object.values(value).some(Number) : Number(value) !== 0));
    const labels = hasData ? entries.map(([key]) => abreviarLabel(rotuloPeriodo(key))) : ['Sem dados'];
    const values = hasData ? entries.map(([, value]) => Number(value) || 0) : [0];
    const ctx = canvas.getContext('2d');
    const premiumTheme = isOrquestraThemeActive();
    const palette = premiumTheme ? getChartPalette(label, tipo) : { main: '#00ff88', fill: 'rgba(0, 255, 136, 0.12)', soft: 'rgba(0, 255, 136, 0.78)' };
    const gradient = ctx.createLinearGradient(0, 0, 0, 280);
    gradient.addColorStop(0, palette.fill);
    gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
    setChartInsight(canvas, entries, tipo, hasData ? 'Evolução do período' : 'Sem movimentação registrada', premiumTheme, frase);
    if (chartVendasInstance) chartVendasInstance.destroy();
    chartVendasInstance = new Chart(ctx, {
        type: categorias ? 'bar' : 'line',
        data: {
            labels,
            datasets: grupos.length && hasData ? grupos.map((nome, i) => ({
                label: nome,
                data: entries.map(([, value]) => Number(value[nome]) || 0),
                backgroundColor: CORES_GRUPO[i % CORES_GRUPO.length],
                borderRadius: 4,
                maxBarThickness: 46
            })) : [{
                label,
                data: values,
                borderColor: palette.main,
                backgroundColor: categorias ? palette.soft : gradient,
                pointBackgroundColor: '#ffffff',
                pointBorderColor: palette.main,
                pointBorderWidth: 2,
                pointRadius: 3,
                pointHoverRadius: 6,
                pointHoverBorderWidth: 3,
                fill: true,
                // Curva sem passar do valor real entre dois dias.
                cubicInterpolationMode: 'monotone',
                borderWidth: categorias ? 0 : 3,
                borderRadius: 4,
                maxBarThickness: 46
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { display: grupos.length > 0 && hasData, labels: { color: premiumTheme ? '#475569' : '#9ca3af', boxWidth: 12, font: { size: 11, weight: 700 } } },
                tooltip: {
                    backgroundColor: 'rgba(17, 24, 39, 0.96)',
                    titleColor: '#fffdf7',
                    bodyColor: '#e5e7eb',
                    borderColor: palette.main,
                    borderWidth: 1,
                    padding: 12,
                    displayColors: false,
                    callbacks: {
                        title: (items) => tituloDica(entries[items?.[0]?.dataIndex]?.[0]) || items?.[0]?.label || '',
                        label: (item) => `${item.dataset.label}: ${formatChartValue(item.parsed.y, tipo)}`,
                        afterBody: (items) => frase ? '' : tooltipPercentual(items?.[0]?.parsed?.y, values)
                    }
                }
            },
            layout: { padding: { top: 10, right: 14, bottom: 8, left: 4 } },
            scales: {
                x: {
                    ticks: { color: premiumTheme ? '#64748b' : '#9ca3af', maxRotation: premiumTheme && !categorias ? 0 : 35, minRotation: 0, autoSkip: !categorias || grupos.length > 0, autoSkipPadding: 14, padding: 8, font: { size: 11, weight: 700 } },
                    grid: { display: !premiumTheme, color: 'rgba(255,255,255,0.06)' },
                    border: { display: false }
                },
                y: {
                    beginAtZero: true,
                    ticks: { color: premiumTheme ? '#64748b' : '#9ca3af', maxTicksLimit: 6, precision: tipo === 'num' ? 0 : undefined, callback: value => formatChartValue(value, tipo), font: { size: 11, weight: 700 } },
                    grid: { color: premiumTheme ? 'rgba(148, 126, 93, 0.18)' : 'rgba(255,255,255,0.06)', drawBorder: false },
                    border: { display: false }
                }
            }
        }
    });
}

function renderBarChart(label, dados, tipo = 'num', { menores = false, frase = '' } = {}) {
    const canvas = document.getElementById('chartVolumeEspessura');
    if (!canvas || typeof Chart === 'undefined') return;
    setChartTitle('chartDashboardBarTitle', `${label} - ${getPeriodoLabel()}`, 'chart-bar');
    const todos = Object.entries(dados || {});
    const entries = menores
        ? todos.sort((a, b) => a[1] - b[1]).slice(0, 8)
        : maioresComOutros(todos);
    const hasData = menores ? entries.length > 0 : entries.some(([, value]) => Number(value) !== 0);
    const labels = hasData ? entries.map(([key]) => quebrarLabel(abreviarLabel(rotuloPeriodo(key)), canvas)) : ['Sem dados'];
    const values = hasData ? entries.map(([, value]) => Number(value) || 0) : [0];
    const premiumTheme = isOrquestraThemeActive();
    const palette = premiumTheme ? getChartPalette(label, tipo) : { main: '#10b981', fill: 'rgba(16, 185, 129, 0.16)', soft: 'rgba(16, 185, 129, 0.78)' };
    const colors = labels.map((item, index) => getBarColor(item, palette, index));
    setChartInsight(canvas, menores ? todos : entries, tipo, hasData ? 'Ranking principal' : 'Sem movimentação registrada', premiumTheme, frase);
    if (chartVolumeInstance) chartVolumeInstance.destroy();
    chartVolumeInstance = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
            labels,
            datasets: [{
                label,
                data: values,
                backgroundColor: colors,
                borderColor: colors.map(color => color.replace('0.78', '1')),
                borderWidth: 1,
                borderRadius: 8,
                borderSkipped: false,
                barThickness: labels.length <= 4 ? 30 : 22,
                maxBarThickness: 34
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'nearest', axis: 'y', intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(17, 24, 39, 0.96)',
                    titleColor: '#fffdf7',
                    bodyColor: '#e5e7eb',
                    borderColor: palette.main,
                    borderWidth: 1,
                    padding: 12,
                    displayColors: false,
                    callbacks: {
                        title: (items) => tituloDica(entries[items?.[0]?.dataIndex]?.[0]) || items?.[0]?.label || '',
                        label: (item) => `${label}: ${formatChartValue(item.parsed.x, tipo)}`,
                        afterBody: (items) => menores || frase ? '' : tooltipPercentual(items?.[0]?.parsed?.x, values)
                    }
                }
            },
            layout: { padding: { top: 8, right: 12, bottom: 6, left: 2 } },
            scales: {
                x: {
                    ticks: { color: premiumTheme ? '#64748b' : '#9ca3af', maxTicksLimit: 5, callback: value => formatChartValue(value, tipo), font: { size: 11, weight: 700 } },
                    grid: { color: premiumTheme ? 'rgba(148, 126, 93, 0.18)' : 'rgba(255,255,255,0.06)', drawBorder: false },
                    border: { display: false }
                },
                y: {
                    ticks: { color: premiumTheme ? '#334155' : '#d1d5db', autoSkip: false, font: { size: 11, weight: 800 } },
                    grid: { display: !premiumTheme, color: 'rgba(255,255,255,0.04)' },
                    border: { display: false }
                }
            }
        }
    });
}

function setChartTitle(id, text, icon) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = isOrquestraThemeActive()
        ? `<span><i class="fa-solid fa-${icon}"></i> ${text}</span><small>clique nos KPIs para trocar a analise</small>`
        : `<i class="fa-solid fa-${icon}"></i> ${text}`;
}

function abreviarLabel(label) {
    const texto = String(label || '-').trim();
    return texto.length > 34 ? `${texto.slice(0, 32)}...` : texto;
}

// No celular o nome comprido ocupa duas linhas em vez de ser cortado.
function quebrarLabel(texto, canvas) {
    if (texto.length <= 18 || (canvas.parentElement?.clientWidth || 999) > 420) return texto;
    const corte = texto.lastIndexOf(' ', 18);
    return corte > 0 ? [texto.slice(0, corte), texto.slice(corte + 1)] : texto;
}

function formatNumberChart(value) {
    const numero = Number(value) || 0;
    return numero.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
}

function formatChartValue(value, tipo = 'num') {
    if (tipo === 'brl') return formatBRL(value);
    if (tipo === 'm3') return formatM3(value);
    if (tipo === 'pct') return `${Math.round(Number(value) || 0)}%`;
    return formatNumberChart(value);
}

function isOrquestraThemeActive() {
    return document.body?.classList.contains('orquestra-theme');
}

function marcarKpiAtivo(view) {
    document.querySelectorAll('[data-dashboard-view]').forEach(card => {
        card.classList.toggle('dashboard-kpi-active', card.dataset.dashboardView === view);
    });
}

function getChartPalette(label = '', tipo = 'num') {
    const lower = String(label).toLowerCase();
    if (lower.includes('despesa')) {
        return { main: '#b91c1c', fill: 'rgba(185, 28, 28, 0.18)', soft: 'rgba(185, 28, 28, 0.78)' };
    }
    if (tipo === 'brl' || lower.includes('faturamento') || lower.includes('financeiro')) {
        return { main: '#047857', fill: 'rgba(4, 120, 87, 0.22)', soft: 'rgba(4, 120, 87, 0.78)' };
    }
    if (lower.includes('tora') || lower.includes('entrada')) {
        return { main: '#b45309', fill: 'rgba(180, 83, 9, 0.18)', soft: 'rgba(180, 83, 9, 0.78)' };
    }
    if (lower.includes('cavaco') || lower.includes('subproduto') || lower.includes('po')) {
        return { main: '#0f766e', fill: 'rgba(15, 118, 110, 0.18)', soft: 'rgba(15, 118, 110, 0.78)' };
    }
    if (lower.includes('estoque') || lower.includes('acabando')) {
        return { main: '#d9822b', fill: 'rgba(217, 130, 43, 0.16)', soft: 'rgba(217, 130, 43, 0.78)' };
    }
    return { main: '#0f8fa6', fill: 'rgba(15, 143, 166, 0.18)', soft: 'rgba(15, 143, 166, 0.78)' };
}

function getBarColor(label, palette, index) {
    const texto = String(label || '').toLowerCase();
    if (texto.includes('1a') || texto.includes('1ª') || texto.includes('1 classe')) return 'rgba(4, 120, 87, 0.82)';
    if (texto.includes('2a') || texto.includes('2ª') || texto.includes('2 classe')) return 'rgba(196, 122, 28, 0.84)';
    if (texto.includes('3a') || texto.includes('3ª') || texto.includes('3 classe')) return 'rgba(185, 28, 28, 0.78)';
    const base = ['rgba(15, 143, 166, 0.82)', 'rgba(4, 120, 87, 0.78)', 'rgba(37, 99, 235, 0.74)', 'rgba(180, 83, 9, 0.78)', 'rgba(124, 58, 237, 0.72)', 'rgba(15, 118, 110, 0.76)', 'rgba(194, 65, 12, 0.72)', 'rgba(71, 85, 105, 0.72)'];
    return index === 0 ? palette.soft : base[index % base.length];
}

function tooltipPercentual(value, values) {
    const total = values.reduce((sum, item) => sum + (Number(item) || 0), 0);
    // Com valor negativo, "% do total" não quer dizer nada.
    if (!total || values.some(item => Number(item) < 0)) return '';
    const percentual = ((Number(value) || 0) / total) * 100;
    return `Participação: ${percentual.toFixed(1).replace('.', ',')}% do total exibido`;
}

function setChartInsight(canvas, entries, tipo, label, enabled = true, frase = '') {
    const box = canvas.closest('.chart-box');
    if (!box) return;
    let insight = box.querySelector('.dashboard-chart-insight');
    if (!enabled) {
        insight?.remove();
        return;
    }
    if (!insight) {
        insight = document.createElement('div');
        insight.className = 'dashboard-chart-insight';
        box.querySelector('h3')?.insertAdjacentElement('afterend', insight);
    }
    // Volumes de coisas diferentes (tora, madeira, cavaco) não se somam: usa a frase no lugar do total.
    if (frase && entries.length) {
        insight.innerHTML = `<span>${label}</span><strong>${escaparHtml(frase)}</strong>`;
        return;
    }
    if (tipo === 'pct') {
        const critico = [...entries].sort((x, y) => x[1] - y[1])[0];
        insight.innerHTML = critico
            ? `<span>${label}</span><strong>${entries.length} item(ns) no mínimo ou abaixo</strong><em>Mais crítico: ${escaparHtml(abreviarLabel(critico[0]))} - ${formatChartValue(critico[1], tipo)}</em>`
            : `<span>${label}</span><strong>Nenhum item acabando.</strong>`;
        return;
    }
    const resumo = resumoSerie(entries);
    if (!resumo) {
        insight.innerHTML = `<span>${label}</span><strong>Nenhum dado para o período.</strong>`;
        return;
    }
    const texto = ([chave, valor]) => `${escaparHtml(abreviarLabel(rotuloPeriodo(chave)))} (${formatChartValue(valor, tipo)})`;
    insight.innerHTML = `
        <span>${label}</span>
        <strong>Total: ${formatChartValue(resumo.total, tipo)}</strong>
        <em>Maior: ${texto(resumo.maior)}</em>
        ${resumo.temNegativo && resumo.menor !== resumo.maior ? `<em>Menor: ${texto(resumo.menor)}</em>` : ''}
    `;
}

function getPeriodoLabel() {
    const periodo = getDashboardPeriodoSelecionado();
    return `${formatDataBR(periodo.inicio)} a ${formatDataBR(periodo.fim)}`;
}

function getDataKey(item) {
    return normalizarDataISO(item) || 'Sem data';
}

// O ano só aparece quando o período pega mais de um.
function rotuloPeriodo(chave) {
    const { inicio, fim } = getDashboardPeriodoSelecionado();
    return rotuloChave(chave, inicio.slice(0, 4) !== fim.slice(0, 4));
}

function tituloDica(chave) {
    return /^\d{4}-\d{2}-\d{2}$/.test(chave || '') ? formatDataBR(chave) : (chave ? rotuloPeriodo(chave) : '');
}

function escaparHtml(texto) {
    return String(texto).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function addGroup(acc, key, value) {
    acc[key || 'Sem identificação'] = (acc[key || 'Sem identificação'] || 0) + (Number(value) || 0);
    return acc;
}

// Subprodutos sao vendidos em m3, tonelada, carga ou saco: so o que esta em m3 entra em somas de volume.
function getVolumeSubprodutoM3(s = {}) {
    const unidade = String(s.unidade || 'm3').trim().toLowerCase();
    if (unidade && unidade !== 'm3' && unidade !== 'm³') return 0;
    return Number(s.quantidade) || 0;
}

// Mesma regra do modulo Financeiro: a nota com boleto nao entra (o boleto ja e lancado),
// para nao contar a mesma compra duas vezes. A nota de compra paga a vista entra pela data dela.
function lancamentosDeDespesaDashboard() {
    const lista = obterLancamentosFinanceirosLocal();
    return typeof window.lancamentosDeDespesaFinanceiro === 'function'
        ? window.lancamentosDeDespesaFinanceiro(lista)
        : lista.filter(lancamentoFinanceiroGeraDespesa);
}
function compraPagaAVista(item = {}) {
    return item.situacaoDocumento === 'PAGO_A_VISTA' && !lancamentoFinanceiroGeraDespesa(item);
}
function dataDespesaFinanceira(item = {}) {
    return normalizarDataISO(item, compraPagaAVista(item)
        ? ['dataEmissao', 'emissao', 'pagoEm']
        : ['vencimento', 'dataCompetencia', 'dataEmissao', 'data', 'criadoEm']);
}
function lancamentoFinanceiroGeraDespesa(item = {}) {
    if (typeof window.financeiroGeraCobranca === 'function') return window.financeiroGeraCobranca(item);
    if (item.geraCobranca === false) return false;
    const texto = [item.tipo, item.descricao, item.documento?.nome].filter(Boolean).join(' ').toUpperCase();
    const categoria = String(item.documento?.categoria || item.categoriaDocumento || '').toLowerCase();
    return !(categoria === 'nota_fiscal' || categoria === 'xml' || item.situacaoDocumento === 'AGUARDANDO_BOLETO'
        || /(?:^|[^A-Z0-9])(?:NOTA FISCAL|DANFE|NF-?E|NFS-?E)(?![A-Z])/.test(texto));
}

// Mesma conta do Histórico de Vendas: romaneio antigo não tem pacotes nem financeiro, só os totais.
function getVolumeRomaneio(r) {
    return r.pacotes ? r.pacotes.reduce((sum, p) => sum + (Number(p.m3VendaTotal) || 0), 0) : Number(r.volumeTotalItem) || 0;
}
function getValorRomaneio(r) {
    return Number(r.financeiro ? r.financeiro.totalGeral : r.valorFinal) || 0;
}

function dadosPeriodo(nome) {
    const periodo = getDashboardPeriodoSelecionado();
    return (dashboardData[nome] || []).filter(item => itemDentroPeriodo(item, periodo));
}

function agruparMadeiraPorDia() {
    return dadosPeriodo('romaneios').reduce((acc, r) => addGroup(acc, getDataKey(r), getValorRomaneio(r)), {});
}

function agruparMadeiraPorTipo() {
    return dadosPeriodo('romaneios').reduce((acc, r) => {
        (r.pacotes || []).forEach(p => addGroup(acc, p.qualidade || p.tipo || p.descricao, p.m3VendaTotal || 0));
        return acc;
    }, {});
}

function agruparEntradasPorDia() {
    return dadosPeriodo('entradas').reduce((acc, e) => addGroup(acc, getDataKey(e), e.volume || 0), {});
}

function agruparEntradasPorEmpreiteiro() {
    return dadosPeriodo('entradas').reduce((acc, e) => addGroup(acc, e.empreiteiroNome || e.fornecedor, e.volume || 0), {});
}

function agruparSubprodutosPorDia() {
    return dadosPeriodo('subprodutos').reduce((acc, s) => addGroup(acc, getDataKey(s), getVolumeSubprodutoM3(s)), {});
}

function agruparSubprodutosPorTipo() {
    return dadosPeriodo('subprodutos').reduce((acc, s) => addGroup(acc, s.tipo, getVolumeSubprodutoM3(s)), {});
}

function calcularRendimentoSerraria() {
    const toras = dadosPeriodo('entradas').reduce((acc, e) => acc + (Number(e.volume) || 0), 0);
    const madeira = dadosPeriodo('romaneios').reduce((acc, r) => acc + getVolumeRomaneio(r), 0);
    const subVendido = dadosPeriodo('subprodutos').reduce((acc, s) => acc + getVolumeSubprodutoM3(s), 0);
    const saldoSub = Math.max(toras - madeira - subVendido, 0);
    return {
        'Toras recebidas': toras,
        'Madeira serrada vendida': madeira,
        'Cavaco/Pó vendido': subVendido,
        'Saldo subproduto estimado': saldoSub
    };
}

function agruparRendimentoPorMes() {
    const meses = {};
    const somar = (nome, tipo, volume) => dadosPeriodo(nome).forEach(item => {
        const mes = getMesKey(item);
        addGroup(meses[mes] = meses[mes] || { Toras: 0, Madeira: 0, Subprodutos: 0 }, tipo, volume(item));
    });
    somar('entradas', 'Toras', e => e.volume || 0);
    somar('romaneios', 'Madeira', getVolumeRomaneio);
    somar('subprodutos', 'Subprodutos', getVolumeSubprodutoM3);
    return Object.fromEntries(Object.entries(meses).sort(([a], [b]) => a.localeCompare(b)));
}

function obterLancamentosFinanceirosLocal() {
    try {
        if (dashboardData.financeiro.length) return dashboardData.financeiro;
        return JSON.parse(localStorage.getItem('orquestra_financeiro_lancamentos') || '[]');
    } catch (error) {
        return [];
    }
}

function getResumoFinanceiroLocal(inicio = null, fim = null) {
    if (!inicio || !fim) {
        const periodo = getDashboardPeriodoSelecionado();
        inicio = periodo.inicio;
        fim = periodo.fim;
    }
    const detalhes = calcularDespesasDetalhadas(inicio, fim);
    return { despesas: detalhes.total, quantidade: detalhes.quantidade, detalhes };
}

function agruparDespesasPorDia() {
    const periodo = getDashboardPeriodoSelecionado();
    return despesasPorDia(obterFontesDespesasFinanceiras(periodo.inicio, periodo.fim));
}

function calcularDespesasDetalhadasPeriodo() {
    const periodo = getDashboardPeriodoSelecionado();
    return calcularDespesasDetalhadas(periodo.inicio, periodo.fim);
}

function calcularDespesasDetalhadas(inicio = getInicioMesAtual(), fim = getFimMesAtual()) {
    const fontes = obterFontesDespesasFinanceiras(inicio, fim);
    const porOrigem = fontes.reduce((acc, fonte) => {
        acc[fonte.categoria] = (acc[fonte.categoria] || 0) + Number(fonte.valor || 0);
        return acc;
    }, {});
    return {
        porOrigem,
        total: fontes.reduce((acc, fonte) => acc + Number(fonte.valor || 0), 0),
        quantidade: fontes.length,
        fontes
    };
}

function obterFontesDespesasFinanceiras(inicio, fim) {
    const dentroPeriodo = data => Boolean(data) && (!inicio || data >= inicio) && (!fim || data <= fim);
    const fontes = [];
    const lancamentos = lancamentosDeDespesaDashboard().filter(item => dentroPeriodo(dataDespesaFinanceira(item)));
    const referenciasManuais = new Set();

    lancamentos.forEach(item => {
        const referencias = [item.origemId, item.fonteId, item.sourceId, item.entradaId]
            .filter(Boolean)
            .map(valor => String(valor));
        referencias.forEach(valor => referenciasManuais.add(valor));
        fontes.push({
            id: `financeiro:${item.id || item.chave || `${item.vencimento || ''}:${item.valor || 0}:${item.descricao || ''}`}`,
            categoria: categoriaDespesaFinanceira(item),
            data: dataDespesaFinanceira(item),
            valor: Number(item.valor || 0),
            origem: 'financeiro',
            origemId: item.id || item.chave || '',
            descricao: item.descricao || item.tipo || 'Lançamento'
        });
    });

    salariosDoPeriodo(dashboardData.funcionarios, inicio, fim).forEach(folha => {
        const parcial = folha.dias < folha.diasMes ? `, ${folha.dias} de ${folha.diasMes} dias` : '';
        fontes.push({
            id: `folha:${folha.mes}`,
            categoria: 'Pagamento funcionarios',
            data: folha.inicio,
            inicio: folha.inicio,
            fim: folha.fim,
            valor: folha.valor,
            origem: 'funcionarios',
            descricao: `Salários dos funcionários ativos (${rotuloChave(folha.mes)}${parcial})`
        });
    });

    const cargasComDescarga = new Set(dashboardData.entradas
        .filter(entrada => entrada.id && Number(entrada.totalDescarga || 0) > 0)
        .map(entrada => String(entrada.id)));
    dashboardData.funcionarios.forEach(funcionario => {
        horasExtrasParaDespesa(funcionario, cargasComDescarga).forEach((horaExtra, indice) => {
            const data = normalizarDataISO(horaExtra, ['data', 'dataHora', 'criadoEm']);
            if (!dentroPeriodo(data)) return;
            fontes.push({
                id: `hora-extra:${funcionario.id || funcionario.nome || 'funcionario'}:${horaExtra.id || indice}:${data}`,
                categoria: 'Hora extra funcionarios',
                data,
                valor: calcularValorHoraExtra(funcionario, horaExtra),
                origem: 'funcionarios',
                origemId: horaExtra.id || '',
                descricao: `Hora extra · ${funcionario.nome || ''}`
            });
        });
    });

    dashboardData.entradas.forEach(entrada => {
        const data = normalizarDataISO(entrada, ['data', 'dataCarregamento', 'dataCriacao', 'criadoEm']);
        if (!dentroPeriodo(data)) return;
        const entradaId = String(entrada.id || entrada.codigo || '');
        if (entradaId && referenciasManuais.has(entradaId)) return;

        const totalEmpreiteiro = Number(entrada.totalEmpreiteiro || 0);
        if (totalEmpreiteiro > 0) {
            fontes.push({
                id: `entrada:${entradaId || data}:empreiteiro`,
                categoria: 'Valor a pagar empreiteiro',
                data,
                valor: totalEmpreiteiro,
                origem: 'entradas',
                origemId: entradaId,
                descricao: `Tora · ${entrada.empreiteiroNome || entrada.fornecedor || ''}`
            });
        }

        const totalDescarga = Number(entrada.totalDescarga || 0);
        if (totalDescarga > 0) {
            fontes.push({
                id: `entrada:${entradaId || data}:descarregamento`,
                categoria: 'Valor a pagar descarregamento',
                data,
                valor: totalDescarga,
                origem: 'entradas',
                origemId: entradaId,
                descricao: `Descarregamento · ${entrada.empreiteiroNome || entrada.fornecedor || ''}`
            });
        }
    });

    return Array.from(new Map(fontes.map(fonte => [fonte.id, fonte])).values());
}

function categoriaDespesaFinanceira(item = {}) {
    if (compraPagaAVista(item)) return 'Compras pagas à vista';
    const aba = String(item.aba || '').toLowerCase();
    if (aba === 'despesas-gerais') return 'Despesas gerais';
    if (aba === 'boletos') return 'Boletos aleatorios';
    if (aba === 'impostos') return 'Impostos';
    if (aba === 'despesas-fixas') return 'Despesas fixas';
    return 'Lançamentos financeiros';
}

function calcularValorHoraExtra(func, he) {
    const salario = Number(func.salario || 0);
    const valorNormal = func.valorHeNormal !== undefined ? Number(func.valorHeNormal || 0) : (salario / 220) * 1.5;
    const valorEspecial = func.valorHeEspecial !== undefined ? Number(func.valorHeEspecial || 0) : (salario / 220) * 2;
    const valorHora = he.tipo === 'ESPECIAL' ? valorEspecial : valorNormal;
    return (Number(he.horas || 0) * valorHora) + Number(he.adicional || 0);
}

function getInicioMesAtual() {
    const hoje = new Date();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-01`;
}

function getFimMesAtual() {
    const hoje = new Date();
    return new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).toISOString().slice(0, 10);
}

function agruparResultadoPorDia() {
    const grupos = {};
    dadosPeriodo('romaneios').forEach(r => addGroup(grupos, getDataKey(r), getValorRomaneio(r)));
    dadosPeriodo('subprodutos').forEach(s => addGroup(grupos, getDataKey(s), s.total || 0));
    const despesas = agruparDespesasPorDia();
    Object.keys(despesas).forEach(dia => {
        grupos[dia] = (grupos[dia] || 0) - despesas[dia];
    });
    return grupos;
}

function renderResumoFinanceiroDashboard() {
    const despesas = calcularDespesasDetalhadasPeriodo().total;
    const faturamento = dadosPeriodo('romaneios').reduce((acc, r) => acc + getValorRomaneio(r), 0)
        + dadosPeriodo('subprodutos').reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    setResumo(
        `Faturamento: ${formatBRL(faturamento)}`,
        `Despesas: ${formatBRL(despesas)}`,
        `Resultado: ${formatBRL(faturamento - despesas)}`
    );
}

function renderResumoDespesasDashboard(detalhes) {
    const itens = Object.entries(detalhes.porOrigem)
        .sort((a, b) => b[1] - a[1])
        .map(([nome, valor]) => `${nome}: ${formatBRL(valor)}`);
    setResumo(
        `Total despesas: ${formatBRL(detalhes.total)}`,
        itens.slice(0, 3).join(' | ') || '-',
        itens.slice(3).join(' | ') || '-'
    );
}

function getMesKey(item) {
    return normalizarDataISO(item).slice(0, 7) || 'Sem data';
}

function renderResumoMadeira() {
    const maior = dadosPeriodo('romaneios').reduce((best, r) => getVolumeRomaneio(r) > best.volume ? { volume: getVolumeRomaneio(r), label: r.numero || r.numeroCarga || '-' } : best, { volume: 0, label: '-' });
    const melhorDia = topEntry(agruparMadeiraPorDia(), formatBRL);
    const tipos = topList(agruparMadeiraPorTipo(), formatM3);
    setResumo(`${maior.label} - ${formatM3(maior.volume)}`, melhorDia, tipos);
}

function renderResumoToras() {
    const maior = dadosPeriodo('entradas').reduce((best, e) => (Number(e.volume) || 0) > best.volume ? { volume: Number(e.volume) || 0, label: e.romaneioNum || '-' } : best, { volume: 0, label: '-' });
    const melhorDia = topEntry(agruparEntradasPorDia(), formatM3);
    const empreiteiros = topList(agruparEntradasPorEmpreiteiro(), formatM3);
    setResumo(`${maior.label} - ${formatM3(maior.volume)}`, melhorDia, empreiteiros);
}

function renderResumoSubprodutos() {
    const maior = dadosPeriodo('subprodutos').reduce((best, s) => getVolumeSubprodutoM3(s) > best.volume ? { volume: getVolumeSubprodutoM3(s), label: s.romaneio || s.romaneioCliente || '-' } : best, { volume: 0, label: '-' });
    const melhorDia = topEntry(agruparSubprodutosPorDia(), formatM3);
    const tipos = topList(agruparSubprodutosPorTipo(), formatM3);
    const mensal = topList(agruparSubprodutosPorMes(), formatM3);
    setResumo(`${maior.label} - ${formatM3(maior.volume)}`, `Mensal: ${mensal}`, tipos);
}

function agruparSubprodutosPorMes() {
    return dadosPeriodo('subprodutos').reduce((acc, s) => addGroup(acc, getMesKey(s), getVolumeSubprodutoM3(s)), {});
}

function agruparItensAcabando(itens) {
    return itens.reduce((acc, item) => {
        const nome = item.nome || item.descricao || 'Item';
        acc[nome] = Math.min(acc[nome] ?? Infinity, percentualDoMinimo(item));
        return acc;
    }, {});
}

function renderResumoEstoqueAcabando(itens) {
    const lista = [...itens]
        .sort((a, b) => percentualDoMinimo(a) - percentualDoMinimo(b))
        .slice(0, 8)
        .map(item => `${item.nome || item.descricao || 'Item'}: ${Number(item.quantidade) || 0}`)
        .join(' | ');
    setResumo(
        `${itens.length} item(ns) acabando`,
        lista || 'Nenhum item abaixo do mínimo',
        'Revise o almoxarifado'
    );
}

function renderResumoRendimento() {
    const dados = calcularRendimentoSerraria();
    const toras = dados['Toras recebidas'];
    const madeira = dados['Madeira serrada vendida'];
    const subVendido = dados['Cavaco/Pó vendido'];
    const saldoSub = dados['Saldo subproduto estimado'];
    const percMadeira = toras > 0 ? (madeira / toras) * 100 : 0;
    const percSaldo = toras > 0 ? (saldoSub / toras) * 100 : 0;
    setResumo(
        `Madeira: ${percMadeira.toFixed(1).replace('.', ',')}%`,
        `Subproduto vendido: ${formatM3(subVendido)}`,
        `Saldo subproduto estimado: ${formatM3(saldoSub)} (${percSaldo.toFixed(1).replace('.', ',')}%)`
    );
}

function topEntry(obj, formatter) {
    const entry = Object.entries(obj).sort((a, b) => b[1] - a[1])[0];
    return entry ? `${rotuloPeriodo(entry[0])} - ${formatter(entry[1])}` : '-';
}

function topList(obj, formatter) {
    const items = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return items.length ? items.map(([k, v]) => `${rotuloPeriodo(k)}: ${formatter(v)}`).join(' | ') : '-';
}

const ROTULOS_RESUMO = {
    madeira: ['Maior carga', 'Dia mais vendido', 'Mais vendidas'],
    toras: ['Maior carga de tora', 'Dia com mais entrada', 'Empreiteiros que mais entregaram'],
    subprodutos: ['Maior venda', 'Por mês', 'Mais vendidos'],
    rendimento: ['Rendimento madeira', 'Rendimento subproduto', 'Base de cálculo'],
    financeiro: ['Faturamento', 'Despesas', 'Resultado'],
    despesas: ['Total de despesas', 'Maiores origens', 'Demais origens'],
    estoque: ['Itens no mínimo ou abaixo', 'Mais críticos', 'O que fazer']
};

function setResumo(maiorCarga, melhorDia, madeiras) {
    const rotulos = ROTULOS_RESUMO[dashboardViewAtual] || ROTULOS_RESUMO.madeira;
    document.querySelectorAll('#dashboardResumoAnalitico > div > small').forEach((el, i) => { if (rotulos[i]) el.textContent = rotulos[i]; });
    setText('dash-resumo-maior-carga', maiorCarga);
    setText('dash-resumo-melhor-dia', melhorDia);
    setText('dash-resumo-madeiras', madeiras);
}

function renderRelatorioMensalDashboard() {
    const info = document.getElementById('dash-relatorio-mensal-info');
    if (!info) return;
    const periodo = getDashboardPeriodoSelecionado();
    const mesAtual = mesCompleto(periodo);
    if (!mesAtual) {
        info.textContent = 'Para salvar, escolha um mês inteiro no filtro.';
        return;
    }
    const relatoriosLocais = JSON.parse(localStorage.getItem('orquestra_financeiro_relatorios_mensais') || '{}');
    const salvo = dashboardData.relatoriosFinanceiros.find(item => item.id === mesAtual || item.mes === mesAtual) || relatoriosLocais[mesAtual];
    if (salvo) {
        info.textContent = `Salvo em ${new Date(salvo.salvoEm || Date.now()).toLocaleDateString('pt-BR')}: despesas ${formatBRL(salvo.despesas)}, resultado ${formatBRL(salvo.comparativoFinanceiro ?? salvo.faturamentoReal ?? 0)}.`;
        return;
    }
    info.textContent = `${formatDataBR(periodo.inicio)} a ${formatDataBR(periodo.fim)}, ainda não salvo.`;
}

window.visualizarRelatorioMensalDashboard = function() {
    const R = window.Relatorio;
    const periodo = getDashboardPeriodoSelecionado();
    const mesAtual = mesCompleto(periodo);
    const romaneios = dadosPeriodo('romaneios');
    const subprodutos = dadosPeriodo('subprodutos');
    const cargas = dadosPeriodo('entradas');
    const despesas = calcularDespesasDetalhadas(periodo.inicio, periodo.fim);
    const madeira = romaneios.reduce((acc, r) => acc + getValorRomaneio(r), 0);
    const volumeMadeira = romaneios.reduce((acc, r) => acc + getVolumeRomaneio(r), 0);
    const totalSubprodutos = subprodutos.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    const faturamento = madeira + totalSubprodutos;
    const tora = cargas.reduce((acc, e) => acc + (Number(e.volume) || 0), 0);
    const parte = (valor, total) => total > 0 ? `${R.numero(valor / total * 100, 1)}%` : '-';

    const porTipo = new Map();
    subprodutos.forEach(s => {
        const tipo = s.tipo || 'Subproduto';
        if (!porTipo.has(tipo)) porTipo.set(tipo, []);
        porTipo.get(tipo).push(s);
    });
    const receitas = [
        ['Madeira serrada', romaneios.length, `${R.numero(volumeMadeira, 3)} m³`, R.moeda(madeira), parte(madeira, faturamento)],
        ...[...porTipo.entries()].map(([tipo, vendas]) => {
            const total = vendas.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
            return [tipo, vendas.length, R.somarPorUnidade(vendas, s => s.quantidade, s => s.unidade), R.moeda(total), parte(total, faturamento)];
        })
    ];
    const quantidadePorCategoria = despesas.fontes.reduce((acc, f) => { acc[f.categoria] = (acc[f.categoria] || 0) + 1; return acc; }, {});
    const relatoriosLocais = JSON.parse(localStorage.getItem('orquestra_financeiro_relatorios_mensais') || '{}');
    const salvo = mesAtual ? (dashboardData.relatoriosFinanceiros.find(item => item.id === mesAtual || item.mes === mesAtual) || relatoriosLocais[mesAtual]) : null;
    const mudou = salvo && (Math.abs((salvo.despesas || 0) - despesas.total) >= 0.01 || Math.abs((salvo.faturamento || 0) - faturamento) >= 0.01);

    R.abrir({
        titulo: mesAtual ? 'Fechamento mensal' : 'Fechamento do período',
        periodo: R.periodo(periodo.inicio, periodo.fim),
        arquivo: `fechamento-${mesAtual || `${periodo.inicio}-a-${periodo.fim}`}`,
        kpis: [
            { rotulo: 'Faturamento', valor: R.moeda(faturamento), nota: `${romaneios.length} romaneio(s) e ${subprodutos.length} venda(s) de subproduto` },
            { rotulo: 'Despesas', valor: R.moeda(despesas.total), nota: `${despesas.quantidade} lançamento(s)` },
            { rotulo: 'Resultado', valor: R.moeda(faturamento - despesas.total), nota: faturamento > 0 ? `${parte(faturamento - despesas.total, faturamento)} do faturamento` : '' },
            { rotulo: 'Tora recebida', valor: `${R.numero(tora)} m³`, nota: `${cargas.length} carga(s)` }
        ],
        avisos: [mudou ? `Este mês foi salvo em ${new Date(salvo.salvoEm || Date.now()).toLocaleDateString('pt-BR')} com faturamento de ${R.moeda(salvo.faturamento)} e despesas de ${R.moeda(salvo.despesas)}. Os valores abaixo são os de hoje.` : ''],
        secoes: [
            { titulo: 'O que entrou', colunas: ['Origem', { t: 'Vendas', num: true }, { t: 'Quantidade', num: true }, { t: 'Valor', num: true }, { t: 'Parte', num: true }],
                linhas: receitas, total: ['Faturamento', romaneios.length + subprodutos.length, '', R.moeda(faturamento), ''] },
            { titulo: 'O que saiu', colunas: ['Categoria', { t: 'Lançamentos', num: true }, { t: 'Valor', num: true }, { t: 'Parte', num: true }],
                linhas: Object.entries(despesas.porOrigem).sort((a, b) => b[1] - a[1]).map(([nome, valor]) => [nome, quantidadePorCategoria[nome] || 0, R.moeda(valor), parte(valor, despesas.total)]),
                total: ['Despesas', despesas.quantidade, R.moeda(despesas.total), ''], vazio: 'Nenhuma despesa no período.' }
        ]
    });
};
window.salvarRelatorioMensalDashboard = async function() {
    const periodo = getDashboardPeriodoSelecionado();
    const mesAtual = mesCompleto(periodo);
    if (!mesAtual) {
        // Um período parcial gravaria por cima do mês inteiro.
        alert('O relatório é salvo por mês inteiro. Escolha um mês no filtro.');
        return;
    }
    const resumo = getResumoFinanceiroLocal(periodo.inicio, periodo.fim);
    const romaneiosPeriodo = dashboardData.romaneios.filter(item => itemDentroPeriodo(item, periodo));
    const subprodutosPeriodo = dashboardData.subprodutos.filter(item => itemDentroPeriodo(item, periodo));
    const faturamento = romaneiosPeriodo.reduce((acc, r) => acc + getValorRomaneio(r), 0)
        + subprodutosPeriodo.reduce((acc, s) => acc + (Number(s.total) || 0), 0);
    const relatorios = JSON.parse(localStorage.getItem('orquestra_financeiro_relatorios_mensais') || '{}');
    relatorios[mesAtual] = {
        mes: mesAtual,
        inicio: periodo.inicio,
        fim: periodo.fim,
        despesas: resumo.despesas,
        faturamento,
        comparativoFinanceiro: faturamento - resumo.despesas,
        salvoEm: new Date().toISOString()
    };
    localStorage.setItem('orquestra_financeiro_relatorios_mensais', JSON.stringify(relatorios));
    if (window.FS) {
        await window.FS.setDoc('financeiro_relatorios_mensais', mesAtual, relatorios[mesAtual]);
        dashboardData.relatoriosFinanceiros = [
            { id: mesAtual, ...relatorios[mesAtual] },
            ...dashboardData.relatoriosFinanceiros.filter(item => item.id !== mesAtual && item.mes !== mesAtual)
        ];
    }
    renderRelatorioMensalDashboard();
    alert('Fechamento do mês salvo.');
};
