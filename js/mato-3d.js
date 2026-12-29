// Simulador 3D do mato: relevo com satélite e árvores em pé, e pilhas de tora em escala real.
// Relevo: Terrain Tiles (Mapzen, dados SRTM/USGS) no AWS. Satélite: Esri. 3D: three.js 0.160 (MIT) no cdnjs.
import { pilhasDeTora, pixelDoMapa, metrosPorPixel, altitudeDaCor, recorteDoMato, dentro, limparAltitudes, arvoresNoMato } from './mato-3d-core.mjs?v=1';

const TRES = {
    src: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/0.160.0/three.min.js',
    integrity: 'sha512-vnmn/Qqn6aG0POAc9mIGzjq0IybrvxJXYDafNvp9JSnDGxeF3pbkSqLvf+YGd5ku63pT7sa/jxHn7/d0mU8+tA=='
};
const nf = (v, d = 1) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const lerNum = v => Number(String(v).trim().replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));

let carregando3D = null;
function garantirThree() {
    if (window.THREE) return Promise.resolve(window.THREE);
    carregando3D ||= new Promise((ok, erro) => {
        const s = document.createElement('script');
        s.src = TRES.src; s.integrity = TRES.integrity; s.crossOrigin = 'anonymous';
        s.onload = () => ok(window.THREE);
        s.onerror = () => { s.remove(); carregando3D = null; erro(new Error('biblioteca 3D não carregou')); };
        document.head.appendChild(s);
    });
    return carregando3D;
}

// ---------- janela ----------
let dlg = null, atual = null, visor = null, aba = 'pilhas', vez = 0;
const q = s => dlg.querySelector(s);

function criarJanela() {
    dlg = document.createElement('dialog');
    dlg.className = 'fin-dialogo mato-dialogo mato-3d';
    dlg.setAttribute('aria-labelledby', 'mato3dTitulo');
    dlg.innerHTML = `
        <div class="fin-dialogo-topo">
            <h2 id="mato3dTitulo"></h2>
            <button type="button" class="fin-dialogo-fechar" aria-label="Fechar">&times;</button>
        </div>
        <div class="mato-3d-corpo">
            <div class="mato-3d-abas">
                <button type="button" class="fin-btn" data-aba="terreno">Terreno</button>
                <button type="button" class="fin-btn" data-aba="pilhas">Pilhas de tora</button>
            </div>
            <div class="mato-3d-tela">
                <canvas tabindex="0" role="img"></canvas>
                <p class="mato-3d-aviso" role="status"></p>
                <div class="mato-3d-zoom">
                    <button type="button" data-zoom="0.75" aria-label="Aproximar">+</button>
                    <button type="button" data-zoom="1.33" aria-label="Afastar">&minus;</button>
                </div>
                <small class="mato-3d-fonte"></small>
            </div>
            <p class="mato-apoio">Arraste para girar, use a roda do mouse ou dois dedos para aproximar e o botão direito para mover. No teclado: setas, + e −.</p>
            <dl class="mato-dados mato-3d-dados" aria-live="polite"></dl>
            <div class="mato-3d-controles" data-de="terreno">
                <button type="button" class="fin-btn" id="mato3dPerto">Aproximar das árvores</button>
                <button type="button" class="fin-btn" id="mato3dToda">Ver a área toda</button>
                <label class="mato-3d-marcar" id="mato3dArvoresBox"><input type="checkbox" id="mato3dArvores"> Mostrar as árvores</label>
                <label class="mato-3d-marcar"><input type="checkbox" id="mato3dExagero"> Dobrar a altura dos morros para enxergar melhor</label>
            </div>
            <div class="mato-3d-controles" data-de="pilhas">
                <div class="input-group"><label for="mato3dVolume">Volume removido (m³)</label><input id="mato3dVolume" inputmode="decimal"></div>
                <div class="input-group"><label for="mato3dAltura">Altura da pilha (m)</label><input id="mato3dAltura" inputmode="decimal"></div>
                <div class="input-group"><label for="mato3dLargura">Largura da pilha (m)</label><input id="mato3dLargura" inputmode="decimal"></div>
                <div class="input-group"><label for="mato3dComp">Comprimento de cada pilha (m)</label><input id="mato3dComp" inputmode="decimal"></div>
                <label class="mato-3d-marcar" id="mato3dFaltaBox"><input type="checkbox" id="mato3dFalta"> Mostrar também o que ainda falta sair</label>
            </div>
        </div>`;
    document.getElementById('view-mapa').appendChild(dlg);
    q('.fin-dialogo-fechar').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => { vez++; visor?.fim(); visor = null; });
    dlg.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.aba)));
    dlg.querySelectorAll('[data-zoom]').forEach(b => b.addEventListener('click', () => visor?.zoom(Number(b.dataset.zoom))));
    ['#mato3dExagero', '#mato3dArvores'].forEach(s => q(s).addEventListener('change', () => mostrar('terreno', true)));
    q('#mato3dPerto').addEventListener('click', () => visor?.olhar(atual.cameras.perto));
    q('#mato3dToda').addEventListener('click', () => visor?.olhar(atual.cameras.toda));
    let espera;
    ['#mato3dVolume', '#mato3dAltura', '#mato3dLargura', '#mato3dComp', '#mato3dFalta'].forEach(s => q(s).addEventListener('input', () => {
        clearTimeout(espera); espera = setTimeout(() => { if (dlg.open && aba === 'pilhas') mostrar('pilhas'); }, 250);
    }));
}

