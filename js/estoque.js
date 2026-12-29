// O Firebase carrega em paralelo para não bloquear os controles da tela.
let auth = null;
let db = null;
let doc = null;
let setDoc = null;
let validarSenhaOperacional = null;
import { gerarCodigosEstoque } from './estoque-comando-core.mjs?v=1';
import { minimoEstoque } from './dashboard-core.js?v=1';
const estoqueFirebasePronto = import('./firebase-init.js').then(modulo => {
    auth = modulo.auth;
    db = modulo.db;
    doc = modulo.doc;
    setDoc = modulo.setDoc;
    validarSenhaOperacional = modulo.validarSenhaOperacional;
    return modulo;
}).catch(error => {
    console.warn('Firebase do estoque ainda nao ficou disponivel:', error);
    return null;
});

// --- CONTROLE DE ESTOQUE SAAS PREMIUM & INTEGRADO ---
// Sincronizado com os módulos de Frotas (Manutenção de Peças e Insumos)
// Desenvolvido por: Orquestra.cs - sistemas industrial personalizado

console.log("Módulo de Estoque Premium: Inicializando almoxarifado unificado...");

const ESTOQUE_KEY = 'orquestra_estoque';
const MOV_KEY = 'orquestra_estoque_movimentacoes';
const TANQUE_DIESEL_KEY = 'orquestra_estoque_tanque_diesel';
const FROTA_KEY = 'orquestra_frota';
const FUNCIONARIOS_RH_KEY = 'orquestra_funcionarios';
const ESTOQUE_INICIALIZADO_KEY = 'orquestra_estoque_inicializado';

// Wave and cylinder tank animations for the liquid simulators
const styleTag = document.createElement('style');
styleTag.innerHTML = `
@keyframes waveAnim {
    0% { transform: translateX(0) scaleY(1); }
    50% { transform: translateX(-25%) scaleY(0.9); }
    100% { transform: translateX(-50%) scaleY(1); }
}
.category-card-estoque:hover {
    transform: translateY(-2px);
    border-color: var(--accent-color) !important;
    background: rgba(255, 255, 255, 0.05) !important;
}
.btn-tab-estoque:hover {
    color: var(--accent-color) !important;
}
.btn-tab-estoque.active {
    text-shadow: 0 0 10px rgba(107, 142, 35, 0.4);
}
.estoque-nf-panel input[type="file"] { width: 100%; box-sizing: border-box; }
.estoque-nf-status { padding: 11px 13px; border-radius: 8px; font-size: 0.86rem; border: 1px solid var(--panel-border); }
.estoque-nf-status.is-error { color: #fecaca; background: rgba(239, 68, 68, 0.12); border-color: rgba(239, 68, 68, 0.35); }
.estoque-nf-status.is-ok { color: #bbf7d0; background: rgba(34, 197, 94, 0.12); border-color: rgba(34, 197, 94, 0.35); }
.estoque-nf-preview { overflow-x: auto; border: 1px solid var(--panel-border); border-radius: 10px; }
.estoque-nf-preview table { width: 100%; min-width: 920px; border-collapse: collapse; font-size: 0.82rem; }
.estoque-nf-preview th { padding: 10px 8px; text-align: left; color: var(--text-muted); background: rgba(255,255,255,0.05); white-space: nowrap; }
.estoque-nf-preview td { padding: 9px 8px; border-top: 1px solid var(--panel-border); vertical-align: middle; }
.estoque-nf-preview input, .estoque-nf-preview select { max-width: 180px; padding: 7px 8px; border-radius: 6px; }
.estoque-nf-confidence { display: inline-flex; padding: 4px 7px; border-radius: 999px; font-size: 0.72rem; font-weight: 800; white-space: nowrap; }
.estoque-nf-confidence.high { color: #bbf7d0; background: rgba(34,197,94,0.14); }
.estoque-nf-confidence.low { color: #fde68a; background: rgba(234,179,8,0.14); }
@media (max-width: 700px) {
    .estoque-nf-upload { grid-template-columns: 1fr !important; }
    .estoque-nf-upload button { width: 100%; justify-content: center; }
}
#corpoTabelaEstoque tr {
    font-size: 0.86rem !important;
}
#corpoTabelaEstoque td {
    padding: 11px 8px !important;
    line-height: 1.25 !important;
}
#corpoTabelaEstoque td:nth-child(1) { width: 10%; }
#corpoTabelaEstoque td:nth-child(2) {
    width: 26%;
    min-width: 220px;
    font-size: 0.88rem !important;
}
#corpoTabelaEstoque td:nth-child(3) { width: 12%; }
#corpoTabelaEstoque td:nth-child(4),
#corpoTabelaEstoque td:nth-child(5),
#corpoTabelaEstoque td:nth-child(6),
#corpoTabelaEstoque td:nth-child(7) { width: 10%; }
#corpoTabelaEstoque td:nth-child(8) {
    width: 12%;
    min-width: 180px;
}
#corpoTabelaEstoque td:nth-child(8) > div {
    flex-wrap: nowrap !important;
    align-items: center;
}
#corpoTabelaEstoque .btn-action-card {
    white-space: nowrap;
}
`;
document.head.appendChild(styleTag);

// Dados padrões do Estoque se não existirem
const PADROES_ESTOQUE = [
    { id: 'est_01', nome: 'FILTRO DE AR DE MOTOR', categoria: 'FILTROS', quantidade: 15, unitario: 180.00, limite_alerta: 5 },
    { id: 'est_02', nome: 'FILTRO DE COMBUSTÍVEL', categoria: 'FILTROS', quantidade: 22, unitario: 90.00, limite_alerta: 5 },
    { id: 'est_03', nome: 'PASTILHA DE FREIO DIANTEIRA', categoria: 'PEÇAS', quantidade: 8, unitario: 320.00, limite_alerta: 3 },
    { id: 'est_04', nome: 'CORREIA DO ALTERNADOR', categoria: 'CORREIAS INDUSTRIAIS', quantidade: 12, unitario: 75.00, limite_alerta: 4 },
    { id: 'est_05', nome: 'ÓLEO LUBRIFICANTE 15W40', categoria: 'LUBRIFICANTES', quantidade: 250, unitario: 28.00, limite_alerta: 40 },
    { id: 'est_06', nome: 'ÓLEO HIDRÁULICO ISO 68', categoria: 'LUBRIFICANTES', quantidade: 400, unitario: 32.00, limite_alerta: 40 },
    { id: 'est_07', nome: 'GRAXA DE CHASSI MP2', categoria: 'LUBRIFICANTES', quantidade: 50, unitario: 24.00, limite_alerta: 10 },
    { id: 'est_08', nome: 'BICO INJETOR DIESEL', categoria: 'PEÇAS', quantidade: 6, unitario: 650.00, limite_alerta: 2 },
    { id: 'est_09', nome: 'DIESEL COMUM', categoria: 'DIESEL', quantidade: 3200, unitario: 5.89, limite_alerta: 1000 }
];

// Memória cache local para sincronização
let itensEstoque = [];
let movimentacoesEstoque = [];
let estoqueRenderTimer = null;
let filtroBuscaEstoque = '';
let categoriaAtiva = 'TODAS';

function obterUsuarioOperacaoEstoque() {
    const user = auth?.currentUser || window.auth?.currentUser || {};
    const data = window.App?.userData || {};
    return {
        uid: window.AppTenant?.getCurrentUserMeta?.().uid || user.uid || '',
        nome: data.nome || data.displayName || user.displayName || user.email || 'USUARIO DO SISTEMA',
        email: data.email || user.email || ''
    };
}

async function obterFuncionariosEstoque() {
    try {
        const cache = JSON.parse(localStorage.getItem(FUNCIONARIOS_RH_KEY) || '[]');
        if (cache.length) return cache;
    } catch {}
    if (window.FS?.getCollection) {
        try {
            const lista = await window.FS.getCollection('funcionarios');
            localStorage.setItem(FUNCIONARIOS_RH_KEY, JSON.stringify(lista.map(f => ({
                id: f.id,
                nome: f.nome,
                funcao: f.funcao,
                foto: f.foto || ''
            }))));
            return lista;
        } catch (error) {
            console.warn('Nao foi possivel carregar funcionarios para vinculo de EPI.', error);
        }
    }
    return [];
}

function agendarRenderEstoque(delay = 60) {
    clearTimeout(estoqueRenderTimer);
    estoqueRenderTimer = setTimeout(() => {
        itensEstoque = obterEstoque();
        renderizarEstoque();
        window.renderSimuladores();
        window.renderizarMovimentacoesEstoque();
        renderResumoEstoque();
    }, delay);
}

function obterEstoque() {
    if (itensEstoque && itensEstoque.length > 0) return itensEstoque.filter(item => item.ativo !== false);

    const local = JSON.parse(localStorage.getItem(ESTOQUE_KEY) || '[]');
    if (local.length > 0) {
        itensEstoque = local;
        return itensEstoque.filter(item => item.ativo !== false);
    }

    itensEstoque = PADROES_ESTOQUE.map(item => ({ ...item }));
    localStorage.setItem(ESTOQUE_KEY, JSON.stringify(itensEstoque));
    return itensEstoque;
}

// Atualiza so a copia local. Antes, gravava TODOS os itens no banco a partir desta copia:
// um aparelho com copia velha (ou com os itens padrao) sobrescrevia os saldos reais.
function salvarEstoque(dados) {
    itensEstoque = dados || [];
    localStorage.setItem(ESTOQUE_KEY, JSON.stringify(itensEstoque));
}

// Grava um item (cadastro/dados, sem mexer no saldo de outros aparelhos).
async function salvarItemEstoqueNuvem(item) {
    if (!window.FS || !item?.id) return;
    await window.FS.setDoc('estoque', item.id, item);
}

// Altera o saldo pelo banco (transacao) e atualiza a copia local com o valor real.
async function aplicarSaldoEstoque(item, delta, opcoes = {}) {
    if (!item) return null;
    let atualizado;
    if (window.FS?.ajustarQuantidadeEstoque) {
        atualizado = await window.FS.ajustarQuantidadeEstoque(item.id, delta, { itemBase: item, ...opcoes });
    } else {
        const quantidade = opcoes.absoluto !== undefined ? Number(opcoes.absoluto) : Number(item.quantidade || 0) + Number(delta || 0);
        atualizado = { ...item, ...(opcoes.campos || {}), quantidade, atualizadoEm: new Date().toISOString() };
    }
    const lista = JSON.parse(localStorage.getItem(ESTOQUE_KEY) || '[]');
    const base = lista.length ? lista : [...(itensEstoque || [])];
    const idx = base.findIndex(i => i.id === item.id);
    if (idx >= 0) base[idx] = { ...base[idx], ...atualizado }; else base.push(atualizado);
    salvarEstoque(base);
    Object.assign(item, atualizado);
    return atualizado;
}
window.aplicarSaldoEstoque = aplicarSaldoEstoque;

async function carregarDadosDoFirestore() {
    try {
        console.log("Almoxarifado: Sincronizando dados com o Firestore...");
        
        let estoqueDados = await window.FS.getCollection('estoque');
        const estoqueJaInicializado = localStorage.getItem(ESTOQUE_INICIALIZADO_KEY) === 'true';
        if (estoqueDados.length === 0 && !estoqueJaInicializado) {
            console.log("Inicializando estoque default no Firestore...");
            for (let item of PADROES_ESTOQUE) {
                await window.FS.setDoc('estoque', item.id, item);
            }
            estoqueDados = await window.FS.getCollection('estoque');
        }
        itensEstoque = estoqueDados;
        localStorage.setItem(ESTOQUE_KEY, JSON.stringify(itensEstoque));
        localStorage.setItem(ESTOQUE_INICIALIZADO_KEY, 'true');

        let movsDados = await window.FS.getCollection('estoque_movimentacoes');
        movsDados.sort((a, b) => new Date(b.criadoEm || 0) - new Date(a.criadoEm || 0));
        movimentacoesEstoque = movsDados;
        localStorage.setItem(MOV_KEY, JSON.stringify(movimentacoesEstoque));

        try {
            const configsEstoque = await window.FS.getCollection('estoque_config');
            const configTanque = configsEstoque.find(c => c.id === 'tanque_diesel_mestre');
            if (configTanque) {
                localStorage.setItem(TANQUE_DIESEL_KEY, JSON.stringify(configTanque));
            }
        } catch (configErr) {
            console.warn('Configuracao do tanque carregada apenas localmente:', configErr);
        }

        renderizarEstoque();
        window.renderSimuladores();
        window.renderizarMovimentacoesEstoque();
        renderResumoEstoque();
    } catch (err) {
        console.error("Erro na sincronização do estoque:", err);
    }
}

// --- INICIALIZAÇÃO ---
document.addEventListener('DOMContentLoaded', () => {
    inicializarEventosEstoque();
    window.switchTabEstoque('resumo');
    agendarRenderEstoque(0);
});

