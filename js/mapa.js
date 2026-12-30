import { db, collection, getDocs, addDoc, doc, updateDoc, deleteDoc } from './firebase-init.js';
import { parcelasContrato, situacaoPrazoCorte, hectaresDoMato } from './mato-geo-core.mjs?v=2';
import { custoRealMato, parcelasPagasMato } from './mato-custo-core.mjs?v=3';
import { mesclarMatos, lerReferencia, resumoViagens } from './mapa-core.mjs?v=3';
import { hojeISO } from './data-local.js?v=1';

const MAPA_KEY = 'orquestra_mapa_matos';
const MAPA_COLLECTION = 'mapa_matos';
const MAPA_DB_NAME = 'orquestra_mapa_arquivos';
const MAPA_STORE = 'contratos';

let mapaMatos = [];
let mapaEntradas = [];
let mapaLancFin = []; // lancamentos do Financeiro gerados pelas parcelas dos matos
let mapaEmpreiteiros = [];
let mapaContratoTemp = null;
let minhaLocalizacao = null;
let matoSelecionado = null;
let situacaoCarga = 'carregando'; // carregando | ok | sem-nuvem
let formAlterado = false;
const custoAberto = new Set();

function uid() {
    return `mato_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function normalizarTexto(valor = '') {
    return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function escapeHtml(valor = '') {
    return String(valor ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function moedaNumero(valor) {
    const n = Number(String(valor ?? '').replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
}

function coordenadasValidas(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.latitude === '' || item.latitude === null || item.latitude === undefined) return false;
    if (item.longitude === '' || item.longitude === null || item.longitude === undefined) return false;
    const latitude = Number(item.latitude);
    const longitude = Number(item.longitude);
    return Number.isFinite(latitude)
        && Number.isFinite(longitude)
        && latitude >= -90
        && latitude <= 90
        && longitude >= -180
        && longitude <= 180;
}

function calcularDistanciaKm(origem, destino) {
    if (!coordenadasValidas(origem) || !coordenadasValidas(destino)) return null;
    const raioTerraKm = 6371;
    const paraRadiano = valor => Number(valor) * Math.PI / 180;
    const dLat = paraRadiano(Number(destino.latitude) - Number(origem.latitude));
    const dLon = paraRadiano(Number(destino.longitude) - Number(origem.longitude));
    const lat1 = paraRadiano(origem.latitude);
    const lat2 = paraRadiano(destino.latitude);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return raioTerraKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatarDistancia(valor) {
    if (!Number.isFinite(valor)) return '';
    return valor < 10
        ? `${valor.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
        : `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} km`;
}

function formatarNumero(valor, casas = 2) {
    return Number(valor || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas
    });
}

function formatarMoeda(valor) {
    return Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function areaEmHectares(item = {}) {
    const valor = Number(item.areaValor || 0);
    if (!valor) return null;
    const fatores = {
        hectares: 1,
        alqueire_paulista: 2.42,
        alqueire_mineiro: 4.84,
        m2: 0.0001,
        km2: 100
    };
    const fator = fatores[item.areaUnidade];
    return fator ? valor * fator : null;
}

function resumoConversaoArea(item = {}) {
    const digitados = areaEmHectares(item);
    if (!Number.isFinite(digitados)) return 'Esta unidade não tem conversão de área.';
    const hectares = hectaresDoMato(item, digitados);
    return `${formatarNumero(hectares * 10000, 0)} m² | ${formatarNumero(hectares)} ha | ${formatarNumero(hectares / 2.42)} alq. paulista | ${formatarNumero(hectares / 4.84)} alq. mineiro`;
}

function entradaPertenceAoMato(entrada = {}, mato = {}) {
    if (entrada.mapaMatoId && mato.id) return String(entrada.mapaMatoId) === String(mato.id);
    return normalizarTexto(entrada.mato || entrada.mapaMatoNome) === normalizarTexto(mato.nome);
}

function indicadoresDoMato(mato = {}) {
    const entradas = mapaEntradas.filter(item => entradaPertenceAoMato(item, mato));
    const volumeExtraido = entradas.reduce((total, item) => total + Number(item.volume || 0), 0);
    const custoExtracao = entradas.reduce((total, item) => total + Number(item.totalEmpreiteiro || 0), 0);
    const estimado = Number(mato.volumeEstimado || 0);
    const saldoEstimado = estimado > 0 ? Math.max(0, estimado - volumeExtraido) : null;
    return { cargas: entradas.length, volumeExtraido, custoExtracao, saldoEstimado };
}

function atualizarConversaoArea() {
    const painel = document.getElementById('mapaConversaoArea');
    if (!painel) return;
    const item = getFormData();
    painel.textContent = item.areaValor ? resumoConversaoArea(item) : '';
}

function avisarLocalizacao(texto = '', ok = false) {
    const aviso = document.getElementById('mapaMinhaLocalizacaoTexto');
    if (!aviso) return;
    aviso.hidden = !texto;
    aviso.textContent = texto;
    aviso.classList.toggle('ok', ok);
}

function obterMinhaLocalizacao(opcoes = {}) {
    const silencioso = Boolean(opcoes.silencioso);
    const avisar = (texto, ok) => { if (!silencioso) avisarLocalizacao(texto, ok); };
    if (!navigator.geolocation) {
        avisar('Este navegador não informa a localização.');
        return Promise.resolve(null);
    }
    avisar('Procurando sua localização...', true);
    return new Promise(resolve => {
        navigator.geolocation.getCurrentPosition(position => {
            minhaLocalizacao = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude,
                precisaoMetros: Math.round(position.coords.accuracy || 0)
            };
            avisar('');
            renderMapaMatos();
            if (!silencioso) document.dispatchEvent(new CustomEvent('mapa:focar', { detail: minhaLocalizacao }));
            resolve(minhaLocalizacao);
        }, error => {
            avisar(error?.code === 1
                ? 'A localização está bloqueada neste navegador. Para liberar, clique no ícone de localização ou de cadeado no topo da janela e escolha Permitir. O mapa e as rotas funcionam mesmo sem ela.'
                : 'Não foi possível obter sua localização agora. Tente de novo em instantes.');
            resolve(null);
        }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 });
    });
}

function salvarLocal() {
    try {
        localStorage.setItem(MAPA_KEY, JSON.stringify(mapaMatos));
    } catch (error) {
        console.warn('Nao foi possivel salvar mapa localmente:', error);
    }
}

function lerLocal() {
    try {
        return JSON.parse(localStorage.getItem(MAPA_KEY) || '[]');
    } catch {
        return [];
    }
}