export async function abrirSimulador3D(mato) {
    if (!dlg) criarJanela();
    atual = { ...mato, recorte: recorteDoMato(mato), terreno: null };
    q('#mato3dTitulo').textContent = `${mato.nome || 'Mato'} em 3D`;
    q('#mato3dVolume').value = nf(mato.volume, 2);
    q('#mato3dAltura').value = '3,00';
    q('#mato3dLargura').value = '2,40';
    q('#mato3dComp').value = '10,00';
    q('#mato3dExagero').checked = false;
    q('#mato3dArvores').checked = true;
    q('#mato3dFalta').checked = false;
    q('#mato3dFaltaBox').hidden = !(mato.volumeEstimado > 0);
    dlg.showModal();
    await mostrar(atual.recorte ? 'terreno' : 'pilhas');
}

const avisar = t => { q('.mato-3d-aviso').textContent = t; q('.mato-3d-aviso').hidden = !t; };
function dados(itens) {
    const box = q('.mato-3d-dados');
    box.replaceChildren(...itens.map(([a, b]) => {
        const d = document.createElement('div'), t = document.createElement('dt'), v = document.createElement('dd');
        t.textContent = a; v.textContent = b; d.append(t, v); return d;
    }));
    q('canvas').setAttribute('aria-label', itens.map(i => i.join(': ')).join('. '));
}

async function mostrar(qual, manterCamera = false) {
    const minha = ++vez;
    const mesma = aba === qual && visor?.temCena();
    aba = qual;
    dlg.querySelectorAll('[data-aba]').forEach(b => { b.classList.toggle('fin-btn-principal', b.dataset.aba === qual); b.setAttribute('aria-pressed', b.dataset.aba === qual); });
    dlg.querySelectorAll('[data-de]').forEach(c => { c.hidden = c.dataset.de !== qual; });
    if (!mesma) { visor?.limpar(); dados([]); avisar('Montando o 3D...'); }
    q('.mato-3d-fonte').textContent = '';
    try {
        const THREE = await garantirThree();
        if (minha !== vez) return;
        try { visor ||= criarVisor(THREE, q('canvas')); } catch (_) { throw new Error('Este navegador ou computador está sem suporte a 3D.'); }
        if (qual === 'terreno') {
            if (!atual.recorte) { visor.limpar(); avisar('Este mato não tem ponto nem área no mapa. Marque o local em Editar para ver o terreno.'); return; }
            const mato = atual;
            mato.terreno ||= await baixarTerreno(mato);
            if (minha !== vez) return;
            montarTerreno(THREE, mato, manterCamera && mesma);
        } else montarPilhas(THREE, mesma);
    } catch (erro) {
        if (minha !== vez) return;
        console.warn('Simulador 3D:', erro);
        visor?.limpar(); dados([]);
        avisar(/suporte|relevo/.test(erro.message) ? erro.message : 'O 3D não carregou. Verifique a internet e abra de novo.');
    }
}

