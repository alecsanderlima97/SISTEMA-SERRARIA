import { db, auth, collection, addDoc, getDocs, doc, deleteDoc, updateDoc, onSnapshot } from './firebase-init.js';

// ---- MÓDULO: ENTRADA DE MADEIRA E EMPREITEIROS ----

const formEmpreiteiro = document.getElementById('formEmpreiteiro');
const listaEmpreiteiros = document.getElementById('listaEmpreiteiros');
const selectEmpreiteiro = document.getElementById('entEmpreiteiro');

let empreiteirosAtuais = [];
let empreiteiroEditandoId = null;
let matosEmpreiteiroEditando = [];
let ordenarEmpreiteirosAZ = false;
let transportesEntradaAtuais = [];
let aplicandoTransporteEntrada = false;

async function carregarTransportesEntrada(valorSelecionado = '') {
    const select = document.getElementById('entCaminhao');
    if (!select) return;

    try {
        const frotaNuvem = await getDocs(collection(db, 'frotas'));
        let frotaLocal = [];
        try {
            frotaLocal = JSON.parse(localStorage.getItem('orquestra_frota') || '[]');
        } catch {
            frotaLocal = [];
        }

        transportesEntradaAtuais = [];
        select.innerHTML = '<option value="">Selecionar caminhão cadastrado...</option>';

        const grupoProprios = document.createElement('optgroup');
        grupoProprios.label = 'Veículos próprios — Controle de Frota';

        const adicionarOpcao = (transporte, grupo) => {
            if (!window.OrquestraCaminhoes?.ehCaminhao(transporte)) return;
            transportesEntradaAtuais.push(transporte);
            const option = document.createElement('option');
            option.value = transporte.chave;
            option.textContent = [
                transporte.caminhao,
                transporte.placa,
                transporte.motorista ? `Motorista: ${transporte.motorista}` : ''
            ].filter(Boolean).join(' | ');
            grupo.appendChild(option);
        };

        const frotaRegistros = [
            ...(frotaNuvem?.docs || []).map(registro => ({ id: registro.id, ...registro.data() })),
            ...frotaLocal
        ];
        const frotaPorPlaca = new Map();
        frotaRegistros.forEach(item => {
            const placa = String(item.placa || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
            if (placa && !frotaPorPlaca.has(placa)) frotaPorPlaca.set(placa, item);
        });
        frotaPorPlaca.forEach(item => adicionarOpcao({
            ...item,
            nome: 'FROTA PRÓPRIA',
            caminhao: item.modelo || item.caminhao || '',
            origem: 'PROPRIO',
            chave: `FROTA:${item.id}`
        }, grupoProprios));

        if (grupoProprios.children.length) select.appendChild(grupoProprios);

        const manualOption = document.createElement('option');
        manualOption.value = '__MANUAL__';
        manualOption.textContent = 'Outro caminhão / informar manualmente';
        select.appendChild(manualOption);

        if (valorSelecionado) {
            const encontrado = transportesEntradaAtuais.find(item =>
                item.chave === valorSelecionado || item.id === valorSelecionado
            );
            if (encontrado) select.value = encontrado.chave;
        }
        window.orquestraCaminhoesEntrada = () => transportesEntradaAtuais.map(item => ({ ...item }));
        document.dispatchEvent(new Event('caminhoesEntradaUpdated'));
    } catch (error) {
        console.error('Erro ao carregar frota própria para a entrada:', error);
        select.innerHTML = '<option value="">Não foi possível carregar os caminhões da frota</option><option value="__MANUAL__">Outro caminhão / informar manualmente</option>';
    }
}

function preencherTransporteEntrada(transporte) {
    aplicandoTransporteEntrada = true;
    const select = document.getElementById('entCaminhao');
    const motorista = document.getElementById('entMotorista');
    const caminhaoManual = document.getElementById('entCaminhaoManual');
    const placa = document.getElementById('entPlaca');
    const medidas = window.OrquestraCaminhoes?.medidas(transporte || {}) || {};

    if (transporte) {
        if (select) select.value = transporte.chave || '';
        if (caminhaoManual) {
            caminhaoManual.value = '';
            caminhaoManual.style.display = 'none';
        }
        if (motorista) motorista.value = transporte.motorista || '';
        if (placa) placa.value = transporte.placa || '';
        preencherMedidasCaminhaoEntrada(medidas);
    } else {
        if (select) select.value = '__MANUAL__';
        if (caminhaoManual) caminhaoManual.style.display = 'block';
    }
    aplicandoTransporteEntrada = false;
}

function preencherMedidasCaminhaoEntrada(medidas = {}) {
    const definir = (id, valor) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = Number(valor || 0) > 0 ? formatDecimalValue(Number(valor)) : '';
    };
    definir('entComp', medidas.comp);
    definir('entLarg', medidas.larg);
    ['entAltEsq1', 'entAltEsq2', 'entAltEsq3', 'entAltEsq4', 'entAltDir1', 'entAltDir2', 'entAltDir3', 'entAltDir4']
        .forEach(id => definir(id, medidas.alt));
}

function obterCaminhaoEntradaSelecionado() {
    const select = document.getElementById('entCaminhao');
    return transportesEntradaAtuais.find(item => item.chave === select?.value) || null;
}

function obterModeloCaminhaoEntrada() {
    const selecionado = obterCaminhaoEntradaSelecionado();
    if (selecionado) return selecionado.caminhao || selecionado.modelo || '';
    return document.getElementById('entCaminhaoManual')?.value || '';
}