function abrirDbArquivos() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(MAPA_DB_NAME, 1);
        request.onupgradeneeded = () => {
            const dbLocal = request.result;
            if (!dbLocal.objectStoreNames.contains(MAPA_STORE)) dbLocal.createObjectStore(MAPA_STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
    });
}

async function salvarContratoLocal(id, file) {
    if (!file) return null;
    const dbLocal = await abrirDbArquivos();
    return new Promise((resolve, reject) => {
        const tx = dbLocal.transaction(MAPA_STORE, 'readwrite');
        tx.objectStore(MAPA_STORE).put({
            name: file.name,
            type: file.type || 'application/octet-stream',
            blob: file,
            updatedAt: new Date().toISOString()
        }, id);
        tx.oncomplete = () => {
            dbLocal.close();
            resolve({ nome: file.name, tipo: file.type || 'arquivo' });
        };
        tx.onerror = () => {
            dbLocal.close();
            reject(tx.error);
        };
    });
}

async function abrirContratoLocal(id) {
    const dbLocal = await abrirDbArquivos();
    return new Promise((resolve, reject) => {
        const tx = dbLocal.transaction(MAPA_STORE, 'readonly');
        const request = tx.objectStore(MAPA_STORE).get(id);
        request.onsuccess = () => {
            dbLocal.close();
            const arquivo = request.result;
            if (!arquivo?.blob) {
                resolve(false);
                return;
            }
            const url = URL.createObjectURL(arquivo.blob);
            window.open(url, '_blank', 'noopener,noreferrer');
            setTimeout(() => URL.revokeObjectURL(url), 60000);
            resolve(true);
        };
        request.onerror = () => {
            dbLocal.close();
            reject(request.error);
        };
    });
}

const numBR = v => (window.numeroBR ? window.numeroBR(v) : (Number(String(v ?? '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.')) || 0));
function lerContratoForm() {
    let poligono = [];
    try { poligono = JSON.parse(document.getElementById('mapaPoligono')?.value || '[]'); } catch (_) { poligono = []; }
    const val = id => document.getElementById(id)?.value || '';
    return {
        poligono: Array.isArray(poligono) ? poligono : [],
        poligonoArquivo: document.getElementById('mapaPoligono')?.dataset.arquivo || '',
        precoMato: numBR(val('mapaPrecoMato')),
        formaPagamento: val('mapaFormaPagamento'),
        parcelas: Math.max(0, parseInt(val('mapaParcelas'), 10) || 0),
        primeiroVencimento: val('mapaPrimeiroVencimento'),
        intervaloDias: Math.max(0, parseInt(val('mapaIntervaloDias'), 10) || 0),
        prazoCorte: val('mapaPrazoCorte'),
        valorEmpreiteiroM3: numBR(val('mapaValorEmpreiteiroM3'))
    };
}
function preencherContratoForm(item = {}) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ''; };
    const moeda = v => (Number(v) > 0 ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '');
    set('mapaPrecoMato', moeda(item.precoMato));
    set('mapaFormaPagamento', item.formaPagamento || '');
    set('mapaParcelas', item.parcelas || '');
    set('mapaPrimeiroVencimento', item.primeiroVencimento || '');
    set('mapaIntervaloDias', item.intervaloDias || '');
    set('mapaPrazoCorte', item.prazoCorte || '');
    set('mapaValorEmpreiteiroM3', moeda(item.valorEmpreiteiroM3));
    const pol = document.getElementById('mapaPoligono');
    if (pol) { pol.value = JSON.stringify(item.poligono || []); pol.dataset.arquivo = item.poligonoArquivo || ''; }
    const contorno = document.getElementById('mapaKmlStatus');
    if (contorno) contorno.textContent = 'Nenhum contorno';
    window.atualizarContratoMato?.();
}

function getFormData() {
    const id = document.getElementById('mapaMatoId')?.value || uid();
    const areaValor = moedaNumero(document.getElementById('mapaAreaValor')?.value);
    const volumeEstimado = moedaNumero(document.getElementById('mapaVolumeEstimado')?.value);
    const distanciaKm = moedaNumero(document.getElementById('mapaDistanciaKm')?.value);
    const custoKm = moedaNumero(document.getElementById('mapaCustoKm')?.value);
    const latitudeValue = document.getElementById('mapaLatitude')?.value;
    const longitudeValue = document.getElementById('mapaLongitude')?.value;
    const latitude = latitudeValue === '' ? null : Number(latitudeValue);
    const longitude = longitudeValue === '' ? null : Number(longitudeValue);
    const empreiteiroSelect = document.getElementById('mapaEmpreiteiroId');
    const empreiteiroOption = empreiteiroSelect?.options[empreiteiroSelect.selectedIndex];

    return {
        id,
        nome: document.getElementById('mapaNomeMato')?.value.trim() || '',
        status: document.getElementById('mapaStatus')?.value || 'EM_ANALISE',
        empreiteiroId: empreiteiroSelect?.value || null,
        empreiteiroNome: empreiteiroSelect?.value ? (empreiteiroOption?.textContent || '').trim() : '',
        proprietario: document.getElementById('mapaProprietario')?.value.trim() || '',
        telefone: document.getElementById('mapaTelefone')?.value.trim() || '',
        email: document.getElementById('mapaEmail')?.value.trim() || '',
        endereco: document.getElementById('mapaEndereco')?.value.trim() || '',
        latitude: Number.isFinite(latitude) ? latitude : null,
        longitude: Number.isFinite(longitude) ? longitude : null,
        areaValor,
        areaUnidade: document.getElementById('mapaAreaUnidade')?.value || 'hectares',
        volumeEstimado,
        distanciaKm,
        custoKm,
        observacoes: document.getElementById('mapaObservacoes')?.value.trim() || '',
        contratoNome: mapaContratoTemp?.name || document.getElementById('mapaContratoNome')?.dataset.nome || '',
        ...lerContratoForm(),
        atualizadoEm: new Date().toISOString()
    };
}

function preencherForm(item = {}) {
    document.getElementById('mapaMatoId').value = item.id || '';
    document.getElementById('mapaNomeMato').value = item.nome || '';
    document.getElementById('mapaStatus').value = item.status || 'EM_ANALISE';
    const empreiteiroSelect = document.getElementById('mapaEmpreiteiroId');
    if (empreiteiroSelect) empreiteiroSelect.value = item.empreiteiroId || '';
    document.getElementById('mapaProprietario').value = item.proprietario || '';
    document.getElementById('mapaTelefone').value = item.telefone || '';
    document.getElementById('mapaEmail').value = item.email || '';
    document.getElementById('mapaEndereco').value = item.endereco || '';
    document.getElementById('mapaLatitude').value = item.latitude ?? '';
    document.getElementById('mapaLongitude').value = item.longitude ?? '';
    document.getElementById('mapaAreaValor').value = item.areaValor || '';
    document.getElementById('mapaAreaUnidade').value = item.areaUnidade || 'hectares';
    document.getElementById('mapaVolumeEstimado').value = item.volumeEstimado || '';
    document.getElementById('mapaDistanciaKm').value = item.distanciaKm || '';
    document.getElementById('mapaCustoKm').value = item.custoKm || '';
    document.getElementById('mapaObservacoes').value = item.observacoes || '';
    const contrato = document.getElementById('mapaContratoNome');
    if (contrato) {
        contrato.textContent = item.contratoNome || 'Nenhum contrato anexado';
        contrato.dataset.nome = item.contratoNome || '';
    }
    mapaContratoTemp = null;
    preencherContratoForm(item);
    atualizarConversaoArea();
}

