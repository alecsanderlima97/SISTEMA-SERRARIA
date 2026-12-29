// Regras puras do Mapa, testadas em tests/mapa-core.test.mjs.

// Junta a nuvem com o que foi salvo sem internet: o que ainda não subiu nunca some da tela.
export function mesclarMatos(nuvem = [], locais = []) {
    const pendentes = locais.filter(item => item?.id && item.sincronizado === false);
    const idsPendentes = new Set(pendentes.map(item => item.id));
    return [...pendentes, ...nuvem.filter(item => !idsPendentes.has(item.id))];
}

// Lê 24°19'06.5"S 48°48'31.4"W (também com O de Oeste, letra na frente ou sinal de menos).
function lerGraus(t) {
    const angulo = String.raw`(-?)(\d{1,3})\s*[°º˚]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’‘′´]\s*)?(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["”“″]|['’′´]{2})\s*)?`;
    const letraNaFrente = /(^|[^a-zà-ú])[NSLEWO]\s*\d{1,3}\s*[°º˚]/i.test(t.slice(0, t.search(/[°º˚]/) + 1));
    const regex = new RegExp(letraNaFrente ? `([NSLEWO])\\s*${angulo}` : `${angulo}([NSLEWO](?![a-zà-ú]))?`, 'gi');
    const angulos = [...t.matchAll(regex)].slice(0, 2).map(m => {
        const [letra, sinal, g, min, seg] = letraNaFrente ? m.slice(1) : [m[5], ...m.slice(1, 5)];
        const n = v => Number(String(v || 0).replace(',', '.'));
        if ((!letra && !sinal) || n(min) >= 60 || n(seg) >= 60) return null;
        const l = (letra || '').toUpperCase();
        const valor = n(g) + n(min) / 60 + n(seg) / 3600;
        return { valor: sinal || 'SWO'.includes(l) && l ? -valor : valor, eixo: 'NS'.includes(l) && l ? 'lat' : l ? 'lng' : '' };
    });
    if (angulos.length < 2 || angulos.includes(null)) return null;
    const [a, b] = angulos;
    if (a.eixo && a.eixo === b.eixo) return null;
    const [lat, lng] = a.eixo === 'lng' || b.eixo === 'lat' ? [b, a] : [a, b];
    return Math.abs(lat.valor) <= 90 && Math.abs(lng.valor) <= 180 ? { latitude: +lat.valor.toFixed(6), longitude: +lng.valor.toFixed(6) } : null;
}

// Só vale como localização quando o texto é apenas a coordenada ou um link, não um endereço comum com números.
export function lerReferencia(texto = '') {
    const t = String(texto).trim();
    return /^https?:/i.test(t) || !/[a-zà-ú]{2,}/i.test(t) ? lerCoordenadas(t) : null;
}

// Aceita "-24.22, -48.76", graus/minutos/segundos ou um link do Google Maps que traga as coordenadas.
export function lerCoordenadas(texto = '') {
    let t = String(texto);
    try { t = decodeURIComponent(t); } catch (_) { /* texto comum com % */ }
    const exato = t.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/);
    const graus = !exato && /[°º˚]/.test(t) ? lerGraus(t) : null;
    if (graus) return graus;
    const achado = exato
        || t.match(/(?<![\d.,])(-?\d{1,2}\.\d+)\s*[,;\s]\s*\+?(-?\d{1,3}\.\d+)/)
        || t.match(/(?<![\d.,])(-?\d{1,2},\d+)\s*[;\s]\s*(-?\d{1,3},\d+)/);
    if (!achado) return null;
    const latitude = Number(achado[1].replace(',', '.'));
    const longitude = Number(achado[2].replace(',', '.'));
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}

// Viagens de um mato: cada carga conferida é uma viagem de ida e volta. Agrupa por caminhão.
export function resumoViagens(entradas = [], distanciaKm = 0) {
    const grupos = new Map();
    entradas.forEach(e => {
        const placa = String(e.placa || '').toUpperCase().trim();
        const caminhao = String(e.caminhao || '').toUpperCase().trim();
        const chave = placa.replace(/[^A-Z0-9]/g, '') || caminhao || 'SEM CAMINHÃO';
        const g = grupos.get(chave) || { caminhao: '', placa, motoristas: [], viagens: 0, volume: 0, ultima: '' };
        g.caminhao = g.caminhao || caminhao;
        const motorista = String(e.motorista || '').toUpperCase().trim();
        if (motorista && !g.motoristas.includes(motorista)) g.motoristas.push(motorista);
        g.viagens += 1;
        g.volume += Number(e.volume) || 0;
        const data = String(e.data || '').slice(0, 10);
        if (data > g.ultima) g.ultima = data;
        grupos.set(chave, g);
    });
    return {
        viagens: entradas.length,
        kmRodados: entradas.length * 2 * (Number(distanciaKm) || 0),
        caminhoes: [...grupos.values()].sort((a, b) => b.viagens - a.viagens)
    };
}

// Contorno com linhas cruzadas dá área errada.
export function contornoCruzado(p = []) {
    const lado = (a, b, c) => Math.sign((b.lng - a.lng) * (c.lat - a.lat) - (b.lat - a.lat) * (c.lng - a.lng));
    for (let i = 0; i < p.length; i++) {
        for (let j = i + 2; j < p.length; j++) {
            if (i === 0 && j === p.length - 1) continue; // lados vizinhos
            const [a, b, c, d] = [p[i], p[i + 1], p[j], p[(j + 1) % p.length]];
            if (lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0) return true;
        }
    }
    return false;
}
