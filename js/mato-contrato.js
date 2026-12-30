// Mapa > mato: importação do contorno (KML/KMZ do Google Earth), mapa com os contornos,
// parcelas do contrato e valor do empreiteiro no mato. Cálculos em mato-geo-core.mjs.
import { lerKml, areaContorno, centroide, simplificar, parcelasContrato, situacaoPrazoCorte } from './mato-geo-core.mjs?v=2';
import { lerCoordenadas, lerReferencia, contornoCruzado } from './mapa-core.mjs?v=3';

const $ = id => document.getElementById(id);
const rs = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const nf = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const numBR = v => (window.numeroBR ? window.numeroBR(v) : Number(v) || 0);

function carregarScript(src) {
    return new Promise((ok, erro) => {
        if (document.querySelector(`script[src="${src}"]`)) { ok(); return; }
        const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = erro; document.head.appendChild(s);
    });
}
function carregarCss(href) {
    if (document.querySelector(`link[href="${href}"]`)) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
}
async function garantirLeaflet() {
    if (window.L) return window.L;
    carregarCss('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css');
    await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js');
    return window.L;
}

function poligonoAtual() {
    try { const p = JSON.parse($('mapaPoligono')?.value || '[]'); return Array.isArray(p) ? p : []; } catch (_) { return []; }
}

async function lerArquivoContorno(file) {
    if (/\.kmz$/i.test(file.name)) {
        if (!window.JSZip) await carregarScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
        const zip = await window.JSZip.loadAsync(file);
        const kmlNome = Object.keys(zip.files).find(n => /\.kml$/i.test(n));
        if (!kmlNome) throw new Error('O KMZ não tem um arquivo KML dentro.');
        return zip.file(kmlNome).async('string');
    }
    return file.text();
}

// Os m² vêm primeiro para comparar com a medida do Google Earth.
const textoArea = a => `${Math.round(a.m2).toLocaleString('pt-BR')} m² · ${nf(a.hectares)} ha · ${nf(a.alqueiresPaulista)} alqueires paulista`;

// Contorno novo preenche a área em alqueire paulista e a localização pelo centro.
function aplicarContorno(pontos, arquivo) {
    const area = areaContorno([pontos]);
    const c = centroide([pontos]);
    $('mapaPoligono').value = JSON.stringify(pontos);
    $('mapaPoligono').dataset.arquivo = arquivo;
    $('mapaAreaValor').value = area.alqueiresPaulista.toFixed(2);
    $('mapaAreaUnidade').value = 'alqueire_paulista';
    $('mapaAreaValor').dispatchEvent(new Event('input', { bubbles: true }));
    $('mapaLatitude').value = c.lat.toFixed(6);
    $('mapaLongitude').value = c.lng.toFixed(6);
    $('mapaLatitude').dispatchEvent(new Event('change', { bubbles: true }));
    return area;
}

async function importarContorno(file) {
    encerrarDesenho();
    const status = $('mapaKmlStatus');
    try {
        if (file.size > 10 * 1024 * 1024) throw new Error('Arquivo muito grande (máx. 10 MB).');
        const { poligonos, nome } = lerKml(await lerArquivoContorno(file));
        if (!poligonos.length) throw new Error('Não encontrei um polígono no arquivo. No Google Earth, desenhe o contorno como polígono e exporte em KML.');
        const maior = poligonos.reduce((a, b) => (areaContorno([b]).m2 > areaContorno([a]).m2 ? b : a));
        const area = aplicarContorno(simplificar(maior), file.name);
        if (nome && $('mapaNomeMato') && !$('mapaNomeMato').value.trim()) $('mapaNomeMato').value = nome.toUpperCase();
        status.textContent = `${file.name}: ${textoArea(area)}. Clique em Salvar mato.`;
        atualizar();
    } catch (err) {
        status.textContent = err.message || 'Não foi possível ler o arquivo.';
    }
}