function queryMapa(item = getFormData()) {
    if (coordenadasValidas(item)) return `${item.latitude},${item.longitude}`;
    // null = localização negada: sem destino, quem chamou mostra o aviso
    return item?.endereco || item?.nome || '';
}

function mapsUrl(item) {
    const q = encodeURIComponent(queryMapa(item));
    return q ? `https://www.google.com/maps/search/?api=1&query=${q}` : '';
}

function earthUrl(item) {
    const q = encodeURIComponent(queryMapa(item));
    return q ? `https://earth.google.com/web/search/${q}` : '';
}

function rotaUrl(item, origem = minhaLocalizacao) {
    const destino = queryMapa(item);
    if (!destino) return '';
    // sem localização liberada, o próprio Google Maps pergunta o ponto de partida
    const partida = coordenadasValidas(origem) ? `&origin=${encodeURIComponent(`${origem.latitude},${origem.longitude}`)}` : '';
    return `https://www.google.com/maps/dir/?api=1${partida}&destination=${encodeURIComponent(destino)}&travelmode=driving`;
}

function formatarArea(item) {
    if (!item.areaValor) return 'Sem medida cadastrada';
    const unidade = {
        hectares: 'ha',
        alqueire_paulista: 'alq. paulista',
        alqueire_mineiro: 'alq. mineiro',
        m2: 'm2',
        km2: 'km2',
        km: 'km',
        pe: 'pe',
        outro: 'outro'
    }[item.areaUnidade] || item.areaUnidade;
    return `${Number(item.areaValor).toLocaleString('pt-BR')} ${unidade}`;
}

function statusLabel(status) {
    return {
        EM_ANALISE: 'Em análise',
        NEGOCIANDO: 'Negociando',
        CONTRATADO: 'Contratado',
        EM_CORTE: 'Em corte',
        FINALIZADO: 'Finalizado'
    }[status] || status || 'Em análise';
}

function distanciaDaLocalizacaoAtual(item) {
    const distancia = calcularDistanciaKm(minhaLocalizacao, item);
    return Number.isFinite(distancia) ? formatarDistancia(distancia) : '';
}

function renderizarEmpreiteirosMapa(valorSelecionado = '') {
    const select = document.getElementById('mapaEmpreiteiroId');
    if (!select) return;
    const atual = valorSelecionado || select.value;
    select.innerHTML = '<option value="">Sem empreiteiro vinculado</option>';
    mapaEmpreiteiros
        .filter(item => item?.id)
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'))
        .forEach(item => {
            const option = document.createElement('option');
            option.value = item.id;
            option.textContent = item.nome || 'Empreiteiro sem nome';
            select.appendChild(option);
        });
    if (atual && [...select.options].some(option => option.value === atual)) select.value = atual;
}

async function carregarEmpreiteirosMapa() {
    try {
        mapaEmpreiteiros = window.FS?.getCollection
            ? await window.FS.getCollection('empreiteiros')
            : (await getDocs(collection(db, 'empreiteiros'))).docs.map(item => ({ id: item.id, ...item.data() }));
        renderizarEmpreiteirosMapa();
    } catch (error) {
        mapaEmpreiteiros = [];
        renderizarEmpreiteirosMapa();
        console.warn('Mapa: nao foi possivel carregar os empreiteiros.', error);
    }
}

async function carregarMapaMatos() {
    const locais = lerLocal();
    if (!mapaMatos.length) mapaMatos = locais;
    renderMapaMatos();

    try {
        const snap = await getDocs(collection(db, MAPA_COLLECTION));
        const nuvem = snap.docs.map(d => {
            const data = d.data() || {};
            return { ...data, id: data.id || d.id, cloudId: d.id, sincronizado: true };
        }).sort((a, b) => String(b.atualizadoEm || '').localeCompare(String(a.atualizadoEm || '')));
        if (nuvem.length) {
            mapaMatos = mesclarMatos(nuvem, lerLocal());
            salvarLocal();
        }
        situacaoCarga = 'ok';
        renderMapaMatos();
    } catch (error) {
        situacaoCarga = 'sem-nuvem';
        renderMapaMatos();
        console.warn('Mapa: usando dados locais. Nuvem indisponivel:', error);
    }

    try {
        mapaEntradas = window.FS?.getCollection
            ? await window.FS.getCollection('entradas')
            : (await getDocs(collection(db, 'entradas'))).docs.map(item => ({ id: item.id, ...item.data() }));
    } catch (error) {
        mapaEntradas = [];
        console.warn('Mapa: nao foi possivel carregar os indicadores das entradas.', error);
    }
    try {
        mapaLancFin = (await window.FS.getCollection('financeiro_lancamentos')).filter(l => l.origem === 'MAPA_MATO_PARCELA');
    } catch (_) {
        mapaLancFin = []; // sem acesso ao Financeiro: vale o que foi marcado no mato
    }
    renderMapaMatos();
}

