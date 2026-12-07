import { calcularModeloFrete, compararModelosFrete, normalizarModeloFrete, MODELOS_FRETE } from './frete-modelo-core.mjs?v=1';
import { db, auth, onAuthStateChanged, collection, addDoc, getDocs, query, where, orderBy, limit, doc, getDoc, updateDoc, runTransaction } from './firebase-init.js?v=romaneio-salvamento-seguro-2';

console.log("Romaneio V2: Script carregado");

// Estado global do romaneio atual
let romaneioAtual = {
    numero: 0,
    clienteId: '',
    cliente: '',
    formaPagamento: '',
    prazoPagamento: '',
    prazoPrimeiroVencimentoDias: 0,
    quantidadeParcelas: 1,
    intervaloParcelasDias: 30,
    observacaoCliente: '',
    logistica: {
        dataCarregamento: '',
        dataDescarregamento: '',
        motorista: '',
        caminhao: '',
        placa: '',
        responsavelFrete: '',
        valorFrete: 0,
        adicionalFrete: 0,
        obsFrete: ''
    },
    pacotes: [], 
    financeiro: {
        taxaNF: 0,
        totalGeral: 0,
        adicionalMadeira: 0,
        baseNF: 'INTEIRA',
        obsMadeira: ''
    }
};

let produtosDisponiveis = [];
let clientesDisponiveis = [];
let transportadorasDisponiveis = [];
let patioRelatorioRomaneio = null;
let patioItensDisponiveis = [];
let patioCarregamentoSequencia = 0;
let pacoteEditandoId = null;

function parseNumeroBR(valor) {
    const n = parseFloat(String(valor || '').replace(',', '.').replace(/[^\d.-]/g, ''));
    return Number.isFinite(n) ? n : 0;
}

function arredondarParaBaixo(valor, casas = 2) {
    const numero = Number(valor) || 0;
    const fator = Math.pow(10, casas);
    // Evita que 10,301 x 960 vire 9.888,959999... e perca um centavo ao truncar.
    const escalado = Number((numero * fator).toFixed(8));
    return Math.floor(escalado + 0.0000001) / fator;
}

const BASE_NF_ROMANEIO = Object.freeze({
    INTEIRA: { fator: 1, descricao: 'nota inteira' },
    MEIA: { fator: 0.5, descricao: 'meia nota' },
    TERCO: { fator: 1 / 3, descricao: '1/3 da nota' },
    QUARTO: { fator: 0.25, descricao: '1/4 da nota' }
});

function obterConfigBaseNFRomaneio(valor) {
    return BASE_NF_ROMANEIO[String(valor || 'INTEIRA').toUpperCase()] || BASE_NF_ROMANEIO.INTEIRA;
}

function calcularBaseNFRomaneio(total, valor) {
    const config = obterConfigBaseNFRomaneio(valor);
    return arredondarParaBaixo((Number(total) || 0) * config.fator, 2);
}

function descricaoBaseNFRomaneio(valor) {
    return obterConfigBaseNFRomaneio(valor).descricao;
}

function formatarM3Baixo(valor) {
    return arredondarParaBaixo(valor, 3).toFixed(3);
}

function parseFreteUnitario(valor) {
    if (valor === null || valor === undefined || valor === '') return 0;
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;

    const texto = String(valor).trim().replace(/^R\$\s*/i, '').replace(/\s/g, '');
    if (!texto) return 0;

    // No frete, "110" significa R$ 110,00. Ponto isolado com ate duas casas
    // tambem pode ser decimal digitado no teclado (110.50).
    if (texto.includes(',')) {
        return Number(texto.replace(/\./g, '').replace(',', '.')) || 0;
    }
    if (/^-?\d+\.\d{1,2}$/.test(texto)) {
        return Number(texto) || 0;
    }
    return Number(texto.replace(/[^\d-]/g, '')) || 0;
}

function formatarFreteUnitario(event) {
    const input = event?.currentTarget || event?.target;
    if (!input) return;
    input.value = window.formatCurrencyValue(parseFreteUnitario(input.value));
}

function prepararEdicaoFreteUnitario(input) {
    if (!input) return;
    input.addEventListener('focus', () => {
        const valor = parseFreteUnitario(input.value);
        input.value = valor ? String(valor).replace('.', ',') : '';
        input.select();
    });
    input.addEventListener('blur', formatarFreteUnitario);
}

// 1. INICIALIZAÇÃO IMEDIATA (Para data e eventos)
function prepararInterface() {
    console.log("Romaneio V2: Preparando interface...");
    
    // Data de hoje (Imediato)
    const hoje = new Date();
    const amanha = new Date(hoje);
    amanha.setDate(hoje.getDate() + 1);
    const hj = hoje.toISOString().split('T')[0];
    const proxDia = amanha.toISOString().split('T')[0];
    const inputData = document.getElementById('v2-data-carreg');
    if (inputData) {
        inputData.value = hj;
        console.log("Romaneio V2: Data automática definida para " + hj);
    }
    const inputDataDescarreg = document.getElementById('v2-data-descarreg');
    if (inputDataDescarreg && !inputDataDescarreg.value) {
        inputDataDescarreg.value = proxDia;
    }

    romaneioAtual.numero = `ROM-${Date.now().toString().slice(-6)}`;
    const elNum = document.getElementById('v2-numero-ordem');
    if (elNum) elNum.value = romaneioAtual.numero;

    configurarEventos();
    
}

function carregarDadosRomaneio() {
    return Promise.all([
        carregarClientesParaRomaneio(),
        carregarProdutosParaRomaneio(),
        carregarTransportadorasParaRomaneio(),
        carregarPatioParaRomaneio()
    ]);
}

const romaneioSectionLoader = window.SectionLoader?.register('view-romaneio-v2', carregarDadosRomaneio);

// 2. RE-TENTATIVA APÓS LOGIN (Para garantir acesso ao Firebase)
onAuthStateChanged(auth, (user) => {
    if (user && document.getElementById('view-romaneio-v2')?.classList.contains('active-section')) {
        console.log("Romaneio V2: Usuário autenticado, atualizando listas...");
        romaneioSectionLoader?.load(true);
    }
});

async function carregarClientesParaRomaneio() {
    const select = document.getElementById('v2-select-cliente');
    if (!select) return;

    try {
        console.log("Romaneio V2: Buscando clientes...");
        const snap = await getDocs(collection(db, "clientes"));
        clientesDisponiveis = [];
        
        select.innerHTML = '<option value="">Selecione um cliente...</option>';
        
        if (snap.empty) {
            console.warn("Romaneio V2: Coleção de clientes está vazia.");
            return;
        }

        snap.forEach(doc => {
            const c = { id: doc.id, ...doc.data() };
            clientesDisponiveis.push(c);
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.nome || 'Sem Nome';
            select.appendChild(opt);
        });
        console.log(`Romaneio V2: ${clientesDisponiveis.length} clientes carregados.`);
    } catch (e) { 
        console.error("Erro ao carregar clientes:", e);
    }
}

async function carregarProdutosParaRomaneio() {
    const select = document.getElementById('v2-select-produto');
    if (!select) return;
    try {
        const snap = await getDocs(collection(db, "produtos"));
        produtosDisponiveis = [];
        select.innerHTML = '<option value="">Selecione uma madeira...</option>';
        const optManual = document.createElement('option');
        optManual.value = '__manual__';
        optManual.textContent = 'Madeira manual / nao cadastrada';
        select.appendChild(optManual);
        snap.forEach(doc => {
            const p = { id: doc.id, ...doc.data() };
            produtosDisponiveis.push(p);
        });
        produtosDisponiveis.sort((a, b) => {
            const classe = (valor) => {
                const texto = String(valor || '').toUpperCase();
                if (texto.includes('1')) return 1;
                if (texto.includes('2')) return 2;
                if (texto.includes('3')) return 3;
                return 99;
            };
            return classe(a.classe || a.qualidade) - classe(b.classe || b.qualidade)
                || (Number(b.comprimentoVenda) || 0) - (Number(a.comprimentoVenda) || 0)
                || (Number(b.espessura) || 0) - (Number(a.espessura) || 0)
                || (Number(b.largura) || 0) - (Number(a.largura) || 0)
                || (Number(b.pecasPorPacote) || 0) - (Number(a.pecasPorPacote) || 0)
                || String(a.tipo || '').localeCompare(String(b.tipo || ''));
        });
        produtosDisponiveis.forEach(p => {
            const opt = document.createElement('option');
            const classe = formatarClasseMadeira(p.classe || p.qualidade || '-');
            const cores = coresClasseMadeira(p.classe || p.qualidade);
            const medidas = formatarMedidasMadeiraOption(p);
            opt.value = p.id;
            opt.textContent = `${String(p.tipo || 'Sem Tipo').toUpperCase()} - ${classe} - ${medidas}`;
            opt.style.color = cores.color;
            opt.style.backgroundColor = cores.bg;
            opt.style.fontWeight = '800';
            select.appendChild(opt);
        });
    } catch (e) { console.error("Erro produtos:", e); }
}

async function carregarTransportadorasParaRomaneio() {
    const select = document.getElementById('v2-select-transporte');
    if (!select) return;
    try {
        const snap = await getDocs(collection(db, "transportes"));
        transportadorasDisponiveis = [];
        select.innerHTML = '<option value="">Selecione...</option>';
        snap.forEach(doc => {
            const t = { id: doc.id, ...doc.data() };
            transportadorasDisponiveis.push(t);
            const opt = document.createElement('option');
            opt.value = t.id;
            opt.textContent = t.nome || 'Sem Nome';
            select.appendChild(opt);
        });
    } catch (e) { console.error("Erro transportes:", e); }
}

function numeroClasseRomaneio(valor) {
    const texto = String(valor || '').toUpperCase();
    if (texto.includes('1')) return 1;
    if (texto.includes('2')) return 2;
    if (texto.includes('3')) return 3;
    return 99;
}

function coresClassePatioRomaneio(valor) {
    const classe = numeroClasseRomaneio(valor);
    if (classe === 1) return { color: '#16a34a', bg: '#dcfce7' };
    if (classe === 2) return { color: '#b45309', bg: '#fef3c7' };
    if (classe === 3) return { color: '#dc2626', bg: '#fee2e2' };
    return { color: '#334155', bg: '#f8fafc' };
}

function detalhesConfiguracaoPatioRomaneio(item) {
    const raw = String(item.pecasRaw || item.configPct || '').trim().replace(/\s/g, '');
    const match = raw.match(/^(\d+)x(\d+)(?:\+(\d+))?$/i);
    const altura = Number(item.altura ?? item.alturas ?? item.alt ?? match?.[1] ?? 0);
    const camada = Number(item.camada ?? item.larguraPacote ?? item.cam ?? match?.[2] ?? 0);
    const amarras = Number(item.amarras ?? item.am ?? match?.[3] ?? 0);
    const pecas = Number(item.pecas ?? item.pecasPorPacote ?? ((altura * camada) + amarras) ?? 0);
    return { altura, camada, amarras, pecas };
}

function nomeMadeiraPatioRomaneio(tipo) {
    const nome = String(tipo || '').trim().toUpperCase();
    return !nome || nome === 'MADEIRA' || nome === 'MADEIRA DO PATIO' ? 'TÁBUA' : nome;
}

function chavePatioRomaneio(item) {
    const { altura: alt, camada: cam, amarras, pecas } = detalhesConfiguracaoPatioRomaneio(item);
    return [
        numeroClasseRomaneio(item.classe),
        nomeMadeiraPatioRomaneio(item.tipo),
        Number(item.espessura || 0).toFixed(1),
        Number(item.largura || 0).toFixed(1),
        Number(item.comprimento || 0).toFixed(2),
        alt,
        cam,
        amarras,
        pecas,
    ].join('|');
}

function agruparItensPatioRomaneio(itens) {
    const grupos = new Map();
    (itens || []).forEach(item => {
        const pacotes = Number(item.pacotes || 0);
        if (pacotes <= 0) return;
        if (item.ocultoCarga) return; // oculto no Controle de Produção: existe no pátio, mas fica fora da montagem da carga
        const chave = chavePatioRomaneio(item);
        if (!grupos.has(chave)) {
            const { altura, camada, amarras, pecas } = detalhesConfiguracaoPatioRomaneio(item);
            grupos.set(chave, {
                ...item,
                id: chave,
                tipo: nomeMadeiraPatioRomaneio(item.tipo),
                altura,
                camada,
                amarras,
                pecas,
                patioItemIds: [],
                pacotes: 0,
                totalPecas: 0,
                volume: 0
            });
        }
        const grupo = grupos.get(chave);
        grupo.patioItemIds.push(item.id);
        grupo.pacotes += pacotes;
        grupo.totalPecas += Number(item.totalPecas || (Number(item.pecas || 0) * pacotes) || 0);
        grupo.volume += Number(item.volume || (Number(item.volumeUnidade || 0) * pacotes) || 0);
    });
    return Array.from(grupos.values());
}

function obterItemPatioSelecionadoRomaneio() {
    const select = document.getElementById('v2-select-patio');
    return patioItensDisponiveis.find(i => i.id === select?.value) || null;
}

function obterItemPatioOriginalPacoteRomaneio(pacote) {
    if (!pacote?.origemPatio) return null;
    return patioItensDisponiveis.find(item =>
        item.id === pacote.patioItemId
        || (Array.isArray(item.patioItemIds) && item.patioItemIds.includes(pacote.patioItemId))
        || (Array.isArray(pacote.patioItemIds) && pacote.patioItemIds.includes(item.id))
        || chavePatioRomaneio(item) === pacote.patioCubagemKey
    ) || null;
}

function limparVinculoPatioRomaneio() {
    const selectPatio = document.getElementById('v2-select-patio');
    if (selectPatio) selectPatio.value = '';
    const qtdPacotes = document.getElementById('v2-qtd-pacotes');
    if (qtdPacotes) qtdPacotes.removeAttribute('max');
    const saldoInfo = document.getElementById('v2-saldo-patio');
    if (saldoInfo) {
        saldoInfo.style.display = 'none';
        saldoInfo.textContent = '';
    }
    renderizarListaVisualPatioRomaneio();
}

function saldoItemPatioRomaneio(item) {
    const jaReservados = romaneioAtual.pacotes
        .filter(p => p.origemPatio && p.patioRelatorioId === patioRelatorioRomaneio?.id && p.patioCubagemKey === chavePatioRomaneio(item))
        .reduce((total, p) => total + Number(p.patioQtdPacotes || p.qtdPacotes || 0), 0);
    return Math.max(0, Number(item.pacotes || 0) - jaReservados);
}

