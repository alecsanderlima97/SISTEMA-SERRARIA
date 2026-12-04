const numero = valor => {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
    const texto = String(valor ?? '').trim();
    if (!texto) return 0;
    const normalizado = texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto;
    return Number(normalizado) || 0;
};

const moeda = valor => numero(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[caractere]));
const nomeFuncionario = funcionario => funcionario?.nome || funcionario?.nomeCompleto || funcionario?.nomeFuncionario || 'Cadastro sem nome';
const nomeNormalizado = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('pt-BR');

function competencia(registro) {
    const valor = String(registro?.competencia || registro?.dataReferencia || registro?.importadoEm || '');
    const match = valor.match(/^(\d{4})-(\d{2})/);
    return match ? match[0] : '';
}

function nomeMes(mes) {
    const [ano, numeroMes] = String(mes || '').split('-');
    if (!ano || !numeroMes) return mes || 'Mês selecionado';
    return new Date(Number(ano), Number(numeroMes) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function mesesDisponiveis(funcionarios, holerites) {
    const meses = new Set(holerites.map(competencia).filter(Boolean));
    funcionarios.forEach(funcionario => {
        (funcionario.horasExtras || []).forEach(item => {
            const mes = String(item.data || '').slice(0, 7);
            if (/^\d{4}-\d{2}$/.test(mes)) meses.add(mes);
        });
        (funcionario.historicoHorasExtras || []).forEach(item => {
            if (/^\d{4}-\d{2}$/.test(String(item.mes || ''))) meses.add(item.mes);
        });
    });
    return [...meses].sort().reverse();
}

function holeriteDoMes(holerites, funcionarioId, mes) {
    return holerites
        .filter(item => String(item.funcionarioId) === String(funcionarioId) && competencia(item) === mes)
        .sort((a, b) => String(b.importadoEm || b.id || '').localeCompare(String(a.importadoEm || a.id || '')))[0] || null;
}

function lancamentosHorasDoMes(funcionario, mes) {
    const abertos = (funcionario?.horasExtras || []).filter(item => String(item.data || '').slice(0, 7) === mes);
    const fechados = (funcionario?.historicoHorasExtras || [])
        .filter(item => String(item.mes || '') === mes)
        .flatMap(item => Array.isArray(item.lancamentos) ? item.lancamentos : []);
    return [...abertos, ...fechados];
}

function resumoHorasExtras(funcionario, mes) {
    const lancamentos = lancamentosHorasDoMes(funcionario, mes);
    if (lancamentos.length && typeof window !== 'undefined' && typeof window.calcularResumoHorasExtrasRH === 'function') {
        return window.calcularResumoHorasExtrasRH(funcionario, lancamentos);
    }
    if (lancamentos.length) {
        const normal = funcionario.valorHeNormal !== undefined ? numero(funcionario.valorHeNormal) : (numero(funcionario.salario) / 220) * 1.5;
        const especial = funcionario.valorHeEspecial !== undefined ? numero(funcionario.valorHeEspecial) : (numero(funcionario.salario) / 220) * 2;
        return lancamentos.reduce((total, item) => {
            const horas = numero(item.horas);
            const tarifa = item.tipo === 'ESPECIAL' ? especial : normal;
            return { horas: total.horas + horas, valor: total.valor + (horas * tarifa) + numero(item.adicional) };
        }, { horas: 0, valor: 0 });
    }
    const fechamentos = (funcionario?.historicoHorasExtras || []).filter(item => String(item.mes || '') === mes);
    return fechamentos.reduce((total, item) => ({
        horas: total.horas + numero(item.totalHoras),
        valor: total.valor + numero(item.totalValor)
    }), { horas: 0, valor: 0 });
}

function faltasDoMes(funcionario, mes) {
    return (funcionario?.faltas || []).filter(item => String(item.data || '').slice(0, 7) === mes);
}

function dadosHolerite(holerite) {
    return {
        salarioBase: numero(holerite?.salarioBase),
        proventos: numero(holerite?.valorBruto ?? holerite?.totalProventos),
        descontos: numero(holerite?.totalDescontos),
        liquido: numero(holerite?.valorLiquido),
        vale: numero(holerite?.vale),
        baseInss: numero(holerite?.baseInss),
        inss: numero(holerite?.inss),
        fgts: numero(holerite?.fgts),
        rubricas: Array.isArray(holerite?.rubricas) ? holerite.rubricas : [],
        matricula: holerite?.matricula || '',
        pis: holerite?.pis || '',
        cbo: holerite?.cbo || '',
        admissao: holerite?.admissao || '',
        dataReferencia: holerite?.dataReferencia || '',
        fonte: holerite?.fonte || ''
    };
}

function montarRelatorioRH(funcionarios = [], holerites = [], mes) {
    const linhas = funcionarios.map(funcionario => {
        const holerite = holeriteDoMes(holerites, funcionario.id, mes);
        const folha = dadosHolerite(holerite);
        const horas = resumoHorasExtras(funcionario, mes);
        const faltas = faltasDoMes(funcionario, mes);
        return {
            id: funcionario.id,
            nome: nomeFuncionario(funcionario),
            holerite,
            temHolerite: Boolean(holerite),
            ...folha,
            pagoEfetivo: holerite ? folha.liquido + folha.vale : null,
            horasExtras: horas.horas,
            valorHorasExtras: horas.valor,
            faltas: faltas.length,
            valorFaltas: faltas.reduce((total, item) => total + numero(item.valor), 0)
        };
    }).sort((a, b) => nomeNormalizado(a.nome).localeCompare(nomeNormalizado(b.nome), 'pt-BR'));

    const somar = campo => linhas.reduce((total, linha) => total + numero(linha[campo]), 0);
    return {
        mes,
        linhas,
        totalFuncionarios: linhas.length,
        funcionariosComHolerite: linhas.filter(linha => linha.temHolerite).length,
        pendentes: linhas.filter(linha => !linha.temHolerite).length,
        totalSalarioBase: somar('salarioBase'),
        totalBruto: somar('proventos'),
        totalDescontos: somar('descontos'),
        totalLiquido: somar('liquido'),
        totalVale: somar('vale'),
        totalPagoEfetivo: linhas.reduce((total, linha) => total + (linha.pagoEfetivo ?? 0), 0),
        totalHorasExtras: somar('horasExtras'),
        totalValorHorasExtras: somar('valorHorasExtras'),
        totalFaltas: somar('faltas'),
        totalValorFaltas: somar('valorFaltas'),
        totalBaseInss: somar('baseInss'),
        totalInss: somar('inss'),
        totalFgts: somar('fgts')
    };
}

const estado = {
    funcionarios: [],
    holerites: [],
    relatorio: null,
    mes: '',
    funcionarioId: '',
    graficos: []
};

function formatarHoras(valor) {
    const horas = numero(valor);
    const inteiras = Math.floor(horas);
    const minutos = Math.round((horas - inteiras) * 60);
    return minutos ? `${String(inteiras).padStart(2, '0')}:${String(minutos).padStart(2, '0')}h` : `${inteiras}h`;
}

function linhasFiltradas(relatorio) {
    if (!estado.funcionarioId) return relatorio.linhas;
    return relatorio.linhas.filter(linha => linha.id === estado.funcionarioId);
}

function resumoFiltrado(relatorio) {
    const linhas = linhasFiltradas(relatorio);
    const somar = campo => linhas.reduce((total, linha) => total + numero(linha[campo]), 0);
    return {
        totalFuncionarios: linhas.length,
        totalSalarioBase: somar('salarioBase'),
        totalBruto: somar('proventos'),
        totalDescontos: somar('descontos'),
        totalLiquido: somar('liquido'),
        totalVale: somar('vale'),
        totalPagoEfetivo: linhas.reduce((total, linha) => total + (linha.pagoEfetivo ?? 0), 0),
        totalHorasExtras: somar('horasExtras'),
        totalValorHorasExtras: somar('valorHorasExtras'),
        totalFaltas: somar('faltas'),
        totalValorFaltas: somar('valorFaltas'),
        totalBaseInss: somar('baseInss'),
        totalInss: somar('inss'),
        totalFgts: somar('fgts')
    };
}

function statusFerias(funcionario) {
    const inicio = funcionario?.feriasInicio ? new Date(`${funcionario.feriasInicio}T00:00:00`) : null;
    const fim = funcionario?.feriasFim ? new Date(`${funcionario.feriasFim}T23:59:59`) : null;
    if (!funcionario?.feriasDias && !inicio && !fim) return 'Sem registro';
    const agora = new Date();
    if (inicio && fim && agora >= inicio && agora <= fim) return 'Em férias';
    if (inicio && agora < inicio) return 'Programada';
    if (fim && agora > fim) return 'Encerrada';
    return 'Cadastrada';
}

function controleFeriasFaltas(funcionarios, mes) {
    return funcionarios.map(funcionario => {
        const faltas = faltasDoMes(funcionario, mes);
        return {
            id: funcionario.id,
            nome: nomeFuncionario(funcionario),
            feriasStatus: statusFerias(funcionario),
            feriasInicio: funcionario.feriasInicio || '',
            feriasFim: funcionario.feriasFim || '',
            feriasDias: numero(funcionario.feriasDias),
            faltas: faltas.length,
            valorFaltas: faltas.reduce((total, item) => total + numero(item.valor), 0)
        };
    }).sort((a, b) => nomeNormalizado(a.nome).localeCompare(nomeNormalizado(b.nome), 'pt-BR'));
}

function destruirGraficos() {
    estado.graficos.forEach(grafico => { try { grafico.destroy(); } catch (_) {} });
    estado.graficos = [];
}

function criarGrafico(id, config) {
    const canvas = document.getElementById(id);
    if (!canvas || typeof window.Chart !== 'function') return;
    estado.graficos.push(new window.Chart(canvas.getContext('2d'), {
        ...config,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: { legend: { labels: { color: '#dbe7ef' } } },
            scales: {
                x: { ticks: { color: '#cbd5e1' }, grid: { color: 'rgba(148,163,184,.12)' } },
                y: { beginAtZero: true, ticks: { color: '#cbd5e1' }, grid: { color: 'rgba(148,163,184,.12)' } }
            },
            ...config.options
        }
    }));
}

function atualizarGraficos(linhas, resumo) {
    destruirGraficos();
    criarGrafico('rhChartRelatorioFinanceiro', {
        type: 'bar',
        data: {
            labels: ['Bruto', 'Descontos', 'Líquido', 'Vale', 'Pago efetivo'],
            datasets: [{
                label: 'Valores da competência',
                data: [resumo.totalBruto, resumo.totalDescontos || 0, resumo.totalLiquido, resumo.totalVale, resumo.totalPagoEfetivo],
                backgroundColor: ['#22c55e', '#fb7185', '#34d399', '#fbbf24', '#06b6d4'],
                borderRadius: 5
            }]
        },
        options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: valor => moeda(valor) } } } }
    });
    criarGrafico('rhChartRelatorioHoras', {
        type: 'bar',
        data: {
            labels: linhas.map(linha => linha.nome.split(' ').slice(0, 2).join(' ')),
            datasets: [{ label: 'Horas extras', data: linhas.map(linha => linha.horasExtras), backgroundColor: '#a78bfa', borderRadius: 5 }]
        },
        options: { plugins: { legend: { display: false } }, scales: { y: { ticks: { callback: valor => formatarHoras(valor) } } } }
    });
}

