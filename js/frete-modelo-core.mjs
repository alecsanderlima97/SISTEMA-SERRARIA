// Modelos de cobrança do frete na venda de madeira (cálculo puro, usado no romaneio e no simulador).
//  A_PARTE  : cobra só a madeira; o cliente negocia/paga o frete direto com a transportadora.
//  COBRADO  : cobra madeira + frete no romaneio (serraria recebe o frete e paga a transportadora).
//  EMBUTIDO : frete posto — o frete entra no preço do m³ (preço posto); serraria paga a transportadora.
// "nota" = % da nota (taxaNF) aplicada sobre a base (madeira, ou madeira + frete) × fator (inteira, meia...).

export const MODELOS_FRETE = {
    A_PARTE: { rotulo: 'Só madeira (frete à parte)', curto: 'Frete à parte' },
    COBRADO: { rotulo: 'Madeira + frete cobrado', curto: 'Frete cobrado' },
    EMBUTIDO: { rotulo: 'Frete embutido (preço posto)', curto: 'Frete embutido' }
};

const piso2 = v => Math.floor((Number(v) || 0) * 100 + 1e-7) / 100;

export function normalizarModeloFrete(modelo) {
    const m = String(modelo || '').toUpperCase();
    return MODELOS_FRETE[m] ? m : 'A_PARTE';
}

/**
 * @param {object} p
 * @param {number} p.madeira       valor da madeira (já com ajuste)
 * @param {number} p.frete         valor do frete da carga cobrado/embutido
 * @param {number} [p.fretePago]   quanto a serraria paga à transportadora (padrão = frete)
 * @param {number} p.m3Venda       m³ de venda da carga
 * @param {number} p.taxa          % da nota (ex.: 9.3)
 * @param {number} [p.fatorBase]   fator da base da nota (1 inteira, 0.5 meia...)
 * @param {string} p.modelo        A_PARTE | COBRADO | EMBUTIDO
 * @param {boolean} [p.notaSobreFrete] (A_PARTE/COBRADO) incluir o frete na base da nota; EMBUTIDO sempre inclui
 */
export function calcularModeloFrete(p) {
    const modelo = normalizarModeloFrete(p.modelo);
    const madeira = Number(p.madeira) || 0;
    const frete = Math.max(0, Number(p.frete) || 0);
    const fretePago = p.fretePago === undefined || p.fretePago === null || p.fretePago === '' ? frete : Math.max(0, Number(p.fretePago) || 0);
    const m3 = Number(p.m3Venda) || 0;
    const fator = Number(p.fatorBase ?? 1) || 0;
    const taxa = Number(p.taxa) || 0;
    const cobraFrete = modelo !== 'A_PARTE';
    const notaSobreFrete = modelo === 'EMBUTIDO' ? true : Boolean(p.notaSobreFrete);
    const baseNF = piso2((madeira + (notaSobreFrete ? frete : 0)) * fator);
    const nota = piso2(baseNF * taxa / 100);
    const freteCobrado = cobraFrete ? frete : 0;
    const totalCliente = piso2(madeira + freteCobrado + nota);
    const fretePagoSerraria = cobraFrete ? fretePago : 0;
    // o que fica para a serraria depois de pagar o frete e separar a nota
    const sobraSerraria = piso2(totalCliente - nota - fretePagoSerraria);
    const fretePorM3 = m3 > 0 ? piso2(frete / m3) : 0;
    const madeiraPorM3 = m3 > 0 ? piso2(madeira / m3) : 0;
    return {
        modelo, baseNF, nota, freteCobrado, fretePagoSerraria, totalCliente, sobraSerraria,
        fretePorM3, madeiraPorM3,
        precoPostoM3: modelo === 'EMBUTIDO' && m3 > 0 ? piso2((madeira + frete) / m3) : 0,
        // quanto o cliente desembolsa no total, contando o frete que ele paga direto no modelo A_PARTE
        custoChegadoCliente: piso2(totalCliente + (cobraFrete ? 0 : frete))
    };
}

export function compararModelosFrete(p) {
    return Object.keys(MODELOS_FRETE).map(modelo => calcularModeloFrete({ ...p, modelo }));
}