async function salvarMapaMato(event) {
    event?.preventDefault();
    const data = getFormData();
    if (!data.nome || !data.proprietario || (!data.endereco && !coordenadasValidas(data))) {
        mostrarErroForm('Preencha o nome, o dono e onde fica: clique no mapa ou escreva o endereço.');
        return;
    }
    const botao = document.getElementById('mapaSalvar');
    if (botao?.disabled) return;
    if (botao) { botao.disabled = true; botao.textContent = 'Salvando...'; }

    const index = mapaMatos.findIndex(item => item.id === data.id);
    const original = index >= 0 ? mapaMatos[index] : null;
    const payload = {
        ...original,
        ...data,
        sincronizado: false,
        criadoEm: original?.criadoEm || new Date().toISOString()
    };

    try {
        if (mapaContratoTemp) {
            const contrato = await salvarContratoLocal(payload.id, mapaContratoTemp);
            payload.contratoNome = contrato?.nome || payload.contratoNome;
        }
    } catch (error) {
        console.warn('Contrato nao foi salvo localmente:', error);
        alert('Não foi possível guardar o arquivo do contrato neste computador. Os outros dados serão salvos.');
    }

    if (index >= 0) mapaMatos[index] = payload;
    else mapaMatos.unshift(payload);
    salvarLocal();
    renderMapaMatos();

    try {
        if (original?.cloudId || !String(payload.id).startsWith('mato_')) {
            const docId = original?.cloudId || payload.id;
            if (window.FS?.updateDoc) await window.FS.updateDoc(MAPA_COLLECTION, docId, payload);
            else await updateDoc(doc(db, MAPA_COLLECTION, docId), payload);
            payload.cloudId = docId;
        } else {
            const refId = window.FS?.setDoc
                ? (await window.FS.setDoc(MAPA_COLLECTION, payload.id, payload), payload.id)
                : (await addDoc(collection(db, MAPA_COLLECTION), payload)).id;
            payload.cloudId = refId;
            const localIndex = mapaMatos.findIndex(item => item.id === data.id);
            if (localIndex >= 0) mapaMatos[localIndex] = payload;
            salvarLocal();
        }
        payload.sincronizado = true;
        salvarLocal();
        renderMapaMatos();
    } catch (error) {
        console.warn('Mapa salvo localmente, mas nao sincronizou com a nuvem:', error);
        alert('O mato ficou guardado só neste computador. Verifique a internet e sua permissão de edição no Mapa, abra o mato e salve de novo.');
    }

    if (botao) { botao.disabled = false; botao.textContent = 'Salvar mato'; }
    formAlterado = false;
    fecharMapaMato();
    limparMapaMato();
    selecionarMapaMato(payload.id);
    document.dispatchEvent(new CustomEvent('mapa:updated'));
}

function renderResumoOperacional() {
    const painel = document.getElementById('mapaResumoOperacional');
    if (!painel) return;
    const ativos = mapaMatos.filter(item => !['FINALIZADO'].includes(item.status)).length;
    const emCorte = mapaMatos.filter(item => item.status === 'EM_CORTE').length;
    const entradasVinculadas = mapaEntradas.filter(entrada => mapaMatos.some(mato => entradaPertenceAoMato(entrada, mato)));
    const volumeExtraido = entradasVinculadas.reduce((total, item) => total + Number(item.volume || 0), 0);
    const custoExtracao = entradasVinculadas.reduce((total, item) => total + Number(item.totalEmpreiteiro || 0), 0);
    const volumeEstimado = mapaMatos.reduce((total, item) => total + Number(item.volumeEstimado || 0), 0);
    const saldoEstimado = Math.max(0, volumeEstimado - volumeExtraido);
    const linha = (rotulo, valor) => `<article><small>${rotulo}</small><strong>${valor}</strong></article>`;
    painel.innerHTML = linha('Matos ativos', ativos) + linha('Em corte', emCorte) + linha('Cargas recebidas', entradasVinculadas.length)
        + linha('Volume extraído', `${formatarNumero(volumeExtraido)} m³`) + linha('Saldo estimado', `${formatarNumero(saldoEstimado)} m³`)
        + linha('Custo de extração', formatarMoeda(custoExtracao));
}

function resumoContratoCard(item) {
    const prazo = situacaoPrazoCorte(item.prazoCorte, new Date(), item.status);
    const parcelas = parcelasContrato({ valor: item.precoMato, parcelas: item.parcelas || 1, primeiroVencimento: item.primeiroVencimento, intervaloDias: item.intervaloDias || 30 });
    const hoje = hojeISO();
    const proxima = parcelas.find(p => p.vencimento >= hoje);
    const partes = [];
    if (item.precoMato) partes.push(`<span><i class="fa-solid fa-file-signature"></i> ${escapeHtml(formatarMoeda(item.precoMato))}${item.formaPagamento ? ` · ${escapeHtml(item.formaPagamento)}` : ''}${item.parcelas > 1 ? ` · ${item.parcelas}x` : ''}</span>`);
    if (proxima) partes.push(`<span><i class="fa-solid fa-calendar-day"></i> Próx. parcela ${escapeHtml(new Date(proxima.vencimento + 'T12:00:00').toLocaleDateString('pt-BR'))} · ${escapeHtml(formatarMoeda(proxima.valor))}</span>`);
    if (item.valorEmpreiteiroM3) partes.push(`<span><i class="fa-solid fa-helmet-safety"></i> Empreiteiro ${escapeHtml(formatarMoeda(item.valorEmpreiteiroM3))}/m³</span>`);
    if (Array.isArray(item.poligono) && item.poligono.length >= 3) partes.push('<span><i class="fa-solid fa-draw-polygon"></i> Área contornada</span>');
    if (!partes.length && prazo.tipo === 'sem') return '';
    return `<div class="mapa-contrato-resumo">${partes.join('')}${prazo.tipo !== 'sem' ? `<span class="mapa-prazo mapa-prazo-${prazo.tipo}"><i class="fa-solid fa-hourglass-half"></i> ${escapeHtml(prazo.texto)}</span>` : ''}</div>`;
}