function detalhesHolerite(linha) {
    if (!linha.temHolerite) return '<span style="color:#fbbf24;">Holerite pendente</span>';
    const rubricas = linha.rubricas.length
        ? linha.rubricas.map(item => `<li><strong>${escapar(item.codigo)}</strong> ${escapar(item.descricao)}: ${(Array.isArray(item.valores) ? item.valores : [item.valores]).filter(valor => valor !== undefined && valor !== '').map(moeda).join(' | ') || '-'}</li>`).join('')
        : '<li>Rubricas não detalhadas no arquivo importado.</li>';
    return `<details><summary style="cursor:pointer;color:#38bdf8;">Ver dados completos</summary><div style="margin-top:8px;line-height:1.5;"><div>Matrícula: ${escapar(linha.matricula || '-')} | PIS: ${escapar(linha.pis || '-')} | CBO: ${escapar(linha.cbo || '-')}</div><div>Admissão: ${escapar(linha.admissao || '-')} | Data de referência: ${escapar(linha.dataReferencia || '-')}</div><div>Base INSS: ${moeda(linha.baseInss)} | INSS: ${moeda(linha.inss)} | FGTS: ${moeda(linha.fgts)}</div><div style="margin-top:5px;"><strong>Rubricas</strong><ul style="margin:3px 0 0 18px;">${rubricas}</ul></div></div></details>`;
}