// ---------- mapas (satélite) ----------
const CENTRO_PADRAO = [-24.220833, -48.765833]; // Ribeirão Branco, o mesmo padrão do clima
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services/';
const temContorno = m => Array.isArray(m?.poligono) && m.poligono.length >= 3;
const pontosDe = m => m.poligono.map(x => [x.lat, x.lng]);
const temPonto = m => m?.latitude !== null && m?.latitude !== '' && m?.latitude !== undefined && Number.isFinite(Number(m.latitude))
    && m?.longitude !== null && m?.longitude !== '' && m?.longitude !== undefined && Number.isFinite(Number(m.longitude));

async function criarMapa(box) {
    const L = await garantirLeaflet();
    const mapa = L.map(box).setView(CENTRO_PADRAO, 11);
    const satelite = L.layerGroup([
        L.tileLayer(`${ESRI}World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17, attribution: 'Imagens © Esri' }),
        L.tileLayer(`${ESRI}Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17 }),
        L.tileLayer(`${ESRI}Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17 })
    ]).addTo(mapa);
    const ruas = L.tileLayer(`${ESRI}World_Street_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17, attribution: '© Esri' });
    L.control.layers({ 'Satélite': satelite, 'Ruas': ruas }).addTo(mapa);
    return { L, mapa, camada: L.layerGroup().addTo(mapa) };
}
// Um mapa por caixa; se a biblioteca não baixar, mostra o motivo e tenta de novo na próxima vez.
const mapas = {};
async function obterMapa(id) {
    const box = $(id);
    if (!box) return null;
    if (!mapas[id]) {
        box.innerHTML = '';
        mapas[id] = criarMapa(box);
    }
    try { return await mapas[id]; } catch (_) {
        mapas[id] = null;
        box.innerHTML = '<p class="mato-mapa-falha">O mapa não carregou. Verifique a internet e abra a tela de novo.</p>';
        return null;
    }
}
function desenharMato(L, camada, m, cor, destaque) {
    const formas = [];
    if (temContorno(m)) formas.push(L.polygon(pontosDe(m), { color: cor, weight: destaque ? 4 : 2, fillOpacity: destaque ? 0.3 : 0.15 }));
    if (temPonto(m)) formas.push(L.circleMarker([Number(m.latitude), Number(m.longitude)], { radius: destaque ? 11 : 8, color: '#fff', weight: 3, fillColor: cor, fillOpacity: 1 }));
    formas.forEach(f => f.addTo(camada));
    return formas;
}