function blocoCustoReal(item) {
    const entradas = mapaEntradas.filter(e => entradaPertenceAoMato(e, item));
    const fin = parcelasPagasMato(item, mapaLancFin);
    const lancadas = new Set(fin.lancadas);
    const c = custoRealMato({ mato: { ...item, parcelasPagas: fin.pagas }, entradas });
    if (!c.cargas && !c.compra) return '';
    const id = escapeHtml(item.id);
    const linha = (rotulo, valor, extra = '') => `<tr><td>${rotulo}</td><td>${escapeHtml(formatarMoeda(valor))}</td><td>${c.volume > 0 ? escapeHtml(formatarMoeda(valor / c.volume)) + '/m³' : '-'}</td><td class="mapa-custo-obs">${extra}</td></tr>`;
    const parcelas = c.parcelas.length ? `<div class="mapa-parcelas">${c.parcelas.map(p => `
        <label class="mapa-parcela ${p.paga ? 'is-paga' : p.vencida ? 'is-vencida' : ''}">
            <input type="checkbox" ${p.paga ? 'checked' : ''} ${lancadas.has(p.numero) ? 'disabled title="Lançada no Financeiro: dê baixa por lá"' : ''} onchange="window.marcarParcelaMato('${id}', ${p.numero}, this.checked)">
            ${p.numero}ª · ${escapeHtml(new Date(p.vencimento + 'T12:00:00').toLocaleDateString('pt-BR'))} · ${escapeHtml(formatarMoeda(p.valor))}${p.paga ? ' · paga' : p.vencida ? ' · vencida' : ''}${lancadas.has(p.numero) ? ' · no Financeiro' : ''}
        </label>`).join('')}</div>` : '';
    return `
        <details class="mapa-custo-real" ${custoAberto.has(item.id) ? 'open' : ''} ontoggle="window.lembrarCustoMato('${id}', this.open)">
            <summary>
                <span><i class="fa-solid fa-calculator"></i> Custo real</span>
                <strong>${escapeHtml(formatarMoeda(c.total))}</strong>
                <small>${c.custoM3Atual === null ? 'sem cargas ainda' : `${escapeHtml(formatarMoeda(c.custoM3Atual))}/m³ até agora`}${c.projecaoM3 !== null ? ` · projeção ${escapeHtml(formatarMoeda(c.projecaoM3))}/m³ no fim` : ''}</small>
                ${c.vencidas ? `<em class="mapa-custo-alerta">${c.vencidas} parcela(s) vencida(s)</em>` : ''}
            </summary>
            <table class="mapa-custo-tabela">
                <thead><tr><th>Custo</th><th>Total</th><th>Por m³ extraído</th><th></th></tr></thead>
                <tbody>
                    ${linha('Compra do mato', c.compra, c.pctExtraido !== null ? `${formatarNumero(c.pctExtraido)}% extraído` : '')}
                    ${linha('Empreiteiro', c.empreiteiro + c.empreiteiroEstimado, c.empreiteiroEstimado ? `${escapeHtml(formatarMoeda(c.empreiteiroEstimado))} pelo R$/m³ do contrato (carga sem valor)` : 'das cargas conferidas')}
                    ${linha('Frete', c.frete, c.fretePorCarga ? `${c.cargas} carga(s) × ${escapeHtml(formatarMoeda(c.fretePorCarga))} ida e volta (km × custo/km)` : 'informe distância e custo/km')}
                    ${linha('Descarga', c.descarga, 'das cargas conferidas')}
                </tbody>
                <tfoot><tr><td>Total</td><td>${escapeHtml(formatarMoeda(c.total))}</td><td>${c.custoM3Atual === null ? '-' : escapeHtml(formatarMoeda(c.custoM3Atual)) + '/m³'}</td><td></td></tr></tfoot>
            </table>
            <p class="mapa-custo-nota">A compra pesa mais no começo: o custo/m³ cai conforme o mato é extraído. A projeção dilui a compra no volume estimado${c.volumeEstimado ? ` (${formatarNumero(c.volumeEstimado)} m³)` : ''}.</p>
            ${c.parcelas.length ? `<div class="mapa-custo-pag"><strong>Pagamento do mato:</strong> pago ${escapeHtml(formatarMoeda(c.pago))} · falta ${escapeHtml(formatarMoeda(c.aPagar))}
                ${lancadas.size < c.parcelas.length ? `<button type="button" class="btn-secondary mapa-btn-fin" onclick="window.lancarParcelasMatoFinanceiro('${id}')"><i class="fa-solid fa-file-invoice-dollar"></i> Lançar ${lancadas.size ? 'parcelas restantes' : 'parcelas'} no Financeiro</button>` : '<span class="mapa-fin-ok"><i class="fa-solid fa-check"></i> Parcelas no Financeiro (baixa por lá)</span>'}</div>${parcelas}` : ''}
            ${c.faltando.length ? `<p class="mapa-custo-falta"><i class="fa-solid fa-circle-info"></i> Falta informar: ${escapeHtml(c.faltando.join(', '))}.</p>` : ''}
        </details>`;
}

async function lancarParcelasMatoFinanceiro(id) {
    const item = mapaMatos.find(m => m.id === id);
    if (!item || !window.FS?.setDoc) return;
    const fin = parcelasPagasMato(item, mapaLancFin);
    const lancadas = new Set(fin.lancadas);
    const parcelas = parcelasContrato({ valor: item.precoMato, parcelas: item.parcelas || 1, primeiroVencimento: item.primeiroVencimento, intervaloDias: item.intervaloDias || 30 })
        .filter(p => !lancadas.has(p.numero));
    if (!parcelas.length) return;
    const total = parcelas.reduce((s, p) => s + p.valor, 0);
    if (!confirm(`Lançar ${parcelas.length} parcela(s) da compra do mato "${item.nome}" no Financeiro (Boletos avulsos), total ${formatarMoeda(total)}?\n\nParcelas já marcadas como pagas no mato entram como pagas.`)) return;
    const jaPagas = new Set((item.parcelasPagas || []).map(Number));
    const agora = new Date().toISOString();
    const authUser = window.auth?.currentUser || {};
    const appUser = window.App?.userData || {};
    const usuario = { nome: appUser.nome || appUser.displayName || authUser.displayName || authUser.email || '', email: appUser.email || authUser.email || '' };
    const novos = parcelas.map(p => ({
        id: `fin_mato_${String(item.id).replace(/[^A-Za-z0-9_-]/g, '')}_p${p.numero}`,
        aba: 'boletos',
        tipo: 'PARCELA',
        descricao: `COMPRA DE MATO - ${String(item.nome || '').toUpperCase()} - PARCELA ${p.numero}/${item.parcelas || 1}`,
        fornecedor: String(item.proprietario || '').toUpperCase(),
        vencimento: p.vencimento,
        valor: p.valor,
        observacao: `Gerado pelo Mapa (contrato do mato). Forma de pagamento: ${item.formaPagamento || '-'}`,
        pago: jaPagas.has(p.numero),
        pagoEm: jaPagas.has(p.numero) ? hojeISO() : null,
        documento: null,
        comprovante: null,
        origem: 'MAPA_MATO_PARCELA',
        matoId: item.id,
        parcelaNumero: p.numero,
        criadoEm: agora,
        atualizadoEm: agora,
        criadoPorNome: usuario.nome,
        criadoPorEmail: usuario.email
    }));
    try {
        for (const l of novos) await window.FS.setDoc('financeiro_lancamentos', l.id, l);
    } catch (error) {
        console.warn('Parcelas do mato nao lancadas no Financeiro:', error);
        alert('Não foi possível lançar no Financeiro. Verifique se seu usuário tem permissão de edição no Financeiro.');
        return;
    }
    try {
        const local = JSON.parse(localStorage.getItem('orquestra_financeiro_lancamentos') || '[]');
        novos.forEach(l => { const i = local.findIndex(x => x.id === l.id); if (i >= 0) local[i] = l; else local.push(l); });
        localStorage.setItem('orquestra_financeiro_lancamentos', JSON.stringify(local));
    } catch (_) { /* ok */ }
    mapaLancFin = [...mapaLancFin.filter(l => !novos.some(n => n.id === l.id)), ...novos];
    if (typeof window.renderFinanceiro === 'function') window.renderFinanceiro();
    renderMapaMatos();
    alert(`${novos.length} parcela(s) lançada(s) no Financeiro. A baixa de pagamento agora é feita por lá.`);
}