function renderizarTabela(linhas) {
    const tabela = document.getElementById('rhTabelaRelatorios');
    if (!tabela) return;
    if (!linhas.length) {
        tabela.innerHTML = '<tr><td colspan="10" style="padding:24px;text-align:center;color:var(--text-muted);">Nenhum funcionário encontrado para este filtro.</td></tr>';
        return;
    }
    tabela.innerHTML = linhas.map(linha => `<tr>
        <td><strong>${escapar(linha.nome)}</strong><div style="font-size:.74rem;margin-top:5px;">${detalhesHolerite(linha)}</div></td>
        <td style="color:${linha.temHolerite ? '#34d399' : '#fbbf24'};">${linha.temHolerite ? 'Holerite importado' : 'Pendente'}</td>
        <td>${linha.temHolerite ? moeda(linha.proventos) : '-'}</td>
        <td>${linha.temHolerite ? moeda(linha.liquido) : '-'}</td>
        <td>${linha.temHolerite ? moeda(linha.vale) : '-'}</td>
        <td style="font-weight:800;color:#06b6d4;">${linha.temHolerite ? moeda(linha.pagoEfetivo) : '-'}</td>
        <td>${formatarHoras(linha.horasExtras)}</td>
        <td>${moeda(linha.valorHorasExtras)}</td>
        <td>${linha.faltas}</td>
        <td>${moeda(linha.valorFaltas)}</td>
    </tr>`).join('');
}

