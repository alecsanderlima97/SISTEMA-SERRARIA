// Mato no mapa: leitura de KML do Google Earth, área do contorno e parcelas do contrato (cálculo puro).

const R_TERRA = 6371010; // raio médio em metros, o mesmo do Google Earth (com o do equador a área saía 0,22% maior)
export const HA_POR_ALQUEIRE_PAULISTA = 2.42;

/** Lê o texto de um KML e devolve os polígonos [[{lat,lng}...], ...] e o nome do primeiro Placemark. */
export function lerKml(texto) {
    const t = String(texto || '');
    const poligonos = [];
    const reCoords = /<Polygon[\s\S]*?<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/gi;
    let m;
    while ((m = reCoords.exec(t))) {
        const pts = m[1].trim().split(/\s+/).map(par => {
            const [lng, lat] = par.split(',').map(Number);
            return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null;
        }).filter(Boolean);
        if (pts.length >= 3) poligonos.push(pts);
    }
    // Contorno salvo como "Caminho" (LineString fechado) também vale
    if (!poligonos.length) {
        const reLinha = /<LineString[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/gi;
        while ((m = reLinha.exec(t))) {
            const pts = m[1].trim().split(/\s+/).map(par => { const [lng, lat] = par.split(',').map(Number); return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null; }).filter(Boolean);
            if (pts.length >= 3) poligonos.push(pts);
        }
    }
    const nome = (t.match(/<Placemark[\s\S]*?<name>([\s\S]*?)<\/name>/i)?.[1] || '').replace(/<!\[CDATA\[|\]\]>/g, '').trim();
    return { poligonos, nome };
}

const rad = g => g * Math.PI / 180;

/** Área geodésica aproximada de um polígono (m²) — método de excesso esférico. */
export function areaM2(pontos = []) {
    const p = pontos.filter(x => Number.isFinite(x?.lat) && Number.isFinite(x?.lng));
    if (p.length < 3) return 0;
    let soma = 0;
    for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length];
        soma += rad(b.lng - a.lng) * (2 + Math.sin(rad(a.lat)) + Math.sin(rad(b.lat)));
    }
    return Math.abs(soma * R_TERRA * R_TERRA / 2);
}

export function areaContorno(poligonos = []) {
    const m2 = poligonos.reduce((t, pol) => t + areaM2(pol), 0);
    const hectares = m2 / 10000;
    return { m2, hectares, alqueiresPaulista: hectares / HA_POR_ALQUEIRE_PAULISTA };
}

/** Área para mostrar: a do contorno quando o tamanho digitado veio dele; senão, a do tamanho digitado (em ha). */
export function hectaresDoMato({ poligono, areaValor, areaUnidade }, hectaresDigitados) {
    if (!(poligono?.length >= 3) || areaUnidade !== 'alqueire_paulista') return hectaresDigitados;
    const area = areaContorno([poligono]);
    return Number(area.alqueiresPaulista.toFixed(2)) === Number(areaValor) ? area.hectares : hectaresDigitados;
}

export function centroide(poligonos = []) {
    const todos = poligonos.flat();
    if (!todos.length) return null;
    return { lat: todos.reduce((t, x) => t + x.lat, 0) / todos.length, lng: todos.reduce((t, x) => t + x.lng, 0) / todos.length };
}

/** Reduz pontos (para caber no banco) mantendo o formato. */
export function simplificar(pontos = [], max = 400) {
    if (pontos.length <= max) return pontos.map(p => ({ lat: +p.lat.toFixed(7), lng: +p.lng.toFixed(7) }));
    const passo = pontos.length / max;
    const out = [];
    for (let i = 0; i < max; i++) out.push(pontos[Math.floor(i * passo)]);
    return out.map(p => ({ lat: +p.lat.toFixed(7), lng: +p.lng.toFixed(7) }));
}

const isoDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Parcelas do contrato: valor dividido igual, última ajusta os centavos. */
export function parcelasContrato({ valor, parcelas, primeiroVencimento, intervaloDias = 30 }) {
    const total = Number(valor) || 0;
    const n = Math.max(1, Math.floor(Number(parcelas) || 1));
    if (!(total > 0) || !primeiroVencimento) return [];
    const base = Math.floor(total / n * 100) / 100;
    const ini = new Date(`${primeiroVencimento}T12:00:00`);
    if (Number.isNaN(ini.getTime())) return [];
    return Array.from({ length: n }, (_, i) => {
        const d = new Date(ini);
        if (Number(intervaloDias) === 30) d.setMonth(d.getMonth() + i); else d.setDate(d.getDate() + i * (Number(intervaloDias) || 30));
        const v = i === n - 1 ? Math.round((total - base * (n - 1)) * 100) / 100 : base;
        return { numero: i + 1, vencimento: isoDia(d), valor: v };
    });
}

/** Situação do prazo de corte. */
export function situacaoPrazoCorte(prazoFim, hoje = new Date(), statusMato = '') {
    if (!prazoFim) return { tipo: 'sem', texto: 'Sem prazo de corte', dias: null };
    if (/FINALIZ|ENCERR|CONCLU/i.test(String(statusMato))) return { tipo: 'ok', texto: 'Mato finalizado', dias: null };
    const fim = new Date(`${prazoFim}T23:59:59`);
    const dias = Math.ceil((fim - hoje) / 86400000);
    if (dias < 0) return { tipo: 'vencido', texto: `Prazo de corte vencido há ${-dias} dia(s)`, dias };
    if (dias <= 30) return { tipo: 'alerta', texto: `Prazo de corte acaba em ${dias} dia(s)`, dias };
    return { tipo: 'ok', texto: `Prazo de corte até ${fim.toLocaleDateString('pt-BR')} (${dias} dias)`, dias };
}