async function marcarParcelaMato(id, numero, paga) {
    const item = mapaMatos.find(m => m.id === id);
    if (!item) return;
    const set = new Set((Array.isArray(item.parcelasPagas) ? item.parcelasPagas : []).map(Number));
    if (paga) set.add(Number(numero)); else set.delete(Number(numero));
    item.parcelasPagas = [...set].sort((a, b) => a - b);
    salvarLocal();
    renderMapaMatos();
    try {
        const docId = item.cloudId || item.id;
        if (window.FS?.updateDoc) await window.FS.updateDoc(MAPA_COLLECTION, docId, { parcelasPagas: item.parcelasPagas });
        else await updateDoc(doc(db, MAPA_COLLECTION, docId), { parcelasPagas: item.parcelasPagas });
    } catch (error) {
        console.warn('Parcela marcada so neste computador:', error);
        alert('Parcela marcada neste computador, mas não sincronizou com a nuvem.');
    }
}

function alertaDoMato(item) {
    const fin = parcelasPagasMato(item, mapaLancFin);
    const { vencidas } = custoRealMato({ mato: { ...item, parcelasPagas: fin.pagas }, entradas: [] });
    if (vencidas) return `${vencidas} parcela(s) vencida(s)`;
    const prazo = situacaoPrazoCorte(item.prazoCorte, new Date(), item.status);
    return ['alerta', 'vencido'].includes(prazo.tipo) ? prazo.texto : '';
}

const dataBR = iso => (iso ? iso.split('-').reverse().join('/') : '-');
const nomeCaminhao = c => [c.caminhao, c.placa].filter(Boolean).join(' · ') || 'Caminhão não informado';

function resumoDoMato(item) {
    const entradas = mapaEntradas.filter(e => entradaPertenceAoMato(e, item));
    const custo = custoRealMato({ mato: { ...item, parcelasPagas: parcelasPagasMato(item, mapaLancFin).pagas }, entradas });
    return { custo, ...resumoViagens(entradas, item.distanciaKm) };
}

// Balão que abre no mapa ao clicar na área do mato.
function balaoDoMato(item) {
    const r = resumoDoMato(item);
    const linhas = [
        ['Empreiteiro', item.empreiteiroNome || 'Não informado'],
        ['Distância', item.distanciaKm ? `${Number(item.distanciaKm).toLocaleString('pt-BR')} km` : 'Não informada'],
        ['Valor pago', item.precoMato ? `${formatarMoeda(r.custo.pago)} de ${formatarMoeda(item.precoMato)}` : 'Valor do mato não informado'],
        ['Removido', `${formatarNumero(r.custo.volume)} m³`],
        ['Ida e volta', `${r.viagens} viagem(ns)`],
        ['Caminhões', r.caminhoes.length ? r.caminhoes.slice(0, 3).map(c => `${nomeCaminhao(c)} (${c.viagens})`).join(', ') + (r.caminhoes.length > 3 ? ` e mais ${r.caminhoes.length - 3}` : '') : 'Nenhuma carga ainda']
    ];
    return `<strong>${escapeHtml(item.nome || '-')}</strong><dl>${linhas.map(([a, b]) => `<div><dt>${a}</dt><dd>${escapeHtml(b)}</dd></div>`).join('')}</dl>`;
}

function tabelaCaminhoes(caminhoes) {
    if (!caminhoes.length) return '';
    return `<div class="mato-caminhoes"><h3>Caminhões que buscaram neste mato</h3><table data-no-auto-sort="true" data-no-column-resize="true">
        <thead><tr><th>Caminhão</th><th>Motorista</th><th>Viagens</th><th>Volume</th><th>Última carga</th></tr></thead>
        <tbody>${caminhoes.map(c => `<tr><td>${escapeHtml(nomeCaminhao(c))}</td><td>${escapeHtml(c.motoristas.join(', ') || '-')}</td><td>${c.viagens}</td><td>${formatarNumero(c.volume)} m³</td><td>${escapeHtml(dataBR(c.ultima))}</td></tr>`).join('')}</tbody></table></div>`;
}

// O simulador só é baixado quando alguém abre.
async function abrirMato3D(id) {
    const item = mapaMatos.find(mato => mato.id === id);
    if (!item) return;
    try {
        const { abrirSimulador3D } = await import('./mato-3d.js?v=1');
        await abrirSimulador3D({
            nome: item.nome, poligono: item.poligono, latitude: item.latitude, longitude: item.longitude,
            hectares: areaEmHectares(item), volume: resumoDoMato(item).custo.volume, status: item.status, volumeEstimado: Number(item.volumeEstimado) || 0
        });
    } catch (erro) {
        console.error('Simulador 3D', erro);
        alert('O 3D não abriu. Verifique a internet e tente de novo.');
    }
}
window.abrirMato3D = abrirMato3D;

function linhaDoMato(item) {
    const alerta = alertaDoMato(item);
    const situacao = item.status || 'EM_ANALISE';
    const semPonto = !coordenadasValidas(item) && !(item.poligono?.length >= 3);
    return `
        <button type="button" class="mato-linha" aria-pressed="${item.id === matoSelecionado}" onclick="window.selecionarMapaMato('${escapeHtml(item.id)}')">
            <strong>${escapeHtml(item.nome || '-')}</strong>
            <span class="mato-situacao ${escapeHtml(situacao)}">${escapeHtml(statusLabel(situacao))}</span>
            <small>${escapeHtml([item.proprietario, item.areaValor ? formatarArea(item) : '', item.distanciaKm ? `${Number(item.distanciaKm).toLocaleString('pt-BR')} km` : ''].filter(Boolean).join(' · '))}</small>
            ${alerta ? `<small class="mato-atraso">${escapeHtml(alerta)}</small>` : ''}
            ${semPonto ? '<small>Sem ponto no mapa</small>' : ''}
            ${item.sincronizado === false ? '<small class="mato-pendente">Só neste computador: abra e salve de novo</small>' : ''}
        </button>`;
}

