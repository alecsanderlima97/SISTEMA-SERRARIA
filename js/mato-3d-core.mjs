// Contas do simulador 3D do mato (sem tela), testadas em tests/mato-3d-core.test.mjs.

/** Quantas pilhas dão um volume. O m³ das cargas já é medido empilhado (comprimento x largura x altura). */
export function pilhasDeTora(volume, { altura = 3, largura = 2.4, comprimento = 10 } = {}) {
    const [v, a, l, c] = [volume, altura, largura, comprimento].map(Number);
    if (!(a > 0 && l > 0 && c > 0)) return null;
    if (!(v > 0)) return { metros: 0, porPilha: a * l * c, comprimentos: [] };
    const metros = v / (a * l);
    const inteiras = Math.floor(metros / c + 1e-9);
    const resto = metros - inteiras * c;
    return { metros, porPilha: a * l * c, comprimentos: [...Array(inteiras).fill(c), ...(resto > 0.005 ? [resto] : [])] };
}

/** Posição em pixels do mapa (Web Mercator) em um nível de zoom. */
export function pixelDoMapa(lat, lng, zoom) {
    const n = 256 * 2 ** zoom;
    const r = lat * Math.PI / 180;
    return { x: (lng + 180) / 360 * n, y: (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n };
}

/** Metros no chão por pixel do mapa. */
export const metrosPorPixel = (lat, zoom) => 40075016.686 * Math.cos(lat * Math.PI / 180) / (256 * 2 ** zoom);

/** Altitude em metros gravada na cor da imagem de relevo (formato Terrarium). */
export const altitudeDaCor = (r, g, b) => r * 256 + g + b / 256 - 32768;

/** Pedaço do mapa a mostrar: o contorno com folga, ou 1 km em volta do ponto. */
export function recorteDoMato({ poligono, latitude, longitude } = {}) {
    const temArea = Array.isArray(poligono) && poligono.length >= 3;
    const temPonto = [latitude, longitude].every(v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)));
    if (!temArea && !temPonto) return null;
    const pontos = temArea ? poligono : [{ lat: Number(latitude), lng: Number(longitude) }];
    const lats = pontos.map(p => p.lat), lngs = pontos.map(p => p.lng);
    const lat = (Math.min(...lats) + Math.max(...lats)) / 2, lng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
    const largura = (Math.max(...lngs) - Math.min(...lngs)) * 111320 * Math.cos(lat * Math.PI / 180);
    const altura = (Math.max(...lats) - Math.min(...lats)) * 110574;
    return { lat, lng, lado: Math.max(500, Math.max(largura, altura) * 1.35, temArea ? 0 : 1000) };
}

/** Está dentro do contorno? Pontos { x, y }. */
export function dentro(p, contorno) {
    let sim = false;
    for (let i = 0, j = contorno.length - 1; i < contorno.length; j = i++) {
        const a = contorno[i], b = contorno[j];
        if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) sim = !sim;
    }
    return sim;
}

/** O relevo público tem pontos estragados (buracos de milhares de metros). Troca cada um pela altitude típica em volta. */
export function limparAltitudes(cotas, lado, limite = 100) {
    const limpas = Float32Array.from(cotas);
    const em = (x, y) => cotas[Math.min(lado - 1, Math.max(0, y)) * lado + Math.min(lado - 1, Math.max(0, x))];
    let trocadas = 0;
    for (let y = 0; y < lado; y++) for (let x = 0; x < lado; x++) {
        const h = em(x, y);
        if (![em(x - 4, y), em(x + 4, y), em(x, y - 4), em(x, y + 4)].some(v => Math.abs(v - h) > limite)) continue;
        const volta = [];
        for (let j = -8; j <= 8; j += 2) for (let i = -8; i <= 8; i += 2) volta.push(em(x + i, y + j));
        const tipica = volta.sort((a, b) => a - b)[volta.length >> 1];
        if (Math.abs(h - tipica) > limite) { limpas[y * lado + x] = tipica; trocadas++; }
    }
    return { cotas: limpas, trocadas };
}

/**
 * Espalha árvores dentro do contorno (pontos de 0 a 1 do recorte) e marca como cortada a fração que já saiu.
 * O corte avança a partir do canto da frente: o lugar é ilustrativo, a proporção é a real.
 */
export function arvoresNoMato(contorno, lado, fracao = 0, maximo = 12000) {
    const xs = contorno.map(p => p.x), ys = contorno.map(p => p.y);
    const area = Math.abs(contorno.reduce((s, a, i) => { const b = contorno[(i + 1) % contorno.length]; return s + a.x * b.y - b.x * a.y; }, 0)) / 2 * lado * lado;
    const espaco = Math.max(3, Math.sqrt(area / maximo));
    const passo = espaco / lado, arvores = [];
    let semente = 11;
    const acaso = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
    for (let y = Math.min(...ys) + passo / 2; y < Math.max(...ys); y += passo) for (let x = Math.min(...xs) + passo / 2; x < Math.max(...xs); x += passo) {
        const p = { x: x + (acaso() - 0.5) * passo * 0.6, y: y + (acaso() - 0.5) * passo * 0.6 }, tamanho = 0.8 + acaso() * 0.4;
        if (dentro(p, contorno)) arvores.push({ x: (p.x - 0.5) * lado, z: (p.y - 0.5) * lado, tamanho });
    }
    arvores.sort((a, b) => (b.x * 0.56 + b.z * 0.83) - (a.x * 0.56 + a.z * 0.83));
    const f = Math.min(1, Math.max(0, Number(fracao) || 0));
    // se já saiu alguma coisa mostra ao menos um toco; se ainda falta, ao menos uma árvore
    const cortadas = f === 0 || f === 1 ? f * arvores.length : Math.min(arvores.length - 1, Math.max(1, Math.round(arvores.length * f)));
    return { espaco, arvores, cortadas };
}