// Mapa principal: todos os matos da lista. Clicar no mato mostra os dados.
let ultimoRender = { matos: [], selecionado: null, minhaLocalizacao: null, referencia: null }, ultimoFoco = '';
const mapaVisivel = id => $(id)?.offsetParent !== null && $(id)?.offsetWidth > 0;
async function desenharGeral() {
    if (!mapaVisivel('mapaGeral')) return;
    const g = await obterMapa('mapaGeral');
    if (!g) return;
    const { L, mapa, camada } = g;
    const { matos, selecionado, minhaLocalizacao, referencia, balao } = ultimoRender;
    mapa.invalidateSize();
    camada.clearLayers();
    const limites = [];
    let doSelecionado = [];
    matos.forEach(m => {
        const ativo = m.id === selecionado;
        desenharMato(L, camada, m, ativo ? '#16a34a' : '#ea9a16', ativo).forEach((f, i) => {
            f.on('click', () => window.selecionarMapaMato?.(m.id));
            if (i === 0 && !(ativo && balao)) f.bindTooltip(esc(m.nome || 'Mato'), { permanent: true, direction: 'top', offset: [0, -8] });
        });
        const pts = [...(temContorno(m) ? pontosDe(m) : []), ...(temPonto(m) ? [[Number(m.latitude), Number(m.longitude)]] : [])];
        limites.push(...pts);
        if (ativo) doSelecionado = pts;
    });
    if (minhaLocalizacao) L.circleMarker([minhaLocalizacao.latitude, minhaLocalizacao.longitude], { radius: 7, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 }).bindTooltip('Você está aqui').addTo(camada);
    if (referencia) L.circleMarker([referencia.latitude, referencia.longitude], { radius: 11, color: '#fff', weight: 3, fillColor: '#dc2626', fillOpacity: 1 }).bindTooltip('Local buscado', { permanent: true, direction: 'top', offset: [0, -8] }).addTo(camada);
    // só reposiciona quando muda a lista ou a seleção, para não tirar a pessoa do lugar
    const limitesSel = doSelecionado.length ? L.latLngBounds(doSelecionado) : null;
    const centro = limitesSel ? L.latLng(limitesSel.getNorth(), limitesSel.getCenter().lng) : null;
    const foco = JSON.stringify([selecionado, doSelecionado, limites, referencia, balao]);
    if (foco === ultimoFoco) return;
    ultimoFoco = foco;
    const alvo = referencia ? [[referencia.latitude, referencia.longitude]] : doSelecionado.length ? doSelecionado : limites;
    if (alvo.length) mapa.fitBounds(alvo, { ...(balao && centro && !referencia ? { paddingTopLeft: [20, Math.min(235, mapa.getSize().y * 0.55)], paddingBottomRight: [20, 14] } : { padding: [50, 50] }), maxZoom: 15, animate: false });
    // o balão abre ao selecionar; fechar no X não reabre
    if (balaoAberto) { balaoAberto.remove(); balaoAberto = null; }
    if (balao && centro && !referencia) balaoAberto = L.popup({ minWidth: 250, maxWidth: 290, className: 'mato-balao', autoPanPadding: [12, 12] }).setLatLng(centro).setContent(balao).openOn(mapa);
}
let balaoAberto = null;
document.addEventListener('mapa:render', e => { ultimoRender = e.detail; desenharGeral(); });
document.addEventListener('mapa:focar', async e => {
    const g = mapaVisivel('mapaGeral') ? await obterMapa('mapaGeral') : null;
    if (g) g.mapa.setView([e.detail.latitude, e.detail.longitude], 14);
});

// Mapa do cadastro: clicar marca o local.
function marcarLocal(latitude, longitude, aviso) {
    $('mapaLatitude').value = latitude.toFixed(6);
    $('mapaLongitude').value = longitude.toFixed(6);
    $('mapaLongitude').dispatchEvent(new Event('change', { bubbles: true }));
    if (aviso) $('mapaLocalStatus').textContent = aviso;
}
let focoForm = '';
async function desenharMapa() {
    if (!$('mapaFormDialog')?.open) { focoForm = ''; return; }
    const novo = !mapas.mapaLeaflet;
    const g = await obterMapa('mapaLeaflet');
    if (!g) return;
    const { L, mapa, camada } = g;
    if (novo) mapa.on('click', e => desenho ? adicionarPonto(e.latlng) : marcarLocal(e.latlng.lat, e.latlng.lng, 'Local marcado. Clique em outro ponto para corrigir.'));
    mapa.invalidateSize();
    camada.clearLayers();
    const idAtual = $('mapaMatoId')?.value;
    const atual = { poligono: poligonoAtual(), latitude: $('mapaLatitude')?.value, longitude: $('mapaLongitude')?.value };
    const outros = (window.obterMapaMatos?.() || []).filter(m => m.id !== idAtual);
    outros.forEach(m => desenharMato(L, camada, m, '#ea9a16', false).forEach(f => { f.options.interactive = false; f.bindTooltip(esc(m.nome || 'Mato')); }));
    if (!desenho) desenharMato(L, camada, atual, '#16a34a', true);
    const pts = [...(temContorno(atual) ? pontosDe(atual) : []), ...(temPonto(atual) ? [[Number(atual.latitude), Number(atual.longitude)]] : [])];
    const foco = JSON.stringify([idAtual, pts]);
    if (foco === focoForm) return;
    const abrindo = !focoForm;
    focoForm = foco;
    if (temContorno(atual)) mapa.fitBounds(pts, { padding: [20, 20], animate: false });
    else if (pts.length) { if (abrindo) mapa.setView(pts[0], 15, { animate: false }); else if (!mapa.getBounds().contains(pts[0])) mapa.setView(pts[0], 15, { animate: false }); }
    else if (abrindo) mapa.setView(CENTRO_PADRAO, 11, { animate: false });
}