window.SectionLoader?.register('view-estoque', carregarDadosDoFirestore);

// Registrar eventos
function inicializarEventosEstoque() {
    const formItem = document.getElementById('formNovoItemEstoque');
    if (formItem) {
        formItem.addEventListener('submit', (e) => {
            e.preventDefault();
            salvarItemEstoque();
        });
    }

    const formMov = document.getElementById('formNovaMovimentacao');
    if (formMov) {
        formMov.addEventListener('submit', (e) => {
            e.preventDefault();
            salvarNovaMovimentacaoManual(e);
        });
    }

    const buscaMovimentacao = document.getElementById('buscaMovimentacao');
    if (buscaMovimentacao) buscaMovimentacao.addEventListener('input', window.renderizarMovimentacoesEstoque);
    const filtroMovTipo = document.getElementById('filtroMovTipo');
    if (filtroMovTipo) filtroMovTipo.addEventListener('change', window.renderizarMovimentacoesEstoque);

    document.getElementById('estCategoria')?.addEventListener('change', atualizarCamposLubrificanteEstoque);
    document.getElementById('estQtdGaloes')?.addEventListener('input', atualizarTotalLubrificanteEstoque);
    document.getElementById('estLitrosGalao')?.addEventListener('input', atualizarTotalLubrificanteEstoque);
    document.getElementById('estLitrosGalao')?.addEventListener('input', atualizarPrecoLitroEstoque);

    const formTanque = document.getElementById('formReabastecerTanqueEstoque');
    if (formTanque) {
        formTanque.addEventListener('submit', (e) => {
            e.preventDefault();
            window.salvarReabastecimentoTanqueEstoque();
        });
    }
}


// --- IMPORTACAO DE NF-E PARA ENTRADA DE ESTOQUE ---
let notaFiscalPendenteEstoque = null;

function escaparHtmlEstoque(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[caractere]));
}