function renderizarControleFeriasFaltas(linhas) {
    const tabela = document.getElementById('rhTabelaFeriasFaltas');
    if (!tabela) return;
    if (!linhas.length) {
        tabela.innerHTML = '<tr><td colspan="6" style="padding:20px;text-align:center;color:var(--text-muted);">Nenhum funcionário encontrado para este filtro.</td></tr>';
        return;
    }
    tabela.innerHTML = linhas.map(linha => {
        const periodo = linha.feriasInicio || linha.feriasFim
            ? `${linha.feriasInicio ? new Date(`${linha.feriasInicio}T12:00:00`).toLocaleDateString('pt-BR') : '-'} a ${linha.feriasFim ? new Date(`${linha.feriasFim}T12:00:00`).toLocaleDateString('pt-BR') : '-'}`
            : '-';
        const cor = linha.feriasStatus === 'Em férias' ? '#fbbf24' : '#cbd5e1';
        return `<tr><td><strong>${escapar(linha.nome)}</strong></td><td style="color:${cor};font-weight:700;">${linha.feriasStatus}</td><td>${periodo}</td><td>${linha.feriasDias || 0}</td><td>${linha.faltas}</td><td>${moeda(linha.valorFaltas)}</td></tr>`;
    }).join('');
}

function renderizarRelatorio() {
    if (!estado.relatorio) return;
    const resumo = resumoFiltrado(estado.relatorio);
    const linhas = linhasFiltradas(estado.relatorio);
    const set = (id, valor) => { const el = document.getElementById(id); if (el) el.textContent = valor; };
    set('rhRelatorioTotalFuncionarios', resumo.totalFuncionarios.toLocaleString('pt-BR'));
    set('rhRelatorioTotalSalarioBase', moeda(resumo.totalSalarioBase));
    set('rhRelatorioTotalBruto', moeda(resumo.totalBruto));
    set('rhRelatorioTotalDescontos', moeda(resumo.totalDescontos));
    set('rhRelatorioTotalLiquidoMensal', moeda(resumo.totalLiquido));
    set('rhRelatorioTotalValeMensal', moeda(resumo.totalVale));
    set('rhRelatorioTotalHoras', formatarHoras(resumo.totalHorasExtras));
    set('rhRelatorioTotalValorHoras', moeda(resumo.totalValorHorasExtras));
    set('rhRelatorioTotalBaseInss', moeda(resumo.totalBaseInss));
    set('rhRelatorioTotalInss', moeda(resumo.totalInss));
    set('rhRelatorioTotalFgts', moeda(resumo.totalFgts));
    set('rhRelatorioTotalPago', moeda(resumo.totalPagoEfetivo));
    set('rhRelatorioTotalFaltas', resumo.totalFaltas.toLocaleString('pt-BR'));
    set('rhRelatorioTotalValorFaltas', moeda(resumo.totalValorFaltas));
    renderizarTabela(linhas);
    const idsFiltrados = new Set(linhas.map(linha => linha.id));
    const funcionariosControle = estado.funcionarios.filter(funcionario => idsFiltrados.has(funcionario.id));
    const controle = controleFeriasFaltas(funcionariosControle, estado.mes);
    renderizarControleFeriasFaltas(controle);
    set('rhRelatorioTotalFeriasAgora', controle.filter(linha => linha.feriasStatus === 'Em férias').length.toLocaleString('pt-BR'));
    set('rhRelatorioTotalDiasFerias', controle.reduce((total, linha) => total + linha.feriasDias, 0).toLocaleString('pt-BR'));
    atualizarGraficos(linhas, resumo);
    const status = document.getElementById('rhRelatoriosStatus');
    if (status) status.textContent = `${estado.relatorio.funcionariosComHolerite} holerite(s) importado(s), ${estado.relatorio.pendentes} pendente(s) em ${nomeMes(estado.mes)}.`;
}

