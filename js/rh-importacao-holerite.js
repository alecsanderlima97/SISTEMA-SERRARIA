const MONEY_SOURCE = '\\d{1,3}(?:\\.\\d{3})*,\\d{2}';
const RX_MONEY = new RegExp(MONEY_SOURCE, 'g');

const semAcento = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normalizar = valor => semAcento(valor).replace(/\r\n?/g, '\n').toUpperCase().replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ').trim();
const normalizarNome = valor => normalizar(valor).replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const dinheiro = valor => Number(String(valor || '').replace(/\./g, '').replace(',', '.')) || 0;
const brl = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataIso = valor => {
    const m = String(valor || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};

function escapar(valor) {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function valoresMonetarios(texto) {
    return String(texto || '').match(RX_MONEY) || [];
}

function extrairTotais(bloco) {
    const antesDoRodape = bloco.split('DPCUCA')[0];
    const antesDasBases = antesDoRodape.split('SALARIO BASE')[0];
    const valores = valoresMonetarios(antesDasBases);
    const ultimos = valores.slice(-3);
    return {
        totalProventos: dinheiro(ultimos[0]),
        totalDescontos: dinheiro(ultimos[1]),
        valorLiquido: dinheiro(ultimos[2])
    };
}

function extrairRubricas(bloco) {
    return String(bloco || '').split(/\n+/).map(linha => normalizar(linha)).filter(linha => /^(?:\d{1,2}\s+)?\d{5}\s+/.test(linha))
        .map(linha => {
            const m = linha.match(/^(?:\d{1,2}\s+)?(\d{5})\s+(.+)$/);
            const valores = valoresMonetarios(linha).map(dinheiro);
            const descricao = (m?.[2] || '').replace(new RegExp(MONEY_SOURCE, 'g'), ' ').replace(/\s+/g, ' ').trim();
            return { codigo: m?.[1] || '', descricao, valores };
        });
}

function extrairVale(bloco) {
    const trecho = String(bloco || '').match(/(?:07504|ADIANTAMENTOS NO MES)[\s\S]*?(?=\n(?:\d{1,2}\s+)?\d{5}\b|\n(?:ASSINATURA|TOTAL|DPCUCA)|$)/)?.[0] || '';
    const valores = valoresMonetarios(trecho);
    return dinheiro(valores[valores.length - 1]);
}

function parseBloco(bloco, pagina, competenciaTexto = '') {
    const texto = normalizar(bloco).replace(/\s*\n\s*/g, '\n');
    const nomeMatch = texto.match(/(?:SALARIO DO MES\s+)?(\d{5})\s+([A-Z][A-Z0-9 '._/-]{5,}?)(?=\s+PIS:)/);
    if (!nomeMatch) return null;

    const nome = nomeMatch[2].replace(/\s+/g, ' ').trim();
    const dataMatch = texto.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
    const dataReferencia = dataIso(competenciaTexto || dataMatch?.[1]);
    const admissaoMatch = texto.match(/FUNCIONARIO DESDE:\s*(\d{2}\/\d{2}\/\d{4})/);
    const funcaoPorCargo = texto.match(/CARGO:\s*\d{4}\s+(.+?)(?=\s+(?:BANCO|AG\.|C\/C\.|$))/);
    const funcaoPorCabecalho = texto.match(/FUNCIONARIO DESDE:\s*\d{2}\/\d{2}\/\d{4}\s+(.+?)(?=CARGO:|BANCO:)/);
    const funcaoExtraida = funcaoPorCargo?.[1]?.trim();
    const salarioMatch = texto.match(new RegExp('SALARIO BASE\\s+(' + MONEY_SOURCE + ')'));
    const pisMatch = texto.match(/PIS:\s*([0-9.-]{8,20})/);
    const cboMatch = texto.match(/CBO:\s*([0-9-]+)/);
    const baseInssMatch = texto.match(new RegExp('(?:SAL\\.?\\s*CONTR\\.?\\s*INSS|BASE INSS)\\s+(' + MONEY_SOURCE + ')'));
    const fgtsMatch = texto.match(new RegExp('F\\.?G\\.?T\\.?S\\.?\\s+DO MES\\s+(' + MONEY_SOURCE + ')'));
    const inssLinha = texto.match(/09101\s+INSS S\/ SALARIOS[^\n]*/);
    const inssValores = valoresMonetarios(inssLinha?.[0] || '');
    const linhaBases = texto.match(/(?:EMPREGADOR|EMPREGADO)\s+([^\n]+)/);
    const inicioQuadroBases = texto.indexOf('SALARIO BASE');
    const fimQuadroBases = inicioQuadroBases >= 0 ? texto.indexOf('DPCUCA', inicioQuadroBases) : -1;
    const valoresQuadroBases = valoresMonetarios(texto.slice(inicioQuadroBases, fimQuadroBases >= 0 ? fimQuadroBases : undefined));
    const bases = valoresQuadroBases.length >= 4 ? valoresQuadroBases : valoresMonetarios(linhaBases?.[1] || '');
    const totais = extrairTotais(texto);

    return {
        chave: `${normalizarNome(nome)}|${dataReferencia.slice(0, 7)}`,
        nome,
        matricula: nomeMatch[1],
        pis: pisMatch?.[1] || '',
        cbo: cboMatch?.[1] || '',
        funcao: ((funcaoExtraida && !/^(?:BANCO|AG\.?|C\/C\.?)\s*:?[\s.]*$/i.test(funcaoExtraida))
            ? funcaoExtraida
            : (funcaoPorCabecalho?.[1] || '')).replace(/\s+/g, ' ').trim(),
        admissao: dataIso(admissaoMatch?.[1]),
        dataReferencia,
        competencia: dataReferencia ? dataReferencia.slice(0, 7) : '',
        salarioBase: bases[0] ? dinheiro(bases[0]) : dinheiro(salarioMatch?.[1]),
        baseInss: bases[1] ? dinheiro(bases[1]) : dinheiro(baseInssMatch?.[1]),
        fgts: bases[3] ? dinheiro(bases[3]) : dinheiro(fgtsMatch?.[1]),
        inss: dinheiro(inssValores[inssValores.length - 1]),
        vale: extrairVale(texto),
        ...totais,
        valorBruto: totais.totalProventos,
        rubricas: extrairRubricas(texto),
        pagina,
        fonte: 'PDF de holerite do escritorio contabil'
    };
}

function registrosDaPagina(texto, pagina) {
    const normalizado = normalizar(texto);
    const competenciaTexto = normalizado.match(/(?:^|\n)(\d{2}\/\d{2}\/\d{4})(?:\n|$)/)?.[1] || '';
    const marcadores = [...normalizado.matchAll(/(?:^|\n)(\d{5})\s+[A-Z][A-Z0-9 '._/-]{5,}?(?=\s+PIS:)/g)];
    return marcadores.map((marcador, indice) => {
        const inicio = marcador.index || 0;
        const fim = marcadores[indice + 1]?.index ?? normalizado.length;
        return parseBloco(normalizado.slice(inicio, fim), pagina, competenciaTexto);
    }).filter(Boolean);
}

export function parseHoleriteText(texto, pagina = 1) {
    const registros = registrosDaPagina(texto, pagina);
    const unicos = new Map();
    registros.forEach(registro => {
        const anterior = unicos.get(registro.chave);
        if (!anterior || registro.rubricas.length > anterior.rubricas.length) unicos.set(registro.chave, registro);
    });
    return [...unicos.values()];
}

async function extrairPaginasPdf(file) {
    if (!window.pdfjsLib) throw new Error('Leitor de PDF nao carregou. Atualize a pagina.');
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdfjs/pdf.worker.min.js';
    const bytes = new Uint8Array(await file.arrayBuffer());
    let pdf;
    try {
        pdf = await window.pdfjsLib.getDocument({ data: bytes }).promise;
    } catch (error) {
        if (error?.name !== 'PasswordException') throw error;
        const senha = window.prompt('Este holerite tem senha. Digite a senha para ler o arquivo:');
        if (!senha) throw new Error('PDF protegido por senha.');
        pdf = await window.pdfjsLib.getDocument({ data: bytes, password: senha }).promise;
    }
    const paginas = [];
    for (let numero = 1; numero <= pdf.numPages; numero += 1) {
        const content = await (await pdf.getPage(numero)).getTextContent();
        const linhas = new Map();
        content.items.filter(item => String(item.str || '').trim()).forEach(item => {
            const y = String(Math.round(Number(item.transform?.[5] || 0) / 3) * 3);
            if (!linhas.has(y)) linhas.set(y, []);
            linhas.get(y).push({ x: Number(item.transform?.[4] || 0), texto: String(item.str).trim() });
        });
        const texto = [...linhas.entries()].sort((a, b) => Number(b[0]) - Number(a[0]))
            .map(([, itens]) => itens.sort((a, b) => a.x - b.x).map(item => item.texto).join(' ')).join('\n');
        paginas.push(texto);
    }
    return { paginas, totalPaginas: pdf.numPages };
}

async function lerArquivo(file) {
    if (!/pdf$/i.test(file?.type || '') && !/\.pdf$/i.test(file?.name || '')) throw new Error('Envie um arquivo PDF.');
    const { paginas, totalPaginas } = await extrairPaginasPdf(file);
    const registros = paginas.flatMap((pagina, indice) => parseHoleriteText(pagina, indice + 1));
    const unicos = new Map();
    registros.forEach(registro => {
        const anterior = unicos.get(registro.chave);
        if (!anterior || registro.rubricas.length > anterior.rubricas.length) unicos.set(registro.chave, registro);
    });
    return { registros: [...unicos.values()], totalPaginas, textoExtraido: paginas.join('\n') };
}

function nomeParecido(a, b) {
    const primeiro = normalizarNome(a);
    const segundo = normalizarNome(b);
    if (!primeiro || !segundo) return false;
    if (primeiro === segundo) return true;
    const tokensA = new Set(primeiro.split(' '));
    const tokensB = new Set(segundo.split(' '));
    const comuns = [...tokensA].filter(token => token.length > 2 && tokensB.has(token)).length;
    return comuns >= Math.min(3, Math.min(tokensA.size, tokensB.size));
}

function localizarFuncionario(registro, funcionarios) {
    const porNome = funcionarios.find(funcionario => nomeParecido(
        registro.nome,
        funcionario.nome || funcionario.nomeCompleto || funcionario.nomeFuncionario
    ));
    if (porNome) return porNome;
    return null;
}

function nomeDoFuncionario(funcionario) {
    return funcionario?.nome || funcionario?.nomeCompleto || funcionario?.nomeFuncionario || 'Cadastro sem nome';
}

function atualizarStatusImportacao() {
    const status = document.getElementById('rhImportacaoHoleriteStatus');
    if (!status || !estadoImportacao.registros.length) return;
    const encontrados = estadoImportacao.correspondencias.filter(item => item.funcionario).length;
    const novos = estadoImportacao.correspondencias.filter(item => item.criarNovo && !item.funcionario).length;
    const duplicados = estadoImportacao.correspondencias.filter(item => item.duplicado).length;
    status.textContent = `${estadoImportacao.registros.length} holerite(s) identificado(s) em ${estadoImportacao.arquivo?.paginas || 0} pagina(s). ${encontrados} vinculado(s), ${novos} novo(s) para cadastrar, ${duplicados} ja importado(s). Confira a lista antes de aprovar.`;
}

function atualizarVinculoManual(indice, funcionarioId) {
    const item = estadoImportacao.correspondencias[indice];
    if (!item) return;
    item.criarNovo = false;
    item.funcionario = estadoImportacao.funcionarios.find(funcionario => funcionario.id === funcionarioId) || null;
    item.duplicado = Boolean(item.funcionario && estadoImportacao.historico.some(historico =>
        historico.funcionarioId === item.funcionario.id && historico.competencia === item.registro.competencia
    ));
    renderizarLista();
    atualizarStatusImportacao();
}

function marcarNovoCadastro(indice) {
    const item = estadoImportacao.correspondencias[indice];
    if (!item) return;
    item.funcionario = null;
    item.criarNovo = true;
    item.duplicado = false;
    renderizarLista();
    atualizarStatusImportacao();
}

let estadoImportacao = { arquivo: null, registros: [], funcionarios: [], historico: [], correspondencias: [], ordenacao: 'nome' };

function modalHtml() {
    if (document.getElementById('modalImportacaoHoleriteRH')) return;
    const modal = document.createElement('div');
    modal.id = 'modalImportacaoHoleriteRH';
    modal.className = 'modal-v2';
    modal.style.display = 'none';
    modal.innerHTML = `
      <div class="modal-content-v2 card-v2" style="max-width:1120px;width:96%;">
        <div class="modal-header-v2">
          <h2><i class="fa-solid fa-file-import"></i> Importar holerites do escritorio contabil</h2>
          <button type="button" class="btn-close-v2" id="btnFecharImportacaoHoleriteRH">&times;</button>
        </div>
        <div class="modal-body-v2">
          <div style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:14px;border:1px solid rgba(0,255,136,.25);border-radius:10px;background:rgba(0,255,136,.06);">
            <div><strong>Envie o PDF completo</strong><small style="display:block;color:var(--text-muted);margin-top:4px;">As duas vias de cada funcionario serao unificadas. Nada e gravado antes da aprovacao.</small></div>
            <input id="rhImportacaoHoleriteArquivo" type="file" accept="application/pdf,.pdf" hidden>
            <button type="button" class="btn-primary" id="btnSelecionarImportacaoHoleriteRH"><i class="fa-solid fa-file-arrow-up"></i> Selecionar PDF</button>
          </div>
          <div id="rhImportacaoHoleriteStatus" role="status" aria-live="polite" style="margin:12px 0;color:var(--text-muted);">Nenhum arquivo analisado.</div>
          <div id="rhImportacaoHoleriteOpcoes" style="display:none;gap:16px;flex-wrap:wrap;padding:10px 0;">
            <label><input type="checkbox" id="rhImportarSalario" checked> Atualizar salario-base</label>
            <label><input type="checkbox" id="rhImportarVale" checked> Atualizar vale</label>
            <label><input type="checkbox" id="rhImportarFuncao" checked> Atualizar funcao</label>
            <label><input type="checkbox" id="rhImportarAdmissao" checked> Atualizar admissao</label>
          </div>
          <div id="rhImportacaoHoleriteLista" style="overflow:auto;max-height:52vh;"></div>
        </div>
        <div class="modal-footer-v2" style="justify-content:flex-end;gap:10px;">
          <button type="button" class="btn-secondary" id="btnCancelarImportacaoHoleriteRH">Cancelar</button>
          <button type="button" class="btn-primary" id="btnAplicarImportacaoHoleriteRH" disabled><i class="fa-solid fa-check"></i> Aprovar e atualizar selecionados</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    document.getElementById('btnFecharImportacaoHoleriteRH').addEventListener('click', fecharModal);
    document.getElementById('btnCancelarImportacaoHoleriteRH').addEventListener('click', fecharModal);
    document.getElementById('btnSelecionarImportacaoHoleriteRH').addEventListener('click', () => document.getElementById('rhImportacaoHoleriteArquivo').click());
    document.getElementById('rhImportacaoHoleriteArquivo').addEventListener('change', event => analisarArquivo(event.target.files?.[0]));
    document.getElementById('btnAplicarImportacaoHoleriteRH').addEventListener('click', aplicarImportacao);
}

function abrirModal() {
    modalHtml();
    const modal = document.getElementById('modalImportacaoHoleriteRH');
    modal.style.display = 'flex';
    const arquivo = document.getElementById('rhImportacaoHoleriteArquivo');
    if (arquivo) arquivo.value = '';
    document.getElementById('rhImportacaoHoleriteStatus').textContent = 'Nenhum arquivo analisado.';
    document.getElementById('rhImportacaoHoleriteLista').innerHTML = '';
    document.getElementById('rhImportacaoHoleriteOpcoes').style.display = 'none';
    document.getElementById('btnAplicarImportacaoHoleriteRH').disabled = true;
}

function fecharModal() {
    const modal = document.getElementById('modalImportacaoHoleriteRH');
    if (modal) modal.style.display = 'none';
    estadoImportacao = { arquivo: null, registros: [], funcionarios: [], historico: [], correspondencias: [], ordenacao: 'nome' };
}

function renderizarLista() {
    const lista = document.getElementById('rhImportacaoHoleriteLista');
    const opcoes = document.getElementById('rhImportacaoHoleriteOpcoes');
    if (!lista) return;
    opcoes.style.display = estadoImportacao.correspondencias.length ? 'flex' : 'none';
    const linhas = estadoImportacao.correspondencias.map((item, index) => ({ item, index })).sort((a, b) => {
        if (estadoImportacao.ordenacao === 'competencia') return String(b.item.registro.competencia || '').localeCompare(String(a.item.registro.competencia || '')) || String(a.item.registro.nome || '').localeCompare(String(b.item.registro.nome || ''), 'pt-BR');
        const comparacao = String(a.item.registro.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').localeCompare(String(b.item.registro.nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''), 'pt-BR', { sensitivity: 'base' });
        return estadoImportacao.ordenacao === 'nome-desc' ? -comparacao : comparacao;
    });
    lista.innerHTML = `<div style="display:flex;justify-content:flex-end;align-items:center;gap:8px;margin:8px 0;"><label for="rhImportacaoOrdenacao" style="color:var(--text-muted);font-size:.8rem;">Ordenar lista</label><select id="rhImportacaoOrdenacao" style="padding:6px 8px;border-radius:6px;"><option value="nome"${estadoImportacao.ordenacao === 'nome' ? ' selected' : ''}>Nome A-Z</option><option value="nome-desc"${estadoImportacao.ordenacao === 'nome-desc' ? ' selected' : ''}>Nome Z-A</option><option value="competencia"${estadoImportacao.ordenacao === 'competencia' ? ' selected' : ''}>Competencia mais recente</option></select></div><table class="package-table" style="font-size:.82rem;min-width:980px;"><thead><tr><th></th><th>Funcionario</th><th>Competencia</th><th>Salario-base</th><th>Vale</th><th>Valor bruto</th><th>Descontos</th><th>Valor liquido</th><th>Status</th></tr></thead><tbody>${linhas.map(({ item, index }) => {
        const encontrado = item.funcionario;
        const duplicado = item.duplicado;
        const novoCadastro = item.criarNovo;
        const pronto = encontrado || novoCadastro;
        const status = !pronto ? '<span style="color:#fbbf24">Vincule ou cadastre</span>' : novoCadastro ? '<span style="color:#38bdf8">Novo cadastro</span>' : duplicado ? '<span style="color:#fbbf24">Ja importado</span>' : '<span style="color:#4ade80">Pronto</span>';
        const vinculo = encontrado
            ? `<small style="display:block;color:var(--text-muted)">${escapar(nomeDoFuncionario(encontrado))}</small>`
            : novoCadastro
                ? '<small style="display:block;color:#38bdf8">Sera criado; completar CPF e contato</small>'
                : `<select data-rh-import-funcionario="${index}" aria-label="Vincular ${escapar(item.registro.nome)}" style="max-width:230px;padding:6px;border-radius:6px;"><option value="">Selecionar cadastro...</option>${estadoImportacao.funcionarios.map(funcionario => `<option value="${escapar(funcionario.id)}">${escapar(nomeDoFuncionario(funcionario))}</option>`).join('')}</select><button type="button" class="btn-secondary" data-rh-import-novo="${index}" style="margin-top:6px;padding:5px 8px;font-size:.72rem;">Cadastrar novo</button>`;
        return `<tr><td>${pronto && !duplicado ? `<input type="checkbox" data-rh-import-index="${index}" checked>` : ''}</td><td><strong>${escapar(item.registro.nome)}</strong>${vinculo}</td><td>${escapar(item.registro.competencia || '-')}</td><td>${brl(item.registro.salarioBase)}</td><td>${brl(item.registro.vale)}</td><td>${brl(item.registro.valorBruto ?? item.registro.totalProventos)}</td><td>${brl(item.registro.totalDescontos)}</td><td style="font-weight:800;color:#4ade80">${brl(item.registro.valorLiquido)}</td><td>${status}</td></tr>`;
    }).join('')}</tbody></table>`;
    document.getElementById('btnAplicarImportacaoHoleriteRH').disabled = !estadoImportacao.correspondencias.some(item => (item.funcionario || item.criarNovo) && !item.duplicado);
}

async function analisarArquivo(file) {
    if (!file) return;
    const status = document.getElementById('rhImportacaoHoleriteStatus');
    status.textContent = `Lendo ${file.name}...`;
    try {
        const resultado = await lerArquivo(file);
        const funcionarios = await window.FS.getCollection('funcionarios');
        let historico = [];
        try { historico = await window.FS.getCollection('holerites'); } catch (_) { historico = []; }
        estadoImportacao = {
            arquivo: { nome: file.name, tamanho: file.size, paginas: resultado.totalPaginas },
            registros: resultado.registros,
            funcionarios,
            historico,
            correspondencias: resultado.registros.map(registro => {
                const funcionario = localizarFuncionario(registro, funcionarios);
                const duplicado = funcionario && historico.some(item => item.funcionarioId === funcionario.id && item.competencia === registro.competencia);
                return { registro, funcionario, duplicado };
            }),
            ordenacao: document.getElementById('rhImportacaoOrdenacao')?.value || 'nome'
        };
        atualizarStatusImportacao();
        renderizarLista();
    } catch (error) {
        console.error('Importacao de holerite', error);
        status.textContent = error?.message || 'Nao foi possivel ler este PDF.';
        document.getElementById('rhImportacaoHoleriteLista').innerHTML = '';
    }
}

async function aplicarImportacao() {
    const status = document.getElementById('rhImportacaoHoleriteStatus');
    const indices = [...document.querySelectorAll('[data-rh-import-index]:checked')].map(input => Number(input.dataset.rhImportIndex));
    if (!indices.length) return;
    const atualizarSalario = document.getElementById('rhImportarSalario')?.checked;
    const atualizarVale = document.getElementById('rhImportarVale')?.checked;
    const atualizarFuncao = document.getElementById('rhImportarFuncao')?.checked;
    const atualizarAdmissao = document.getElementById('rhImportarAdmissao')?.checked;
    const botao = document.getElementById('btnAplicarImportacaoHoleriteRH');
    botao.disabled = true;
    let salvos = 0;
    try {
        for (const index of indices) {
            const item = estadoImportacao.correspondencias[index];
            if ((!item?.funcionario && !item?.criarNovo) || item.duplicado) continue;
            const registro = item.registro;
            let funcionario = item.funcionario;
            const criandoFuncionario = !funcionario && item.criarNovo;
            if (criandoFuncionario) {
                const funcionarioId = await window.FS.addDoc('funcionarios', {
                    nome: registro.nome,
                    nascimento: '',
                    cpf: '',
                    rg: '',
                    contato: '',
                    funcao: registro.funcao || '',
                    admissao: registro.admissao || '',
                    salario: registro.salarioBase || 0,
                    vale: registro.vale || 0,
                    valorHeNormal: 0,
                    valorHeEspecial: 0,
                    formaPagamento: 'PIX',
                    dadosBancarios: '',
                    horasExtras: [],
                    faltas: [],
                    feriasInicio: '',
                    feriasFim: '',
                    observacao: 'Cadastro criado pela importacao do holerite. Completar CPF e contato.'
                });
                funcionario = { id: funcionarioId, nome: registro.nome };
                item.funcionario = funcionario;
                item.criarNovo = false;
            }
            const alteracoes = {};
            if (atualizarSalario && registro.salarioBase > 0) alteracoes.salario = registro.salarioBase;
            if (atualizarVale && registro.vale > 0) alteracoes.vale = registro.vale;
            if (atualizarFuncao && registro.funcao) alteracoes.funcao = registro.funcao;
            if (atualizarAdmissao && registro.admissao) alteracoes.admissao = registro.admissao;
            if (Object.keys(alteracoes).length && !criandoFuncionario) await window.FS.updateDoc('funcionarios', funcionario.id, alteracoes);
            await window.FS.addDoc('holerites', {
                funcionarioId: funcionario.id,
                funcionarioNome: nomeDoFuncionario(funcionario),
                competencia: registro.competencia,
                dataReferencia: registro.dataReferencia,
                arquivoNome: estadoImportacao.arquivo.nome,
                arquivoTamanho: estadoImportacao.arquivo.tamanho,
                paginasArquivo: estadoImportacao.arquivo.paginas,
                matricula: registro.matricula,
                pis: registro.pis,
                cbo: registro.cbo,
                funcao: registro.funcao,
                admissao: registro.admissao,
                salarioBase: registro.salarioBase,
                vale: registro.vale,
                baseInss: registro.baseInss,
                fgts: registro.fgts,
                inss: registro.inss,
                totalProventos: registro.totalProventos,
                valorBruto: registro.valorBruto ?? registro.totalProventos,
                totalDescontos: registro.totalDescontos,
                valorLiquido: registro.valorLiquido,
                rubricas: registro.rubricas,
                camposAtualizados: Object.keys(alteracoes),
                importadoEm: new Date().toISOString()
            });
            item.duplicado = true;
            estadoImportacao.historico.push({ funcionarioId: funcionario.id, competencia: registro.competencia });
            salvos += 1;
        }
        status.textContent = `${salvos} holerite(s) importado(s) e cadastro(s) atualizado(s).`;
        await window.recarregarFuncionariosRH?.();
        renderizarLista();
    } catch (error) {
        console.error('Salvamento de holerites', error);
        status.textContent = 'A importacao parou por um erro de salvamento. Confira os registros gravados antes de tentar novamente.';
    } finally {
        botao.disabled = false;
    }
}

function instalar() {
    modalHtml();
    if (document.documentElement.dataset.rhImportadorHoleriteInstalado === '1') return;
    document.addEventListener('click', event => {
        const botao = event.target.closest('#btnImportarHoleritesRH');
        if (!botao) return;
        event.preventDefault();
        abrirModal();
    });
    document.addEventListener('change', event => {
        const seletor = event.target.closest('[data-rh-import-funcionario]');
        if (seletor) {
            atualizarVinculoManual(Number(seletor.dataset.rhImportFuncionario), seletor.value);
            return;
        }
        const ordenacao = event.target.closest('#rhImportacaoOrdenacao');
        if (ordenacao) {
            estadoImportacao.ordenacao = ordenacao.value;
            renderizarLista();
        }
    });
    document.addEventListener('click', event => {
        const botaoNovo = event.target.closest('[data-rh-import-novo]');
        if (!botaoNovo) return;
        event.preventDefault();
        marcarNovoCadastro(Number(botaoNovo.dataset.rhImportNovo));
    });
    document.documentElement.dataset.rhImportadorHoleriteInstalado = '1';
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
}

export { extrairPaginasPdf, lerArquivo };
