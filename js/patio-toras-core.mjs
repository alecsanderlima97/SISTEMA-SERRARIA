// Contas da pilha de toras do pátio (sem tela), testadas em tests/patio-toras-core.test.mjs.
// saldo = medida da pilha + cargas que chegaram depois - tora serrada depois (produção ÷ rendimento).
import { diasDeProducao } from './mato-fechamento-core.mjs';

const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const r2 = v => Math.round(v * 100) / 100;
const dia = v => String(v || '').slice(0, 10);
const somarDia = d => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };

/** Produção (m³ serrado) por dia. Dia sem estoque inicial gravado não dá para calcular e fica de fora. */
export function serradoPorDia(relatorios = [], romaneios = []) {
    const bons = relatorios.filter(r => r?.data && Array.isArray(r.estoqueInicialDia));
    const mapa = new Map(diasDeProducao(bons, romaneios).map(d => [dia(d.data), d.volume]));
    const semInicio = new Set(relatorios.map(r => dia(r?.data)).filter(d => d && !mapa.has(d)));
    return { porDia: mapa, semInicio };
}

/** Cargas de tora em ordem de chegada. */
export function cargasDeTora(entradas = []) {
    return entradas.filter(e => dia(e.data) && n(e.volume) > 0).map(e => ({
        data: dia(e.data), hora: String(e.horario || '').slice(0, 5), volume: n(e.volume),
        caminhao: e.caminhao || '', placa: e.placa || '', mato: e.mapaMatoNome || e.mato || ''
    })).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
}

/**
 * Dia a dia da pilha, da medida até hoje.
 * contagem: { m3, data, hora, serradoNoDia, rendimento }. rendimento em % (m³ serrado ÷ m³ de tora).
 */
export function historicoToras({ contagem, cargas = [], porDia = new Map(), semInicio = new Set(), hoje }) {
    if (!contagem || !(n(contagem.m3) >= 0) || !dia(contagem.data) || dia(contagem.data) > hoje) return null;
    const rend = n(contagem.rendimento), temRend = rend > 0 && rend <= 100;
    let saldo = n(contagem.m3), faltou = 0, semProducao = 0;
    const dias = [];
    for (let d = dia(contagem.data), i = 0; d <= hoje && i < 1500; d = somarDia(d), i++) {
        const primeiro = i === 0;
        // no dia da medida só conta o que chegou depois dela
        const doDia = cargas.filter(c => c.data === d && (!primeiro || (c.hora && c.hora > String(contagem.hora || '23:59'))));
        const chegou = doDia.reduce((s, c) => s + c.volume, 0);
        const produzido = Math.max(0, n(porDia.get(d)) - (primeiro ? n(contagem.serradoNoDia) : 0));
        const serrou = temRend ? produzido / (rend / 100) : 0;
        if (semInicio.has(d)) semProducao++;
        const antes = saldo;
        saldo = antes + chegou - serrou;
        if (saldo < 0) { faltou -= saldo; saldo = 0; }
        dias.push({ data: d, antes: r2(antes), chegou: r2(chegou), serrou: r2(serrou), saldo: r2(saldo), cargas: doDia });
    }
    return { dias, saldo: r2(saldo), faltou: r2(faltou), temRend, semProducao };
}

/**
 * Lugar de cada tora na pilha, na ordem em que ela cresce (a ponta fica em rampa, como pilha de verdade).
 * Mostrar as primeiras `volume / m3PorTora` toras desenha qualquer volume até o máximo.
 */
export function lugaresDaPilha(maximo, { altura = 3, largura = 2.4, minFileira = 14, maxFileiras = 5, maxToras = 7000 } = {}) {
    const v = Math.max(0, n(maximo));
    const d = Math.max(0.26, Math.sqrt(v / (maxToras * 0.87 * largura)));
    const m3PorTora = d * d * 0.87 * largura, passoY = d * 0.87;
    const camadas = Math.max(1, Math.round(altura / passoY));
    const comprimento = Math.max(minFileira, v / (altura * largura) / maxFileiras * 1.02);
    const porCamada = Math.floor(comprimento / d), total = Math.ceil(v / m3PorTora), lugares = [];
    for (let fila = 0; lugares.length < total; fila++) {
        const daFila = [];
        for (let c = 0; c < camadas; c++) for (let k = 0; k < porCamada; k++) daFila.push({ fila, y: d / 2 + c * passoY, z: d / 2 + k * d + (c % 2 ? d / 2 : 0) });
        daFila.sort((a, b) => (a.z + a.y * 0.6) - (b.z + b.y * 0.6));
        lugares.push(...daFila);
    }
    lugares.length = total;
    return { d, m3PorTora, comprimento, lugares, fileiras: total ? lugares[total - 1].fila + 1 : 0 };
}
