// Regras puras do Mapa, testadas em tests/mapa-core.test.mjs.

// Junta a nuvem com o que foi salvo sem internet: o que ainda não subiu nunca some da tela.
export function mesclarMatos(nuvem = [], locais = []) {
    const pendentes = locais.filter(item => item?.id && item.sincronizado === false);
    const idsPendentes = new Set(pendentes.map(item => item.id));
    return [...pendentes, ...nuvem.filter(item => !idsPendentes.has(item.id))];
}

// Aceita "-24.22, -48.76" ou um link do Google Maps que traga as coordenadas.
export function lerCoordenadas(texto = '') {
    let t = String(texto);
    try { t = decodeURIComponent(t); } catch (_) { /* texto comum com % */ }
    const achado = t.match(/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/)
        || t.match(/(?<![\d.,])(-?\d{1,2}\.\d+)\s*[,;\s]\s*\+?(-?\d{1,3}\.\d+)/)
        || t.match(/(?<![\d.,])(-?\d{1,2},\d+)\s*[;\s]\s*(-?\d{1,3},\d+)/);
    if (!achado) return null;
    const latitude = Number(achado[1].replace(',', '.'));
    const longitude = Number(achado[2].replace(',', '.'));
    return Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 ? { latitude, longitude } : null;
}
