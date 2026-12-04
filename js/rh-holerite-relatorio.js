const moeda = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = valor => {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
    const texto = String(valor ?? '').trim();
    if (!texto) return 0;
    const normalizado = texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto;
    return Number(normalizado) || 0;
};
const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[caractere]));

const estadoRelatorio = {
    historico: [],
    funcionarios: [],
    graficos: [],
    funcionarioId: '',
    metrica: 'valorLiquido'
};

const nomeFuncionario = funcionario => funcionario?.nome || funcionario?.nomeCompleto || funcionario?.nomeFuncionario || 'Cadastro sem nome';
const valorBrutoDo = registro => numero(registro?.valorBruto ?? registro?.totalProventos);

function competenciaDo(registro) {
    const competencia = String(registro?.competencia || '').match(/^(\d{4})-(\d{2})/);
    if (competencia) return competencia[0];
    const data = String(registro?.dataReferencia || registro?.importadoEm || '').match(/^(\d{4})-(\d{2})/);
    return data ? data[0] : '';
}

function rotuloCompetencia(valor) {
    const [ano, mes] = String(valor || '').split('-');
    return ano && mes ? `${mes}/${ano.slice(2)}` : valor || 'Sem data';
}

function chaveFuncionario(registro) {
    return String(registro?.funcionarioId || `nome:${String(registro?.funcionarioNome || '').trim().toUpperCase()}`);
}

function nomeDoRegistro(registro, funcionariosPorId = new Map()) {
    return nomeFuncionario(funcionariosPorId.get(registro?.funcionarioId)) !== 'Cadastro sem nome'
        ? nomeFuncionario(funcionariosPorId.get(registro?.funcionarioId))
        : (registro?.funcionarioNome || 'Cadastro sem nome');
}

function registrosFiltrados() {
    if (!estadoRelatorio.funcionarioId) return estadoRelatorio.historico;
    return estadoRelatorio.historico.filter(registro => chaveFuncionario(registro) === estadoRelatorio.funcionarioId);
}

function agruparPorMes(registros, metrica = 'valorLiquido', funcionariosPorId = new Map()) {
    const meses = [...new Set(registros.map(competenciaDo).filter(Boolean))].sort();
    const funcionarios = [...new Map(registros.map(registro => [chaveFuncionario(registro), nomeDoRegistro(registro, funcionariosPorId)])).entries()]
        .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
    const datasets = funcionarios.map(([id, nome]) => ({
        id,
        label: nome,
        data: meses.map(mes => registros
            .filter(registro => chaveFuncionario(registro) === id && competenciaDo(registro) === mes)
            .reduce((total, registro) => total + (metrica === 'valorBruto' ? valorBrutoDo(registro) : numero(registro[metrica])), 0))
    }));
    return { meses, funcionarios, datasets };
}

function destruirGraficos() {
    estadoRelatorio.graficos.forEach(grafico => { try { grafico.destroy(); } catch (_) { /* instancia ja encerrada */ } });
    estadoRelatorio.graficos = [];
}

function grafico(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof window.Chart !== 'function') return;
    estadoRelatorio.graficos.push(new window.Chart(canvas.getContext('2d'), {
        ...config,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            plugins: {
                legend: { labels: { color: '#dbe7ef', boxWidth: 12 } },
                tooltip: { callbacks: { label: contexto => `${contexto.dataset.label}: ${moeda(contexto.parsed.y)}` } }
            },
            scales: {
                x: { ticks: { color: '#cbd5e1' }, grid: { color: 'rgba(148,163,184,.12)' } },
                y: { beginAtZero: true, ticks: { color: '#cbd5e1', callback: valor => moeda(valor) }, grid: { color: 'rgba(148,163,184,.12)' } }
            },
            ...config.options
        }
    }));
}

function dadosResumo(registros) {
    return registros.reduce((total, registro) => ({
        salarioBase: total.salarioBase + numero(registro.salarioBase),
        vale: total.vale + numero(registro.vale),
        totalProventos: total.totalProventos + valorBrutoDo(registro),
        totalDescontos: total.totalDescontos + numero(registro.totalDescontos),
        valorLiquido: total.valorLiquido + numero(registro.valorLiquido)
    }), { salarioBase: 0, vale: 0, totalProventos: 0, totalDescontos: 0, valorLiquido: 0 });
}