// ---------- desenhar o contorno clicando no mapa ----------
let desenho = null; // { pontos, camada, g }
async function iniciarDesenho() {
    const g = await obterMapa('mapaLeaflet');
    if (!g || desenho) return;
    const atual = poligonoAtual();
    // contorno importado com muitos pontos não dá para arrastar: recomeça do zero
    desenho = { pontos: atual.length <= 60 ? atual.map(p => ({ ...p })) : [], camada: g.L.layerGroup().addTo(g.mapa), g };
    g.mapa.doubleClickZoom.disable();
    $('mapaLeaflet').classList.add('desenhando');
    $('mapaDesenhoAcoes').hidden = false;
    $('mapaDesenhar').hidden = true;
    $('mapaSalvar').disabled = true;
    await desenharMapa();
    $('mapaLeaflet').scrollIntoView({ block: 'center' });
    renderDesenho();
}
function adicionarPonto(latlng) {
    desenho.pontos.push({ lat: latlng.lat, lng: latlng.lng });
    renderDesenho();
}
function renderDesenho() {
    const { pontos, camada, g: { L } } = desenho;
    camada.clearLayers();
    const forma = L.polygon(pontos.map(p => [p.lat, p.lng]), { color: '#22c55e', weight: 3, fillOpacity: 0.25, interactive: false }).addTo(camada);
    pontos.forEach((p, i) => {
        const m = L.marker([p.lat, p.lng], { draggable: true, title: i ? `Ponto ${i + 1}: arraste para ajustar` : 'Primeiro ponto: clique para fechar', icon: L.divIcon({ className: `mato-ponto${i ? '' : ' primeiro'}`, iconSize: [18, 18] }) }).addTo(camada);
        m.on('drag', e => { pontos[i] = { lat: e.latlng.lat, lng: e.latlng.lng }; forma.setLatLngs(pontos.map(x => [x.lat, x.lng])); textoDesenho(); });
        if (!i) m.on('click', () => { if (pontos.length >= 3) concluirDesenho(); });
    });
    textoDesenho();
}
function textoDesenho() {
    const { pontos } = desenho;
    const cruzado = contornoCruzado(pontos);
    $('mapaDesenhoConcluir').disabled = pontos.length < 3 || cruzado;
    $('mapaDesenhoDesfazer').disabled = !pontos.length;
    $('mapaLocalStatus').textContent = cruzado ? 'As linhas se cruzaram. Arraste um ponto ou desfaça o último.'
        : pontos.length < 3 ? `Clique em volta da área, ponto por ponto (${pontos.length} de no mínimo 3).`
            : `${pontos.length} pontos · ${textoArea(areaContorno([pontos]))}. Arraste os pontos para ajustar e clique em Concluir.`;
}
function encerrarDesenho() {
    if (!desenho) return;
    const { camada, g } = desenho;
    desenho = null;
    camada.remove();
    g.mapa.doubleClickZoom.enable();
    $('mapaLeaflet').classList.remove('desenhando');
    $('mapaDesenhoAcoes').hidden = true;
    $('mapaDesenhar').hidden = false;
    $('mapaSalvar').disabled = false;
    $('mapaLocalStatus').textContent = 'Clique no mapa para marcar o mato.';
    focoForm = 'x';
    desenharMapa();
}
function concluirDesenho() {
    const pontos = simplificar(desenho.pontos);
    encerrarDesenho();
    const area = aplicarContorno(pontos, '');
    $('mapaKmlStatus').textContent = `Contorno desenhado: ${textoArea(area)}.`;
    $('mapaLocalStatus').textContent = 'Área contornada. Clique em Salvar mato para guardar.';
    atualizar();
}
window.desenharContornoMato = iniciarDesenho;