// ---------- câmera e desenho (só redesenha quando algo muda) ----------
function criarVisor(THREE, canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100000);
    const alvo = new THREE.Vector3();
    let cena = null, dist = 10, giro = 0.6, subida = 0.6, limites = [1, 100], piso = null, pedido = 0;
    const desenhar = () => {
        pedido = 0;
        if (!cena) return;
        camera.position.set(alvo.x + dist * Math.cos(subida) * Math.sin(giro), alvo.y + dist * Math.sin(subida), alvo.z + dist * Math.cos(subida) * Math.cos(giro));
        if (piso) camera.position.y = Math.max(camera.position.y, piso(camera.position.x, camera.position.z)); // nunca embaixo da terra
        camera.near = dist / 200; camera.far = dist * 20 + limites[1] * 2;
        camera.updateProjectionMatrix();
        camera.lookAt(alvo);
        renderer.render(cena, camera);
    };
    const pedir = () => { pedido ||= requestAnimationFrame(desenhar); };
    const tamanho = () => {
        const { clientWidth: w, clientHeight: h } = canvas.parentElement;
        if (!w || !h) return;
        renderer.setSize(w, h, false); camera.aspect = w / h; pedir();
    };
    const obs = new ResizeObserver(tamanho);
    obs.observe(canvas.parentElement);
    const girar = (dx, dy) => { giro -= dx; subida = Math.min(1.5, Math.max(0.06, subida + dy)); pedir(); };
    const zoom = f => { dist = Math.min(limites[1], Math.max(limites[0], dist * f)); pedir(); };
    const mover = (dx, dy) => {
        const k = dist / canvas.clientHeight * 0.8;
        alvo.x -= (dx * Math.cos(giro) + dy * Math.sin(giro)) * k;
        alvo.z -= (-dx * Math.sin(giro) + dy * Math.cos(giro)) * k;
        const r = limites[1] / 2;
        alvo.x = Math.min(r, Math.max(-r, alvo.x)); alvo.z = Math.min(r, Math.max(-r, alvo.z));
        pedir();
    };
    const dedos = new Map();
    const sair = new AbortController(), op = { signal: sair.signal };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); dedos.set(e.pointerId, { x: e.clientX, y: e.clientY }); }, op);
    canvas.addEventListener('pointermove', e => {
        const antes = dedos.get(e.pointerId);
        if (!antes) return;
        const dx = e.clientX - antes.x, dy = e.clientY - antes.y;
        if (dedos.size === 1) { if (e.buttons & 2 || e.shiftKey) mover(dx, dy); else girar(dx * 0.007, dy * 0.007); }
        else {
            const outro = [...dedos].find(([id]) => id !== e.pointerId)[1];
            zoom(Math.hypot(antes.x - outro.x, antes.y - outro.y) / Math.max(20, Math.hypot(e.clientX - outro.x, e.clientY - outro.y)));
            mover(dx / 2, dy / 2);
        }
        dedos.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }, op);
    ['pointerup', 'pointercancel'].forEach(n => canvas.addEventListener(n, e => dedos.delete(e.pointerId), op));
    canvas.addEventListener('contextmenu', e => e.preventDefault(), op);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(Math.sign(e.deltaY) * 0.12)); }, { ...op, passive: false });
    canvas.addEventListener('keydown', e => {
        const acao = { ArrowLeft: () => girar(0.12, 0), ArrowRight: () => girar(-0.12, 0), ArrowUp: () => girar(0, 0.08), ArrowDown: () => girar(0, -0.08), '+': () => zoom(0.85), '=': () => zoom(0.85), '-': () => zoom(1.18) }[e.key];
        if (acao) { e.preventDefault(); acao(); }
    }, op);
    const limpar = () => {
        cena?.traverse(o => {
            o.geometry?.dispose();
            [].concat(o.material || []).forEach(m => { m.map?.dispose(); m.dispose(); });
            if (o.isInstancedMesh) o.dispose();
        });
        cena = null; renderer.clear();
    };
    return {
        zoom, limpar, temCena: () => Boolean(cena), dica: () => renderer.capabilities.getMaxAnisotropy(),
        olhar(c) {
            tamanho();
            alvo.set(...c.alvo); ({ dist, giro, subida, limites } = c);
            dist = Math.min(limites[1], dist * Math.max(1, 1.3 / camera.aspect)); // tela estreita: afasta para caber
            pedir();
        },
        mostrar(nova, camera0, novoPiso = null) {
            limpar(); cena = nova; piso = novoPiso;
            if (camera0) this.olhar(camera0); else tamanho();
            desenhar();
        },
        fim() { sair.abort(); obs.disconnect(); cancelAnimationFrame(pedido); limpar(); renderer.dispose(); }
    };
}

