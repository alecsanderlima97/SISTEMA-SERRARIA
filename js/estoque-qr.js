// Etiquetas QR (itens do estoque e maquinas), leitura do QR e baixa por voz.
// Regra: QR ou voz so PREENCHEM o formulario de saida; o usuario confere e confirma.
import { lerConteudoQr, interpretarComandoBaixa } from './estoque-comando-core.mjs?v=1';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const urlBase = () => (/^https?:$/.test(location.protocol) ? `${location.origin}/` : 'https://sistema-serraria.vercel.app/');
const urlItem = (codigo) => `${urlBase()}?view=estoque&item=${encodeURIComponent(codigo)}`;
const urlFrota = (codigo) => `${urlBase()}?view=frotas&codigo=${encodeURIComponent(codigo)}`;

let libQr = null;
function carregarLibQr() {
    if (window.qrcode) return Promise.resolve();
    if (!libQr) {
        libQr = new Promise((ok, falha) => {
            const s = document.createElement('script');
            s.src = 'assets/vendor/qrcode/qrcode.js?v=1.4.4';
            s.onload = () => ok();
            s.onerror = () => { libQr = null; falha(new Error('Nao foi possivel carregar o gerador de QR.')); };
            document.head.appendChild(s);
        });
    }
    return libQr;
}
function qrSvg(texto) {
    const qr = window.qrcode(0, 'M');
    qr.addData(texto);
    qr.make();
    return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

function frotasQr() {
    if (typeof window.listarFrotaQr === 'function') return window.listarFrotaQr();
    try { return JSON.parse(localStorage.getItem('orquestra_frota') || '[]'); } catch (_) { return []; }
}
async function itensQr() {
    if (typeof window.garantirCodigosEstoque === 'function') return window.garantirCodigosEstoque();
    return window.listarItensEstoqueQr?.() || [];
}

// ---------- Impressao ----------
window.imprimirEtiquetasQr = async function(tipo, ids = null) {
    try { await carregarLibQr(); } catch (e) { alert(e.message); return; }
    let lista = tipo === 'frota' ? frotasQr() : await itensQr();
    if (Array.isArray(ids)) lista = lista.filter(x => ids.includes(x.id));
    if (!lista.length) { alert('Nada para imprimir.'); return; }
    const win = window.open('', '_blank');
    if (!win) { alert('Libere pop-ups para este site para imprimir as etiquetas.'); return; }
    const etiquetas = lista.map(x => {
        const codigo = tipo === 'frota' ? String(x.codigo || '').toUpperCase() : String(x.codigoInterno || '').toUpperCase();
        if (!codigo) return '';
        const titulo = tipo === 'frota' ? (x.modelo || '-') : (x.nome || '-');
        const sub = tipo === 'frota'
            ? [x.placa, x.grupo].filter(Boolean).join(' · ')
            : [x.categoria, x.codigoProduto ? `Cód. fornecedor ${x.codigoProduto}` : ''].filter(Boolean).join(' · ');
        const url = tipo === 'frota' ? urlFrota(codigo) : urlItem(codigo);
        return `<div class="et"><div class="qr">${qrSvg(url)}</div><div class="tx"><div class="cod">${esc(codigo)}</div><div class="nome">${esc(titulo)}</div><div class="sub">${esc(sub)}</div><div class="dica">${tipo === 'frota' ? 'Máquina' : 'Escaneie para dar baixa'}</div></div></div>`;
    }).join('');
    win.document.write(`<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8"><title>Etiquetas QR</title><style>
        @page { size: A4; margin: 8mm; }
        body { font-family: Arial, sans-serif; margin: 0; color: #111; }
        .grade { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
        .et { border: 1px dashed #777; border-radius: 2mm; padding: 2mm; display: flex; gap: 2mm; align-items: center; height: 34mm; box-sizing: border-box; page-break-inside: avoid; overflow: hidden; }
        .qr { width: 30mm; height: 30mm; flex: 0 0 30mm; } .qr svg { width: 100%; height: 100%; }
        .tx { min-width: 0; } .cod { font-size: 15pt; font-weight: 900; letter-spacing: .5px; }
        .nome { font-size: 9pt; font-weight: 700; text-transform: uppercase; line-height: 1.15; max-height: 3.5em; overflow: hidden; }
        .sub, .dica { font-size: 7pt; color: #444; margin-top: 1mm; }
        .barra { padding: 10px; font-size: 13px; } @media print { .barra { display: none; } }
    </style></head><body><div class="barra">${lista.length} etiqueta(s). Recorte e cole/grampeie na prateleira ou na máquina. <button onclick="print()">Imprimir</button></div><div class="grade">${etiquetas}</div>
    <script>window.onload = () => setTimeout(() => print(), 400);<\/script></body></html>`);
    win.document.close();
};

// ---------- Painel ----------
function painel() {
    let el = document.getElementById('estqrPainel');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'estqrPainel';
    el.className = 'estqr-modal';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'estqrTitulo');
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el) fecharPainel(); });
    return el;
}
function fecharPainel() {
    pararCamera();
    const el = document.getElementById('estqrPainel');
    if (el) el.hidden = true;
}
window.fecharPainelQrEstoque = fecharPainel;

