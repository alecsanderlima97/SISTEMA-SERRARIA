// Regras de encaixe do pacote de madeira. Medidas em metro, sem tela.
// O caminhão tem 2,40 de largura: dois pacotes de 1,20 lado a lado e dois de até 1,20 de altura, um sobre o outro.
export const LARGURA_PACOTE = 1.2;
export const ALTURA_PACOTE = 1.2;
const FOLGA = 0.004;
// No pátio, 10 x 11,5 leva 4 amarras em pé por bloco e fica com 1,22: até aí é pacote normal.
export const LARGURA_MAXIMA = 1.22;
const ARREDONDA = 0.0045; // o que ainda aparece como 1,22 na tela

export const maxPorFiada = l => Math.max(1, Math.floor(LARGURA_PACOTE / l + 0.001));

/** Vão que sobra no meio com a fiada cheia (10 x 11 = 1,10, sobra 0,10). Tirar tábua da fiada não aumenta o vão. */
export function vaoDaFiadaCheia(l) {
    const v = LARGURA_PACOTE - maxPorFiada(l) * l;
    return v >= 0.03 ? v : 0;
}

/**
 * Divide as tabuinhas do meio por igual entre os blocos (os de baixo ficam com a sobra) e dá a largura do vão.
 * O vão nunca fica maior do que as tabuinhas que o preenchem: sem ao menos uma por bloco, as duas metades encostam.
 * E nunca fica menor: 10 x 11,5 deixa 5 cm e 4 tabuinhas de 1,7 pedem 6,8 cm, então o pacote passa de 1,20 (não se espreme peça).
 */
export function vaoDoMeio({ l, e, cam, blocos, amarras, porBloco = 4 }) {
    const sobra = LARGURA_PACOTE - cam * l, cheia = vaoDaFiadaCheia(l);
    const nada = { vao: 0, pecas: Array(blocos).fill(0) };
    if (cam < 2 || sobra < 0.03) return nada;
    const total = amarras === Infinity ? (cheia ? blocos * porBloco : 0) : Math.min(amarras, blocos * porBloco);
    if (total < blocos) return nada;
    const base = Math.floor(total / blocos), resto = total % blocos;
    const pecas = Array.from({ length: blocos }, (_, i) => base + (i < resto ? 1 : 0));
    const vao = cheia && pecas[0] >= porBloco ? cheia : Math.min(cheia || sobra, pecas[0] * (e + FOLGA));
    return { vao: Math.max(vao, pecas[0] * e), pecas };
}

/** Quantas tabuinhas em pé (até 4) vão no meio da fiada cheia sem o pacote passar da largura máxima. */
export const cabemNoVao = (l, e) => Math.min(4, Math.floor((LARGURA_MAXIMA + ARREDONDA - maxPorFiada(l) * l) / e));

export const passaDaLargura = largura => largura > LARGURA_MAXIMA + ARREDONDA + 1e-9;

/** Centro de cada tábua da fiada, com o pacote centrado no pezinho: o que falta sai das beiradas. */
export function posicoesDaFiada(cam, l, vao, largura) {
    const inicio = (largura - cam * l - vao) / 2, metade = Math.floor(cam / 2);
    return Array.from({ length: cam }, (_, c) => inicio + c * l + l / 2 + (c >= metade ? vao : 0));
}

/** Altura máxima de cada pacote para irem dois, um sobre o outro, dentro da altura do caminhão. */
export const alturaMaxima = alturaCaminhao => Math.min(ALTURA_PACOTE, alturaCaminhao > 0 ? alturaCaminhao / 2 : ALTURA_PACOTE);

/**
 * Pacote com mais peças que cabe na largura e na altura máximas.
 * opcoes(alt, cam) devolve as montagens possíveis: [{ am, altura }], a preferida primeiro.
 */
export function melhorPacote({ esp, larg }, alturaMax, opcoes) {
    const cam = maxPorFiada(larg / 100);
    let melhor = null;
    for (let alt = 1; alt * esp / 100 <= alturaMax + 0.001; alt++) {
        opcoes(alt, cam).forEach(({ am, altura }) => {
            if (altura > alturaMax + 0.001) return;
            const pecas = alt * cam + am;
            if (!melhor || pecas > melhor.pecas) melhor = { alt, cam, am, altura, pecas };
        });
    }
    return melhor;
}