function novaCena(THREE, cor) {
    const cena = new THREE.Scene();
    cena.background = new THREE.Color(cor);
    cena.add(new THREE.HemisphereLight(0xffffff, 0x8d8468, 2.2));
    const sol = new THREE.DirectionalLight(0xfff4dd, 2);
    sol.position.set(-0.6, 1, 0.75);
    cena.add(sol);
    return cena;
}

// ---------- terreno ----------
function imagem(url) {
    return new Promise((ok, erro) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = erro; i.src = url; });
}
// Junta os quadrados do mapa que cobrem o recorte em uma imagem só.
async function mosaico(recorte, zoom, url, obrigatorio) {
    const mpp = metrosPorPixel(recorte.lat, zoom), c = pixelDoMapa(recorte.lat, recorte.lng, zoom);
    const lado = Math.round(recorte.lado / mpp), x0 = Math.round(c.x - lado / 2), y0 = Math.round(c.y - lado / 2);
    const tela = document.createElement('canvas');
    tela.width = tela.height = lado;
    const ctx = tela.getContext('2d', { willReadFrequently: obrigatorio });
    ctx.fillStyle = '#6b7a55'; ctx.fillRect(0, 0, lado, lado);
    const partes = [];
    for (let tx = Math.floor(x0 / 256); tx * 256 < x0 + lado; tx++) for (let ty = Math.floor(y0 / 256); ty * 256 < y0 + lado; ty++) {
        partes.push(imagem(url(zoom, tx, ty)).then(i => { ctx.drawImage(i, tx * 256 - x0, ty * 256 - y0); return true; }, () => false));
    }
    const ok = await Promise.all(partes);
    if (obrigatorio && ok.includes(false)) throw new Error('O relevo desta área não carregou. Verifique a internet e abra de novo.');
    return { tela, ctx, lado, x0, y0, zoom, falhou: ok.includes(false) };
}
const zoomPara = (recorte, pixels, max) => Math.min(max, Math.max(8, Math.floor(Math.log2(pixels * metrosPorPixel(recorte.lat, 0) / recorte.lado))));