window.abrirEtiquetasQrEstoque = async function() {
    const el = painel();
    el.innerHTML = '<div class="estqr-box"><p>Preparando códigos...</p></div>';
    el.hidden = false;
    const itens = (await itensQr()).slice().sort((a, b) => String(a.codigoInterno).localeCompare(String(b.codigoInterno)));
    const frotas = frotasQr();
    el.innerHTML = `<div class="estqr-box">
        <div class="estqr-head"><h3 id="estqrTitulo"><i class="fa-solid fa-qrcode"></i> Etiquetas QR</h3><button type="button" class="btn-secondary" onclick="window.fecharPainelQrEstoque()" aria-label="Fechar">✕</button></div>
        <p class="estqr-ajuda">Cada item e cada máquina tem um código. Imprima, grampeie na prateleira/máquina e escaneie com a câmera do celular: abre direto a baixa daquele item.</p>
        <div class="estqr-acoes">
            <button type="button" class="btn-primary" onclick="window.imprimirSelecionadosQrEstoque()"><i class="fa-solid fa-print"></i> Imprimir itens marcados</button>
            <button type="button" class="btn-secondary" onclick="window.imprimirEtiquetasQr('frota')"><i class="fa-solid fa-truck-pickup"></i> Imprimir todas as máquinas (${frotas.length})</button>
        </div>
        <div class="estqr-filtro"><input type="search" id="estqrBusca" placeholder="Buscar item ou código..." aria-label="Buscar item"><label><input type="checkbox" id="estqrTodos" checked> Marcar todos</label></div>
        <div class="estqr-lista" id="estqrLista">${itens.map(i => `<label class="estqr-linha" data-busca="${esc(`${i.codigoInterno} ${i.nome} ${i.categoria} ${i.codigoProduto || ''}`.toLowerCase())}"><input type="checkbox" value="${esc(i.id)}" checked><b>${esc(i.codigoInterno || '—')}</b><span>${esc(i.nome)}</span><small>${esc(i.categoria || '')}</small></label>`).join('') || '<p>Nenhum item no estoque.</p>'}</div>
    </div>`;
    const busca = el.querySelector('#estqrBusca');
    busca.addEventListener('input', () => {
        const q = busca.value.trim().toLowerCase();
        el.querySelectorAll('.estqr-linha').forEach(l => { l.hidden = q && !l.dataset.busca.includes(q); });
    });
    el.querySelector('#estqrTodos').addEventListener('change', e => {
        el.querySelectorAll('.estqr-linha:not([hidden]) input').forEach(c => { c.checked = e.target.checked; });
    });
};
window.imprimirSelecionadosQrEstoque = function() {
    const ids = [...document.querySelectorAll('#estqrLista input:checked')].map(c => c.value);
    if (!ids.length) { alert('Marque ao menos um item.'); return; }
    window.imprimirEtiquetasQr('estoque', ids);
};

// ---------- Leitura do QR ----------
let stream = null;
let lendo = false;
function pararCamera() {
    lendo = false;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
}
function modalMovAberto() {
    const m = document.getElementById('modalNovaMovimentacao');
    return m && m.style.display !== 'none' && m.style.display !== '';
}

async function tratarLeitura(texto) {
    const lido = lerConteudoQr(texto);
    if (!lido) return false;
    if (lido.tipo === 'estoque') {
        const item = (window.listarItensEstoqueQr?.() || []).find(i => String(i.codigoInterno || '').toUpperCase() === lido.codigo);
        if (!item) { alert(`Nenhum item com o código ${lido.codigo}.`); return false; }
        fecharPainel();
        window.navegarPara?.('view-estoque');
        await window.abrirBaixaEstoque({ itemId: item.id });
        return true;
    }
    if (lido.tipo === 'frota') {
        const maq = frotasQr().find(f => String(f.codigo || '').toUpperCase() === lido.codigo);
        if (!maq) { alert(`Nenhuma máquina com o código ${lido.codigo}.`); return false; }
        fecharPainel();
        if (modalMovAberto()) {
            const s = document.getElementById('movFrotaId');
            if (s && [...s.options].some(o => o.value === maq.id)) { s.value = maq.id; window.onChangeMovFrota?.(); }
            return true;
        }
        window.abrirFrotaPorCodigo?.(lido.codigo);
        return true;
    }
    alert('Esse QR não é de um item ou máquina do sistema.');
    return false;
}