function preencherFiltros() {
    const meses = mesesDisponiveis(estado.funcionarios, estado.holerites);
    const seletorMes = document.getElementById('rhRelatoriosMes');
    const seletorFuncionario = document.getElementById('rhRelatoriosFuncionario');
    if (meses.length && !meses.includes(estado.mes)) estado.mes = meses[0];
    if (seletorMes) {
        seletorMes.innerHTML = meses.length ? meses.map(mes => `<option value="${mes}">${escapar(nomeMes(mes))}</option>`).join('') : '<option value="">Nenhuma competência encontrada</option>';
        seletorMes.value = estado.mes;
    }
    if (seletorFuncionario) {
        const atual = estado.funcionarioId;
        seletorFuncionario.innerHTML = '<option value="">Todos os funcionários</option>' + estado.funcionarios
            .slice().sort((a, b) => nomeNormalizado(nomeFuncionario(a)).localeCompare(nomeNormalizado(nomeFuncionario(b)), 'pt-BR'))
            .map(funcionario => `<option value="${escapar(funcionario.id)}">${escapar(nomeFuncionario(funcionario))}</option>`).join('');
        seletorFuncionario.value = estado.funcionarios.some(funcionario => funcionario.id === atual) ? atual : '';
    }
}

async function carregarRelatoriosRH() {
    const status = document.getElementById('rhRelatoriosStatus');
    if (!status || estado.carregando) return;
    estado.carregando = true;
    status.textContent = 'Carregando holerites, horas extras e faltas...';
    try {
        estado.funcionarios = await window.FS.getCollection('funcionarios');
        estado.holerites = await window.FS.getCollection('holerites');
        preencherFiltros();
        estado.relatorio = montarRelatorioRH(estado.funcionarios, estado.holerites, estado.mes);
        renderizarRelatorio();
    } catch (error) {
        console.error('Relatórios RH', error);
        status.textContent = `Não foi possível carregar os dados: ${error?.message || 'erro de leitura'}`;
    } finally {
        estado.carregando = false;
    }
}