const GRADE = 160;
async function baixarTerreno({ recorte, poligono }) {
    const [relevo, foto] = await Promise.all([
        mosaico(recorte, zoomPara(recorte, 640, 14), (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, true),
        mosaico(recorte, zoomPara(recorte, 2048, 17), (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, false)
    ]);
    const px = relevo.ctx.getImageData(0, 0, relevo.lado, relevo.lado).data;
    const brutas = new Float32Array(relevo.lado ** 2);
    for (let i = 0; i < brutas.length; i++) brutas[i] = altitudeDaCor(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
    const { cotas: limpas } = limparAltitudes(brutas, relevo.lado, Math.max(100, 12 * metrosPorPixel(recorte.lat, relevo.zoom)));
    const cota = (x, y) => limpas[Math.min(relevo.lado - 1, Math.max(0, y)) * relevo.lado + Math.min(relevo.lado - 1, Math.max(0, x))];
    const altura = (u, v) => { // u, v de 0 a 1; interpola entre os quatro pixels vizinhos
        const x = u * relevo.lado - 0.5, y = v * relevo.lado - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j;
        return (cota(i, j) * (1 - a) + cota(i + 1, j) * a) * (1 - b) + (cota(i, j + 1) * (1 - a) + cota(i + 1, j + 1) * a) * b;
    };
    const cotas = new Float32Array((GRADE + 1) ** 2);
    for (let j = 0; j <= GRADE; j++) for (let i = 0; i <= GRADE; i++) cotas[j * (GRADE + 1) + i] = altura(i / GRADE, j / GRADE);

    const contorno = Array.isArray(poligono) && poligono.length >= 3
        ? poligono.map(p => { const m = pixelDoMapa(p.lat, p.lng, foto.zoom); return { x: (m.x - foto.x0) / foto.lado, y: (m.y - foto.y0) / foto.lado }; }) : null;
    if (contorno) { // escurece fora da área e pinta a divisa
        const { ctx, lado } = foto;
        const linha = () => contorno.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x * lado, p.y * lado));
        ctx.beginPath(); ctx.rect(0, 0, lado, lado); linha(); ctx.closePath();
        ctx.fillStyle = 'rgba(15, 23, 20, .42)'; ctx.fill('evenodd');
        ctx.beginPath(); linha(); ctx.closePath();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(4, lado / 260); ctx.lineJoin = 'round'; ctx.stroke();
    }
    // altitude e inclinação só dentro da área
    let min = Infinity, max = -Infinity, somaInc = 0, n = 0;
    const passo = 2 * recorte.lado / GRADE;
    for (let j = 1; j < GRADE; j++) for (let i = 1; i < GRADE; i++) {
        if (contorno && !dentro({ x: i / GRADE, y: j / GRADE }, contorno)) continue;
        const k = j * (GRADE + 1) + i, h = cotas[k];
        min = Math.min(min, h); max = Math.max(max, h);
        somaInc += Math.hypot(cotas[k + 1] - cotas[k - 1], cotas[k + GRADE + 1] - cotas[k - GRADE - 1]) / passo; n++;
    }
    return { cotas, foto, altura, contorno, min, max, inclinacao: n ? somaInc / n * 100 : null };
}

function montarTerreno(THREE, mato, manterCamera) {
    const { recorte, terreno: t, volume } = mato;
    const lado = recorte.lado, fator = q('#mato3dExagero').checked ? 2 : 1;
    const base = t.cotas.reduce((a, b) => Math.min(a, b));
    const cena = novaCena(THREE, 0xcfe0e8);
    const geo = new THREE.PlaneGeometry(lado, lado, GRADE, GRADE).rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, (t.cotas[i] - base) * fator);
    geo.computeVertexNormals();
    const tex = new THREE.CanvasTexture(t.foto.tela);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = visor.dica();
    cena.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex })));
    // laterais de terra, para parecer uma maquete
    const fundo = -lado * 0.04, v = [], idx = [], N = GRADE + 1;
    const borda = [];
    for (let i = 0; i < GRADE; i++) borda.push(i);
    for (let i = 0; i < GRADE; i++) borda.push(i * N + GRADE);
    for (let i = GRADE; i > 0; i--) borda.push(GRADE * N + i);
    for (let i = GRADE; i >= 0; i--) borda.push(i * N);
    borda.forEach((k, i) => {
        v.push(pos.getX(k), pos.getY(k), pos.getZ(k), pos.getX(k), fundo, pos.getZ(k));
        if (i) { const a = i * 2; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); }
    });
    const saia = new THREE.BufferGeometry();
    saia.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); saia.setIndex(idx); saia.computeVertexNormals();
    cena.add(new THREE.Mesh(saia, new THREE.MeshLambertMaterial({ color: 0x8a6a48, side: THREE.DoubleSide })));

    const chao = (x, z) => (t.altura(Math.min(1, Math.max(0, 0.5 + x / lado)), Math.min(1, Math.max(0, 0.5 + z / lado))) - base) * fator;
    const limites = [Math.min(25, lado / 10), lado * 3];
    mato.cameras = { toda: { alvo: [0, ((t.min + t.max) / 2 - base) * fator, 0], dist: lado * 1.35, giro: 0.6, subida: 0.62, limites } };
    // sem contorno, a área cadastrada vira um círculo em volta do ponto
    const raio = Math.sqrt(mato.hectares * 10000 / Math.PI) / lado;
    const area = t.contorno || (raio > 0 && raio <= 0.5 ? Array.from({ length: 40 }, (_, i) => ({ x: 0.5 + raio * Math.cos(i * Math.PI / 20), y: 0.5 + raio * Math.sin(i * Math.PI / 20) })) : null);
    const estimado = Number(mato.volumeEstimado) || 0;
    const fracao = mato.status === 'FINALIZADO' ? 1 : estimado > 0 ? Math.min(1, volume / estimado) : 0;
    q('#mato3dPerto').hidden = q('#mato3dArvoresBox').hidden = !area;
    if (area) {
        const mata = arvoresNoMato(area, lado, fracao, window.matchMedia('(max-width: 700px)').matches ? 5000 : 12000);
        if (q('#mato3dArvores').checked) plantar(THREE, cena, mata, chao);
        // de perto: olha para a divisa entre o que já foi cortado e o que está em pé
        const n = mata.arvores.length, i0 = Math.min(n - 1, mata.cortadas), faixa = mata.arvores.slice(i0, i0 + 60);
        const meio = lista => ['x', 'z'].map(k => lista.reduce((a, p) => a + p[k], 0) / lista.length);
        const [fx, fz] = meio(faixa.length ? faixa : mata.arvores);
        mato.cameras.perto = { alvo: [fx, chao(fx, fz) + 8, fz], dist: Math.max(80, mata.espaco * 9), giro: 0.6, subida: 0.3, limites };
        if (mata.cortadas > 0) {
            const [cx, cz] = meio(mata.arvores.slice(0, mata.cortadas)), pe = chao(cx, cz), alto = Math.max(45, lado * 0.07);
            const linha = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(cx, pe, cz), new THREE.Vector3(cx, pe + alto, cz)]);
            cena.add(new THREE.Line(linha, new THREE.LineBasicMaterial({ color: 0xffffff })));
            const placa = letreiro(THREE, mato.status === 'FINALIZADO' ? 'Corte finalizado' : `Já saiu ${nf(fracao * 100, 1)}%`, lado * 0.045);
            placa.position.set(cx, pe + alto + lado * 0.0225, cz); cena.add(placa);
        }
    }
    const piso = (x, z) => chao(x, z) + 3;
    visor.mostrar(cena, manterCamera ? null : mato.cameras.toda, piso);
    avisar('');
    q('.mato-3d-fonte').textContent = 'Imagens © Esri · Relevo: Mapzen Terrain Tiles, SRTM/USGS';
    dados([
        ['Ponto mais baixo', `${nf(t.min, 0)} m de altitude`],
        ['Ponto mais alto', `${nf(t.max, 0)} m de altitude`],
        ['Desnível', `${nf(t.max - t.min, 0)} m`],
        ['Inclinação média', t.inclinacao === null ? '-' : `${nf(t.inclinacao, 0)}%`],
        ...(mato.hectares > 0 ? [['Área', `${nf(mato.hectares)} ha`]] : []),
        ...(mato.hectares > 0 && volume > 0 ? [['Removido por hectare', `${nf(volume / mato.hectares)} m³`]] : []),
        ...(volume > 0 ? [['Já saiu', `${nf(volume, 2)} m³${estimado > 0 ? ` (${nf(volume / estimado * 100, 1)}%)` : ''}`]] : []),
        ...(mato.status === 'FINALIZADO' ? [] : [['Ainda em pé', estimado > 0 ? `${nf(Math.max(0, estimado - volume), 2)} m³ (estimado)` : 'Informe o volume estimado do mato']]),
        ['Árvores', area ? 'Desenho ilustrativo: a proporção cortada segue o volume, o lugar do corte não' : 'Desenhe o contorno do mato para ver as árvores'],
        ['Atenção', `Relevo aproximado, não substitui topografia${t.foto.falhou ? '. Parte da foto não carregou' : ''}${t.contorno ? '' : '. Sem contorno: mostrando 1 km em volta do ponto'}`]
    ]);
}