window.escanearQrEstoque = async function(alvo = 'qualquer') {
    const el = painel();
    const temDetector = 'BarcodeDetector' in window;
    el.innerHTML = `<div class="estqr-box">
        <div class="estqr-head"><h3 id="estqrTitulo"><i class="fa-solid fa-camera"></i> ${alvo === 'frota' ? 'Escanear máquina' : 'Escanear etiqueta'}</h3><button type="button" class="btn-secondary" onclick="window.fecharPainelQrEstoque()" aria-label="Fechar">✕</button></div>
        ${temDetector ? '<video id="estqrVideo" class="estqr-video" playsinline muted></video>' : '<p class="estqr-ajuda">Este navegador não lê QR pela câmera dentro do sistema. Use a câmera do celular apontando para a etiqueta: o sistema abre sozinho.</p>'}
        <form id="estqrManual" class="estqr-filtro"><input id="estqrCodigo" placeholder="Ou digite o código (ex.: EST-0012)" aria-label="Código da etiqueta" autocomplete="off"><button type="submit" class="btn-primary">Abrir</button></form>
        <p id="estqrMsg" class="estqr-ajuda" aria-live="polite"></p>
    </div>`;
    el.hidden = false;
    el.querySelector('#estqrManual').addEventListener('submit', e => { e.preventDefault(); tratarLeitura(el.querySelector('#estqrCodigo').value); });
    if (!temDetector) { el.querySelector('#estqrCodigo').focus(); return; }
    try {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const video = el.querySelector('#estqrVideo');
        video.srcObject = stream;
        await video.play();
        lendo = true;
        const loop = async () => {
            if (!lendo) return;
            try {
                const achados = await detector.detect(video);
                if (achados.length) { pararCamera(); await tratarLeitura(achados[0].rawValue); return; }
            } catch (_) { /* quadro ruim */ }
            setTimeout(loop, 250);
        };
        loop();
    } catch (e) {
        const msg = el.querySelector('#estqrMsg');
        if (msg) msg.textContent = 'Não foi possível abrir a câmera (libere a permissão). Você pode digitar o código.';
    }
};

// ---------- Voz ----------
window.executarComandoVozEstoque = async function(texto) {
    const itens = window.listarItensEstoqueQr?.() || [];
    const funcionarios = (await window.listarFuncionariosEstoqueQr?.()) || [];
    const r = interpretarComandoBaixa(texto, itens, frotasQr(), funcionarios);
    if (!r.item) {
        const parecidos = r.itensAmbiguos.slice(0, 5).map(i => `${i.codigoInterno || ''} ${i.nome}`.trim());
        return { ok: false, mensagem: parecidos.length
            ? `Achei mais de um item:\n- ${parecidos.join('\n- ')}\nFale o código da etiqueta ou o nome completo.`
            : 'Não achei o item. Fale o código da etiqueta (ex.: EST-0012) ou o nome do item.' };
    }
    window.navegarPara?.('view-estoque');
    await window.abrirBaixaEstoque({
        itemId: r.item.id,
        quantidade: r.quantidade || 0,
        frotaId: r.frota?.id || '',
        funcionarioId: r.funcionario?.id || '',
        observacao: `Lançado por voz: ${texto}`
    });
    const partes = [`${r.quantidade || '?'} × ${r.item.nome}`];
    if (r.frota) partes.push(`máquina ${r.frota.modelo || r.frota.codigo}`);
    if (r.funcionario) partes.push(`para ${r.funcionario.nome}`);
    return { ok: true, mensagem: `Formulário de saída preenchido: ${partes.join(' · ')}. Confira e clique em salvar.` };
};

