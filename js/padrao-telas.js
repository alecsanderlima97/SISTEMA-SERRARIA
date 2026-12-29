// Padrão das telas: ações no topo, "Mais" para o que se usa pouco, filtros recolhidos no celular
// e atalhos de teclado. Só reorganiza o que já existe: ids, permissões e funções não mudam.
(function () {
    'use strict';
    const $ = (sel, base = document) => base.querySelector(sel);
    const visivel = el => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    const telaAtiva = () => $('.view-section.active-section') || [...document.querySelectorAll('.view-section')].find(visivel);

    /* ---------- O que muda em cada tela ----------
       acoes: ficam à vista no topo | mais: vão para o menu "Mais"
       novo, buscar, imprimir: o que F2, F3 e F7 acionam | lista: aba onde a busca fica */
    const TELAS = {
        'view-dashboard': { novo: 'a[data-target="view-romaneio-v2"]', novoTexto: 'Abrir um romaneio', campo: '#dashFiltroMes' },
        'view-romaneio-v2': { novo: 'primeiro-campo', novoTexto: 'Ir para o primeiro campo do romaneio' },
        'view-cavaco': { novo: '#btnTabSubRecibo', novoTexto: 'Emitir recibo', lista: '#btnTabSubLancamentos' },
        'view-historico': { campo: '#filtroHistoricoCliente', imprimir: '#view-historico [onclick*="gerarRelatorioHistoricoMensal"]' },
        'view-clientes': { novo: '#btnTabClienteForm', novoTexto: 'Cadastrar cliente', lista: '#btnTabClienteLista' },
        'view-transportes': { novo: '#btnTabTranspForm', novoTexto: 'Cadastrar transportadora', lista: '#btnTabTranspLista' },
        'view-entrada': { novo: '#btnTabEntradaRegistro', novoTexto: 'Registrar carga de tora', lista: '#btnTabEntradaLista' },
        'view-produtos': { novo: '#btnTabProdForm', novoTexto: 'Cadastrar madeira', lista: '#btnTabProdLista' },
        'view-paletes': { novo: '#view-paletes .btn-primary', novoTexto: 'Lançar compra de madeira' },
        'view-estoque': {
            novo: '#btnTabEstoqueLancar', depoisNovo: '#subview-estoque-lancar .btn-primary', novoTexto: 'Lançar movimento', lista: '#btnTabEstoqueInventario', campo: '#buscaEstoque',
            acoes: ['[onclick*="falarBaixaEstoque"]', '[onclick*="escanearQrEstoque"]'],
            mais: ['[onclick*="abrirEtiquetasQrEstoque"]', '.inv-botao']
        },
        'view-frotas': {
            novo: '#btnTabFrotaForm', novoTexto: 'Cadastrar veículo ou máquina', campoNovo: '#veicModelo', lista: '#btnTabFrotaLista', campo: '#buscaFrota',
            mais: ['.estqr-bar [onclick*="imprimirEtiquetasQr"]']
        },
        'view-financeiro': { novo: '#view-financeiro [onclick*="novoLancamentoFinanceiro"]', novoTexto: 'Lançar uma conta à mão', imprimir: '#view-financeiro [onclick*="abrirRelatorioFinanceiro"]' },
        'view-rh': {
            novo: '#btnTabRHForm', novoTexto: 'Cadastrar funcionário', lista: '#btnTabRHLista',
            acoes: ['#btnToggleValoresRH', '#btnImportarHoleritesRH'],
            mais: ['#btnRelatorioHoleritesRH', '#btnRelacaoContadorRH']
        },
        'view-mapa': { novo: '#view-mapa [onclick*="novoMapaMato"]', novoTexto: 'Cadastrar mato' },
        'view-calculadora-comercial': {
            novo: '#btnCalcComNova', novoTexto: 'Nova simulação', salvar: '#btnCalcComSalvar', imprimir: '#btnCalcComPdf',
            acoes: ['#btnCalcComSalvar'],
            mais: ['#btnCalcComNova', '#btnCalcComWhatsApp', '#btnCalcComPdf']
        },
        'view-agenda': { novo: '#eventText', novoTexto: 'Escrever um compromisso' }
    };

    /* ---------- Topo da tela ---------- */
    function areaDeAcoes(tela) {
        const topo = $('.main-header', tela);
        if (!topo) return null;
        let area = $(':scope > .orq-acoes', topo);
        if (!area) {
            area = document.createElement('div');
            area.className = 'orq-acoes hide-on-print';
            topo.append(area);
        }
        return area;
    }

    function organizarTopo(id) {
        const cfg = TELAS[id], tela = document.getElementById(id);
        if (!cfg || !tela || (!cfg.acoes && !cfg.mais)) return;
        const area = areaDeAcoes(tela);
        if (!area) return;
        let mais = $(':scope > .orq-mais', area);
        (cfg.acoes || []).forEach(sel => {
            const botao = $(sel, tela);
            if (botao && botao.parentElement !== area) area.insertBefore(botao, mais || null);
        });
        (cfg.mais || []).forEach(sel => {
            const botao = $(sel, tela);
            if (!botao || botao.closest('.orq-mais-menu')) return;
            if (!mais) {
                mais = document.createElement('details');
                mais.className = 'orq-mais';
                mais.innerHTML = '<summary>Mais</summary><div class="orq-mais-menu"></div>';
                area.append(mais);
            }
            $('.orq-mais-menu', mais).append(botao);
        });
        tela.querySelectorAll('.estqr-bar').forEach(barra => { barra.hidden = !barra.children.length; });
    }

    /* ---------- Filtros recolhidos no celular ---------- */
    function recolherFiltros(caixa, fixos) {
        if (!caixa || caixa.classList.contains('orq-filtros')) return;
        caixa.classList.add('orq-filtros');
        fixos.forEach(sel => caixa.querySelectorAll(sel).forEach(el => el.closest('.orq-filtros > *')?.classList.add('orq-filtro-fixo')));
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'orq-filtros-botao';
        botao.textContent = 'Filtros';
        botao.setAttribute('aria-expanded', 'false');
        botao.addEventListener('click', () => {
            const aberto = caixa.classList.toggle('aberto');
            botao.textContent = aberto ? 'Esconder filtros' : 'Filtros';
            botao.setAttribute('aria-expanded', String(aberto));
        });
        const ultimo = [...caixa.querySelectorAll(':scope > .orq-filtro-fixo')].pop();
        ultimo ? ultimo.after(botao) : caixa.prepend(botao);
    }

    function prepararTelas() {
        Object.keys(TELAS).forEach(organizarTopo);
        ['btnTabClienteForm', 'btnTabTranspLista', 'btnTabProdLista'].forEach(id => document.getElementById(id)?.parentElement.classList.add('orq-abas'));

        // Cadastros abrem na lista; o formulário fica na aba seguinte.
        const lista = document.getElementById('btnTabClienteLista'), form = document.getElementById('btnTabClienteForm');
        if (lista && form && form.compareDocumentPosition(lista) & Node.DOCUMENT_POSITION_FOLLOWING) {
            form.before(lista);
            window.switchTabClientes?.('lista');
        }

        const historico = document.getElementById('filtroHistoricoCliente')?.closest('.input-group')?.parentElement;
        recolherFiltros(historico, ['#filtroHistoricoCliente']);

        recolherFiltros(document.getElementById('subRelBusca')?.closest('div[style*="flex-wrap"]'), ['#subRelBusca', '#subRelContador', ':scope > .btn-primary', ':scope > .btn-secondary']);

        const periodo = document.getElementById('dashFiltroMes')?.closest('.glass-panel');
        if (periodo && !periodo.classList.contains('orq-periodo')) {
            periodo.classList.add('orq-periodo');
            recolherFiltros(document.getElementById('dashFiltroMes').closest('.input-group').parentElement, ['#dashFiltroMes']);
        }

        // Totais de cada aba seguem a mesma faixa de indicadores.
        const faixa = (el, ...classes) => el?.classList.add('orq-faixa', ...classes);
        faixa(document.getElementById('dashboardResumoAnalitico'));
        faixa($('.rh-relatorio-kpi')?.parentElement);
        faixa(document.getElementById('descargaQtdTotal')?.parentElement?.parentElement, 'orq-faixa-solta');

        // Campos de texto longo usam a linha toda no celular.
        document.querySelectorAll('.view-section .grid-form > .input-group').forEach(grupo => {
            const campo = $('input, select, textarea', grupo);
            if (!campo) return;
            const texto = `${campo.id} ${grupo.textContent}`.toLowerCase();
            if (campo.matches('textarea') || campo.type === 'file' || /nome|raz[aã]o|logradouro|endere|e-?mail|descri|observa|fornecedor|cliente|foto/.test(texto)) grupo.classList.add('orq-largo');
        });
    }

    // Aba escolhida aparece inteira quando a fila de abas rola para o lado.
    document.addEventListener('click', e => {
        const fila = e.target.closest?.('.tabs-container, .orq-abas, .pal-modulo-abas, .calccom-tabs, .rom-tipo-abas, .fin-abas');
        const aba = fila && e.target.closest('button');
        if (aba && fila.scrollWidth > fila.clientWidth) fila.scrollTo({ left: aba.offsetLeft - fila.offsetLeft - (fila.clientWidth - aba.offsetWidth) / 2 });
    });

    /* ---------- Atalhos ---------- */
    const MODAIS = 'dialog[open], .modal-v2, .modal, [role="dialog"], [aria-modal="true"], .modal-overlay, .estqr-overlay';

    function modalAberto() {
        const abertos = [...document.querySelectorAll(MODAIS)].filter(el => {
            if (el.id === 'assistantPanel' || !visivel(el)) return false;
            const r = el.getBoundingClientRect();
            return r.width > 80 && r.height > 60 && r.bottom > 0 && r.right > 0 && r.left < innerWidth && getComputedStyle(el).opacity !== '0';
        });
        const camada = el => { let z = 0; for (let x = el; x && x !== document.body; x = x.parentElement) z = Math.max(z, Number(getComputedStyle(x).zIndex) || 0); return el.matches('dialog') ? 1e9 + z : z; };
        // O de cima: maior camada; em empate, o último da página (o mais interno quando um contém o outro).
        return abertos.sort((a, b) => camada(a) - camada(b)).pop() || null;
    }

    const rotulo = el => `${el.getAttribute('aria-label') || ''} ${el.title || ''} ${el.dataset.uiTooltip || ''} ${el.textContent}`.replace(/\s+/g, ' ').trim();

    function botaoFechar(caixa) {
        const botoes = [...caixa.querySelectorAll('button, a[role="button"], .close-modal, .modal-close')].filter(b => visivel(b) && !b.disabled);
        return botoes.find(b => /^(fechar|✕|×|x)\b|^[✕×]/i.test(rotulo(b)))
            || botoes.find(b => $('.fa-xmark, .fa-times', b) && !/remover|excluir|apagar|limpar/i.test(rotulo(b)))
            || botoes.find(b => /^(cancelar|voltar|sair)\b/i.test(rotulo(b)));
    }

    function fecharMenus() {
        const abertos = [...document.querySelectorAll('.orq-mais[open], .fin-mais[open], .financeiro-row-menu[open]')];
        abertos.forEach(d => { d.open = false; });
        return abertos.length > 0;
    }

    const ESCREVENDO = 'input:not([type="checkbox"], [type="radio"], [type="button"]), select, textarea, [contenteditable="true"]';

    function focarPrimeiroCampo(base) {
        const campo = [...base.querySelectorAll('input:not([type="hidden"], [type="file"], [type="checkbox"], [type="radio"]), select, textarea')]
            .find(c => visivel(c) && !c.disabled && !c.readOnly);
        campo?.focus();
        return !!campo;
    }

    const ACOES = {
        F1: () => abrirAjuda(),
        F2(tela, cfg) {
            if (!cfg?.novo) return avisar('Esta tela não tem cadastro novo.');
            if (cfg.novo === 'primeiro-campo') return focarPrimeiroCampo(tela);
            const alvo = $(cfg.novo);
            const item = alvo?.closest('.sidebar li');
            if (!alvo || (item && item.style.display === 'none') || (!item && !visivel(alvo) && !alvo.closest('.orq-mais-menu'))) return avisar('Não disponível para o seu acesso.');
            if (alvo.matches('input')) return alvo.focus();
            alvo.click();
            if (!item) setTimeout(() => {
                const abrir = cfg.depoisNovo && $(cfg.depoisNovo);
                if (visivel(abrir)) return abrir.click();
                const direto = cfg.campoNovo && $(cfg.campoNovo);
                if (visivel(direto)) direto.focus();
                else focarPrimeiroCampo(modalAberto() || tela);
            }, 60);
        },
        F3(tela, cfg) {
            const achar = () => [cfg?.campo && $(cfg.campo), ...tela.querySelectorAll('input[type="search"], input[placeholder^="Buscar" i], input[placeholder^="Pesquisar" i], input[placeholder^="Filtrar" i], input[placeholder^="Digite o nome" i], input[placeholder^="Mato, dono" i]')].find(visivel);
            let campo = achar();
            if (!campo && cfg?.lista && visivel($(cfg.lista))) { $(cfg.lista).click(); campo = achar(); }
            if (!campo) return avisar('Esta tela não tem busca.');
            campo.focus();
            campo.select?.();
        },
        F4(tela, cfg, caixa) {
            const base = caixa || tela;
            const doFoco = document.activeElement?.closest?.('form');
            const candidatos = [...((doFoco && base.contains(doFoco) ? doFoco : base).querySelectorAll('button')), ...base.querySelectorAll('button')]
                // Aba não é botão de salvar; fora de formulário e janela, só vale um "Salvar" ou "Finalizar" claro.
                .filter(b => visivel(b) && !b.disabled && !b.closest('.tabs-container, .orq-abas, .pal-modulo-abas, .calccom-tabs, .rom-tipo-abas, .fin-abas')
                    && (caixa || b.closest('form') || (/^(salvar|finalizar)\b/i.test(b.textContent.trim()) && !/^salvar por\b/i.test(b.textContent.trim()))));
            const salvar = (!caixa && cfg?.salvar && $(cfg.salvar))
                || candidatos.find(b => /^(salvar|gravar|registrar|lançar|lancar|finalizar|emitir|confirmar)\b/i.test(b.textContent.trim()))
                || candidatos.find(b => b.type === 'submit' && b.closest('form') && !/excluir|apagar|remover|buscar|filtrar/i.test(rotulo(b)));
            if (!salvar) return avisar('Nada para salvar nesta tela.');
            // Finalizar baixa o pátio: pela tecla, pede confirmação.
            if (/^(finalizar|emitir)\b/i.test(salvar.textContent.trim()) && !confirm(`${salvar.title || salvar.textContent.trim()}?`)) return;
            salvar.click();
        },
        F5: () => atualizarTela(),
        F6(tela, cfg, caixa, voltar) {
            const abas = [...tela.querySelectorAll('.tabs-container > button, .orq-abas > button, .pal-modulo-abas > button, .calccom-tabs > button, .rom-tipo-abas > button, .fin-abas > button')].filter(visivel);
            if (abas.length < 2) return avisar('Esta tela não tem abas.');
            const atual = abas.findIndex(b => b.getAttribute('aria-selected') === 'true' || /3px solid/.test(b.style.borderBottom));
            const alvo = abas[(atual + (voltar ? -1 : 1) + abas.length) % abas.length];
            alvo.click();
            alvo.focus();
            alvo.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        },
        F7(tela, cfg, caixa) {
            const base = caixa || tela;
            const alvo = (!caixa && cfg?.imprimir && $(cfg.imprimir))
                || [...base.querySelectorAll('button')].find(b => visivel(b) && (/^(imprimir|relat[oó]rio|gerar pdf|gerar relat)/i.test(b.textContent.trim()) || $('.fa-print', b)));
            alvo ? alvo.click() : avisar('Esta tela não tem relatório para imprimir.');
        },
        F8(tela) {
            const menu = [...tela.querySelectorAll('.orq-mais, .fin-mais')].find(visivel);
            if (!menu) return avisar('Esta tela não tem mais ações.');
            menu.open = !menu.open;
            (menu.open ? $('button, a', menu) : $('summary', menu))?.focus();
        },
        F9: () => abrirIrPara()
    };

    function atualizarTela() {
        const id = telaAtiva()?.id;
        if (!id || !window.SectionLoader?.reload) return;
        avisar('Atualizando os dados...');
        Promise.resolve(window.SectionLoader.reload(id))
            .then(tem => avisar(tem ? 'Dados atualizados.' : 'Esta tela já está atualizada.'))
            .catch(() => avisar('Não consegui atualizar. Confira a internet.'));
    }

    let avisoTimer;
    function avisar(texto) {
        let el = document.getElementById('orqAvisoAtalho');
        if (!el) {
            el = document.createElement('div');
            el.id = 'orqAvisoAtalho';
            el.className = 'hide-on-print';
            el.setAttribute('role', 'status');
            el.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100000;padding:9px 16px;border-radius:8px;background:#1f2937;color:#fff;font:600 .88rem Inter,sans-serif;max-width:calc(100vw - 32px)';
            document.body.append(el);
        }
        el.textContent = texto;
        el.hidden = false;
        clearTimeout(avisoTimer);
        avisoTimer = setTimeout(() => { el.hidden = true; }, 2200);
    }

    function criarDialogo(id, titulo, corpo) {
        const d = document.createElement('dialog');
        d.id = id;
        d.className = 'orq-dialogo hide-on-print';
        d.setAttribute('aria-labelledby', `${id}Titulo`);
        d.innerHTML = `<div class="orq-dialogo-topo"><h2 id="${id}Titulo">${titulo}</h2><button type="button" aria-label="Fechar">×</button></div>${corpo}`;
        $('.orq-dialogo-topo button', d).addEventListener('click', () => d.close());
        d.addEventListener('click', e => { if (e.target === d) d.close(); });
        document.body.append(d);
        return d;
    }

    function abrirAjuda() {
        document.getElementById('orqAtalhos')?.remove();
        const cfg = TELAS[telaAtiva()?.id];
        const linhas = [
            ['F1', 'Ver esta lista'],
            ['F2', 'Novo', cfg?.novoTexto],
            ['F3', 'Buscar'],
            ['F4', 'Salvar o que está aberto'],
            ['F5', 'Atualizar os dados da tela', 'Ctrl + F5 recarrega o sistema inteiro'],
            ['F6', 'Próxima aba', 'Shift + F6 volta para a anterior'],
            ['F7', 'Imprimir ou gerar relatório'],
            ['F8', 'Abrir o menu Mais'],
            ['F9', 'Ir para outra tela'],
            ['ESC', 'Fechar janela ou menu'],
            ['Enter', 'Próximo campo', 'Shift + Enter volta, Ctrl + Enter envia']
        ];
        criarDialogo('orqAtalhos', 'Atalhos do teclado', `<dl class="orq-teclas">${linhas.map(([t, d, o]) => `<div><dt><kbd>${t}</kbd></dt><dd>${d}${o ? `<small>${o}</small>` : ''}</dd></div>`).join('')}</dl>`).showModal();
    }

    const semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

    function abrirIrPara() {
        document.getElementById('orqIrPara')?.remove();
        const telas = [...document.querySelectorAll('.sidebar a[data-target]')]
            .filter(a => a.closest('li')?.style.display !== 'none')
            .map(a => ({ nome: a.textContent.replace(/\s+/g, ' ').trim(), link: a }));
        const d = criarDialogo('orqIrPara', 'Ir para', '<div class="orq-ir"><input type="text" placeholder="Digite o nome da tela" aria-label="Nome da tela" autocomplete="off"><ul></ul></div>');
        const campo = $('input', d), ul = $('ul', d);
        let achadas = [], atual = 0;
        const abrir = item => { if (!item) return; d.close(); item.link.click(); };
        const pintar = () => {
            achadas = telas.filter(t => semAcento(t.nome).includes(semAcento(campo.value.trim())));
            atual = Math.min(atual, Math.max(0, achadas.length - 1));
            ul.replaceChildren(...achadas.map((t, i) => {
                const li = document.createElement('li'), b = document.createElement('button');
                b.type = 'button';
                b.textContent = t.nome;
                b.className = i === atual ? 'atual' : '';
                b.addEventListener('click', () => abrir(t));
                li.append(b);
                return li;
            }));
            if (!achadas.length) { const p = document.createElement('p'); p.textContent = 'Nenhuma tela com esse nome.'; ul.append(p); }
            $('.atual', ul)?.scrollIntoView({ block: 'nearest' });
        };
        campo.addEventListener('input', () => { atual = 0; pintar(); });
        d.addEventListener('keydown', e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                atual = (atual + (e.key === 'ArrowDown' ? 1 : -1) + achadas.length) % (achadas.length || 1);
                pintar();
            } else if (e.key === 'Enter' && e.target === campo) {
                e.preventDefault();
                e.stopPropagation();
                abrir(achadas[atual]);
            }
        });
        pintar();
        d.showModal();
        campo.focus();
    }

    function aoTeclar(e) {
        if (e.isComposing || e.repeat || e.altKey || e.metaKey) return;
        if (e.key === 'Escape') {
            const caixa = modalAberto(), foco = document.activeElement;
            const menuContexto = visivel($('.menu-contexto, #menuContexto'));
            // Quem já tem ESC próprio age primeiro; aqui só entra se a janela continuar aberta.
            setTimeout(() => {
                if (menuContexto || fecharMenus()) return;
                if (caixa) {
                    if (caixa.isConnected && !caixa.matches('dialog') && visivel(caixa)) botaoFechar(caixa)?.click();
                    return;
                }
                const painel = document.getElementById('headerNotificationPanel');
                if (painel && !painel.hidden) return document.getElementById('btnCloseHeaderNotifications')?.click();
                if (foco?.matches?.(ESCREVENDO)) foco.blur();
            }, 0);
            return;
        }
        if (!ACOES[e.key] || e.ctrlKey) return;
        const tela = telaAtiva();
        // Sem tela aberta (login, acesso em análise) o navegador segue normal.
        if (!tela || document.getElementById('view-pendente')?.contains(tela)) return;
        e.preventDefault();
        const caixa = modalAberto();
        if (caixa && !['F1', 'F4', 'F7'].includes(e.key)) return avisar('Feche a janela aberta primeiro (ESC).');
        if (caixa?.matches('.orq-dialogo')) return caixa.close();
        fecharMenus();
        ACOES[e.key](tela, TELAS[tela.id], caixa, e.shiftKey);
    }

    /* ---------- Informação ao passar o mouse ---------- */
    function dicasDeAtalho() {
        Object.entries(TELAS).forEach(([id, cfg]) => {
            if (!cfg.novo || cfg.novo === 'primeiro-campo' || id === 'view-dashboard') return;
            const alvo = $(cfg.novo);
            if (alvo && !alvo.matches('input') && !alvo.dataset.uiTooltip) alvo.dataset.uiTooltip = `${alvo.title || cfg.novoTexto} (F2)`;
        });
    }

    // Texto cortado na tabela aparece inteiro ao passar o mouse.
    document.addEventListener('mouseover', e => {
        const cel = e.target.closest?.('.view-section td');
        if (!cel || cel.title || cel.dataset.uiTooltip || cel.scrollWidth <= cel.clientWidth + 2 || $('button', cel)) return;
        cel.title = cel.textContent.replace(/\s+/g, ' ').trim();
    }, true);

    function iniciar() {
        prepararTelas();
        dicasDeAtalho();
        const grupo = $('.header-actions-group');
        if (grupo && !$('.orq-tecla-botao', grupo)) {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'orq-tecla-botao hide-on-print';
            b.title = 'Ver os atalhos do teclado (F1)';
            b.innerHTML = '<i class="fa-regular fa-keyboard" aria-hidden="true"></i> Atalhos';
            b.addEventListener('click', abrirAjuda);
            grupo.prepend(b);
        }
        window.addEventListener('keydown', aoTeclar, true);
        document.addEventListener('click', e => {
            document.querySelectorAll('.orq-mais[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.orq-mais-menu')) d.open = false; });
        });
        document.addEventListener('app:section-change', e => organizarTopo(e.detail?.id));
        // Alguns botões do estoque e da frota são criados depois que a tela abre.
        const observar = new MutationObserver(() => ['view-estoque', 'view-frotas'].forEach(organizarTopo));
        document.querySelectorAll('#view-estoque, #view-frotas').forEach(t => observar.observe(t, { childList: true, subtree: true }));
    }

    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', iniciar) : iniciar();
})();