function normalizarTextoEstoque(valor) {
    return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

function numeroNotaFiscalEstoque(valor) {
    const texto = String(valor ?? '').trim().replace(/\s/g, '');
    if (!texto) return 0;
    const convertido = texto.includes(',') && texto.includes('.') ? texto.replace(/\./g, '').replace(',', '.') : texto.replace(',', '.');
    const numero = Number(convertido);
    return Number.isFinite(numero) ? numero : 0;
}

function textoXmlEstoque(node, nome) {
    return node?.getElementsByTagName(nome)?.[0]?.textContent?.trim() || '';
}

function classificarItemNotaFiscalEstoque(descricao) {
    const nome = normalizarTextoEstoque(descricao);
    const regras = [
        { categoria: 'CORREIAS INDUSTRIAIS', palavras: ['CORREIA', 'ESTEIRA', 'ROLETE'], motivo: 'termo de correia/esteira' },
        { categoria: 'LUBRIFICANTES', palavras: ['LUBRIFIC', 'OLEO', 'GRAXA', 'HIDRAULICO', 'HIDRAULICA'], motivo: 'termo de lubrificante/oleo' },
        { categoria: 'FILTROS', palavras: ['FILTRO'], motivo: 'termo de filtro' },
        { categoria: 'SERRAS E FACAS P/ PICADOR', palavras: ['SERRA', 'FACA', 'LAMINA', 'DISCO DE CORTE'], motivo: 'termo de corte' },
        { categoria: "EPI'S", palavras: ['EPI', 'CAPACETE', 'LUVA', 'OCULOS', 'PROTETOR AURICULAR', 'BOTINA', 'MASCARA'], motivo: 'equipamento de protecao' },
        { categoria: 'DIESEL', palavras: ['DIESEL', 'COMBUSTIVEL', 'GASOLINA'], motivo: 'combustivel' },
        { categoria: 'ESCRITÓRIO', palavras: ['PAPEL', 'CANETA', 'TONER', 'IMPRESSORA'], motivo: 'material de escritorio' },
        { categoria: 'HIGIENE', palavras: ['SABAO', 'SABONETE', 'DETERGENTE', 'LIMPEZA'], motivo: 'material de higiene/limpeza' },
        { categoria: 'PEÇAS', palavras: ['ROLAMENTO', 'PARAFUSO', 'PORCA', 'MANCAL', 'BOMBA', 'VALVULA', 'PECAS', 'ACESSORIO'], motivo: 'peca ou acessorio' }
    ];
    const regra = regras.find(item => item.palavras.some(palavra => nome.includes(palavra)));
    return regra ? { categoria: regra.categoria, confianca: 'alta', motivo: regra.motivo } : { categoria: 'OUTROS', confianca: 'revisar', motivo: 'nenhuma palavra-chave encontrada' };
}

function analisarXmlNotaFiscalEstoque(xmlTexto, nomeArquivo) {
    const documento = new DOMParser().parseFromString(xmlTexto, 'application/xml');
    if (documento.querySelector('parsererror')) throw new Error('O arquivo XML esta invalido ou incompleto.');
    const infNFe = documento.getElementsByTagName('infNFe')[0] || documento;
    const emit = documento.getElementsByTagName('emit')[0];
    const dets = Array.from(documento.getElementsByTagName('det'));
    if (!dets.length) throw new Error('Nenhum item de produto foi encontrado nesta NF-e. Envie o XML autorizado da nota.');
    const itens = dets.map((det, indice) => {
        const prod = det.getElementsByTagName('prod')[0] || det;
        const descricao = textoXmlEstoque(prod, 'xProd') || `ITEM ${indice + 1}`;
        const quantidade = numeroNotaFiscalEstoque(textoXmlEstoque(prod, 'qCom') || textoXmlEstoque(prod, 'qTrib'));
        const unidade = textoXmlEstoque(prod, 'uCom') || textoXmlEstoque(prod, 'uTrib') || 'UN';
        const total = numeroNotaFiscalEstoque(textoXmlEstoque(prod, 'vProd'));
        const unitarioInformado = numeroNotaFiscalEstoque(textoXmlEstoque(prod, 'vUnCom'));
        const classificacao = classificarItemNotaFiscalEstoque(descricao);
        return { ordem: indice + 1, codigo: textoXmlEstoque(prod, 'cProd'), descricao, ncm: textoXmlEstoque(prod, 'NCM'), cfop: textoXmlEstoque(prod, 'CFOP'), unidade: unidade.toUpperCase(), quantidade, total, unitario: unitarioInformado || (quantidade ? total / quantidade : 0), ...classificacao, selecionado: true };
    });
    const id = infNFe.getAttribute?.('Id') || '';
    return {
        arquivo: nomeArquivo || 'NF-e.xml',
        numero: textoXmlEstoque(documento, 'nNF'),
        serie: textoXmlEstoque(documento, 'serie'),
        emitente: textoXmlEstoque(emit, 'xNome'),
        dataEmissao: textoXmlEstoque(documento, 'dhEmi') || textoXmlEstoque(documento, 'dEmi'),
        chave: id.replace(/^NFe/i, ''),
        itens
    };
}

function definirStatusNotaFiscalEstoque(texto, tipo = 'ok') {
    const el = document.getElementById('statusNotaFiscalEstoque');
    if (!el) return;
    el.className = `estoque-nf-status is-${tipo}`;
    el.style.display = 'block';
    el.textContent = texto;
}

function opcoesCategoriaNotaFiscalEstoque(categoriaSelecionada) {
    const select = document.getElementById('estCategoria');
    const categorias = select ? Array.from(select.options).map(opcao => ({ value: opcao.value, label: opcao.textContent })) : [];
    if (!categorias.some(item => item.value === categoriaSelecionada)) categorias.push({ value: categoriaSelecionada, label: categoriaSelecionada });
    return categorias.map(item => `<option value="${escaparHtmlEstoque(item.value)}" ${item.value === categoriaSelecionada ? 'selected' : ''}>${escaparHtmlEstoque(item.label)}</option>`).join('');
}

function renderizarPreviaNotaFiscalEstoque() {
    const el = document.getElementById('previaNotaFiscalEstoque');
    const nota = notaFiscalPendenteEstoque;
    if (!el || !nota) return;
    const identificacao = [nota.numero ? `NF ${nota.numero}` : 'NF sem numero', nota.serie ? `serie ${nota.serie}` : '', nota.emitente || 'Emitente nao informado'].filter(Boolean).join(' · ');
    el.style.display = 'block';
    el.innerHTML = `<div style="display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:12px;"><div><strong style="color:white;">${escaparHtmlEstoque(identificacao)}</strong><small style="display:block; color:var(--text-muted); margin-top:4px;">${escaparHtmlEstoque(nota.arquivo)}${nota.chave ? ` · chave ${escaparHtmlEstoque(nota.chave)}` : ''}</small></div><span style="color:var(--text-muted); font-size:0.82rem;">${nota.itens.length} item(ns) identificado(s)</span></div><div class="estoque-nf-preview"><table><thead><tr><th><input type="checkbox" id="checkTodosItensNotaFiscal" checked title="Selecionar todos"></th><th>PRODUTO</th><th>CODIGO / NCM</th><th>QTD.</th><th>UN.</th><th>VALOR UN.</th><th>CATEGORIA</th><th>CLASSIFICACAO</th></tr></thead><tbody>${nota.itens.map((item, indice) => `<tr><td><input type="checkbox" class="check-item-nota-fiscal" data-index="${indice}" ${item.selecionado ? 'checked' : ''}></td><td><input type="text" class="nf-descricao" data-index="${indice}" value="${escaparHtmlEstoque(item.descricao)}" aria-label="Descricao do item"></td><td style="color:var(--text-muted);">${escaparHtmlEstoque(item.codigo || '-')}<small style="display:block;">NCM ${escaparHtmlEstoque(item.ncm || '-')}</small></td><td><input type="number" class="nf-quantidade" data-index="${indice}" min="0.0001" step="0.0001" value="${item.quantidade}" aria-label="Quantidade"></td><td>${escaparHtmlEstoque(item.unidade)}</td><td><input type="number" class="nf-unitario" data-index="${indice}" min="0" step="0.0001" value="${(Number(item.unitario) || 0).toFixed(4)}" aria-label="Valor unitario"></td><td><select class="nf-categoria" data-index="${indice}" aria-label="Categoria">${opcoesCategoriaNotaFiscalEstoque(item.categoria)}</select></td><td><span class="estoque-nf-confidence ${item.confianca === 'alta' ? 'high' : 'low'}">${item.confianca === 'alta' ? 'Automatica' : 'Revisar'}</span><small style="display:block; color:var(--text-muted); margin-top:3px;">${escaparHtmlEstoque(item.motivo)}</small></td></tr>`).join('')}</tbody></table></div><div style="display:flex; justify-content:flex-end; gap:10px; flex-wrap:wrap; margin-top:16px;"><button type="button" class="btn-secondary" onclick="window.descartarNotaFiscalEstoque()" style="padding:10px 15px;"><i class="fa-solid fa-xmark"></i> Descartar leitura</button><button type="button" class="btn-primary" onclick="window.confirmarEntradaNotaFiscalEstoque()" style="padding:10px 17px;"><i class="fa-solid fa-boxes-stacked"></i> Confirmar entrada no estoque</button></div>`;
    document.getElementById('checkTodosItensNotaFiscal')?.addEventListener('change', event => document.querySelectorAll('.check-item-nota-fiscal').forEach(check => { check.checked = event.target.checked; }));
}

window.processarNotaFiscalEstoque = async function() {
    const arquivo = document.getElementById('inputNotaFiscalEstoque')?.files?.[0];
    if (!arquivo) return definirStatusNotaFiscalEstoque('Selecione o arquivo XML da NF-e antes de iniciar a leitura.', 'error');
    if (!/\.xml$/i.test(arquivo.name) && arquivo.type && !/xml/i.test(arquivo.type)) return definirStatusNotaFiscalEstoque('Por enquanto a leitura automatica trabalha com XML autorizado da NF-e. PDF e foto podem ser adicionados em uma etapa de OCR separada.', 'error');
    const botao = document.getElementById('btnLerNotaFiscalEstoque');
    if (botao) { botao.disabled = true; botao.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Lendo...'; }
    try {
        notaFiscalPendenteEstoque = analisarXmlNotaFiscalEstoque(await arquivo.text(), arquivo.name);
        renderizarPreviaNotaFiscalEstoque();
        definirStatusNotaFiscalEstoque('Leitura concluida. Revise descricao, quantidade e categoria antes de confirmar.', 'ok');
    } catch (error) {
        notaFiscalPendenteEstoque = null;
        document.getElementById('previaNotaFiscalEstoque').style.display = 'none';
        definirStatusNotaFiscalEstoque(error.message || 'Nao foi possivel ler a NF-e.', 'error');
    } finally {
        if (botao) { botao.disabled = false; botao.innerHTML = '<i class="fa-solid fa-magnifying-glass"></i> Ler nota'; }
    }
};
window.__estoqueNFProcessadorReal = true;

// Recebe o XML de uma NF-e vinda do Financeiro e abre a previa de entrada no Estoque
// (mesma conferencia da importacao manual: nada entra no estoque sem confirmar).
window.abrirNotaFiscalNoEstoque = function(xmlTexto, nomeArquivo = 'nfe.xml', financeiroId = null) {
    window.__nfOrigemFinanceiroId = financeiroId;
    try {
        notaFiscalPendenteEstoque = analisarXmlNotaFiscalEstoque(xmlTexto, nomeArquivo);
    } catch (error) {
        alert(error.message || 'Nao foi possivel ler o XML desta nota.');
        return false;
    }
    const link = document.querySelector('a[data-target="view-estoque"]');
    if (link) link.click();
    setTimeout(() => {
        window.switchTabEstoque?.('nota-fiscal');
        renderizarPreviaNotaFiscalEstoque();
        definirStatusNotaFiscalEstoque('Nota recebida do Financeiro. Revise descricao, quantidade e categoria antes de confirmar.', 'ok');
        document.getElementById('previaNotaFiscalEstoque')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 400);
    return true;
};

window.descartarNotaFiscalEstoque = function() {
    notaFiscalPendenteEstoque = null;
    window.__nfOrigemFinanceiroId = null;
    const previa = document.getElementById('previaNotaFiscalEstoque');
    if (previa) { previa.innerHTML = ''; previa.style.display = 'none'; }
    definirStatusNotaFiscalEstoque('Leitura descartada. Nenhuma alteracao foi feita no estoque.', 'ok');
};

window.confirmarEntradaNotaFiscalEstoque = async function() {
    const nota = notaFiscalPendenteEstoque;
    if (!nota?.itens?.length) return;
    const linhas = nota.itens.map((item, indice) => ({ ...item, selecionado: document.querySelector(`.check-item-nota-fiscal[data-index="${indice}"]`)?.checked, descricao: document.querySelector(`.nf-descricao[data-index="${indice}"]`)?.value?.trim().toUpperCase() || item.descricao.toUpperCase(), quantidade: Number(document.querySelector(`.nf-quantidade[data-index="${indice}"]`)?.value || item.quantidade), unitario: Number(document.querySelector(`.nf-unitario[data-index="${indice}"]`)?.value || item.unitario), categoria: document.querySelector(`.nf-categoria[data-index="${indice}"]`)?.value || item.categoria })).filter(item => item.selecionado && item.quantidade > 0 && item.unitario >= 0);
    if (!linhas.length) return definirStatusNotaFiscalEstoque('Selecione ao menos um item com quantidade valida.', 'error');
    const chaveImportacao = nota.chave || `${nota.numero}|${nota.emitente}|${nota.dataEmissao}`;
    let importacoes = [];
    try { importacoes = JSON.parse(localStorage.getItem('orquestra_estoque_notas_importadas') || '[]'); } catch {}
    if (importacoes.includes(chaveImportacao) && !confirm('Esta NF-e ja foi importada neste navegador. Deseja lancar novamente?')) return;
    const botao = document.querySelector('#previaNotaFiscalEstoque button.btn-primary');
    if (botao) { botao.disabled = true; botao.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Gravando...'; }
    try {
        itensEstoque = obterEstoque();
        const movimentos = [];
        linhas.forEach(linha => {
            let quantidadeEstoque = linha.quantidade;
            let unitarioEstoque = linha.unitario;
            let quantidadeGaloes = null;
            let litrosPorGalao = null;
            const unidade = normalizarTextoEstoque(linha.unidade);
            if (linha.categoria === 'LUBRIFICANTES' && !['L', 'LT', 'LITRO', 'LITROS'].includes(unidade)) {
                const matchLitros = normalizarTextoEstoque(linha.descricao).match(/(\d+(?:[.,]\d+)?)\s*L/);
                const litros = matchLitros ? numeroNotaFiscalEstoque(matchLitros[1]) : (normalizarTextoEstoque(linha.descricao).includes('BALDE') ? 20 : 1);
                quantidadeGaloes = linha.quantidade;
                litrosPorGalao = litros;
                quantidadeEstoque = linha.quantidade * litros;
                unitarioEstoque = linha.unitario / litros;
            }
            const nomeNormalizado = normalizarTextoEstoque(linha.descricao);
            const codigoNormalizado = normalizarTextoEstoque(linha.codigo);
            const existente = itensEstoque.find(item => (codigoNormalizado && normalizarTextoEstoque(item.codigoProduto) === codigoNormalizado) || (normalizarTextoEstoque(item.nome) === nomeNormalizado && item.categoria === linha.categoria));
            if (existente) {
                const campos = {};
                if (codigoNormalizado) campos.codigoProduto = linha.codigo;
                if (quantidadeGaloes !== null) campos.quantidadeGaloes = Number(existente.quantidadeGaloes || 0) + quantidadeGaloes;
                movimentos.push({ linha, itemId: existente.id, quantidadeEstoque, unitarioEstoque, existente, campos });
            } else {
                const novo = { id: 'est_nf_' + Date.now() + '_' + Math.floor(Math.random() * 10000), nome: linha.descricao, categoria: linha.categoria, quantidade: quantidadeEstoque, unitario: unitarioEstoque, limite_alerta: null, unidadeCompra: linha.unidade, codigoProduto: linha.codigo || '', ncm: linha.ncm || '', origemCadastro: 'IMPORTACAO_NFE', ultimaNotaFiscal: nota.numero || '', criadoEm: new Date().toISOString(), atualizadoEm: new Date().toISOString() };
                if (quantidadeGaloes !== null) { novo.quantidadeGaloes = quantidadeGaloes; novo.litrosPorGalao = litrosPorGalao; }
                itensEstoque.push(novo);
                movimentos.push({ linha, itemId: novo.id, quantidadeEstoque, unitarioEstoque, novo });
            }
        });
        for (const movimento of movimentos) {
            if (movimento.novo) {
                await salvarItemEstoqueNuvem(movimento.novo);
            } else {
                await aplicarSaldoEstoque(movimento.existente, movimento.quantidadeEstoque, {
                    campos: movimento.campos,
                    custoMedioEntrada: movimento.unitarioEstoque
                });
            }
        }
        const listaLocal = JSON.parse(localStorage.getItem(ESTOQUE_KEY) || '[]');
        movimentos.filter(m => m.novo && !listaLocal.some(i => i.id === m.novo.id)).forEach(m => listaLocal.push(m.novo));
        salvarEstoque(listaLocal);
        for (const movimento of movimentos) {
            const linha = movimento.linha;
            await window.registrarMovimentacaoEstoque({ tipo: 'ENTRADA', itemId: movimento.itemId, itemNome: linha.descricao, categoria: linha.categoria, quantidade: movimento.quantidadeEstoque, unitario: movimento.unitarioEstoque, observacao: `Entrada por NF-e ${nota.numero || 'sem numero'}${nota.serie ? ` serie ${nota.serie}` : ''} · ${nota.emitente || 'emitente nao informado'} · codigo ${linha.codigo || '-'} · NCM ${linha.ncm || '-'} · origem XML` });
        }
        importacoes = [chaveImportacao, ...importacoes.filter(item => item !== chaveImportacao)].slice(0, 100);
        localStorage.setItem('orquestra_estoque_notas_importadas', JSON.stringify(importacoes));
        notaFiscalPendenteEstoque = null;
        document.getElementById('previaNotaFiscalEstoque').innerHTML = '';
        document.getElementById('previaNotaFiscalEstoque').style.display = 'none';
        definirStatusNotaFiscalEstoque(`${linhas.length} item(ns) confirmado(s) e lancado(s) no estoque.`, 'ok');
        if (window.__nfOrigemFinanceiroId) {
            window.marcarEntradaEstoqueFinanceiro?.(window.__nfOrigemFinanceiroId);
            window.__nfOrigemFinanceiroId = null;
        }
        agendarRenderEstoque(0);
    } catch (error) {
        console.error('Erro ao confirmar entrada da NF-e:', error);
        definirStatusNotaFiscalEstoque(`Nao foi possivel concluir a entrada: ${error.message || 'erro desconhecido'}`, 'error');
    } finally {
        if (botao) { botao.disabled = false; botao.innerHTML = '<i class="fa-solid fa-boxes-stacked"></i> Confirmar entrada no estoque'; }
    }
};

// --- SUB-TABS NAVIGATION ---
window.switchTabEstoque = function(tabName) {
    // Hide all sub-tabs
    document.querySelectorAll('.subview-estoque-section').forEach(s => s.style.display = 'none');
    
    // Show selected sub-tab
    const target = document.getElementById(`subview-estoque-${tabName}`);
    if (target) target.style.display = 'block';

    // Remove active state from all tab buttons
    document.querySelectorAll('.btn-tab-estoque').forEach(b => {
        b.classList.remove('active');
        b.style.color = 'var(--text-muted)';
        b.style.borderBottom = 'none';
    });

    // Add active state to selected tab button
    let btnId = '';
    if (tabName === 'resumo') btnId = 'btnTabEstoqueResumo';
    else if (tabName === 'inventario') btnId = 'btnTabEstoqueInventario';
    else if (tabName === 'tanques') btnId = 'btnTabEstoqueTanques';
    else if (tabName === 'movimentacoes') btnId = 'btnTabEstoqueMovimentacoes';
    else if (tabName === 'lancar') btnId = 'btnTabEstoqueLancar';
    else if (tabName === 'nota-fiscal') btnId = 'btnTabEstoqueNotaFiscal';
    else if (tabName === 'compras') btnId = 'btnTabEstoqueCompras';

    const activeBtn = document.getElementById(btnId);
    if (activeBtn) {
        activeBtn.classList.add('active');
        activeBtn.style.color = 'var(--accent-color)';
        activeBtn.style.borderBottom = '3px solid var(--accent-color)';
    }

    // Refresh display
    if (tabName === 'resumo') {
        renderResumoEstoque();
    } else if (tabName === 'tanques') {
        window.renderSimuladores();
    } else if (tabName === 'movimentacoes') {
        window.renderizarMovimentacoesEstoque();
    } else if (tabName === 'compras') {
        window.renderPedidoCompraEstoque?.();
    } else if (tabName !== 'nota-fiscal') {
        renderizarEstoque();
    }
};

if (window.__estoqueTabPendente) {
    const tabPendente = window.__estoqueTabPendente;
    delete window.__estoqueTabPendente;
    setTimeout(() => window.switchTabEstoque(tabPendente), 0);
}

// --- FILTRAR POR CATEGORIA (ATALHOS CARD) ---
window.filtrarPorCategoriaEstoque = function(cat) {
    categoriaAtiva = cat;
    
    // Update active class on category cards
    document.querySelectorAll('.category-card-estoque').forEach(card => {
        card.classList.remove('active');
        card.style.border = '1px solid var(--panel-border)';
        card.style.background = 'rgba(255,255,255,0.02)';
        
        const cardSpan = card.querySelector('span');
        if (cardSpan) {
            cardSpan.style.fontWeight = '500';
            cardSpan.style.color = 'var(--text-muted)';
        }
        
        const cardIcon = card.querySelector('i');
        if (cardIcon) cardIcon.style.color = 'var(--text-muted)';
    });

    // Make correct card active
    let activeCardId = 'catCard_TODAS';
    if (cat === 'PEÇAS') activeCardId = 'catCard_PEÇAS';
    else if (cat === 'FILTROS') activeCardId = 'catCard_FILTROS';
    else if (cat === 'LUBRIFICANTES') activeCardId = 'catCard_LUBRIFICANTES';
    else if (cat === 'DIESEL') activeCardId = 'catCard_DIESEL';
    else if (cat === 'CORREIAS INDUSTRIAIS') activeCardId = 'catCard_CORREIAS';
    else if (cat === 'SERRAS E FACAS P/ PICADOR') activeCardId = 'catCard_SERRAS_FACAS';
    else if (cat === "EPI'S") activeCardId = 'catCard_EPIS';
    else if (cat === 'ESCRITÓRIO') activeCardId = 'catCard_ESCRITORIO';

    const activeCard = document.getElementById(activeCardId);
    if (activeCard) {
        activeCard.classList.add('active');
        activeCard.style.border = '1px solid var(--accent-color)';
        activeCard.style.background = 'rgba(255,255,255,0.04)';
        
        const cardSpan = activeCard.querySelector('span');
        if (cardSpan) {
            cardSpan.style.fontWeight = 'bold';
            cardSpan.style.color = 'white';
        }
        
        const cardIcon = activeCard.querySelector('i');
        if (cardIcon) cardIcon.style.color = 'var(--accent-color)';
    }

    renderizarEstoque();
};

// Lubrificante: o saldo real e sempre "quantidade" em litros (e o que a frota baixa).
// Galoes sao so exibicao: litros / litros por galao.
function resumoGaloesLubrificante(item) {
    const litros = Number(item.quantidade || 0);
    const porGalao = Number(item.litrosPorGalao || 20) || 20;
    const cheios = Math.floor(Math.max(litros, 0) / porGalao);
    const resto = Math.max(litros, 0) - cheios * porGalao;
    return { litros, porGalao, cheios, resto };
}
// Preco do galao: usa o gravado; em cadastro antigo (sem precoGalao) o valor digitado era o do galao
function precoGalaoLubrificante(item) {
    if (item.precoGalao !== undefined && item.precoGalao !== null) return Number(item.precoGalao) || 0;
    // Item vindo de NF-e ja grava preco por litro
    if (item.origemCadastro === 'IMPORTACAO_NFE') return Number(item.unitario || 0) * (Number(item.litrosPorGalao || 20) || 20);
    return Number(item.unitario || 0);
}
function precoLitroItemEstoque(item) {
    if (item.categoria !== 'LUBRIFICANTES') return Number(item.unitario) || 0;
    return precoGalaoLubrificante(item) / (Number(item.litrosPorGalao || 20) || 20);
}
function pendenciasItemEstoque(item) {
    const p = [];
    if (!(Number(item.unitario) > 0)) p.push('sem preço');
    if (item.categoria === 'LUBRIFICANTES' && Number(item.unitario) > 0 && (item.precoGalao === undefined || item.precoGalao === null) && item.origemCadastro !== 'IMPORTACAO_NFE') p.push('confirme o preço do galão');
    return p;
}
window.precoGalaoLubrificante = precoGalaoLubrificante;

// --- RENDERIZAR TABELA DE INVENTÁRIO ---
function renderizarEstoque() {
    const itensAtivos = obterEstoque();
    const tbody = document.getElementById('corpoTabelaEstoque');
    if (!tbody) return;

    // Filter by text search
    let filtrados = itensAtivos.filter(item => 
        item.nome.toUpperCase().includes(filtroBuscaEstoque.toUpperCase()) ||
        item.categoria.toUpperCase().includes(filtroBuscaEstoque.toUpperCase())
    );

    // Filter by category active card
    if (categoriaAtiva !== 'TODAS') {
        filtrados = filtrados.filter(item => item.categoria === categoriaAtiva);
    }

    // Filter by low stock toggle
    const chkAcabando = document.getElementById('chkEstoqueAcabando');
    if (chkAcabando && chkAcabando.checked) {
        filtrados = filtrados.filter(item => Number(item.quantidade || 0) <= minimoEstoque(item));
    }
    if (document.getElementById('chkEstoqueSemPreco')?.checked) {
        filtrados = filtrados.filter(item => pendenciasItemEstoque(item).length);
    }

    const ordem = document.getElementById('ordenarEstoque')?.value || 'nome';
    filtrados.sort((a, b) => {
        if (ordem === 'data-desc') return new Date(b.criadoEm || b.atualizadoEm || 0) - new Date(a.criadoEm || a.atualizadoEm || 0);
        if (ordem === 'data-asc') return new Date(a.criadoEm || a.atualizadoEm || 0) - new Date(b.criadoEm || b.atualizadoEm || 0);
        return (a.nome || '').localeCompare(b.nome || '', 'pt-BR');
    });

    if (filtrados.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8" style="text-align: center; color: var(--text-muted); padding: 40px 15px;">
                    <i class="fa-solid fa-box-open" style="font-size: 2rem; margin-bottom: 12px; color: var(--text-muted);"></i><br>
                    Nenhum item localizado no almoxarifado correspondente aos filtros.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtrados.map(item => {
        const precoUnit = precoLitroItemEstoque(item);
        const total = (Number(item.quantidade) || 0) * precoUnit;
        const limite = item.limite_alerta !== undefined && item.limite_alerta !== null ? item.limite_alerta : (item.categoria === 'DIESEL' ? 1000 : item.categoria === 'LUBRIFICANTES' ? 40 : 3);
        
        let statusBadge = '';
        if (item.quantidade <= 0) {
            statusBadge = `<span style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171; padding: 4px 10px; border-radius: 8px; font-size: 0.72rem; font-weight: bold; white-space: nowrap;"><i class="fa-solid fa-triangle-exclamation"></i> CRÍTICO / ZERADO</span>`;
        } else if (item.quantidade <= limite) {
            statusBadge = `<span style="background: rgba(230, 126, 34, 0.15); border: 1px solid rgba(230, 126, 34, 0.3); color: #fb923c; padding: 4px 10px; border-radius: 8px; font-size: 0.72rem; font-weight: bold; white-space: nowrap;"><i class="fa-solid fa-triangle-exclamation"></i> ESTOQUE BAIXO</span>`;
        } else {
            statusBadge = `<span style="background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.3); color: #4ade80; padding: 4px 10px; border-radius: 8px; font-size: 0.72rem; font-weight: bold; white-space: nowrap;"><i class="fa-solid fa-check"></i> NORMAL</span>`;
        }
        
        const unidade = item.categoria === 'DIESEL' || item.categoria === 'LUBRIFICANTES' ? 'L' : 'Un';
        const lub = resumoGaloesLubrificante(item);
        const litrosPorGalao = lub.porGalao;
        const emb = item.unidadeEmbalagem === 'balde' ? 'balde' : 'galão';
        const fmtL = n => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
        const quantidadeHtml = item.categoria === 'LUBRIFICANTES'
            ? `${fmtL(lub.litros)} L<small style="display:block; margin-top:3px; color:var(--text-muted); font-weight:500;">${lub.cheios} ${emb}(s) cheio(s)${lub.resto > 0 ? ` + ${fmtL(lub.resto)} L` : ''} · ${fmtL(litrosPorGalao)} L cada</small>`
            : `${item.quantidade.toFixed(1)} ${unidade}`;
        
        return `
            <tr style="border-bottom: 1px solid var(--panel-border); transition: background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.02)'" onmouseout="this.style.background='none'">
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle;"><span style="font-size: 0.72rem; font-weight: bold; background: rgba(255,255,255,0.06); padding: 4px 8px; border-radius: 12px; border: 1px solid rgba(255,255,255,0.1); color: var(--accent-color); white-space: nowrap;">${item.categoria}</span></td>
                <td style="padding: 12px 10px; font-weight: 700; color: white; text-align: center; vertical-align: middle; line-height: 1.25;"><div class="est-nome-cel">${item.foto ? `<img class="est-foto" src="${item.foto}" alt="" loading="lazy">` : ''}<span>${item.nome}${item.especificacao ? `<small class="est-espec">${item.especificacao}</small>` : ''}</span></div></td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle;">${statusBadge}</td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle; font-weight: bold; color: white;">
                    ${quantidadeHtml}
                </td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle; color: var(--text-muted);">
                    ${limite.toFixed(0)} ${unidade}
                </td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle; color: white;">R$ ${precoUnit.toLocaleString('pt-BR', {minimumFractionDigits: 2})}${item.categoria === 'LUBRIFICANTES' ? `<small style="display:block; margin-top:3px; color:var(--text-muted); font-weight:500;">por litro · galão R$ ${precoGalaoLubrificante(item).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</small>` : ''}${pendenciasItemEstoque(item).length ? `<small class="est-pendencia">${pendenciasItemEstoque(item).join(' · ')}</small>` : ''}</td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle; font-weight: bold; color: var(--accent-color);">R$ ${total.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                <td style="padding: 12px 8px; text-align: center; vertical-align: middle;">
                    <div style="display: flex; gap: 7px; justify-content: center; flex-wrap: nowrap; align-items: center;">
                        <button type="button" class="btn-action-card" onclick="window.abrirSaidaRapida('${item.id}')" title="Registrar Entrada/Saída" style="padding: 5px 9px; color: #f59e0b; background: rgba(245,158,11,0.12); border-color: rgba(245,158,11,0.3); font-size: 0.78rem;"><i class="fa-solid fa-right-left"></i> Entrada/Saída</button>
                        <button type="button" class="btn-action-card" onclick="window.editarItemEstoque('${item.id}')" title="Editar item" style="padding: 5px 9px;"><i class="fa-solid fa-pen-to-square"></i></button>
                        <button type="button" class="btn-action-card" onclick="window.excluirItemEstoque('${item.id}')" title="Remover item" style="padding: 5px 9px; color: #f87171;"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

window.renderizarEstoque = renderizarEstoque;

// Filtro em tempo real
window.filtrarEstoque = function() {
    const input = document.getElementById('buscaEstoque');
    if (input) {
        filtroBuscaEstoque = input.value;
        renderizarEstoque();
    }
};

// --- MODAIS CRUD ITEM ---
function atualizarTotalLubrificanteEstoque() {
    const galoes = Number(document.getElementById('estQtdGaloes')?.value || 0);
    const litrosPorGalao = Number(document.getElementById('estLitrosGalao')?.value || 20);
    const totalLitros = galoes * litrosPorGalao;
    const campoQuantidade = document.getElementById('estQtd');
    const resumo = document.getElementById('estTotalLitrosLub');

    if (campoQuantidade) campoQuantidade.value = totalLitros.toFixed(2);
    if (resumo) resumo.textContent = `${totalLitros.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L`;
}

// Lubrificante: o usuario informa o preco do galao cheio; no estoque fica o preco por litro
function atualizarPrecoLitroEstoque() {
    const isLub = document.getElementById('estCategoria')?.value === 'LUBRIFICANTES';
    const label = document.getElementById('estUnitarioLabel');
    const info = document.getElementById('estPrecoLitroInfo');
    const litros = Number(document.getElementById('estLitrosGalao')?.value || 20) || 20;
    if (label) label.textContent = isLub ? `Preço do galão cheio (${litros.toLocaleString('pt-BR')} L)` : 'Valor Unitário (R$)';
    if (!info) return;
    if (!isLub) { info.style.display = 'none'; return; }
    const galao = window.parseCurrencyValue(document.getElementById('estUnitario').value) || 0;
    info.style.display = 'block';
    info.textContent = `= ${window.formatCurrencyValue(galao / litros)} por litro`;
}
window.atualizarPrecoLitroEstoque = atualizarPrecoLitroEstoque;

function atualizarCamposLubrificanteEstoque() {
    const isLubrificante = document.getElementById('estCategoria')?.value === 'LUBRIFICANTES';
    const grupo = document.getElementById('grupoEstoqueLubrificante');
    const campoQuantidade = document.getElementById('estQtd');
    const labelQuantidade = document.getElementById('estQtdLabel');

    if (grupo) grupo.style.display = isLubrificante ? 'grid' : 'none';
    if (campoQuantidade) campoQuantidade.readOnly = isLubrificante;
    if (labelQuantidade) labelQuantidade.textContent = isLubrificante ? 'Total em Litros' : 'Quantidade Atual';
    if (isLubrificante) atualizarTotalLubrificanteEstoque();
    atualizarPrecoLitroEstoque();
}

window.abrirModalNovoItemEstoque = function() {
    document.getElementById('estoqueItemId').value = '';
    document.getElementById('estNome').value = '';
    document.getElementById('estCategoria').value = 'PEÇAS';
    document.getElementById('estQtd').value = '';
    document.getElementById('estQtdGaloes').value = '';
    document.getElementById('estLitrosGalao').value = '20';
    document.getElementById('estUnitario').value = '';
    document.getElementById('estAlerta').value = '';
    document.getElementById('tituloModalEstoque').innerHTML = '<i class="fa-solid fa-box"></i> Novo Item de Estoque';

    document.getElementById('modalNovoItemEstoque').style.display = 'flex';
    atualizarCamposLubrificanteEstoque();
};

window.fecharModalNovoItemEstoque = function() {
    document.getElementById('modalNovoItemEstoque').style.display = 'none';
};

window.editarItemEstoque = function(id) {
    const item = itensEstoque.find(i => i.id === id);
    if (!item) return;

    document.getElementById('estoqueItemId').value = item.id;
    document.getElementById('estNome').value = item.nome;
    document.getElementById('estCategoria').value = item.categoria;
    const litrosPorGalao = Number(item.litrosPorGalao || 20) || 20;
    const quantidadeGaloes = Number(item.quantidade || 0) / litrosPorGalao;
    document.getElementById('estQtd').value = item.quantidade;
    document.getElementById('estLitrosGalao').value = litrosPorGalao;
    document.getElementById('estQtdGaloes').value = item.categoria === 'LUBRIFICANTES'
        ? quantidadeGaloes.toFixed(2)
        : '';
    document.getElementById('estUnitario').value = window.formatCurrencyValue(item.categoria === 'LUBRIFICANTES'
        ? precoGalaoLubrificante(item)
        : item.unitario);
    document.getElementById('estAlerta').value = item.limite_alerta !== undefined && item.limite_alerta !== null ? item.limite_alerta : '';
    
    document.getElementById('tituloModalEstoque').innerHTML = `<i class="fa-solid fa-pen-to-square"></i> Editar Item: ${item.nome}`;

    document.getElementById('modalNovoItemEstoque').style.display = 'flex';
    atualizarCamposLubrificanteEstoque();
};

async function salvarItemEstoque() {
    const id = document.getElementById('estoqueItemId').value;
    const nome = document.getElementById('estNome').value.trim().toUpperCase();
    const categoria = document.getElementById('estCategoria').value;
    const quantidadeGaloes = categoria === 'LUBRIFICANTES' ? Number(document.getElementById('estQtdGaloes').value || 0) : null;
    const litrosPorGalao = categoria === 'LUBRIFICANTES' ? Number(document.getElementById('estLitrosGalao').value || 20) : null;
    let quantidade = categoria === 'LUBRIFICANTES'
        ? quantidadeGaloes * litrosPorGalao
        : (parseFloat(document.getElementById('estQtd').value) || 0);
    // Evita perder litros pelo arredondamento dos galoes quando o saldo nao foi mexido
    const itemOriginal = id ? itensEstoque.find(i => i.id === id) : null;
    if (categoria === 'LUBRIFICANTES' && itemOriginal && Math.abs(quantidade - Number(itemOriginal.quantidade || 0)) < 0.2) {
        quantidade = Number(itemOriginal.quantidade || 0);
    }
    const valorInformado = window.parseCurrencyValue(document.getElementById('estUnitario').value) || 0;
    const precoGalao = categoria === 'LUBRIFICANTES' ? valorInformado : null;
    const unitario = categoria === 'LUBRIFICANTES' && litrosPorGalao > 0 ? valorInformado / litrosPorGalao : valorInformado;
    const alertVal = document.getElementById('estAlerta').value.trim();
    const limite_alerta = alertVal !== "" ? parseFloat(alertVal) : null;

    if (!nome || quantidade < 0 || unitario < 0 || (categoria === 'LUBRIFICANTES' && litrosPorGalao <= 0)) {
        alert("Preencha todos os campos obrigatórios corretamente.");
        return;
    }

    const btn = document.querySelector('#modalNovoItemEstoque button[type="submit"]');
    const origText = btn ? btn.innerHTML : 'Salvar';
    if (btn) { btn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Gravando...'; btn.disabled = true; }

    try {
        const itemId = id || 'est_' + new Date().getTime();
        const itemObj = {
            id: itemId,
            nome,
            categoria,
            quantidade,
            ...(categoria === 'LUBRIFICANTES' ? { quantidadeGaloes, litrosPorGalao, precoGalao } : {}),
            unitario,
            limite_alerta,
            criadoEm: id ? (itensEstoque.find(i => i.id === id)?.criadoEm || new Date().toISOString()) : new Date().toISOString(),
            atualizadoEm: new Date().toISOString()
        };

        await window.FS.setDoc('estoque', itemId, itemObj);

        if (id) {
            itensEstoque = itensEstoque.map(i => i.id === id ? itemObj : i);
        } else {
            itensEstoque.push(itemObj);
        }

        renderizarEstoque();
        window.renderSimuladores();
        fecharModalNovoItemEstoque();
        alert("Item do almoxarifado salvo com sucesso!");
    } catch (err) {
        console.error("Erro ao salvar item no Firestore:", err);
        alert("Erro ao salvar item.");
    } finally {
        if (btn) { btn.innerHTML = origText; btn.disabled = false; }
    }
}

window.excluirItemEstoque = async function(id) {
    const autorizado = await window.confirmarExclusaoComSenha('Deseja realmente ocultar este item do estoque? O historico sera preservado.');
    if (!autorizado) return;

    try {
        const todos = JSON.parse(localStorage.getItem(ESTOQUE_KEY) || '[]');
        const itemLocal = todos.find(i => i.id === id) || itensEstoque.find(i => i.id === id) || { id };
        const itemAtualizado = {
            ...itemLocal,
            ativo: false,
            removidoEm: new Date().toISOString()
        };

        if (window.FS) await window.FS.updateDoc('estoque', id, { ativo: false, removidoEm: itemAtualizado.removidoEm });
        itensEstoque = todos.length
            ? todos.map(i => i.id === id ? itemAtualizado : i)
            : itensEstoque.map(i => i.id === id ? itemAtualizado : i);
        localStorage.setItem(ESTOQUE_KEY, JSON.stringify(itensEstoque));

        renderizarEstoque();
        window.renderSimuladores();
        renderResumoEstoque();
        alert('Item ocultado com sucesso!');
    } catch (err) {
        console.error('Erro ao ocultar item no Firestore:', err);
        alert('Erro ao ocultar item.');
    }
};


// --- SIMULADORES DE TANQUES & CONVERSÃO EM BALDES DE 20L ---
function obterMovimentacoesEstoque() {
    const locais = JSON.parse(localStorage.getItem(MOV_KEY) || '[]');
    return locais.length > 0 ? locais : (movimentacoesEstoque || []);
}

function normalizarTipoMovimento(tipo) {
    return (tipo || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

function calcularSaldoPorMovimentacoes(item) {
    return Number(item?.quantidade) || 0;
}

function obterConfigTanqueDiesel() {
    const padrao = {
        id: 'tanque_diesel_mestre',
        nome: 'Tanque Mestre Diesel',
        capacidade: 5000,
        descricaoDiesel: 'DIESEL COMUM'
    };

    try {
        const local = JSON.parse(localStorage.getItem(TANQUE_DIESEL_KEY) || 'null');
        return { ...padrao, ...(local || {}) };
    } catch (_) {
        return padrao;
    }
}

function salvarConfigTanqueDiesel(config) {
    const atualizada = { ...obterConfigTanqueDiesel(), ...(config || {}), atualizadoEm: new Date().toISOString() };
    localStorage.setItem(TANQUE_DIESEL_KEY, JSON.stringify(atualizada));

    if (window.FS) {
        window.FS.setDoc('estoque_config', atualizada.id, atualizada).catch(err => {
            console.warn('Nao foi possivel sincronizar configuracao do tanque na nuvem:', err);
        });
    }

    return atualizada;
}

function obterItemDieselEstoque(criarSeNaoExistir = true) {
    itensEstoque = obterEstoque();
    let diesel = itensEstoque.find(i => normalizarTipoMovimento(i.categoria) === 'DIESEL' && normalizarTipoMovimento(i.nome).includes('DIESEL COMUM'))
        || itensEstoque.find(i => normalizarTipoMovimento(i.categoria) === 'DIESEL')
        || itensEstoque.find(i => normalizarTipoMovimento(i.nome).includes('DIESEL'));

    if (!diesel && criarSeNaoExistir) {
        diesel = {
            id: 'est_09',
            nome: 'DIESEL COMUM',
            categoria: 'DIESEL',
            quantidade: 0,
            unitario: 0,
            limite_alerta: 1000,
            criadoEm: new Date().toISOString()
        };
        itensEstoque.push(diesel);
        salvarEstoque(itensEstoque);
        salvarItemEstoqueNuvem(diesel).catch(err => console.error('Erro ao criar item diesel:', err));
    }

    return diesel;
}

function numeroDecimal(valor) {
    if (typeof valor === 'number') return valor;
    if (window.numeroBR) return window.numeroBR(valor);
    return Number(String(valor || '').replace(/\./g, '').replace(',', '.')) || 0;
}

function formatarLitros(valor) {
    return `${Math.round(Number(valor) || 0).toLocaleString('pt-BR')} L`;
}

function atualizarCamposTanqueDiesel(dieselQtd, capacidade) {
    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };

    set('dieselScaleMax', Math.round(capacidade).toLocaleString('pt-BR'));
    set('dieselScale80', Math.round(capacidade * 0.8).toLocaleString('pt-BR'));
    set('dieselScale60', Math.round(capacidade * 0.6).toLocaleString('pt-BR'));
    set('dieselScale40', Math.round(capacidade * 0.4).toLocaleString('pt-BR'));
    set('dieselScale20', Math.round(capacidade * 0.2).toLocaleString('pt-BR'));
    set('dieselCapacityText', formatarLitros(capacidade));

    const inputCapacidade = document.getElementById('dieselTankCapacityInput');
    if (inputCapacidade && document.activeElement !== inputCapacidade) inputCapacidade.value = Math.round(capacidade);

    const inputNivel = document.getElementById('dieselTankLevelInput');
    if (inputNivel && document.activeElement !== inputNivel) inputNivel.value = Math.round(dieselQtd);
}

window.renderSimuladores = function() {
    itensEstoque = obterEstoque();
    
    // 1. Diesel Simulator
    const configTanque = obterConfigTanqueDiesel();
    const diesel = obterItemDieselEstoque(false);
    const dieselQtd = diesel ? Number(diesel.quantidade || 0) : 0;
    const dieselCapacity = Math.max(Number(configTanque.capacidade) || 5000, 1);
    const dieselPercent = Math.min((dieselQtd / dieselCapacity) * 100, 100);
    const dieselSpaceLeft = Math.max(dieselCapacity - dieselQtd, 0);
    atualizarCamposTanqueDiesel(dieselQtd, dieselCapacity);

    const liquid = document.getElementById('dieselLiquidLevel');
    if (liquid) liquid.style.height = `${dieselPercent}%`;

    const levelNumber = document.getElementById('dieselLevelNumber');
    if (levelNumber) {
        levelNumber.innerText = Math.round(dieselQtd).toLocaleString('pt-BR');
        levelNumber.style.bottom = `${Math.min(Math.max(dieselPercent, 2), 96)}%`;
    }

    const percentText = document.getElementById('dieselPercentText');
    if (percentText) percentText.innerText = `${dieselPercent.toFixed(1)}%`;

    const litersText = document.getElementById('dieselLitersText');
    if (litersText) litersText.innerText = Math.round(dieselQtd).toLocaleString('pt-BR');

    const spaceText = document.getElementById('dieselSpaceLeftText');
    if (spaceText) spaceText.innerText = `${Math.round(dieselSpaceLeft).toLocaleString('pt-BR')} L`;

    const adviceText = document.getElementById('dieselAdviceText');
    if (adviceText) {
        if (dieselPercent <= 20) {
            adviceText.innerHTML = `🚨 <strong>NÍVEL CRÍTICO!</strong> Tanque abaixo de 20%. Sugerimos compra urgente de <strong>${Math.round(dieselSpaceLeft).toLocaleString('pt-BR')} Litros</strong>.`;
            adviceText.parentElement.style.background = 'rgba(239, 68, 68, 0.1)';
            adviceText.parentElement.style.borderColor = 'rgba(239, 68, 68, 0.3)';
            adviceText.parentElement.style.color = '#ef4444';
        } else if (dieselPercent <= 50) {
            adviceText.innerHTML = `⚠️ <strong>NÍVEL MÉDIO!</strong> Tanque abaixo de 50%. Agende abastecimento de <strong>${Math.round(dieselSpaceLeft).toLocaleString('pt-BR')} Litros</strong>.`;
            adviceText.parentElement.style.background = 'rgba(230, 126, 34, 0.1)';
            adviceText.parentElement.style.borderColor = 'rgba(230, 126, 34, 0.3)';
            adviceText.parentElement.style.color = '#e67e22';
        } else {
            adviceText.innerHTML = `✅ <strong>SAUDÁVEL!</strong> Tanque operando acima de 50%. Cabem mais <strong>${Math.round(dieselSpaceLeft).toLocaleString('pt-BR')} Litros</strong>.`;
            adviceText.parentElement.style.background = 'rgba(34, 197, 94, 0.1)';
            adviceText.parentElement.style.borderColor = 'rgba(34, 197, 94, 0.3)';
            adviceText.parentElement.style.color = '#2ecc71';
        }
    }

    renderHistoricoAbastecimentoDiesel(diesel);

    // 2. Lubrificantes (lista compacta, os que estão abaixo do mínimo primeiro)
    const buscaLub = (document.getElementById('buscaLubrificantesTanques')?.value || '').trim().toUpperCase();
    const lubs = itensEstoque.filter(i => i.categoria === 'LUBRIFICANTES' && (!buscaLub || String(i.nome || '').toUpperCase().includes(buscaLub)));
    const container = document.getElementById('containerLubrificantesTanques');
    if (container) {
        if (lubs.length === 0) {
            container.innerHTML = `<p style="color: var(--text-muted); font-size: 0.9rem; text-align: center; padding: 20px;">Nenhum lubrificante cadastrado no estoque.</p>`;
            return;
        }

        container.innerHTML = lubs.map(lub => {
            const capacidadeGalao = Number(lub.litrosPorGalao || 20);
            const totalLitros = Math.max(calcularSaldoPorMovimentacoes(lub), 0);
            const galoes = Math.floor(totalLitros / capacidadeGalao);
            const litrosResto = (totalLitros % capacidadeGalao).toFixed(1);
            
            // Sub-balde partial level
            const remainingBaldePercent = ((totalLitros % capacidadeGalao) / capacidadeGalao) * 100;
            const limite = lub.limite_alerta || 40;
            const isLow = totalLitros <= limite;
            const colorCircle = isLow ? '#ef4444' : 'var(--accent-color)';

            return { isLow, html: `
                <div class="tq-lub${isLow ? ' baixo' : ''}">
                    <div class="tq-lub-nivel" title="Galão aberto: ${remainingBaldePercent.toFixed(0)}%"><i style="height:${remainingBaldePercent}%"></i></div>
                    <strong class="tq-lub-nome">${escapeHtmlEstoque(lub.nome)}</strong>
                    <span class="tq-lub-vol">${totalLitros.toFixed(1)} L</span>
                    <span class="tq-lub-gal">${galoes} × ${capacidadeGalao.toLocaleString('pt-BR')} L + ${litrosResto} L</span>
                    ${isLow ? `<span class="tq-lub-alerta" title="Abaixo do mínimo de ${limite} L"><i class="fa-solid fa-triangle-exclamation"></i> mín. ${limite} L</span>` : '<span></span>'}
                </div>` };
        }).sort((a, b) => Number(b.isLow) - Number(a.isLow)).map(x => x.html).join('');
    }
};

function escapeHtmlEstoque(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderHistoricoAbastecimentoDiesel(diesel) {
    const el = document.getElementById('dieselHistoricoAbastecimento');
    if (!el) return;
    const movs = obterMovimentacoesEstoque().filter(m => normalizarTipoMovimento(m.tipo) === 'ENTRADA'
        && ((diesel && m.itemId === diesel.id) || String(m.destino || '').toUpperCase().includes('TANQUE MESTRE DIESEL') || String(m.categoria || '').toUpperCase() === 'DIESEL'));
    const dataMov = m => String(m.criadoEm || m.data || '');
    const lista = movs.sort((a, b) => dataMov(b).localeCompare(dataMov(a))).slice(0, 20);
    if (!lista.length) { el.innerHTML = '<p class="tq-vazio">Nenhum abastecimento registrado.</p>'; return; }
    const fmtR = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const fmtD = m => { const d = String(m.data || m.criadoEm || '').slice(0, 10).split('-'); return d.length === 3 ? `${d[2]}/${d[1]}/${d[0]}` : (m.dataHora || '-'); };
    const totalL = lista.reduce((s, m) => s + Number(m.quantidade || 0), 0);
    el.innerHTML = `<table class="tq-hist" data-no-column-resize="true">
        <thead><tr><th>Data</th><th>Litros</th><th>R$/L</th><th>Total</th></tr></thead>
        <tbody>${lista.map(m => `<tr title="${escapeHtmlEstoque(m.observacao || '')}"><td>${fmtD(m)}</td><td class="num">${Math.round(Number(m.quantidade || 0)).toLocaleString('pt-BR')} L</td><td class="num">${fmtR(m.unitario)}</td><td class="num"><b>${fmtR(m.total || Number(m.quantidade || 0) * Number(m.unitario || 0))}</b></td></tr>`).join('')}</tbody>
        <tfoot><tr><td>${lista.length} abastec.</td><td class="num">${Math.round(totalL).toLocaleString('pt-BR')} L</td><td></td><td></td></tr></tfoot>
      </table>`;
}

window.salvarCapacidadeTanqueDieselEstoque = function() {
    const input = document.getElementById('dieselTankCapacityInput');
    if (!input) return;

    const capacidade = numeroDecimal(input.value);
    if (capacidade <= 0) {
        alert('Informe uma capacidade valida para o tanque.');
        window.renderSimuladores();
        return;
    }

    const diesel = obterItemDieselEstoque(false);
    const nivelAtual = Number(diesel?.quantidade || 0);
    if (nivelAtual > capacidade) {
        alert(`A capacidade informada e menor que o nivel atual do tanque (${formatarLitros(nivelAtual)}). Ajuste a capacidade ou o nivel atual primeiro.`);
        window.renderSimuladores();
        return;
    }

    salvarConfigTanqueDiesel({ capacidade });
    window.renderSimuladores();
    renderResumoEstoque();
};

window.ajustarNivelTanqueDieselEstoque = async function() {
    const input = document.getElementById('dieselTankLevelInput');
    if (!input) return;

    const novoNivel = numeroDecimal(input.value);
    const config = obterConfigTanqueDiesel();
    const capacidade = Number(config.capacidade) || 5000;

    if (novoNivel < 0) {
        alert('O nivel do tanque nao pode ser negativo.');
        window.renderSimuladores();
        return;
    }

    if (novoNivel > capacidade) {
        alert(`O nivel informado passa da capacidade do tanque (${formatarLitros(capacidade)}).`);
        window.renderSimuladores();
        return;
    }

    const diesel = obterItemDieselEstoque(true);
    const nivelAnterior = Number(diesel.quantidade || 0);
    if (Math.round(nivelAnterior) === Math.round(novoNivel)) {
        window.renderSimuladores();
        return;
    }

    try {
        await aplicarSaldoEstoque(diesel, novoNivel - nivelAnterior, { absoluto: novoNivel });
    } catch (err) {
        console.error('Erro ao gravar nivel do tanque:', err);
        alert('Nao foi possivel gravar o nivel do tanque agora. Tente novamente.');
        return;
    }

    try {
        await window.registrarMovimentacaoEstoque({
            tipo: novoNivel >= nivelAnterior ? 'ENTRADA' : 'SAÍDA',
            itemId: diesel.id,
            itemNome: diesel.nome,
            categoria: diesel.categoria,
            quantidade: Math.abs(novoNivel - nivelAnterior),
            unitario: Number(diesel.unitario || 0),
            destino: 'TANQUE MESTRE DIESEL',
            observacao: `Ajuste manual do nivel do tanque: ${formatarLitros(nivelAnterior)} para ${formatarLitros(novoNivel)}`
        });
    } catch (err) {
        console.error('Erro ao registrar ajuste do tanque:', err);
    }

    agendarRenderEstoque(0);
};

window.abrirModalReabastecerTanqueEstoque = function() {
    const diesel = obterItemDieselEstoque(true);
    const modal = document.getElementById('modalReabastecerTanqueEstoque');
    if (!modal) return;

    const data = document.getElementById('tanqueReabData');
    const desc = document.getElementById('tanqueReabDescricao');
    const qtd = document.getElementById('tanqueReabQtd');
    const unit = document.getElementById('tanqueReabUnitario');
    const obs = document.getElementById('tanqueReabObs');

    if (data) data.value = new Date().toISOString().split('T')[0];
    if (desc) desc.value = diesel?.nome || 'DIESEL COMUM';
    if (qtd) qtd.value = '';
    if (unit) unit.value = window.formatCurrencyValue ? window.formatCurrencyValue(Number(diesel?.unitario || 0)) : `R$ ${Number(diesel?.unitario || 0).toFixed(2)}`;
    if (obs) obs.value = '';

    window.calcularTotalReabastecimentoTanqueEstoque();
    modal.style.display = 'flex';
};

window.fecharModalReabastecerTanqueEstoque = function() {
    const modal = document.getElementById('modalReabastecerTanqueEstoque');
    if (modal) modal.style.display = 'none';
};

window.calcularTotalReabastecimentoTanqueEstoque = function() {
    const qtd = numeroDecimal(document.getElementById('tanqueReabQtd')?.value || 0);
    const unit = window.parseCurrencyValue
        ? window.parseCurrencyValue(document.getElementById('tanqueReabUnitario')?.value || '')
        : numeroDecimal(document.getElementById('tanqueReabUnitario')?.value || 0);
    const total = qtd * unit;
    const el = document.getElementById('tanqueReabTotal');
    if (el) el.textContent = total.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
};

window.salvarReabastecimentoTanqueEstoque = async function() {
    const data = document.getElementById('tanqueReabData')?.value || new Date().toISOString().split('T')[0];
    const descricao = (document.getElementById('tanqueReabDescricao')?.value || 'DIESEL COMUM').trim().toUpperCase();
    const qtd = numeroDecimal(document.getElementById('tanqueReabQtd')?.value || 0);
    const unit = window.parseCurrencyValue
        ? window.parseCurrencyValue(document.getElementById('tanqueReabUnitario')?.value || '')
        : numeroDecimal(document.getElementById('tanqueReabUnitario')?.value || 0);
    const obs = (document.getElementById('tanqueReabObs')?.value || '').trim();
    const config = obterConfigTanqueDiesel();
    const capacidade = Number(config.capacidade) || 5000;

    if (qtd <= 0 || unit < 0) {
        alert('Informe quantidade e valor unitario corretamente.');
        return;
    }

    const diesel = obterItemDieselEstoque(true);
    const nivelAnterior = Number(diesel.quantidade || 0);
    const novoNivel = nivelAnterior + qtd;

    if (novoNivel > capacidade && !confirm(`Esta entrada passara da capacidade configurada do tanque (${formatarLitros(capacidade)}). Deseja continuar mesmo assim?`)) {
        return;
    }

    try {
        await aplicarSaldoEstoque(diesel, qtd, { campos: { nome: descricao || diesel.nome || 'DIESEL COMUM', categoria: 'DIESEL', unitario: unit } });
    } catch (err) {
        console.error('Erro ao gravar reabastecimento:', err);
        alert('Nao foi possivel gravar o reabastecimento agora. Tente novamente.');
        return;
    }
    salvarConfigTanqueDiesel({ descricaoDiesel: diesel.nome });

    try {
        await window.registrarMovimentacaoEstoque({
            tipo: 'ENTRADA',
            itemId: diesel.id,
            itemNome: diesel.nome,
            categoria: diesel.categoria,
            quantidade: qtd,
            unitario: unit,
            destino: 'TANQUE MESTRE DIESEL',
            observacao: `Reabastecimento do tanque mestre em ${data}. ${obs}`.trim()
        });

        window.fecharModalReabastecerTanqueEstoque();
        agendarRenderEstoque(0);
        alert('Entrada de diesel registrada no tanque mestre e nas movimentacoes do estoque.');
    } catch (err) {
        console.error('Erro ao salvar reabastecimento do tanque:', err);
    }
};

// --- LOG DE MOVIMENTAÇÕES DE ESTOQUE ---

// Register stock movement and persist to Firestore
window.registrarMovimentacaoEstoque = async function({
    tipo,
    itemId,
    itemNome,
    categoria,
    quantidade,
    unitario,
    frotaId = '',
    frotaPlaca = '',
    destino = '',
    retiradoPor = '',
    funcionarioId = '',
    funcionarioNome = '',
    observacao = ''
}) {
    const usuario = obterUsuarioOperacaoEstoque();
    // Build movement object
    const nova = {
        id: 'mov_' + new Date().getTime() + '_' + Math.floor(Math.random() * 1000),
        tipo,
        data: new Date().toISOString().split('T')[0],
        dataHora: new Date().toLocaleDateString('pt-BR') + ' ' + new Date().toLocaleTimeString('pt-BR', {hour: '2-digit', minute:'2-digit'}),
        itemId,
        itemNome,
        categoria,
        quantidade: parseFloat(quantidade) || 0,
        unitario: parseFloat(unitario) || 0,
        total: (parseFloat(quantidade) || 0) * (parseFloat(unitario) || 0),
        frotaId,
        frotaPlaca,
        destino,
        retiradoPor,
        funcionarioId,
        funcionarioNome,
        autorUid: usuario.uid,
        autorNome: usuario.nome,
        autorEmail: usuario.email,
        observacao,
        criadoEm: new Date().toISOString()
    };
    const movsLocal = JSON.parse(localStorage.getItem(MOV_KEY)) || [];
    movsLocal.unshift(nova);
    localStorage.setItem(MOV_KEY, JSON.stringify(movsLocal));
    movimentacoesEstoque = [nova, ...movimentacoesEstoque.filter(m => m.id !== nova.id)];
    // Persist to Firestore
    try {
        if (db) {
            const meta = window.AppTenant?.withTenantMeta
                ? window.AppTenant.withTenantMeta(nova, true)
                : nova;
            await setDoc(doc(db, 'estoque_movimentacoes', nova.id), meta);
        } else if (window.FS) {
            await window.FS.setDoc('estoque_movimentacoes', nova.id, nova);
        }
        // Update local cache
        window.renderizarMovimentacoesEstoque();
        document.dispatchEvent(new CustomEvent('estoqueUpdated', { detail: nova }));
        console.log(`[Almoxarifado] Movimento gravado no Firestore: ${nova.id}`);
    } catch (err) {
        console.error('Erro ao gravar movimento no Firestore', err);
        const msg = err?.code === 'permission-denied'
            ? 'Sem permissao para gravar movimentacao de estoque na nuvem. Verifique se voce entrou com o usuario administrador correto.'
            : `Nao foi possivel registrar a movimentacao na nuvem: ${err?.message || 'erro desconhecido'}`;
        alert(msg);
        throw err;
    }
};

window.registrarSaidaEstoqueFrota = async function({
    itemNome,
    tipoInsumo,
    quantidade,
    unitario,
    frotaId = '',
    frotaPlaca = '',
    destino = '',
    observacao = ''
}) {
    const qtd = parseFloat(quantidade) || 0;
    const preco = parseFloat(unitario) || 0;

    if (qtd <= 0 || preco < 0) {
        throw new Error('Quantidade ou valor unitario invalido para saida de estoque.');
    }

    itensEstoque = obterEstoque();
    const nomeBusca = (itemNome || '').toUpperCase();
    const item = itensEstoque.find(i => (i.nome || '').toUpperCase() === nomeBusca)
        || itensEstoque.find(i => (i.categoria || '').toUpperCase() === (tipoInsumo || '').toUpperCase());

    if (!item) {
        throw new Error(`Item de estoque nao encontrado: ${itemNome}`);
    }

    if (item.quantidade <= 0) {
        alert(`Não é possível abastecer. O estoque de ${item.nome} está zerado.`);
        return null;
    }

    if (item.quantidade < qtd) {
        alert(`Não é possível abastecer ${qtd.toLocaleString('pt-BR')} L. Saldo disponível de ${item.nome}: ${Number(item.quantidade || 0).toLocaleString('pt-BR')} L.`);
        return null;
    }

    try {
        await aplicarSaldoEstoque(item, -qtd, { minimo: 0 });
    } catch (err) {
        if (err.message === 'SALDO_INSUFICIENTE') {
            alert(`Não é possível abastecer ${qtd.toLocaleString('pt-BR')} L. Saldo atual de ${item.nome}: ${Number(err.saldoAtual || 0).toLocaleString('pt-BR')} L (outro lançamento foi feito antes).`);
            return null;
        }
        throw err;
    }

    await window.registrarMovimentacaoEstoque({
        tipo: 'SAÍDA',
        itemId: item.id,
        itemNome: item.nome,
        categoria: item.categoria,
        quantidade: qtd,
        unitario: preco,
        frotaId,
        frotaPlaca,
        destino,
        observacao
    });

    agendarRenderEstoque();
    document.dispatchEvent(new CustomEvent('estoqueUpdated', { detail: { itemId: item.id, itemNome: item.nome } }));

    return item;
};

function getLimiteEstoque(item) {
    return item.limite_alerta !== undefined && item.limite_alerta !== null
        ? Number(item.limite_alerta)
        : (item.categoria === 'DIESEL' ? 1000 : item.categoria === 'LUBRIFICANTES' ? 40 : 3);
}

function renderResumoEstoque() {
    const itens = obterEstoque();
    const diesel = itens.find(i => i.categoria === 'DIESEL' || (i.nome || '').toUpperCase().includes('DIESEL'));
    const dieselQtd = diesel ? calcularSaldoPorMovimentacoes(diesel) : 0;
    const itensBaixos = itens.filter(item => (Number(item.quantidade) || 0) <= getLimiteEstoque(item));
    const valorTotal = itens.reduce((acc, item) => acc + ((Number(item.quantidade) || 0) * precoLitroItemEstoque(item)), 0);

    const set = (id, value) => {
        const el = document.getElementById(id);
        if (el) el.textContent = value;
    };

    set('estoqueResumoDiesel', `${Math.round(dieselQtd).toLocaleString('pt-BR')} L`);
    set('estoqueResumoItens', itens.length);
    set('estoqueResumoAcabando', itensBaixos.length);
    set('estoqueResumoValor', valorTotal.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));

    const lista = document.getElementById('estoqueResumoListaBaixa');
    if (!lista) return;
    if (itensBaixos.length === 0) {
        lista.innerHTML = '<div style="color: var(--text-muted);">Nenhum item abaixo do mínimo.</div>';
        return;
    }
    lista.innerHTML = itensBaixos.slice(0, 8).map(item => {
        const unidade = item.categoria === 'DIESEL' || item.categoria === 'LUBRIFICANTES' ? 'L' : 'Un';
        return `
            <div style="border:1px solid rgba(248,113,113,0.28); background:rgba(248,113,113,0.08); border-radius:10px; padding:10px;">
                <strong style="color:white; display:block;">${item.nome}</strong>
                <small style="color:#fca5a5;">Saldo: ${Number(item.quantidade || 0).toLocaleString('pt-BR')} ${unidade} | Mínimo: ${getLimiteEstoque(item).toLocaleString('pt-BR')} ${unidade}</small>
            </div>
        `;
    }).join('');
}

async function validarSenhaMovimentacaoEstoque(mensagem = 'Digite sua senha operacional para confirmar esta operacao:') {
    const senha = prompt(mensagem);
    if (!senha) return false;

    if (!auth?.currentUser) {
        alert('Usuario autenticado nao encontrado. Faca login novamente.');
        return false;
    }

    try {
        await validarSenhaOperacional(senha);
        return true;
    } catch (err) {
        console.error('Senha invalida para operacao de estoque:', err);
        alert(`${err.message || 'Senha operacional incorreta.'} Operacao cancelada.`);
        return false;
    }
}

// Estorna a movimentacao e remove o lancamento do historico.
window.excluirMovimentacaoEstoque = async function(id) {
    const autorizado = await window.confirmarExclusaoComSenha('Deseja realmente ESTORNAR este movimento? Isso revertera o estoque e removera o registro.');
    if (!autorizado) return;

    try {
        const movs = JSON.parse(localStorage.getItem(MOV_KEY) || '[]');
        const mov = movimentacoesEstoque.find(m => m.id === id) || movs.find(m => m.id === id);
        if (!mov) {
            alert('Movimento nao encontrado.');
            return;
        }

        itensEstoque = obterEstoque();
        const item = itensEstoque.find(i => i.id === mov.itemId);
        if (item) {
            let delta = 0;
            if (mov.tipo === 'ENTRADA') {
                delta = -Number(mov.quantidade || 0);
            } else if ((mov.tipo || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'SAIDA') {
                delta = Number(mov.quantidade || 0);
            }
            if (delta) await aplicarSaldoEstoque(item, delta);
        } else {
            alert('Aviso: o item original foi excluido. O lancamento sera removido, mas o estoque nao pode ser revertido.');
        }

        if (window.FS) await window.FS.deleteDoc('estoque_movimentacoes', id);
        movimentacoesEstoque = movimentacoesEstoque.filter(m => m.id !== id);
        localStorage.setItem(MOV_KEY, JSON.stringify(movs.filter(m => m.id !== id)));

        renderizarMovimentacoesEstoque();
        renderizarEstoque();
        window.renderSimuladores();
        renderResumoEstoque();
        alert('Lancamento estornado e estoque restabelecido com sucesso.');
    } catch (err) {
        console.error('Erro ao estornar movimento de estoque:', err);
        alert('Falha ao estornar movimento. Consulte o console.');
    }
};

// Exclui somente o lancamento da movimentacao. Exige senha e nao altera saldo.
window.apagarMovimentacaoEstoque = async function(id) {
    const movs = JSON.parse(localStorage.getItem(MOV_KEY) || '[]');
    const mov = movimentacoesEstoque.find(m => m.id === id) || movs.find(m => m.id === id);
    if (!mov) {
        alert('Movimento nao encontrado.');
        return;
    }

    if (!confirm(`Deseja EXCLUIR apenas este lancamento de ${mov.tipo}? O saldo do estoque nao sera alterado.`)) return;

    const senhaOk = await validarSenhaMovimentacaoEstoque('Digite sua senha de login para excluir este lancamento:');
    if (!senhaOk) return;

    try {
        if (window.FS) await window.FS.deleteDoc('estoque_movimentacoes', id);
        movimentacoesEstoque = movimentacoesEstoque.filter(m => m.id !== id);
        localStorage.setItem(MOV_KEY, JSON.stringify(movs.filter(m => m.id !== id)));

        window.renderizarMovimentacoesEstoque();
        alert('Lancamento excluido com sucesso.');
    } catch (err) {
        console.error('Erro ao excluir lancamento de estoque:', err);
        alert('Falha ao excluir lancamento. Consulte o console.');
    }
};

window.abrirModalNovaMovimentacao = function() {
    document.getElementById('movTipo').value = 'SAÍDA';
    document.getElementById('movData').value = new Date().toISOString().split('T')[0];
    document.getElementById('movQtd').value = '';
    document.getElementById('movUnitario').value = '';
    document.getElementById('movDestino').value = '';
    document.getElementById('movObs').value = '';
    const retEl = document.getElementById('movRetiradoPor');
    if (retEl) retEl.value = '';
    const funcEl = document.getElementById('movFuncionarioId');
    if (funcEl) funcEl.innerHTML = '<option value="">Carregando funcionários...</option>';

    popularItensMovimentacaoManual();
    popularFuncionariosMovimentacaoManual();

    // Populate dropdown with vehicles list
    const selectFrota = document.getElementById('movFrotaId');
    if (selectFrota) {
        const frota = JSON.parse(localStorage.getItem(FROTA_KEY)) || [];
        selectFrota.innerHTML = '<option value="">-- SELECIONE SE FOI USADO NA FROTA --</option>' + 
            frota.map(v => `<option value="${v.id}">${v.modelo} (${v.placa})</option>`).join('');
    }

    window.onChangeMovTipo(); // setup visibility
    document.getElementById('modalNovaMovimentacao').style.display = 'flex';
};

async function popularFuncionariosMovimentacaoManual() {
    const select = document.getElementById('movFuncionarioId');
    if (!select) return;
    const funcionarios = await obterFuncionariosEstoque();
    select.innerHTML = '<option value="">-- SELECIONE SE FOR ENTREGA PARA FUNCIONÁRIO --</option>' +
        funcionarios
            .filter(f => f?.id && f?.nome)
            .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))
            .map(f => `<option value="${f.id}" data-nome="${String(f.nome || '').replace(/"/g, '&quot;')}">${f.nome}${f.funcao ? ` - ${f.funcao}` : ''}</option>`)
            .join('');
}

function itemControladoPorFrota(item) {
    const categoria = (item?.categoria || '').toUpperCase();
    const nome = (item?.nome || '').toUpperCase();
    const ehGraxa = nome.includes('GRAXA');
    if (ehGraxa) return false;
    return categoria === 'DIESEL' || categoria === 'LUBRIFICANTES' || nome.includes('DIESEL') || nome.includes('LUBRIFICANTE') || nome.includes('ÓLEO') || nome.includes('OLEO');
}

function popularItensMovimentacaoManual() {
    const selectItem = document.getElementById('movItemId');
    if (!selectItem) return;
    const tipo = document.getElementById('movTipo')?.value || 'SAÍDA';
    itensEstoque = obterEstoque();
    const itensPermitidos = tipo === 'SAÍDA'
        ? itensEstoque.filter(item => !itemControladoPorFrota(item))
        : itensEstoque;
    selectItem.innerHTML = '<option value="">-- SELECIONE O ITEM --</option>' +
        itensPermitidos.map(item => `<option value="${item.id}">${item.nome} (${item.categoria}) [Saldo: ${item.quantidade.toFixed(1)}]</option>`).join('');
}

window.fecharModalNovaMovimentacao = function() {
    document.getElementById('modalNovaMovimentacao').style.display = 'none';
};

// Atalho: abre o modal configurado para movimentar o item selecionado.
window.abrirSaidaRapida = function(itemId) {
    window.abrirModalNovaMovimentacao();
    const st = document.getElementById('movTipo');
    if (st) { st.value = 'SAÍDA'; window.onChangeMovTipo(); }
    const si = document.getElementById('movItemId');
    if (si && itemId) { si.value = itemId; window.onChangeMovItem(); }
    setTimeout(() => document.getElementById('movQtd')?.focus(), 150);
};

window.onChangeMovTipo = function() {
    const tipo = document.getElementById('movTipo').value;
    const containerFrota = document.getElementById('containerMovFrota');
    if (containerFrota) {
        containerFrota.style.display = tipo === 'SAÍDA' ? 'block' : 'none';
    }
    popularItensMovimentacaoManual();
};

window.onChangeMovItem = function() {
    const itemId = document.getElementById('movItemId').value;
    if (!itemId) return;

    itensEstoque = obterEstoque();
    const item = itensEstoque.find(i => i.id === itemId);
    if (item) {
        // Auto-set the unit price of the selected item
        const inputPreco = document.getElementById('movUnitario');
        if (inputPreco) {
            inputPreco.value = window.formatCurrencyValue(item.unitario);
        }
    }
};

window.onChangeMovFrota = function() {
    const selectFrota = document.getElementById('movFrotaId');
    if (!selectFrota) return;

    const optSelected = selectFrota.options[selectFrota.selectedIndex];
    if (optSelected && optSelected.value) {
        // Auto-set the destination if vehicle selected
        const inputDestino = document.getElementById('movDestino');
        if (inputDestino) {
            inputDestino.value = `Frota: ${optSelected.text}`;
        }
    }
};

window.onChangeMovFuncionario = function() {
    const select = document.getElementById('movFuncionarioId');
    const input = document.getElementById('movRetiradoPor');
    if (!select || !input) return;
    const opt = select.options[select.selectedIndex];
    if (opt?.value) input.value = (opt.dataset.nome || opt.text || '').split(' - ')[0].toUpperCase();
};

// Form submit event for new manual transaction
async function salvarNovaMovimentacaoManual(e) {
    e.preventDefault();

    const tipo = document.getElementById('movTipo').value;
    const itemId = document.getElementById('movItemId').value;
    const data = document.getElementById('movData').value || new Date().toISOString().split('T')[0];
    const quantidade = parseFloat(document.getElementById('movQtd').value) || 0;
    const unitario = window.parseCurrencyValue(document.getElementById('movUnitario').value) || 0;
    const retiradoPor = (document.getElementById('movRetiradoPor')?.value || '').trim().toUpperCase();
    const funcionarioSelect = document.getElementById('movFuncionarioId');
    const funcionarioId = funcionarioSelect?.value || '';
    const funcionarioNome = funcionarioId
        ? ((funcionarioSelect.options[funcionarioSelect.selectedIndex]?.dataset.nome || funcionarioSelect.options[funcionarioSelect.selectedIndex]?.text || '').split(' - ')[0].toUpperCase())
        : '';
    const frotaSelect = document.getElementById('movFrotaId');
    const frotaId = frotaSelect ? frotaSelect.value : '';
    let frotaPlaca = '';
    
    if (frotaSelect && frotaId) {
        const opt = frotaSelect.options[frotaSelect.selectedIndex];
        if (opt) frotaPlaca = opt.text;
    }

    const destino = document.getElementById('movDestino').value.trim() || (tipo === 'ENTRADA' ? 'REPOSIÇÃO ESTOQUE' : 'CONSUMO OPERACIONAL');
    const observacao = document.getElementById('movObs').value.trim() || 'Lançamento manual de movimentação';

    if (!itemId || quantidade <= 0 || unitario < 0) {
        alert("Preencha todos os campos obrigatórios corretamente.");
        return;
    }

    itensEstoque = obterEstoque();
    const item = itensEstoque.find(i => i.id === itemId);
    if (tipo === 'SAÍDA' && itemControladoPorFrota(item)) {
        alert('Saídas de diesel e lubrificantes de máquinas devem ser lançadas pelo Controle de Frota.');
        return;
    }
    if (!item) {
        alert("Item de estoque inválido.");
        return;
    }

    // Apply stock logic
    if (tipo === 'SAÍDA') {
        if (item.quantidade < quantidade) {
            if (!confirm(`Atenção: A quantidade de saída lançada (${quantidade}) é maior do que o saldo físico em estoque (${item.quantidade}). Deseja continuar e deixar o estoque negativo?`)) {
                return;
            }
        }
    }

    // Grava o saldo pelo banco (transacao)
    try {
        await aplicarSaldoEstoque(item, tipo === 'SAÍDA' ? -quantidade : quantidade);
    } catch (err) {
        console.error('Erro ao gravar movimentacao de estoque:', err);
        alert('Nao foi possivel gravar a movimentacao agora. Tente novamente.');
        return;
    }

    // Save transaction entry
    window.registrarMovimentacaoEstoque({
        tipo,
        itemId,
        itemNome: item.nome,
        categoria: item.categoria,
        quantidade,
        unitario,
        frotaId,
        frotaPlaca,
        destino,
        retiradoPor,
        funcionarioId,
        funcionarioNome,
        observacao: (funcionarioNome ? `Funcionário vinculado: ${funcionarioNome}. ` : '') + (retiradoPor ? `Responsável: ${retiradoPor}. ` : '') + observacao + ' (Manual)'
    });

    // Close and refresh
    fecharModalNovaMovimentacao();
    renderizarEstoque();
    window.renderSimuladores();
    window.renderizarMovimentacoesEstoque();

    alert("Movimentação registrada com sucesso no almoxarifado!");
}

window.renderizarMovimentacoesEstoque = function() {
    const tbody = document.getElementById('corpoTabelaMovimentacoesEstoque');
    if (!tbody) return;

    const query = (document.getElementById('buscaMovimentacao')?.value || '').trim().toUpperCase();
    const tipoFiltro = document.getElementById('filtroMovTipo')?.value || 'TODOS';

    let movs = JSON.parse(localStorage.getItem(MOV_KEY)) || [];

    // Filter by type
    if (tipoFiltro !== 'TODOS') {
        movs = movs.filter(m => m.tipo === tipoFiltro);
    }

    // Filter by text search
    if (query) {
        movs = movs.filter(m => 
            (m.itemNome || '').toUpperCase().includes(query) ||
            (m.categoria || '').toUpperCase().includes(query) ||
            (m.destino || '').toUpperCase().includes(query) ||
            (m.frotaPlaca || '').toUpperCase().includes(query) ||
            (m.funcionarioNome || '').toUpperCase().includes(query) ||
            (m.autorNome || '').toUpperCase().includes(query) ||
            (m.autorEmail || '').toUpperCase().includes(query) ||
            (m.observacao || '').toUpperCase().includes(query)
        );
    }

    if (!query && tipoFiltro === 'TODOS') {
        movs = movs.slice(0, 80);
    }

    if (movs.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="9" style="text-align: center; color: var(--text-muted); padding: 40px 15px;">
                    <i class="fa-solid fa-list-check" style="font-size: 2rem; margin-bottom: 12px; color: var(--text-muted);"></i><br>
                    Nenhuma movimentação registrada no histórico.
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = movs.map(mov => {
        const tipoBadge = mov.tipo === 'ENTRADA' 
            ? `<span style="background: rgba(34, 197, 94, 0.15); border: 1px solid rgba(34, 197, 94, 0.3); color: #4ade80; padding: 4px 8px; border-radius: 6px; font-weight: bold; font-size: 0.72rem; white-space: nowrap;"><i class="fa-solid fa-circle-arrow-up"></i> ENTRADA</span>`
            : `<span style="background: rgba(239, 68, 68, 0.15); border: 1px solid rgba(239, 68, 68, 0.3); color: #f87171; padding: 4px 8px; border-radius: 6px; font-weight: bold; font-size: 0.72rem; white-space: nowrap;"><i class="fa-solid fa-circle-arrow-down"></i> SAÍDA</span>`;

        const totalVal = mov.total || (mov.quantidade * mov.unitario);
        const unidade = mov.categoria === 'DIESEL' || mov.categoria === 'LUBRIFICANTES' ? 'L' : 'Un';
        
        return `
            <tr style="border-bottom: 1px solid var(--panel-border); font-size: 0.85rem; transition: background 0.15s;" onmouseover="this.style.background='rgba(255,255,255,0.02)'" onmouseout="this.style.background='none'">
                <td style="padding: 10px 8px; white-space: nowrap; color: var(--text-muted); font-size: 0.78rem; text-align: center; vertical-align: middle;">${mov.dataHora}</td>
                <td style="padding: 10px 8px; text-align: center; vertical-align: middle;">${tipoBadge}</td>
                <td style="padding: 10px 10px; font-weight: 700; color: white; text-align: center; vertical-align: middle; line-height: 1.25;">
                    ${mov.itemNome}<br>
                    <span style="font-size: 0.7rem; color: var(--accent-color); font-weight: bold; text-transform: uppercase;">${mov.categoria}</span>
                </td>
                <td style="padding: 10px 8px; text-align: center; vertical-align: middle; font-weight: bold; color: white;">
                    ${mov.quantidade.toFixed(1)} ${unidade}
                </td>
                <td style="padding: 10px 8px; text-align: center; vertical-align: middle; color: var(--text-muted);">R$ ${(Number(mov.unitario) || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                <td style="padding: 10px 8px; text-align: center; vertical-align: middle; font-weight: bold; color: var(--accent-color);">R$ ${totalVal.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                <td style="padding: 10px 8px; color: #60a5fa; font-weight: 500; text-align: center; vertical-align: middle; line-height: 1.25;">
                    ${mov.frotaPlaca ? `<i class="fa-solid fa-truck-pickup" style="font-size: 0.75rem;"></i> ${mov.frotaPlaca}` : mov.destino || 'Uso Geral'}
                    ${mov.funcionarioNome ? `<br><span style="font-size: 0.72rem; color: #4ade80;"><i class="fa-solid fa-id-card-clip"></i> EPI: ${mov.funcionarioNome}</span>` : ''}
                    ${mov.retiradoPor ? `<br><span style="font-size: 0.72rem; color: #a78bfa;"><i class="fa-solid fa-user"></i> ${mov.retiradoPor}</span>` : ''}
                </td>
                <td style="padding: 10px 8px; color: var(--text-muted); font-size: 0.8rem; max-width: 190px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: center; vertical-align: middle;" title="${mov.observacao || ''}${mov.autorNome ? ` | Lançado por: ${mov.autorNome}` : ''}">
                    ${mov.observacao || '-'}
                    ${mov.autorNome ? `<br><span style="font-size:0.7rem; color:#94a3b8;"><i class="fa-solid fa-user-check"></i> ${mov.autorNome}</span>` : ''}
                </td>
                <td style="padding: 10px 8px; text-align: center; vertical-align: middle;">
                    <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap;">
                        <button type="button" class="btn-action-card mov-acao-ic" onclick="window.excluirMovimentacaoEstoque('${mov.id}')" title="Estornar (desfaz o saldo)" aria-label="Estornar" style="color: #f87171;"><i class="fa-solid fa-rotate-left"></i></button>
                        <button type="button" class="btn-action-card mov-acao-ic" onclick="window.apagarMovimentacaoEstoque('${mov.id}')" title="Excluir só o registro (com senha)" aria-label="Excluir" style="color: #fb7185;"><i class="fa-solid fa-trash-can"></i></button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
};


// Sincronização em tempo real quando o usuário muda para a aba de estoque
document.addEventListener('click', (e) => {
    const link = e.target.closest('.sidebar nav ul li a, .dropdown-item[data-target]');
    if (!link) return;

    const targetId = link.getAttribute('data-target');
    if (targetId === 'view-estoque') {
        agendarRenderEstoque();
    }
});

document.addEventListener('estoqueUpdated', () => {
    agendarRenderEstoque();
});

// ===== Etiquetas QR / comando de voz (ver estoque-qr.js) =====
window.listarItensEstoqueQr = () => obterEstoque();
window.listarFuncionariosEstoqueQr = () => obterFuncionariosEstoque();

// Da um codigo EST-0001... aos itens que ainda nao tem e grava so esse campo no banco.
window.garantirCodigosEstoque = async function() {
    obterEstoque();
    const novos = gerarCodigosEstoque(itensEstoque || []);
    const ids = Object.keys(novos);
    if (!ids.length) return obterEstoque();
    itensEstoque.forEach(item => { if (novos[item.id]) item.codigoInterno = novos[item.id]; });
    salvarEstoque(itensEstoque);
    if (window.FS?.updateDoc) {
        for (const id of ids) {
            try { await window.FS.updateDoc('estoque', id, { codigoInterno: novos[id] }); }
            catch (err) { console.warn('Codigo do item nao gravado na nuvem:', id, err); }
        }
    }
    return obterEstoque();
};

// Abre a saida ja preenchida (QR ou voz). Nada e gravado sem o usuario confirmar no formulario.
window.abrirBaixaEstoque = async function({ itemId, quantidade, frotaId, funcionarioId, observacao } = {}) {
    window.abrirSaidaRapida(itemId);
    await popularFuncionariosMovimentacaoManual();
    if (quantidade > 0) { const q = document.getElementById('movQtd'); if (q) q.value = quantidade; }
    if (frotaId) {
        const s = document.getElementById('movFrotaId');
        if (s && [...s.options].some(o => o.value === frotaId)) { s.value = frotaId; window.onChangeMovFrota(); }
    }
    if (funcionarioId) {
        const s = document.getElementById('movFuncionarioId');
        if (s && [...s.options].some(o => o.value === funcionarioId)) { s.value = funcionarioId; window.onChangeMovFuncionario(); }
    }
    if (observacao) { const o = document.getElementById('movObs'); if (o) o.value = observacao.toUpperCase().slice(0, 200); }
    document.getElementById(quantidade > 0 ? 'movObs' : 'movQtd')?.focus();
};

window.recarregarTelaEstoque = () => agendarRenderEstoque(0);
