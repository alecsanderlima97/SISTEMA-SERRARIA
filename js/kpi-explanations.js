(function () {
    'use strict';

    const SELECTOR_CARDS = [
        '.kpi-card',
        '.patio-kpi-card',
        '.frel-kpi',
        '.radar-kpi',
        '.rm-kpis > div',
        '.calccom-kpi',
        '.calccom-total-block',
        '.calccom-net-block',
        '.rh-relatorio-kpi',
        '#panelListaRH .rh-kpi-grid > .glass-panel',
        '#mapaResumoOperacional article'
    ].join(', ');

    const EXPLICACOES_POR_ID = {
        'dash-total-cargas': 'Quantidade de romaneios/cargas considerados no período selecionado do dashboard.',
        'dash-volume-total': 'Soma do volume em m³ das cargas de madeira serrada consideradas no período selecionado.',
        'dash-entrada-toras': 'Soma do volume em m³ das entradas e conferências de tora do período.',
        'dash-faturamento-geral': 'Faturamento de madeira serrada + faturamento de cavaco e pó de serra no período.',
        'dash-faturamento-madeira': 'Soma do valor total das vendas de madeira serrada no período.',
        'dash-faturamento-sub': 'Soma do valor total das vendas de cavaco, pó de serra e outros subprodutos no período.',
        'dash-volume-sub': 'Soma do volume em m³ vendido de cavaco, pó de serra e outros subprodutos.',
        'dash-rendimento-serraria': 'Percentual estimado pela fórmula: madeira serrada vendida ÷ tora recebida × 100.',
        'dash-total-clientes': 'Quantidade de clientes ativos no cadastro.',
        'dash-total-estoque': 'Quantidade de itens com saldo no estoque mínimo ou abaixo dele.',
        'dash-despesas-mes': 'Contas do Financeiro com vencimento no período + compras pagas à vista + salários proporcionais aos dias + horas extras + empreiteiros e descarregamento das cargas.',
        'dash-comparativo-financeiro': 'Resultado pela fórmula: faturamento total do período − despesas do período.',

        'frota-kpi-total': 'Quantidade total de veículos e máquinas cadastrados na frota.',
        'frota-kpi-serraria': 'Quantidade de veículos e máquinas cadastrados no setor Serraria.',
        'frota-kpi-florestal': 'Quantidade de veículos e máquinas cadastrados no setor Florestal.',
        'frota-kpi-terraplanagem': 'Quantidade de veículos e máquinas cadastrados no setor Terraplanagem.',

        'financeiroKpiVencidos': 'Soma dos documentos não pagos com vencimento anterior à data atual.',
        'financeiroKpiAberto': 'Soma dos documentos ainda em aberto, considerando os registros financeiros não pagos.',
        'financeiroKpiPagoMes': 'Soma das contas pagas no mês atual, sem repetir a nota e o comprovante do mesmo gasto.',
        'financeiroKpiQtd': 'Quantidade de registros financeiros cadastrados no sistema.',
        'financeiroKpiDespesas': 'Soma das contas com vencimento no período e das compras pagas à vista.',

        'rhKpiFuncionarios': 'Quantidade de funcionários cadastrados. A competência selecionada altera os valores dos holerites, mas mantém o quadro completo de funcionários para mostrar também pendências.',
        'rhKpiFerias': 'Quantidade de funcionários em férias hoje, conforme as datas de início e fim cadastradas.',
        'rhKpiSalarios': 'Soma do valor bruto (valorBruto ou totalProventos) dos holerites da competência selecionada. Em Mês em aberto, usa o último holerite importado de cada funcionário.',
        'rhKpiLiquido': 'Soma do valor líquido dos holerites da competência selecionada. Em Mês em aberto, usa os últimos holerites. Este valor não inclui o vale/adiantamento.',
        'rhKpiVales': 'Soma do vale/adiantamento dos holerites da competência selecionada. Em Mês em aberto, usa os últimos holerites; sem competência, considera o vale do cadastro.',
        'rhKpiPagoLiquidoVale': 'Valor de referência para o saque: total líquido dos holerites da competência + total de vales/adiantamentos da mesma competência.',
        'rhKpiHorasExtras': 'O card mostra o valor em reais das horas extras calculado pelos lançamentos abertos ou pelo fechamento selecionado. A linha menor mostra a quantidade de horas do mesmo período.',

        'rhRelatorioTotalFuncionarios': 'Quantidade de funcionários incluídos na competência e nos filtros atuais.',
        'rhRelatorioTotalSalarioBase': 'Soma do salário-base dos holerites da competência selecionada.',
        'rhRelatorioTotalBruto': 'Soma do valor bruto (valorBruto ou totalProventos) dos holerites da competência selecionada.',
        'rhRelatorioTotalDescontos': 'Soma do campo totalDescontos dos holerites da competência selecionada.',
        'rhRelatorioTotalLiquidoMensal': 'Soma do valorLiquido dos holerites da competência selecionada.',
        'rhRelatorioTotalValeMensal': 'Soma do vale/adiantamento dos holerites da competência selecionada.',
        'rhRelatorioTotalHoras': 'Soma da quantidade de horas extras lançadas na competência, conforme as tarifas aplicáveis.',
        'rhRelatorioTotalValorHoras': 'Soma do valor calculado das horas extras lançadas na competência.',
        'rhRelatorioTotalBaseInss': 'Soma da base de INSS informada nos holerites da competência.',
        'rhRelatorioTotalInss': 'Soma do INSS descontado nos holerites da competência.',
        'rhRelatorioTotalFgts': 'Soma do FGTS informado nos holerites da competência.',
        'rhRelatorioTotalPago': 'Total efetivamente pago pela fórmula: valor líquido do holerite + vale/adiantamento.',
        'rhRelatorioTotalFaltas': 'Quantidade de registros de faltas lançados na competência selecionada.',
        'rhRelatorioTotalValorFaltas': 'Soma dos valores de desconto informados nos registros de faltas da competência.',
        'rhRelatorioTotalFeriasAgora': 'Quantidade de funcionários cujo período de férias inclui a data de hoje.',
        'rhRelatorioTotalDiasFerias': 'Soma dos dias de férias cadastrados para os funcionários filtrados.',

        'calcComKpiOriginal': 'Preço médio ponderado: soma de preço original × quantidade de cada item ÷ volume total.',
        'calcComKpiImpostos': 'Valor das taxas calculado sobre a madeira da simulação, conforme o percentual informado.',
        'calcComKpiDesconto': 'Valor do desconto comercial calculado sobre a madeira, conforme o percentual informado.',
        'calcComKpiFinal': 'Preço médio por m³ depois da modalidade escolhida e antes do frete.',
        'calcComKpiLiquido': 'Valor médio por m³ depois de impostos e descontos, sem incluir frete.',
        'calcComKpiVolume': 'Soma das quantidades em m³ dos produtos adicionados à simulação.',
        'calcComKpiTotal': 'Total cobrado: produtos após impostos/descontos + frete por m³ × volume + outras despesas.',
        'calcComKpiLiquidoTotal': 'Total líquido: valor da madeira após impostos e descontos − frete total − outras despesas.',

        'lblTotalPacotes': 'Soma da quantidade de pacotes cadastrados no pátio.',
        'lblTotalVolume': 'Soma do volume em m³ dos pacotes cadastrados no pátio.',
        'lblPacotesHoje': 'Quantidade de pacotes da Classe 1 no pátio.',
        'lblVolumeHoje': 'Quantidade de pacotes da Classe 2 no pátio.',
        'lblPacotesClasse3': 'Quantidade de pacotes da Classe 3 no pátio.',
        'lblPecasSelecionadasPatio': 'Volume em m³ correspondente aos pacotes da Classe 1.',
        'lblTotalPecasPatio': 'Volume em m³ correspondente aos pacotes da Classe 2.'
    };

    const EXPLICACOES_POR_LABEL = [
        [/CUSTO TOTAL DA FROTA/, 'Soma dos custos de insumos + peças de manutenção no período e setor selecionados.'],
        [/INSUMOS.*DIESEL.*LUBRIFICANTE/, 'Soma dos custos de diesel e lubrificante. A linha auxiliar também mostra os litros de diesel registrados.'],
        [/PECAS EM MANUTENCOES/, 'Soma dos valores de peças lançadas nas manutenções do período.'],
        [/HORA DE LIGAR/, 'Quantidade de clientes cujo intervalo habitual de compra já foi ultrapassado.'],
        [/SUMIRAM/, 'Quantidade de clientes sem nova compra dentro do intervalo esperado, conforme o histórico.'],
        [/ATIVOS/, 'Quantidade de clientes classificados como ativos pelo histórico de compras.'],
        [/TOR[AÃ] RECEBIDA/, 'Soma da tora recebida em m³ pelos matos considerados no período.'],
        [/MADEIRA PRODUZIDA/, 'Soma da madeira produzida nos dias em que o mato da tora foi informado.'],
        [/MATO QUE MAIS RENDE/, 'Mato com maior aproveitamento estimado: madeira produzida ÷ tora recebida × 100.'],
        [/MATOS ATIVOS/, 'Quantidade de matos cadastrados que ainda não estão finalizados.'],
        [/EM CORTE/, 'Quantidade de matos com status Em corte.'],
        [/CARGAS VINCULADAS/, 'Quantidade de cargas vinculadas aos matos cadastrados.'],
        [/VOLUME EXTRA[IÍ]DO/, 'Soma do volume em m³ das cargas vinculadas aos matos cadastrados.'],
        [/SALDO ESTIMADO/, 'Volume estimado dos matos − volume já extraído, limitado a zero.'],
        [/CUSTO DE EXTRAC[AÃ]O/, 'Soma do total pago ou previsto aos empreiteiros nas cargas vinculadas.'],
        [/VENDIDOS ROMANEIO/, 'Quantidade de pacotes e volume já vinculados a romaneios de venda.'],
        [/TOTAL PCTS/, 'Soma da quantidade de pacotes cadastrados no pátio.'],
        [/TOTAL M[³3]/, 'Soma do volume em m³ dos pacotes cadastrados no pátio.'],
        [/CLASSE 1/, 'Quantidade e volume dos pacotes classificados como Classe 1.'],
        [/CLASSE 2/, 'Quantidade e volume dos pacotes classificados como Classe 2.']
    ];

    function normalizar(valor) {
        return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    }

    function obterTitulo(card) {
        const alvo = card.querySelector('.kpi-data p, .kpi-label, .frel-kpi > span, .radar-kpi span, .rm-kpis span, .calccom-kpi > span, .calccom-total-block > span, .calccom-net-block > span, .rh-relatorio-kpi small, .rh-kpi-grid small');
        return (alvo?.textContent || card.dataset.kpiTitle || 'Indicador').replace(/\s+/g, ' ').trim();
    }

    function obterExplicacaoPorId(card) {
        const elementos = card.matches('[id]') ? [card] : [...card.querySelectorAll('[id]')];
        for (const elemento of elementos) {
            if (EXPLICACOES_POR_ID[elemento.id]) return { id: elemento.id, texto: EXPLICACOES_POR_ID[elemento.id] };
        }
        return null;
    }

    function obterExplicacaoPorLabel(titulo) {
        const chave = normalizar(titulo);
        return EXPLICACOES_POR_LABEL.find(([padrao]) => padrao.test(chave))?.[1] || '';
    }

    function decorar(card) {
        if (!(card instanceof HTMLElement) || card.dataset.tooltipDisabled === 'true') return;
        const titulo = obterTitulo(card);
        const identificado = obterExplicacaoPorId(card);
        const explicacao = identificado?.texto || obterExplicacaoPorLabel(titulo) || 'Este indicador é atualizado pelos registros e filtros ativos nesta tela. A lista ou o relatório relacionado mostra os itens que compõem o resultado.';
        card.dataset.kpiTitle = titulo;
        card.dataset.kpiExplanation = explicacao;
        if (identificado?.id) card.dataset.kpiValueId = identificado.id;
        card.classList.add('kpi-explained');
        if (!card.hasAttribute('tabindex')) card.setAttribute('tabindex', '0');
    }

    function decorarTodos(root = document) {
        root.querySelectorAll?.(SELECTOR_CARDS).forEach(decorar);
        if (root.matches?.(SELECTOR_CARDS)) decorar(root);
    }

    function iniciar() {
        decorarTodos();
        if (document.body && !document.body.dataset.kpiExplanationsObserver) {
            const observer = new MutationObserver(mutations => mutations.forEach(mutation => {
                mutation.addedNodes.forEach(node => {
                    if (node.nodeType === Node.ELEMENT_NODE) decorarTodos(node);
                });
            }));
            observer.observe(document.body, { childList: true, subtree: true });
            document.body.dataset.kpiExplanationsObserver = '1';
        }
    }

    window.OrquestraKpiExplanations = { decorarTodos, explicacoes: EXPLICACOES_POR_ID };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar, { once: true });
    else iniciar();
})();
