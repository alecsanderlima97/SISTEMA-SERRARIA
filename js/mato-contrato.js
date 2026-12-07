// Mapa > mato: importação do contorno (KML/KMZ do Google Earth), mapa com os contornos,
// parcelas do contrato e valor do empreiteiro no mato. Cálculos em mato-geo-core.mjs.
import { lerKml, areaContorno, centroide, simplificar, parcelasContrato, situacaoPrazoCorte } from './mato-geo-core.mjs?v=1';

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

async function importarContorno(file) {
    const status = $('mapaKmlStatus');
    try {
        if (file.size > 10 * 1024 * 1024) throw new Error('Arquivo muito grande (máx. 10 MB).');
        const { poligonos, nome } = lerKml(await lerArquivoContorno(file));
        if (!poligonos.length) throw new Error('Não encontrei um polígono no arquivo. No Google Earth, desenhe o contorno como polígono e exporte em KML.');
        const maior = poligonos.reduce((a, b) => (areaContorno([b]).m2 > areaContorno([a]).m2 ? b : a));
        const pontos = simplificar(maior);
        const area = areaContorno([pontos]);
        const c = centroide([pontos]);
        $('mapaPoligono').value = JSON.stringify(pontos);
        $('mapaPoligono').dataset.arquivo = file.name;
        // área em alqueire paulista e localização pelo centro do contorno
        if ($('mapaAreaValor')) { $('mapaAreaValor').value = area.alqueiresPaulista.toFixed(2); $('mapaAreaUnidade').value = 'alqueire_paulista'; $('mapaAreaValor').dispatchEvent(new Event('input', { bubbles: true })); }
        if (c && $('mapaLatitude') && $('mapaLongitude')) { $('mapaLatitude').value = c.lat.toFixed(6); $('mapaLongitude').value = c.lng.toFixed(6); $('mapaLatitude').dispatchEvent(new Event('change', { bubbles: true })); }
        if (nome && $('mapaNomeMato') && !$('mapaNomeMato').value.trim()) $('mapaNomeMato').value = nome.toUpperCase();
        status.textContent = `${file.name}: ${nf(area.alqueiresPaulista)} alqueires paulista (${nf(area.hectares)} ha). Clique em Salvar mato.`;
        atualizar();
    } catch (err) {
        status.textContent = err.message || 'Não foi possível ler o arquivo.';
    }
}

let mapa = null, camada = null;
async function desenharMapa() {
    const box = $('mapaLeaflet');
    if (!box) return;
    const atual = poligonoAtual();
    const todos = (window.obterMapaMatos?.() || []).filter(m => Array.isArray(m.poligono) && m.poligono.length >= 3);
    if (!atual.length && !todos.length) { box.hidden = true; return; }
    box.hidden = false;
    let L;
    try { L = await garantirLeaflet(); } catch (_) { box.hidden = true; return; }
    if (!mapa) {
        mapa = L.map(box, { scrollWheelZoom: false });
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagens © Esri' }).addTo(mapa);
        camada = L.layerGroup().addTo(mapa);
    }
    camada.clearLayers();
    const idAtual = $('mapaMatoId')?.value;
    const limites = [];
    todos.filter(m => m.id !== idAtual).forEach(m => {
        const p = L.polygon(m.poligono.map(x => [x.lat, x.lng]), { color: '#f59e0b', weight: 2, fillOpacity: 0.15 }).addTo(camada);
        p.bindTooltip(`${esc(m.nome || 'Mato')} · ${nf(areaContorno([m.poligono]).alqueiresPaulista)} alq.`);
        limites.push(...m.poligono.map(x => [x.lat, x.lng]));
    });
    if (atual.length) {
        const p = L.polygon(atual.map(x => [x.lat, x.lng]), { color: '#22c55e', weight: 3, fillOpacity: 0.25 }).addTo(camada);
        p.bindTooltip(`Este mato · ${nf(areaContorno([atual]).alqueiresPaulista)} alq. paulista`, { permanent: true, direction: 'center' });
        mapa.fitBounds(p.getBounds(), { padding: [20, 20] });
    } else if (limites.length) {
        mapa.fitBounds(limites, { padding: [20, 20] });
    }
    setTimeout(() => mapa.invalidateSize(), 50);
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
    const status = $('mapaKmlStatus');
    if (status && tem && /Nenhum contorno/.test(status.textContent)) {
        const a = areaContorno([poligonoAtual()]);
        status.textContent = `Contorno${$('mapaPoligono').dataset.arquivo ? ` (${$('mapaPoligono').dataset.arquivo})` : ''}: ${nf(a.alqueiresPaulista)} alqueires paulista (${nf(a.hectares)} ha)`;
    } else if (status && !tem) status.textContent = 'Nenhum contorno importado';
    renderParcelas();
    desenharMapa();
}
window.atualizarContratoMato = atualizar;

function instalar() {
    if (!$('mapaKml') || $('mapaKml').dataset.pronto) return;
    $('mapaKml').dataset.pronto = '1';
    $('mapaKml').addEventListener('change', e => { const f = e.target.files?.[0]; if (f) importarContorno(f); e.target.value = ''; });
    $('mapaKmlRemover')?.addEventListener('click', () => { $('mapaPoligono').value = '[]'; $('mapaPoligono').dataset.arquivo = ''; $('mapaKmlStatus').textContent = 'Nenhum contorno importado'; atualizar(); });
    ['mapaPrecoMato', 'mapaParcelas', 'mapaPrimeiroVencimento', 'mapaIntervaloDias', 'mapaPrazoCorte', 'mapaStatus', 'mapaAreaValor', 'mapaAreaUnidade'].forEach(id => {
        $(id)?.addEventListener('input', renderParcelas);
        $(id)?.addEventListener('change', renderParcelas);
    });
    $('mapaEmpreiteiroId')?.addEventListener('change', sugerirValorEmpreiteiro);
    atualizar();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
document.addEventListener('app:section-change', e => { if (e.detail?.id === 'view-mapa') { instalar(); setTimeout(atualizar, 300); } });
