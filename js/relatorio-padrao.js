// Relatório padrão do sistema. Cada aba monta só os dados; a folha, a prévia e os botões
// (Imprimir, PDF, WhatsApp) são sempre os mesmos.
//
// window.Relatorio.abrir({
//   titulo, periodo, filtros: ['Setor: Serraria'], arquivo, paisagem,
//   kpis: [{ rotulo, valor, nota }],
//   secoes: [{ titulo, colunas: ['Data', { t: 'Valor', num: true }], linhas: [[...]], total: [...], nota, vazio }],
//   graficos: [{ titulo, src }], avisos: ['...'], assinaturas: ['Responsável'], mensagem,
//   grande: letra maior (lista lida em pé, no pátio), semWhatsApp: esconde o envio (salários)
// })
// Uma célula pode ser texto (sempre escapado) ou { v, sub, forte, cor } — cor: verde, laranja, vermelho, apoio.
(function() {
    const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const moeda = valor => (Number(valor) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const numero = (valor, casas = 2) => (Number(valor) || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
    const data = iso => {
        const dia = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return dia ? `${dia[3]}/${dia[2]}/${dia[1]}` : '-';
    };
    function periodo(inicio, fim) {
        if (inicio && fim) return inicio === fim ? data(inicio) : `${data(inicio)} a ${data(fim)}`;
        if (inicio) return `A partir de ${data(inicio)}`;
        if (fim) return `Até ${data(fim)}`;
        return 'Todo o período';
    }
    // Quantidades de unidades diferentes não se somam: "120,00 m³ + 8,00 ton".
    function somarPorUnidade(itens, quantidade, unidade) {
        const totais = new Map();
        itens.forEach(item => {
            const chave = String(unidade(item) || 'm3').trim().toLowerCase().replace(/^m3$/, 'm³');
            totais.set(chave, (totais.get(chave) || 0) + (Number(quantidade(item)) || 0));
        });
        return [...totais.entries()].map(([un, qtd]) => `${numero(qtd)} ${un}`).join(' + ') || '0,00';
    }

    const CORES = new Set(['verde', 'laranja', 'vermelho', 'apoio']);
    function celula(valor, coluna, tag = 'td') {
        const obj = valor && typeof valor === 'object' ? valor : { v: valor };
        const classes = [coluna?.num ? 'num' : '', /^\d{2}\/\d{2}\/\d{4}$/.test(obj.v) ? 'dia' : '', obj.forte ? 'forte' : '', CORES.has(obj.cor) ? obj.cor : ''].filter(Boolean).join(' ');
        const texto = obj.v === '' || obj.v === null || obj.v === undefined ? (tag === 'td' && !obj.vazia ? '-' : '') : obj.v;
        return `<${tag}${classes ? ` class="${classes}"` : ''}${obj.colunas > 1 ? ` colspan="${Number(obj.colunas)}"` : ''}>${esc(texto)}${obj.sub ? `<small>${esc(obj.sub)}</small>` : ''}</${tag}>`;
    }
    function secaoHtml(secao) {
        const colunas = (secao.colunas || []).map(c => typeof c === 'string' ? { t: c } : c);
        const linhas = secao.linhas || [];
        const corpo = linhas.length
            ? linhas.map(linha => `<tr>${linha.map((valor, i) => celula(valor, colunas[i])).join('')}</tr>`).join('')
            : `<tr><td class="vazio" colspan="${colunas.length || 1}">${esc(secao.vazio || 'Nenhum registro no período.')}</td></tr>`;
        let coluna = 0;
        const total = secao.total ? `<tr class="total">${secao.total.map(valor => {
            const obj = valor && typeof valor === 'object' ? { ...valor } : { v: valor };
            const html = celula({ ...obj, vazia: true }, colunas[coluna + (obj.colunas || 1) - 1]);
            coluna += obj.colunas || 1;
            return html;
        }).join('')}</tr>` : '';
        return `<section class="rel-secao${linhas.length <= 12 ? ' rel-junta' : ''}">${secao.titulo ? `<h2>${esc(secao.titulo)}</h2>` : ''}
            <div class="rel-rolagem"><table><thead><tr>${colunas.map(c => celula(c.t, c, 'th')).join('')}</tr></thead><tbody>${corpo}${total}</tbody></table></div>
            ${secao.nota ? `<p class="rel-nota">${esc(secao.nota)}</p>` : ''}</section>`;
    }

    // Os estilos do sistema usam !important até em tabela e título: o ":is(.rel,#z#z)" e o "revert"
    // deixam a folha igual na prévia, na impressão e no PDF. Nenhum elemento tem o id "z".
    // O "div[style]" fica de fora: é o espaçador que a biblioteca de PDF põe antes do bloco que não cabe na página.
    const REGRAS = `
        & { display:block; box-sizing:border-box; width:100%; color:#1f2937; background:#fff; font:400 12.5px/1.4 Arial,Helvetica,sans-serif; text-align:left; letter-spacing:0; -webkit-text-size-adjust:100%; text-size-adjust:100%; }
        & *:where(:not(div[style])) { all:revert; box-sizing:border-box; }
        & .rel-topo { display:flex; justify-content:space-between; align-items:center; gap:20px; padding:0 0 10px; border-bottom:2px solid #0f766e; }
        & .rel-empresa { display:flex; align-items:center; gap:12px; min-width:0; }
        & .rel-empresa img { display:block; width:auto; height:auto; max-width:150px; max-height:52px; }
        & .rel-empresa b { display:block; font-size:12.5px; }
        & .rel-empresa span { display:block; color:#526071; font-size:11px; }
        & .rel-titulo { text-align:right; }
        & .rel-titulo h1 { margin:0; color:#1f2937; font:700 18px/1.2 Arial,Helvetica,sans-serif; }
        & .rel-titulo p { margin:3px 0 0; color:#1f2937; font-size:12.5px; }
        & .rel-filtros { margin:8px 0 0; color:#526071; font-size:11.5px; }
        & .rel-kpis { display:flex; flex-wrap:wrap; margin:12px 0 0; border:1px solid #d5dbe2; border-radius:6px; }
        & .rel-kpis > div { flex:1 1 150px; padding:8px 12px; border-left:1px solid #d5dbe2; }
        & .rel-kpis > div:first-child { border-left:0; }
        & .rel-kpis span { display:block; color:#526071; font-size:11px; }
        & .rel-kpis b { display:block; margin:1px 0 0; color:#1f2937; font-size:16px; }
        & .rel-kpis small { display:block; color:#526071; font-size:10.5px; }
        & .rel-aviso { margin:10px 0 0; padding:7px 10px; border-left:3px solid #b45309; background:#fdf6ec; color:#6b3a06; font-size:11.5px; }
        & .rel-graficos { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin:14px 0 0; break-inside:avoid; }
        & .rel-graficos figure { margin:0; }
        & .rel-graficos figcaption { margin:0 0 4px; font-weight:700; font-size:12px; }
        & .rel-graficos img { display:block; width:100%; height:auto; }
        & .rel-secao { margin:16px 0 0; }
        & .rel-junta { break-inside:avoid; }
        & .rel-secao h2 { margin:0 0 5px; color:#1f2937; font:700 13.5px/1.3 Arial,Helvetica,sans-serif; break-after:avoid; }
        & table { width:100%; border-collapse:collapse; }
        & thead { display:table-header-group; }
        & tr { break-inside:avoid; }
        & th { padding:5px 7px; border-bottom:1.5px solid #64748b; background:#f1f4f7; color:#334155; font-size:11px; font-weight:700; text-align:left; vertical-align:bottom; }
        & td { padding:5px 7px; border-bottom:1px solid #e1e6eb; color:#1f2937; font-size:12px; text-align:left; vertical-align:top; overflow-wrap:break-word; }
        & td small { display:block; color:#526071; font-size:10.5px; font-weight:400; }
        & .num { text-align:right; white-space:nowrap; overflow-wrap:normal; }
        & .num + :not(.num) { padding-left:20px; }
        & .dia { white-space:nowrap; }
        & .forte { font-weight:700; }
        & td.verde { color:#15603a; } & td.laranja { color:#8a4b08; } & td.vermelho { color:#b91c1c; } & td.apoio { color:#526071; }
        & .rel-grande td { font-size:15px; } & .rel-grande td small { font-size:12px; }
        & tr.total td { border-top:1.5px solid #64748b; border-bottom:0; background:#f1f4f7; font-weight:700; }
        & td.vazio { padding:18px; color:#526071; text-align:center; }
        & .rel-nota { margin:5px 0 0; color:#526071; font-size:11px; }
        & .rel-assinaturas { display:flex; justify-content:space-around; gap:36px; margin:56px 0 0; break-inside:avoid; }
        & .rel-assinaturas div { flex:0 1 260px; padding:5px 0 0; border-top:1px solid #1f2937; font-size:11.5px; text-align:center; }
        & .rel-rodape { margin:18px 0 0; padding:6px 0 0; border-top:1px solid #d5dbe2; color:#526071; font-size:10.5px; }`;
    const ESTILO = REGRAS.replace(/&/g, ':is(.rel,#z#z)').replace(/;(?=\s|})/g, ' !important;');
    const ESTILO_TELA = `html,body{margin:0;background:#fff}
        @media screen{body{padding:18px 20px 26px} :is(.rel,#z#z#z) .rel-rolagem{overflow-x:auto !important}}
        @media screen and (max-width:640px){body{padding:12px}
            :is(.rel,#z#z#z) .rel-topo{flex-wrap:wrap !important;gap:8px !important}
            :is(.rel,#z#z#z) .rel-titulo{flex:1 1 100% !important;text-align:left !important}
            :is(.rel,#z#z#z) .rel-kpis{display:grid !important;grid-template-columns:repeat(2,minmax(0,1fr)) !important;gap:1px !important;background:#d5dbe2 !important;overflow:hidden !important}
            :is(.rel,#z#z#z) .rel-kpis>div{border-left:0 !important;background:#fff !important}
            :is(.rel,#z#z#z) .rel-kpis>div:last-child:nth-child(odd){grid-column:1/-1 !important}
            :is(.rel,#z#z#z) .rel-graficos{grid-template-columns:minmax(0,1fr) !important}
            :is(.rel,#z#z#z) :is(th,td){padding:5px 4px !important}
            :is(.rel,#z#z#z) .rel-largo table{min-width:720px !important}}`;

    // Dois por linha, cada linha num bloco: a quebra de página nunca corta um gráfico no meio.
    const paresDeGraficos = lista => lista.reduce((pares, grafico, i) => (i % 2 ? pares[pares.length - 1].push(grafico) : pares.push([grafico]), pares), []);
    function montarHtml(rel) {
        const empresa = window.dadosSerrariaEmitente || {};
        const nome = empresa.nomeFantasia || empresa.nome || '';
        const detalhe = [empresa.cnpj ? `CNPJ ${empresa.cnpj}` : '', empresa.cidade || ''].filter(Boolean).join(' · ');
        const secoes = (rel.secoes || []).filter(Boolean);
        const largo = secoes.some(secao => (secao.colunas || []).length > 5);
        return `<style>${ESTILO}</style><div class="rel"><header class="rel-topo">
                <div class="rel-empresa"><img src="logo.png" alt="" onerror="this.remove()"><div><b>${esc(nome)}</b><span>${esc(detalhe)}</span></div></div>
                <div class="rel-titulo"><h1>${esc(rel.titulo)}</h1>${rel.periodo ? `<p>${esc(rel.periodo)}</p>` : ''}</div>
            </header>
            ${(rel.filtros || []).some(Boolean) ? `<p class="rel-filtros">${rel.filtros.filter(Boolean).map(esc).join(' · ')}</p>` : ''}
            ${rel.kpis?.length ? `<div class="rel-kpis">${rel.kpis.map(k => `<div><span>${esc(k.rotulo)}</span><b>${esc(k.valor)}</b>${k.nota ? `<small>${esc(k.nota)}</small>` : ''}</div>`).join('')}</div>` : ''}
            ${(rel.avisos || []).filter(Boolean).map(aviso => `<p class="rel-aviso">${esc(aviso)}</p>`).join('')}
            ${paresDeGraficos(rel.graficos || []).map(par => `<div class="rel-graficos">${par.map(g => `<figure><figcaption>${esc(g.titulo)}</figcaption><img src="${esc(g.src)}" alt="${esc(g.titulo)}"></figure>`).join('')}</div>`).join('')}
            <div class="${[largo ? 'rel-largo' : '', rel.grande ? 'rel-grande' : ''].filter(Boolean).join(' ')}">${secoes.map(secaoHtml).join('')}</div>
            ${rel.assinaturas?.length ? `<div class="rel-assinaturas">${rel.assinaturas.map(a => `<div>${esc(a)}</div>`).join('')}</div>` : ''}
            <p class="rel-rodape">Gerado em ${esc(new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }))} · Orquestra MAD360</p>
        </div>`;
    }
    const tituloDoArquivo = rel => [rel.titulo, rel.periodo].filter(Boolean).join(' - ');
    function paginaHtml(rel) {
        return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="${esc(document.baseURI)}"><title>${esc(tituloDoArquivo(rel))}</title><style>@page{size:A4 ${rel.paisagem ? 'landscape' : 'portrait'};margin:10mm}${ESTILO_TELA}</style></head><body>${montarHtml(rel)}</body></html>`;
    }

    // Prévia dentro de uma tela: mesma folha, na altura do conteúdo.
    function mostrarEm(quadro, rel) {
        quadro.onload = () => { quadro.style.height = '0'; quadro.style.height = `${quadro.contentDocument.documentElement.scrollHeight}px`; };
        quadro.srcdoc = paginaHtml(rel);
    }

    let atual = null;
    function documento() {
        return {
            title: tituloDoArquivo(atual),
            filename: atual.arquivo || tituloDoArquivo(atual),
            contentHtml: montarHtml(atual),
            layout: { largura: atual.paisagem ? 1240 : 860, orientacao: atual.paisagem ? 'landscape' : 'portrait' }
        };
    }
    function imprimir() {
        const folha = document.getElementById('relatorioFolha');
        folha?.contentWindow?.focus();
        folha?.contentWindow?.print();
    }
    async function comPdf(botao, acao) {
        const aviso = document.getElementById('relatorioAviso');
        const botoes = [...document.querySelectorAll('#relatorioJanela [data-rel]:not([data-rel="fechar"])')];
        botoes.forEach(b => { b.disabled = true; });
        botao.setAttribute('aria-busy', 'true');
        aviso.textContent = 'Gerando o PDF…';
        try {
            await acao(documento());
            aviso.textContent = '';
        } catch (error) {
            console.error('PDF do relatório', error);
            aviso.textContent = 'Não foi possível gerar o PDF. Use Imprimir e escolha "Salvar como PDF".';
        } finally {
            botoes.forEach(b => { b.disabled = false; });
            botao.removeAttribute('aria-busy');
        }
    }
    function garantirJanela() {
        let janela = document.getElementById('relatorioJanela');
        if (janela) return janela;
        janela = document.createElement('dialog');
        janela.id = 'relatorioJanela';
        janela.className = 'orq-dialogo rel-janela';
        janela.setAttribute('aria-labelledby', 'relatorioNome');
        janela.innerHTML = `<div class="orq-dialogo-topo"><h2 id="relatorioNome"></h2>
                <div class="orq-acoes">
                    <button type="button" class="rel-botao principal" data-rel="imprimir"><i class="fa-solid fa-print" aria-hidden="true"></i> Imprimir</button>
                    <button type="button" class="rel-botao" data-rel="pdf"><i class="fa-solid fa-file-pdf" aria-hidden="true"></i> PDF</button>
                    <button type="button" class="rel-botao" data-rel="whatsapp"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp</button>
                    <button type="button" class="rel-botao rel-fechar" data-rel="fechar" aria-label="Fechar relatório">×</button>
                </div></div>
            <p id="relatorioAviso" class="rel-status" role="status" aria-live="polite"></p>
            <iframe id="relatorioFolha" title="Prévia do relatório"></iframe>`;
        document.body.appendChild(janela);
        janela.addEventListener('click', event => {
            if (event.target === janela) return janela.close();
            const botao = event.target.closest('[data-rel]');
            if (!botao || botao.disabled) return;
            const acao = botao.dataset.rel;
            if (acao === 'fechar') janela.close();
            if (acao === 'imprimir') imprimir();
            if (acao === 'pdf') comPdf(botao, doc => window.DocActions.downloadPdf(doc));
            if (acao === 'whatsapp') comPdf(botao, async doc => {
                await window.DocActions.sendWhatsApp({ ...doc, message: atual.mensagem || `Segue o relatório: ${doc.title}. O PDF foi baixado no aparelho para anexar.` });
            });
        });
        // Ctrl+P com o relatório aberto imprime o relatório, não a tela de trás.
        const atalho = event => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') { event.preventDefault(); imprimir(); }
        };
        janela.addEventListener('keydown', atalho);
        janela.querySelector('iframe').addEventListener('load', event => {
            const dentro = event.target.contentWindow;
            dentro?.addEventListener('keydown', tecla => { if (tecla.key === 'Escape') janela.close(); else atalho(tecla); });
        });
        janela.addEventListener('close', () => { janela.querySelector('iframe').srcdoc = ''; });
        return janela;
    }
    function abrir(rel) {
        atual = rel;
        const janela = garantirJanela();
        janela.classList.toggle('paisagem', Boolean(rel.paisagem));
        janela.querySelector('[data-rel="whatsapp"]').hidden = Boolean(rel.semWhatsApp);
        document.getElementById('relatorioNome').textContent = rel.titulo;
        document.getElementById('relatorioAviso').textContent = '';
        document.getElementById('relatorioFolha').srcdoc = paginaHtml(rel);
        if (!janela.open) janela.showModal();
        janela.querySelector('[data-rel="imprimir"]').focus();
    }

    window.Relatorio = { abrir, mostrarEm, montarHtml, periodo, somarPorUnidade, moeda, numero, data };
})();