function renderDetalheMato() {
    const painel = document.getElementById('mapaDetalhe');
    if (!painel) return;
    const item = mapaMatos.find(mato => mato.id === matoSelecionado);
    painel.hidden = !item;
    if (!item) { painel.innerHTML = ''; return; }
    const id = escapeHtml(item.id);
    const ind = indicadoresDoMato(item);
    const custoRota = Number(item.distanciaKm || 0) * Number(item.custoKm || 0);
    const perto = distanciaDaLocalizacaoAtual(item);
    const r = resumoDoMato(item);
    const temArea = Array.isArray(item.poligono) && item.poligono.length >= 3;
    const dados = [
        ['Dono', item.proprietario],
        ['Telefone', item.telefone],
        ['E-mail', item.email],
        ['Empreiteiro', item.empreiteiroNome],
        ['Endereço', item.endereco],
        ['Tamanho', item.areaValor ? formatarArea(item) : ''],
        ['Equivale a', areaEmHectares(item) ? resumoConversaoArea(item) : ''],
        ['Distância', item.distanciaKm ? `${Number(item.distanciaKm).toLocaleString('pt-BR')} km${custoRota > 0 ? ` · ${formatarMoeda(custoRota)} por carga` : ''}` : ''],
        ['De onde você está', perto ? `${perto} em linha reta` : ''],
        ['Volume estimado', item.volumeEstimado ? `${Number(item.volumeEstimado).toLocaleString('pt-BR')} m³` : ''],
        ['Valor pago', item.precoMato ? `${formatarMoeda(r.custo.pago)} · falta ${formatarMoeda(r.custo.aPagar)}` : ''],
        ['Madeira removida', `${formatarNumero(ind.volumeExtraido)} m³`],
        ['Viagens (ida e volta)', r.viagens ? `${r.viagens}${r.kmRodados ? ` · cerca de ${r.kmRodados.toLocaleString('pt-BR')} km rodados` : ''}` : 'Nenhuma ainda'],
        ['Saldo estimado', ind.saldoEstimado === null ? '' : `${formatarNumero(ind.saldoEstimado)} m³`],
        ['Custo de extração', ind.custoExtracao ? formatarMoeda(ind.custoExtracao) : ''],
        ['Observações', item.observacoes]
    ].filter(([, valor]) => valor);
    painel.innerHTML = `
        <div class="mato-detalhe-topo">
            <h2>${escapeHtml(item.nome || '-')}</h2>
            <div class="mato-detalhe-acoes">
                <button type="button" class="fin-btn fin-btn-principal" onclick="window.abrirRotaMapaMato('${id}')">Traçar rota</button>
                <button type="button" class="fin-btn" onclick="window.editarMapaMato('${id}')">Editar</button>
                ${temArea ? '' : `<button type="button" class="fin-btn" onclick="window.editarMapaMato('${id}'); window.desenharContornoMato && window.desenharContornoMato()">Contornar área</button>`}
                <button type="button" class="fin-btn" onclick="window.abrirMato3D('${id}')">Ver em 3D</button>
                <button type="button" class="fin-btn" onclick="window.abrirMapaMato('${id}', 'maps')">Google Maps</button>
                <button type="button" class="fin-btn" onclick="window.abrirMapaMato('${id}', 'earth')">Google Earth</button>
                <button type="button" class="fin-btn" onclick="window.abrirFechamentoMato && window.abrirFechamentoMato('${id}')">Rendimento e lucro</button>
                ${item.contratoNome ? `<button type="button" class="fin-btn" onclick="window.abrirContratoMapa('${id}')">Ver contrato</button>` : ''}
                <button type="button" class="fin-btn fin-btn-perigo" onclick="window.excluirMapaMato('${id}')">Excluir</button>
            </div>
        </div>
        <dl class="mato-dados">${dados.map(([rotulo, valor]) => `<div><dt>${rotulo}</dt><dd>${escapeHtml(valor)}</dd></div>`).join('')}</dl>
        ${tabelaCaminhoes(r.caminhoes)}
        ${resumoContratoCard(item)}
        ${blocoCustoReal(item)}`;
}

function renderMapaMatos() {
    const lista = document.getElementById('mapaMatosLista');
    const resumo = document.getElementById('mapaResumoLista');
    if (!lista) return;

    const textoBusca = document.getElementById('mapaBusca')?.value || '';
    const referencia = lerReferencia(textoBusca); // coordenada na busca mostra o ponto, não filtra a lista
    const busca = referencia ? '' : normalizarTexto(textoBusca);
    const status = document.getElementById('mapaFiltroStatus')?.value || 'TODOS';
    const filtrados = mapaMatos
        .filter(item => status === 'TODOS' || (item.status || 'EM_ANALISE') === status)
        .filter(item => !busca || normalizarTexto(`${item.nome} ${item.proprietario} ${item.endereco} ${item.telefone}`).includes(busca))
        .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));

    if (resumo) {
        resumo.textContent = situacaoCarga === 'carregando' ? 'Carregando os matos...'
            : situacaoCarga === 'sem-nuvem' ? 'Sem conexão com a nuvem. Mostrando o que está neste computador.'
                : filtrados.length === mapaMatos.length ? `${mapaMatos.length} mato(s) cadastrado(s)` : `${filtrados.length} de ${mapaMatos.length} mato(s)`;
    }
    renderResumoOperacional();

    if (filtrados.length) lista.innerHTML = filtrados.map(linhaDoMato).join('');
    else if (mapaMatos.length) lista.innerHTML = '<div class="mato-vazio"><p>Nenhum mato com esse filtro.</p></div>';
    else if (situacaoCarga === 'carregando') lista.innerHTML = '<div class="mato-vazio"><p>Carregando...</p></div>';
    else lista.innerHTML = '<div class="mato-vazio"><p>Nenhum mato cadastrado. Cadastre o primeiro para ele aparecer no mapa.</p><button type="button" class="fin-btn fin-btn-principal" onclick="window.novoMapaMato()">Cadastrar mato</button></div>';

    if (referencia) lista.insertAdjacentHTML('afterbegin', '<div class="mato-vazio"><p>Local buscado marcado em vermelho no mapa.</p><button type="button" class="fin-btn fin-btn-principal" onclick="window.novoMapaMato(true)">Cadastrar mato aqui</button></div>');

    renderDetalheMato();
    const aberto = mapaMatos.find(mato => mato.id === matoSelecionado);
    document.dispatchEvent(new CustomEvent('mapa:render', { detail: { matos: filtrados, selecionado: matoSelecionado, minhaLocalizacao, referencia, balao: aberto ? balaoDoMato(aberto) : '' } }));
}

function selecionarMapaMato(id) {
    const busca = document.getElementById('mapaBusca');
    if (busca && lerReferencia(busca.value)) busca.value = ''; // sai do local buscado para mostrar o mato
    matoSelecionado = id;
    renderMapaMatos();
    document.querySelector('#mapaMatosLista [aria-pressed="true"]')?.focus({ preventScroll: true });
    if (window.innerWidth <= 1000) document.getElementById('mapaGeral')?.scrollIntoView({ block: 'start' });
}

function mostrarErroForm(texto = '') {
    const erro = document.getElementById('mapaFormErro');
    if (erro) { erro.hidden = !texto; erro.textContent = texto; }
}