function ouvir() {
    return new Promise((ok, falha) => {
        const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SR) { falha(new Error('Este navegador não tem reconhecimento de voz. Use o Chrome.')); return; }
        const rec = new SR();
        rec.lang = 'pt-BR';
        rec.interimResults = false;
        rec.onresult = e => ok(e.results[0][0].transcript || '');
        rec.onerror = e => falha(new Error(e.error === 'not-allowed' ? 'Microfone bloqueado. Libere o microfone no navegador.' : 'Não entendi. Tente de novo.'));
        rec.start();
    });
}
window.falarBaixaEstoque = async function(botao) {
    const original = botao?.innerHTML;
    if (botao) { botao.disabled = true; botao.innerHTML = '<i class="fa-solid fa-wave-square"></i> Ouvindo...'; }
    try {
        const texto = await ouvir();
        const r = await window.executarComandoVozEstoque(texto);
        if (!r.ok) alert(`"${texto}"\n\n${r.mensagem}`);
    } catch (e) {
        alert(e.message);
    } finally {
        if (botao) { botao.disabled = false; botao.innerHTML = original; }
    }
};

// ---------- Botoes nas telas ----------
function instalarBarra() {
    const sec = document.getElementById('view-estoque');
    if (sec && !sec.querySelector('.estqr-bar')) {
        const bar = document.createElement('div');
        bar.className = 'estqr-bar';
        bar.innerHTML = `<button type="button" class="btn-secondary" onclick="window.abrirEtiquetasQrEstoque()"><i class="fa-solid fa-qrcode"></i> Etiquetas QR</button>
            <button type="button" class="btn-secondary" onclick="window.escanearQrEstoque()"><i class="fa-solid fa-camera"></i> Escanear</button>
            <button type="button" class="btn-primary" onclick="window.falarBaixaEstoque(this)" title='Ex.: "dar baixa em 2 filtros de óleo na pá carregadeira" ou "entregar 1 luva para o Rafael"'><i class="fa-solid fa-microphone"></i> Falar baixa</button>`;
        const head = sec.querySelector('.main-header');
        head ? head.after(bar) : sec.prepend(bar);
    }
    const secF = document.getElementById('view-frotas');
    if (secF && !secF.querySelector('.estqr-bar')) {
        const bar = document.createElement('div');
        bar.className = 'estqr-bar hide-on-print';
        bar.innerHTML = '<button type="button" class="btn-secondary" onclick="window.imprimirEtiquetasQr(\'frota\')"><i class="fa-solid fa-qrcode"></i> Etiquetas QR de todas as máquinas</button>';
        const head = secF.querySelector('.main-header');
        head ? head.after(bar) : secF.prepend(bar);
    }
    const label = document.querySelector('label[for="movFrotaId"]');
    if (label && !label.querySelector('.estqr-mini')) {
        label.insertAdjacentHTML('beforeend', ' <button type="button" class="estqr-mini" onclick="window.escanearQrEstoque(\'frota\')"><i class="fa-solid fa-camera"></i> escanear máquina</button>');
    }
}

// Link do QR aberto pela camera do celular: ?view=estoque&item=EST-0001
function deepLink() {
    // guarda o codigo: se o celular precisar fazer login antes, a baixa abre depois do login
    const p = new URLSearchParams(location.search);
    let codigo = '';
    if ((p.get('view') || '').toLowerCase() === 'estoque' && p.get('item')) {
        codigo = p.get('item').toUpperCase();
        try { sessionStorage.setItem('estqr_pendente', codigo); } catch (_) {}
    } else {
        try { codigo = sessionStorage.getItem('estqr_pendente') || ''; } catch (_) {}
    }
    if (!codigo) return;
    let tentativas = 0;
    const tentar = async () => {
        tentativas++;
        const itens = window.listarItensEstoqueQr?.() || [];
        const item = itens.find(i => String(i.codigoInterno || '').toUpperCase() === codigo);
        if (item && typeof window.abrirBaixaEstoque === 'function' && typeof window.navegarPara === 'function') {
            try { sessionStorage.removeItem('estqr_pendente'); } catch (_) {}
            if (location.search) history.replaceState(null, '', location.pathname);
            window.navegarPara('view-estoque');
            setTimeout(() => window.abrirBaixaEstoque({ itemId: item.id }), 300);
            return;
        }
        if (tentativas < 30) setTimeout(tentar, 700);
        else {
            try { sessionStorage.removeItem('estqr_pendente'); } catch (_) {}
            alert(`Não encontrei o item ${codigo} no estoque.`);
        }
    };
    setTimeout(tentar, 800);
}

document.addEventListener('app:section-change', () => setTimeout(instalarBarra, 50));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !document.getElementById('estqrPainel')?.hidden) fecharPainel(); });
setInterval(instalarBarra, 2000);
instalarBarra();
deepLink();