// Árvores em pé e tocos onde já foi cortado. Em área grande cada árvore desenhada representa várias.
function plantar(THREE, cena, { arvores, cortadas, espaco }, chao) {
    const alt = 20, raio = Math.min(5, Math.max(1.7, espaco * 0.42));
    const copa = new THREE.LatheGeometry([[0, 0.24], [1, 0.27], [0.42, 0.5], [0.74, 0.52], [0.3, 0.74], [0.48, 0.76], [0, 1]].map(([x, y]) => new THREE.Vector2(x * raio, y * alt)), 7);
    const tronco = new THREE.CylinderGeometry(0.16, 0.3, alt * 0.5, 5, 1, true).translate(0, alt * 0.25, 0);
    const rToco = Math.max(0.35, espaco * 0.07), toco = new THREE.CylinderGeometry(rToco, rToco * 1.15, 1.1, 7).translate(0, 0.35, 0);
    const m = new THREE.Matrix4(), giro = new THREE.Quaternion(), eixo = new THREE.Vector3(0, 1, 0), cor = new THREE.Color();
    const por = (lista, geo, material, tinge) => {
        if (!lista.length) { geo.dispose(); material.dispose(); return; }
        const malha = new THREE.InstancedMesh(geo, material, lista.length);
        lista.forEach((a, i) => {
            giro.setFromAxisAngle(eixo, a.tamanho * 40);
            malha.setMatrixAt(i, m.compose(new THREE.Vector3(a.x, chao(a.x, a.z) - 0.2, a.z), giro, new THREE.Vector3(1, 1, 1).multiplyScalar(a.tamanho)));
            if (tinge) malha.setColorAt(i, cor.setHSL(0.29 + (a.tamanho - 1) * 0.12, 0.36, 0.2 + (a.tamanho * 37 % 1) * 0.12));
        });
        malha.frustumCulled = false; cena.add(malha);
    };
    const emPe = arvores.slice(cortadas);
    por(emPe, copa, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), true);
    por(emPe, tronco, new THREE.MeshLambertMaterial({ color: 0x6f4e33 }), false);
    por(arvores.slice(0, cortadas), toco, new THREE.MeshLambertMaterial({ color: 0xd8ab72 }), false);
}