function renderizarRelatorio() {
    const modal = document.getElementById('modalComparativoHoleritesRH');
    if (!modal) return;
    const funcionariosPorId = new Map(estadoRelatorio.funcionarios.map(funcionario => [funcionario.id, funcionario]));
    const registros = registrosFiltrados();
    const resumo = dadosResumo(registros);
    const porMes = agruparPorMes(registros, estadoRelatorio.metrica, funcionariosPorId);
    const tabela = document.getElementById('rhTabelaHoleriteComparativo');
    const vazio = document.getElementById('rhRelatorioHoleriteVazio');
    const graficos = document.getElementById('rhRelatorioHoleriteGraficos');
    const nomeMetrica = {
        valorLiquido: 'Valor líquido recebido',
        valorBruto: 'Valor total bruto',
        salarioBase: 'Salário-base',
        vale: 'Vale / adiantamento'
    }[estadoRelatorio.metrica] || 'Valor líquido recebido';

    document.getElementById('rhRelatorioTotalLiquido').textContent = moeda(resumo.valorLiquido);
    document.getElementById('rhRelatorioTotalProventos').textContent = moeda(resumo.totalProventos);
    document.getElementById('rhRelatorioTotalDescontos').textContent = moeda(resumo.totalDescontos);
    document.getElementById('rhRelatorioTotalVale').textContent = moeda(resumo.vale);
    document.getElementById('rhRelatorioMetricaLabel').textContent = nomeMetrica;

    if (!registros.length) {
        destruirGraficos();
        vazio.style.display = 'block';
        graficos.style.display = 'none';
        tabela.innerHTML = '<tr><td colspan="7" style="padding:24px;text-align:center;color:var(--text-muted);">Nenhum holerite importado para este filtro.</td></tr>';
        return;
    }

    vazio.style.display = 'none';
    graficos.style.display = 'grid';
    const paleta = ['#38bdf8', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#fb7185', '#2dd4bf', '#f97316', '#60a5fa', '#c084fc'];
    destruirGraficos();
    const datasets = porMes.datasets.map((dataset, index) => ({
        label: dataset.label,
        data: dataset.data,
        borderColor: paleta[index % paleta.length],
        backgroundColor: paleta[index % paleta.length],
        borderWidth: 2,
        tension: .25,
        fill: false
    }));
    grafico('rhChartHoleriteLiquido', {
        type: 'line',
        data: { labels: porMes.meses.map(rotuloCompetencia), datasets },
        options: { plugins: { title: { display: true, text: `${nomeMetrica} por mês`, color: '#f8fafc', font: { size: 14 } } } }
    });

    const resumoMes = porMes.meses.map(mes => registros.filter(registro => competenciaDo(registro) === mes).reduce((total, registro) => ({
        proventos: total.proventos + valorBrutoDo(registro),
        descontos: total.descontos + numero(registro.totalDescontos),
        liquido: total.liquido + numero(registro.valorLiquido)
    }), { proventos: 0, descontos: 0, liquido: 0 }));
    grafico('rhChartHoleriteResumo', {
        type: 'bar',
        data: {
            labels: porMes.meses.map(rotuloCompetencia),
            datasets: [
                { label: 'Valor bruto', data: resumoMes.map(item => item.proventos), backgroundColor: '#38bdf8' },
                { label: 'Descontos', data: resumoMes.map(item => item.descontos), backgroundColor: '#fb7185' },
                { label: 'Líquido recebido', data: resumoMes.map(item => item.liquido), backgroundColor: '#34d399' }
            ]
        }
    });

    tabela.innerHTML = [...registros].sort((a, b) => `${competenciaDo(b)}-${nomeDoRegistro(b, funcionariosPorId)}`.localeCompare(`${competenciaDo(a)}-${nomeDoRegistro(a, funcionariosPorId)}`, 'pt-BR'))
        .map(registro => `<tr><td>${escapar(rotuloCompetencia(competenciaDo(registro)))}</td><td>${escapar(nomeDoRegistro(registro, funcionariosPorId))}</td><td>${moeda(registro.salarioBase)}</td><td>${moeda(registro.vale)}</td><td>${moeda(valorBrutoDo(registro))}</td><td>${moeda(registro.totalDescontos)}</td><td style="font-weight:800;color:#34d399">${moeda(registro.valorLiquido)}</td></tr>`).join('');
}

function preencherFiltros() {
    const select = document.getElementById('rhRelatorioFuncionario');
    if (!select) return;
    const nomes = new Map();
    estadoRelatorio.funcionarios.forEach(funcionario => nomes.set(funcionario.id, nomeFuncionario(funcionario)));
    estadoRelatorio.historico.forEach(registro => nomes.set(chaveFuncionario(registro), registro.funcionarioNome || 'Cadastro sem nome'));
    select.innerHTML = '<option value="">Todos os funcionários</option>' + [...nomes.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([id, nome]) => `<option value="${escapar(id)}">${escapar(nome)}</option>`).join('');
    select.value = estadoRelatorio.funcionarioId;
    const metrica = document.getElementById('rhRelatorioMetrica');
    if (metrica) metrica.value = estadoRelatorio.metrica;
}

function modalHtml() {
    if (document.getElementById('modalComparativoHoleritesRH')) return;
    const modal = document.createElement('div');
    modal.id = 'modalComparativoHoleritesRH';
    modal.className = 'modal-v2';
    modal.style.cssText = 'display:none;align-items:center;justify-content:center;z-index:12000;background:rgba(0,0,0,.82);padding:18px;';
    modal.innerHTML = `<style>.rh-relatorio-graficos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}.rh-relatorio-resumo{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}@media(max-width:760px){.rh-relatorio-graficos,.rh-relatorio-resumo{grid-template-columns:1fr}.rh-relatorio-graficos .glass-panel{min-height:260px}.rh-relatorio-graficos .rh-relatorio-canvas{height:220px!important}}</style><div class="modal-content-v2 card-v2" style="max-width:1180px;width:98%;max-height:94vh;overflow:auto;">
        <div class="modal-header-v2"><div><h2 style="margin:0"><i class="fa-solid fa-chart-column"></i> Comparativo mensal de holerites</h2><small style="color:var(--text-muted)">Veja quanto cada funcionário recebeu em cada competência importada.</small></div><button type="button" class="btn-close-v2" data-rh-relatorio-fechar>&times;</button></div>
        <div class="modal-body-v2">
            <div style="display:flex;gap:12px;align-items:end;flex-wrap:wrap;margin-bottom:16px;padding:14px;border:1px solid rgba(56,189,248,.24);border-radius:10px;background:rgba(56,189,248,.06);">
                <label style="flex:1;min-width:220px"><span style="display:block;margin-bottom:5px;color:var(--text-muted)">Funcionário</span><select id="rhRelatorioFuncionario" style="width:100%;padding:9px;border-radius:7px;"><option value="">Todos os funcionários</option></select></label>
                <label style="flex:1;min-width:220px"><span style="display:block;margin-bottom:5px;color:var(--text-muted)">Indicador do gráfico</span><select id="rhRelatorioMetrica" style="width:100%;padding:9px;border-radius:7px;"><option value="valorLiquido">Valor líquido recebido</option><option value="valorBruto">Valor total bruto</option><option value="salarioBase">Salário-base</option><option value="vale">Valor do vale</option></select></label>
            </div>
            <div id="rhRelatorioHoleriteVazio" style="display:none;padding:28px;text-align:center;color:var(--text-muted)">Nenhum holerite importado ainda.</div>
            <div id="rhRelatorioHoleriteGraficos" class="rh-relatorio-graficos">
                <div class="glass-panel" style="min-height:300px;padding:14px;"><h3 style="margin:0 0 10px">Recebimentos por mês <small id="rhRelatorioMetricaLabel"></small></h3><div class="rh-relatorio-canvas" style="height:260px"><canvas id="rhChartHoleriteLiquido" role="img" aria-label="Recebimentos mensais por funcionário"></canvas></div></div>
                <div class="glass-panel" style="min-height:300px;padding:14px;"><h3 style="margin:0 0 10px">Resumo mensal</h3><div class="rh-relatorio-canvas" style="height:260px"><canvas id="rhChartHoleriteResumo" role="img" aria-label="Resumo mensal de proventos, descontos e valor líquido"></canvas></div></div>
            </div>
            <div class="rh-relatorio-resumo" style="margin:16px 0;">
                <div class="glass-panel" style="padding:12px;border-left:3px solid #34d399"><small>Total líquido recebido</small><strong id="rhRelatorioTotalLiquido" style="display:block;font-size:1.12rem;color:#34d399;margin-top:4px">R$ 0,00</strong></div>
                <div class="glass-panel" style="padding:12px;border-left:3px solid #38bdf8"><small>Valor total bruto</small><strong id="rhRelatorioTotalProventos" style="display:block;font-size:1.12rem;color:#38bdf8;margin-top:4px">R$ 0,00</strong></div>
                <div class="glass-panel" style="padding:12px;border-left:3px solid #fb7185"><small>Total de descontos</small><strong id="rhRelatorioTotalDescontos" style="display:block;font-size:1.12rem;color:#fb7185;margin-top:4px">R$ 0,00</strong></div>
                <div class="glass-panel" style="padding:12px;border-left:3px solid #fbbf24"><small>Valor do vale</small><strong id="rhRelatorioTotalVale" style="display:block;font-size:1.12rem;color:#fbbf24;margin-top:4px">R$ 0,00</strong></div>
            </div>
            <div style="overflow:auto"><table class="package-table" style="min-width:760px;font-size:.82rem"><thead><tr><th>Competência</th><th>Funcionário</th><th>Salário-base</th><th>Valor do vale</th><th>Valor bruto</th><th>Descontos</th><th>Valor líquido</th></tr></thead><tbody id="rhTabelaHoleriteComparativo"></tbody></table></div>
        </div>
        <div class="modal-footer-v2" style="justify-content:flex-end"><button type="button" class="btn-secondary" data-rh-relatorio-fechar>Fechar</button></div>
    </div>`;
    document.body.appendChild(modal);
}

async function abrirRelatorio() {
    modalHtml();
    const modal = document.getElementById('modalComparativoHoleritesRH');
    modal.style.display = 'flex';
    const tabela = document.getElementById('rhTabelaHoleriteComparativo');
    tabela.innerHTML = '<tr><td colspan="7" style="padding:24px;text-align:center">Carregando histórico...</td></tr>';
    try {
        estadoRelatorio.historico = await window.FS.getCollection('holerites');
        estadoRelatorio.funcionarios = await window.FS.getCollection('funcionarios');
        preencherFiltros();
        renderizarRelatorio();
    } catch (error) {
        console.error('Relatorio mensal de holerites', error);
        tabela.innerHTML = `<tr><td colspan="7" style="padding:24px;text-align:center;color:#fb7185">Não foi possível carregar o histórico: ${escapar(error?.message || 'erro de leitura')}</td></tr>`;
    }
}

function fecharRelatorio() {
    const modal = document.getElementById('modalComparativoHoleritesRH');
    if (modal) modal.style.display = 'none';
    destruirGraficos();
}

function instalar() {
    modalHtml();
    if (document.documentElement.dataset.rhRelatorioHoleriteInstalado === '1') return;
    document.addEventListener('click', event => {
        if (event.target.closest('#btnRelatorioHoleritesRH')) {
            event.preventDefault();
            abrirRelatorio();
            return;
        }
        if (event.target.closest('[data-rh-relatorio-fechar]')) fecharRelatorio();
    });
    document.addEventListener('change', event => {
        if (event.target.closest('#rhRelatorioFuncionario')) {
            estadoRelatorio.funcionarioId = event.target.value;
            renderizarRelatorio();
        }
        if (event.target.closest('#rhRelatorioMetrica')) {
            estadoRelatorio.metrica = event.target.value;
            renderizarRelatorio();
        }
    });
    document.documentElement.dataset.rhRelatorioHoleriteInstalado = '1';
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
}

export { agruparPorMes, competenciaDo, dadosResumo };