function abrirFormMato(titulo) {
    const dialogo = document.getElementById('mapaFormDialog');
    if (!dialogo) return;
    document.getElementById('mapaTituloForm').textContent = titulo;
    mostrarErroForm();
    if (!dialogo.open) dialogo.showModal();
    dialogo.scrollTop = 0;
    formAlterado = false;
    window.atualizarContratoMato?.(); // o mapa da janela só pode ser medido depois de abrir
}

function novoMapaMato(noLocalBuscado = false) {
    const busca = document.getElementById('mapaBusca');
    const local = noLocalBuscado ? lerReferencia(busca?.value) : null;
    limparMapaMato();
    if (local) {
        document.getElementById('mapaEndereco').value = busca.value.trim();
        document.getElementById('mapaLatitude').value = local.latitude.toFixed(6);
        document.getElementById('mapaLongitude').value = local.longitude.toFixed(6);
        busca.value = '';
        renderMapaMatos();
    }
    abrirFormMato('Novo mato');
    if (local) document.getElementById('mapaLocalStatus').textContent = 'Local marcado pela referência.';
}

function fecharMapaMato() {
    if (formAlterado && !confirm('Fechar sem salvar o que você preencheu?')) return;
    formAlterado = false;
    document.getElementById('mapaFormDialog')?.close();
}

function limparMapaMato() {
    document.getElementById('formMapaMato')?.reset();
    document.getElementById('mapaMatoId').value = '';
    const contrato = document.getElementById('mapaContratoNome');
    if (contrato) {
        contrato.textContent = 'Nenhum contrato anexado';
        contrato.dataset.nome = '';
    }
    mapaContratoTemp = null;
    preencherContratoForm({});
    atualizarConversaoArea();
    ['mapaContratoDetalhe', 'mapaObsDetalhe'].forEach(id => { const d = document.getElementById(id); if (d) d.open = false; });
    formAlterado = false;
}

function editarMapaMato(id) {
    const item = mapaMatos.find(mato => mato.id === id);
    if (!item) return;
    limparMapaMato();
    preencherForm(item);
    document.getElementById('mapaContratoDetalhe').open = Boolean(item.precoMato || item.prazoCorte);
    document.getElementById('mapaObsDetalhe').open = Boolean(item.email || item.observacoes);
    abrirFormMato(`Editar ${item.nome || 'mato'}`);
}

async function excluirMapaMato(id) {
    const podeExcluir = window.confirmarExclusaoComSenha
        ? await window.confirmarExclusaoComSenha('Excluir este mato cadastrado?')
        : confirm('Excluir este mato cadastrado?');
    if (!podeExcluir) return;
    const item = mapaMatos.find(mato => mato.id === id);
    try {
        if (item?.cloudId || !String(id).startsWith('mato_')) {
            const docId = item?.cloudId || id;
            if (window.FS?.deleteDoc) await window.FS.deleteDoc(MAPA_COLLECTION, docId);
            else await deleteDoc(doc(db, MAPA_COLLECTION, docId));
        }
        mapaMatos = mapaMatos.filter(mato => mato.id !== id);
        if (matoSelecionado === id) matoSelecionado = null;
        salvarLocal();
        renderMapaMatos();
        document.dispatchEvent(new CustomEvent('mapa:updated'));
    } catch (error) {
        console.warn('Nao foi possivel excluir na nuvem agora:', error);
        alert('Não foi possível excluir na nuvem. O cadastro foi mantido.');
    }
}

function abrirMapaMato(id, tipo = 'maps') {
    const item = mapaMatos.find(mato => mato.id === id);
    if (!item) return;
    const url = tipo === 'earth' ? earthUrl(item) : mapsUrl(item);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

function abrirRotaMapaMato(id) {
    const url = rotaUrl(mapaMatos.find(mato => mato.id === id));
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
}

async function abrirContratoMapa(id) {
    try {
        const ok = await abrirContratoLocal(id);
        if (!ok) alert('O arquivo do contrato não está neste computador. Se foi anexado em outro, anexe de novo aqui.');
    } catch (error) {
        console.warn('Falha ao abrir contrato:', error);
        alert('Não foi possível abrir o contrato.');
    }
}

function bindMapa() {
    document.getElementById('formMapaMato')?.addEventListener('submit', salvarMapaMato);
    document.getElementById('mapaContrato')?.addEventListener('change', event => {
        mapaContratoTemp = event.target.files?.[0] || null;
        const label = document.getElementById('mapaContratoNome');
        if (label) label.textContent = mapaContratoTemp?.name || 'Nenhum contrato anexado';
    });
    const dialogo = document.getElementById('mapaFormDialog');
    ['input', 'change'].forEach(tipo => dialogo?.addEventListener(tipo, () => { formAlterado = true; mostrarErroForm(); }));
    dialogo?.addEventListener('cancel', event => { event.preventDefault(); fecharMapaMato(); });
    ['mapaAreaValor', 'mapaAreaUnidade'].forEach(id => {
        document.getElementById(id)?.addEventListener('input', atualizarConversaoArea);
        document.getElementById(id)?.addEventListener('change', atualizarConversaoArea);
    });
}

window.renderMapaMatos = renderMapaMatos;
window.marcarParcelaMato = marcarParcelaMato;
window.lancarParcelasMatoFinanceiro = lancarParcelasMatoFinanceiro;
window.obterLancamentosFinMatos = () => mapaLancFin;
window.lembrarCustoMato = (id, aberto) => { if (aberto) custoAberto.add(id); else custoAberto.delete(id); };
window.obterMapaMatos = () => mapaMatos;
window.obterMapaEmpreiteiros = () => mapaEmpreiteiros;
window.limparMapaMato = limparMapaMato;
window.editarMapaMato = editarMapaMato;
window.excluirMapaMato = excluirMapaMato;
window.abrirMapaMato = abrirMapaMato;
window.abrirRotaMapaMato = abrirRotaMapaMato;
window.novoMapaMato = novoMapaMato;
window.fecharMapaMato = fecharMapaMato;
window.selecionarMapaMato = selecionarMapaMato;
window.obterMinhaLocalizacao = obterMinhaLocalizacao;
window.abrirContratoMapa = abrirContratoMapa;

document.addEventListener('DOMContentLoaded', () => {
    bindMapa();
    carregarEmpreiteirosMapa();
    carregarMapaMatos();
    atualizarConversaoArea();
    document.addEventListener('app:section-change', event => {
        if (event.detail?.id !== 'view-mapa') return;
        carregarMapaMatos();
        // só usa a localização sem pedir quando a pessoa já liberou antes
        navigator.permissions?.query({ name: 'geolocation' })
            .then(p => { if (p.state === 'granted' && !minhaLocalizacao) obterMinhaLocalizacao({ silencioso: true }); })
            .catch(() => {});
    });
});