function renderizarListaVisualPatioRomaneio() {
    const lista = document.getElementById('v2-patio-lista');
    if (!lista) return;
    if (!patioItensDisponiveis.length) {
        lista.innerHTML = '<div class="v2-patio-empty">Nenhum pacote disponivel no patio.</div>';
        return;
    }

    lista.innerHTML = patioItensDisponiveis.map(item => {
        const classeNum = numeroClasseRomaneio(item.classe) || 0;
        const saldo = saldoItemPatioRomaneio(item);
        const cores = coresClassePatioRomaneio(item.classe);
        const medida = `${Number(item.espessura || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} / ${Number(item.largura || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} / ${Number(item.comprimento || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const config = `(${Number(item.altura || 0)}x${Number(item.camada || 0)})${Number(item.amarras || 0) > 0 ? `+${Number(item.amarras)}` : ''} = ${Number(item.pecas || 0)} pç`;
        const desabilitado = saldo <= 0;
        return `
            <div class="v2-patio-item ${desabilitado ? 'is-disabled' : ''}" data-patio-id="${item.id}" style="--classe-cor:${cores.color}; --classe-bg:${cores.bg}; --classe-border:${cores.border}; display:grid; grid-template-columns:50px minmax(220px,1fr) 68px 76px 122px; gap:8px; align-items:center; padding:9px; border-radius:10px; background:${desabilitado ? 'rgba(148,163,184,.10)' : '#f1dfbd'}; color:${desabilitado ? '#64748b' : '#0f172a'}; border:1px solid ${desabilitado ? 'rgba(148,163,184,.22)' : 'rgba(84,55,37,.28)'};">
                <span class="v2-patio-classe" style="justify-self:center; min-width:34px; text-align:center; padding:5px 7px; border-radius:8px; background:${cores.bg}; color:${cores.color}; border:1px solid ${cores.border}; font-weight:900;">${classeNum || '-' }ª</span>
                <div class="v2-patio-madeira" style="min-width:0;">
                    <strong style="display:block; font-size:.9rem; font-weight:800; color:${cores.color}; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${item.tipo || 'MADEIRA'} - ${medida}</strong>
                    <small style="display:block; font-size:.72rem; font-weight:750; color:#334155; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">* ${config} / ${formatarM3Baixo(item.volumeUnidade || 0)} m3</small>
                </div>
                <div class="v2-patio-saldo" style="text-align:center; font-weight:900; font-size:.68rem; color:#334155; text-transform:uppercase;">Saldo<br><span style="font-size:1rem; color:#0f172a;">${saldo}</span></div>
                <input class="v2-patio-qtd" type="number" min="1" max="${saldo}" value="${saldo > 0 ? 1 : 0}" ${desabilitado ? 'disabled' : ''} id="v2-patio-qtd-${item.id}" style="width:100%; min-width:0; padding:8px; border-radius:8px; border:1px solid #94a3b8; text-align:center; font-weight:900; background:#fffdf7; color:#0f172a;">
                <button type="button" ${desabilitado ? 'disabled' : ''} onclick="window.adicionarItemPatioDiretoRomaneio('${item.id}', this)" class="btn-v2 btn-primary-v2 v2-patio-add" style="padding:8px 10px; min-width:0; white-space:nowrap; opacity:${desabilitado ? '.45' : '1'};">
                    <i class="fa-solid fa-plus"></i> Adicionar
                </button>
            </div>
        `;
    }).join('');
}

function alternarFormularioManualRomaneio(ocultar) {
    const formManual = document.getElementById('v2-pacote-form-manual');
    if (!formManual) return;
    formManual.classList.toggle('is-hidden', Boolean(ocultar));
}

function abrirListaPatioRomaneio() {
    const painel = document.getElementById('v2-patio-lista-panel');
    if (!painel) return;
    const vaiAbrir = painel.style.display === 'none' || !painel.style.display;
    painel.style.display = vaiAbrir ? 'block' : 'none';
    alternarFormularioManualRomaneio(vaiAbrir);
    renderizarListaVisualPatioRomaneio();
}

function fecharListaPatioRomaneio() {
    const painel = document.getElementById('v2-patio-lista-panel');
    if (painel) painel.style.display = 'none';
    alternarFormularioManualRomaneio(false);
    const selectPatio = document.getElementById('v2-select-patio');
    if (selectPatio) selectPatio.value = '';
}

window.usarItemPatioRomaneio = function(id) {
    const item = patioItensDisponiveis.find(i => i.id === id);
    if (!item) return;
    const saldo = saldoItemPatioRomaneio(item);
    const qtdEl = document.getElementById(`v2-patio-qtd-${id}`);
    const qtd = Math.max(1, Math.min(parseInt(qtdEl?.value, 10) || 1, saldo));
    if (saldo <= 0 || qtd > saldo) {
        alert('Nao ha saldo suficiente deste pacote no patio.');
        return;
    }
    const select = document.getElementById('v2-select-patio');
    if (select) select.value = id;
    selecionarPacotePatioRomaneio();
    const qtdPacotes = document.getElementById('v2-qtd-pacotes');
    if (qtdPacotes) qtdPacotes.value = qtd;
    atualizarVolumePreview();
    destacarCamposPacoteRomaneio();
};

window.adicionarItemPatioDiretoRomaneio = function(id, origemBotao = null) {
    const item = patioItensDisponiveis.find(i => i.id === id);
    if (!item) return;
    const origem = origemBotao || document.querySelector(`[data-patio-id="${id}"]`);
    const origemRect = origem?.getBoundingClientRect?.();

    const saldo = saldoItemPatioRomaneio(item);
    const qtdEl = document.getElementById(`v2-patio-qtd-${id}`);
    const qtd = Math.max(1, Math.min(parseInt(qtdEl?.value, 10) || 1, saldo));
    if (saldo <= 0 || qtd > saldo) {
        alert('Nao ha saldo suficiente deste pacote no patio.');
        return;
    }

    window.usarItemPatioRomaneio(id);
    const qtdPacotes = document.getElementById('v2-qtd-pacotes');
    if (qtdPacotes) qtdPacotes.value = qtd;
    atualizarVolumePreview();
    adicionarPacote({ pularConfirmacao: true, manterListaPatioAberta: true, origemAnimacao: origemRect || origem });
};

async function carregarPatioParaRomaneio() {
    const select = document.getElementById('v2-select-patio');
    if (!select) return;
    const sequencia = ++patioCarregamentoSequencia;
    select.innerHTML = '<option value="">Usar madeira cadastrada/manual...</option>';
    patioRelatorioRomaneio = null;
    patioItensDisponiveis = [];

    try {
        let snap;
        try {
            snap = await getDocs(query(collection(db, 'patio_relatorios'), orderBy('atualizadoEm', 'desc'), limit(1)));
        } catch {
            snap = await getDocs(collection(db, 'patio_relatorios'));
        }
        const relatorios = [];
        snap.forEach(d => relatorios.push({ id: d.id, ...d.data() }));
        if (sequencia !== patioCarregamentoSequencia) return;
        relatorios.sort((a, b) => new Date(b.atualizadoEm || b.criadoEm || b.data || 0) - new Date(a.atualizadoEm || a.criadoEm || a.data || 0));
        patioRelatorioRomaneio = relatorios[0] || null;
        patioItensDisponiveis = agruparItensPatioRomaneio(patioRelatorioRomaneio?.itens || [])
            .sort((a, b) => numeroClasseRomaneio(a.classe) - numeroClasseRomaneio(b.classe)
                || Number(b.comprimento || 0) - Number(a.comprimento || 0)
                || Number(b.espessura || 0) - Number(a.espessura || 0)
                || Number(b.largura || 0) - Number(a.largura || 0)
                || String(a.tipo || '').localeCompare(String(b.tipo || ''), 'pt-BR')
                || Number(b.pecas || 0) - Number(a.pecas || 0));

        const fragmento = document.createDocumentFragment();
        patioItensDisponiveis.forEach(item => {
            const opt = document.createElement('option');
            const cores = coresClassePatioRomaneio(item.classe);
            opt.value = item.id;
            const configuracao = `(${Number(item.altura || 0)}x${Number(item.camada || 0)})${Number(item.amarras || 0) > 0 ? `+${Number(item.amarras)}` : ''} = ${Number(item.pecas || 0)} pç`;
            opt.textContent = `${item.classe || '-'} - ${item.tipo || 'MADEIRA'} - ${Number(item.espessura || 0).toLocaleString('pt-BR')} / ${Number(item.largura || 0).toLocaleString('pt-BR')} / ${Number(item.comprimento || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })} - ${configuracao} - ${item.pacotes || 0} pct`;
            opt.style.color = cores.color;
            opt.style.backgroundColor = cores.bg;
            opt.style.fontWeight = '500';
            fragmento.appendChild(opt);
        });
        if (sequencia !== patioCarregamentoSequencia) return;
        select.innerHTML = '<option value="">Usar madeira cadastrada/manual...</option>';
        select.appendChild(fragmento);
        renderizarListaVisualPatioRomaneio();
    } catch (error) {
        console.error('Erro ao carregar patio para romaneio:', error);
    }
}

function selecionarPacotePatioRomaneio() {
    const select = document.getElementById('v2-select-patio');
    const item = patioItensDisponiveis.find(i => i.id === select?.value);
    if (!item) return;

    const produtoSelect = document.getElementById('v2-select-produto');
    if (produtoSelect) produtoSelect.value = '__manual__';
    selecionarMadeiraCadastrada({ target: produtoSelect, preservarPatio: true });
    const set = (id, valor) => {
        const el = document.getElementById(id);
        if (el) el.value = valor ?? '';
    };
    set('v2-produto-manual', item.tipo || 'MADEIRA DO PATIO');
    set('v2-qualidade', numeroClasseRomaneio(item.classe) === 2 ? '2a CLASSE' : numeroClasseRomaneio(item.classe) === 3 ? '3a CLASSE' : '1a CLASSE');
    atualizarVisualClasseRomaneio();
    preencherPrecoPorQualidade();
    set('v2-especie', item.especie || 'EUCALIPTO');
    set('v2-espessura', Number(item.espessura || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
    set('v2-largura', Number(item.largura || 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
    set('v2-comprimento', Number(item.comprimento || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    set('v2-comprimento-real', Number(item.comprimento || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    set('v2-altura', item.altura ?? item.alturas ?? item.alt ?? '');
    set('v2-camada', item.camada ?? item.larguraPacote ?? item.cam ?? '');
    set('v2-amarras', item.amarras ?? item.am ?? '');
    set('v2-quantidade', item.pecas ?? item.pecasRaw ?? item.pecasPorPacote ?? '');
    set('v2-qtd-pacotes', Math.min(1, Number(item.pacotes || 0)) || 1);
    const qtdInput = document.getElementById('v2-qtd-pacotes');
    if (qtdInput) qtdInput.max = Number(item.pacotes || 0);
    const saldoInfo = document.getElementById('v2-saldo-patio');
    if (saldoInfo) {
        saldoInfo.style.display = 'block';
        saldoInfo.textContent = `Saldo no patio: ${Number(item.pacotes || 0)} pacote(s).`;
    }
    atualizarVolumePreview();
}

function recalcularTotaisPatioItens(itens) {
    const totais = itens.reduce((acc, item) => {
        const pacotes = Number(item.pacotes || 0);
        const pecasPacote = Number(item.pecas || item.pecasRaw || 0);
        const volumeUnidade = Number(item.volumeUnidade || 0);
        acc.pacotes += pacotes;
        acc.pecas += pacotes * pecasPacote;
        acc.volume += pacotes * volumeUnidade;
        return acc;
    }, { pacotes: 0, pecas: 0, volume: 0 });
    return {
        pacotes: totais.pacotes,
        pecas: totais.pecas,
        volume: arredondarParaBaixo(totais.volume, 3)
    };
}

async function ajustarPacotesPatioRomaneio(pacotes, sinal, contexto = {}) {
    const vinculados = (pacotes || []).filter(p => p.origemPatio && p.patioRelatorioId && p.patioItemId);
    if (!vinculados.length) return;

    const porRelatorio = new Map();
    vinculados.forEach(p => {
        const chave = `${p.patioRelatorioId}|${p.patioItemId}`;
        const atual = porRelatorio.get(chave) || { qtd: 0, itemIds: [], modelo: p };
        atual.qtd += Number(p.patioQtdPacotes || p.qtdPacotes || 0);
        atual.itemIds = p.patioItemIds?.length ? p.patioItemIds : [p.patioItemId];
        atual.modelo = atual.modelo || p;
        porRelatorio.set(chave, atual);
    });

    const relatoriosAfetados = [...new Set(vinculados.map(p => p.patioRelatorioId))];
    // Cada relatorio do patio e lido e gravado numa transacao: se o empilhadeirista mexer no
    // fluxo ao mesmo tempo, o Firestore repete a operacao com o saldo atual em vez de sobrescrever.
    for (const relatorioId of relatoriosAfetados) {
        const ref = doc(db, 'patio_relatorios', relatorioId);
        await runTransaction(db, async (transaction) => {
        const snap = await transaction.get(ref);
        if (!snap.exists()) return;

        const dados = snap.data();
        const itens = Array.isArray(dados.itens) ? [...dados.itens] : [];
        for (const [chave, info] of porRelatorio.entries()) {
            const [idRelatorio, idItem] = chave.split('|');
            if (idRelatorio !== relatorioId) continue;
            let restante = Number(info.qtd || 0);
            const idsParaBaixa = info.itemIds?.length ? info.itemIds : [idItem];
            for (const realId of idsParaBaixa) {
                if (restante <= 0) break;
                const idx = itens.findIndex(item => String(item.id) === String(realId));
                if (idx < 0) continue;
                const atual = Number(itens[idx].pacotes || 0);
                const delta = sinal < 0 ? Math.min(atual, restante) : restante;
                const novoTotal = atual + (sinal < 0 ? -delta : delta);
                if (novoTotal < 0) throw new Error('Saldo insuficiente no patio para finalizar o romaneio.');
                const volumeUnidade = Number(itens[idx].volumeUnidade || 0);
                const pecasPacote = Number(itens[idx].pecas || itens[idx].pecasRaw || 0);
                itens[idx] = {
                    ...itens[idx],
                    pacotes: novoTotal,
                    totalPecas: novoTotal * pecasPacote,
                    volume: arredondarParaBaixo(novoTotal * volumeUnidade, 3),
                    movimentacoesPatio: [
                        ...(Array.isArray(itens[idx].movimentacoesPatio) ? itens[idx].movimentacoesPatio : []),
                        {
                            tipo: sinal < 0 ? 'SAIDA_ROMANEIO' : 'ESTORNO_ROMANEIO',
                            romaneio: contexto.numero || '-',
                            cliente: contexto.cliente || '-',
                            pacotes: delta,
                            saldo: novoTotal,
                            dataHora: new Date().toISOString()
                        }
                    ].slice(-20),
                    ultimoUsoRomaneio: sinal < 0 ? {
                        romaneio: contexto.numero || '-', cliente: contexto.cliente || '-', pacotes: delta,
                        saldo: novoTotal, dataHora: new Date().toISOString()
                    } : itens[idx].ultimoUsoRomaneio
                };
                restante -= delta;
            }
            if (restante > 0) {
                throw new Error(sinal < 0
                    ? 'Saldo insuficiente no patio para finalizar o romaneio.'
                    : 'Nao foi possivel localizar o pacote original para devolver ao patio.');
            }
        }

        transaction.update(ref, {
            itens,
            totais: recalcularTotaisPatioItens(itens),
            atualizadoEm: new Date().toISOString(),
            ultimaAlteracaoPatio: {
                acao: sinal < 0
                    ? `Baixa de pacotes no romaneio ${contexto.numero || '-'}`
                    : `Pacotes devolvidos pela exclusao do romaneio ${contexto.numero || '-'}`,
                usuario: contexto.usuario || contexto.cliente || 'Romaneio',
                dataHora: new Date().toISOString()
            }
        });
        });
    }
}

// Modulo Paletes: transferir pacotes do patio para a fabrica de paletes (mesma baixa do romaneio).
window.PatioParaPaletes = {
    async listar() {
        let snap;
        try { snap = await getDocs(query(collection(db, 'patio_relatorios'), orderBy('atualizadoEm', 'desc'), limit(1))); }
        catch { snap = await getDocs(collection(db, 'patio_relatorios')); }
        const relatorios = [];
        snap.forEach(d => relatorios.push({ id: d.id, ...d.data() }));
        relatorios.sort((a, b) => new Date(b.atualizadoEm || b.criadoEm || b.data || 0) - new Date(a.atualizadoEm || a.criadoEm || a.data || 0));
        const rel = relatorios[0] || null;
        return { relatorioId: rel?.id || null, itens: agruparItensPatioRomaneio(rel?.itens || []) };
    },
    async baixar(relatorioId, item, qtd, contexto = {}) {
        const pacote = { origemPatio: true, patioRelatorioId: relatorioId, patioItemId: item.patioItemIds?.[0] || item.id, patioItemIds: item.patioItemIds, patioQtdPacotes: qtd, qtdPacotes: qtd };
        await validarSaldoPatioRomaneio([pacote]);
        await ajustarPacotesPatioRomaneio([pacote], -1, contexto);
    }
};

window.estornarPacotesPatioRomaneio = async function(pacotes, contexto = {}) {
    return ajustarPacotesPatioRomaneio(pacotes, 1, contexto);
};

function assinaturaVinculoPatio(pacotes = []) {
    return pacotes
        .filter(p => p.origemPatio && p.patioRelatorioId && p.patioItemId)
        .map(p => {
            const ids = (p.patioItemIds?.length ? p.patioItemIds : [p.patioItemId])
                .map(String)
                .sort()
                .join(',');
            return `${p.patioRelatorioId}|${p.patioItemId}|${ids}|${Number(p.patioQtdPacotes || p.qtdPacotes || 0)}`;
        })
        .sort()
        .join('::');
}

async function validarSaldoPatioRomaneio(pacotes, pacotesEstorno = []) {
    const vinculados = (pacotes || []).filter(p => p.origemPatio && p.patioRelatorioId && p.patioItemId);
    if (!vinculados.length) return;

    const agrupados = new Map();
    vinculados.forEach(p => {
        const chave = `${p.patioRelatorioId}|${p.patioItemId}`;
        const atual = agrupados.get(chave) || { qtd: 0, itemIds: [] };
        atual.qtd += Number(p.patioQtdPacotes || p.qtdPacotes || 0);
        atual.itemIds = p.patioItemIds?.length ? p.patioItemIds : [p.patioItemId];
        agrupados.set(chave, atual);
    });
    const estornos = new Map();
    (pacotesEstorno || []).filter(p => p.origemPatio && p.patioRelatorioId && p.patioItemId).forEach(p => {
        const chave = `${p.patioRelatorioId}|${p.patioItemId}`;
        estornos.set(chave, (estornos.get(chave) || 0) + Number(p.patioQtdPacotes || p.qtdPacotes || 0));
    });

    for (const [chave, info] of agrupados.entries()) {
        const [relatorioId, itemId] = chave.split('|');
        const snap = await getDoc(doc(db, 'patio_relatorios', relatorioId));
        if (!snap.exists()) throw new Error('Relatorio do patio nao encontrado.');
        const itens = snap.data().itens || [];
        const ids = info.itemIds?.length ? info.itemIds : [itemId];
        const saldoAtual = itens
            .filter(i => ids.includes(i.id))
            .reduce((acc, i) => acc + Number(i.pacotes || 0), 0);
        const saldoDisponivel = saldoAtual + Number(estornos.get(chave) || 0);
        if (saldoDisponivel < Number(info.qtd || 0)) {
            throw new Error('Nao ha pacotes suficientes no patio para esta carga.');
        }
    }
}

function configurarEventos() {
    const btnAdd = document.getElementById('btn-add-pacote-v2');
    if (btnAdd) btnAdd.onclick = adicionarPacote;

    const btnUpdate = document.getElementById('btn-update-pacote-v2');
    if (btnUpdate) btnUpdate.onclick = salvarEdicaoPacote;

    const inputsAuto = ['v2-altura', 'v2-camada', 'v2-amarras'];
    inputsAuto.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.oninput = calcularPecasAutomatico;
    });

    // Inputs que afetam o volume exibido em tempo real
    const inputsVolume = ['v2-espessura', 'v2-largura', 'v2-comprimento', 'v2-quantidade', 'v2-qtd-pacotes'];
    inputsVolume.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('input', atualizarVolumePreview);
    });

    const selectProd = document.getElementById('v2-select-produto');
    if (selectProd) selectProd.onchange = (event) => {
        fecharListaPatioRomaneio();
        selecionarMadeiraCadastrada(event);
    };

    const selectPatio = document.getElementById('v2-select-patio');
    if (selectPatio) selectPatio.onchange = selecionarPacotePatioRomaneio;

    const btnAbrirPatio = document.getElementById('btn-v2-abrir-patio');
    if (btnAbrirPatio) btnAbrirPatio.onclick = abrirListaPatioRomaneio;

    const btnFecharPatio = document.getElementById('btn-v2-fechar-patio');
    if (btnFecharPatio) btnFecharPatio.onclick = fecharListaPatioRomaneio;

    const selectCli = document.getElementById('v2-select-cliente');
    if (selectCli) selectCli.onchange = selecionarClienteCadastrado;

    // Ao mudar a qualidade, preencher preco automaticamente
    const inputQualidade = document.getElementById('v2-qualidade');
    if (inputQualidade) inputQualidade.addEventListener('change', () => { atualizarVisualClasseRomaneio(); preencherPrecoPorQualidade(); });
    if (inputQualidade) inputQualidade.addEventListener('blur', preencherPrecoPorQualidade);
    if (inputQualidade) inputQualidade.addEventListener('input', preencherPrecoPorQualidade);

    const selectTransp = document.getElementById('v2-select-transporte');
    if (selectTransp) selectTransp.onchange = selecionarTransportadoraCadastrada;

    ['v2-taxa-nf', 'v2-valor-frete', 'v2-adicional-madeira', 'v2-adicional-frete', 'v2-obs-madeira', 'v2-obs-frete', 'v2-obs-carga'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.oninput = atualizarTotalGeral;
    });
    const chkNfFrete = document.getElementById('v2-nf-sobre-frete');
    if (chkNfFrete) chkNfFrete.onchange = atualizarTotalGeral;
    const selModeloFrete = document.getElementById('v2-modelo-frete');
    if (selModeloFrete) selModeloFrete.onchange = atualizarTotalGeral;

    ['v2-preco-m3-item', 'v2-adicional-madeira', 'v2-adicional-frete'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', window.formatCurrencyInput);
        }
    });
    prepararEdicaoFreteUnitario(document.getElementById('v2-valor-frete'));

    // Forçar letras maiúsculas em tempo real nos campos de romaneio e observações
    ['v2-motorista', 'v2-caminhao', 'v2-placa', 'v2-obs-madeira', 'v2-obs-frete', 'v2-produto-manual'].forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.addEventListener('input', window.forceUppercaseInput);
        }
    });

    const btnLimpar = document.getElementById('btn-limpar-romaneio-v2');
    if (btnLimpar) {
        btnLimpar.onclick = () => {
            if (confirm("Deseja realmente limpar toda a carga atual? Isso não afetará os dados salvos.")) {
                romaneioAtual.pacotes = [];
                atualizarTotalGeral();
                renderizarTabelaPacotes();
                limparCamposPacote();
            }
        };
    }
}

async function selecionarClienteCadastrado(e) {
    const cli = clientesDisponiveis.find(x => x.id === e.target.value);
    const infoBox = document.getElementById('v2-info-cliente-box');
    const infoTexto = document.getElementById('v2-info-cliente-texto');

    if (!cli) {
        if(infoBox) infoBox.style.display = 'none';
        return;
    }

    document.getElementById('v2-cliente').value = cli.nome;
    romaneioAtual.clienteId = cli.id;
    romaneioAtual.cliente = cli.nome;
    
    // Salvar dados do cliente no romaneio atual para o preview
    romaneioAtual.formaPagamento = cli.formaPagamento || '';
    romaneioAtual.prazoPagamento = cli.prazoPagamento || '';
    romaneioAtual.prazoPrimeiroVencimentoDias = Math.max(0, Number(cli.prazoPrimeiroVencimentoDias ?? String(cli.prazoPagamento || '').match(/\d{1,3}/)?.[0] ?? 0));
    romaneioAtual.quantidadeParcelas = Math.min(60, Math.max(1, Number(cli.quantidadeParcelas || 1)));
    romaneioAtual.intervaloParcelasDias = Math.max(1, Number(cli.intervaloParcelasDias || 30));
    romaneioAtual.observacaoCliente = cli.observacao || '';
    romaneioAtual.financeiro.baseNF = cli.baseNF || 'INTEIRA';
    romaneioAtual.financeiro.nfSobreFrete = Boolean(cli.nfSobreFrete);
    if (document.getElementById('v2-nf-sobre-frete')) document.getElementById('v2-nf-sobre-frete').checked = Boolean(cli.nfSobreFrete);
    romaneioAtual.financeiro.modeloFrete = normalizarModeloFrete(cli.modeloFrete);
    if (document.getElementById('v2-modelo-frete')) document.getElementById('v2-modelo-frete').value = romaneioAtual.financeiro.modeloFrete;
    reprecificarPacotesParaCliente(cli);
    
    // Atualizar box de informações comerciais
    if (infoBox && infoTexto) {
        let infoHtml = '';
        if(cli.formaPagamento) {
            const parcelas = romaneioAtual.quantidadeParcelas > 1 ? ` · ${romaneioAtual.quantidadeParcelas} parcelas a cada ${romaneioAtual.intervaloParcelasDias} dias` : '';
            infoHtml += `<strong>Pagamento:</strong> ${cli.formaPagamento} ${cli.prazoPagamento ? `(${cli.prazoPagamento})` : ''}${parcelas}<br>`;
        }
        
        let precos = [];
        if(cli.madeira1) precos.push(`1ª: R$ ${cli.madeira1}`);
        if(cli.madeira2) precos.push(`2ª: R$ ${cli.madeira2}`);
        if(cli.madeira3) precos.push(`3ª: R$ ${cli.madeira3}`);
        if(cli.madeiraPinus) precos.push(`Pinus: R$ ${cli.madeiraPinus}`);
        if(cli.nomeMadeiraExtra && cli.valorMadeiraExtra) precos.push(`${cli.nomeMadeiraExtra}: R$ ${cli.valorMadeiraExtra}`);
        
        if(precos.length > 0) infoHtml += `<strong>Preços Acordados:</strong> ${precos.join(' | ')}<br>`;
        if(cli.observacao) infoHtml += `<strong>Obs do Cliente:</strong> <span style="color:var(--warning);">${cli.observacao}</span><br>`;
        
        if(infoHtml !== '') {
            infoTexto.innerHTML = infoHtml;
            infoBox.style.display = 'block';
        } else {
            infoBox.style.display = 'none';
        }
    }

    // Preencher campos automáticos (taxa e frete) a partir do cadastro do cliente
    document.getElementById('v2-taxa-nf').value = Number(cli.porcentagemNF || 0);
    document.getElementById('v2-valor-frete').value = window.formatCurrencyValue(Number(cli.valorFrete || 0));
    if (pacoteEditandoId) {
        const pacoteEditando = romaneioAtual.pacotes.find(pacote => pacote.id === pacoteEditandoId);
        const inputPreco = document.getElementById('v2-preco-m3-item');
        if (pacoteEditando && inputPreco) inputPreco.value = window.formatCurrencyValue(pacoteEditando.precoM3 || 0);
    }
    renderizarTabelaPacotes();
    atualizarTotalGeral();

    try {
        const qCount = query(collection(db, "romaneios"), where("cliente", "==", cli.nome));
        const snapCount = await getDocs(qCount);
        if (!romaneioAtual.idFirebase) {
            document.getElementById('v2-numero-ordem').value = snapCount.size + 1;
        }

        const q = query(
            collection(db, "romaneios"), 
            where("cliente", "==", cli.nome),
            orderBy("dataCriacao", "desc"),
            limit(1)
        );
        const snap = await getDocs(q);

        if (!snap.empty && document.getElementById('v2-select-cliente')?.value === cli.id) {
            const ultimo = snap.docs[0].data();
            // Se não tiver no cadastro do cliente, puxa do último romaneio dele
            if ((cli.porcentagemNF === undefined || cli.porcentagemNF === null || cli.porcentagemNF === '') && ultimo.financeiro && ultimo.financeiro.taxaNF) {
                document.getElementById('v2-taxa-nf').value = ultimo.financeiro.taxaNF;
            }
            if ((cli.valorFrete === undefined || cli.valorFrete === null || cli.valorFrete === '') && ultimo.logistica && ultimo.logistica.valorFrete) {
                document.getElementById('v2-valor-frete').value = window.formatCurrencyValue(ultimo.logistica.valorFrete);
            }
        }
    } catch (e) { console.error("Erro histórico cliente:", e); }
    atualizarTotalGeral();
}

function selecionarTransportadoraCadastrada(e) {
    const t = transportadorasDisponiveis.find(x => x.id === e.target.value);
    if (!t) return;

    document.getElementById('v2-motorista').value = t.motorista || '';
    document.getElementById('v2-caminhao').value = t.caminhao || '';
    document.getElementById('v2-placa').value = t.placa || '';
}

function selecionarMadeiraCadastrada(e) {
    const grupoManual = document.getElementById('grupoV2MadeiraManual');
    const inputManual = document.getElementById('v2-produto-manual');
    if (!e?.preservarPatio) limparVinculoPatioRomaneio();
    if (e.target.value === '__manual__') {
        if (grupoManual) grupoManual.style.display = 'flex';
        ['v2-espessura', 'v2-largura', 'v2-comprimento', 'v2-comprimento-real'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        if (inputManual) inputManual.focus();
        preencherPrecoPorQualidade();
        atualizarVolumePreview();
        return;
    }
    if (grupoManual) grupoManual.style.display = 'none';
    if (inputManual) inputManual.value = '';

    const p = produtosDisponiveis.find(x => x.id === e.target.value);
    if (!p) return;

    document.getElementById('v2-espessura').value = p.espessura;
    document.getElementById('v2-largura').value = p.largura;
    document.getElementById('v2-comprimento').value = p.comprimentoVenda;
    document.getElementById('v2-comprimento-real').value = p.comprimentoReal || p.comprimentoVenda;
    aplicarClasseRomaneio(p.classe || p.qualidade);
    const especieMadeira = document.getElementById('v2-especie');
    const especieProduto = (p.especie || p.natureza || '').toUpperCase();
    if (especieMadeira && especieProduto) especieMadeira.value = especieProduto;
    
    // Ao selecionar produto, verificar se já tem qualidade preenchida e tentar preencher preço
    preencherPrecoPorQualidade();
    atualizarVolumePreview();
}

// Preenche o Preço m³ automaticamente com base na qualidade selecionada e cliente
function obterClasseRomaneio() {
    const classe = document.getElementById('v2-qualidade')?.value || '1a CLASSE';
    if (classe === 'OUTRO') {
        return (document.getElementById('v2-classe-outro')?.value || 'OUTRO').toUpperCase().trim();
    }
    return classe;
}

function atualizarVisualClasseRomaneio() {
    const select = document.getElementById('v2-qualidade');
    const grupoOutro = document.getElementById('grupoV2ClasseOutro');
    if (!select) return;
    select.classList.remove('patio-classe-1', 'patio-classe-2', 'patio-classe-3');
    if (select.value.includes('1')) select.classList.add('patio-classe-1');
    else if (select.value.includes('2')) select.classList.add('patio-classe-2');
    else if (select.value.includes('3')) select.classList.add('patio-classe-3');
    if (grupoOutro) grupoOutro.style.display = select.value === 'OUTRO' ? 'flex' : 'none';
}

function formatarClasseMadeira(valor) {
    const texto = String(valor || '').toUpperCase();
    if (texto.includes('1')) return '1° CLASSE';
    if (texto.includes('2')) return '2° CLASSE';
    if (texto.includes('3')) return '3° CLASSE';
    return texto || '-';
}

function coresClasseMadeira(valor) {
    const texto = String(valor || '').toUpperCase();
    if (texto.includes('1')) return { color: '#16a34a', bg: '#ecfdf3' };
    if (texto.includes('2')) return { color: '#d97706', bg: '#fff7db' };
    if (texto.includes('3')) return { color: '#dc2626', bg: '#fff1f2' };
    return { color: '#e5e7eb', bg: '#111827' };
}

function formatarNumeroMadeiraOption(valor, casas = 1) {
    const numero = Number(valor) || 0;
    return numero.toFixed(casas).replace('.', ',');
}

function formatarMedidaRomaneioValor(esp, larg, comp) {
    return `${Number(esp || 0).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1})} / ${Number(larg || 0).toLocaleString('pt-BR', {minimumFractionDigits: 1, maximumFractionDigits: 1})} / ${Number(comp || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}m`;
}

function medidaRealPacoteRomaneio(p) {
    return formatarMedidaRomaneioValor(p.esp, p.larg, p.compR || p.compV);
}

function medidaVendaPacoteRomaneio(p) {
    return formatarMedidaRomaneioValor(p.esp, p.larg, p.compV || p.compR);
}

function pacoteCubadoDiferenteRomaneio(p) {
    return Math.abs(Number(p.compV || 0) - Number(p.compR || p.compV || 0)) > 0.0001;
}

function detalheCubagemVendaRomaneio(p) {
    if (!pacoteCubadoDiferenteRomaneio(p)) return '';
    return `<span style="display:block; margin-top:3px; color:#f59e0b; font-size:.74rem; font-weight:800;">Cubado como ${medidaVendaPacoteRomaneio(p)}</span>`;
}

function formatarMedidasMadeiraOption(p) {
    return `${formatarNumeroMadeiraOption(p.espessura, 1)}/${formatarNumeroMadeiraOption(p.largura, 1)}/${formatarNumeroMadeiraOption(p.comprimentoVenda, 2)}`;
}

function aplicarClasseRomaneio(valor) {
    const texto = String(valor || '').toUpperCase().trim();
    const select = document.getElementById('v2-qualidade');
    const outro = document.getElementById('v2-classe-outro');
    if (!select || !texto) return;

    if (texto.includes('1')) {
        select.value = '1a CLASSE';
        if (outro) outro.value = '';
    } else if (texto.includes('2')) {
        select.value = '2a CLASSE';
        if (outro) outro.value = '';
    } else if (texto.includes('3')) {
        select.value = '3a CLASSE';
        if (outro) outro.value = '';
    } else {
        select.value = 'OUTRO';
        if (outro) outro.value = texto;
    }

    atualizarVisualClasseRomaneio();
}

function madeiraManualAtiva() {
    return document.getElementById('v2-select-produto')?.value === '__manual__';
}

function obterNomeMadeiraRomaneio(prod) {
    if (madeiraManualAtiva()) {
        return (document.getElementById('v2-produto-manual')?.value || '').toUpperCase().trim();
    }
    return prod?.tipo || '';
}

function preencherPrecoPorQualidade() {
    const qualStr = obterClasseRomaneio();
    if (!qualStr) return;

    const clienteId = document.getElementById('v2-select-cliente')?.value;
    if (!clienteId) return;

    const cli = clientesDisponiveis.find(x => x.id === clienteId);
    if (!cli) return;

    const especie = document.getElementById('v2-especie')?.value || '';
    const precoAcordado = obterPrecoClientePorMadeira(cli, qualStr, especie);

    if (precoAcordado && precoAcordado > 0) {
        const inputPreco = document.getElementById('v2-preco-m3-item');
        if (inputPreco) {
            inputPreco.value = window.formatCurrencyValue(precoAcordado);
            // Destaque visual para indicar preenchimento automático
            inputPreco.style.borderColor = 'var(--accent)';
            inputPreco.style.boxShadow = '0 0 8px rgba(0,255,136,0.3)';
            setTimeout(() => {
                inputPreco.style.borderColor = '';
                inputPreco.style.boxShadow = '';
            }, 2000);
        }
    }
}

function obterPrecoClientePorMadeira(cliente = {}, classe = '', especie = '') {
    const classeTexto = String(classe || '').toUpperCase();
    const especieTexto = String(especie || '').toUpperCase();
    if (especieTexto.includes('PINUS') || classeTexto.includes('PINUS')) return parseNumeroBR(cliente.madeiraPinus || 0);
    if (classeTexto.includes('1') || classeTexto.includes('1ª') || classeTexto.includes('MAD 1') || classeTexto === '1A') return parseNumeroBR(cliente.madeira1 || 0);
    if (classeTexto.includes('2') || classeTexto.includes('2ª') || classeTexto.includes('MAD 2') || classeTexto === '2A') return parseNumeroBR(cliente.madeira2 || 0);
    if (classeTexto.includes('3') || classeTexto.includes('3ª') || classeTexto.includes('MAD 3') || classeTexto === '3A') return parseNumeroBR(cliente.madeira3 || 0);
    if (cliente.nomeMadeiraExtra && classeTexto.includes(String(cliente.nomeMadeiraExtra).toUpperCase())) return parseNumeroBR(cliente.valorMadeiraExtra || 0);
    return 0;
}

function reprecificarPacotesParaCliente(cliente = {}) {
    romaneioAtual.pacotes = romaneioAtual.pacotes.map(pacote => {
        const precoM3 = obterPrecoClientePorMadeira(cliente, pacote.qualidade || pacote.classe, pacote.especie);
        return {
            ...pacote,
            precoM3,
            valorTotalWood: arredondarParaBaixo(obterVolumePacoteExato(pacote, 'venda') * precoM3, 2)
        };
    });
}

// Atualiza o preview de volume em tempo real no card de adicionar pacotes
function atualizarVolumePreview() {
    const esp = parseNumeroBR(document.getElementById('v2-espessura')?.value);
    const larg = parseNumeroBR(document.getElementById('v2-largura')?.value);
    const comp = parseNumeroBR(document.getElementById('v2-comprimento')?.value);
    const pecas = parseInt(document.getElementById('v2-quantidade')?.value) || 0;
    const qtdPacotes = parseInt(document.getElementById('v2-qtd-pacotes')?.value) || 1;

    const m3Unit = (esp / 100) * (larg / 100) * comp * pecas;
    const m3Total = m3Unit * qtdPacotes;

    const elUnit = document.getElementById('v2-volume-unit');
    const elTotal = document.getElementById('v2-volume-total');

    if (elUnit) elUnit.textContent = formatarM3Baixo(m3Unit) + ' m³';
    if (elTotal) elTotal.textContent = formatarM3Baixo(m3Total) + ' m³';
}

function calcularPecasAutomatico() {
    const alt = parseInt(document.getElementById('v2-altura').value) || 0;
    const cam = parseInt(document.getElementById('v2-camada').value) || 0;
    const amarras = parseInt(document.getElementById('v2-amarras').value) || 0;
    document.getElementById('v2-quantidade').value = (alt * cam) + amarras;
    atualizarVolumePreview();
}

function destacarCamposPacoteRomaneio() {
    [
        'v2-espessura',
        'v2-largura',
        'v2-comprimento',
        'v2-comprimento-real',
        'v2-altura',
        'v2-camada',
        'v2-amarras',
        'v2-quantidade',
        'v2-qtd-pacotes',
        'v2-volume-unit',
        'v2-volume-total'
    ].forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('romaneio-field-flash');
        void el.offsetWidth;
        el.classList.add('romaneio-field-flash');
        setTimeout(() => el.classList.remove('romaneio-field-flash'), 1100);
    });
}

function animarPacoteParaRomaneio(origem) {
    const origemRect = origem?.left !== undefined ? origem : origem?.getBoundingClientRect?.();
    if (!origemRect) return;
    const destino = document.getElementById('v2-lista-classes') || document.getElementById('btn-add-pacote-v2');
    if (!destino) return;
    const destinoRect = destino.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'romaneio-package-ghost hide-on-print';
    ghost.innerHTML = '<i class="fa-solid fa-box"></i><span>Adicionado</span>';
    ghost.style.left = `${origemRect.left + origemRect.width / 2 - 64}px`;
    ghost.style.top = `${origemRect.top + origemRect.height / 2 - 18}px`;
    const centroOrigemX = origemRect.left + (origemRect.width / 2);
    const centroOrigemY = origemRect.top + (origemRect.height / 2);
    ghost.style.setProperty('--move-x', `${destinoRect.left + destinoRect.width * 0.22 - centroOrigemX}px`);
    ghost.style.setProperty('--move-y', `${destinoRect.top + 20 - centroOrigemY}px`);
    document.body.appendChild(ghost);
    setTimeout(() => ghost.remove(), 900);
}

function chaveAgrupamentoPacoteRomaneio(p) {
    return [
        String(p.produtoNome || '').trim().toUpperCase(),
        String(p.qualidade || '').trim().toUpperCase(),
        String(p.especie || '').trim().toUpperCase(),
        Number(p.esp || 0).toFixed(3),
        Number(p.larg || 0).toFixed(3),
        Number(p.compV || 0).toFixed(3),
        Number(p.compR || 0).toFixed(3),
        Number(p.alt || 0),
        Number(p.cam || 0),
        Number(p.amarras || 0),
        Number(p.pecasPorPacote || 0),
        Number(p.precoM3 || 0).toFixed(2),
        p.origemPatio ? `PATIO:${p.patioRelatorioId || ''}:${p.patioCubagemKey || ''}` : 'MANUAL'
    ].join('|');
}

function obterVolumePacoteExato(pacote = {}, tipo = 'venda') {
    const campoExato = tipo === 'frete' ? 'm3FreteExato' : 'm3VendaExato';
    const campoLegado = tipo === 'frete' ? 'm3FreteTotal' : 'm3VendaTotal';
    const salvo = Number(pacote[campoExato]);
    if (Number.isFinite(salvo) && salvo > 0) return salvo;

    const esp = Number(pacote.esp || 0);
    const larg = Number(pacote.larg || 0);
    const comp = Number(tipo === 'frete' ? (pacote.compR || pacote.compV) : pacote.compV);
    const pecas = Number(pacote.pecasPorPacote || 0) * Number(pacote.qtdPacotes || 0);
    if (esp > 0 && larg > 0 && comp > 0 && pecas > 0) {
        return (esp / 100) * (larg / 100) * comp * pecas;
    }
    return Number(pacote[campoLegado] || 0);
}

function chaveCubagemFinanceiraRomaneio(pacote = {}, tipo = 'venda') {
    const comp = tipo === 'frete' ? (pacote.compR || pacote.compV) : pacote.compV;
    return [
        String(pacote.produtoNome || '').trim().toUpperCase(),
        String(pacote.qualidade || pacote.classe || '').trim().toUpperCase(),
        String(pacote.especie || '').trim().toUpperCase(),
        Number(pacote.precoM3 || 0).toFixed(2),
        Number(pacote.esp || 0).toFixed(3),
        Number(pacote.larg || 0).toFixed(3),
        Number(comp || 0).toFixed(3)
    ].join('|');
}

function resumirCubagensRomaneio(pacotes = [], tipo = 'venda') {
    const grupos = new Map();
    pacotes.forEach(pacote => {
        const chave = chaveCubagemFinanceiraRomaneio(pacote, tipo);
        const atual = grupos.get(chave) || {
            chave,
            classe: (pacote.qualidade || pacote.classe || 'SEM CLASSE').toString().toUpperCase(),
            precoM3: Number(pacote.precoM3 || 0),
            m3Exato: 0,
            pacotes: 0,
            pecas: 0
        };
        atual.m3Exato += obterVolumePacoteExato(pacote, tipo);
        atual.pacotes += Number(pacote.qtdPacotes || 0);
        atual.pecas += Number(pacote.pecasPorPacote || 0) * Number(pacote.qtdPacotes || 0);
        grupos.set(chave, atual);
    });
    return [...grupos.values()].map(grupo => ({
        ...grupo,
        m3: arredondarParaBaixo(grupo.m3Exato, 3)
    }));
}

function somarPacoteAoRomaneio(novoPacote) {
    const chaveNova = chaveAgrupamentoPacoteRomaneio(novoPacote);
    const pacoteExistente = romaneioAtual.pacotes.find(p => chaveAgrupamentoPacoteRomaneio(p) === chaveNova);

    if (!pacoteExistente) {
        romaneioAtual.pacotes.push(novoPacote);
        return novoPacote.id;
    }

    pacoteExistente.qtdPacotes = Number(pacoteExistente.qtdPacotes || 0) + Number(novoPacote.qtdPacotes || 0);
    pacoteExistente.patioQtdPacotes = Number(pacoteExistente.patioQtdPacotes || 0) + Number(novoPacote.patioQtdPacotes || 0);
    pacoteExistente.patioItemIds = Array.from(new Set([...(pacoteExistente.patioItemIds || []), ...(novoPacote.patioItemIds || [])].filter(Boolean)));
    pacoteExistente.m3VendaExato = obterVolumePacoteExato(pacoteExistente, 'venda') + obterVolumePacoteExato(novoPacote, 'venda');
    pacoteExistente.m3FreteExato = obterVolumePacoteExato(pacoteExistente, 'frete') + obterVolumePacoteExato(novoPacote, 'frete');
    pacoteExistente.m3VendaTotal = arredondarParaBaixo(pacoteExistente.m3VendaExato, 3);
    pacoteExistente.m3FreteTotal = arredondarParaBaixo(pacoteExistente.m3FreteExato, 3);
    pacoteExistente.valorTotalWood = arredondarParaBaixo(pacoteExistente.m3VendaExato * Number(pacoteExistente.precoM3 || 0), 2);
    pacoteExistente.atualizadoEm = new Date().toISOString();
    return pacoteExistente.id;
}

function adicionarPacote(opcoes = {}) {
    const prodId = document.getElementById('v2-select-produto').value;
    const manual = madeiraManualAtiva();
    const qualidade = obterClasseRomaneio();
    const especie = document.getElementById('v2-especie')?.value || '';
    const precoM3 = window.parseCurrencyValue(document.getElementById('v2-preco-m3-item').value) || 0;
    const qtdPacotes = parseInt(document.getElementById('v2-qtd-pacotes').value) || 1;
    const itemPatio = obterItemPatioSelecionadoRomaneio();

    if (itemPatio) {
        const jaReservados = romaneioAtual.pacotes
            .filter(p => p.origemPatio && p.patioRelatorioId === patioRelatorioRomaneio?.id && p.patioCubagemKey === chavePatioRomaneio(itemPatio))
            .reduce((total, p) => total + Number(p.patioQtdPacotes || p.qtdPacotes || 0), 0);
        const saldoDisponivel = Number(itemPatio.pacotes || 0) - jaReservados;
        if (qtdPacotes > saldoDisponivel) {
            alert(`Quantidade acima do saldo do patio. Disponivel para este romaneio: ${Math.max(0, saldoDisponivel)} pacote(s).`);
            return;
        }
    }
    
    const esp = parseNumeroBR(document.getElementById('v2-espessura').value);
    const larg = parseNumeroBR(document.getElementById('v2-largura').value);
    const compV = parseNumeroBR(document.getElementById('v2-comprimento').value);
    const compR = parseNumeroBR(document.getElementById('v2-comprimento-real').value) || compV;
    const pecasPorPacote = parseInt(document.getElementById('v2-quantidade').value) || 0;

    const prod = manual ? null : produtosDisponiveis.find(x => x.id === prodId);
    const nomeMadeira = obterNomeMadeiraRomaneio(prod);

    if ((!prodId || (!manual && !prod) || (manual && !nomeMadeira)) || pecasPorPacote <= 0) {
        alert("Selecione a madeira cadastrada ou informe a madeira manual, e informe a quantidade de pecas.");
        return;
    }

    const alt = parseInt(document.getElementById('v2-altura').value) || 0;
    const cam = parseInt(document.getElementById('v2-camada').value) || 0;
    const amarras = parseInt(document.getElementById('v2-amarras').value) || 0;
    const configPct = (alt > 0 || cam > 0) ? `${alt}x${cam}${amarras > 0 ? '+'+amarras : ''}` : '-';

    const m3VendaUnit = ( (esp/100) * (larg/100) * compV ) * pecasPorPacote;
    const m3FreteUnit = ( (esp/100) * (larg/100) * compR ) * pecasPorPacote;

    const novoPacote = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        produtoId: manual ? null : prodId,
        produtoManual: manual,
        produtoNome: nomeMadeira,
        qualidade: qualidade.toUpperCase(),
        especie,
        medidas: formatarMedidaRomaneioValor(esp, larg, compR),
        medidasVenda: formatarMedidaRomaneioValor(esp, larg, compV),
        esp, larg, compV, compR,
        pecasPorPacote,
        alt, cam, amarras, configPct,
        qtdPacotes,
        precoM3,
        origemPatio: !!itemPatio,
        patioRelatorioId: itemPatio ? patioRelatorioRomaneio?.id : null,
        patioItemId: itemPatio ? itemPatio.id : null,
        patioItemIds: itemPatio ? (itemPatio.patioItemIds || [itemPatio.id]) : [],
        patioQtdPacotes: itemPatio ? qtdPacotes : 0,
        patioCubagemKey: itemPatio ? chavePatioRomaneio(itemPatio) : null,
        m3VendaExato: m3VendaUnit * qtdPacotes,
        m3FreteExato: m3FreteUnit * qtdPacotes,
        m3VendaTotal: arredondarParaBaixo(m3VendaUnit * qtdPacotes, 3),
        m3FreteTotal: arredondarParaBaixo(m3FreteUnit * qtdPacotes, 3),
        valorTotalWood: arredondarParaBaixo(m3VendaUnit * qtdPacotes * precoM3, 2)
    };

    const idPacoteAfetado = somarPacoteAoRomaneio(novoPacote);
    atualizarTotalGeral();
    renderizarTabelaPacotes();
    renderizarListaVisualPatioRomaneio();
    destacarCamposPacoteRomaneio();
    animarPacoteParaRomaneio(opcoes.origemAnimacao);
    setTimeout(() => {
        const linha = document.querySelector(`[data-romaneio-pacote-id="${idPacoteAfetado}"]`);
        if (!linha) return;
        linha.classList.remove('romaneio-row-flash');
        void linha.offsetWidth;
        linha.classList.add('romaneio-row-flash');
    }, 40);
    
    if (!opcoes.pularConfirmacao && confirm("Deseja adicionar outro pacote com a mesma cubagem (espessura, largura, comprimento), preço e classe?\n\n[OK] = Mantém os dados para informar nova quantidade\n[Cancelar] = Limpa todos os campos")) {
        ['v2-altura', 'v2-camada', 'v2-amarras', 'v2-quantidade'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.value = '';
        });
        document.getElementById('v2-qtd-pacotes').value = 1;
        document.getElementById('v2-altura').focus();
    } else {
        limparCamposPacote();
        if (opcoes.manterListaPatioAberta) {
            const painel = document.getElementById('v2-patio-lista-panel');
            if (painel) painel.style.display = 'block';
        }
    }
}

function editarPacoteV2(id) {
    const p = romaneioAtual.pacotes.find(x => x.id === id);
    if (!p) return;

    pacoteEditandoId = id;
    
    document.getElementById('v2-select-produto').value = p.produtoManual || !p.produtoId ? '__manual__' : p.produtoId;
    const grupoManual = document.getElementById('grupoV2MadeiraManual');
    const inputManual = document.getElementById('v2-produto-manual');
    if (grupoManual) grupoManual.style.display = (p.produtoManual || !p.produtoId) ? 'flex' : 'none';
    if (inputManual) inputManual.value = (p.produtoManual || !p.produtoId) ? (p.produtoNome || '') : '';
    const classeSalva = p.qualidade || '1a CLASSE';
    const classePadrao = ['1a CLASSE', '2a CLASSE', '3a CLASSE'].includes(classeSalva) ? classeSalva : 'OUTRO';
    document.getElementById('v2-qualidade').value = classePadrao;
    const classeOutro = document.getElementById('v2-classe-outro');
    if (classeOutro) classeOutro.value = classePadrao === 'OUTRO' ? classeSalva : '';
    atualizarVisualClasseRomaneio();
    const especie = document.getElementById('v2-especie');
    if (especie) especie.value = p.especie || 'EUCALIPTO';
    document.getElementById('v2-preco-m3-item').value = window.formatCurrencyValue(p.precoM3);
    document.getElementById('v2-qtd-pacotes').value = p.qtdPacotes;
    document.getElementById('v2-espessura').value = p.esp;
    document.getElementById('v2-largura').value = p.larg;
    document.getElementById('v2-comprimento').value = p.compV;
    document.getElementById('v2-comprimento-real').value = p.compR;
    document.getElementById('v2-quantidade').value = p.pecasPorPacote;
    
    document.getElementById('v2-altura').value = p.alt || '';
    document.getElementById('v2-camada').value = p.cam || '';
    document.getElementById('v2-amarras').value = p.amarras || '';
    
    // UI
    document.getElementById('btn-add-pacote-v2').style.display = 'none';
    document.getElementById('btn-update-pacote-v2').style.display = 'block';
    
    destacarEdicaoPacoteRomaneio();
}

function destacarEdicaoPacoteRomaneio() {
    const cardPacotes = document.querySelector('#secao-romaneio-v2 .package-entry-card');
    if (!cardPacotes) return;

    cardPacotes.scrollIntoView({ behavior: 'smooth', block: 'center' });
    cardPacotes.classList.remove('romaneio-editando-pisca');
    void cardPacotes.offsetWidth;
    cardPacotes.classList.add('romaneio-editando-pisca');
    setTimeout(() => cardPacotes.classList.remove('romaneio-editando-pisca'), 1800);
    setTimeout(() => document.getElementById('v2-qtd-pacotes')?.focus(), 350);
}

function salvarEdicaoPacote() {
    if (!pacoteEditandoId) return;
    const idEditado = pacoteEditandoId;
    const prodId = document.getElementById('v2-select-produto').value;
    const manual = madeiraManualAtiva();
    const qualidade = obterClasseRomaneio().toUpperCase();
    const especie = document.getElementById('v2-especie')?.value || '';
    const precoM3 = window.parseCurrencyValue(document.getElementById('v2-preco-m3-item').value) || 0;
    const qtdPacotes = parseInt(document.getElementById('v2-qtd-pacotes').value) || 1;
    const pacoteOriginal = romaneioAtual.pacotes.find(x => x.id === pacoteEditandoId);
    const itemPatioOriginal = obterItemPatioOriginalPacoteRomaneio(pacoteOriginal);
    const itemPatio = itemPatioOriginal || obterItemPatioSelecionadoRomaneio();
    const pecasPorPacote = parseInt(document.getElementById('v2-quantidade').value) || 0;
    const esp = parseNumeroBR(document.getElementById('v2-espessura').value);
    const larg = parseNumeroBR(document.getElementById('v2-largura').value);
    const compV = parseNumeroBR(document.getElementById('v2-comprimento').value);
    const compR = parseNumeroBR(document.getElementById('v2-comprimento-real').value) || compV;

    const prod = manual ? null : produtosDisponiveis.find(x => x.id === prodId);
    const nomeMadeira = obterNomeMadeiraRomaneio(prod);
    if ((!prodId || (!manual && !prod) || (manual && !nomeMadeira)) || pecasPorPacote <= 0) {
        alert("Selecione a madeira cadastrada ou informe a madeira manual, e informe a quantidade de pecas.");
        return;
    }

    if (itemPatio) {
        const chaveItemPatio = chavePatioRomaneio(itemPatio);
        const outrosReservados = romaneioAtual.pacotes
            .filter(p => p.id !== pacoteEditandoId && p.origemPatio && p.patioCubagemKey === chaveItemPatio)
            .reduce((total, p) => total + Number(p.patioQtdPacotes || p.qtdPacotes || 0), 0);
        const reservaOriginal = pacoteOriginal?.origemPatio && pacoteOriginal.patioCubagemKey === chaveItemPatio
            ? Number(pacoteOriginal.patioQtdPacotes || pacoteOriginal.qtdPacotes || 0)
            : 0;
        const disponivelBase = Number(itemPatio.pacotes || 0) - outrosReservados;
        const disponivel = Math.max(disponivelBase, reservaOriginal);
        if (qtdPacotes > disponivel) {
            alert(`Saldo insuficiente no patio. Disponivel para este item: ${Math.max(0, disponivel)} pacote(s).`);
            return;
        }
    }

    const alt = parseInt(document.getElementById('v2-altura').value) || 0;
    const cam = parseInt(document.getElementById('v2-camada').value) || 0;
    const amarras = parseInt(document.getElementById('v2-amarras').value) || 0;
    const configPct = (alt > 0 || cam > 0) ? `${alt}x${cam}${amarras > 0 ? '+'+amarras : ''}` : '-';

    const m3VendaUnit = ( (esp/100) * (larg/100) * compV ) * pecasPorPacote;
    const m3FreteUnit = ( (esp/100) * (larg/100) * compR ) * pecasPorPacote;

    const index = romaneioAtual.pacotes.findIndex(x => x.id === pacoteEditandoId);
    if (index !== -1) {
        romaneioAtual.pacotes[index] = {
            ...romaneioAtual.pacotes[index],
            produtoId: manual ? null : prodId,
            produtoManual: manual,
            produtoNome: nomeMadeira,
            qualidade,
            especie,
            medidas: formatarMedidaRomaneioValor(esp, larg, compR),
            medidasVenda: formatarMedidaRomaneioValor(esp, larg, compV),
            esp, larg, compV, compR,
            pecasPorPacote,
            alt, cam, amarras, configPct,
            qtdPacotes,
        precoM3,
        origemPatio: !!itemPatio,
        patioRelatorioId: itemPatio ? patioRelatorioRomaneio?.id : null,
        patioItemId: itemPatio ? itemPatio.id : null,
        patioItemIds: itemPatio ? (itemPatio.patioItemIds || [itemPatio.id]) : [],
            patioQtdPacotes: itemPatio ? qtdPacotes : 0,
            patioCubagemKey: itemPatio ? chavePatioRomaneio(itemPatio) : null,
            m3VendaExato: m3VendaUnit * qtdPacotes,
            m3FreteExato: m3FreteUnit * qtdPacotes,
            m3VendaTotal: arredondarParaBaixo(m3VendaUnit * qtdPacotes, 3),
            m3FreteTotal: arredondarParaBaixo(m3FreteUnit * qtdPacotes, 3),
            valorTotalWood: arredondarParaBaixo(m3VendaUnit * qtdPacotes * precoM3, 2)
        };
    }
    document.getElementById('btn-add-pacote-v2').style.display = 'block';
    document.getElementById('btn-update-pacote-v2').style.display = 'none';
    atualizarTotalGeral();
    renderizarTabelaPacotes();
    destacarCamposPacoteRomaneio();
    const linha = document.querySelector(`[data-romaneio-pacote-id="${idEditado}"]`);
    if (linha) {
        linha.classList.add('romaneio-row-flash');
        setTimeout(() => linha.classList.remove('romaneio-row-flash'), 1400);
    }
    pacoteEditandoId = null;
    limparCamposPacote();
}

function atualizarTotalGeral() {
    let totalM3Frete = 0;
    let totalM3Venda = 0;
    let totalPacotes = 0;
    let totalPecasGeral = 0;

    const cubagensVenda = resumirCubagensRomaneio(romaneioAtual.pacotes, 'venda');
    const cubagensFrete = resumirCubagensRomaneio(romaneioAtual.pacotes, 'frete');
    romaneioAtual.pacotes.forEach(p => {
        totalPacotes += (p.qtdPacotes || 0);
        totalPecasGeral += (p.pecasPorPacote * p.qtdPacotes) || 0;
    });
    totalM3Venda = cubagensVenda.reduce((total, cubagem) => total + cubagem.m3, 0);
    totalM3Frete = cubagensFrete.reduce((total, cubagem) => total + cubagem.m3, 0);
    const gruposFinanceiros = agruparFinanceiroPorClasse(romaneioAtual.pacotes);
    const totalMadeira = gruposFinanceiros.reduce((acc, grupo) => acc + Number(grupo.valor || 0), 0);

    const valorFreteUnit = parseFreteUnitario(document.getElementById('v2-valor-frete')?.value) || 0;
    let totalFrete = arredondarParaBaixo(totalM3Frete * valorFreteUnit, 2);
    
    const addMadeira = window.parseCurrencyValue(document.getElementById('v2-adicional-madeira')?.value) || 0;
    const addFrete = window.parseCurrencyValue(document.getElementById('v2-adicional-frete')?.value) || 0;
    
    romaneioAtual.financeiro.adicionalMadeira = addMadeira;
    romaneioAtual.financeiro.obsMadeira = document.getElementById('v2-obs-madeira')?.value || '';
    romaneioAtual.financeiro.baseNF = romaneioAtual.financeiro.baseNF || 'INTEIRA';
    
    romaneioAtual.logistica.adicionalFrete = addFrete;
    romaneioAtual.logistica.obsFrete = document.getElementById('v2-obs-frete')?.value || '';

    romaneioAtual.observacaoCarga = document.getElementById('v2-obs-carga')?.value || '';

    totalFrete = arredondarParaBaixo(totalFrete + addFrete, 2);
    const totalMadeiraComAjuste = arredondarParaBaixo(totalMadeira + addMadeira, 2);

    const taxaStr = (document.getElementById('v2-taxa-nf')?.value || "0").toString().replace(',', '.');
    const taxa = parseFloat(taxaStr) || 0;
    // % da nota sobre madeira + frete (ex.: 9,3% x (madeira + frete)) quando marcado
    const modeloFrete = normalizarModeloFrete(document.getElementById('v2-modelo-frete')?.value || romaneioAtual.financeiro.modeloFrete);
    const chkNf = document.getElementById('v2-nf-sobre-frete');
    if (chkNf) { if (modeloFrete === 'EMBUTIDO') chkNf.checked = true; chkNf.disabled = modeloFrete === 'EMBUTIDO'; }
    const nfSobreFrete = modeloFrete === 'EMBUTIDO' || Boolean(chkNf?.checked);
    romaneioAtual.financeiro.nfSobreFrete = nfSobreFrete;
    romaneioAtual.financeiro.modeloFrete = modeloFrete;
    const calcFrete = calcularModeloFrete({
        madeira: totalMadeiraComAjuste, frete: totalFrete, m3Venda: totalM3Venda, taxa,
        fatorBase: obterConfigBaseNFRomaneio(romaneioAtual.financeiro.baseNF).fator, modelo: modeloFrete, notaSobreFrete: nfSobreFrete
    });
    const baseNF = calcFrete.baseNF;
    const imposto = calcFrete.nota;
    
    romaneioAtual.financeiro.totalGeral = calcFrete.totalCliente;
    romaneioAtual.financeiro.freteCobrado = calcFrete.freteCobrado;
    romaneioAtual.financeiro.precoPostoM3 = calcFrete.precoPostoM3;
    romaneioAtual.financeiro.taxaNF = taxa;
    romaneioAtual.logistica.valorFrete = valorFreteUnit;
    romaneioAtual.numero = parseInt(document.getElementById('v2-numero-ordem').value) || 0;
    
    renderizarResumoFinanceiro(totalFrete, totalM3Frete, totalPacotes, totalPecasGeral, totalMadeira, addMadeira, imposto, totalMadeiraComAjuste, baseNF, totalM3Venda);
}

function getCorPorQualidade(qual) {
    const q = qual.toUpperCase();
    if (q.includes('MAD 1') || q.includes('1ª') || q.includes('1A')) return '#00ff88'; // Verde
    if (q.includes('MAD 2') || q.includes('2ª') || q.includes('2A')) return '#f59e0b'; // Amarelo/Laranja
    if (q.includes('MAD 3') || q.includes('3ª') || q.includes('3A')) return '#ef4444'; // Vermelho
    if (q.includes('PINUS')) return '#8b4513'; // Marrom
    if (q.includes('BCA') || q.includes('OUTRO')) return '#94a3b8'; // Cinza
    return '#10b981'; // Padrão Verde Água
}

function agruparFinanceiroPorClasse(pacotes = []) {
    const grupos = new Map();
    resumirCubagensRomaneio(pacotes, 'venda').forEach(cubagem => {
        const classe = cubagem.classe;
        const precoM3 = cubagem.precoM3;
        const chave = `${classe}|${precoM3.toFixed(2)}`;
        if (!grupos.has(chave)) {
            grupos.set(chave, { classe, m3: 0, valor: 0, pacotes: 0, precoM3 });
        }
        const grupo = grupos.get(chave);
        grupo.m3 += cubagem.m3;
        grupo.pacotes += cubagem.pacotes;
    });
    const lista = [...grupos.values()].map(grupo => ({
        ...grupo,
        m3: arredondarParaBaixo(grupo.m3, 3),
        valor: arredondarParaBaixo(grupo.m3 * grupo.precoM3, 2)
    }));
    return lista.sort((a, b) => {
        const na = numeroClasseRomaneio(a.classe) || 99;
        const nb = numeroClasseRomaneio(b.classe) || 99;
        return na - nb || a.classe.localeCompare(b.classe, 'pt-BR') || a.precoM3 - b.precoM3;
    });
}

window.romaneioDocumentoAtual = null;

function normalizarRomaneioDocumento(r = {}, clienteObj = {}) {
    const emitente = window.dadosSerrariaEmitente || {};
    const pacotes = Array.isArray(r.pacotes) ? r.pacotes : [];
    let totalPcts = 0;
    let totalPcs = 0;
    let totalM3Madeira = 0;
    let totalM3Frete = 0;

    pacotes.forEach(p => {
        totalPcts += Number(p.qtdPacotes || 0);
        totalPcs += Number((p.pecasPorPacote || 0) * (p.qtdPacotes || 0));
    });
    const gruposFinanceiros = agruparFinanceiroPorClasse(pacotes);
    totalM3Madeira = resumirCubagensRomaneio(pacotes, 'venda').reduce((total, cubagem) => total + cubagem.m3, 0);
    totalM3Frete = resumirCubagensRomaneio(pacotes, 'frete').reduce((total, cubagem) => total + cubagem.m3, 0);
    const totalMadeira = gruposFinanceiros.reduce((acc, grupo) => acc + Number(grupo.valor || 0), 0);

    const taxa = Number(r.financeiro?.taxaNF || 0);
    const adicionalMadeira = Number(r.financeiro?.adicionalMadeira || 0);
    const totalMadeiraComAjuste = arredondarParaBaixo(totalMadeira + adicionalMadeira, 2);
    const valorFrete = Number(r.logistica?.valorFrete || 0);
    const freteBruto = arredondarParaBaixo(totalM3Frete * valorFrete, 2);
    const freteFinal = arredondarParaBaixo(freteBruto + Number(r.logistica?.adicionalFrete || 0), 2);
    const modeloFreteDoc = normalizarModeloFrete(r.financeiro?.modeloFrete);
    const calcDoc = calcularModeloFrete({ madeira: totalMadeiraComAjuste, frete: freteFinal, m3Venda: totalM3Madeira, taxa, fatorBase: obterConfigBaseNFRomaneio(r.financeiro?.baseNF).fator, modelo: modeloFreteDoc, notaSobreFrete: r.financeiro?.nfSobreFrete });
    const baseNF = calcDoc.baseNF;
    const baseNFDescricao = descricaoBaseNFRomaneio(r.financeiro?.baseNF) + (r.financeiro?.nfSobreFrete || modeloFreteDoc === 'EMBUTIDO' ? ' sobre madeira + frete' : '');
    const imposto = calcDoc.nota;
    const subtotalLiquido = calcDoc.totalCliente;
    const totalCarga = Number(r.financeiro?.totalGeral || subtotalLiquido);
    return { emitente, clienteObj, romaneio: r, pacotes, totalPcts, totalPcs, totalM3Madeira, totalMadeira, totalM3Frete, taxa, baseNF, baseNFDescricao, imposto, subtotalLiquido, valorFrete, freteBruto, freteFinal, totalCarga, modeloFreteDoc, calcDoc };
}

function gerarHtmlDocumentoRomaneio(payload) {
    const { emitente, clienteObj, romaneio: r, pacotes, totalPcts, totalPcs, totalM3Madeira, totalMadeira, totalM3Frete, taxa, baseNF, baseNFDescricao, imposto, subtotalLiquido, valorFrete, freteBruto, freteFinal, totalCarga, modeloFreteDoc = 'A_PARTE', calcDoc = {} } = payload;
    const formatarDataDocumento = valor => {
        const partes = String(valor || '').split('-');
        return partes.length === 3 && partes[0].length === 4 ? `${partes[2]}/${partes[1]}/${partes[0]}` : (valor || '-');
    };
    const linhasFinanceiroClasse = agruparFinanceiroPorClasse(pacotes).map(grupo => {
        return `<div class="rom-doc-value-row"><span><b>${grupo.classe}</b> · ${formatarM3Baixo(grupo.m3)} m³ × R$ ${Number(grupo.precoM3 || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span><strong>R$ ${arredondarParaBaixo(grupo.valor, 2).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>`;
    }).join('');
    const adicionalMadeira = Number(r.financeiro?.adicionalMadeira || 0);
    const adicionalFrete = Number(r.logistica?.adicionalFrete || 0);
    const totalMadeiraComAjuste = arredondarParaBaixo(totalMadeira + adicionalMadeira, 2);
    const diferencaCubagem = arredondarParaBaixo(totalM3Madeira - totalM3Frete, 3);
    const dataEmissao = new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    const pacotesHtml = `
        <table class="rom-doc-table">
            <colgroup><col style="width:10%"><col style="width:23%"><col style="width:7%"><col style="width:15%"><col style="width:9%"><col style="width:10%"><col style="width:12%"><col style="width:14%"></colgroup>
            <thead><tr><th>Classe</th><th>Madeira / medida</th><th class="rom-doc-center">Pcts</th><th>Configuração</th><th class="rom-doc-center">Total pç</th><th class="rom-doc-right">m³ venda</th><th class="rom-doc-right">R$/m³</th><th class="rom-doc-right">Subtotal</th></tr></thead>
            <tbody>
                ${pacotes.map(p => {
                    const classeNumero = numeroClasseRomaneio(p.qualidade || p.classe);
                    const cor = classeNumero === 1 ? '#047857' : classeNumero === 2 ? '#b45309' : classeNumero === 3 ? '#b91c1c' : '#475569';
                    const totalPecas = Number((p.pecasPorPacote || 0) * (p.qtdPacotes || 0));
                    return `<tr>
                        <td><span class="rom-doc-class" style="background:${cor}14; color:${cor}; border-color:${cor}55;">${p.qualidade || p.classe || 'Padrão'}</span></td>
                        <td><strong>${p.produtoNome || '-'}</strong><small>${medidaRealPacoteRomaneio(p)}</small>${pacoteCubadoDiferenteRomaneio(p) ? `<small class="rom-doc-cubado">Cubado como ${medidaVendaPacoteRomaneio(p)}</small>` : ''}</td>
                        <td class="rom-doc-center"><strong>${p.qtdPacotes || 0}</strong></td>
                        <td><strong>${p.configPct || '-'}</strong><small>${p.pecasPorPacote || 0} pç/pct</small></td>
                        <td class="rom-doc-center"><strong>${totalPecas}</strong></td>
                        <td class="rom-doc-right rom-doc-volume">${formatarM3Baixo(p.m3VendaTotal || 0)}</td>
                        <td class="rom-doc-right">R$ ${Number(p.precoM3 || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td class="rom-doc-right rom-doc-money">R$ ${arredondarParaBaixo(p.valorTotalWood || 0, 2).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    </tr>`;
                }).join('')}
            </tbody>
        </table>`;
    return `
        <style>
            .rom-doc { color:#172033; font-size:10.5px; line-height:1.28; }
            .rom-doc * { box-sizing:border-box; }
            .rom-doc-header { display:flex; justify-content:space-between; align-items:center; gap:18px; padding-bottom:9px; margin-bottom:8px; border-bottom:2px solid #172033; break-inside:avoid; }
            .rom-doc-brand { display:flex; align-items:center; gap:10px; min-width:0; }
            .rom-doc-brand img { width:auto; max-width:132px; max-height:56px; object-fit:contain; }
            .rom-doc-brand-copy { display:flex; flex-direction:column; gap:2px; color:#475569; }
            .rom-doc-brand-copy strong { color:#172033; font-size:12px; }
            .rom-doc-title { text-align:right; }
            .rom-doc-title h1 { margin:0; color:#172033; font-size:20px; line-height:1.08; }
            .rom-doc-title strong { display:block; margin-top:3px; color:#047857; font-size:11px; text-transform:uppercase; letter-spacing:.04em; }
            .rom-doc-title small { display:block; margin-top:3px; color:#64748b; }
            .rom-doc-meta { display:grid; grid-template-columns:1.1fr .9fr; gap:7px; margin-bottom:8px; break-inside:avoid; }
            .rom-doc-meta-card { padding:7px 9px; border:1px solid #cbd5e1; border-radius:6px; background:#f8fafc; }
            .rom-doc-meta-card > strong { display:block; margin-bottom:3px; color:#047857; font-size:9px; text-transform:uppercase; letter-spacing:.06em; }
            .rom-doc-meta-card.logistica > strong { color:#1d4ed8; }
            .rom-doc-meta-line { display:flex; gap:5px; flex-wrap:wrap; margin-top:2px; }
            .rom-doc-meta-line b { color:#172033; }
            .rom-doc-table { width:100%; table-layout:fixed; border-collapse:collapse; font-size:9.3px; }
            .rom-doc-table thead { display:table-header-group; }
            .rom-doc-table th { padding:6px 5px; background:#172033; color:#fff; text-align:left; font-size:8.5px; text-transform:uppercase; letter-spacing:.02em; }
            .rom-doc-table td { padding:5px; border-bottom:1px solid #dbe2ea; vertical-align:middle; overflow-wrap:anywhere; }
            .rom-doc-table tbody tr:nth-child(even) { background:#f8fafc; }
            .rom-doc-table tr { break-inside:avoid; page-break-inside:avoid; }
            .rom-doc-table td small { display:block; margin-top:2px; color:#64748b; font-size:8.5px; }
            .rom-doc-table .rom-doc-cubado { color:#b45309; font-weight:800; }
            .rom-doc-class { display:inline-block; padding:3px 5px; border:1px solid; border-radius:4px; font-size:8px; font-weight:900; white-space:nowrap; }
            .rom-doc-center { text-align:center !important; }
            .rom-doc-right { text-align:right !important; white-space:nowrap; }
            .rom-doc-volume { color:#047857; font-weight:900; }
            .rom-doc-money { color:#166534; font-weight:900; }
            .rom-doc-kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:6px; margin-top:8px; break-inside:avoid; }
            .rom-doc-kpi { padding:6px 8px; border:1px solid #dbe2ea; border-radius:6px; background:#f8fafc; text-align:center; }
            .rom-doc-kpi small { display:block; color:#64748b; font-size:8px; font-weight:800; text-transform:uppercase; }
            .rom-doc-kpi strong { display:block; margin-top:2px; color:#172033; font-size:15px; }
            .rom-doc-kpi.volume { background:#ecfdf5; border-color:#a7d9c2; }
            .rom-doc-kpi.volume strong { color:#047857; }
            .rom-doc-finance { display:grid; grid-template-columns:1.12fr .88fr; gap:7px; margin-top:8px; break-inside:avoid; page-break-inside:avoid; }
            .rom-doc-finance-card { padding:8px 10px; border:1px solid #cbd5e1; border-radius:6px; }
            .rom-doc-finance-card h3 { margin:0 0 4px; color:#172033; font-size:9px; text-transform:uppercase; letter-spacing:.06em; }
            .rom-doc-value-row { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; align-items:center; padding:3px 0; border-bottom:1px solid #e2e8f0; }
            .rom-doc-value-row:last-child { border-bottom:0; }
            .rom-doc-value-row span { min-width:0; }
            .rom-doc-value-row strong { white-space:nowrap; }
            .rom-doc-value-row.total { margin-top:4px; padding-top:6px; border-top:2px solid #172033; border-bottom:0; font-size:12px; }
            .rom-doc-value-row.total strong { color:#047857; font-size:15px; }
            .rom-doc-value-row.tax strong { color:#b91c1c; }
            .rom-doc-freight { background:#eff6ff; border-color:#bfd4ee; }
            .rom-doc-freight .freight-total { margin-top:5px; padding:6px 7px; border-radius:5px; background:#dbeafe; color:#1e3a8a; }
            .rom-doc-freight .freight-total strong { color:#1d4ed8; }
            .rom-doc-note { margin-top:7px; padding:7px 9px; border:1px solid #dbe2ea; border-radius:6px; background:#fffdf7; break-inside:avoid; }
            .rom-doc-note strong { color:#172033; text-transform:uppercase; font-size:8.5px; }
            .rom-doc-note div { margin-top:3px; white-space:pre-wrap; }
            .rom-doc-signatures { display:grid; grid-template-columns:repeat(2,1fr); gap:36px; margin-top:25px; break-inside:avoid; }
            .rom-doc-signatures div { padding-top:5px; border-top:1px solid #64748b; color:#475569; text-align:center; font-size:9px; }
            @media print {
                .rom-doc { font-size:9.5px; }
                .rom-doc-header { padding-bottom:6px; margin-bottom:6px; }
                .rom-doc-brand img { max-height:48px; }
                .rom-doc-title h1 { font-size:18px; }
                .rom-doc-meta-card { padding:5px 7px; }
                .rom-doc-table { font-size:8.7px; }
                .rom-doc-table th { padding:5px 4px; }
                .rom-doc-table td { padding:4px; }
                .rom-doc-kpis, .rom-doc-finance { margin-top:6px; }
                .rom-doc-signatures { margin-top:20px; }
            }
        </style>
        <div class="rom-doc">
            <header class="rom-doc-header">
                <div class="rom-doc-brand">
                    <img src="logo.png" alt="${(emitente.nomeFantasia || 'VANMARTE').toUpperCase()}" onerror="this.style.display='none'">
                    <div class="rom-doc-brand-copy"><strong>${emitente.nome || 'COMERCIO DE MADEIRAS VANMART LTDA'}</strong>${emitente.cnpj ? `<span>CNPJ: ${emitente.cnpj}</span>` : ''}<span>${(emitente.logradouro || '')} ${(emitente.numero || '')}${emitente.cidade ? ` · ${emitente.cidade}` : ''}</span></div>
                </div>
                <div class="rom-doc-title"><h1>${r.cliente || 'Comprador'} · Carga ${r.numero || r.numeroCarga || '-'}</h1><strong>Romaneio de madeira serrada</strong><small>Emitido em ${dataEmissao}</small></div>
            </header>
            <section class="rom-doc-meta">
                <div class="rom-doc-meta-card"><strong>Comprador</strong><div class="rom-doc-meta-line"><b>${r.cliente || '-'}</b><span>·</span><span>${clienteObj.cnpj || clienteObj.cpf || '-'}</span><span>·</span><span>${clienteObj.cidade || '-'}</span></div>${r.formaPagamento ? `<div class="rom-doc-meta-line"><span>Pagamento:</span><b>${r.formaPagamento}${r.prazoPagamento ? ` · ${r.prazoPagamento}` : ''}</b></div>` : ''}${r.observacaoCliente ? `<div class="rom-doc-meta-line"><span>Obs.:</span><b>${r.observacaoCliente}</b></div>` : ''}</div>
                <div class="rom-doc-meta-card logistica"><strong>Transporte e logística</strong><div class="rom-doc-meta-line"><span>Carreg.:</span><b>${formatarDataDocumento(r.logistica?.dataCarregamento)}</b><span>· Descarreg.:</span><b>${formatarDataDocumento(r.logistica?.dataDescarregamento)}</b></div><div class="rom-doc-meta-line"><b>${r.logistica?.motorista || '-'}</b><span>· ${r.logistica?.caminhao || '-'}</span><span>· ${r.logistica?.placa || '-'}</span></div><div class="rom-doc-meta-line"><span>Responsável:</span><b>${r.logistica?.responsavelFrete || '-'}</b></div></div>
            </section>
            ${pacotesHtml}
            <section class="rom-doc-kpis">
                <div class="rom-doc-kpi"><small>Total de pacotes</small><strong>${totalPcts}</strong></div>
                <div class="rom-doc-kpi"><small>Total de peças</small><strong>${totalPcs}</strong></div>
                <div class="rom-doc-kpi volume"><small>Volume de venda</small><strong>${formatarM3Baixo(totalM3Madeira)} m³</strong></div>
                <div class="rom-doc-kpi"><small>Metragem real / frete</small><strong>${formatarM3Baixo(totalM3Frete)} m³</strong></div>
            </section>
            <section class="rom-doc-finance">
                <div class="rom-doc-finance-card"><h3>Madeira e cobrança</h3>${linhasFinanceiroClasse}<div class="rom-doc-value-row"><span>Total da madeira serrada</span><strong>R$ ${totalMadeira.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>${adicionalMadeira ? `<div class="rom-doc-value-row"><span>Ajuste da madeira</span><strong>${adicionalMadeira > 0 ? '+' : ''} R$ ${adicionalMadeira.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div><div class="rom-doc-value-row"><span>Madeira após ajuste</span><strong>R$ ${totalMadeiraComAjuste.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>` : ''}<div class="rom-doc-value-row tax"><span>Taxa NF (${taxa}%)${baseNFDescricao !== 'nota inteira' ? ` · base ${baseNFDescricao} R$ ${baseNF.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : ''}</span><strong>+ R$ ${imposto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>${modeloFreteDoc !== 'A_PARTE' ? `<div class="rom-doc-value-row"><span>${modeloFreteDoc === 'EMBUTIDO' ? 'Frete (embutido no preço)' : 'Frete'}</span><strong>+ R$ ${freteFinal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>` : ''}<div class="rom-doc-value-row total"><span>Total do romaneio</span><strong>R$ ${totalCarga.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div></div>
                <div class="rom-doc-finance-card rom-doc-freight"><h3>Conferência e frete</h3><div class="rom-doc-value-row"><span>Volume usado na venda</span><strong>${formatarM3Baixo(totalM3Madeira)} m³</strong></div><div class="rom-doc-value-row"><span>Metragem real para o frete</span><strong>${formatarM3Baixo(totalM3Frete)} m³</strong></div><div class="rom-doc-value-row"><span>Diferença de cubagem</span><strong>${diferencaCubagem > 0 ? '+' : ''}${formatarM3Baixo(diferencaCubagem)} m³</strong></div><div class="rom-doc-value-row"><span>${formatarM3Baixo(totalM3Frete)} m³ × R$ ${valorFrete.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</span><strong>R$ ${freteBruto.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>${adicionalFrete ? `<div class="rom-doc-value-row"><span>Ajuste do frete</span><strong>${adicionalFrete > 0 ? '+' : ''} R$ ${adicionalFrete.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div>` : ''}<div class="rom-doc-value-row freight-total"><span><b>Frete estimado</b></span><strong>R$ ${freteFinal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</strong></div><div class="rom-doc-value-row"><span>Modelo do frete</span><strong>${modeloFreteDoc === 'A_PARTE' ? 'À parte (cliente paga a transportadora)' : modeloFreteDoc === 'EMBUTIDO' ? `Embutido no preço${calcDoc.precoPostoM3 ? ` · posto R$ ${Number(calcDoc.precoPostoM3).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}/m³` : ''}` : 'Cobrado no romaneio'}</strong></div></div>
            </section>
            ${r.observacaoCarga ? `<section class="rom-doc-note"><strong>Observações da carga</strong><div>${r.observacaoCarga}</div></section>` : ''}
            <footer class="rom-doc-signatures"><div>Assinatura do motorista</div><div>Assinatura do recebedor</div></footer>
        </div>`;
}

function definirDocumentoRomaneioAtual(r, clienteObj = {}) {
    window.romaneioDocumentoAtual = normalizarRomaneioDocumento(r, clienteObj);
    const botaoEmail = document.getElementById('btnModalEnviarEmail');
    if (botaoEmail) botaoEmail.style.display = '';
    return window.romaneioDocumentoAtual;
}
window.definirDocumentoRomaneioAtual = definirDocumentoRomaneioAtual;

async function enviarRomaneioPorEmail() {
    const documento = window.romaneioDocumentoAtual;
    if (!documento) return;

    const romaneio = documento.romaneio || {};
    const cliente = documento.clienteObj || {};
    const sugestao = String(cliente.email || romaneio.emailCliente || '').trim();
    const destinatario = prompt('Enviar romaneio para qual e-mail?', sugestao);
    if (destinatario === null) return;
    const email = destinatario.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        alert('Informe um e-mail valido para enviar o romaneio.');
        return;
    }

    const numero = romaneio.numero || romaneio.numeroCarga || '-';
    const assunto = `Romaneio de carga ${numero} - Comercio de Madeiras Vanmarte`;
    const mensagem = `Olá, segue em anexo o romaneio de carga ${numero}.\n\nAtenciosamente,\nComercio de Madeiras Vanmarte`;
    if (!confirm(`Confirmar envio do romaneio ${numero} para ${email}?`)) return;

    try {
        const nomeArquivo = window.DocActions.buildDocumentName([romaneio.cliente, `carga ${numero}`]);
        const arquivoBase64 = await window.DocActions.gerarPdfBase64({
            title: nomeArquivo,
            filename: nomeArquivo,
            contentHtml: gerarHtmlDocumentoRomaneio(documento)
        });
        const resposta = await fetch('/api/romaneio-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                destinatario: email,
                assunto,
                mensagem,
                arquivoNome: `${window.DocActions.sanitizeFileName(nomeArquivo)}.pdf`,
                arquivoBase64
            })
        });
        const resultado = await resposta.json().catch(() => ({}));
        if (!resposta.ok || !resultado.ok) throw new Error(resultado.error || 'Nao foi possivel enviar o e-mail.');

        const romaneioId = romaneio.idFirebase || romaneio.id;
        const envio = { destinatario: email, enviadoEm: resultado.enviadoEm || new Date().toISOString(), canal: 'OUTLOOK' };
        if (romaneioId) {
            const historico = Array.isArray(romaneio.historicoEnvios) ? romaneio.historicoEnvios.slice(-19) : [];
            historico.push(envio);
            await updateDoc(doc(db, 'romaneios', romaneioId), {
                ultimoEnvioEmail: envio,
                historicoEnvios: historico
            });
            romaneio.ultimoEnvioEmail = envio;
            romaneio.historicoEnvios = historico;
        }
        alert(`Romaneio enviado para ${email}.`);
    } catch (error) {
        console.error('Erro ao enviar romaneio por e-mail:', error);
        alert(error.message || 'Nao foi possivel enviar o romaneio por e-mail.');
    }
}

window.romaneioDocActions = {
    print() {
        if (!window.romaneioDocumentoAtual) return;
        const docName = window.DocActions.buildDocumentName([window.romaneioDocumentoAtual.romaneio.cliente, `carga ${window.romaneioDocumentoAtual.romaneio.numero || ''}`]);
        window.DocActions.printHtml({ title: docName, contentHtml: gerarHtmlDocumentoRomaneio(window.romaneioDocumentoAtual) });
    },
    pdf() {
        if (!window.romaneioDocumentoAtual) return window.Promise?.resolve?.();
        const docName = window.DocActions.buildDocumentName([window.romaneioDocumentoAtual.romaneio.cliente, `carga ${window.romaneioDocumentoAtual.romaneio.numero || ''}`]);
        return window.DocActions.downloadPdf({ title: docName, filename: docName, contentHtml: gerarHtmlDocumentoRomaneio(window.romaneioDocumentoAtual) });
    },
    whatsapp() {
        if (!window.romaneioDocumentoAtual) return window.Promise?.resolve?.();
        const phone = window.romaneioDocumentoAtual.clienteObj?.contato || window.romaneioDocumentoAtual.clienteObj?.telefone || '';
        const docName = window.DocActions.buildDocumentName([window.romaneioDocumentoAtual.romaneio.cliente, `carga ${window.romaneioDocumentoAtual.romaneio.numero || ''}`]);
        return window.DocActions.sendWhatsApp({ title: docName, filename: docName, phone, message: `Segue o romaneio ${docName} da madeira serrada.`, contentHtml: gerarHtmlDocumentoRomaneio(window.romaneioDocumentoAtual) });
    },
    email() {
        return enviarRomaneioPorEmail();
    }
};

window.modalDetalhesActions = window.romaneioDocActions;

// Leitura para a Montagem de Carga (js/montagem-carga.js). Copia: o desenho nao altera o romaneio.
// Montagem 3D da carga (arranjo dos pacotes no caminhao), gravada junto com o romaneio
window.definirMontagem3DRomaneio = arranjo => { romaneioAtual.montagem3d = arranjo || null; };
window.obterRomaneioParaMontagem = () => ({
    montagem3d: romaneioAtual.montagem3d ? JSON.parse(JSON.stringify(romaneioAtual.montagem3d)) : null,
    pacotes: JSON.parse(JSON.stringify(romaneioAtual.pacotes || [])),
    placa: (document.getElementById('v2-placa')?.value || romaneioAtual.logistica?.placa || '').trim(),
    caminhao: (document.getElementById('v2-caminhao')?.value || romaneioAtual.logistica?.caminhao || '').trim()
});

// Ordenação da tabela do romaneio: a cubagem inteira se move junta (nome/medida aparecem na 1ª linha do grupo).
// Sem coluna escolhida = ordem padrão programada (classe > comprimento > espessura > largura).
const ordenacaoTabelaRomaneio = { col: '', dir: 'desc' };
window.ordenarTabelaRomaneio = function(col) {
    if (col === 'medida' || (ordenacaoTabelaRomaneio.col === col && ordenacaoTabelaRomaneio.dir === 'asc')) {
        ordenacaoTabelaRomaneio.col = '';            // 3º clique (ou Medida) volta ao padrão
    } else if (ordenacaoTabelaRomaneio.col === col) {
        ordenacaoTabelaRomaneio.dir = 'asc';
    } else {
        ordenacaoTabelaRomaneio.col = col;
        ordenacaoTabelaRomaneio.dir = 'desc';
    }
    renderizarTabelaPacotes();
};
function ordenarGruposCubagemRomaneio(itensOrdenados, chaveMedida) {
    const col = ordenacaoTabelaRomaneio.col;
    if (!col) return itensOrdenados;
    const grupos = [];
    const porChave = new Map();
    itensOrdenados.forEach(p => {
        const chave = chaveMedida(p);
        if (!porChave.has(chave)) { const g = { itens: [], pos: grupos.length }; porChave.set(chave, g); grupos.push(g); }
        porChave.get(chave).itens.push(p);
    });
    const soma = (itens, f) => itens.reduce((t, p) => t + (Number(f(p)) || 0), 0);
    const valor = g => {
        const it = g.itens;
        if (col === 'pcts') return soma(it, p => p.qtdPacotes);
        if (col === 'pecas') return soma(it, p => p.pecasPorPacote * p.qtdPacotes);
        if (col === 'm3') return soma(it, p => p.m3VendaTotal);
        if (col === 'subtotal') return soma(it, p => p.valorTotalWood);
        if (col === 'preco') return Math.max(...it.map(p => Number(p.precoM3) || 0));
        if (col === 'vunit') { const pc = soma(it, p => p.pecasPorPacote * p.qtdPacotes); return pc ? soma(it, p => p.valorTotalWood) / pc : 0; }
        return 0;
    };
    const dir = ordenacaoTabelaRomaneio.dir === 'asc' ? 1 : -1;
    return grupos
        .map(g => ({ ...g, v: valor(g) }))
        .sort((a, b) => (a.v - b.v) * dir || a.pos - b.pos)
        .flatMap(g => g.itens);
}

function renderizarTabelaPacotes() {
    setTimeout(() => document.dispatchEvent(new Event('romaneioPacotesAlterados')), 0);
    const container = document.getElementById('v2-lista-classes');
    if (!container) return;
    if (romaneioAtual.pacotes.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 40px;">Nenhum pacote adicionado.</p>';
        return;
    }
    const numeroClasseRomaneio = (valor) => {
        const texto = String(valor || '').toUpperCase();
        if (texto.includes('1')) return 1;
        if (texto.includes('2')) return 2;
        if (texto.includes('3')) return 3;
        return 99;
    };
    const normalizarChaveVisual = (valor) => String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toUpperCase();
    const ordenarPorCubagem = (lista) => [...lista].sort((a, b) => {
        return numeroClasseRomaneio(a.qualidade) - numeroClasseRomaneio(b.qualidade)
            || normalizarChaveVisual(a.produtoNome).localeCompare(normalizarChaveVisual(b.produtoNome), 'pt-BR')
            || (Number(b.compR || b.compV) || 0) - (Number(a.compR || a.compV) || 0)
            || (Number(b.esp) || 0) - (Number(a.esp) || 0)
            || (Number(b.larg) || 0) - (Number(a.larg) || 0)
            || (b.pecasPorPacote || 0) - (a.pecasPorPacote || 0);
    });
    const montarMedidaRomaneio = (p, primeiraCubagem, cor, volumeCubagem = 0) => {
        const config = `${p.configPct || '-'} = ${p.pecasPorPacote || 0} pç`;
        const configHtml = `
            <div class="romaneio-package-config" style="margin-top:${primeiraCubagem ? '5px' : '0'};">
                <span>*</span>
                <span>${config}</span>
            </div>
        `;
        if (!primeiraCubagem) return configHtml;
        return `
            <div class="romaneio-package-measure-line">
                <div class="romaneio-package-measure" style="color:${cor};">${medidaRealPacoteRomaneio(p)}</div>
                <span class="romaneio-measure-volume" style="--measure-color:${cor};">Total da cubagem: ${formatarM3Baixo(volumeCubagem)} m³</span>
            </div>
            ${detalheCubagemVendaRomaneio(p)}
            ${configHtml}
        `;
    };
    // A lista deve agrupar madeira do pátio e lançamento manual pela medida física.
    // Preço, origem e cubagem de venda podem mudar, mas não criam outra cubagem visual.
    const chaveMedidaResumo = (p) => [
        normalizarChaveVisual(p.produtoNome),
        Number(p.esp || 0).toFixed(3),
        Number(p.larg || 0).toFixed(3),
        Number(p.compR || p.compV || 0).toFixed(3)
    ].join('|');
    const resumosPorMedida = new Map();
    romaneioAtual.pacotes.forEach(p => {
        const chave = `${String(p.qualidade || '').trim().toUpperCase()}|${chaveMedidaResumo(p)}`;
        const atual = resumosPorMedida.get(chave) || { pacotes: 0, pecas: 0, m3Exato: 0 };
        atual.pacotes += Number(p.qtdPacotes || 0);
        atual.pecas += Number(p.pecasPorPacote || 0) * Number(p.qtdPacotes || 0);
        atual.m3Exato += obterVolumePacoteExato(p, 'venda');
        resumosPorMedida.set(chave, atual);
    });
    resumosPorMedida.forEach(resumo => {
        resumo.m3 = arredondarParaBaixo(resumo.m3Exato, 3);
    });
    const financeiroPorClasse = new Map();
    agruparFinanceiroPorClasse(romaneioAtual.pacotes).forEach(grupo => {
        const atual = financeiroPorClasse.get(grupo.classe) || { m3: 0, valor: 0 };
        atual.m3 += grupo.m3;
        atual.valor += grupo.valor;
        financeiroPorClasse.set(grupo.classe, atual);
    });
    const grupos = {};
    romaneioAtual.pacotes.forEach(p => {
        if (!grupos[p.qualidade]) grupos[p.qualidade] = { itens: [], subtotalM3: 0, subtotalValor: 0 };
        grupos[p.qualidade].itens.push(p);
    });
    Object.entries(grupos).forEach(([qualidade, grupo]) => {
        const resumoFinanceiro = financeiroPorClasse.get(String(qualidade || '').trim().toUpperCase()) || { m3: 0, valor: 0 };
        grupo.subtotalM3 = resumoFinanceiro.m3;
        grupo.subtotalValor = resumoFinanceiro.valor;
    });
    let html = '';
    const qualidadesOrdenadas = Object.keys(grupos).sort((a, b) => numeroClasseRomaneio(a) - numeroClasseRomaneio(b) || a.localeCompare(b));
    for (const qual of qualidadesOrdenadas) {
        const g = grupos[qual];
        const cor = getCorPorQualidade(qual);
        html += `
            <div class="card-v2" style="margin-bottom: 20px; border-left: 6px solid ${cor}; background: rgba(0,0,0,0.2);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
                    <span style="font-weight: 800; color: ${cor}; font-size: 1.1rem;">${qual}</span>
                    <span style="background: ${cor}22; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; color: ${cor}; border: 1px solid ${cor}44;">
                        Total do Grupo: <strong>${formatarM3Baixo(g.subtotalM3)} m³</strong> | R$ ${arredondarParaBaixo(g.subtotalValor, 2).toLocaleString('pt-BR', {minimumFractionDigits: 2})}
                    </span>
                </div>
                <div style="overflow-x: auto;">
                    <table class="package-table romaneio-tabela-ordenavel" data-no-auto-sort="true">
                        <thead>
                            <tr>
                                ${[['medida', 'Madeira / Medida'], ['pcts', 'Pcts'], ['pecas', 'Total Pçs'], ['m3', 'm³ Venda'], ['vunit', 'V. Unit.'], ['preco', 'Preço m³'], ['subtotal', 'Subtotal']].map(([col, rot]) => {
                                    const ativo = ordenacaoTabelaRomaneio.col === col;
                                    const seta = ativo ? (ordenacaoTabelaRomaneio.dir === 'asc' ? ' ▲' : ' ▼') : '';
                                    return `<th aria-sort="${ativo ? (ordenacaoTabelaRomaneio.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="romaneio-th-ordenar" onclick="window.ordenarTabelaRomaneio('${col}')" title="${col === 'medida' ? 'Voltar à ordem padrão (classe, comprimento, espessura, largura)' : `Ordenar cubagens por ${rot}`}">${rot}${seta}</button></th>`;
                                }).join('')}
                                <th class="hide-on-print">Ações</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${(() => {
                                let ultimaCubagem = '';
                                return ordenarGruposCubagemRomaneio(ordenarPorCubagem(g.itens), chaveMedidaResumo).map(p => {
                                    const cubagemAtual = chaveMedidaResumo(p);
                                    const primeiraCubagem = cubagemAtual !== ultimaCubagem;
                                    ultimaCubagem = cubagemAtual;
                                    const resumoCubagem = resumosPorMedida.get(`${String(p.qualidade || '').trim().toUpperCase()}|${cubagemAtual}`);
                                    return `
                                        <tr data-romaneio-pacote-id="${p.id}" class="${p.id === pacoteEditandoId ? 'romaneio-linha-editando' : ''}">
                                            <td class="romaneio-package-name">${primeiraCubagem ? `<strong>${p.produtoNome}</strong><br>` : ''}${montarMedidaRomaneio(p, primeiraCubagem, cor, resumoCubagem?.m3 || 0)}</td>
                                            <td>${p.qtdPacotes}</td>
                                            <td><strong>${p.pecasPorPacote * p.qtdPacotes}</strong></td>
                                            <td>${formatarM3Baixo(p.m3VendaTotal)}</td>
                                            <td>R$ ${arredondarParaBaixo(p.valorTotalWood / (p.pecasPorPacote * p.qtdPacotes), 2).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                                            <td>R$ ${p.precoM3.toLocaleString('pt-BR')}</td>
                                            <td><strong>R$ ${arredondarParaBaixo(p.valorTotalWood, 2).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</strong></td>
                                            <td class="hide-on-print">
                                                <button onclick="editarPacoteV2(${p.id})" class="btn-icon text-warning romaneio-action-btn" title="Editar pacote"><i class="fa-solid fa-pencil"></i></button>
                                                <button onclick="removerPacoteV2(${p.id})" class="btn-icon text-danger romaneio-action-btn" title="Excluir pacote"><i class="fa-solid fa-trash"></i></button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('');
                            })()}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }
    container.innerHTML = html;
}

function renderizarResumoFinanceiro(valFrete, volFrete, totalPacotes, totalPecasGeral, totalMadeira, addMadeira, imposto, totalMadeiraComAjuste, baseNF = totalMadeiraComAjuste, totalM3Venda = 0) {
    const taxa = romaneioAtual.financeiro.taxaNF;
    const modeloFrete = normalizarModeloFrete(romaneioAtual.financeiro.modeloFrete);
    const freteCobrado = modeloFrete === 'A_PARTE' ? 0 : valFrete;
    const totalComTaxa = arredondarParaBaixo(totalMadeiraComAjuste + freteCobrado + imposto, 2);
    const baseNFDescricao = descricaoBaseNFRomaneio(romaneioAtual.financeiro.baseNF) + (romaneioAtual.financeiro.nfSobreFrete ? ' sobre madeira + frete' : '');
    const fmtRS = v => `R$ ${Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const comparativo = compararModelosFrete({
        madeira: totalMadeiraComAjuste, frete: valFrete, m3Venda: totalM3Venda, taxa,
        fatorBase: obterConfigBaseNFRomaneio(romaneioAtual.financeiro.baseNF).fator, notaSobreFrete: romaneioAtual.financeiro.nfSobreFrete
    });
    const comparativoHtml = valFrete > 0 ? `
        <details class="rom-modelo-frete-comp">
            <summary>Comparar modelos de frete nesta carga</summary>
            <table data-no-auto-sort="true" data-no-column-resize="true">
                <thead><tr><th>Modelo</th><th>Cliente paga</th><th>Nota (${taxa}%)</th><th>Frete pago pela serraria</th><th>Fica p/ serraria*</th></tr></thead>
                <tbody>${comparativo.map(c => `<tr class="${c.modelo === modeloFrete ? 'ativo' : ''}"><td>${MODELOS_FRETE[c.modelo].rotulo}${c.precoPostoM3 ? `<small>preço posto ${fmtRS(c.precoPostoM3)}/m³</small>` : ''}</td><td>${fmtRS(c.totalCliente)}${c.modelo === 'A_PARTE' ? `<small>+ frete direto: ${fmtRS(valFrete)}</small>` : ''}</td><td>${fmtRS(c.nota)}</td><td>${fmtRS(c.fretePagoSerraria)}</td><td><b>${fmtRS(c.sobraSerraria)}</b></td></tr>`).join('')}</tbody>
            </table>
            <small>*Total do cliente − nota − frete pago à transportadora (considerando frete pago = frete estimado). Se a % da nota for imposto, ela é só repasse: confirme com o contador.</small>
        </details>` : '';
    const linhasClasse = agruparFinanceiroPorClasse(romaneioAtual.pacotes).map(grupo => {
        return `
            <div style="display:flex; justify-content:space-between; gap:12px; margin-bottom:8px; align-items:center;">
                <span style="color: var(--text-muted);">${grupo.classe}: ${formatarM3Baixo(grupo.m3)} m³ × R$ ${Number(grupo.precoM3 || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                <span>R$ ${arredondarParaBaixo(grupo.valor, 2).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
            </div>
        `;
    }).join('');

    const obsMadHtml = romaneioAtual.financeiro.obsMadeira ? ` <small style="color:var(--text-muted);">(${romaneioAtual.financeiro.obsMadeira})</small>` : '';
    const obsFreteHtml = romaneioAtual.logistica.obsFrete ? ` <br><span style="margin-left: 25px; color:var(--text-muted);">Ajuste: R$ ${romaneioAtual.logistica.adicionalFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})} (${romaneioAtual.logistica.obsFrete})</span>` : (romaneioAtual.logistica.adicionalFrete ? ` <br><span style="margin-left: 25px; color:var(--text-muted);">Ajuste: R$ ${romaneioAtual.logistica.adicionalFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>` : '');

    const addMadDisplay = addMadeira !== 0 ? `
        <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span style="color: var(--text-muted);">Ajuste Madeira:${obsMadHtml}</span>
            <span style="color: ${addMadeira < 0 ? 'var(--danger)' : '#00ff88'};">${addMadeira < 0 ? '' : '+'} R$ ${addMadeira.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
        </div>
    ` : '';

    const elResumo = document.querySelector('.finance-footer');
    if (!elResumo) return;

    elResumo.innerHTML = `
        <div style="width: 100%; display: grid; grid-template-columns: minmax(520px, 1.25fr) minmax(420px, .85fr); gap: 32px; align-items: center;">
            <div style="background: rgba(255,255,255,0.03); padding: 24px 28px; border-radius: 16px; border: 1px solid var(--border); position: relative; overflow: hidden;">
                <div style="position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: var(--warning);"></div>
                <h4 style="color: var(--warning); margin-bottom: 15px; text-transform: uppercase; font-size: 0.8rem; letter-spacing: 1px;">Detalhamento Financeiro</h4>
                <div style="display: flex; justify-content: space-between; align-items: center; gap: 18px; margin-bottom: 8px; white-space: nowrap;">
                    <span style="color: var(--text-muted); flex: 0 0 auto;">Total de Pacotes / Peças / m³ venda:</span>
                    <span style="flex: 0 0 auto; min-width: max-content;"><strong>${totalPacotes}</strong> pcts / <strong>${totalPecasGeral}</strong> pçs / <strong>${formatarM3Baixo(totalM3Venda)}</strong> m³</span>
                </div>
                ${linhasClasse}
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="color: var(--text-muted);">Total Madeira Serrada:</span>
                    <span>R$ ${totalMadeira.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
                ${addMadDisplay}
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="color: var(--text-muted);">Impostos / Taxa NF (${taxa}%):</span>
                    <span style="color: var(--danger);">+ R$ ${imposto.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
                ${baseNFDescricao !== 'nota inteira' ? `
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="color: var(--text-muted);">Base considerada para a NF (${baseNFDescricao}):</span>
                    <span>R$ ${baseNF.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>` : ''}
                ${freteCobrado ? `
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="color: var(--text-muted);">${modeloFrete === 'EMBUTIDO' ? `Frete embutido no preço (preço posto ${fmtRS(romaneioAtual.financeiro.precoPostoM3)}/m³)` : 'Frete cobrado do cliente'}:</span>
                    <span>+ ${fmtRS(freteCobrado)}</span>
                </div>` : `
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span style="color: var(--text-muted);">Frete:</span>
                    <span style="color: var(--text-muted);">à parte (cliente paga a transportadora)</span>
                </div>`}
                <div style="display: flex; justify-content: space-between; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); font-weight: bold; font-size: 1.1rem;">
                    <span>${freteCobrado ? 'Total a receber:' : 'Subtotal Líquido:'}</span>
                    <span style="color: var(--accent);">R$ ${totalComTaxa.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
                <div style="margin-top: 20px; padding: 12px; background: rgba(245, 158, 11, 0.1); border-radius: 8px; font-size: 0.9rem;">
                    <i class="fa-solid fa-truck" style="margin-right: 8px; color: var(--warning);"></i>
                    <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                        <span style="color: var(--text-muted);">Conferência m³ real (frete):</span>
                        <span><strong>${formatarM3Baixo(volFrete)}</strong> m³</span>
                    </div>
                    <strong>Frete Estimado:</strong> ${formatarM3Baixo(volFrete)} m³ × R$ ${romaneioAtual.logistica.valorFrete} ${obsFreteHtml} = 
                    <span style="float: right; font-weight: bold;">R$ ${valFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span>
                </div>
                ${comparativoHtml}
            </div>
            
            <div style="text-align: right; display: flex; flex-direction: column; justify-content: center;">
                <span class="total-label" style="color: var(--text-muted); font-size: 1rem; margin-bottom: 5px;">VALOR TOTAL DO ROMANEIO</span>
                <div class="total-value" style="font-size: 3rem; line-height: 1;">R$ ${totalComTaxa.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</div>
                
                <div class="romaneio-summary-actions" style="margin-top: 24px; display: flex; gap: 8px; justify-content: flex-end; align-items: center; flex-wrap: nowrap;">
                    <button onclick="verPreviaRomaneioV2()" class="btn-v2 romaneio-action romaneio-action-preview" title="Prévia" aria-label="Prévia">
                        <i class="fa-solid fa-eye"></i>
                    </button>
                    <button onclick="window.romaneioDocActions.pdf()" class="btn-v2 romaneio-action romaneio-action-pdf" title="Baixar PDF" aria-label="Baixar PDF">
                        <i class="fa-solid fa-file-pdf"></i>
                    </button>
                    <button onclick="window.romaneioDocActions.whatsapp()" class="btn-v2 romaneio-action romaneio-action-whatsapp" title="Enviar WhatsApp" aria-label="Enviar WhatsApp">
                        <i class="fa-brands fa-whatsapp"></i>
                    </button>
                    <button onclick="window.romaneioDocActions.email()" class="btn-v2 romaneio-action" title="Enviar por e-mail" aria-label="Enviar por e-mail">
                        <i class="fa-solid fa-envelope"></i>
                    </button>
                    ${romaneioAtual.idFirebase ? `
                    <button onclick="cancelarEdicaoRomaneioV2()" class="btn-v2 romaneio-action romaneio-action-cancel" title="Cancelar edição e descartar alterações" aria-label="Cancelar edição">
                        <i class="fa-solid fa-xmark"></i>
                    </button>` : ''}
                    <button onclick="finalizarRomaneioV2()" class="btn-v2 romaneio-action romaneio-action-finalize" title="Finalizar carga" aria-label="Finalizar carga">
                        <i class="fa-solid ${romaneioAtual.idFirebase ? 'fa-floppy-disk' : 'fa-cloud-arrow-up'}"></i> ${romaneioAtual.idFirebase ? 'SALVAR ALTERAÇÕES' : 'FINALIZAR CARGA'}
                    </button>
                </div>
            </div>
        </div>
    `;
}


window.removerPacoteV2 = (id) => {
    romaneioAtual.pacotes = romaneioAtual.pacotes.filter(p => p.id !== id);
    atualizarTotalGeral();
    renderizarTabelaPacotes();
};

window.editarPacoteV2 = editarPacoteV2;

window.carregarRomaneioParaEdicao = function(r) {
    // 1. Setar o romaneioAtual com os dados carregados
    romaneioAtual = {
        idFirebase: r.id, // Guardamos o ID do Firebase para usar no updateDoc depois
        montagem3d: r.montagem3d || null,
        numero: r.numero || r.numeroCarga,
        clienteId: r.clienteId || '',
        cliente: r.cliente,
        formaPagamento: r.formaPagamento || '',
        prazoPagamento: r.prazoPagamento || '',
        prazoPrimeiroVencimentoDias: Number(r.prazoPrimeiroVencimentoDias || 0),
        quantidadeParcelas: Math.max(1, Number(r.quantidadeParcelas || 1)),
        intervaloParcelasDias: Math.max(1, Number(r.intervaloParcelasDias || 30)),
        observacaoCliente: r.observacaoCliente || '',
        logistica: { ...r.logistica },
        pacotes: [ ...r.pacotes ],
        financeiro: { ...r.financeiro }
    };
    
    // 2. Preencher os inputs na tela
    const selectCli = document.getElementById('v2-select-cliente');
    if (selectCli) {
        const clienteObj = clientesDisponiveis.find(c => c.id === r.clienteId)
            || clientesDisponiveis.find(c => String(c.nome || '').toUpperCase().trim() === String(r.cliente || '').toUpperCase().trim());
        selectCli.value = clienteObj ? clienteObj.id : '';
        if (clienteObj) romaneioAtual.clienteId = clienteObj.id;
    }
    
    if (document.getElementById('v2-cliente')) document.getElementById('v2-cliente').value = r.cliente;
    if (document.getElementById('v2-data-carreg')) document.getElementById('v2-data-carreg').value = r.logistica?.dataCarregamento || '';
    if (document.getElementById('v2-data-descarreg')) document.getElementById('v2-data-descarreg').value = r.logistica?.dataDescarregamento || '';
    if (document.getElementById('v2-numero-ordem')) document.getElementById('v2-numero-ordem').value = r.numero || r.numeroCarga || '';
    
    const selectTransp = document.getElementById('v2-select-transporte');
    if (selectTransp) {
        const transpObj = transportadorasDisponiveis.find(t => t.nome === r.logistica?.responsavelFrete);
        selectTransp.value = transpObj ? transpObj.id : '';
    }
    
    if (document.getElementById('v2-motorista')) document.getElementById('v2-motorista').value = r.logistica?.motorista || '';
    if (document.getElementById('v2-caminhao')) document.getElementById('v2-caminhao').value = r.logistica?.caminhao || '';
    if (document.getElementById('v2-placa')) document.getElementById('v2-placa').value = r.logistica?.placa || '';
    
    if (document.getElementById('v2-valor-frete')) document.getElementById('v2-valor-frete').value = window.formatCurrencyValue(r.logistica?.valorFrete || 0);
    if (document.getElementById('v2-adicional-frete')) document.getElementById('v2-adicional-frete').value = window.formatCurrencyValue(r.logistica?.adicionalFrete || 0);
    if (document.getElementById('v2-adicional-madeira')) document.getElementById('v2-adicional-madeira').value = window.formatCurrencyValue(r.financeiro?.adicionalMadeira || 0);
    if (document.getElementById('v2-taxa-nf')) document.getElementById('v2-taxa-nf').value = r.financeiro?.taxaNF || 0;
    if (document.getElementById('v2-nf-sobre-frete')) document.getElementById('v2-nf-sobre-frete').checked = Boolean(r.financeiro?.nfSobreFrete);
    if (document.getElementById('v2-modelo-frete')) document.getElementById('v2-modelo-frete').value = normalizarModeloFrete(r.financeiro?.modeloFrete);
    
    if (document.getElementById('v2-obs-madeira')) document.getElementById('v2-obs-madeira').value = r.financeiro?.obsMadeira || '';
    if (document.getElementById('v2-obs-frete')) document.getElementById('v2-obs-frete').value = r.logistica?.obsFrete || '';
    if (document.getElementById('v2-obs-carga')) document.getElementById('v2-obs-carga').value = r.observacaoCarga || '';
    
    // 3. Forçar recálculo e renderização
    atualizarTotalGeral();
    renderizarTabelaPacotes();
    
    // 4. Mudar para a aba de Gerar Romaneio
    const linkRomaneio = document.querySelector('.sidebar nav ul li a[data-target="view-romaneio-v2"]');
    if (linkRomaneio) {
        linkRomaneio.click();
    }
    
    alert(`Carga ${r.numero || r.numeroCarga} carregada no editor. Edite o necessário e clique em "SALVAR ALTERAÇÕES". Para desistir, use o botão X ao lado das ações.`);
};

window.cancelarEdicaoRomaneioV2 = function() {
    if (!romaneioAtual.idFirebase) return;
    if (!confirm('Cancelar a edição desta carga? As alterações não salvas serão descartadas e o romaneio original permanecerá intacto.')) return;

    const hoje = new Date();
    const amanha = new Date(hoje);
    amanha.setDate(hoje.getDate() + 1);
    romaneioAtual = {
        numero: 0,
        clienteId: '',
        cliente: '',
        formaPagamento: '',
        prazoPagamento: '',
        prazoPrimeiroVencimentoDias: 0,
        quantidadeParcelas: 1,
        intervaloParcelasDias: 30,
        observacaoCliente: '',
        logistica: {
            dataCarregamento: hoje.toISOString().split('T')[0],
            dataDescarregamento: amanha.toISOString().split('T')[0],
            motorista: '', caminhao: '', placa: '', responsavelFrete: '', valorFrete: 0,
            adicionalFrete: 0, obsFrete: ''
        },
        pacotes: [],
        financeiro: { taxaNF: 0, totalGeral: 0, adicionalMadeira: 0, baseNF: 'INTEIRA', nfSobreFrete: false, modeloFrete: 'A_PARTE', obsMadeira: '' }
    };
    pacoteEditandoId = null;

    const valores = {
        'v2-select-cliente': '', 'v2-cliente': '', 'v2-numero-ordem': '0',
        'v2-select-transporte': '', 'v2-motorista': '', 'v2-caminhao': '', 'v2-placa': '',
        'v2-valor-frete': window.formatCurrencyValue(0), 'v2-adicional-frete': window.formatCurrencyValue(0),
        'v2-adicional-madeira': window.formatCurrencyValue(0), 'v2-taxa-nf': '0',
        'v2-obs-madeira': '', 'v2-obs-frete': '', 'v2-obs-carga': ''
    };
    Object.entries(valores).forEach(([id, valor]) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = valor;
    });
    if (document.getElementById('v2-nf-sobre-frete')) document.getElementById('v2-nf-sobre-frete').checked = false;
    if (document.getElementById('v2-modelo-frete')) document.getElementById('v2-modelo-frete').value = 'A_PARTE';
    const dataCarregamento = document.getElementById('v2-data-carreg');
    const dataDescarregamento = document.getElementById('v2-data-descarreg');
    if (dataCarregamento) dataCarregamento.value = romaneioAtual.logistica.dataCarregamento;
    if (dataDescarregamento) dataDescarregamento.value = romaneioAtual.logistica.dataDescarregamento;
    const infoBox = document.getElementById('v2-info-cliente-box');
    if (infoBox) infoBox.style.display = 'none';

    limparCamposPacote();
    renderizarTabelaPacotes();
    atualizarTotalGeral();
    carregarPatioParaRomaneio();
};

window.finalizarRomaneioV2 = async () => {
    const cliente = document.getElementById('v2-cliente').value.toUpperCase().trim();
    if (!cliente || romaneioAtual.pacotes.length === 0) { alert("Dados incompletos."); return; }
    const clienteIdSelecionado = document.getElementById('v2-select-cliente')?.value || '';
    const clienteObjCobranca = clientesDisponiveis.find(c => c.id === clienteIdSelecionado)
        || clientesDisponiveis.find(c => String(c.nome || '').toUpperCase().trim() === cliente)
        || {};
    romaneioAtual.clienteId = clienteIdSelecionado || romaneioAtual.clienteId || '';
    romaneioAtual.cliente = cliente;
    romaneioAtual.clienteEmail = clienteObjCobranca.email || '';
    romaneioAtual.clienteContato = clienteObjCobranca.contato || clienteObjCobranca.telefone || clienteObjCobranca.whatsapp || '';
    
    // Atualizar dados de logística e observações redundantes em maiúsculo
    romaneioAtual.logistica.dataCarregamento = document.getElementById('v2-data-carreg')?.value || '';
    romaneioAtual.logistica.dataDescarregamento = document.getElementById('v2-data-descarreg')?.value || '';
    romaneioAtual.logistica.motorista = (document.getElementById('v2-motorista')?.value || '').toUpperCase().trim();
    romaneioAtual.logistica.caminhao = (document.getElementById('v2-caminhao')?.value || '').toUpperCase().trim();
    romaneioAtual.logistica.placa = (document.getElementById('v2-placa')?.value || '').toUpperCase().trim();
    romaneioAtual.logistica.obsFrete = (document.getElementById('v2-obs-frete')?.value || '').toUpperCase().trim();
    romaneioAtual.financeiro.obsMadeira = (document.getElementById('v2-obs-madeira')?.value || '').toUpperCase().trim();
    romaneioAtual.observacaoCarga = (document.getElementById('v2-obs-carga')?.value || '').toUpperCase().trim();
    
    const btn = document.querySelector('button[onclick="finalizarRomaneioV2()"]');
    if (btn) {
        btn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Salvando...';
        btn.disabled = true;
    }

    let etapaSalvamento = 'validacao inicial';
    try {
        if (romaneioAtual.idFirebase) {
            // --- Edição de Carga Existente ---
            const docRef = doc(db, "romaneios", romaneioAtual.idFirebase);
            
            // 1. Estornar Estoque dos Pacotes da Carga antiga
            etapaSalvamento = 'leitura do romaneio original';
            const docSnap = await getDoc(docRef);
            if (docSnap.exists()) {
                const antigo = docSnap.data();
                const vinculoPatioAlterado = assinaturaVinculoPatio(romaneioAtual.pacotes) !== assinaturaVinculoPatio(antigo.pacotes || []);
                if (vinculoPatioAlterado) {
                    etapaSalvamento = 'validacao do saldo do patio';
                    await validarSaldoPatioRomaneio(romaneioAtual.pacotes, antigo.pacotes || []);
                }
                if (antigo.pacotes) {
                    if (vinculoPatioAlterado) {
                        etapaSalvamento = 'estorno dos pacotes antigos';
                        await ajustarPacotesPatioRomaneio(antigo.pacotes, 1, { numero: romaneioAtual.numero, cliente: antigo.cliente || cliente });
                    }
                    for (const p of antigo.pacotes) {
                        if (p.produtoId) {
                            etapaSalvamento = 'estorno do estoque antigo';
                            const pecasAntigas = (p.pecasPorPacote || 0) * (p.qtdPacotes || 1);
                            await window.FS.ajustarQuantidadeProduto(p.produtoId, pecasAntigas);
                        }
                    }
                }
            }
            
            // 2. Debitar Estoque dos Novos Pacotes
            for (const p of romaneioAtual.pacotes) {
                if (p.produtoId) {
                    etapaSalvamento = 'baixa do novo estoque';
                    const pecasNovas = (p.pecasPorPacote || 0) * (p.qtdPacotes || 1);
                    await window.FS.ajustarQuantidadeProduto(p.produtoId, -pecasNovas);
                }
            }
            if (assinaturaVinculoPatio(romaneioAtual.pacotes) !== assinaturaVinculoPatio(docSnap.exists() ? (docSnap.data().pacotes || []) : [])) {
                etapaSalvamento = 'baixa dos pacotes no patio';
                await ajustarPacotesPatioRomaneio(romaneioAtual.pacotes, -1, { numero: romaneioAtual.numero, cliente });
            }
            
            // 3. Atualizar o Firestore
            const dadosNovos = { ...romaneioAtual };
            delete dadosNovos.idFirebase; // Remover ID local antes de salvar
            
            etapaSalvamento = 'atualizacao do romaneio no banco';
            await window.FS.updateDoc('romaneios', romaneioAtual.idFirebase, {
                ...dadosNovos,
                cliente,
                dataEdicao: new Date().toISOString(),
                status: 'finalizado'
            });
            etapaSalvamento = 'atualizacao da cobranca';
            await window.ContasReceber?.salvarCobranca?.({
                origem: 'romaneio',
                origemId: romaneioAtual.idFirebase,
                codigo: romaneioAtual.numero,
                clienteId: clienteIdSelecionado,
                cliente,
                produto: 'Madeira serrada',
                data: romaneioAtual.logistica.dataCarregamento || romaneioAtual.logistica.dataDescarregamento || '',
                valor: romaneioAtual.financeiro.totalGeral,
                formaPagamento: romaneioAtual.formaPagamento || clienteObjCobranca.formaPagamento || '',
                prazoPagamento: romaneioAtual.prazoPagamento || clienteObjCobranca.prazoPagamento || '',
                prazoPrimeiroVencimentoDias: Number(romaneioAtual.prazoPrimeiroVencimentoDias ?? clienteObjCobranca.prazoPrimeiroVencimentoDias ?? 0),
                quantidadeParcelas: Number(romaneioAtual.quantidadeParcelas || clienteObjCobranca.quantidadeParcelas || 1),
                intervaloParcelasDias: Number(romaneioAtual.intervaloParcelasDias || clienteObjCobranca.intervaloParcelasDias || 30),
                whatsapp: clienteObjCobranca.contato || clienteObjCobranca.telefone || clienteObjCobranca.whatsapp || ''
            });
            
            alert(`Carga ${romaneioAtual.numero} atualizada com sucesso no Firebase!`);
        } else {
            // --- Criação de Carga Nova ---
            etapaSalvamento = 'validacao do saldo do patio';
            await validarSaldoPatioRomaneio(romaneioAtual.pacotes);
            etapaSalvamento = 'gravacao do romaneio no banco';
            const novoRomaneioId = await window.FS.addDoc('romaneios', {
                ...romaneioAtual,
                cliente,
                dataCriacao: new Date().toISOString(),
                status: 'finalizado'
            });
            etapaSalvamento = 'criacao da cobranca';
            await window.ContasReceber?.salvarCobranca?.({
                origem: 'romaneio',
                origemId: novoRomaneioId,
                codigo: romaneioAtual.numero,
                clienteId: clienteIdSelecionado,
                cliente,
                produto: 'Madeira serrada',
                data: romaneioAtual.logistica.dataCarregamento || romaneioAtual.logistica.dataDescarregamento || '',
                valor: romaneioAtual.financeiro.totalGeral,
                formaPagamento: romaneioAtual.formaPagamento || clienteObjCobranca.formaPagamento || '',
                prazoPagamento: romaneioAtual.prazoPagamento || clienteObjCobranca.prazoPagamento || '',
                prazoPrimeiroVencimentoDias: Number(romaneioAtual.prazoPrimeiroVencimentoDias ?? clienteObjCobranca.prazoPrimeiroVencimentoDias ?? 0),
                quantidadeParcelas: Number(romaneioAtual.quantidadeParcelas || clienteObjCobranca.quantidadeParcelas || 1),
                intervaloParcelasDias: Number(romaneioAtual.intervaloParcelasDias || clienteObjCobranca.intervaloParcelasDias || 30),
                whatsapp: clienteObjCobranca.contato || clienteObjCobranca.telefone || clienteObjCobranca.whatsapp || ''
            });
            
            for (const p of romaneioAtual.pacotes) {
                if (p.produtoId) {
                    etapaSalvamento = 'baixa do estoque';
                    const totalPecasVendidas = (p.pecasPorPacote || 0) * (p.qtdPacotes || 1);
                    await window.FS.ajustarQuantidadeProduto(p.produtoId, -totalPecasVendidas);
                }
            }
            etapaSalvamento = 'baixa dos pacotes no patio';
            await ajustarPacotesPatioRomaneio(romaneioAtual.pacotes, -1, { numero: romaneioAtual.numero, cliente });
            alert(`Romaneio ${romaneioAtual.numero} salvo com sucesso no Firebase!`);
        }
        
        // Resetar o estado sem idFirebase
        romaneioAtual.idFirebase = null;
        romaneioAtual.pacotes = [];
        romaneioAtual.montagem3d = null;
        romaneioAtual.numero = `ROM-${Date.now().toString().slice(-6)}`;
        if (document.getElementById('v2-numero-ordem')) document.getElementById('v2-numero-ordem').value = romaneioAtual.numero;
        
        atualizarTotalGeral();
        renderizarTabelaPacotes();
        limparCamposPacote();
        carregarPatioParaRomaneio();
        
        // Resetar visual do botão na aba gerar
        const btnFinalizar = document.querySelector('button[onclick="finalizarRomaneioV2()"]');
        if (btnFinalizar) {
            btnFinalizar.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> FINALIZAR CARGA';
            btnFinalizar.style.background = '#00ff88';
            btnFinalizar.style.color = 'black';
        }
        
        document.dispatchEvent(new Event('historicoUpdated'));
        
    } catch (e) { 
        console.error(`Erro ao salvar romaneio na etapa: ${etapaSalvamento}`, e);
        const mensagem = String(e?.message || e?.code || 'Falha desconhecida').replace(/^Firebase:\s*/i, '').trim();
        alert(`Não foi possível salvar o romaneio.\n\nEtapa: ${etapaSalvamento}\nMotivo: ${mensagem}`);
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = '<i class="fa-solid fa-cloud-arrow-up"></i> FINALIZAR CARGA';
        }
    }
};

window.verPreviaRomaneioV2 = () => {
    if (romaneioAtual.pacotes.length === 0) {
        alert("Adicione pelo menos um pacote para ver a prévia.");
        return;
    }

    const modal = document.getElementById('modalDetalhesRomaneio');
    const conteudo = document.getElementById('conteudoDetalhesRomaneio');
    
    if (!modal || !conteudo) return;

    modal.style.display = 'flex';
    document.body.classList.add('modal-open');
    
    // Gerar HTML da prévia
    const clienteId = document.getElementById('v2-select-cliente').value;
    const clienteObj = clientesDisponiveis.find(c => c.id === clienteId) || {};
    const cnpj = clienteObj.cnpj || clienteObj.cpf || '-';
    const cidade = clienteObj.cidade || '-';

    const r = {
        ...romaneioAtual,
        cliente: (document.getElementById('v2-cliente').value || 'Cliente Não Selecionado').toUpperCase().trim(),
        logistica: {
            ...romaneioAtual.logistica,
            dataCarregamento: document.getElementById('v2-data-carreg').value,
            dataDescarregamento: document.getElementById('v2-data-descarreg')?.value || '',
            motorista: (document.getElementById('v2-motorista').value || '').toUpperCase().trim(),
            caminhao: (document.getElementById('v2-caminhao').value || '').toUpperCase().trim(),
            placa: (document.getElementById('v2-placa').value || '').toUpperCase().trim(),
            obsFrete: (document.getElementById('v2-obs-frete')?.value || '').toUpperCase().trim()
        },
        financeiro: {
            ...romaneioAtual.financeiro,
            obsMadeira: (document.getElementById('v2-obs-madeira')?.value || '').toUpperCase().trim()
        },
        observacaoCarga: (document.getElementById('v2-obs-carga')?.value || '').toUpperCase().trim()
    };

    let pacotesHtml = `
        <table class="package-table" style="margin-top:20px; color: black;">
            <thead>
                <tr>
                    <th>Classe</th>
                    <th>Madeira</th>
                    <th>Pcts</th>
                    <th>Config</th>
                    <th>Pçs/Pct</th>
                    <th>Total Pçs</th>
                    <th>m³ Venda</th>
                    <th>V. Unit.</th>
                    <th>Valor Total</th>
                </tr>
            </thead>
            <tbody>
                ${r.pacotes.map(p => `
                    <tr>
                        <td><strong>${p.qualidade}</strong></td>
                        <td>${p.produtoNome}<br><small>${medidaRealPacoteRomaneio(p)}${pacoteCubadoDiferenteRomaneio(p) ? `<br><b style="color:#d97706;">Cubado como ${medidaVendaPacoteRomaneio(p)}</b>` : ''}</small></td>
                        <td>${p.qtdPacotes}</td>
                        <td><small>${p.configPct}</small></td>
                        <td>${p.pecasPorPacote}</td>
                        <td><strong>${p.pecasPorPacote * p.qtdPacotes}</strong></td>
                        <td>${formatarM3Baixo(p.m3VendaTotal)}</td>
                        <td>R$ ${arredondarParaBaixo(p.valorTotalWood / (p.pecasPorPacote * p.qtdPacotes), 2).toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                        <td>R$ ${arredondarParaBaixo(p.valorTotalWood, 2).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    let totalPcts = 0;
    let totalPcs = 0;
    let totalM3Madeira = 0;
    let totalMadeira = 0;
    let totalM3Frete = 0;

    r.pacotes.forEach(p => { 
        totalPcts += p.qtdPacotes; 
        totalPcs += (p.pecasPorPacote * p.qtdPacotes); 
    });
    totalM3Madeira = resumirCubagensRomaneio(r.pacotes, 'venda').reduce((total, cubagem) => total + cubagem.m3, 0);
    totalM3Frete = resumirCubagensRomaneio(r.pacotes, 'frete').reduce((total, cubagem) => total + cubagem.m3, 0);
    totalMadeira = agruparFinanceiroPorClasse(r.pacotes).reduce((total, grupo) => total + grupo.valor, 0);

    const emitente = window.dadosSerrariaEmitente || {
        nome: "COMERCIO DE MADEIRAS VANMART LTDA",
        nomeFantasia: "SERRARIA VANMARTE",
        cnpj: "44.215.194/0001-18",
        ie: "ISENTO",
        contato: "15 996297072",
        email: "escritoriovanmarte@hotmail.com",
        cep: "18430-000",
        logradouro: "ESTRADA DO TAQUARI",
        numero: "267",
        cidade: "Ribeirão Branco / SP"
    };

    const taxa = r.financeiro.taxaNF || 0;
    const totalMadeiraComAjuste = arredondarParaBaixo(totalMadeira + (r.financeiro.adicionalMadeira || 0), 2);
    const freteBruto = arredondarParaBaixo(totalM3Frete * (r.logistica.valorFrete || 0), 2);
    const freteFinal = arredondarParaBaixo(freteBruto + (r.logistica.adicionalFrete || 0), 2);
    const modeloFreteDoc = normalizarModeloFrete(r.financeiro?.modeloFrete);
    const calcDoc = calcularModeloFrete({ madeira: totalMadeiraComAjuste, frete: freteFinal, m3Venda: totalM3Madeira, taxa, fatorBase: obterConfigBaseNFRomaneio(r.financeiro?.baseNF).fator, modelo: modeloFreteDoc, notaSobreFrete: r.financeiro?.nfSobreFrete });
    const baseNF = calcDoc.baseNF;
    const baseNFDescricao = descricaoBaseNFRomaneio(r.financeiro?.baseNF) + (r.financeiro?.nfSobreFrete || modeloFreteDoc === 'EMBUTIDO' ? ' sobre madeira + frete' : '');
    const imposto = calcDoc.nota;
    const subtotalLiquido = calcDoc.totalCliente;

    conteudo.innerHTML = `
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; border-bottom: 2px solid black; padding-bottom: 10px;">
            <div>
                <!-- O usuário enviará a logo, que deve ser salva na raiz como logo.png ou logo.jpg e referenciada aqui -->
                <img src="logo.png" alt="${(emitente.nomeFantasia || 'VANMARTE').toUpperCase()} - Madeiras serradas para embalagens" style="max-height: 80px; max-width: 250px; display: block;" onerror="this.style.display='none'">
            </div>
            <div style="text-align:right; color: black;">
                <h1 style="margin:0; font-size: 1.5rem; text-transform: uppercase;">ROMANEIO DE CARGA</h1>
                <h2 style="margin:5px 0 0 0; font-size: 1.2rem; color: #444;">Nº ${r.numero}</h2>
            </div>
        </div>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; border-bottom: 1px dashed #ccc; padding-bottom: 20px; color: black;">
            <div>
                <p style="margin-bottom: 8px; font-weight: bold; font-size: 1rem; text-transform: uppercase;">Dados do Comprador</p>
                <p><strong>Cliente:</strong> ${r.cliente}</p>
                <p><strong>CNPJ/CPF:</strong> ${cnpj}</p>
                <p><strong>Localização:</strong> ${cidade}</p>
                ${r.formaPagamento ? `<p><strong>Pagamento:</strong> ${r.formaPagamento} ${r.prazoPagamento ? `(${r.prazoPagamento})` : ''}</p>` : ''}
                ${r.observacaoCliente ? `<p><strong>Obs Cliente:</strong> ${r.observacaoCliente}</p>` : ''}
            </div>
            <div>
                <p style="margin-bottom: 8px; font-weight: bold; font-size: 1rem; text-transform: uppercase;">Dados Logísticos</p>
                <p><strong>Data Carreg.:</strong> ${r.logistica.dataCarregamento}</p>
                <p><strong>Motorista:</strong> ${r.logistica.motorista || '-'}</p>
                <p><strong>Caminhão / Placa:</strong> ${r.logistica.caminhao || '-'} / ${r.logistica.placa || '-'}</p>
            </div>
        </div>
        ${pacotesHtml}
        
        <div style="margin-top: 20px; display: grid; grid-template-columns: 1fr 1.2fr; gap: 20px; color: black; page-break-inside: avoid;">
            <!-- M3 e Resumo de Carga -->
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border: 1px solid #ccc; display: flex; flex-direction: column; justify-content: center;">
                <p style="margin: 0; font-size: 1rem;"><strong>Total de Pacotes:</strong> ${totalPcts} pcts</p>
                <p style="margin: 5px 0; font-size: 1rem;"><strong>Total de Peças:</strong> ${totalPcs} pçs</p>
                <p style="margin: 10px 0 0 0; font-size: 1.4rem; font-weight: 900; color: #111; text-transform: uppercase; border-top: 1px solid #ccc; padding-top: 10px;">
                    M³ TOTAL: <span style="float:right;">${formatarM3Baixo(totalM3Madeira)} m³</span>
                </p>
            </div>

            <!-- Detalhamento Financeiro -->
            <div style="background: #f8f9fa; padding: 15px; border-radius: 8px; border: 1px solid #ccc; text-align: right;">
                <p style="margin: 0 0 5px 0; font-size: 1rem;">Soma dos Produtos: <span style="font-weight: 500;">R$ ${totalMadeira.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span></p>
                ${r.financeiro.adicionalMadeira ? `<p style="margin: 0 0 5px 0; font-size: 0.9rem;">Ajuste Madeira: R$ ${r.financeiro.adicionalMadeira.toLocaleString('pt-BR', {minimumFractionDigits: 2})} ${r.financeiro.obsMadeira ? `(${r.financeiro.obsMadeira})` : ''}</p>` : ''}
                <p style="margin: 0 0 5px 0; font-size: 0.9rem;">Impostos / Taxa NF (${taxa}%): <span style="color: #555;">+ R$ ${imposto.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</span></p>
                ${baseNFDescricao !== 'nota inteira' ? `<p style="margin: 0 0 5px 0; font-size: 0.9rem;">Base considerada para a NF (${baseNFDescricao}): R$ ${baseNF.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>` : ''}
                <p style="margin: 10px 0 5px 0; font-size: 1.1rem; font-weight: bold; border-top: 1px solid #ccc; padding-top: 5px;">Subtotal Líquido: R$ ${subtotalLiquido.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
                
                <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed #ccc; font-size: 0.9rem;">
                    <p style="margin: 0 0 5px 0;">Estimativa Frete Base: ${formatarM3Baixo(totalM3Frete)} m³ × R$ ${r.logistica.valorFrete}/m³ = R$ ${freteBruto.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
                    ${r.logistica.adicionalFrete ? `<p style="margin: 0 0 5px 0;">Ajuste Frete: R$ ${r.logistica.adicionalFrete.toLocaleString('pt-BR', {minimumFractionDigits: 2})} ${r.logistica.obsFrete ? `(${r.logistica.obsFrete})` : ''}</p>` : ''}
                    <p style="margin: 5px 0 0 0; font-weight: bold; font-size: 1.1rem; color: #111;">Custo Total Frete: R$ ${freteFinal.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
                    <p style="margin: 5px 0 0 0;">Modelo do frete: <b>${modeloFreteDoc === 'A_PARTE' ? 'à parte (cliente paga a transportadora)' : modeloFreteDoc === 'EMBUTIDO' ? `embutido no preço${calcDoc.precoPostoM3 ? ` (posto R$ ${Number(calcDoc.precoPostoM3).toLocaleString('pt-BR', {minimumFractionDigits: 2})}/m³)` : ''}` : 'cobrado no romaneio'}</b></p>
                </div>

                <p style="font-size: 1.4rem; font-weight: 900; margin: 15px 0 0 0; border-top: 2px solid #333; padding-top: 10px;">
                    TOTAL DA CARGA: R$ ${r.financeiro.totalGeral.toLocaleString('pt-BR', {minimumFractionDigits: 2})}
                </p>
            </div>
        </div>

        ${r.observacaoCarga ? `
        <div style="margin-top: 20px; padding: 15px; border: 1px solid #ccc; border-radius: 8px; background: #fff; color: black; page-break-inside: avoid;">
            <p style="margin: 0; font-weight: bold; font-size: 1rem; text-transform: uppercase; border-bottom: 1px solid #eee; padding-bottom: 5px; margin-bottom: 10px;">Observações da Carga</p>
            <p style="margin: 0; font-size: 0.95rem; white-space: pre-wrap;">${r.observacaoCarga}</p>
        </div>` : ''}
        <div class="show-on-print" style="margin-top: 50px; display: grid; grid-template-columns: 1fr 1fr; gap: 50px;">
            <div style="border-top: 1px solid black; text-align:center; padding-top: 5px; color: black;">Assinatura do Motorista</div>
            <div style="border-top: 1px solid black; text-align:center; padding-top: 5px; color: black;">Assinatura do Recebedor</div>
        </div>
        <div class="show-on-print" style="text-align: center; margin-top: 40px; font-size: 0.65rem; color: #777;">
            Desenvolvido por: Orquestra.cs - sistema industrial personalizado
        </div>
    `;
    definirDocumentoRomaneioAtual(r, clienteObj);
    conteudo.innerHTML = gerarHtmlDocumentoRomaneio(window.romaneioDocumentoAtual);
};

window.fecharModalDetalhes = () => {
    document.getElementById('modalDetalhesRomaneio').style.display = 'none';
    document.body.classList.remove('modal-open');
};

function limparCamposPacote() {
    ['v2-altura', 'v2-camada', 'v2-amarras', 'v2-quantidade', 'v2-qtd-pacotes', 'v2-preco-m3-item', 'v2-qualidade', 'v2-espessura', 'v2-largura', 'v2-comprimento', 'v2-comprimento-real'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = (id === 'v2-qtd-pacotes' ? 1 : '');
    });
    const selectProd = document.getElementById('v2-select-produto');
    if (selectProd) selectProd.value = '';
    const selectPatio = document.getElementById('v2-select-patio');
    if (selectPatio) selectPatio.value = '';
    const qtdPacotes = document.getElementById('v2-qtd-pacotes');
    if (qtdPacotes) qtdPacotes.removeAttribute('max');
    const saldoPatio = document.getElementById('v2-saldo-patio');
    if (saldoPatio) {
        saldoPatio.style.display = 'none';
        saldoPatio.textContent = '';
    }
    renderizarListaVisualPatioRomaneio();
    const grupoManual = document.getElementById('grupoV2MadeiraManual');
    if (grupoManual) grupoManual.style.display = 'none';
    const inputManual = document.getElementById('v2-produto-manual');
    if (inputManual) inputManual.value = '';
    const classeOutro = document.getElementById('v2-classe-outro');
    if (classeOutro) classeOutro.value = '';
    atualizarVisualClasseRomaneio();
    // Resetar preview de volume
    const elUnit = document.getElementById('v2-volume-unit');
    const elTotal = document.getElementById('v2-volume-total');
    if (elUnit) elUnit.textContent = '0,000 m³';
    if (elTotal) elTotal.textContent = '0,000 m³';
}

// CHAMADA IMEDIATA
prepararInterface();