async function acharEndereco() {
    const status = $('mapaLocalStatus'), botao = $('mapaAcharEndereco');
    const q = $('mapaEndereco')?.value.trim();
    if (!q) { status.textContent = 'Escreva a cidade ou o bairro para procurar.'; $('mapaEndereco')?.focus(); return; }
    if (marcarReferencia()) return;
    botao.disabled = true;
    status.textContent = 'Procurando...';
    try {
        const resp = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`);
        if (!resp.ok) throw new Error('busca');
        const [local] = await resp.json();
        if (!local) { status.textContent = 'Não achei esse endereço. Tente só bairro e cidade.'; return; }
        const g = await obterMapa('mapaLeaflet');
        g?.mapa.setView([Number(local.lat), Number(local.lon)], 14);
        // endereço rural costuma cair no centro da cidade: a pessoa confirma o ponto
        status.textContent = `Mapa em ${local.display_name}. Agora clique no ponto exato do mato.`;
    } catch (_) {
        status.textContent = 'A busca não respondeu. Você pode achar o local arrastando o mapa.';
    } finally { botao.disabled = false; }
}

// Referência digitada no endereço (24°19'06.5"S 48°48'31.4"W) marca o ponto sozinha.
function marcarReferencia() {
    const c = lerReferencia($('mapaEndereco')?.value);
    if (c) marcarLocal(c.latitude, c.longitude, 'Local marcado pela referência.');
    return Boolean(c);
}

function lerLocalColado() {
    const campo = $('mapaColarLocal');
    if (!campo.value.trim()) return;
    const c = lerCoordenadas(campo.value);
    if (c) marcarLocal(c.latitude, c.longitude, 'Local marcado pelas coordenadas.');
    else if (/goo\.gl/i.test(campo.value)) $('mapaLocalStatus').textContent = 'Link curto não traz as coordenadas. Abra o link no navegador e copie o endereço completo.';
    else $('mapaLocalStatus').textContent = 'Não achei coordenadas nesse texto. Exemplos: -24.220833, -48.765833 ou 24°13\'15.0"S 48°45\'57.0"W';
}

function renderParcelas() {
    const box = $('mapaParcelasPreview');
    if (!box) return;
    const valor = numBR($('mapaPrecoMato')?.value);
    const n = parseInt($('mapaParcelas')?.value, 10) || 1;
    const lista = parcelasContrato({ valor, parcelas: n, primeiroVencimento: $('mapaPrimeiroVencimento')?.value, intervaloDias: parseInt($('mapaIntervaloDias')?.value, 10) || 30 });
    const prazo = situacaoPrazoCorte($('mapaPrazoCorte')?.value, new Date(), $('mapaStatus')?.value);
    const alq = Number($('mapaAreaUnidade')?.value === 'alqueire_paulista' ? $('mapaAreaValor')?.value : 0) || 0;
    box.innerHTML = `
      ${valor && alq ? `<p class="mapa-dica">Valor por alqueire paulista: <b>${rs(valor / alq)}</b></p>` : ''}
      ${lista.length ? `<table data-no-auto-sort="true" data-no-column-resize="true"><thead><tr><th>Parcela</th><th>Vencimento</th><th>Valor</th></tr></thead><tbody>${lista.map(p => `<tr><td>${p.numero}/${lista.length}</td><td>${new Date(p.vencimento + 'T12:00:00').toLocaleDateString('pt-BR')}</td><td>${rs(p.valor)}</td></tr>`).join('')}</tbody></table>` : (valor ? '<p class="mapa-dica">Informe o 1º vencimento para ver as parcelas.</p>' : '')}
      ${prazo.tipo !== 'sem' ? `<p class="mapa-prazo mapa-prazo-${prazo.tipo}"><i class="fa-solid fa-hourglass-half"></i> ${esc(prazo.texto)}</p>` : ''}`;
}

function sugerirValorEmpreiteiro() {
    const campo = $('mapaValorEmpreiteiroM3');
    const empId = $('mapaEmpreiteiroId')?.value;
    if (!campo || !empId || String(campo.value).trim()) return;
    const emp = (window.obterMapaEmpreiteiros?.() || []).find(e => e.id === empId);
    if (!emp) return;
    const nomeMato = String($('mapaNomeMato')?.value || '').trim().toUpperCase();
    const matos = Array.isArray(emp.matos) ? emp.matos : [];
    const doMato = matos.find(m => String(m?.nome || m?.mato || '').trim().toUpperCase() === nomeMato);
    const v = numBR(doMato?.valorMetro ?? emp.valorMetro);
    if (v > 0) campo.value = rs(v);
}

function atualizar() {
    const tem = poligonoAtual().length >= 3;
    const remover = $('mapaKmlRemover');
    if (remover) remover.hidden = !tem;
    if ($('mapaDesenhar')) $('mapaDesenhar').textContent = tem && poligonoAtual().length <= 60 ? 'Ajustar contorno' : 'Desenhar contorno';
    const status = $('mapaKmlStatus');
    if (status && tem && /Nenhum contorno/.test(status.textContent)) {
        const a = areaContorno([poligonoAtual()]);
        status.textContent = `Contorno${$('mapaPoligono').dataset.arquivo ? ` (${$('mapaPoligono').dataset.arquivo})` : ''}: ${textoArea(a)}`;
    } else if (status && !tem) status.textContent = 'Nenhum contorno';
    renderParcelas();
    desenharMapa();
}
window.atualizarContratoMato = atualizar;

function instalar() {
    if (!$('mapaKml') || $('mapaKml').dataset.pronto) return;
    $('mapaKml').dataset.pronto = '1';
    $('mapaKml').addEventListener('change', e => { const f = e.target.files?.[0]; if (f) importarContorno(f); e.target.value = ''; });
    $('mapaDesenhar')?.addEventListener('click', iniciarDesenho);
    $('mapaDesenhoDesfazer')?.addEventListener('click', () => { desenho.pontos.pop(); renderDesenho(); });
    $('mapaDesenhoConcluir')?.addEventListener('click', concluirDesenho);
    $('mapaDesenhoCancelar')?.addEventListener('click', encerrarDesenho);
    $('mapaKmlRemover')?.addEventListener('click', () => { encerrarDesenho(); $('mapaPoligono').value = '[]'; $('mapaPoligono').dataset.arquivo = ''; $('mapaKmlStatus').textContent = 'Nenhum contorno'; atualizar(); });
    ['mapaPrecoMato', 'mapaParcelas', 'mapaPrimeiroVencimento', 'mapaIntervaloDias', 'mapaPrazoCorte', 'mapaStatus', 'mapaAreaValor', 'mapaAreaUnidade'].forEach(id => {
        $(id)?.addEventListener('input', renderParcelas);
        $(id)?.addEventListener('change', renderParcelas);
    });
    ['mapaLatitude', 'mapaLongitude'].forEach(id => $(id)?.addEventListener('change', desenharMapa));
    $('mapaAcharEndereco')?.addEventListener('click', acharEndereco);
    $('mapaEndereco')?.addEventListener('input', marcarReferencia);
    $('mapaEndereco')?.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); acharEndereco(); } });
    $('mapaColarLocal')?.addEventListener('input', lerLocalColado);
    $('mapaColarLocal')?.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
    $('mapaFormDialog')?.addEventListener('close', () => { encerrarDesenho(); focoForm = ''; $('mapaLocalStatus').textContent = 'Clique no mapa para marcar o mato.'; $('mapaColarLocal').value = ''; });
    $('mapaEmpreiteiroId')?.addEventListener('change', sugerirValorEmpreiteiro);
    atualizar();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
document.addEventListener('app:section-change', e => { if (e.detail?.id === 'view-mapa') { instalar(); setTimeout(desenharGeral, 60); } });