async function comprimirFotoRomaneioEntrada(file) {
    if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) {
        if (!window.pdfjsLib) throw new Error('Leitor de PDF não carregou. Atualize a página.');
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdfjs/pdf.worker.min.js';
        const bytes = await file.arrayBuffer();
        const pdf = await window.pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
        const page = await pdf.getPage(1);
        const viewport = page.getViewport({ scale: 1.6 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width); canvas.height = Math.floor(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        return canvas.toDataURL('image/jpeg', .86);
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Não foi possível abrir a imagem.'));
        reader.onload = () => {
            const image = new Image();
            image.onerror = () => reject(new Error('O arquivo não é uma imagem válida.'));
            image.onload = () => {
                const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
                const canvas = document.createElement('canvas');
                canvas.width = Math.round(image.width * scale);
                canvas.height = Math.round(image.height * scale);
                canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL('image/jpeg', 0.86));
            };
            image.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

async function lerFotoRomaneioEntrada(file) {
    try {
        const imagem = await comprimirFotoRomaneioEntrada(file);
        const idToken = await auth.currentUser?.getIdToken();
        if (!idToken) throw new Error('Sessão expirada. Entre novamente no sistema.');
        const response = await fetch('/api/entrada-romaneio-foto', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ imagem, idToken })
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || 'Não foi possível ler a foto.');
        const dados = result.dados || {};
        const truckName = String(dados.caminhao || '').toUpperCase();
        const matches = transportesEntradaAtuais.filter(item => /CONSTELLATION|CONST/i.test(String(item.caminhao || item.modelo || '')) && (!truckName || /CONST/i.test(truckName)));
        const missing = [];
        const valores = {
            entRomaneio: dados.romaneioNum || '', entData: dados.data || '', entMotorista: dados.motorista || '',
            entMato: dados.mato || '', entComp: dados.comprimentoM ?? '', entLarg: dados.larguraM ?? ''
        };
        (dados.alturasEsquerda || []).slice(0, 4).forEach((v, i) => { valores[`entAltEsq${i + 1}`] = v ?? ''; });
        (dados.alturasDireita || []).slice(0, 4).forEach((v, i) => { valores[`entAltDir${i + 1}`] = v ?? ''; });
        const linhasResumo = [
            `Romaneio: ${valores.entRomaneio || 'não lido'}`, `Data: ${valores.entData || 'não lida'}`,
            `Fornecedor: ${dados.fornecedor || 'não lido'}`, `Motorista: ${valores.entMotorista || 'não lido'}`,
            `Madeira: ${dados.madeira || 'não lida'}`, `Caminhão: Constellation`,
            `Placa: ${matches.length === 1 ? matches[0].placa : matches.length > 1 ? 'escolher na frota' : 'não encontrado na frota'}`,
            `Comprimento/largura: ${valores.entComp || '?'} m / ${valores.entLarg || '?'} m`,
            `Alturas E: ${(dados.alturasEsquerda || []).filter(v => v != null).join(', ') || 'não lidas'}`,
            `Alturas D: ${(dados.alturasDireita || []).filter(v => v != null).join(', ') || 'não lidas'}`,
            `Dúvidas da leitura: ${(dados.duvidas || []).join(', ') || 'nenhuma sinalizada'}`
        ];
        if (!window.confirm(`Confira a leitura antes de preencher o formulário:\n\n${linhasResumo.join('\n')}\n\nOK = aplicar para revisão. Cancelar = descartar leitura.`)) return;
        Object.entries(valores).forEach(([id, value]) => { if (value !== '' && value != null) document.getElementById(id).value = value; else missing.push(id); });
        if (dados.madeira) {
            const produto = document.getElementById('entProdutoCarga');
            const option = [...produto.options].find(o => o.value.includes(String(dados.madeira).toUpperCase()));
            if (option) produto.value = option.value;
        } else missing.push('Tipo de madeira');
        if (matches.length === 1) {
            document.getElementById('entCaminhao').value = matches[0].chave;
            preencherTransporteEntrada(matches[0]);
        } else if (matches.length > 1) missing.push('Escolher qual Constellation');
        else missing.push('Caminhão/placa: Constellation não localizado na frota');
        calcularVolumeAtual();
        alert(`Pré-preenchimento aplicado. Revise os campos antes de salvar.\n\n${missing.length ? `Confira ou complete:\n- ${[...new Set(missing)].join('\n- ')}` : 'Os campos identificados foram preenchidos; confira os valores e confirme no formulário.'}`);
    } catch (error) {
        alert(error.message || 'Falha na leitura do romaneio.');
    }
}

function localizarTransporteEntrada(entrada) {
    if (!entrada) return null;
    if (entrada.frotaId) {
        const porFrotaId = transportesEntradaAtuais.find(item => item.id === entrada.frotaId && item.origem === 'PROPRIO');
        if (porFrotaId) return porFrotaId;
    }
    if (entrada.transportadoraId) {
        const porId = transportesEntradaAtuais.find(item =>
            item.id === entrada.transportadoraId
            && (!entrada.transportadoraOrigem || item.origem === entrada.transportadoraOrigem)
        );
        if (porId) return porId;
    }
    const normalizar = valor => String(valor || '').toUpperCase().trim();
    return transportesEntradaAtuais.find(item =>
        normalizar(item.placa) === normalizar(entrada.placa)
        && normalizar(item.caminhao) === normalizar(entrada.caminhao)
        && normalizar(item.motorista) === normalizar(entrada.motorista)
    ) || null;
}

function injetarEstiloEmpreiteiro() {
    if (document.getElementById('empreiteiro-layout-style')) return;
    const style = document.createElement('style');
    style.id = 'empreiteiro-layout-style';
    style.textContent = `
        #formEmpreiteiro.form-empreiteiro {
            grid-template-columns: repeat(2, minmax(0, 1fr));
            align-items: end;
            gap: 14px;
        }
        #formEmpreiteiro .emp-matos-group {
            grid-column: 1 / -1;
        }
        #formEmpreiteiro .emp-matos-row {
            display: grid;
            grid-template-columns: minmax(180px, 1.3fr) repeat(4, minmax(105px, 130px)) minmax(132px, auto);
            gap: 10px;
            align-items: stretch;
        }
        #formEmpreiteiro .emp-matos-labels {
            display: grid;
            grid-template-columns: minmax(180px, 1.3fr) repeat(4, minmax(105px, 130px)) minmax(132px, auto);
            gap: 10px;
            margin: 2px 0 6px;
            color: #a7b0c0;
            font-size: 0.72rem;
            font-weight: 800;
            text-transform: uppercase;
        }
        #formEmpreiteiro .emp-matos-row input,
        #formEmpreiteiro .emp-matos-row button {
            min-width: 0;
            height: 42px;
            margin-bottom: 0 !important;
        }
        #formEmpreiteiro #btnAdicionarMatoEmpreiteiro {
            width: 100%;
            padding: 0 14px;
            white-space: nowrap;
            justify-content: center;
        }
        .entrada-tarifa-info {
            display: block;
            margin-top: 7px;
            color: #64748b;
            font-size: .76rem;
            line-height: 1.35;
            font-weight: 700;
        }
        .entrada-tarifa-info[data-estado="ok"] { color: #047857; }
        .entrada-tarifa-info[data-estado="alerta"] { color: #b45309; }
        #empMatosLista span {
            max-width: 100%;
            overflow-wrap: anywhere;
        }
        #panelListaEmpreiteiros .table-container {
            max-width: 100%;
            overflow-x: hidden;
        }
        #panelListaEmpreiteiros table {
            width: 100%;
            table-layout: fixed;
        }
        #panelListaEmpreiteiros th:nth-child(1),
        #panelListaEmpreiteiros td:nth-child(1) { width: 18%; }
        #panelListaEmpreiteiros th:nth-child(2),
        #panelListaEmpreiteiros td:nth-child(2) { width: 13%; }
        #panelListaEmpreiteiros th:nth-child(3),
        #panelListaEmpreiteiros td:nth-child(3) { width: 39%; }
        #panelListaEmpreiteiros th:nth-child(4),
        #panelListaEmpreiteiros td:nth-child(4) { width: 11%; }
        #panelListaEmpreiteiros th:nth-child(5),
        #panelListaEmpreiteiros td:nth-child(5) { width: 11%; }
        #panelListaEmpreiteiros th:nth-child(6),
        #panelListaEmpreiteiros td:nth-child(6) { width: 8%; }
        #panelListaEmpreiteiros td {
            overflow-wrap: anywhere;
            vertical-align: top;
        }
        .empreiteiro-matos-wrap {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            max-width: 100%;
        }
        .empreiteiro-mato-chip {
            display: inline-flex;
            flex-direction: column;
            gap: 2px;
            max-width: 180px;
            padding: 5px 8px;
            border-radius: 8px;
            background: rgba(245, 158, 11, 0.1);
            border: 1px solid rgba(245, 158, 11, 0.22);
            color: #f8fafc;
            line-height: 1.2;
        }
        .empreiteiro-mato-chip strong {
            font-size: 0.76rem;
            overflow-wrap: anywhere;
        }
        .empreiteiro-mato-chip small {
            color: #facc15;
            font-weight: 800;
            white-space: nowrap;
        }
        #panelListaEmpreiteiros .empreiteiro-valores-cell {
            color: #047857;
            font-size: .74rem;
            line-height: 1.35;
            font-weight: 800;
            white-space: normal;
        }
        @media (max-width: 760px) {
            #formEmpreiteiro.form-empreiteiro,
            #formEmpreiteiro .emp-matos-row,
            #formEmpreiteiro .emp-matos-labels {
                grid-template-columns: 1fr;
            }
            #formEmpreiteiro .emp-matos-row {
                gap: 8px;
            }
            #formEmpreiteiro .emp-matos-labels span:not(:first-child) {
                display: none;
            }
            #formEmpreiteiro .input-group {
                grid-column: 1 / -1 !important;
            }
            #panelListaEmpreiteiros .table-container {
                overflow: visible;
            }
            #panelListaEmpreiteiros table {
                min-width: 0;
                table-layout: auto;
            }
        }
    `;
    document.head.appendChild(style);
}

function normalizarNomeMato(nome) {
    return (nome || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
}

function parseValorEmpreiteiro(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
    if (window.parseCurrencyValue) return Number(window.parseCurrencyValue(valor)) || 0;
    const texto = String(valor ?? '').trim().replace(/R\$\s?/gi, '').replace(/\./g, '').replace(',', '.');
    const numero = Number(texto);
    return Number.isFinite(numero) ? numero : 0;
}

function obterMatosDaOpcaoEmpreiteiro(opcao) {
    if (!opcao) return [];
    try {
        const matos = JSON.parse(opcao.dataset?.matos || '[]');
        return Array.isArray(matos) ? matos.map(mato => criarMatoEmpreiteiro(
            mato?.nome,
            mato?.valorMetro ?? mato?.valorTora ?? mato?.valorToraM3,
            mato
        )).filter(mato => mato.nome) : [];
    } catch {
        return [];
    }
}

function obterMatosEmpreiteiro(emp) {
    const matos = Array.isArray(emp?.matos) ? emp.matos : [];
    const normalizados = matos.map(mato => {
        if (typeof mato === 'string') {
            return criarMatoEmpreiteiro(mato, parseValorEmpreiteiro(emp?.valorMetro));
        }
        return criarMatoEmpreiteiro(
            mato?.nome,
            mato?.valorMetro ?? mato?.valorTora ?? mato?.valorToraM3 ?? emp?.valorMetro,
            mato
        );
    });

    if (normalizados.length === 0 && emp?.mato) {
        normalizados.push(criarMatoEmpreiteiro(emp.mato, parseValorEmpreiteiro(emp?.valorMetro), emp));
    }

    const unicos = new Map();
    normalizados.filter(mato => mato.nome).forEach(mato => unicos.set(mato.nome, mato));
    return [...unicos.values()];
}

function criarMatoEmpreiteiro(nome, valorMetro = 0, extras = {}) {
    const valorPadrao = parseValorEmpreiteiro(valorMetro ?? extras?.valorMetro ?? extras?.valorTora ?? extras?.valorToraM3);
    return {
        nome: (nome || '').toString().toUpperCase().trim(),
        valorMetro: valorPadrao,
        valorLenha: parseValorEmpreiteiro(extras?.valorLenha ?? extras?.valorMetroLenha ?? extras?.valorLenhaM3 ?? 0),
        valorOutros: parseValorEmpreiteiro(extras?.valorOutros ?? extras?.valorMetroOutros ?? extras?.valorOutrosM3 ?? 0),
        valorCorteRemocao: parseValorEmpreiteiro(extras?.valorCorteRemocao ?? extras?.valorCorte ?? extras?.valorRemocao ?? 0)
    };
}

function obterValorMatoPorProduto(mato = {}, produto = '') {
    const tipo = normalizarNomeMato(produto);
    if (tipo.includes('LENHA')) return parseValorEmpreiteiro(mato.valorLenha);
    if (tipo.includes('CORTE') || tipo.includes('REMOCAO')) return parseValorEmpreiteiro(mato.valorCorteRemocao);
    if (tipo.includes('OUTRO')) return parseValorEmpreiteiro(mato.valorOutros);
    return parseValorEmpreiteiro(mato.valorMetro);
}

function produtoCombinaComMato(produto, mato) {
    const produtoNormalizado = normalizarNomeMato(produto);
    const matoNormalizado = normalizarNomeMato(mato?.nome);
    if (!produtoNormalizado || !matoNormalizado) return false;
    if (produtoNormalizado.includes('EUCALIPTO')) return matoNormalizado.includes('EUCALIPTO');
    if (produtoNormalizado.includes('PINO')) return matoNormalizado.includes('PINO') || matoNormalizado.includes('PINUS');
    if (produtoNormalizado.includes('CEDRO')) return matoNormalizado.includes('CEDRO');
    return false;
}

function selecionarMatoPorProduto() {
    const entMatoSelect = document.getElementById('entMatoSelect');
    if (!entMatoSelect || entMatoSelect.style.display === 'none') return;
    if (entMatoSelect.dataset.matoManual === '1') return;

    const opcaoEmpreiteiro = selectEmpreiteiro?.options[selectEmpreiteiro.selectedIndex];
    const matos = obterMatosDaOpcaoEmpreiteiro(opcaoEmpreiteiro);
    const produto = document.getElementById('entProdutoCarga')?.value || '';
    const correspondente = matos.find(mato => produtoCombinaComMato(produto, mato));

    if (correspondente) {
        entMatoSelect.value = correspondente.nome;
        if (entMato) entMato.value = correspondente.nome;
    }
}

function obterMatoSelecionadoEntrada() {
    const selectMato = document.getElementById('entMatoSelect');
    if (!selectEmpreiteiro || selectEmpreiteiro.selectedIndex <= 0) return {};

    const opt = selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex];
    const matos = obterMatosDaOpcaoEmpreiteiro(opt);
    if (selectMato && selectMato.style.display !== 'none') {
        if (selectMato.selectedIndex <= 0) return {};
        const matoSelecionado = matos.find(mato => normalizarNomeMato(mato.nome) === normalizarNomeMato(selectMato.value));
        return matoSelecionado || {};
    }

    const nomeMato = entMato?.value || '';
    const matoSelecionado = matos.find(mato => normalizarNomeMato(mato.nome) === normalizarNomeMato(nomeMato));
    if (matoSelecionado) return matoSelecionado;

    return criarMatoEmpreiteiro(nomeMato, opt.dataset.valor, {
        valorLenha: opt.dataset.valorLenha,
        valorOutros: opt.dataset.valorOutros,
        valorCorteRemocao: opt.dataset.valorCorteRemocao
    });
}

function renderizarMatosEmpreiteiro() {
    const lista = document.getElementById('empMatosLista');
    if (!lista) return;
    lista.innerHTML = '';

    matosEmpreiteiroEditando.forEach((mato, index) => {
        const chip = document.createElement('span');
        chip.style.cssText = 'display:inline-flex; align-items:center; gap:6px; padding:5px 9px; border-radius:14px; background:rgba(44,201,144,0.12); border:1px solid rgba(44,201,144,0.35); color:#d1fae5; font-size:0.78rem;';
        const valor = Number(mato.valorMetro || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const lenha = Number(mato.valorLenha || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const outros = Number(mato.valorOutros || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const corte = Number(mato.valorCorteRemocao || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        chip.innerHTML = `${mato.nome} - Tora ${valor}/m3 | Lenha ${lenha}/m3 | Outros ${outros}/m3 | Corte ${corte}/m3 <button type="button" data-action="edit" data-index="${index}" style="border:none; background:transparent; color:#93c5fd; cursor:pointer; font-weight:bold;" title="Editar mato"><i class="fa-solid fa-pen"></i></button><button type="button" data-action="remove" data-index="${index}" style="border:none; background:transparent; color:#fca5a5; cursor:pointer; font-weight:bold;" title="Remover mato">x</button>`;
        lista.appendChild(chip);
    });
}
function adicionarMatoEmpreiteiro() {
    const input = document.getElementById('empMato');
    const inputValor = document.getElementById('empMatoValor');
    const inputValorLenha = document.getElementById('empMatoValorLenha');
    const inputValorOutros = document.getElementById('empMatoValorOutros');
    const inputValorCorte = document.getElementById('empMatoValorCorte');
    const mato = (input?.value || '').toUpperCase().trim();
    const valorMetro = window.parseCurrencyValue(inputValor?.value || '') || 0;
    const valorLenha = window.parseCurrencyValue(inputValorLenha?.value || '') || 0;
    const valorOutros = window.parseCurrencyValue(inputValorOutros?.value || '') || 0;
    const valorCorteRemocao = window.parseCurrencyValue(inputValorCorte?.value || '') || 0;
    if (!mato) return;
    const existente = matosEmpreiteiroEditando.find(item => normalizarNomeMato(item.nome) === normalizarNomeMato(mato));
    if (existente) {
        existente.nome = mato;
        existente.valorMetro = valorMetro;
        existente.valorLenha = valorLenha;
        existente.valorOutros = valorOutros;
        existente.valorCorteRemocao = valorCorteRemocao;
    } else {
        matosEmpreiteiroEditando.push({ nome: mato, valorMetro, valorLenha, valorOutros, valorCorteRemocao });
        matosEmpreiteiroEditando.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }
    if (input) input.value = '';
    if (inputValor) inputValor.value = '';
    if (inputValorLenha) inputValorLenha.value = '';
    if (inputValorOutros) inputValorOutros.value = '';
    if (inputValorCorte) inputValorCorte.value = '';
    renderizarMatosEmpreiteiro();
}
function formatarMatosListaEmpreiteiro(emp) {
    const matos = obterMatosEmpreiteiro(emp);
    if (!matos.length) return '-';
    return `<div class="empreiteiro-matos-wrap">${matos.map(item => {
        const valor = Number(item.valorMetro || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const lenha = Number(item.valorLenha || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const outros = Number(item.valorOutros || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const corte = Number(item.valorCorteRemocao || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        return `<span class="empreiteiro-mato-chip"><strong>${item.nome}</strong><small>Tora ${valor}/m3</small><small>Lenha ${lenha}/m3</small><small>Outros ${outros}/m3</small><small>Corte ${corte}/m3</small></span>`;
    }).join('')}</div>`;
}

async function carregarEmpreiteiros() {
    if(listaEmpreiteiros) listaEmpreiteiros.innerHTML = '<tr><td colspan="6" style="text-align:center;"><span class="saw-loader" aria-hidden="true"></span> Carregando...</td></tr>';
    
    try {
        const querySnapshot = await getDocs(collection(db, 'empreiteiros'));
        empreiteirosAtuais = [];
        querySnapshot.forEach((doc) => {
            empreiteirosAtuais.push({ id: doc.id, ...doc.data() });
        });
        
        renderizarEmpreiteiros();
        atualizarSelectEmpreiteiros();
    } catch (error) {
        console.error("Erro ao buscar empreiteiros: ", error);
        if(listaEmpreiteiros) listaEmpreiteiros.innerHTML = '<tr><td colspan="6" style="text-align:center; color: red;">Erro ao carregar empreiteiros.</td></tr>';
    }
}

function renderizarEmpreiteiros() {
    if(!listaEmpreiteiros) return;
    listaEmpreiteiros.innerHTML = '';
    
    const filtroInput = document.getElementById('filtroEmpreiteirosBusca');
    const filtro = filtroInput ? filtroInput.value.toLowerCase().trim() : '';
    
    const filtrados = empreiteirosAtuais.filter(emp => {
        const nome = (emp.nome || '').toLowerCase();
        const mato = obterMatosEmpreiteiro(emp).map(item => item.nome).join(' ').toLowerCase();
        return nome.includes(filtro) || mato.includes(filtro);
    });

    if (ordenarEmpreiteirosAZ) {
        filtrados.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
    }

    if(filtrados.length === 0) {
        listaEmpreiteiros.innerHTML = '<tr><td colspan="6" style="text-align:center;">Nenhum empreiteiro encontrado.</td></tr>';
        return;
    }

    filtrados.forEach(emp => {
        const tr = document.createElement('tr');
        const matos = obterMatosEmpreiteiro(emp);
        const valorPrincipal = matos[0]?.valorMetro ?? parseValorEmpreiteiro(emp.valorMetro);
        const valorFormatado = valorPrincipal.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
        const valoresResumo = matos.length
            ? matos.map(mato => `${mato.nome}: Tora ${parseValorEmpreiteiro(mato.valorMetro).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})} · Lenha ${parseValorEmpreiteiro(mato.valorLenha).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}`).join('<br>')
            : valorFormatado;
        tr.innerHTML = `
            <td><strong>${emp.nome}</strong></td>
            <td>${emp.contato || '-'}</td>
            <td class="empreiteiro-matos-cell">${formatarMatosListaEmpreiteiro(emp)}</td>
            <td class="empreiteiro-valores-cell">${valoresResumo}</td>
            <td>${emp.pix || '-'}</td>
            <td>
                <div style="display: flex; gap: 8px; justify-content: center; align-items: center; white-space: nowrap;">
                    <button onclick="window.editarEmpreiteiro('${emp.id}')" class="btn-icon" style="color:var(--primary-color); font-size:1.1rem; padding: 4px;" title="Editar Empreiteiro">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onclick="window.deletarEmpreiteiro('${emp.id}')" class="btn-icon" style="color:var(--danger-color); font-size:1.1rem; padding: 4px;" title="Excluir Empreiteiro">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        listaEmpreiteiros.appendChild(tr);
    });
}

function atualizarSelectEmpreiteiros() {
    if(!selectEmpreiteiro) return;
    selectEmpreiteiro.innerHTML = '<option value="">Selecione o Empreiteiro...</option>';
    empreiteirosAtuais.forEach(emp => {
        const opt = document.createElement('option');
        const matos = obterMatosEmpreiteiro(emp);
        opt.value = emp.id;
        opt.textContent = emp.nome;
        opt.dataset.valor = parseValorEmpreiteiro(matos[0]?.valorMetro ?? emp.valorMetro);
        opt.dataset.valorLenha = parseValorEmpreiteiro(matos[0]?.valorLenha);
        opt.dataset.valorOutros = parseValorEmpreiteiro(matos[0]?.valorOutros);
        opt.dataset.valorCorteRemocao = parseValorEmpreiteiro(matos[0]?.valorCorteRemocao);
        opt.dataset.matos = JSON.stringify(matos);
        selectEmpreiteiro.appendChild(opt);
    });
}
window.renderizarEmpreiteiros = renderizarEmpreiteiros;

window.abrirCadastroEmpreiteiro = function() {
    empreiteiroEditandoId = null;
    matosEmpreiteiroEditando = [];
    if (formEmpreiteiro) {
        formEmpreiteiro.reset();
        const btn = formEmpreiteiro.querySelector('button[type="submit"]');
        if (btn) btn.innerHTML = '<i class="fa-solid fa-save"></i> Salvar Empreiteiro';
    }
    renderizarMatosEmpreiteiro();
    const cardCad = document.getElementById('cardFormEmpreiteiro');
    const gridLayout = document.getElementById('gridEntradasGeralLayout');
    const colEsquerda = gridLayout ? gridLayout.querySelector('.form-column-left') : null;
    if (cardCad) cardCad.style.display = 'block';
    if (colEsquerda) {
        colEsquerda.style.display = 'block';
        colEsquerda.style.width = '100%';
        colEsquerda.style.maxWidth = '100%';
    }
    cardCad?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

function preencherDadosEmpreiteiroSelecionado() {
    if (!selectEmpreiteiro) return;
    const opt = selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex];
    const entMatoSelect = document.getElementById('entMatoSelect');
    const matos = obterMatosDaOpcaoEmpreiteiro(opt);

    if (!entMato || !entMatoSelect) return;
    entMatoSelect.dataset.matoManual = '0';
    entMatoSelect.innerHTML = '<option value="">Selecione o Mato...</option>';

    if (matos.length > 1) {
        matos.forEach(mato => {
            const option = document.createElement('option');
            option.value = mato.nome;
            const valorTexto = Number(mato.valorMetro || 0).toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
            option.textContent = usuarioPodeVerFinanceiroEmpreiteiro() ? `${mato.nome} - Tora ${valorTexto}/m3` : mato.nome;
            option.dataset.valor = parseValorEmpreiteiro(mato.valorMetro);
            option.dataset.valorLenha = parseValorEmpreiteiro(mato.valorLenha);
            option.dataset.valorOutros = parseValorEmpreiteiro(mato.valorOutros);
            option.dataset.valorCorteRemocao = parseValorEmpreiteiro(mato.valorCorteRemocao);
            entMatoSelect.appendChild(option);
        });
        entMato.value = '';
        entMato.style.display = 'none';
        entMatoSelect.style.display = 'block';
        selecionarMatoPorProduto();
        return;
    }

    entMatoSelect.style.display = 'none';
    entMato.style.display = 'block';
    entMato.value = (matos[0]?.nome || '').toUpperCase();
    if (selectEmpreiteiro && matos[0]) {
        selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex].dataset.valor = parseValorEmpreiteiro(matos[0].valorMetro);
        selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex].dataset.valorLenha = parseValorEmpreiteiro(matos[0].valorLenha);
        selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex].dataset.valorOutros = parseValorEmpreiteiro(matos[0].valorOutros);
        selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex].dataset.valorCorteRemocao = parseValorEmpreiteiro(matos[0].valorCorteRemocao);
    }
}

window.editarEmpreiteiro = function(id) {
    const emp = empreiteirosAtuais.find(e => e.id === id);
    if(!emp) return;
    empreiteiroEditandoId = id;
    
    document.getElementById('empNome').value = emp.nome || '';
    document.getElementById('empContato').value = emp.contato || '';
    document.getElementById('empMato').value = '';
    matosEmpreiteiroEditando = obterMatosEmpreiteiro(emp);
    renderizarMatosEmpreiteiro();
    document.getElementById('empPix').value = emp.pix || '';
    
    const btn = formEmpreiteiro.querySelector('button[type="submit"]');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-save"></i> Atualizar Empreiteiro';
    
    // Garante que o card de cadastro de empreiteiros fique visível ao editar
    const cardCad = document.getElementById('cardFormEmpreiteiro');
    const btnToggle = document.getElementById('btnToggleCadastroEmpreiteiro');
    const gridLayout = document.getElementById('gridEntradasGeralLayout');
    const colEsquerda = gridLayout ? gridLayout.querySelector('.form-column-left') : null;
    if (cardCad && cardCad.style.display === 'none') {
        cardCad.style.display = 'block';
        if (btnToggle) btnToggle.innerHTML = '<i class="fa-solid fa-eye-slash"></i> Ocultar Cadastro';
    }
    if (gridLayout) gridLayout.classList.remove('form-table-grid');
    if (colEsquerda) {
        colEsquerda.style.display = 'block';
        colEsquerda.style.width = '100%';
        colEsquerda.style.maxWidth = '100%';
        colEsquerda.style.margin = '0 0 16px 0';
    }
    
    window.scrollTo({top: formEmpreiteiro.offsetTop - 100, behavior: 'smooth'});
};

if(formEmpreiteiro) {
    formEmpreiteiro.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = formEmpreiteiro.querySelector('button[type="submit"]');
        const txtOriginal = btn.innerHTML;
        btn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Salvando...';
        btn.disabled = true;

        const dados = {
            nome: document.getElementById('empNome').value.toUpperCase().trim(),
            contato: document.getElementById('empContato').value.trim(),
            matos: [...matosEmpreiteiroEditando],
            mato: '',
            pix: document.getElementById('empPix').value.trim(),
            atualizadoEm: new Date().toISOString()
        };

        try {
            if (empreiteiroEditandoId) {
                await window.FS.updateDoc('empreiteiros', empreiteiroEditandoId, dados);
                alert('Empreiteiro atualizado com sucesso!');
                empreiteiroEditandoId = null;
                btn.innerHTML = '<i class="fa-solid fa-save"></i> Salvar Empreiteiro';
            } else {
                dados.criadoEm = new Date().toISOString();
                await window.FS.addDoc('empreiteiros', dados);
                alert('Empreiteiro cadastrado com sucesso!');
            }
            formEmpreiteiro.reset();
            matosEmpreiteiroEditando = [];
            renderizarMatosEmpreiteiro();
            await carregarEmpreiteiros();
        } catch (error) {
            console.error("Erro ao salvar empreiteiro:", error);
            alert('Erro ao salvar o empreiteiro.');
        } finally {
            if(!empreiteiroEditandoId) btn.innerHTML = txtOriginal;
            btn.disabled = false;
        }
    });
}

window.deletarEmpreiteiro = async function(id) {
    if(await window.confirmarExclusaoComSenha("Tem certeza que deseja remover este empreiteiro?")) {
        try {
            await deleteDoc(doc(db, 'empreiteiros', id));
            await carregarEmpreiteiros();
        } catch(e) {
            console.error(e);
            alert("Erro ao remover empreiteiro.");
        }
    }
};


// --- 2. ENTRADA DE TORAS (CÁLCULOS E REGISTRO) ---
let formEntrada, listaEntradas, listaDescarregamentos, filtroEntradasNome, filtroDescargaNome, entRomaneio, entMato, entComp, entLarg, inputsAlt = [], resVolume, resInfo, resFinanceiro, infoFinanceira, entInfoTarifaEmpreiteiro, entData, entHorario, entValorDescarga, resDescarga, infoDescarga;

let entradaEditandoId = null;
window.entradasAtuaisLista = [];
let mapaMatosEntrada = [];
let entradasSelecionadas = new Set();
let descargasSelecionadas = new Set();
const REGRAS_DESCARGA_PADRAO = {
    valorM3DiaUtil: 1.30,
    valorM3Especial: 1.50,
    diariaFimSemana: 150,
    meiaDiariaFimSemana: 75,
    feriados: []
};
let regrasPagamentoDescarga = { ...REGRAS_DESCARGA_PADRAO };
let funcionariosDescarga = [];
let ultimaDistribuicaoAutomaticaDescarga = true;

function numeroRegraPagamento(valor, fallback = 0) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : fallback;
    if (String(valor ?? '').trim() === '') return fallback;
    if (window.numeroBR) return window.numeroBR(valor);
    const texto = String(valor ?? '').trim().replace(/\./g, '').replace(',', '.');
    const numero = Number(texto);
    return Number.isFinite(numero) ? numero : fallback;
}

function formatarNumeroM3Descarga(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
}

function obterFeriadosDescarga() {
    return Array.isArray(regrasPagamentoDescarga.feriados) ? regrasPagamentoDescarga.feriados : [];
}

function publicarRegrasCalendario() {
    window.regrasPagamentoDescargaAtual = () => ({ ...regrasPagamentoDescarga });
    window.dispatchEvent(new CustomEvent('feriados:updated', {
        detail: { feriados: obterFeriadosDescarga() }
    }));
}

function formatarLocalizacaoEmpresa(localizacao = {}) {
    if (!localizacao?.cidade && !localizacao?.uf) return '';
    return [localizacao.cidade, localizacao.uf].filter(Boolean).join(' - ');
}

function classificarDiaDescarga(data) {
    const dataNormalizada = String(data || '');
    const feriado = obterFeriadosDescarga().find(item => (typeof item === 'string' ? item : item?.data) === dataNormalizada);
    if (feriado) return { tipo: 'FERIADO', label: typeof feriado === 'string' ? 'feriado cadastrado' : (feriado.nome || 'feriado cadastrado') };
    const dataLocal = new Date(`${dataNormalizada}T12:00:00`);
    if (!Number.isNaN(dataLocal.getTime()) && [0, 6].includes(dataLocal.getDay())) {
        return { tipo: 'FIM_DE_SEMANA', label: dataLocal.getDay() === 6 ? 'sábado' : 'domingo' };
    }
    return { tipo: 'DIA_UTIL', label: 'dia útil' };
}

function obterValorM3Descarga(data) {
    const tipoDia = classificarDiaDescarga(data);
    return tipoDia.tipo === 'DIA_UTIL'
        ? numeroRegraPagamento(regrasPagamentoDescarga.valorM3DiaUtil, REGRAS_DESCARGA_PADRAO.valorM3DiaUtil)
        : numeroRegraPagamento(regrasPagamentoDescarga.valorM3Especial, REGRAS_DESCARGA_PADRAO.valorM3Especial);
}

async function carregarRegrasPagamentoDescarga() {
    try {
        const salvas = await window.FS.getDoc('configuracoes_sistema', 'regras_pagamento_descarga');
        regrasPagamentoDescarga = { ...REGRAS_DESCARGA_PADRAO, ...(salvas || {}) };
    } catch (error) {
        console.warn('Usando regras locais de descarga:', error);
        regrasPagamentoDescarga = { ...REGRAS_DESCARGA_PADRAO };
    }
    preencherFormularioRegrasPagamento();
    publicarRegrasCalendario();
    calcularVolumeAtual();
}

function preencherFormularioRegrasPagamento() {
    const campos = {
        configDescargaDiaUtil: regrasPagamentoDescarga.valorM3DiaUtil,
        configDescargaEspecial: regrasPagamentoDescarga.valorM3Especial,
        configDiariaFimSemana: regrasPagamentoDescarga.diariaFimSemana,
        configMeiaDiariaFimSemana: regrasPagamentoDescarga.meiaDiariaFimSemana
    };
    Object.entries(campos).forEach(([id, valor]) => {
        const campo = document.getElementById(id);
        if (campo) campo.value = Number(valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    });
    const feriados = document.getElementById('configFeriadosDescarga');
    if (feriados) feriados.value = obterFeriadosDescarga().map(item => {
        const data = typeof item === 'string' ? item : item?.data;
        const nome = typeof item === 'string' ? '' : item?.nome;
        return nome ? `${data} - ${nome}` : data;
    }).filter(Boolean).join('\n');
    const localizacao = document.getElementById('configLocalizacaoEmpresa');
    const localizacaoInfo = document.getElementById('configLocalizacaoEmpresaInfo');
    if (localizacao) localizacao.value = formatarLocalizacaoEmpresa(regrasPagamentoDescarga.localizacaoEmpresa);
    if (localizacaoInfo && regrasPagamentoDescarga.localizacaoEmpresa?.atualizadoEm) {
        localizacaoInfo.textContent = `Referência salva em ${new Date(regrasPagamentoDescarga.localizacaoEmpresa.atualizadoEm).toLocaleDateString('pt-BR')}. Coordenadas não são armazenadas.`;
    }
}

function lerFeriadosFormularioDescarga() {
    return (document.getElementById('configFeriadosDescarga')?.value || '').split(/\r?\n/).map(linha => linha.trim()).filter(Boolean).map(linha => {
        const resultado = linha.match(/^(\d{4}-\d{2}-\d{2})(?:\s*-\s*(.+))?$/);
        return resultado ? { data: resultado[1], nome: (resultado[2] || '').trim() } : null;
    });
}

window.identificarLocalizacaoEmpresa = function() {
    const botao = document.getElementById('btnUsarLocalizacaoEmpresa');
    const info = document.getElementById('configLocalizacaoEmpresaInfo');
    if (!navigator.geolocation) {
        if (info) info.textContent = 'Este navegador não oferece localização. Informe a referência manualmente.';
        return;
    }
    if (botao) { botao.disabled = true; botao.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Identificando...'; }
    if (info) info.textContent = 'Solicitando sua localização para identificar cidade e estado...';
    navigator.geolocation.getCurrentPosition(async position => {
        try {
            const { latitude, longitude } = position.coords;
            const resposta = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}&zoom=10&addressdetails=1`, { headers: { Accept: 'application/json' } });
            if (!resposta.ok) throw new Error('Não foi possível consultar a cidade.');
            const dados = await resposta.json();
            const endereco = dados.address || {};
            const cidade = endereco.city || endereco.town || endereco.village || endereco.municipality || endereco.county || '';
            const codigoEstado = String(endereco['ISO3166-2-lvl4'] || '').split('-').pop();
            const uf = /^[A-Z]{2}$/i.test(codigoEstado) ? codigoEstado.toUpperCase() : '';
            if (!cidade && !uf) throw new Error('A localização não retornou cidade ou estado.');
            regrasPagamentoDescarga.localizacaoEmpresa = { cidade, uf, atualizadoEm: new Date().toISOString() };
            preencherFormularioRegrasPagamento();
            if (info) info.textContent = 'Localização identificada. Clique em “Salvar regras de pagamento” para confirmar esta referência.';
        } catch (error) {
            console.error('Erro ao identificar cidade/UF:', error);
            if (info) info.textContent = 'Não foi possível identificar cidade e estado automaticamente. Mantenha os feriados locais no cadastro manual.';
        } finally {
            if (botao) { botao.disabled = false; botao.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i> Usar localização atual'; }
        }
    }, error => {
        if (info) info.textContent = error?.code === 1 ? 'Localização não autorizada. Você pode continuar usando os feriados cadastrados manualmente.' : 'Não foi possível obter a localização atual.';
        if (botao) { botao.disabled = false; botao.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i> Usar localização atual'; }
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 });
};

window.importarFeriadosNacionais = async function() {
    const botao = document.getElementById('btnImportarFeriadosNacionais');
    const ano = new Date().getFullYear();
    if (botao) { botao.disabled = true; botao.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Consultando calendário...'; }
    try {
        const resposta = await fetch(`https://brasilapi.com.br/api/feriados/v1/${ano}`);
        if (!resposta.ok) throw new Error('Calendário nacional indisponível.');
        const nacionais = await resposta.json();
        if (!Array.isArray(nacionais)) throw new Error('Resposta inválida do calendário nacional.');
        const locais = obterFeriadosDescarga().filter(item => !String(item?.nome || item).endsWith(' (Nacional)'));
        const automaticos = nacionais.filter(item => item?.date && item?.name).map(item => ({
            data: item.date,
            nome: `${item.name} (Nacional)`
        }));
        regrasPagamentoDescarga.feriados = [...locais, ...automaticos].sort((a, b) => String(a.data).localeCompare(String(b.data)));
        await window.FS.setDoc('configuracoes_sistema', 'regras_pagamento_descarga', regrasPagamentoDescarga);
        preencherFormularioRegrasPagamento();
        publicarRegrasCalendario();
        calcularVolumeAtual();
        alert(`${automaticos.length} feriado(s) nacional(is) de ${ano} foram atualizados. Feriados estaduais e municipais cadastrados foram preservados.`);
    } catch (error) {
        console.error('Erro ao importar feriados nacionais:', error);
        const semPermissao = /permission|insufficient/i.test(String(error?.code || error?.message || ''));
        alert(semPermissao
            ? 'Os feriados foram consultados, mas seu usuário não tem permissão para salvar as regras de pagamento. Peça a um gerente ou administrador.'
            : 'Não foi possível consultar o calendário nacional agora (internet ou serviço fora do ar). Seus feriados manuais foram mantidos.');
    } finally {
        if (botao) { botao.disabled = false; botao.innerHTML = '<i class="fa-solid fa-calendar-plus"></i> Atualizar feriados nacionais'; }
    }
};

window.salvarRegrasPagamentoDescarga = async function() {
    const btn = document.getElementById('btnSalvarRegrasPagamento');
    const lerCampo = (id, padrao) => numeroRegraPagamento(document.getElementById(id)?.value, padrao);
    const feriados = lerFeriadosFormularioDescarga();
    if (feriados.some(item => !item)) {
        alert('Revise os feriados: use uma linha por data no formato AAAA-MM-DD - descrição.');
        return;
    }
    const novasRegras = {
        valorM3DiaUtil: lerCampo('configDescargaDiaUtil', 1.30),
        valorM3Especial: lerCampo('configDescargaEspecial', 1.50),
        diariaFimSemana: lerCampo('configDiariaFimSemana', 150),
        meiaDiariaFimSemana: lerCampo('configMeiaDiariaFimSemana', 75),
        feriados,
        localizacaoEmpresa: regrasPagamentoDescarga.localizacaoEmpresa || null
    };
    if (Object.values(novasRegras).slice(0, 4).some(valor => valor < 0)) {
        alert('Os valores de pagamento não podem ser negativos.');
        return;
    }
    if (btn) { btn.disabled = true; btn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Salvando...'; }
    try {
        await window.FS.setDoc('configuracoes_sistema', 'regras_pagamento_descarga', novasRegras);
        regrasPagamentoDescarga = { ...REGRAS_DESCARGA_PADRAO, ...novasRegras };
        publicarRegrasCalendario();
        preencherFormularioRegrasPagamento();
        calcularVolumeAtual();
        alert('Regras de pagamento salvas. Novos descarregamentos usarão estes valores.');
    } catch (error) {
        console.error('Erro ao salvar regras de pagamento:', error);
        alert('Não foi possível salvar as regras de pagamento.');
    } finally {
        if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-floppy-disk"></i> Salvar regras de pagamento'; }
    }
};

async function carregarFuncionariosParaDescarga(selecionados = []) {
    const select = document.getElementById('entFuncionariosDescarga');
    if (!select) return;
    try {
        funcionariosDescarga = await window.FS.getCollection('funcionarios');
        funcionariosDescarga.sort((a, b) => (a.nome || '').localeCompare(b.nome || '', 'pt-BR'));
        const ids = new Set(selecionados.map(item => typeof item === 'string' ? item : item?.funcionarioId).filter(Boolean));
        select.innerHTML = funcionariosDescarga.length
            ? funcionariosDescarga.map(func => `<option value="${func.id}" ${ids.has(func.id) ? 'selected' : ''}>${func.nome || 'SEM NOME'}${func.funcao ? ` - ${func.funcao}` : ''}</option>`).join('')
            : '<option value="" disabled>Nenhum funcionário cadastrado no RH.</option>';
        renderizarSeletorFuncionariosDescarga();
        atualizarDivisaoDescarga();
    } catch (error) {
        console.error('Erro ao carregar funcionários para descarga:', error);
        select.innerHTML = '<option value="" disabled>Não foi possível carregar os funcionários.</option>';
        renderizarSeletorFuncionariosDescarga();
    }
}

function atualizarResumoFuncionariosDescarga() {
    const resumo = document.getElementById('entFuncionariosDescargaResumo');
    if (!resumo) return;
    const ids = temDescarregamentoAtivo() ? idsFuncionariosSelecionadosDescarga() : [];
    const nomes = ids.map(id => funcionariosDescarga.find(item => item.id === id)?.nome).filter(Boolean);
    resumo.textContent = !nomes.length
        ? 'Selecionar responsáveis'
        : nomes.length === 1
            ? nomes[0]
            : `${nomes.length} funcionários selecionados`;
}

function renderizarSeletorFuncionariosDescarga() {
    const lista = document.getElementById('entFuncionariosDescargaLista');
    const select = document.getElementById('entFuncionariosDescarga');
    if (!lista || !select) return;
    lista.innerHTML = '';
    if (!funcionariosDescarga.length) {
        lista.textContent = 'Nenhum funcionário disponível.';
        atualizarResumoFuncionariosDescarga();
        return;
    }
    funcionariosDescarga.forEach(funcionario => {
        const item = document.createElement('label');
        item.className = 'descarga-funcionario-item';
        item.dataset.funcionarioBusca = `${funcionario.nome || ''} ${funcionario.funcao || ''}`.toLowerCase();
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = funcionario.id;
        checkbox.checked = [...select.selectedOptions].some(option => option.value === funcionario.id);
        checkbox.addEventListener('change', () => {
            const option = [...select.options].find(itemOption => itemOption.value === funcionario.id);
            if (option) option.selected = checkbox.checked;
            select.dispatchEvent(new Event('change', { bubbles: true }));
            atualizarResumoFuncionariosDescarga();
        });
        const texto = document.createElement('span');
        const nome = document.createElement('strong');
        nome.textContent = funcionario.nome || 'SEM NOME';
        texto.appendChild(nome);
        if (funcionario.funcao) {
            const funcao = document.createElement('small');
            funcao.textContent = funcionario.funcao;
            texto.appendChild(funcao);
        }
        item.append(checkbox, texto);
        lista.appendChild(item);
    });
    atualizarResumoFuncionariosDescarga();
}

function configurarSeletorFuncionariosDescarga() {
    const botao = document.getElementById('btnFuncionariosDescarga');
    const menu = document.getElementById('entFuncionariosDescargaMenu');
    const busca = document.getElementById('buscarFuncionariosDescarga');
    const picker = document.getElementById('entFuncionariosDescargaPicker');
    if (!botao || !menu || !busca || !picker) return;
    botao.addEventListener('click', () => {
        const aberto = !menu.hidden;
        menu.hidden = aberto;
        botao.setAttribute('aria-expanded', String(!aberto));
        if (!aberto) busca.focus();
    });
    busca.addEventListener('input', () => {
        const termo = busca.value.trim().toLowerCase();
        document.querySelectorAll('#entFuncionariosDescargaLista [data-funcionario-busca]').forEach(item => {
            item.hidden = Boolean(termo) && !item.dataset.funcionarioBusca.includes(termo);
        });
    });
    document.addEventListener('click', event => {
        if (picker.contains(event.target)) return;
        menu.hidden = true;
        botao.setAttribute('aria-expanded', 'false');
    });
}

function idsFuncionariosSelecionadosDescarga() {
    const select = document.getElementById('entFuncionariosDescarga');
    return select ? [...select.selectedOptions].map(option => option.value).filter(Boolean) : [];
}

function distribuirMetrosDescargaIgualmente() {
    ultimaDistribuicaoAutomaticaDescarga = true;
    atualizarDivisaoDescarga(true);
}

function atualizarDivisaoDescarga(forcarDistribuicao = false) {
    const container = document.getElementById('entDivisaoDescarga');
    const lista = document.getElementById('entDivisaoDescargaLista');
    const resumo = document.getElementById('entDivisaoDescargaResumo');
    const ids = idsFuncionariosSelecionadosDescarga();
    if (!container || !lista || !resumo) return;
    if (!ids.length) {
        container.style.display = 'none';
        lista.innerHTML = '';
        return;
    }
    const volume = calcularVolumeSemAtualizarTela();
    const valoresAtuais = new Map([...lista.querySelectorAll('[data-funcionario-volume]')].map(input => [input.dataset.funcionarioVolume, input.value]));
    const porPessoa = ids.length ? volume / ids.length : 0;
    container.style.display = 'block';
    lista.innerHTML = ids.map(id => {
        const funcionario = funcionariosDescarga.find(item => item.id === id);
        const valorAtual = forcarDistribuicao || ultimaDistribuicaoAutomaticaDescarga || !valoresAtuais.has(id)
            ? formatarNumeroM3Descarga(porPessoa)
            : valoresAtuais.get(id);
        return `<label style="display:flex; flex-direction:column; gap:5px; font-size:.78rem; color:#334155;"><strong>${funcionario?.nome || 'Funcionário'}</strong><span style="display:flex; align-items:center; gap:6px;"><input type="text" inputmode="decimal" data-funcionario-volume="${id}" value="${valorAtual}" style="margin:0; min-width:0;"><small>m³</small></span></label>`;
    }).join('');
    const valorM3 = obterValorDescargaAtual(entData?.value);
    resumo.textContent = `${ids.length} responsável(is). Total informado: ${formatarNumeroM3Descarga(obterTotalMetrosResponsaveisDescarga())} m³ de ${formatarNumeroM3Descarga(volume)} m³. Valor: ${valorM3.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/m³.`;
    lista.querySelectorAll('[data-funcionario-volume]').forEach(input => input.addEventListener('input', () => {
        ultimaDistribuicaoAutomaticaDescarga = false;
        atualizarResumoDivisaoDescarga();
    }));
}

function calcularVolumeSemAtualizarTela() {
    const c = parseDecimalValue(entComp?.value) || 0;
    const l = parseDecimalValue(entLarg?.value) || 0;
    const alturas = inputsAlt.map(input => parseDecimalValue(input?.value)).filter(valor => valor > 0);
    if (!c || !l || !alturas.length) return 0;
    const media = Math.trunc((alturas.reduce((soma, valor) => soma + valor, 0) / alturas.length) * 100) / 100;
    return c * l * media;
}

function obterTotalMetrosResponsaveisDescarga() {
    return [...document.querySelectorAll('[data-funcionario-volume]')].reduce((soma, input) => soma + numeroRegraPagamento(input.value, 0), 0);
}

function temDescarregamentoAtivo() {
    return document.getElementById('btnTemDescarga')?.dataset.ativo === 'true';
}

function atualizarVisibilidadeDescarga(ativo = temDescarregamentoAtivo()) {
    const botao = document.getElementById('btnTemDescarga');
    const campos = document.getElementById('entDescargaCampos');
    const label = document.getElementById('entTemDescargaLabel');
    if (!botao || !campos) return;

    const estaAtivo = Boolean(ativo);
    botao.dataset.ativo = String(estaAtivo);
    botao.setAttribute('aria-pressed', String(estaAtivo));
    botao.style.background = estaAtivo ? '#0f766e' : '';
    botao.style.color = estaAtivo ? '#fff' : '';
    if (label) label.textContent = estaAtivo ? 'Tem descarregamento' : 'Sem descarregamento';
    campos.hidden = !estaAtivo;
    campos.style.display = estaAtivo ? 'block' : 'none';

    if (!estaAtivo) {
        if (entValorDescarga) entValorDescarga.value = window.formatCurrencyValue ? window.formatCurrencyValue(0) : 'R$ 0,00';
        const valorManual = document.getElementById('entValorDescargaManual');
        if (valorManual) valorManual.checked = false;
        const select = document.getElementById('entFuncionariosDescarga');
        if (select) [...select.options].forEach(option => { option.selected = false; });
        renderizarSeletorFuncionariosDescarga();
        atualizarDivisaoDescarga(true);
    } else {
        atualizarValorDescargaPorHorario();
        atualizarDivisaoDescarga();
    }
}

function configurarToggleDescarga() {
    const botao = document.getElementById('btnTemDescarga');
    if (!botao || botao.dataset.bound === '1') return;
    botao.dataset.bound = '1';
    botao.addEventListener('click', () => {
        atualizarVisibilidadeDescarga(!temDescarregamentoAtivo());
        calcularVolumeAtual();
    });
}

function atualizarResumoDivisaoDescarga() {
    const resumo = document.getElementById('entDivisaoDescargaResumo');
    if (!resumo) return;
    const volume = calcularVolumeSemAtualizarTela();
    const total = obterTotalMetrosResponsaveisDescarga();
    const diferenca = total - volume;
    const valorM3 = obterValorDescargaAtual(entData?.value);
    resumo.style.color = Math.abs(diferenca) <= 0.01 ? '#0f766e' : '#b45309';
    resumo.textContent = Math.abs(diferenca) <= 0.01
        ? `Distribuição conferida: ${formatarNumeroM3Descarga(total)} m³. Valor: ${valorM3.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/m³.`
        : `Faltam ou sobram ${formatarNumeroM3Descarga(Math.abs(diferenca))} m³ para fechar os ${formatarNumeroM3Descarga(volume)} m³ da carga.`;
}

function montarResponsaveisDescarga(volume, valorM3) {
    const ids = idsFuncionariosSelecionadosDescarga();
    if (!ids.length) return [];
    const responsaveis = ids.map(id => {
        const funcionario = funcionariosDescarga.find(item => item.id === id);
        const campo = document.querySelector(`[data-funcionario-volume="${id}"]`);
        const metros = numeroRegraPagamento(campo?.value, 0);
        return { funcionarioId: id, nome: funcionario?.nome || 'FUNCIONÁRIO', volume: metros, valorM3, total: metros * valorM3 };
    });
    const totalInformado = responsaveis.reduce((soma, item) => soma + item.volume, 0);
    if (Math.abs(totalInformado - volume) > 0.01) {
        throw new Error(`A soma dos metros dos responsáveis (${formatarNumeroM3Descarga(totalInformado)} m³) precisa ser igual ao volume da carga (${formatarNumeroM3Descarga(volume)} m³).`);
    }
    return responsaveis;
}

async function sincronizarCreditosDescargaNoRH(entradaId, dadosEntrada) {
    const funcionarios = await window.FS.getCollection('funcionarios');
    const responsaveis = Array.isArray(dadosEntrada?.responsaveisDescarga) ? dadosEntrada.responsaveisDescarga : [];
    const tipo = dadosEntrada?.tipoDiaDescarga === 'DIA_UTIL' ? 'NORMAL' : 'ESPECIAL';
    await Promise.all(funcionarios.map(async funcionario => {
        const anteriores = Array.isArray(funcionario.horasExtras) ? funcionario.horasExtras : [];
        const semCreditoDestaEntrada = anteriores.filter(item => item.referenciaEntradaId !== entradaId);
        const responsavel = responsaveis.find(item => item.funcionarioId === funcionario.id);
        if (responsavel) {
            semCreditoDestaEntrada.push({
                id: `descarga-${entradaId}-${funcionario.id}`,
                data: dadosEntrada.data,
                horas: 0,
                tipo,
                adicional: Number(responsavel.total || 0),
                observacao: `DESCARREGAMENTO | ${formatarNumeroM3Descarga(responsavel.volume)} M³ x ${Number(responsavel.valorM3 || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/M³ | ROM. ${dadosEntrada.romaneioNum || '-'}`,
                origem: 'DESCARREGAMENTO',
                referenciaEntradaId: entradaId,
                volumeDescarga: responsavel.volume,
                valorDescargaM3: responsavel.valorM3
            });
        }
        if (responsavel || semCreditoDestaEntrada.length !== anteriores.length) {
            await window.FS.updateDoc('funcionarios', funcionario.id, { horasExtras: semCreditoDestaEntrada });
        }
    }));
}
let entradasUnsubscribe = null;
let entradasCarregadas = false;
let entradasComErro = false;
let renderDescarregamentosId = 0;
const FECHAMENTOS_SALVOS_KEY = 'orquestra_fechamentos_salvos';
let fechamentosSalvosExtracao = [];
let fechamentoExtracaoEditandoId = null;

function lerMatosMapaLocalEntrada() {
    try {
        return JSON.parse(localStorage.getItem('orquestra_mapa_matos') || '[]');
    } catch {
        return [];
    }
}

function obterMapaMatoSelecionadoEntrada() {
    const select = document.getElementById('entMapaMatoId');
    if (!select?.value) return null;
    return mapaMatosEntrada.find(item => String(item.id) === String(select.value)) || null;
}

function atualizarInfoMapaMatoEntrada() {
    const info = document.getElementById('entMapaMatoInfo');
    const item = obterMapaMatoSelecionadoEntrada();
    if (!info) return;
    if (!item) {
        info.textContent = 'Vincule a carga para acompanhar volume, custos e saldo do mato.';
        return;
    }
    const partes = [
        item.empreiteiroNome ? `Empreiteiro: ${item.empreiteiroNome}` : '',
        item.proprietario,
        item.endereco
    ].filter(Boolean);
    info.textContent = partes.length ? partes.join(' | ') : 'Local vinculado ao controle operacional do Mapa.';
}

function renderizarMatosMapaEntrada(valorSelecionado = '') {
    const select = document.getElementById('entMapaMatoId');
    if (!select) return;
    const atual = valorSelecionado || select.value;
    select.innerHTML = '<option value="">Sem vínculo com o Mapa</option>';
    mapaMatosEntrada
        .filter(item => item && item.status !== 'FINALIZADO')
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))
        .forEach(item => {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = `${item.nome || 'Mato sem nome'}${item.proprietario ? ` - ${item.proprietario}` : ''}`;
            select.appendChild(option);
        });
    if (atual && [...select.options].some(option => option.value === atual)) select.value = atual;
    atualizarInfoMapaMatoEntrada();
}

async function carregarMatosMapaEntrada(valorSelecionado = '') {
    mapaMatosEntrada = lerMatosMapaLocalEntrada();
    renderizarMatosMapaEntrada(valorSelecionado);
    try {
        const nuvem = window.FS?.getCollection
            ? await window.FS.getCollection('mapa_matos')
            : (await getDocs(collection(db, 'mapa_matos'))).docs.map(item => ({ id: item.id, ...item.data() }));
        if (nuvem.length) {
            mapaMatosEntrada = nuvem.map(item => ({ ...item, id: item.id || item.cloudId }));
            renderizarMatosMapaEntrada(valorSelecionado);
        }
    } catch (error) {
        console.warn('Entrada: usando os matos salvos localmente.', error);
    }
}

function aplicarMapaMatoSelecionadoEntrada() {
    const item = obterMapaMatoSelecionadoEntrada();
    atualizarInfoMapaMatoEntrada();
    if (!item) return;
    if (item.empreiteiroId && selectEmpreiteiro && [...selectEmpreiteiro.options].some(option => option.value === item.empreiteiroId)) {
        selectEmpreiteiro.value = item.empreiteiroId;
        preencherDadosEmpreiteiroSelecionado();
    }
    const nome = String(item.nome || '').toUpperCase().trim();
    const entMatoSelect = document.getElementById('entMatoSelect');
    if (entMatoSelect?.style.display !== 'none') {
        const option = [...entMatoSelect.options].find(opt => normalizarNomeMato(opt.value) === normalizarNomeMato(nome));
        if (option) {
            entMatoSelect.value = option.value;
            if (entMato) entMato.value = option.value;
        }
    }
    if (entMato?.style.display !== 'none') entMato.value = nome;
    calcularVolumeAtual();
}

function atualizarEstadoEdicaoEntrada() {
    const btnSalvar = formEntrada?.querySelector('button[type="submit"]');
    const btnCancelar = document.getElementById('btnCancelarEdicaoEntrada');
    if (btnSalvar) {
        btnSalvar.innerHTML = entradaEditandoId
            ? '<i class="fa-solid fa-save"></i> Atualizar Entrada'
            : '<i class="fa-solid fa-save"></i> Registrar Entrada';
    }
    if (btnCancelar) btnCancelar.style.display = entradaEditandoId ? 'inline-flex' : 'none';
}

window.cancelarEdicaoEntrada = function() {
    entradaEditandoId = null;
    resetarFormularioEntradaCompleto();
};

function aplicarDataHoraAtualEntrada() {
    if (entData) entData.valueAsDate = new Date();
    if (entHorario) {
        const now = new Date();
        entHorario.value = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    }
}

function resetarMedidasEntrada() {
    if (entComp) entComp.value = '';
    if (entLarg) entLarg.value = '';
    inputsAlt.forEach(input => {
        if (input) input.value = '';
    });
}

function resetarFormularioEntradaCompleto() {
    formEntrada?.reset();
    const caminhaoManual = document.getElementById('entCaminhaoManual');
    if (caminhaoManual) {
        caminhaoManual.value = '';
        caminhaoManual.style.display = 'none';
    }
    const mapaSelect = document.getElementById('entMapaMatoId');
    if (mapaSelect) mapaSelect.value = '';
    atualizarInfoMapaMatoEntrada();
    const funcionariosSelect = document.getElementById('entFuncionariosDescarga');
    if (funcionariosSelect) [...funcionariosSelect.options].forEach(option => { option.selected = false; });
    renderizarSeletorFuncionariosDescarga();
    atualizarVisibilidadeDescarga(false);
    ultimaDistribuicaoAutomaticaDescarga = true;
    atualizarDivisaoDescarga(true);
    aplicarDataHoraAtualEntrada();
    atualizarOrigemToraEntrada();
    atualizarEstadoEdicaoEntrada();
    calcularVolumeAtual();
}

function prepararNovaEntradaMesmoEmpreiteiro() {
    if (entRomaneio) entRomaneio.value = '';
    aplicarDataHoraAtualEntrada();
    resetarMedidasEntrada();
    const observacao = document.getElementById('entObservacaoCarga');
    if (observacao) observacao.value = '';
    atualizarOrigemToraEntrada();
    atualizarEstadoEdicaoEntrada();
    calcularVolumeAtual();
    entRomaneio?.focus();
}

function moverFechamentoEntradasParaTopo() {
    const panel = document.getElementById('panelRelatorioConsolidado');
    const table = document.querySelector('#panelListaEntradas .table-container');
    if (panel && table && panel.nextElementSibling !== table) {
        table.parentElement.insertBefore(panel, table);
        panel.style.marginTop = '0';
        panel.style.marginBottom = '16px';
    }
}

function injetarEstiloFechamentosEntrada() {
    if (document.getElementById('fechamentos-entrada-style')) return;
    const style = document.createElement('style');
    style.id = 'fechamentos-entrada-style';
    style.textContent = `
        .fechamentos-salvos-lista {
            max-height: 360px;
            overflow-y: auto;
            display: grid;
            gap: 10px;
            padding-right: 4px;
        }
        .fechamento-folder-card {
            border: 1px solid rgba(234, 179, 8, 0.24);
            background: rgba(234, 179, 8, 0.06);
            border-radius: 10px;
            overflow: hidden;
        }
        .fechamento-folder-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
            padding: 12px;
            cursor: pointer;
            list-style: none;
            user-select: none;
        }
        .fechamento-folder-header::-webkit-details-marker {
            display: none;
        }
        .fechamento-folder-card[open] > .fechamento-folder-header {
            border-bottom: 1px solid rgba(234, 179, 8, 0.2);
        }
        .fechamento-folder-header .fechamento-folder-chevron {
            color: #facc15;
            transition: transform .2s ease;
        }
        .fechamento-folder-card[open] .fechamento-folder-chevron {
            transform: rotate(180deg);
        }
        .fechamento-folder-body {
            padding: 0 12px 12px;
        }
        .fechamento-folder-totals {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
            padding: 10px 0 2px;
            color: var(--text-muted);
            font-size: .8rem;
            font-weight: 800;
        }
        .fechamento-folder-title {
            margin: 0;
            color: #facc15;
            font-size: 0.96rem;
            text-transform: uppercase;
            display: flex;
            align-items: center;
            gap: 8px;
        }
        .fechamento-file-row {
            display: grid;
            grid-template-columns: minmax(170px, 1.2fr) repeat(3, minmax(100px, .7fr)) minmax(210px, auto);
            gap: 10px;
            align-items: center;
            border-top: 1px solid rgba(255,255,255,0.08);
            padding: 10px 0 0;
            margin-top: 10px;
        }
        .fechamento-file-row strong {
            color: white;
            font-size: 0.88rem;
        }
        .fechamento-file-row small {
            color: var(--text-muted);
            display: block;
            margin-top: 2px;
        }
        .fechamento-status-badge {
            display: inline-flex;
            justify-content: center;
            align-items: center;
            min-width: 74px;
            padding: 4px 8px;
            border-radius: 999px;
            font-size: 0.72rem;
            font-weight: 900;
            text-transform: uppercase;
        }
        .fechamento-status-aberto { color: #f87171; background: rgba(239,68,68,.13); border: 1px solid rgba(239,68,68,.3); }
        .fechamento-status-parcial { color: #facc15; background: rgba(250,204,21,.13); border: 1px solid rgba(250,204,21,.32); }
        .fechamento-status-quitado { color: #4ade80; background: rgba(34,197,94,.13); border: 1px solid rgba(34,197,94,.32); }
        @media (max-width: 900px) {
            .fechamento-file-row {
                grid-template-columns: 1fr;
                align-items: stretch;
            }
        }
    `;
    document.head.appendChild(style);
}

function normalizarCodigoRomaneioEntrada(valor) {
    return String(valor || '').trim().toUpperCase().replace(/\s+/g, '');
}

function existeRomaneioEntradaDuplicado(codigo, ignorarId = null) {
    const alvo = normalizarCodigoRomaneioEntrada(codigo);
    if (!alvo) return false;
    return (window.entradasAtuaisLista || []).some(en =>
        en.id !== ignorarId && normalizarCodigoRomaneioEntrada(en.romaneioNum) === alvo
    );
}

function getUsuarioAtualAuditoria() {
    const user = auth.currentUser || {};
    const nomeHeader = document.getElementById('userNameHeader')?.textContent?.trim();
    const nome = window.App?.userName || nomeHeader || user.displayName || user.email || 'Usuario nao identificado';
    return {
        uid: user.uid || null,
        nome: nome,
        email: user.email || null
    };
}

function normalizeText(value) {
    return (value || '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function formatarDataHoraLancamentoEntrada(en = {}) {
    const origem = en.criadoEm || en.createdAt || en.dataCriacao || en.data;
    if (!origem) return 'Data de lancamento nao registrada.';
    const data = String(origem).includes('T') ? new Date(origem) : new Date(`${origem}T${en.horario || '00:00:00'}`);
    if (Number.isNaN(data.getTime())) return 'Data de lancamento nao registrada.';
    return `Lancado no sistema em ${data.toLocaleDateString('pt-BR')} as ${data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
}

function usuarioPodeVerFinanceiroEmpreiteiro() {
    const cargo = normalizeText(window.App?.userRole);
    return cargo === 'gerente'
        || cargo === 'gerente geral'
        || cargo === 'admin'
        || cargo === 'administrador';
}

function aplicarVisibilidadeFinanceiraEntrada() {
    const podeVerEmpreiteiro = usuarioPodeVerFinanceiroEmpreiteiro();
    const cardEmpreiteiro = document.getElementById('entCardFinanceiroEmpreiteiro');
    if (cardEmpreiteiro) cardEmpreiteiro.style.display = podeVerEmpreiteiro ? 'block' : 'none';
}

function temDescarga(en = {}) {
    return en.temDescarregamento === true
        || (Array.isArray(en.responsaveisDescarga) && en.responsaveisDescarga.length > 0)
        || Number(en.totalDescarga || 0) > 0
        || Number(en.valorDescargaM3 || 0) > 0;
}

function entradaCompraAvulsaAtiva() {
    return document.getElementById('entOrigemTora')?.value === 'COMPRA_AVULSA';
}

function atualizarOrigemToraEntrada() {
    const avulsa = entradaCompraAvulsaAtiva();
    const grupoFornecedor = document.getElementById('grupoFornecedorAvulso');
    const grupoValor = document.getElementById('grupoValorAvulso');
    const grupoEmpreiteiro = selectEmpreiteiro?.closest('.input-group');
    const fornecedor = document.getElementById('entFornecedorAvulso');
    const valorAvulso = document.getElementById('entValorAvulso');
    if (grupoFornecedor) grupoFornecedor.style.display = avulsa ? 'flex' : 'none';
    if (grupoValor) grupoValor.style.display = avulsa ? 'flex' : 'none';
    if (grupoEmpreiteiro) grupoEmpreiteiro.style.display = avulsa ? 'none' : 'flex';
    if (selectEmpreiteiro) selectEmpreiteiro.required = !avulsa;
    if (fornecedor) fornecedor.required = avulsa;
    if (valorAvulso) valorAvulso.required = false;
    if (avulsa) {
        if (selectEmpreiteiro) selectEmpreiteiro.value = '';
        const matoSelect = document.getElementById('entMatoSelect');
        if (matoSelect) matoSelect.style.display = 'none';
        if (entMato) entMato.style.display = '';
    }
    calcularVolumeAtual();
}

window.atualizarPermissoesEntrada = function() {
    aplicarVisibilidadeFinanceiraEntrada();
    renderizarEntradas();
    renderizarDescarregamentos();
};

// --- Funções de Máscara Decimal e Conversão ---
function formatDecimalValue(val) {
    if (val === null || val === undefined || val === '') return '';
    let num = parseFloat(val);
    if (isNaN(num)) return '';
    return num.toFixed(2).replace(".", ",");
}

function parseDecimalValue(val) {
    if (val === null || val === undefined || val === '') return 0;
    if (typeof val === 'number') return val;
    let cleanVal = val.toString().replace(/\./g, '').replace(',', '.').trim();
    return parseFloat(cleanVal) || 0;
}

function formatDecimal2Input(e) {
    let value = e.target.value;
    if (!value) {
        e.target.value = "";
        return;
    }
    value = value.replace(/\D/g, "");
    if (!value) {
        e.target.value = "";
        return;
    }
    value = (parseInt(value, 10) / 100).toFixed(2) + "";
    value = value.replace(".", ",");
    e.target.value = value;
}

function descargaTemAdicional(horario) {
    return classificarDiaDescarga(entData?.value).tipo !== 'DIA_UTIL';
}

function valorDescargaManualAtivo() {
    return temDescarregamentoAtivo() && document.getElementById('entValorDescargaManual')?.checked === true;
}

function obterValorDescargaAtual(data) {
    if (!temDescarregamentoAtivo()) return 0;
    if (valorDescargaManualAtivo()) {
        const valorManual = window.parseCurrencyValue
            ? window.parseCurrencyValue(document.getElementById('entValorDescarga')?.value || '0')
            : numeroRegraPagamento(document.getElementById('entValorDescarga')?.value, 0);
        return Math.max(0, Number(valorManual) || 0);
    }
    return obterValorM3Descarga(data);
}

function atualizarValorDescargaPorHorario() {
    if (!temDescarregamentoAtivo()) {
        if (entValorDescarga) entValorDescarga.value = window.formatCurrencyValue ? window.formatCurrencyValue(0) : 'R$ 0,00';
        return 0;
    }
    const classificacao = classificarDiaDescarga(entData?.value);
    const manual = valorDescargaManualAtivo();
    const valorM3 = obterValorDescargaAtual(entData?.value);
    const aviso = document.getElementById('entAvisoDescargaHorario');
    if (entValorDescarga && !manual) entValorDescarga.value = window.formatCurrencyValue ? window.formatCurrencyValue(valorM3) : valorM3.toFixed(2).replace('.', ',');
    if (aviso) {
        aviso.style.color = manual ? '#2563eb' : (classificacao.tipo === 'DIA_UTIL' ? '#0f766e' : '#b45309');
        aviso.textContent = manual
            ? `Valor manual aplicado: ${valorM3.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/m³.`
            : `Regra aplicada: ${classificacao.label} - ${valorM3.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/m³.`;
    }
    return valorM3;
}

function calcularVolumeAtual() {
    const c = parseDecimalValue(entComp?.value) || 0;
    const l = parseDecimalValue(entLarg?.value) || 0;
    
    const valoresAltura = inputsAlt.map(i => parseDecimalValue(i?.value)).filter(v => !isNaN(v) && v > 0);
    
    let mediaAltura = 0;
    let volume = 0;
    
    if (valoresAltura.length > 0) {
        const mediaCalculada = valoresAltura.reduce((a, b) => a + b, 0) / valoresAltura.length;
        mediaAltura = Math.trunc(mediaCalculada * 100) / 100;
    }
    
    if (c > 0 && l > 0 && mediaAltura > 0) {
        volume = c * l * mediaAltura;
    }
    
    if (resVolume) resVolume.textContent = volume.toFixed(2).replace('.', ',') + ' m³';
    if (resInfo) resInfo.textContent = `Altura média: ${formatDecimalValue(mediaAltura)} m (${valoresAltura.length} pontos medidos)`;
    
    // Calculo Financeiro
    let valorMetro = 0;
    let matoSelecionado = {};
    let produtoCarga = document.getElementById('entProdutoCarga')?.value || '';
    if (entradaCompraAvulsaAtiva()) {
        valorMetro = window.parseCurrencyValue ? window.parseCurrencyValue(document.getElementById('entValorAvulso')?.value || '0') : 0;
    } else if(selectEmpreiteiro && selectEmpreiteiro.selectedIndex > 0) {
        matoSelecionado = obterMatoSelecionadoEntrada();
        valorMetro = produtoCarga ? obterValorMatoPorProduto(matoSelecionado, produtoCarga) : 0;
    }
    
    const totalFinanceiro = volume * valorMetro;
    if (resFinanceiro) resFinanceiro.textContent = totalFinanceiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
    if (infoFinanceira) {
        infoFinanceira.textContent = matoSelecionado.nome && produtoCarga
            ? `Acerto: ${formatDecimalValue(volume)} m³ × ${valorMetro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m³ = ${totalFinanceiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})} · ${produtoCarga}`
            : 'Selecione o mato e o produto para aplicar o valor combinado.';
    }
    if (entInfoTarifaEmpreiteiro) {
        if (entradaCompraAvulsaAtiva()) {
            entInfoTarifaEmpreiteiro.textContent = `Compra avulsa: ${valorMetro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m³.`;
            entInfoTarifaEmpreiteiro.dataset.estado = 'ok';
        } else if (matoSelecionado.nome && produtoCarga) {
            const detalheTotal = usuarioPodeVerFinanceiroEmpreiteiro()
                ? ` · ${formatDecimalValue(volume)} m³ × ${valorMetro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m³ = ${totalFinanceiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}`
                : '';
            entInfoTarifaEmpreiteiro.textContent = `Valor aplicado: ${matoSelecionado.nome} · ${produtoCarga} · ${valorMetro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m³${detalheTotal}.`;
            entInfoTarifaEmpreiteiro.dataset.estado = 'ok';
        } else if (matoSelecionado.nome) {
            entInfoTarifaEmpreiteiro.textContent = 'Selecione o produto para aplicar a tarifa correta.';
            entInfoTarifaEmpreiteiro.dataset.estado = 'alerta';
        } else if (selectEmpreiteiro?.selectedIndex > 0) {
            entInfoTarifaEmpreiteiro.textContent = 'Selecione o mato para usar o preço cadastrado corretamente.';
            entInfoTarifaEmpreiteiro.dataset.estado = 'alerta';
        } else {
            entInfoTarifaEmpreiteiro.textContent = 'Selecione o empreiteiro, o mato e o produto para aplicar a tarifa.';
            entInfoTarifaEmpreiteiro.dataset.estado = 'neutro';
        }
    }

    atualizarValorDescargaPorHorario();
    const valorDescargaM3 = obterValorDescargaAtual(entData?.value);
    const totalDescarga = volume * valorDescargaM3;
    if (resDescarga) resDescarga.textContent = totalDescarga.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
    if (infoDescarga) {
        const regra = classificarDiaDescarga(entData?.value);
        infoDescarga.textContent = `${formatDecimalValue(volume)} m³ x ${valorDescargaM3.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m³ (${regra.label})`;
    }

    atualizarDivisaoDescarga();

    aplicarVisibilidadeFinanceiraEntrada();
    return { volume, mediaAltura, pontos: valoresAltura.length, comp: c, larg: l, valorMetro, totalFinanceiro, valorDescargaM3, totalDescarga, mato: matoSelecionado.nome || '', produtoCarga };
}

async function carregarEntradas() {
    if (!listaEntradas && !listaDescarregamentos) return;

    if (entradasUnsubscribe) {
        renderizarEntradas();
        renderizarDescarregamentos();
        return;
    }

    entradasCarregadas = false;
    entradasComErro = false;
    if (listaEntradas) {
        listaEntradas.innerHTML = '<tr><td colspan="7" style="text-align:center;"><span class="saw-loader" aria-hidden="true"></span> Carregando entradas...</td></tr>';
    }
    if (listaDescarregamentos) {
        listaDescarregamentos.innerHTML = '<tr><td colspan="9" style="text-align:center;"><span class="saw-loader" aria-hidden="true"></span> Carregando descarregamentos...</td></tr>';
    }

    try {
        entradasUnsubscribe = onSnapshot(collection(db, 'entradas'), (querySnapshot) => {
            window.entradasAtuaisLista = [];
            entradasCarregadas = true;
            entradasComErro = false;
            const idsAtuais = new Set();
            querySnapshot.forEach(docSnap => {
                idsAtuais.add(docSnap.id);
                window.entradasAtuaisLista.push({ id: docSnap.id, ...docSnap.data() });
            });

            entradasSelecionadas.forEach(id => {
                if (!idsAtuais.has(id)) entradasSelecionadas.delete(id);
            });

            const checkAll = document.getElementById('checkAllEntradas');
            if (checkAll) checkAll.checked = false;
            renderizarEntradas();
            renderizarDescarregamentos();
        }, (error) => {
            console.error(error);
            entradasCarregadas = true;
            entradasComErro = true;
            renderizarErroEntradas();
            renderizarErroDescarregamentos();
        });
    } catch (error) {
        console.error(error);
        entradasCarregadas = true;
        entradasComErro = true;
        renderizarErroEntradas();
        renderizarErroDescarregamentos();
    }
}

function renderizarErroEntradas() {
    if (!listaEntradas) return;
    listaEntradas.innerHTML = `
        <tr>
            <td colspan="7" style="text-align:center; color:var(--danger-color); padding:18px;">
                Não foi possível carregar as entradas agora.<br>
                <button type="button" class="btn-secondary" style="margin-top:10px;" onclick="window.recarregarEntradas()">
                    <i class="fa-solid fa-rotate-right"></i> Tentar novamente
                </button>
            </td>
        </tr>`;
}

function renderizarErroDescarregamentos() {
    if (!listaDescarregamentos) return;
    renderDescarregamentosId += 1;
    listaDescarregamentos.innerHTML = `
        <tr>
            <td colspan="9" style="text-align:center; color:var(--danger-color); padding:18px;">
                Não foi possível carregar os descarregamentos agora.<br>
                <button type="button" class="btn-secondary" style="margin-top:10px;" onclick="window.recarregarEntradas()">
                    <i class="fa-solid fa-rotate-right"></i> Tentar novamente
                </button>
            </td>
        </tr>`;
    atualizarResumoDescarregamento([]);
    atualizarSelecaoDescarregamento([]);
}

window.recarregarEntradas = async function() {
    if (typeof entradasUnsubscribe === 'function') {
        entradasUnsubscribe();
        entradasUnsubscribe = null;
    }
    await carregarEntradas();
};

function renderizarEntradas() {
    if(!listaEntradas) return;
    listaEntradas.innerHTML = '';
    
    const filtroNome = filtroEntradasNome ? filtroEntradasNome.value.toLowerCase().trim() : '';
    const dataInicio = document.getElementById('filtroEntradasDataInicio')?.value || '';
    const dataFim = document.getElementById('filtroEntradasDataFim')?.value || '';
    
    const entradas = Array.isArray(window.entradasAtuaisLista) ? window.entradasAtuaisLista : [];
    const filtradas = entradas.filter(en => {
        // Filtro por fornecedor, mato ou romaneio
        const emp = (en.empreiteiroNome || en.fornecedor || '').toLowerCase();
        const mato = (en.mato || '').toLowerCase();
        const romaneio = (en.romaneioNum || '').toLowerCase();
        const bateNome = !filtroNome || emp.includes(filtroNome) || mato.includes(filtroNome) || romaneio.includes(filtroNome);
        
        // Filtro por Período de Data
        let bateData = true;
        if (dataInicio) {
            bateData = bateData && (en.data >= dataInicio);
        }
        if (dataFim) {
            bateData = bateData && (en.data <= dataFim);
        }
        
        return bateNome && bateData;
    });

    if(filtradas.length === 0) {
        listaEntradas.innerHTML = '<tr><td colspan="7" style="text-align:center;">Nenhuma entrada encontrada.</td></tr>';
        atualizarPainelFechamento();
        return;
    }
    
    // Ordenar decrescente pela data e hora de entrada
    filtradas.sort((a,b) => new Date(b.data + 'T' + (b.horario || '00:00')) - new Date(a.data + 'T' + (a.horario || '00:00'))).forEach(en => {
        const tr = document.createElement('tr');
        tr.title = formatarDataHoraLancamentoEntrada(en);
        
        const dtObj = new Date(en.data + 'T12:00:00'); // hack para timezone
        const dtStr = dtObj.toLocaleDateString('pt-BR');
        const valorTotal = en.totalEmpreiteiro ? en.totalEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'}) : 'R$ 0,00';
        const valorDescarga = en.totalDescarga ? en.totalDescarga.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'}) : 'R$ 0,00';
        const financeiroHtml = usuarioPodeVerFinanceiroEmpreiteiro()
            ? `<div style="color:#3498db; font-size:0.9rem;">Emp.: ${valorTotal}</div>${temDescarga(en) ? `<div style="color:#f59e0b; font-size:0.85rem;">Desc.: ${valorDescarga}</div>` : ''}`
            : (temDescarga(en) ? `<div style="color:#f59e0b; font-size:0.9rem;">Desc.: ${valorDescarga}</div>` : '');
        const isChecked = entradasSelecionadas.has(en.id) ? 'checked' : '';
        const autorCriacao = en.criadoPor?.nome || en.usuarioNome || en.autorNome || '';
        const autorAlteracao = en.atualizadoPor?.nome || '';
        const infoAutor = autorAlteracao
            ? `Alterado por ${autorAlteracao}`
            : (autorCriacao ? `Lancado por ${autorCriacao}` : '');
        const infoAutorHtml = infoAutor
            ? `<br><small style="color:#f59e0b; font-size:0.68rem; font-weight:600; letter-spacing:0.2px;"><i class="fa-solid fa-user-pen"></i> ${infoAutor}</small>`
            : '';
        
        tr.innerHTML = `
            <td style="text-align: center;"><input type="checkbox" class="check-entrada" data-id="${en.id}" ${isChecked} style="transform: scale(1.25); cursor: pointer;"></td>
            <td>${dtStr} <br><small style="color:var(--text-muted);">${en.horario || '-'}</small></td>
            <td>
                <strong style="display:block; font-size:1rem; color:var(--text-color); text-transform:uppercase;">${en.empreiteiroNome || en.fornecedor || '-'}</strong>
                <span style="display:inline-block; margin-top:4px; padding:3px 8px; border-radius:6px; background:rgba(245,158,11,0.18); color:#fbbf24; font-weight:900; text-transform:uppercase;">Mato: ${en.mato || '-'}</span><br>
                <small style="color:var(--text-muted);">Rom: ${en.romaneioNum || '-'}</small>
                ${infoAutorHtml}
            </td>
            <td><span class="badge" style="background:#555;">${en.placa}</span><br><small style="color:var(--text-muted);">${en.caminhao || '-'}</small></td>
            <td style="font-size: 0.9em;">
                C: ${formatDecimalValue(en.comp)}m | L: ${formatDecimalValue(en.larg)}m <br>
                A. Média: ${formatDecimalValue(en.mediaAltura)}m
            </td>
            <td>
                <div style="font-size:1.1rem; color:var(--accent-color); font-weight:bold;">${en.volume.toFixed(2).replace('.', ',')} m³</div>
                ${financeiroHtml}
            </td>
            <td>
                <div style="display: flex; gap: 8px; justify-content: center; align-items: center; white-space: nowrap;">
                    <button onclick="window.visualizarEntrada('${en.id}')" class="btn-icon" style="color:var(--accent); font-size:1.1rem; padding: 4px;" title="Visualizar Entrada">
                        <i class="fa-solid fa-eye"></i>
                    </button>
                    <button onclick="window.alterarEntrada('${en.id}')" class="btn-icon" style="color:var(--primary-color); font-size:1.1rem; padding: 4px;" title="Alterar Entrada">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onclick="window.imprimirEntrada('${en.id}')" class="btn-icon" style="color:#3498db; font-size:1.1rem; padding: 4px;" title="Imprimir Comprovante">
                        <i class="fa-solid fa-print"></i>
                    </button>
                    <button onclick="window.baixarPdfEntrada('${en.id}')" class="btn-icon" style="color:#16a34a; font-size:1.1rem; padding: 4px;" title="Baixar PDF">
                        <i class="fa-solid fa-file-pdf"></i>
                    </button>
                    <button onclick="window.enviarEntradaWhatsapp('${en.id}')" class="btn-icon" style="color:#22c55e; font-size:1.1rem; padding: 4px;" title="Enviar WhatsApp">
                        <i class="fa-brands fa-whatsapp"></i>
                    </button>
                    <button onclick="window.deletarEntrada('${en.id}')" class="btn-icon" style="color:var(--danger-color); font-size:1.1rem; padding: 4px;" title="Excluir Registro">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
        listaEntradas.appendChild(tr);
    });

    atualizarPainelFechamento();
}
window.renderizarEntradas = renderizarEntradas;

function getDescargasFiltradas() {
    const filtroNome = filtroDescargaNome ? filtroDescargaNome.value.toLowerCase().trim() : '';
    const dataInicio = document.getElementById('filtroDescargaDataInicio')?.value || '';
    const dataFim = document.getElementById('filtroDescargaDataFim')?.value || '';

    const entradas = Array.isArray(window.entradasAtuaisLista) ? window.entradasAtuaisLista : [];
    return entradas.filter(en => {
        if (!temDescarga(en)) return false;
        const funcionario = (en.criadoPor?.nome || en.usuarioNome || en.autorNome || '').toLowerCase();
        const fornecedor = (en.empreiteiroNome || en.fornecedor || '').toLowerCase();
        const mato = (en.mato || '').toLowerCase();
        const romaneio = (en.romaneioNum || '').toLowerCase();
        const bateNome = !filtroNome || funcionario.includes(filtroNome) || fornecedor.includes(filtroNome) || mato.includes(filtroNome) || romaneio.includes(filtroNome);
        let bateData = true;
        if (dataInicio) bateData = bateData && (en.data >= dataInicio);
        if (dataFim) bateData = bateData && (en.data <= dataFim);
        return bateNome && bateData;
    }).sort((a,b) => new Date(b.data + 'T' + (b.horario || '00:00')) - new Date(a.data + 'T' + (a.horario || '00:00')));
}

function renderizarDescarregamentos() {
    if (!listaDescarregamentos) return;
    const renderId = ++renderDescarregamentosId;
    if (!entradasCarregadas) {
        listaDescarregamentos.innerHTML = '<tr><td colspan="9" style="text-align:center;"><span class="saw-loader" aria-hidden="true"></span> Carregando descarregamentos...</td></tr>';
        return;
    }
    if (entradasComErro) {
        renderizarErroDescarregamentos();
        return;
    }
    const filtradas = getDescargasFiltradas();
    const idsVisiveis = new Set(filtradas.map(en => en.id));
    descargasSelecionadas.forEach(id => {
        if (!idsVisiveis.has(id)) descargasSelecionadas.delete(id);
    });

    if (filtradas.length === 0) {
        listaDescarregamentos.innerHTML = '<tr><td colspan="9" style="text-align:center;">Nenhum descarregamento encontrado para os filtros atuais.</td></tr>';
        atualizarResumoDescarregamento(filtradas);
        atualizarSelecaoDescarregamento(filtradas);
        return;
    }

    listaDescarregamentos.innerHTML = '';
    atualizarResumoDescarregamento(filtradas);
    atualizarSelecaoDescarregamento(filtradas);

    let indice = 0;
    const renderizarLote = () => {
        if (renderId !== renderDescarregamentosId || !listaDescarregamentos) return;
        const fragmento = document.createDocumentFragment();
        const limite = Math.min(indice + 20, filtradas.length);
        for (; indice < limite; indice += 1) {
            const en = filtradas[indice];
        const tr = document.createElement('tr');
        const dtStr = new Date(en.data + 'T12:00:00').toLocaleDateString('pt-BR');
        const funcionario = en.criadoPor?.nome || en.usuarioNome || en.autorNome || '-';
        const isChecked = descargasSelecionadas.has(en.id) ? 'checked' : '';
        tr.innerHTML = `
            <td style="text-align:center;"><input type="checkbox" class="check-descarga" data-id="${en.id}" ${isChecked} style="transform: scale(1.2); cursor:pointer;"></td>
            <td>${dtStr}<br><small style="color:var(--text-muted);">${en.horario || '-'}</small></td>
            <td><strong>${en.empreiteiroNome || en.fornecedor || '-'}</strong><br><small style="color:var(--text-muted);">Mato: ${en.mato || '-'}</small><br><small style="color:var(--text-muted);">Rom: ${en.romaneioNum || '-'}</small></td>
            <td style="font-size: 0.9em;">C: ${formatDecimalValue(en.comp)}m | L: ${formatDecimalValue(en.larg)}m<br>A. Média: ${formatDecimalValue(en.mediaAltura)}m</td>
            <td><span class="badge" style="background:#555;">${en.placa || '-'}</span></td>
            <td style="font-weight:bold; color:var(--accent-color);">${Number(en.volume || 0).toFixed(2).replace('.', ',')} m³</td>
            <td>${Number(en.valorDescargaM3 || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</td>
            <td style="font-weight:bold; color:#f59e0b;">${Number(en.totalDescarga || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</td>
            <td>
                <div style="display: flex; gap: 8px; justify-content: center; align-items: center; white-space: nowrap;">
                    <button onclick="window.visualizarEntrada('${en.id}')" class="btn-icon" style="color:var(--accent); font-size:1.1rem; padding: 4px;" title="Visualizar Descarregamento">
                        <i class="fa-solid fa-eye"></i>
                    </button>
                    <button onclick="window.alterarEntrada('${en.id}')" class="btn-icon" style="color:var(--primary-color); font-size:1.1rem; padding: 4px;" title="Alterar Descarregamento">
                        <i class="fa-solid fa-pen-to-square"></i>
                    </button>
                    <button onclick="window.deletarEntrada('${en.id}')" class="btn-icon" style="color:var(--danger-color); font-size:1.1rem; padding: 4px;" title="Excluir Descarregamento">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </td>
        `;
            fragmento.appendChild(tr);
        }
        listaDescarregamentos.appendChild(fragmento);
        if (indice < filtradas.length) {
            window.requestAnimationFrame(renderizarLote);
        }
    };

    renderizarLote();
}
window.renderizarDescarregamentos = renderizarDescarregamentos;

function atualizarSelecaoDescarregamento(lista = getDescargasFiltradas()) {
    const info = document.getElementById('descargaSelecionadosInfo');
    if (info) info.textContent = `${descargasSelecionadas.size} selecionado(s)`;
    const checkAll = document.getElementById('checkAllDescargas');
    if (checkAll) {
        checkAll.checked = lista.length > 0 && lista.every(en => descargasSelecionadas.has(en.id));
        checkAll.indeterminate = descargasSelecionadas.size > 0 && !checkAll.checked;
    }
}

function atualizarResumoDescarregamento(lista) {
    const totalVolume = lista.reduce((sum, en) => sum + (en.volume || 0), 0);
    const totalValor = lista.reduce((sum, en) => sum + (en.totalDescarga || 0), 0);
    const qtd = document.getElementById('descargaQtdTotal');
    const volume = document.getElementById('descargaVolumeTotal');
    const valor = document.getElementById('descargaValorTotal');
    if (qtd) qtd.textContent = String(lista.length);
    if (volume) volume.textContent = totalVolume.toFixed(2).replace('.', ',') + ' m³';
    if (valor) valor.textContent = totalValor.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
}

function obterMateriaPrimaEntrada(en = {}) {
    return (en.produtoCarga || en.tipoProduto || en.materiaPrima || 'NAO INFORMADO').toString().toUpperCase();
}

function resumirMateriaPrimaEntradas(lista = []) {
    const grupos = lista.reduce((acc, en) => {
        const nome = obterMateriaPrimaEntrada(en);
        if (!acc[nome]) acc[nome] = { qtd: 0, volume: 0 };
        acc[nome].qtd += 1;
        acc[nome].volume += Number(en.volume || 0);
        return acc;
    }, {});
    return Object.entries(grupos)
        .sort((a, b) => b[1].volume - a[1].volume)
        .map(([nome, item]) => `${nome}: ${item.qtd} carga(s) / ${item.volume.toFixed(2).replace('.', ',')} m3`)
        .join(' | ') || 'NAO INFORMADO';
}

window.gerarRelatorioDescarregamento = function() {
    const baseFiltrada = getDescargasFiltradas();
    const listaBase = descargasSelecionadas.size
        ? baseFiltrada.filter(en => descargasSelecionadas.has(en.id))
        : baseFiltrada;
    const lista = listaBase.sort((a,b) => new Date(a.data + 'T' + (a.horario || '00:00')) - new Date(b.data + 'T' + (b.horario || '00:00')));
    if (lista.length === 0) {
        alert("Nenhum descarregamento encontrado. Selecione itens ou ajuste o periodo.");
        return;
    }

    const totalVolume = lista.reduce((sum, en) => sum + (en.volume || 0), 0);
    const totalValor = lista.reduce((sum, en) => sum + (en.totalDescarga || 0), 0);
    const resumoMateriaPrima = resumirMateriaPrimaEntradas(lista);
    const dataInicio = document.getElementById('filtroDescargaDataInicio')?.value;
    const dataFim = document.getElementById('filtroDescargaDataFim')?.value;
    const periodo = descargasSelecionadas.size
        ? `${lista.length} descarregamento(s) selecionado(s)`
        : (dataInicio || dataFim
            ? `${dataInicio ? new Date(dataInicio + 'T12:00:00').toLocaleDateString('pt-BR') : 'Inicio'} a ${dataFim ? new Date(dataFim + 'T12:00:00').toLocaleDateString('pt-BR') : 'Fim'}`
            : 'Periodo geral');

    const rows = lista.map((en, index) => {
        const dtStr = new Date(en.data + 'T12:00:00').toLocaleDateString('pt-BR');
        const funcionario = en.criadoPor?.nome || en.usuarioNome || en.autorNome || '-';
        const materiaPrima = obterMateriaPrimaEntrada(en);
        return `
            <tr>
                <td style="text-align:center;">${index + 1}</td>
                <td>${dtStr} ${en.horario || ''}</td>
                <td>${funcionario}</td>
                <td>${en.romaneioNum || '-'}</td>
                <td><strong>${materiaPrima}</strong></td>
                <td>${en.motorista || '-'}</td>
                <td>${en.placa || '-'}</td>
                <td style="text-align:right;">${(en.volume || 0).toFixed(2).replace('.', ',')} m³</td>
                <td style="text-align:right;">${(en.valorDescargaM3 || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</td>
                <td style="text-align:right; font-weight:bold;">${(en.totalDescarga || 0).toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</td>
            </tr>
        `;
    }).join('');

    const win = window.open('', '_blank');
    win.document.write(`
<html>
<head>
    <title>Relatorio de Descarregamento</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 28px; color: #222; font-size: 12px; }
        h1 { margin: 0; font-size: 18px; text-transform: uppercase; }
        .muted { color: #666; margin-top: 4px; }
        .summary { display: flex; gap: 12px; margin: 18px 0; }
        .box { flex: 1; border: 1px solid #ccc; padding: 12px; text-align: center; }
        .box strong { display:block; margin-top: 5px; font-size: 16px; }
        .materials { border: 1px solid #ddd; background: #fff7d6; padding: 10px 12px; margin: -6px 0 16px; font-weight: bold; }
        table { width: 100%; border-collapse: collapse; }
        th, td { border: 1px solid #ccc; padding: 7px; }
        th { background: #eee; text-align: left; }
        .total td { font-weight: bold; background: #f3f4f6; }
        .signatures { margin-top: 60px; display: flex; justify-content: space-around; }
        .signature { width: 260px; border-top: 1px solid #000; padding-top: 6px; text-align: center; font-weight: bold; }
    </style>
</head>
<body>
    <h1>Relatorio de Descarregamento</h1>
    <div class="muted">Periodo: <strong>${periodo}</strong> | Gerado em ${new Date().toLocaleString('pt-BR')}</div>
    <div class="summary">
        <div class="box">Registros<strong>${lista.length}</strong></div>
        <div class="box">Volume Total<strong>${totalVolume.toFixed(2).replace('.', ',')} m³</strong></div>
        <div class="box">Total a Pagar<strong>${totalValor.toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</strong></div>
    </div>
    <div class="materials">Materia-prima: ${resumoMateriaPrima}</div>
    <table>
        <thead>
            <tr>
                <th>N.</th><th>Data/Hora</th><th>Funcionario</th><th>Romaneio</th><th>Materia-prima</th><th>Motorista</th><th>Placa</th><th>Volume</th><th>Valor/m3</th><th>Total</th>
            </tr>
        </thead>
        <tbody>
            ${rows}
            <tr class="total"><td colspan="7" style="text-align:right;">Total</td><td style="text-align:right;">${totalVolume.toFixed(2).replace('.', ',')} m³</td><td></td><td style="text-align:right;">${totalValor.toLocaleString('pt-BR', {style:'currency', currency:'BRL'})}</td></tr>
        </tbody>
    </table>
    <div class="signatures">
        <div class="signature">Responsavel</div>
        <div class="signature">Funcionario</div>
    </div>
    <script>window.onload = function(){ window.print(); }</script>
</body>
</html>`);
    win.document.close();
};

function atualizarPainelFechamento() {
    const selected = window.entradasAtuaisLista.filter(en => entradasSelecionadas.has(en.id));
    const count = selected.length;
    const totalVolume = selected.reduce((sum, en) => sum + (en.volume || 0), 0);
    const totalPay = selected.reduce((sum, en) => sum + (usuarioPodeVerFinanceiroEmpreiteiro() ? (en.totalEmpreiteiro || 0) : (en.totalDescarga || 0)), 0);
    
    const countBadge = document.getElementById('fechamentoQtdCargas');
    const countText = document.getElementById('fechamentoRegistrosTotal');
    const volText = document.getElementById('fechamentoVolumeTotal');
    const payText = document.getElementById('fechamentoValorTotal');
    
    if (countBadge) countBadge.textContent = `${count} Carga(s) Selecionada(s)`;
    if (countText) countText.textContent = String(count);
    if (volText) volText.textContent = totalVolume.toFixed(2).replace('.', ',') + ' m³';
    if (payText) payText.textContent = totalPay.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
}

function limparSelecaoEntradas() {
    entradasSelecionadas.clear();
    const checkAll = document.getElementById('checkAllEntradas');
    if (checkAll) checkAll.checked = false;
    document.querySelectorAll('.check-entrada').forEach(checkbox => {
        checkbox.checked = false;
    });
    atualizarPainelFechamento();
}

function obterFechamentoExtracaoPorId(id) {
    const fonte = fechamentosSalvosExtracao.length
        ? fechamentosSalvosExtracao
        : obterFechamentosLocais();
    return fonte.find(item => String(item.id) === String(id));
}

function definirPainelFechamentoExtracaoAberto(aberto) {
    const panel = document.getElementById('panelRelatorioConsolidado');
    const button = document.getElementById('btnToggleFechamentoExtracao');
    if (!panel) return;

    const visivel = Boolean(aberto);
    panel.style.display = visivel ? 'block' : 'none';
    panel.dataset.fechamentoAberto = visivel ? 'true' : 'false';
    if (button) {
        button.setAttribute('aria-expanded', String(visivel));
        button.innerHTML = visivel
            ? '<i class="fa-solid fa-chevron-up"></i><span>Ocultar fechamento</span>'
            : '<i class="fa-solid fa-file-invoice-dollar"></i><span>Mostrar fechamento</span>';
    }
}

function atualizarEstadoEdicaoFechamentoExtracao() {
    const aviso = document.getElementById('fechamentoEdicaoAviso');
    const cancelar = document.getElementById('btnCancelarEdicaoFechamento');
    const salvar = document.getElementById('btnSalvarFechamentoExtracao');
    const editando = Boolean(fechamentoExtracaoEditandoId);

    if (aviso) aviso.style.display = editando ? 'inline' : 'none';
    if (cancelar) cancelar.style.display = editando ? 'inline-flex' : 'none';
    if (salvar) {
        salvar.innerHTML = editando
            ? '<i class="fa-solid fa-pen-to-square"></i> Atualizar Fechamento'
            : '<i class="fa-solid fa-folder-plus"></i> Salvar Fechamento';
    }
}

function formatarMoedaEntrada(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function obterStatusFechamento(total, pago) {
    const valorTotal = Number(total || 0);
    const valorPago = Number(pago || 0);
    if (valorPago <= 0) return 'ABERTO';
    if (valorPago + 0.009 >= valorTotal) return 'QUITADO';
    return 'PARCIAL';
}

function obterFechamentosLocais() {
    try {
        return JSON.parse(localStorage.getItem(FECHAMENTOS_SALVOS_KEY) || '[]');
    } catch (_) {
        return [];
    }
}

function salvarFechamentosLocais(lista) {
    fechamentosSalvosExtracao = Array.isArray(lista) ? lista : [];
    localStorage.setItem(FECHAMENTOS_SALVOS_KEY, JSON.stringify(fechamentosSalvosExtracao));
}

async function carregarFechamentosSalvosExtracao() {
    try {
        if (window.FS) {
            const nuvem = await window.FS.getCollection('fechamentos_salvos');
            fechamentosSalvosExtracao = nuvem
                .filter(item => item.tipo === 'EXTRACAO_EMPREITEIRO')
                .sort((a, b) => new Date(b.criadoEm || b.dataGeracao || 0) - new Date(a.criadoEm || a.dataGeracao || 0));
            salvarFechamentosLocais(fechamentosSalvosExtracao);
        } else {
            fechamentosSalvosExtracao = obterFechamentosLocais().filter(item => item.tipo === 'EXTRACAO_EMPREITEIRO');
        }
    } catch (err) {
        console.warn('Fechamentos carregados apenas localmente:', err);
        fechamentosSalvosExtracao = obterFechamentosLocais().filter(item => item.tipo === 'EXTRACAO_EMPREITEIRO');
    }
    renderizarFechamentosSalvosExtracao();
}

function obterSelecionadasFechamentoExtracao() {
    return (window.entradasAtuaisLista || [])
        .filter(en => entradasSelecionadas.has(en.id))
        .sort((a, b) => new Date(a.data + 'T' + (a.horario || '00:00')) - new Date(b.data + 'T' + (b.horario || '00:00')));
}

function montarFechamentoExtracaoSelecionado() {
    const selected = obterSelecionadasFechamentoExtracao();
    if (!selected.length) {
        alert('Selecione as cargas que farão parte do fechamento.');
        return null;
    }

    const pessoas = [...new Set(selected.map(en => (en.empreiteiroNome || en.fornecedor || 'SEM NOME').trim().toUpperCase()))];
    if (pessoas.length > 1) {
        alert('Para salvar em pasta, selecione cargas de apenas um empreiteiro/fornecedor por fechamento.');
        return null;
    }

    const totalVolume = selected.reduce((sum, en) => sum + Number(en.volume || 0), 0);
    const totalValor = selected.reduce((sum, en) => sum + Number(en.totalEmpreiteiro || 0), 0);
    const datas = selected.map(en => en.data).filter(Boolean).sort();
    const usuario = getUsuarioAtualAuditoria();
    const pessoaNome = pessoas[0] || 'SEM NOME';
    const agora = new Date().toISOString();
    const existente = fechamentoExtracaoEditandoId
        ? obterFechamentoExtracaoPorId(fechamentoExtracaoEditandoId)
        : null;
    const id = existente?.id || `fech_ext_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const pagamentos = Array.isArray(existente?.pagamentos) ? [...existente.pagamentos] : [];
    const valorPago = pagamentos.reduce((sum, item) => sum + Number(item.valor || 0), 0);

    return {
        id,
        tipo: 'EXTRACAO_EMPREITEIRO',
        direcao: 'A_PAGAR',
        modulo: 'Conferencia de Cargas',
        pessoaTipo: selected[0]?.compraAvulsa ? 'FORNECEDOR' : 'EMPREITEIRO',
        pessoaId: selected[0]?.empreiteiroId || null,
        pessoaNome,
        pastaNome: pessoaNome,
        periodoInicio: datas[0] || '',
        periodoFim: datas[datas.length - 1] || '',
        dataGeracao: existente?.dataGeracao || agora,
        criadoEm: existente?.criadoEm || agora,
        geradoPor: existente?.geradoPor || usuario,
        totalRegistros: selected.length,
        totalVolume,
        valorTotal: totalValor,
        valorPago,
        saldoRestante: Math.max(0, totalValor - valorPago),
        status: obterStatusFechamento(totalValor, valorPago),
        pagamentos,
        atualizadoEm: agora,
        atualizadoPor: usuario,
        resumoMateriaPrima: resumirMateriaPrimaEntradas(selected),
        itemIds: selected.map(en => en.id),
        itens: selected.map(en => ({
            id: en.id,
            data: en.data || '',
            horario: en.horario || '',
            romaneioNum: en.romaneioNum || '',
            empreiteiroNome: en.empreiteiroNome || en.fornecedor || '',
            mato: en.mato || '',
            materiaPrima: obterMateriaPrimaEntrada(en),
            motorista: en.motorista || '',
            caminhao: en.caminhao || '',
            placa: en.placa || '',
            comp: Number(en.comp || 0),
            larg: Number(en.larg || 0),
            mediaAltura: Number(en.mediaAltura || 0),
            volume: Number(en.volume || 0),
            valorMetroEmpreiteiro: Number(en.valorMetroEmpreiteiro || 0),
            totalEmpreiteiro: Number(en.totalEmpreiteiro || 0)
        }))
    };
}

window.salvarFechamentoExtracao = async function() {
    const fechamento = montarFechamentoExtracaoSelecionado();
    if (!fechamento) return;

    const periodo = `${fechamento.periodoInicio ? new Date(fechamento.periodoInicio + 'T12:00:00').toLocaleDateString('pt-BR') : '-'} a ${fechamento.periodoFim ? new Date(fechamento.periodoFim + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}`;
    const editando = Boolean(fechamentoExtracaoEditandoId);
    const acao = editando ? 'Atualizar fechamento' : 'Salvar fechamento';
    const avisoPagamento = editando && fechamento.valorPago > 0
        ? '\nOs pagamentos já registrados serão mantidos.'
        : '';
    if (!confirm(`${acao} de ${fechamento.pessoaNome}?\nPeriodo: ${periodo}\nTotal: ${formatarMoedaEntrada(fechamento.valorTotal)}${avisoPagamento}`)) return;

    const lista = obterFechamentosLocais().filter(item => item.id !== fechamento.id);
    lista.unshift(fechamento);
    salvarFechamentosLocais(lista);
    fechamentoExtracaoEditandoId = null;
    limparSelecaoEntradas();
    atualizarEstadoEdicaoFechamentoExtracao();
    renderizarFechamentosSalvosExtracao();

    try {
        if (window.FS) await window.FS.setDoc('fechamentos_salvos', fechamento.id, fechamento);
        alert(editando
            ? 'Fechamento atualizado na pasta do empreiteiro/fornecedor.'
            : 'Fechamento salvo na pasta do empreiteiro/fornecedor.');
    } catch (err) {
        console.error('Erro ao salvar fechamento na nuvem:', err);
        alert(editando
            ? 'Fechamento atualizado localmente, mas nao foi possivel sincronizar na nuvem agora.'
            : 'Fechamento salvo localmente, mas nao foi possivel sincronizar na nuvem agora.');
    }
};

function classeStatusFechamento(status) {
    if (status === 'QUITADO') return 'fechamento-status-quitado';
    if (status === 'PARCIAL') return 'fechamento-status-parcial';
    return 'fechamento-status-aberto';
}

function renderizarFechamentosSalvosExtracao() {
    const container = document.getElementById('listaFechamentosSalvosExtracao');
    if (!container) return;

    const busca = normalizeText(document.getElementById('buscaFechamentoExtracao')?.value || '');
    const filtroStatus = document.getElementById('filtroFechamentoStatusExtracao')?.value || 'TODOS';

    let lista = (fechamentosSalvosExtracao.length ? fechamentosSalvosExtracao : obterFechamentosLocais())
        .filter(item => item.tipo === 'EXTRACAO_EMPREITEIRO');

    if (busca) lista = lista.filter(item => normalizeText(item.pessoaNome || item.pastaNome || '').includes(busca));
    if (filtroStatus !== 'TODOS') lista = lista.filter(item => item.status === filtroStatus);

    if (!lista.length) {
        container.innerHTML = '<div style="color:var(--text-muted); padding:14px; text-align:center;">Nenhum fechamento salvo ainda.</div>';
        return;
    }

    const grupos = lista.reduce((acc, item) => {
        const pasta = (item.pastaNome || item.pessoaNome || 'SEM NOME').toUpperCase();
        if (!acc[pasta]) acc[pasta] = [];
        acc[pasta].push(item);
        return acc;
    }, {});

    container.innerHTML = Object.entries(grupos).sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).map(([pasta, itens]) => {
        const totalPasta = itens.reduce((sum, item) => sum + Number(item.valorTotal || 0), 0);
        const saldoPasta = itens.reduce((sum, item) => sum + Number(item.saldoRestante || 0), 0);
        const linhas = itens
            .sort((a, b) => new Date(b.dataGeracao || b.criadoEm || 0) - new Date(a.dataGeracao || a.criadoEm || 0))
            .map(item => {
                const periodo = `${item.periodoInicio ? new Date(item.periodoInicio + 'T12:00:00').toLocaleDateString('pt-BR') : '-'} a ${item.periodoFim ? new Date(item.periodoFim + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}`;
                const status = item.status || obterStatusFechamento(item.valorTotal, item.valorPago);
                return `
                    <div class="fechamento-file-row">
                        <div>
                            <strong>${periodo}</strong>
                            <small>${item.totalRegistros || 0} carga(s) / ${(Number(item.totalVolume || 0)).toFixed(2).replace('.', ',')} m3</small>
                        </div>
                        <div><small>Total</small><strong>${formatarMoedaEntrada(item.valorTotal)}</strong></div>
                        <div><small>Pago</small><strong style="color:#4ade80;">${formatarMoedaEntrada(item.valorPago)}</strong></div>
                        <div><small>Saldo</small><strong style="color:${Number(item.saldoRestante || 0) > 0 ? '#f87171' : '#4ade80'};">${formatarMoedaEntrada(item.saldoRestante)}</strong></div>
                        <div style="display:flex; justify-content:flex-end; align-items:center; gap:7px; flex-wrap:wrap;">
                            <span class="fechamento-status-badge ${classeStatusFechamento(status)}">${status}</span>
                            <button type="button" class="btn-icon" onclick="window.visualizarFechamentoExtracao('${item.id}')" title="Visualizar"><i class="fa-solid fa-eye"></i></button>
                            <button type="button" class="btn-icon" onclick="window.editarFechamentoExtracao('${item.id}')" title="Editar fechamento" style="color:#38bdf8;"><i class="fa-solid fa-pen-to-square"></i></button>
                            <button type="button" class="btn-icon" onclick="window.registrarPagamentoFechamentoExtracao('${item.id}')" title="Registrar pagamento" style="color:#22c55e;"><i class="fa-solid fa-money-bill-transfer"></i></button>
                            <button type="button" class="btn-icon" onclick="window.excluirFechamentoExtracao('${item.id}')" title="Excluir fechamento" style="color:#f87171;"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                `;
            }).join('');

        return `
            <details class="fechamento-folder-card">
                <summary class="fechamento-folder-header">
                    <h4 class="fechamento-folder-title"><i class="fa-solid fa-folder"></i> ${pasta}</h4>
                    <i class="fa-solid fa-chevron-down fechamento-folder-chevron" aria-hidden="true"></i>
                </summary>
                <div class="fechamento-folder-body">
                    <div class="fechamento-folder-totals">
                        <span>${itens.length} fechamento(s)</span>
                        <span>Total: ${formatarMoedaEntrada(totalPasta)}</span>
                        <span>Saldo: ${formatarMoedaEntrada(saldoPasta)}</span>
                    </div>
                    ${linhas}
                </div>
            </details>
        `;
    }).join('');
}

window.editarFechamentoExtracao = function(id) {
    const fechamento = obterFechamentoExtracaoPorId(id);
    if (!fechamento) return alert('Fechamento nao encontrado.');

    if (Array.isArray(fechamento.pagamentos) && fechamento.pagamentos.length) {
        const continuar = confirm('Este fechamento possui pagamentos registrados. Os pagamentos serão mantidos, mas o total poderá mudar conforme as cargas selecionadas. Continuar?');
        if (!continuar) return;
    }

    fechamentoExtracaoEditandoId = fechamento.id;
    entradasSelecionadas.clear();
    const ids = Array.isArray(fechamento.itemIds) && fechamento.itemIds.length
        ? fechamento.itemIds
        : (fechamento.itens || []).map(item => item.id).filter(Boolean);
    ids.forEach(itemId => entradasSelecionadas.add(itemId));

    if (filtroEntradasNome) filtroEntradasNome.value = fechamento.pessoaNome || fechamento.pastaNome || '';
    const dataInicio = document.getElementById('filtroEntradasDataInicio');
    const dataFim = document.getElementById('filtroEntradasDataFim');
    if (dataInicio) dataInicio.value = '';
    if (dataFim) dataFim.value = '';

    window.switchTabEntrada?.('lista');
    definirPainelFechamentoExtracaoAberto(false);
    atualizarEstadoEdicaoFechamentoExtracao();
    renderizarEntradas();
    atualizarPainelFechamento();
    document.querySelector('#panelListaEntradas .table-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.cancelarEdicaoFechamentoExtracao = function() {
    fechamentoExtracaoEditandoId = null;
    limparSelecaoEntradas();
    if (filtroEntradasNome) filtroEntradasNome.value = '';
    const dataInicio = document.getElementById('filtroEntradasDataInicio');
    const dataFim = document.getElementById('filtroEntradasDataFim');
    if (dataInicio) dataInicio.value = '';
    if (dataFim) dataFim.value = '';
    atualizarEstadoEdicaoFechamentoExtracao();
    renderizarEntradas();
};

window.excluirFechamentoExtracao = async function(id) {
    const fechamento = obterFechamentoExtracaoPorId(id);
    if (!fechamento) return alert('Fechamento nao encontrado.');

    const autorizado = window.confirmarExclusaoComSenha
        ? await window.confirmarExclusaoComSenha(`Excluir o fechamento de ${fechamento.pessoaNome || 'empreiteiro'}? Esta ação não apagará as cargas originais.`)
        : confirm(`Excluir o fechamento de ${fechamento.pessoaNome || 'empreiteiro'}? Esta ação não apagará as cargas originais.`);
    if (!autorizado) return;

    try {
        if (window.FS?.deleteDoc) await window.FS.deleteDoc('fechamentos_salvos', id);
    } catch (error) {
        console.error('Erro ao excluir fechamento na nuvem:', error);
        alert('Não foi possível excluir o fechamento na nuvem. Nenhum dado local foi removido.');
        return;
    }

    salvarFechamentosLocais(obterFechamentosLocais().filter(item => item.id !== id));
    fechamentosSalvosExtracao = fechamentosSalvosExtracao.filter(item => item.id !== id);
    if (fechamentoExtracaoEditandoId === id) window.cancelarEdicaoFechamentoExtracao();
    renderizarFechamentosSalvosExtracao();
    alert('Fechamento excluído. As cargas originais continuam na lista de entradas.');
};

window.registrarPagamentoFechamentoExtracao = async function(id) {
    const lista = obterFechamentosLocais();
    const fechamento = (fechamentosSalvosExtracao.length ? fechamentosSalvosExtracao : lista).find(item => item.id === id);
    if (!fechamento) return alert('Fechamento nao encontrado.');

    const valorTexto = prompt(`Valor pago/recebido para ${fechamento.pessoaNome}:\nSaldo atual: ${formatarMoedaEntrada(fechamento.saldoRestante)}`);
    if (!valorTexto) return;
    const valor = window.parseCurrencyValue ? window.parseCurrencyValue(valorTexto) : Number(String(valorTexto).replace(/\./g, '').replace(',', '.'));
    if (!valor || valor <= 0) return alert('Informe um valor valido.');

    const forma = (prompt('Forma de pagamento: Pix, dinheiro, boleto, transferencia, cheque ou outro', 'PIX') || 'PIX').toUpperCase();
    const obs = prompt('Observacao do pagamento (opcional):', '') || '';
    const usuario = getUsuarioAtualAuditoria();
    const pagamentos = Array.isArray(fechamento.pagamentos) ? [...fechamento.pagamentos] : [];
    pagamentos.push({
        id: `pag_${Date.now()}`,
        data: new Date().toISOString().split('T')[0],
        dataHora: new Date().toISOString(),
        valor,
        forma,
        observacao: obs,
        registradoPor: usuario
    });

    const valorPago = pagamentos.reduce((sum, item) => sum + Number(item.valor || 0), 0);
    const atualizado = {
        ...fechamento,
        pagamentos,
        valorPago,
        saldoRestante: Number(fechamento.valorTotal || 0) - valorPago,
        status: obterStatusFechamento(fechamento.valorTotal, valorPago),
        atualizadoEm: new Date().toISOString(),
        atualizadoPor: usuario
    };

    const locais = lista.filter(item => item.id !== id);
    locais.unshift(atualizado);
    salvarFechamentosLocais(locais);
    fechamentosSalvosExtracao = fechamentosSalvosExtracao.filter(item => item.id !== id);
    fechamentosSalvosExtracao.unshift(atualizado);
    renderizarFechamentosSalvosExtracao();

    try {
        if (window.FS) await window.FS.setDoc('fechamentos_salvos', id, atualizado);
        alert('Pagamento registrado no fechamento.');
    } catch (err) {
        console.error('Erro ao sincronizar pagamento do fechamento:', err);
        alert('Pagamento registrado localmente, mas nao foi possivel sincronizar na nuvem agora.');
    }
};

// Quita de uma vez todos os fechamentos de empreiteiro com saldo, registrando o pagamento do saldo como PIX.
// Não apaga nada: cada fechamento ganha um pagamento no histórico (auditável).
window.quitarTodosFechamentosExtracaoPix = async function() {
    const base = (fechamentosSalvosExtracao.length ? fechamentosSalvosExtracao : obterFechamentosLocais())
        .filter(item => item.tipo === 'EXTRACAO_EMPREITEIRO');
    const pendentes = base.filter(item => item.status !== 'QUITADO' && Number(item.valorTotal || 0) - Number(item.valorPago || 0) > 0.009);
    if (!pendentes.length) return alert('Todos os fechamentos já estão quitados.');
    const total = pendentes.reduce((s, f) => s + (Number(f.valorTotal || 0) - Number(f.valorPago || 0)), 0);
    const msg = `Marcar ${pendentes.length} fechamento(s) como PAGOS via PIX?\nTotal a registrar: ${formatarMoedaEntrada(total)}\n\nCada fechamento recebe um pagamento do saldo restante, com a data de hoje.`;
    const ok = window.confirmarExclusaoComSenha
        ? await window.confirmarExclusaoComSenha(msg, 'Digite sua senha operacional para confirmar os pagamentos:')
        : confirm(msg);
    if (!ok) return;

    const usuario = getUsuarioAtualAuditoria();
    const hoje = new Date().toISOString().split('T')[0];
    const atualizados = pendentes.map(f => {
        const saldo = Number(f.valorTotal || 0) - Number(f.valorPago || 0);
        const pagamentos = [...(Array.isArray(f.pagamentos) ? f.pagamentos : []), {
            id: `pag_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            data: hoje, dataHora: new Date().toISOString(), valor: saldo, forma: 'PIX',
            observacao: 'Quitado em lote (todos os fechamentos pagos via PIX)', registradoPor: usuario
        }];
        const valorPago = pagamentos.reduce((s, p) => s + Number(p.valor || 0), 0);
        return { ...f, pagamentos, valorPago, saldoRestante: Number(f.valorTotal || 0) - valorPago,
            status: obterStatusFechamento(f.valorTotal, valorPago), atualizadoEm: new Date().toISOString(), atualizadoPor: usuario };
    });
    const porId = new Map(atualizados.map(f => [f.id, f]));
    const outros = obterFechamentosLocais().filter(f => f.tipo !== 'EXTRACAO_EMPREITEIRO');
    salvarFechamentosLocais([...base.map(f => porId.get(f.id) || f), ...outros]);
    fechamentosSalvosExtracao = base.map(f => porId.get(f.id) || f);
    renderizarFechamentosSalvosExtracao();

    let falhas = 0;
    if (window.FS) {
        for (const f of atualizados) {
            try { await window.FS.setDoc('fechamentos_salvos', f.id, f); } catch (err) { falhas++; console.error('Quitar fechamento', f.id, err); }
        }
    }
    alert(falhas
        ? `${atualizados.length - falhas} fechamento(s) quitados na nuvem; ${falhas} ficaram só neste computador. Tente de novo mais tarde.`
        : `${atualizados.length} fechamento(s) marcados como pagos via PIX.`);
};

window.visualizarFechamentoExtracao = function(id) {
    const fechamento = (fechamentosSalvosExtracao.length ? fechamentosSalvosExtracao : obterFechamentosLocais()).find(item => item.id === id);
    if (!fechamento) return alert('Fechamento nao encontrado.');

    const periodo = `${fechamento.periodoInicio ? new Date(fechamento.periodoInicio + 'T12:00:00').toLocaleDateString('pt-BR') : '-'} a ${fechamento.periodoFim ? new Date(fechamento.periodoFim + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}`;
    const rows = (fechamento.itens || []).map((en, index) => `
        <tr>
            <td>${index + 1}</td>
            <td>${en.data ? new Date(en.data + 'T12:00:00').toLocaleDateString('pt-BR') : '-'} ${en.horario || ''}</td>
            <td>${en.romaneioNum || '-'}</td>
            <td>${en.mato || '-'}</td>
            <td>${en.materiaPrima || '-'}</td>
            <td>${en.placa || '-'}</td>
            <td style="text-align:right;">${Number(en.volume || 0).toFixed(2).replace('.', ',')} m3</td>
            <td style="text-align:right;">${formatarMoedaEntrada(en.valorMetroEmpreiteiro)}</td>
            <td style="text-align:right;">${formatarMoedaEntrada(en.totalEmpreiteiro)}</td>
        </tr>
    `).join('');
    const pagamentos = (fechamento.pagamentos || []).map(p => `
        <tr>
            <td>${p.data ? new Date(p.data + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}</td>
            <td>${p.forma || '-'}</td>
            <td>${p.observacao || '-'}</td>
            <td style="text-align:right;">${formatarMoedaEntrada(p.valor)}</td>
        </tr>
    `).join('') || '<tr><td colspan="4">Nenhum pagamento registrado.</td></tr>';

    const win = window.open('', '_blank');
    win.document.write(`
        <html>
        <head>
            <title>Fechamento - ${fechamento.pessoaNome}</title>
            <style>
                body { font-family: Arial, sans-serif; margin: 28px; color:#222; font-size:12px; }
                h1 { margin:0; font-size:20px; text-transform:uppercase; }
                .muted { color:#666; margin:4px 0 16px; }
                .summary { display:grid; grid-template-columns: repeat(4, 1fr); gap:10px; margin:16px 0; }
                .box { border:1px solid #bbb; padding:10px; border-radius:6px; text-align:center; }
                .box strong { display:block; font-size:16px; margin-top:4px; }
                table { width:100%; border-collapse:collapse; margin-top:12px; }
                th, td { border:1px solid #ccc; padding:7px; }
                th { background:#eee; text-align:left; }
                .paid { color:#15803d; font-weight:bold; }
                .saldo { color:#b91c1c; font-weight:bold; }
            </style>
        </head>
        <body>
            <h1>Fechamento de Extracao</h1>
            <div class="muted">Pasta: <strong>${fechamento.pessoaNome}</strong> | Periodo: <strong>${periodo}</strong> | Status: <strong>${fechamento.status}</strong></div>
            <div class="summary">
                <div class="box">Cargas<strong>${fechamento.totalRegistros || 0}</strong></div>
                <div class="box">Volume<strong>${Number(fechamento.totalVolume || 0).toFixed(2).replace('.', ',')} m3</strong></div>
                <div class="box">Total<strong>${formatarMoedaEntrada(fechamento.valorTotal)}</strong></div>
                <div class="box">Saldo<strong>${formatarMoedaEntrada(fechamento.saldoRestante)}</strong></div>
            </div>
            <p><strong>Materia-prima:</strong> ${fechamento.resumoMateriaPrima || '-'}</p>
            <table><thead><tr><th>N.</th><th>Data</th><th>Romaneio</th><th>Mato</th><th>Materia-prima</th><th>Placa</th><th>Volume</th><th>R$/m3</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
            <h2>Pagamentos</h2>
            <table><thead><tr><th>Data</th><th>Forma</th><th>Observacao</th><th>Valor</th></tr></thead><tbody>${pagamentos}</tbody></table>
            <script>window.onload = function(){ window.print(); }</script>
        </body>
        </html>
    `);
    win.document.close();
};

window.gerarRelatorioConsolidado = function() {
    const selected = window.entradasAtuaisLista.filter(en => entradasSelecionadas.has(en.id));
    if (selected.length === 0) {
        alert("Nenhuma carga selecionada. Por favor, marque as cargas desejadas nos checkboxes da tabela para gerar o relatório.");
        return;
    }
    
    // Ordenar pela ordem cronológica
    selected.sort((a,b) => new Date(a.data + 'T' + (a.horario || '00:00')) - new Date(b.data + 'T' + (b.horario || '00:00')));
    
    const count = selected.length;
    const totalVolume = selected.reduce((sum, en) => sum + (en.volume || 0), 0);
    const totalPay = selected.reduce((sum, en) => sum + (en.totalEmpreiteiro || 0), 0);
    const resumoMateriaPrima = resumirMateriaPrimaEntradas(selected);
    
    const dataInicioInput = document.getElementById('filtroEntradasDataInicio')?.value;
    const dataFimInput = document.getElementById('filtroEntradasDataFim')?.value;
    
    let periodoStr = "Consolidado Geral";
    if (dataInicioInput || dataFimInput) {
        const di = dataInicioInput ? new Date(dataInicioInput + 'T12:00:00').toLocaleDateString('pt-BR') : 'Início';
        const df = dataFimInput ? new Date(dataFimInput + 'T12:00:00').toLocaleDateString('pt-BR') : 'Fim';
        periodoStr = `${di} a ${df}`;
    }
    
    let win = window.open('', '_blank');
    
    let tableRowsHtml = '';
    selected.forEach((en, index) => {
        const dtObj = new Date(en.data + 'T12:00:00');
        const dtStr = dtObj.toLocaleDateString('pt-BR');
        const vTotal = en.totalEmpreiteiro ? en.totalEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'}) : 'R$ 0,00';
        const vMetro = en.valorMetroEmpreiteiro ? en.valorMetroEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'}) : 'R$ 0,00';
        const materiaPrima = obterMateriaPrimaEntrada(en);
        
        tableRowsHtml += `
            <tr>
                <td style="text-align:center;">${index + 1}</td>
                <td>${dtStr} ${en.horario || ''}</td>
                <td style="font-weight:bold;">${en.romaneioNum || '-'}</td>
                <td class="empreiteiro-cell"><strong>${en.empreiteiroNome || en.fornecedor || '-'}</strong></td>
                <td class="mato-cell"><strong>${en.mato || '-'}</strong></td>
                <td class="produto-cell"><strong>${materiaPrima}</strong></td>
                <td>${en.motorista || '-'}</td>
                <td style="text-align:center;">
                    <span style="border: 1px solid #777; padding: 2px 5px; border-radius: 3px; font-family: monospace; font-size: 0.85em;">${en.placa}</span>
                    <br><small style="color:#555;">${en.caminhao || '-'}</small>
                </td>
                <td style="text-align:center;">C: ${formatDecimalValue(en.comp)}m | L: ${formatDecimalValue(en.larg)}m | A: ${formatDecimalValue(en.mediaAltura)}m</td>
                <td style="text-align:right; font-weight:bold; color:#27ae60;">${en.volume.toFixed(2).replace('.', ',')} m³</td>
                <td style="text-align:right;">${vMetro}</td>
                <td style="text-align:right; font-weight:bold; color:#2980b9;">${vTotal}</td>
            </tr>
        `;
    });
    
    win.document.write(`
<html>
<head>
    <title>Fechamento de Extração - Empreiteiros</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 30px; color: #333; font-size: 12px; }
        .header-table { width: 100%; border-collapse: collapse; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
        .logo-img { max-height: 60px; max-width: 220px; }
        h1 { margin: 0; font-size: 18px; text-transform: uppercase; letter-spacing: 0.5px; }
        h2 { margin: 5px 0 0 0; font-size: 13px; color: #555; font-weight: normal; }
        .summary-box { display: flex; justify-content: space-between; background: #f9f9f9; border: 1px solid #ddd; border-radius: 6px; padding: 15px; margin-bottom: 20px; }
        .summary-item { text-align: center; flex: 1; }
        .summary-item:not(:last-child) { border-right: 1px solid #ddd; }
        .summary-label { font-size: 11px; color: #666; text-transform: uppercase; }
        .summary-value { font-size: 18px; font-weight: bold; margin-top: 5px; color: #2c3e50; }
        table.records { width: 100%; border-collapse: collapse; margin-top: 10px; }
        table.records th { background: #f2f2f2; border: 1px solid #ccc; padding: 8px; font-weight: bold; text-align: left; font-size: 11px; text-transform: uppercase; }
        table.records td { border: 1px solid #ccc; padding: 8px; font-size: 11px; }
        table.records tr:nth-child(even) { background: #fafafa; }
        .empreiteiro-cell strong, .mato-cell strong { display: block; font-size: 13px; color: #111; text-transform: uppercase; line-height: 1.25; }
        .mato-cell { background: #fff7d6; }
        .produto-cell { background: #eefdf4; color: #166534; }
        .materials { border: 1px solid #ddd; background: #fff7d6; padding: 10px 12px; margin: -8px 0 16px; font-weight: bold; }
        .total-row { font-weight: bold; background: #eef2f5 !important; font-size: 12px; }
        .signatures { margin-top: 60px; display: flex; justify-content: space-around; }
        .signature-line { text-align: center; width: 250px; border-top: 1px solid #000; padding-top: 6px; font-size: 11px; font-weight: bold; text-transform: uppercase; }
        @media print {
            body { margin: 15px; }
            .summary-box { background: none; border: 1px solid #000; }
            table.records th { background: #ddd !important; -webkit-print-color-adjust: exact; }
            .total-row { background: #ddd !important; -webkit-print-color-adjust: exact; }
        }
    </style>
</head>
<body>
    <table class="header-table">
        <tr>
            <td>
                <img src="logo.png" alt="Logo Serraria" class="logo-img" onerror="this.style.display='none'">
            </td>
            <td style="text-align: right;">
                <h1>Relatório de Fechamento de Extração</h1>
                <h2>Período das Cargas: <strong>${periodoStr}</strong></h2>
                <h2>Total de entradas neste relatório: <strong>${count}</strong></h2>
                <h2 style="font-size: 11px; color: #888;">Gerado em: ${new Date().toLocaleString('pt-BR')}</h2>
            </td>
        </tr>
    </table>

    <div class="summary-box">
        <div class="summary-item">
            <div class="summary-label">Total de Cargas</div>
            <div class="summary-value">${count} viagen(s)</div>
        </div>
        <div class="summary-item">
            <div class="summary-label">Volume Total</div>
            <div class="summary-value" style="color:#27ae60;">${totalVolume.toFixed(2).replace('.', ',')} m³</div>
        </div>
        <div class="summary-item">
            <div class="summary-label">Valor Total Fechado</div>
            <div class="summary-value" style="color:#2980b9;">${totalPay.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}</div>
        </div>
    </div>

    <div class="materials">Materia-prima: ${resumoMateriaPrima}</div>

    <table class="records">
        <thead>
            <tr>
                <th style="width: 30px; text-align:center;">Nº</th>
                <th style="width: 80px;">Data/Hora</th>
                <th style="width: 80px; text-align:left;">Nº Romaneio</th>
                <th>Empreiteiro</th>
                <th>Mato</th>
                <th>Materia-prima</th>
                <th>Motorista</th>
                <th style="width: 145px; text-align:center;">Veículo (Placa/Modelo)</th>
                <th style="text-align:center;">Dimensões da Carga</th>
                <th style="width: 70px; text-align:right;">Volume</th>
                <th style="width: 80px; text-align:right;">Preço/m³</th>
                <th style="width: 90px; text-align:right;">Total Geral</th>
            </tr>
        </thead>
        <tbody>
            ${tableRowsHtml}
            <tr class="total-row">
                <td colspan="9" style="text-align: right; text-transform: uppercase;"><strong>Consolidado Geral:</strong></td>
                <td style="text-align: right; font-size:12px; color:#27ae60;">${totalVolume.toFixed(2).replace('.', ',')} m³</td>
                <td></td>
                <td style="text-align: right; font-size:12px; color:#2980b9;">${totalPay.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}</td>
            </tr>
        </tbody>
    </table>

    <div class="signatures">
        <div class="signature-line">
            Assinatura do Responsável
        </div>
        <div class="signature-line">
            Assinatura do Empreiteiro
        </div>
    </div>

    <script>
        window.onload = function() {
            window.print();
        }
    </script>
</body>
</html>
    `);
    win.document.close();
};

function configurarSubmitEntrada() {
    if (!formEntrada || formEntrada.dataset.submitEntradaBound === '1') return;
    formEntrada.dataset.submitEntradaBound = '1';
    formEntrada.addEventListener('submit', async (e) => {
        e.preventDefault();
        const calcData = calcularVolumeAtual();
        
        if (calcData.volume <= 0) {
            alert("O volume calculado é zero. Preencha as medidas.");
            return;
        }
        
        const origemTora = document.getElementById('entOrigemTora')?.value || 'EMPREITEIRO';
        const compraAvulsa = origemTora === 'COMPRA_AVULSA';
        if (!compraAvulsa && !calcData.mato) {
            alert('Selecione o mato correspondente ao valor combinado antes de registrar a entrada.');
            document.getElementById('entMatoSelect')?.focus();
            return;
        }
        const empreiteiroId = compraAvulsa ? null : selectEmpreiteiro.value;
        const fornecedorAvulso = (document.getElementById('entFornecedorAvulso')?.value || '').toUpperCase().trim();
        const empreiteiroNome = compraAvulsa ? fornecedorAvulso : selectEmpreiteiro.options[selectEmpreiteiro.selectedIndex].text;
        const usuarioAuditoria = getUsuarioAtualAuditoria();
        const mapaMato = obterMapaMatoSelecionadoEntrada();
        const temDescarga = temDescarregamentoAtivo();
        let responsaveisDescarga = [];
        if (temDescarga) {
            try {
                if (!idsFuncionariosSelecionadosDescarga().length) {
                    throw new Error('Selecione ao menos um funcionário responsável pelo descarregamento.');
                }
                responsaveisDescarga = montarResponsaveisDescarga(calcData.volume, calcData.valorDescargaM3);
            } catch (error) {
                alert(error.message || 'Revise a divisão do descarregamento entre os funcionários.');
                return;
            }
        }
        
        const transporteSelecionado = obterCaminhaoEntradaSelecionado();
        const novaEntrada = {
            data: document.getElementById('entData').value,
            horario: document.getElementById('entHorario').value,
            origemTora,
            compraAvulsa,
            empreiteiroId: empreiteiroId,
            empreiteiroNome: empreiteiroNome,
            fornecedor: empreiteiroNome,
            mato: (mapaMato?.nome || calcData.mato || (document.getElementById('entMatoSelect')?.style.display !== 'none' ? document.getElementById('entMatoSelect')?.value : entMato?.value) || '').toUpperCase().trim(),
            mapaMatoId: mapaMato?.id || null,
            mapaMatoNome: mapaMato?.nome || null,
            mapaMatoProprietario: mapaMato?.proprietario || null,
            mapaMatoEndereco: mapaMato?.endereco || null,
            produtoCarga: (document.getElementById('entProdutoCarga')?.value || '').toUpperCase().trim(),
            observacaoCarga: (document.getElementById('entObservacaoCarga')?.value || '').toUpperCase().trim(),
            romaneioNum: document.getElementById('entRomaneio').value.toUpperCase().trim(),
            frotaId: transporteSelecionado?.id || null,
            frotaOrigem: transporteSelecionado ? 'CONTROLE_FROTA' : null,
            frotaModelo: transporteSelecionado?.modelo || transporteSelecionado?.caminhao || null,
            motorista: document.getElementById('entMotorista').value.toUpperCase().trim(),
            caminhao: obterModeloCaminhaoEntrada().toUpperCase().trim(),
            placa: document.getElementById('entPlaca').value.toUpperCase().trim(),
            comp: calcData.comp,
            larg: calcData.larg,
            mediaAltura: calcData.mediaAltura,
            pontos: calcData.pontos,
            volume: calcData.volume,
            alturas: inputsAlt.map(i => parseDecimalValue(i?.value) || 0), // Salvar alturas individuais
            valorMetroEmpreiteiro: calcData.valorMetro,
            totalEmpreiteiro: calcData.totalFinanceiro,
            valorDescargaM3: calcData.valorDescargaM3,
            valorDescargaManual: valorDescargaManualAtivo(),
            totalDescarga: calcData.totalDescarga,
            temDescarregamento: temDescarga,
            tipoDiaDescarga: temDescarga ? classificarDiaDescarga(document.getElementById('entData')?.value).tipo : null,
            regraDiaDescarga: temDescarga ? classificarDiaDescarga(document.getElementById('entData')?.value).label : 'SEM DESCARREGAMENTO',
            responsaveisDescarga,
            atualizadoEm: new Date().toISOString()
        };

        if (existeRomaneioEntradaDuplicado(novaEntrada.romaneioNum, entradaEditandoId)) {
            alert(`Já existe uma entrada cadastrada com o romaneio ${novaEntrada.romaneioNum}. Verifique antes de salvar.`);
            document.getElementById('entRomaneio')?.focus();
            return;
        }
        
        const submitBtn = formEntrada.querySelector('button[type="submit"]');
        const textoOriginal = submitBtn.innerHTML;
        const estavaEditandoEntrada = !!entradaEditandoId;
        submitBtn.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Salvando...';
        submitBtn.disabled = true;

        try {
            let entradaSalvaId = entradaEditandoId;
            if (entradaEditandoId) {
                novaEntrada.atualizadoPor = usuarioAuditoria;
                await window.FS.updateDoc('entradas', entradaEditandoId, novaEntrada);
                await sincronizarCreditosDescargaNoRH(entradaEditandoId, novaEntrada);
                alert(`✅ Entrada do Romaneio ${novaEntrada.romaneioNum} (${calcData.volume.toFixed(2).replace('.', ',')}m³) atualizada com sucesso!`);
                entradasSelecionadas.delete(entradaEditandoId); // Clean selection of edited item
                entradaEditandoId = null;
                atualizarEstadoEdicaoEntrada();
            } else {
                novaEntrada.criadoEm = new Date().toISOString();
                novaEntrada.criadoPor = usuarioAuditoria;
                novaEntrada.atualizadoPor = usuarioAuditoria;
                entradaSalvaId = await window.FS.addDoc('entradas', novaEntrada);
                await sincronizarCreditosDescargaNoRH(entradaSalvaId, novaEntrada);
                const valorMensagem = usuarioPodeVerFinanceiroEmpreiteiro()
                    ? calcData.totalFinanceiro.toLocaleString('pt-BR', {style:'currency', currency:'BRL'})
                    : calcData.totalDescarga.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
                const labelMensagem = usuarioPodeVerFinanceiroEmpreiteiro() ? 'Valor empreiteiro' : 'Valor da descarga';
                alert(`✅ Entrada do Romaneio ${novaEntrada.romaneioNum} (${calcData.volume.toFixed(2).replace('.', ',')}m³) registrada com sucesso!\n${labelMensagem}: ${valorMensagem}`);
            }
            
            if (!estavaEditandoEntrada && confirm('Deseja continuar lançando com os mesmos dados deste empreiteiro?')) {
                prepararNovaEntradaMesmoEmpreiteiro();
            } else {
                resetarFormularioEntradaCompleto();
            }
            carregarEntradas();
        } catch (error) {
            console.error(error);
            alert("Erro ao salvar entrada.");
        } finally {
            if(!entradaEditandoId) atualizarEstadoEdicaoEntrada();
            else submitBtn.innerHTML = textoOriginal;
            submitBtn.disabled = false;
        }
    });
}

window.deletarEntrada = async function(id) {
    if(await window.confirmarExclusaoComSenha("Tem certeza que deseja apagar este registro de entrada?")) {
        try {
            const entrada = window.entradasAtuaisLista.find(item => item.id === id) || await window.FS.getDoc('entradas', id);
            if (entrada) await sincronizarCreditosDescargaNoRH(id, { ...entrada, responsaveisDescarga: [] });
            await deleteDoc(doc(db, 'entradas', id));
            entradasSelecionadas.delete(id);
            await carregarEntradas();
        } catch (error) {
            console.error(error);
            alert("Erro ao deletar entrada.");
        }
    }
};

window.visualizarEntrada = function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if(!en) return;
    
    let alturasStr = "Não gravadas individualmente";
    if (en.alturas && Array.isArray(en.alturas)) {
        const metade = en.alturas.length >= 8 ? 4 : 3;
        const formatarLado = valores => valores.map(valor => `${formatDecimalValue(valor)}m`).join(', ');
        alturasStr = `Esq: [${formatarLado(en.alturas.slice(0, metade))}]
Dir: [${formatarLado(en.alturas.slice(metade, metade * 2))}]`;
    }
    const volumeEntrada = Number(en.volume || 0);
    const valorMetroEmpreiteiro = Number(en.valorMetroEmpreiteiro || 0);
    const totalEmpreiteiro = Number(en.totalEmpreiteiro ?? (volumeEntrada * valorMetroEmpreiteiro)) || 0;
    const valorDescargaM3 = Number(en.valorDescargaM3 || 0);
    const totalDescarga = Number(en.totalDescarga ?? (volumeEntrada * valorDescargaM3)) || 0;
    const financeiroDetalhe = usuarioPodeVerFinanceiroEmpreiteiro()
        ? `Produto usado no calculo: ${en.produtoCarga || 'N/A'}
Valor/m3 empreiteiro: ${valorMetroEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}
Calculo empreiteiro: ${formatDecimalValue(volumeEntrada)} m3 x ${valorMetroEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m3
Total a receber: ${totalEmpreiteiro.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}

Valor descarga/m3: ${valorDescargaM3.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}
Calculo descarga: ${formatDecimalValue(volumeEntrada)} m3 x ${valorDescargaM3.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}/m3
Total descarga: ${totalDescarga.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}`
        : `Valor descarga/m3: ${valorDescargaM3.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}
Total descarga: ${totalDescarga.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'})}`;
    
    alert(`Detalhes da Entrada:
Romaneio: ${en.romaneioNum || 'N/A'}
Empreiteiro: ${en.empreiteiroNome || en.fornecedor || 'N/A'}
Mato: ${en.mato || 'N/A'}
Produto da Carga: ${en.produtoCarga || 'N/A'}
Motorista: ${en.motorista || 'N/A'}
Data: ${en.data} ${en.horario || ''}
Caminhão/Placa: ${en.caminhao || 'N/A'} / ${en.placa}

--- MEDIDAS ---
Comprimento: ${formatDecimalValue(en.comp)}m
Largura: ${formatDecimalValue(en.larg)}m
Alturas da Carroceria:
${alturasStr}
Altura Média: ${formatDecimalValue(en.mediaAltura)}m
Volume Total: ${en.volume.toFixed(2).replace('.', ',')}m³

--- FINANCEIRO ---
${financeiroDetalhe}
Observacao: ${en.observacaoCarga || 'N/A'}
`);
};

window.alterarEntrada = async function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if(!en) return;
    entradaEditandoId = id;
    const origemInput = document.getElementById('entOrigemTora');
    if (origemInput) origemInput.value = en.origemTora || (en.compraAvulsa ? 'COMPRA_AVULSA' : 'EMPREITEIRO');
    atualizarOrigemToraEntrada();
    const fornecedorAvulsoInput = document.getElementById('entFornecedorAvulso');
    if (fornecedorAvulsoInput) fornecedorAvulsoInput.value = en.compraAvulsa ? (en.empreiteiroNome || en.fornecedor || '') : '';
    const valorAvulsoInput = document.getElementById('entValorAvulso');
    if (valorAvulsoInput) valorAvulsoInput.value = en.compraAvulsa && window.formatCurrencyValue ? window.formatCurrencyValue(en.valorMetroEmpreiteiro || 0) : '';
    document.getElementById('entData').value = en.data || '';
    document.getElementById('entHorario').value = en.horario || '';
    if(selectEmpreiteiro) {
        selectEmpreiteiro.value = en.empreiteiroId || '';
        preencherDadosEmpreiteiroSelecionado();
    }
    const entMatoSelect = document.getElementById('entMatoSelect');
    if (entMatoSelect && entMatoSelect.style.display !== 'none') {
        entMatoSelect.value = en.mato || '';
    }
    if(entMato) entMato.value = en.mato || '';
    const mapaMatoSelect = document.getElementById('entMapaMatoId');
    if (mapaMatoSelect) {
        renderizarMatosMapaEntrada(en.mapaMatoId || '');
        mapaMatoSelect.value = en.mapaMatoId || '';
        atualizarInfoMapaMatoEntrada();
    }
    const produtoCargaInput = document.getElementById('entProdutoCarga');
    if (produtoCargaInput) produtoCargaInput.value = en.produtoCarga || '';
    if (entMatoSelect) {
        entMatoSelect.dataset.matoManual = en.mato ? '1' : '0';
        if (!en.mato) selecionarMatoPorProduto();
    }
    const observacaoCargaInput = document.getElementById('entObservacaoCarga');
    if (observacaoCargaInput) observacaoCargaInput.value = en.observacaoCarga || '';
    document.getElementById('entRomaneio').value = en.romaneioNum || '';
    const transporteSelecionado = localizarTransporteEntrada(en);
    if (transporteSelecionado) {
        preencherTransporteEntrada(transporteSelecionado);
    } else {
        preencherTransporteEntrada(null);
        document.getElementById('entCaminhaoManual').value = en.caminhao || '';
        document.getElementById('entMotorista').value = en.motorista || '';
        document.getElementById('entPlaca').value = en.placa || '';
    }
    const temDescarga = en.temDescarregamento === true
        || (Array.isArray(en.responsaveisDescarga) && en.responsaveisDescarga.length > 0)
        || Number(en.totalDescarga || 0) > 0
        || Number(en.valorDescargaM3 || 0) > 0;
    atualizarVisibilidadeDescarga(temDescarga);
    await carregarFuncionariosParaDescarga(en.responsaveisDescarga || []);
    document.getElementById('entComp').value = formatDecimalValue(en.comp) || '';
    document.getElementById('entLarg').value = formatDecimalValue(en.larg) || '';
    const valorManualDescarga = document.getElementById('entValorDescargaManual');
    if (valorManualDescarga) valorManualDescarga.checked = en.valorDescargaManual === true || Number(en.valorDescargaM3 || 0) === 0;
    if (entValorDescarga) entValorDescarga.value = window.formatCurrencyValue ? window.formatCurrencyValue(Number(en.valorDescargaM3 || 0)) : formatDecimalValue(Number(en.valorDescargaM3 || 0));
    
    // Carregar alturas individuais se existirem
    if (en.alturas && Array.isArray(en.alturas)) {
        document.getElementById('entAltEsq1').value = formatDecimalValue(en.alturas[0]) || '';
        document.getElementById('entAltEsq2').value = formatDecimalValue(en.alturas[1]) || '';
        document.getElementById('entAltEsq3').value = formatDecimalValue(en.alturas[2]) || '';
        document.getElementById('entAltEsq4').value = formatDecimalValue(en.alturas.length >= 8 ? en.alturas[3] : '') || '';
        const inicioDireita = en.alturas.length >= 8 ? 4 : 3;
        document.getElementById('entAltDir1').value = formatDecimalValue(en.alturas[inicioDireita]) || '';
        document.getElementById('entAltDir2').value = formatDecimalValue(en.alturas[inicioDireita + 1]) || '';
        document.getElementById('entAltDir3').value = formatDecimalValue(en.alturas[inicioDireita + 2]) || '';
        document.getElementById('entAltDir4').value = formatDecimalValue(en.alturas.length >= 8 ? en.alturas[7] : '') || '';
    } else {
        document.getElementById('entAltEsq1').value = '';
        document.getElementById('entAltEsq2').value = '';
        document.getElementById('entAltEsq3').value = '';
        document.getElementById('entAltEsq4').value = '';
        document.getElementById('entAltDir1').value = '';
        document.getElementById('entAltDir2').value = '';
        document.getElementById('entAltDir3').value = '';
        document.getElementById('entAltDir4').value = '';
    }
    
    atualizarEstadoEdicaoEntrada();
    
    if (typeof window.switchTabEntrada === 'function') {
        window.switchTabEntrada('registro');
    }

    window.scrollTo({top: formEntrada.offsetTop - 100, behavior: 'smooth'});
    calcularVolumeAtual();
    if (Array.isArray(en.responsaveisDescarga) && en.responsaveisDescarga.length) {
        ultimaDistribuicaoAutomaticaDescarga = false;
        en.responsaveisDescarga.forEach(responsavel => {
            const campo = document.querySelector(`[data-funcionario-volume="${responsavel.funcionarioId}"]`);
            if (campo) campo.value = formatarNumeroM3Descarga(responsavel.volume);
        });
        atualizarResumoDivisaoDescarga();
    }
};

function gerarHtmlReciboEntrada(en) {
    const dtObj = new Date(en.data + 'T12:00:00');
    const dtStr = dtObj.toLocaleDateString('pt-BR');
    const reciboFinanceiro = usuarioPodeVerFinanceiroEmpreiteiro()
        ? `<br><p><strong>Valor Empreiteiro por M³:</strong> R$ ${(en.valorMetroEmpreiteiro || 0).toFixed(2)}</p>
<p><strong>Total Empreiteiro:</strong> R$ ${(en.totalEmpreiteiro || 0).toFixed(2)}</p>
<p><strong>Valor Descarga por M³:</strong> R$ ${(en.valorDescargaM3 || 0).toFixed(2)}</p>
<h3><strong>TOTAL DESCARGA:</strong> R$ ${(en.totalDescarga || 0).toFixed(2)}</h3>`
        : `<br><p><strong>Valor Descarga por M³:</strong> R$ ${(en.valorDescargaM3 || 0).toFixed(2)}</p>
<h3><strong>TOTAL DESCARGA:</strong> R$ ${(en.totalDescarga || 0).toFixed(2)}</h3>`;
    return `
        <div class="doc-header"><div><img src="logo.png" alt="Serraria" class="doc-logo" onerror="this.style.display='none'"><div style="margin-top:10px; color:#334155; font-size:13px;"><strong>Recibo de Entrada de Toras</strong></div></div><div class="doc-title"><h1>Entrada</h1><p><strong>Romaneio ${en.romaneioNum || 'N/A'}</strong></p></div></div>
        <div class="doc-grid"><div class="doc-card"><h3>Dados Gerais</h3><p><strong>Empreiteiro:</strong> ${en.empreiteiroNome || en.fornecedor || 'N/A'}</p><p><strong>Produto:</strong> ${en.produtoCarga || 'N/A'}</p><p><strong>Mato:</strong> ${en.mato || 'N/A'}</p><p><strong>Motorista:</strong> ${en.motorista || 'N/A'}</p><p><strong>Data/Hora:</strong> ${dtStr} ${en.horario || ''}</p><p><strong>Veiculo:</strong> ${en.caminhao || 'N/A'} - ${en.placa || '-'}</p></div><div class="doc-card"><h3>Medidas</h3><p><strong>Comprimento:</strong> ${formatDecimalValue(en.comp)}m</p><p><strong>Largura:</strong> ${formatDecimalValue(en.larg)}m</p><p><strong>Altura media:</strong> ${formatDecimalValue(en.mediaAltura)}m</p><p><strong>Volume:</strong> <span class="doc-total">${en.volume.toFixed(2).replace('.', ',')} m3</span></p></div></div>
        ${en.observacaoCarga ? `<div class="doc-note"><strong>Observacao da carga:</strong><br>${en.observacaoCarga}</div>` : ''}
        <div class="doc-note">${reciboFinanceiro}</div>
        <div class="doc-signatures"><div>Assinatura</div><div>Conferencia</div></div>`;
}

window.entradaDocActions = {
    current: null,
    set(record) { this.current = record; },
    print() {
        if (!this.current) return;
        const nome = this.current.empreiteiroNome || this.current.fornecedor || 'empreiteiro';
        const docName = window.DocActions.buildDocumentName([nome, this.current.romaneioNum || this.current.id]);
        window.DocActions.printHtml({ title: docName, contentHtml: gerarHtmlReciboEntrada(this.current) });
    },
    pdf() {
        if (!this.current) return;
        const nome = this.current.empreiteiroNome || this.current.fornecedor || 'empreiteiro';
        const docName = window.DocActions.buildDocumentName([nome, this.current.romaneioNum || this.current.id]);
        return window.DocActions.downloadPdf({ title: docName, filename: docName, contentHtml: gerarHtmlReciboEntrada(this.current) });
    },
    whatsapp() {
        if (!this.current) return;
        const nome = this.current.empreiteiroNome || this.current.fornecedor || 'empreiteiro';
        const docName = window.DocActions.buildDocumentName([nome, this.current.romaneioNum || this.current.id]);
        return window.DocActions.sendWhatsApp({ title: docName, filename: docName, message: `Segue o recibo de entrada ${docName}.`, contentHtml: gerarHtmlReciboEntrada(this.current) });
    }
};

window.imprimirEntrada = function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if(!en) return;
    const dtObj = new Date(en.data + 'T12:00:00');
    const dtStr = dtObj.toLocaleDateString('pt-BR');
    const reciboFinanceiro = usuarioPodeVerFinanceiroEmpreiteiro()
        ? `<br><p><strong>Valor Empreiteiro por M³:</strong> R$ ${(en.valorMetroEmpreiteiro || 0).toFixed(2)}</p>
<p><strong>Total Empreiteiro:</strong> R$ ${(en.totalEmpreiteiro || 0).toFixed(2)}</p>
<p><strong>Valor Descarga por M³:</strong> R$ ${(en.valorDescargaM3 || 0).toFixed(2)}</p>
<h3><strong>TOTAL DESCARGA:</strong> R$ ${(en.totalDescarga || 0).toFixed(2)}</h3>`
        : `<br><p><strong>Valor Descarga por M³:</strong> R$ ${(en.valorDescargaM3 || 0).toFixed(2)}</p>
<h3><strong>TOTAL DESCARGA:</strong> R$ ${(en.totalDescarga || 0).toFixed(2)}</h3>`;
    let win = window.open('', '_blank');
    win.document.write(`
<html><head><title>Imprimir Recibo de Entrada</title>
<style>body{font-family: Arial, sans-serif; padding: 20px;} table{width: 100%; border-collapse: collapse; margin-top: 20px;} th, td{border: 1px solid #ccc; padding: 8px; text-align: left;}</style>
</head><body>
<h2>Recibo de Entrada de Toras</h2>
<p><strong>Nº Romaneio:</strong> ${en.romaneioNum || 'N/A'}</p>
<p><strong>Empreiteiro:</strong> ${en.empreiteiroNome || en.fornecedor || 'N/A'}</p>
<p><strong>Motorista:</strong> ${en.motorista || 'N/A'}</p>
<p><strong>Data/Hora:</strong> ${dtStr} ${en.horario || ''}</p>
<p><strong>Veículo:</strong> ${en.caminhao || 'N/A'} - Placa: ${en.placa}</p>
<table><tr><th>Comprimento</th><th>Largura</th><th>Altura Média</th><th>Volume (m³)</th></tr>
<tr><td>${formatDecimalValue(en.comp)}m</td><td>${formatDecimalValue(en.larg)}m</td><td>${formatDecimalValue(en.mediaAltura)}m</td><td><strong>${en.volume.toFixed(2).replace('.', ',')}</strong></td></tr></table>
${reciboFinanceiro}
<br><br><br>
<div style="text-align:center; width: 300px; border-top: 1px solid #000; margin: 0 auto;">Assinatura</div>
</body></html>
    `);
    win.document.close();
    win.print();
};

window.imprimirEntrada = function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if (!en) return;
    window.entradaDocActions.set(en);
    window.entradaDocActions.print();
};

window.baixarPdfEntrada = function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if (!en) return;
    window.entradaDocActions.set(en);
    window.entradaDocActions.pdf();
};

window.enviarEntradaWhatsapp = function(id) {
    const en = window.entradasAtuaisLista.find(e => e.id === id);
    if (!en) return;
    window.entradaDocActions.set(en);
    window.entradaDocActions.whatsapp();
};

window.switchTabEntrada = function(tabName) {
    const subTabs = ['registro', 'lista', 'descarregamento', 'empreiteiros'];
    const canAccess = (name) => !window.hasSubsectionPermission || window.hasSubsectionPermission('view-entrada', name);
    if (!canAccess(tabName)) {
        const fallback = subTabs.find(canAccess);
        if (!fallback) {
            alert('Seu usuario nao tem permissao para acessar telas internas de Entrada de Toras.');
            return;
        }
        tabName = fallback;
    }

    const tabRegistro = document.getElementById('btnTabEntradaRegistro');
    const tabLista = document.getElementById('btnTabEntradaLista');
    const tabDescarregamento = document.getElementById('btnTabEntradaDescarregamento');
    const tabEmpreiteiros = document.getElementById('btnTabEntradaEmpreiteiros');

    const cardEntrada = document.getElementById('cardFormEntrada');
    const panelEntradas = document.getElementById('panelListaEntradas');
    const panelDescargas = document.getElementById('panelDescarregamentos');
    const cardEmp = document.getElementById('cardFormEmpreiteiro');
    const panelEmp = document.getElementById('panelListaEmpreiteiros');
    
    const gridLayout = document.getElementById('gridEntradasGeralLayout');
    const colEsquerda = gridLayout ? gridLayout.querySelector('.form-column-left') : null;
    const colDireita = gridLayout ? gridLayout.querySelector('.table-column-right') : null;

    if (!tabRegistro || !tabLista || !tabDescarregamento || !tabEmpreiteiros || !cardEntrada || !panelEntradas || !panelDescargas || !cardEmp || !panelEmp || !gridLayout || !colEsquerda || !colDireita) return;

    tabRegistro.style.display = canAccess('registro') ? 'flex' : 'none';
    tabLista.style.display = canAccess('lista') ? 'flex' : 'none';
    tabDescarregamento.style.display = canAccess('descarregamento') ? 'flex' : 'none';
    tabEmpreiteiros.style.display = canAccess('empreiteiros') ? 'flex' : 'none';

    // Reset styles
    tabRegistro.style.color = 'var(--text-muted)';
    tabRegistro.style.borderBottom = 'none';
    tabLista.style.color = 'var(--text-muted)';
    tabLista.style.borderBottom = 'none';
    tabDescarregamento.style.color = 'var(--text-muted)';
    tabDescarregamento.style.borderBottom = 'none';
    tabEmpreiteiros.style.color = 'var(--text-muted)';
    tabEmpreiteiros.style.borderBottom = 'none';

    // Hide all
    cardEntrada.style.display = 'none';
    panelEntradas.style.display = 'none';
    panelDescargas.style.display = 'none';
    cardEmp.style.display = 'none';
    panelEmp.style.display = 'none';

    if (tabName === 'registro') {
        tabRegistro.style.color = 'var(--accent-color)';
        tabRegistro.style.borderBottom = '3px solid var(--accent-color)';
        
        colEsquerda.style.display = 'block';
        colEsquerda.style.maxWidth = '800px';
        colEsquerda.style.margin = '0 auto';
        
        colDireita.style.display = 'none';
        cardEntrada.style.display = 'block';
        
        gridLayout.classList.remove('form-table-grid');
    } else if (tabName === 'lista') {
        tabLista.style.color = 'var(--accent-color)';
        tabLista.style.borderBottom = '3px solid var(--accent-color)';
        
        colEsquerda.style.display = 'none';
        
        colDireita.style.display = 'block';
        colDireita.style.width = '100%';
        panelEntradas.style.display = 'flex';
        
        gridLayout.classList.remove('form-table-grid');
    } else if (tabName === 'descarregamento') {
        tabDescarregamento.style.color = 'var(--accent-color)';
        tabDescarregamento.style.borderBottom = '3px solid var(--accent-color)';
        
        colEsquerda.style.display = 'none';
        colDireita.style.display = 'block';
        colDireita.style.width = '100%';
        panelDescargas.style.display = 'block';
        renderizarDescarregamentos();
        
        gridLayout.classList.remove('form-table-grid');
    } else if (tabName === 'empreiteiros') {
        tabEmpreiteiros.style.color = 'var(--accent-color)';
        tabEmpreiteiros.style.borderBottom = '3px solid var(--accent-color)';
        
        colEsquerda.style.display = 'none';
        colEsquerda.style.width = '100%';
        colEsquerda.style.maxWidth = '100%';
        colEsquerda.style.margin = '0 0 16px 0';
        
        colDireita.style.display = 'block';
        colDireita.style.width = '100%';
        panelEmp.style.display = 'block';
        
        gridLayout.classList.remove('form-table-grid');
    }
};

// Inicialização segura
function inicializarModuloEntrada() {
    injetarEstiloEmpreiteiro();
    // Resolver referências dos elementos dinamicamente para garantir que não fiquem nulos
    formEntrada = document.getElementById('formEntrada');
    listaEntradas = document.getElementById('listaEntradas');
    listaDescarregamentos = document.getElementById('listaDescarregamentos');
    filtroEntradasNome = document.getElementById('filtroEntradasNome');
    filtroDescargaNome = document.getElementById('filtroDescargaNome');
    entRomaneio = document.getElementById('entRomaneio');
    entMato = document.getElementById('entMato');
    entComp = document.getElementById('entComp');
    entLarg = document.getElementById('entLarg');
    inputsAlt = [
        document.getElementById('entAltEsq1'), document.getElementById('entAltEsq2'), document.getElementById('entAltEsq3'), document.getElementById('entAltEsq4'),
        document.getElementById('entAltDir1'), document.getElementById('entAltDir2'), document.getElementById('entAltDir3'), document.getElementById('entAltDir4')
    ];
    resVolume = document.getElementById('entResultadoVolume');
    resInfo = document.getElementById('entInfoMedia');
    resFinanceiro = document.getElementById('entResultadoFinanceiro');
    infoFinanceira = document.getElementById('entInfoFinanceira');
    entInfoTarifaEmpreiteiro = document.getElementById('entInfoTarifaEmpreiteiro');
    entValorDescarga = document.getElementById('entValorDescarga');
    resDescarga = document.getElementById('entResultadoDescarga');
    infoDescarga = document.getElementById('entInfoDescarga');
    entData = document.getElementById('entData');
    entHorario = document.getElementById('entHorario');
    carregarTransportesEntrada();

    const cameraRomaneio = document.getElementById('fotoRomaneioEntradaCamera');
    const arquivoRomaneio = document.getElementById('fotoRomaneioEntradaArquivo');
    document.getElementById('btnFotoRomaneioEntrada')?.addEventListener('click', () => cameraRomaneio?.click());
    document.getElementById('btnAnexarRomaneioEntrada')?.addEventListener('click', () => arquivoRomaneio?.click());
    [cameraRomaneio, arquivoRomaneio].forEach(input => input?.addEventListener('change', () => {
        const file = input.files?.[0];
        input.value = '';
        if (file) lerFotoRomaneioEntrada(file);
    }));

    const transporteEntradaSelect = document.getElementById('entCaminhao');
    if (transporteEntradaSelect) {
        transporteEntradaSelect.addEventListener('change', event => {
            const transporte = transportesEntradaAtuais.find(item => item.chave === event.target.value);
            if (event.target.value === '__MANUAL__') {
                preencherTransporteEntrada(null);
            } else if (transporte) {
                preencherTransporteEntrada(transporte);
            }
        });
    }
    ['entMotorista', 'entCaminhaoManual', 'entPlaca', 'entComp', 'entLarg', 'entAltEsq1', 'entAltEsq2', 'entAltEsq3', 'entAltEsq4', 'entAltDir1', 'entAltDir2', 'entAltDir3', 'entAltDir4'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', () => {
                if (aplicandoTransporteEntrada) return;
                const select = document.getElementById('entCaminhao');
                const manual = document.getElementById('entCaminhaoManual');
                if (id === 'entCaminhaoManual') {
                    if (select) select.value = '__MANUAL__';
                    if (manual) manual.style.display = 'block';
                }
            });
        }
    });
    document.addEventListener('frotaUpdated', () => {
        carregarTransportesEntrada(document.getElementById('entCaminhao')?.value || '');
    });
    configurarToggleDescarga();
    atualizarVisibilidadeDescarga(false);
    configurarSubmitEntrada();
    moverFechamentoEntradasParaTopo();
    injetarEstiloFechamentosEntrada();
    definirPainelFechamentoExtracaoAberto(false);
    atualizarEstadoEdicaoFechamentoExtracao();
    atualizarEstadoEdicaoEntrada();
    carregarFechamentosSalvosExtracao();
    carregarRegrasPagamentoDescarga();
    carregarFuncionariosParaDescarga();

    const btnCancelarEdicaoEntrada = document.getElementById('btnCancelarEdicaoEntrada');
    if (btnCancelarEdicaoEntrada) {
        btnCancelarEdicaoEntrada.addEventListener('click', window.cancelarEdicaoEntrada);
    }

    // Forçar letras maiúsculas em tempo real nos campos de texto
    ['empNome', 'empMato', 'entRomaneio', 'entMato', 'entFornecedorAvulso', 'entMotorista', 'entCaminhaoManual', 'entPlaca', 'entObservacaoCarga'].forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', window.forceUppercaseInput);
        }
    });
    
    // Aplicar máscara decimal com 2 casas e escuta de cálculo em tempo real nas medidas
    const decimalInputs = [entComp, entLarg, ...inputsAlt];
    decimalInputs.forEach(input => {
        if(input) {
            input.addEventListener('input', formatDecimal2Input);
            input.addEventListener('input', calcularVolumeAtual);
        }
    });

    if(selectEmpreiteiro) {
        selectEmpreiteiro.addEventListener('change', () => {
            preencherDadosEmpreiteiroSelecionado();
            calcularVolumeAtual();
        });
    }
    const entMatoSelect = document.getElementById('entMatoSelect');
    if (entMatoSelect) {
        entMatoSelect.addEventListener('change', () => {
            entMatoSelect.dataset.matoManual = '1';
            if (entMato) entMato.value = entMatoSelect.value;
            calcularVolumeAtual();
        });
    }
    const entMapaMatoId = document.getElementById('entMapaMatoId');
    if (entMapaMatoId) entMapaMatoId.addEventListener('change', aplicarMapaMatoSelecionadoEntrada);
    if(entValorDescarga) {
        entValorDescarga.addEventListener('input', event => {
            if (window.formatCurrencyInput) window.formatCurrencyInput(event);
            const valorManual = document.getElementById('entValorDescargaManual');
            if (valorManual) valorManual.checked = true;
            calcularVolumeAtual();
        });
    }
    const valorManualDescarga = document.getElementById('entValorDescargaManual');
    if (valorManualDescarga) valorManualDescarga.addEventListener('change', () => {
        calcularVolumeAtual();
    });
    if (entData) entData.addEventListener('change', calcularVolumeAtual);
    const funcionariosDescargaSelect = document.getElementById('entFuncionariosDescarga');
    if (funcionariosDescargaSelect) funcionariosDescargaSelect.addEventListener('change', () => {
        ultimaDistribuicaoAutomaticaDescarga = true;
        atualizarResumoFuncionariosDescarga();
        atualizarDivisaoDescarga(true);
    });
    configurarSeletorFuncionariosDescarga();
    const btnDividirDescargaIgual = document.getElementById('btnDividirDescargaIgual');
    if (btnDividirDescargaIgual) btnDividirDescargaIgual.addEventListener('click', distribuirMetrosDescargaIgualmente);
    const entOrigemTora = document.getElementById('entOrigemTora');
    if (entOrigemTora) entOrigemTora.addEventListener('change', atualizarOrigemToraEntrada);
    const entValorAvulso = document.getElementById('entValorAvulso');
    if (entValorAvulso) {
        entValorAvulso.addEventListener('input', window.formatCurrencyInput);
        entValorAvulso.addEventListener('input', calcularVolumeAtual);
    }
    if(entHorario) {
        entHorario.addEventListener('input', calcularVolumeAtual);
        entHorario.addEventListener('change', calcularVolumeAtual);
    }
    const entProdutoCarga = document.getElementById('entProdutoCarga');
    if (entProdutoCarga) entProdutoCarga.addEventListener('change', () => {
        selecionarMatoPorProduto();
        calcularVolumeAtual();
    });

    carregarMatosMapaEntrada();
    document.addEventListener('mapa:updated', () => carregarMatosMapaEntrada(document.getElementById('entMapaMatoId')?.value || ''));

    // Eventos de Busca e Filtro de Entradas
    if(filtroEntradasNome) filtroEntradasNome.addEventListener('input', () => {
        if (!fechamentoExtracaoEditandoId) limparSelecaoEntradas();
        renderizarEntradas();
    });
    
    // Eventos de Filtro de Período
    const filtroEntradasDataInicio = document.getElementById('filtroEntradasDataInicio');
    const filtroEntradasDataFim = document.getElementById('filtroEntradasDataFim');
    if(filtroEntradasDataInicio) filtroEntradasDataInicio.addEventListener('change', () => {
        if (!fechamentoExtracaoEditandoId) limparSelecaoEntradas();
        renderizarEntradas();
    });
    if(filtroEntradasDataFim) filtroEntradasDataFim.addEventListener('change', () => {
        if (!fechamentoExtracaoEditandoId) limparSelecaoEntradas();
        renderizarEntradas();
    });

    if(filtroDescargaNome) filtroDescargaNome.addEventListener('input', renderizarDescarregamentos);
    const filtroDescargaDataInicio = document.getElementById('filtroDescargaDataInicio');
    const filtroDescargaDataFim = document.getElementById('filtroDescargaDataFim');
    if(filtroDescargaDataInicio) filtroDescargaDataInicio.addEventListener('change', renderizarDescarregamentos);
    if(filtroDescargaDataFim) filtroDescargaDataFim.addEventListener('change', renderizarDescarregamentos);
    const btnGerarRelatorioDescarga = document.getElementById('btnGerarRelatorioDescarga');
    if(btnGerarRelatorioDescarga) btnGerarRelatorioDescarga.addEventListener('click', window.gerarRelatorioDescarregamento);
    const checkAllDescargas = document.getElementById('checkAllDescargas');
    if (checkAllDescargas) {
        checkAllDescargas.addEventListener('change', (e) => {
            getDescargasFiltradas().forEach(en => {
                if (e.target.checked) descargasSelecionadas.add(en.id);
                else descargasSelecionadas.delete(en.id);
            });
            renderizarDescarregamentos();
        });
    }
    if (listaDescarregamentos) {
        listaDescarregamentos.addEventListener('change', (e) => {
            if (!e.target.classList.contains('check-descarga')) return;
            const id = e.target.dataset.id;
            if (e.target.checked) descargasSelecionadas.add(id);
            else descargasSelecionadas.delete(id);
            atualizarSelecaoDescarregamento();
        });
    }

    // Selecionar tudo
    const checkAll = document.getElementById('checkAllEntradas');
    if (checkAll) {
        checkAll.addEventListener('change', (e) => {
            const checkboxes = listaEntradas.querySelectorAll('.check-entrada');
            checkboxes.forEach(cb => {
                cb.checked = e.target.checked;
                const id = cb.dataset.id;
                if (e.target.checked) {
                    entradasSelecionadas.add(id);
                } else {
                    entradasSelecionadas.delete(id);
                }
            });
            atualizarPainelFechamento();
        });
    }

    // Delegar evento de clique individual para checkboxes de entradas
    if (listaEntradas) {
        listaEntradas.addEventListener('change', (e) => {
            if (e.target.classList.contains('check-entrada')) {
                const id = e.target.dataset.id;
                if (e.target.checked) {
                    entradasSelecionadas.add(id);
                } else {
                    entradasSelecionadas.delete(id);
                    if (checkAll) checkAll.checked = false;
                }
                atualizarPainelFechamento();
            }
        });
    }

    // Botão de gerar relatório consolidado
    const btnGerarConsolidado = document.getElementById('btnGerarRelatorioConsolidado');
    if (btnGerarConsolidado) {
        btnGerarConsolidado.addEventListener('click', window.gerarRelatorioConsolidado);
    }
    const btnSalvarFechamentoExtracao = document.getElementById('btnSalvarFechamentoExtracao');
    if (btnSalvarFechamentoExtracao) {
        btnSalvarFechamentoExtracao.addEventListener('click', window.salvarFechamentoExtracao);
    }
    const btnAtualizarFechamentosExtracao = document.getElementById('btnAtualizarFechamentosExtracao');
    if (btnAtualizarFechamentosExtracao) {
        btnAtualizarFechamentosExtracao.addEventListener('click', carregarFechamentosSalvosExtracao);
    }
    const btnToggleFechamentoExtracao = document.getElementById('btnToggleFechamentoExtracao');
    if (btnToggleFechamentoExtracao) {
        btnToggleFechamentoExtracao.addEventListener('click', () => {
            const panel = document.getElementById('panelRelatorioConsolidado');
            definirPainelFechamentoExtracaoAberto(panel?.dataset.fechamentoAberto !== 'true');
        });
    }
    const btnCancelarEdicaoFechamento = document.getElementById('btnCancelarEdicaoFechamento');
    if (btnCancelarEdicaoFechamento) {
        btnCancelarEdicaoFechamento.addEventListener('click', window.cancelarEdicaoFechamentoExtracao);
    }
    const buscaFechamentoExtracao = document.getElementById('buscaFechamentoExtracao');
    if (buscaFechamentoExtracao) buscaFechamentoExtracao.addEventListener('input', renderizarFechamentosSalvosExtracao);
    const filtroFechamentoStatusExtracao = document.getElementById('filtroFechamentoStatusExtracao');
    if (filtroFechamentoStatusExtracao) filtroFechamentoStatusExtracao.addEventListener('change', renderizarFechamentosSalvosExtracao);

    // Filtros de Empreiteiros
    const filtroEmpreiteirosBusca = document.getElementById('filtroEmpreiteirosBusca');
    if(filtroEmpreiteirosBusca) {
        filtroEmpreiteirosBusca.addEventListener('input', renderizarEmpreiteiros);
    }
    const btnOrdenarEmpreiteiros = document.getElementById('btnOrdenarEmpreiteiros');
    if (btnOrdenarEmpreiteiros) {
        btnOrdenarEmpreiteiros.addEventListener('click', () => {
            ordenarEmpreiteirosAZ = !ordenarEmpreiteirosAZ;
            btnOrdenarEmpreiteiros.style.background = ordenarEmpreiteirosAZ ? 'var(--accent-color)' : '';
            renderizarEmpreiteiros();
        });
    }
    const btnNovoEmpreiteiro = document.getElementById('btnNovoEmpreiteiro');
    if (btnNovoEmpreiteiro) btnNovoEmpreiteiro.addEventListener('click', window.abrirCadastroEmpreiteiro);
    const btnAdicionarMatoEmpreiteiro = document.getElementById('btnAdicionarMatoEmpreiteiro');
    if (btnAdicionarMatoEmpreiteiro) btnAdicionarMatoEmpreiteiro.addEventListener('click', adicionarMatoEmpreiteiro);
    const empMatoInput = document.getElementById('empMato');
    if (empMatoInput) {
        empMatoInput.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                adicionarMatoEmpreiteiro();
            }
        });
    }
    const empMatoValorInput = document.getElementById('empMatoValor');
    ['empMatoValor', 'empMatoValorLenha', 'empMatoValorOutros', 'empMatoValorCorte'].forEach(id => {
        const inputValorMato = document.getElementById(id);
        if (!inputValorMato) return;
        inputValorMato.addEventListener('input', window.formatCurrencyInput);
        inputValorMato.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                event.preventDefault();
                adicionarMatoEmpreiteiro();
            }
        });
    });
    const empMatosLista = document.getElementById('empMatosLista');
    if (empMatosLista) {
        empMatosLista.addEventListener('click', (event) => {
            const button = event.target.closest('button[data-index]');
            if (!button) return;
            const index = Number(button.dataset.index);
            if (button.dataset.action === 'edit') {
                const mato = matosEmpreiteiroEditando[index];
                const input = document.getElementById('empMato');
                const inputValor = document.getElementById('empMatoValor');
                const inputValorLenha = document.getElementById('empMatoValorLenha');
                const inputValorOutros = document.getElementById('empMatoValorOutros');
                const inputValorCorte = document.getElementById('empMatoValorCorte');
                if (input) input.value = mato.nome || '';
                if (inputValor) inputValor.value = window.formatCurrencyValue(mato.valorMetro || 0);
                if (inputValorLenha) inputValorLenha.value = window.formatCurrencyValue(mato.valorLenha || 0);
                if (inputValorOutros) inputValorOutros.value = window.formatCurrencyValue(mato.valorOutros || 0);
                if (inputValorCorte) inputValorCorte.value = window.formatCurrencyValue(mato.valorCorteRemocao || 0);
                input?.focus();
                return;
            }
            matosEmpreiteiroEditando.splice(index, 1);
            renderizarMatosEmpreiteiro();
        });
    }

    // Inicializar data/horário atual padrão no formulário
    if(entData) entData.valueAsDate = new Date();
    if(entHorario) {
        const now = new Date();
        entHorario.value = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');
    }

    atualizarOrigemToraEntrada();
    window.switchTabEntrada('registro');

}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarModuloEntrada);
} else {
    inicializarModuloEntrada();
}

window.SectionLoader?.register('view-entrada', () => Promise.all([
    carregarEmpreiteiros(),
    carregarEntradas()
]));


// Visualizacao 3D da carga de tora (somente leitura): usa as mesmas medidas do calculo de volume.
window.verCargaTora3D = function() {
    const ler = id => parseDecimalValue(document.getElementById(id)?.value) || 0;
    window.abrirCargaTora3D?.({
        comp: ler('entComp'),
        larg: ler('entLarg'),
        altEsq: ['entAltEsq1', 'entAltEsq2', 'entAltEsq3', 'entAltEsq4'].map(ler),
        altDir: ['entAltDir1', 'entAltDir2', 'entAltDir3', 'entAltDir4'].map(ler),
        caminhao: obterModeloCaminhaoEntrada()
    });
};