// ---------- pilhas ----------
// Fileiras de pilhas formando um pátio mais ou menos quadrado, centrado em zero.
function arrumar(comprimentos, { largura, comprimento }) {
    const passoX = comprimento + 2, passoZ = largura + 2.5;
    const colunas = Math.max(1, Math.min(comprimentos.length, Math.round(Math.sqrt(comprimentos.length * passoZ / passoX)) || 1));
    const linhas = Math.ceil(comprimentos.length / colunas);
    const L = colunas * passoX - 2, F = linhas * passoZ - 2.5;
    return {
        largura: L, fundo: F,
        itens: comprimentos.map((comp, i) => ({ comp, x: -L / 2 + (i % colunas) * passoX + comp / 2, z: F / 2 - largura / 2 - Math.floor(i / colunas) * passoZ }))
    };
}

function letreiro(THREE, texto, altura) {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const fonte = '700 44px Inter, Arial, sans-serif';
    x.font = fonte; c.width = Math.ceil(x.measureText(texto).width) + 40; c.height = 72;
    x.font = fonte; x.fillStyle = '#1f2937'; x.beginPath(); x.roundRect(0, 0, c.width, c.height, 14); x.fill();
    x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(texto, 20, 38);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false }));
    s.renderOrder = 5; s.scale.set(altura * c.width / c.height, altura, 1);
    return s;
}

function pontaDaTora(THREE) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d');
    x.fillStyle = '#e8c48d'; x.fillRect(0, 0, 64, 64);
    x.strokeStyle = '#b98546'; x.lineWidth = 2;
    for (let r = 5; r < 30; r += 6) { x.beginPath(); x.arc(32, 32, r, 0, 7); x.stroke(); }
    x.strokeStyle = '#6d4a2a'; x.lineWidth = 5; x.beginPath(); x.arc(32, 32, 30, 0, 7); x.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Toras encaixadas em cada pilha; com volume grande a tora fica mais grossa para o computador aguentar.
// As primeiras `jaSairam` pilhas são marrons, o resto (estimado) é verde.
function empilhar(THREE, cena, itens, jaSairam, { altura, largura }, chao) {
    const maximo = window.matchMedia('(max-width: 700px)').matches ? 12000 : 36000;
    const metros = itens.reduce((a, p) => a + p.comp, 0);
    const d = Math.min(altura / 2, Math.max(0.28, Math.sqrt(metros * altura / (0.866 * maximo))));
    const linhas = Math.max(1, Math.floor((altura - d) / (d * 0.866) + 1e-6) + 1);
    const passoY = linhas > 1 ? (altura - d) / (linhas - 1) : 0;
    const lugares = [[], []];
    itens.forEach((pilha, i) => {
        for (let l = 0; l < linhas; l++) {
            const recuo = l % 2 ? d / 2 : 0;
            const n = Math.max(l % 2 ? 0 : 1, Math.floor((pilha.comp - recuo) / d + 1e-6));
            for (let k = 0; k < n; k++) lugares[i < jaSairam ? 0 : 1].push([pilha.x - pilha.comp / 2 + recuo + d / 2 + k * d, chao + d / 2 + l * passoY, pilha.z]);
        }
    });
    let semente = 7;
    const acaso = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    const m = new THREE.Matrix4(), cor = new THREE.Color();
    [[0x9a6b42, 0xffffff], [0x7f9a80, 0xb9d0b4]].forEach(([casca, corte], g) => {
        const total = lugares[g].length;
        if (!total) return;
        const lateral = new THREE.MeshLambertMaterial({ color: casca });
        const ponta = new THREE.MeshLambertMaterial({ color: corte, map: pontaDaTora(THREE) });
        const toras = new THREE.InstancedMesh(new THREE.CylinderGeometry(d * 0.485, d * 0.485, largura, total > 15000 ? 7 : 12).rotateX(Math.PI / 2), [lateral, ponta, ponta], total);
        lugares[g].forEach((p, i) => { toras.setMatrixAt(i, m.setPosition(...p)); toras.setColorAt(i, cor.setScalar(0.5 + acaso() * 0.5)); });
        toras.frustumCulled = false; cena.add(toras);
    });
}