function exportarRelatorio(acao) {
    if (!estado.relatorio || !window.DocActions?.[acao]) return;
    const painel = document.getElementById('panelRelatoriosRH');
    const nome = `relatorio-rh-${estado.mes || 'competencia'}`;
    const conteudo = painel?.innerHTML || '';
    window.DocActions[acao]({ title: `Relatório RH - ${nomeMes(estado.mes)}`, filename: nome, contentHtml: conteudo });
}

function instalar() {
    if (document.documentElement.dataset.rhRelatoriosInstalado === '1') return;
    const estilo = document.createElement('style');
    estilo.id = 'rh-relatorios-style';
    estilo.textContent = `
        #panelRelatoriosRH .rh-relatorio-kpi small { display:block; color:var(--text-muted); font-weight:700; line-height:1.35; }
        #panelRelatoriosRH .rh-relatorio-kpi strong { display:block; margin-top:7px; color:#172033; font-size:1.18rem; font-weight:900; line-height:1.25; overflow-wrap:anywhere; }
        #panelRelatoriosRH .rh-relatorio-kpi > small:last-child { margin-top:5px; font-size:.72rem; font-weight:500; }
        @media (max-width: 760px) {
            #view-rh .tabs-container { gap:4px !important; padding-bottom:8px !important; overflow:visible !important; }
            #view-rh .tabs-container > button { flex:1 1 auto; min-width:0; padding:8px 5px !important; font-size:.72rem !important; white-space:normal; text-align:center; justify-content:center; }
            #panelRelatoriosRH .rh-relatorios-graficos { grid-template-columns:1fr !important; }
            #panelRelatoriosRH .rh-relatorios-acoes { width:100%; }
            #panelRelatoriosRH .rh-relatorios-acoes button { flex:1; justify-content:center; white-space:nowrap; font-size:.74rem; padding-left:6px !important; padding-right:6px !important; }
            #panelRelatoriosRH .rh-relatorio-kpi strong { font-size:1.05rem; }
        }
    `;
    document.head.appendChild(estilo);
    document.addEventListener('change', event => {
        if (event.target.closest('#rhRelatoriosMes')) {
            estado.mes = event.target.value;
            estado.relatorio = montarRelatorioRH(estado.funcionarios, estado.holerites, estado.mes);
            renderizarRelatorio();
        }
        if (event.target.closest('#rhRelatoriosFuncionario')) {
            estado.funcionarioId = event.target.value;
            renderizarRelatorio();
        }
    });
    document.addEventListener('click', event => {
        if (event.target.closest('#btnAtualizarRelatoriosRH')) carregarRelatoriosRH();
        if (event.target.closest('#btnImprimirRelatoriosRH')) exportarRelatorio('printHtml');
        if (event.target.closest('#btnPdfRelatoriosRH')) exportarRelatorio('downloadPdf');
    });
    document.documentElement.dataset.rhRelatoriosInstalado = '1';
}

if (typeof window !== 'undefined') window.carregarRelatoriosRH = carregarRelatoriosRH;

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
}

export { dadosHolerite, montarRelatorioRH, resumoHorasExtras };