function montarPilhas(THREE, manterCamera) {
    const [volume, altura, largura, comprimento] = ['#mato3dVolume', '#mato3dAltura', '#mato3dLargura', '#mato3dComp'].map(s => lerNum(q(s).value));
    const invalido = !(volume >= 0 && volume <= 1e6) ? 'Informe um volume válido, até 1.000.000 m³.'
        : !(altura >= 0.5 && altura <= 10 && largura >= 0.5 && largura <= 15 && comprimento >= 1 && comprimento <= 200) ? 'Confira as medidas da pilha: altura até 10 m, largura até 15 m e comprimento até 200 m.' : '';
    if (invalido) { visor.limpar(); dados([]); avisar(invalido); return; }
    const medida = { altura, largura, comprimento };
    const saiu = pilhasDeTora(volume, medida);
    const falta = Math.max(0, Number(atual.volumeEstimado || 0) - volume);
    const resta = q('#mato3dFalta').checked ? pilhasDeTora(falta, medida) : { comprimentos: [] };
    const todas = [...saiu.comprimentos, ...resta.comprimentos];
    dados([
        ['Removido', `${nf(volume, 2)} m³`],
        ['Em pilhas', !saiu.comprimentos.length ? 'Nenhuma' : saiu.comprimentos.length === 1 ? `1 pilha de ${nf(saiu.metros, 2)} m` : `${saiu.comprimentos.length} pilhas de até ${nf(comprimento, 2)} m`],
        ['Tudo em uma pilha só', `${nf(saiu.metros, 1)} m de comprimento`],
        ['Cabe em cada pilha cheia', `${nf(saiu.porPilha, 1)} m³`],
        ...(atual.volumeEstimado > 0 ? [['Do volume estimado', `${nf(Math.min(100, volume / atual.volumeEstimado * 100), 1)}%`], ['Ainda falta sair', `${nf(falta, 2)} m³`]] : [])
    ]);
    if (!todas.length) { visor.limpar(); avisar('Nenhuma madeira removida deste mato ainda. Digite um volume abaixo para simular.'); return; }
    if (todas.length > 5000) { visor.limpar(); avisar('São pilhas demais para desenhar. Aumente o comprimento de cada pilha.'); return; }

    const patio = arrumar(todas, medida);
    const cena = novaCena(THREE, 0xdfe8ea);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xb7a582 }));
    chao.position.y = -0.02; cena.add(chao);

    empilhar(THREE, cena, patio.itens, saiu.comprimentos.length, medida, 0);

    // pessoa de 1,75 m para dar noção do tamanho
    const azul = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 }), pele = new THREE.MeshLambertMaterial({ color: 0xc58c62 });
    const corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.02, 4, 12), azul); corpo.position.y = 0.73;
    const cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), pele); cabeca.position.y = 1.61;
    const pessoa = new THREE.Group(); pessoa.add(corpo, cabeca);
    pessoa.position.set(-patio.largura / 2 - 1.2, 0, patio.fundo / 2 + 0.6); cena.add(pessoa);
    const raio = Math.max(6, Math.hypot(patio.largura, patio.fundo, altura));
    const t = raio * 0.035;
    const placa = (texto, x, y, z) => { const s = letreiro(THREE, texto, t); s.position.set(x, y, z); cena.add(s); };
    placa('Pessoa de 1,75 m', pessoa.position.x, 1.95 + t, pessoa.position.z);
    const p0 = patio.itens[0];
    placa(`${nf(p0.comp, 2)} x ${nf(altura, 2)} x ${nf(largura, 2)} m`, p0.x, altura + t * 1.2, p0.z);

    visor.mostrar(cena, manterCamera && Math.abs((visor.raio || 0) - raio) < raio * 0.05 ? null : { alvo: [0, altura / 3, 0], dist: raio * 1.2, giro: -0.45, subida: 0.36, limites: [3, raio * 4] });
    visor.raio = raio;
    avisar('');
    q('.mato-3d-fonte').textContent = resta.comprimentos.length ? 'Marrom: já saiu · Verde: ainda falta (estimado)' : '';
}
