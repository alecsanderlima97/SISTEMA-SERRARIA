import assert from 'node:assert/strict';
import { calcularModeloFrete, compararModelosFrete, normalizarModeloFrete } from '../js/frete-modelo-core.mjs';

const base = { madeira: 30000, frete: 3000, m3Venda: 30, taxa: 9.3, fatorBase: 1 };

const aParte = calcularModeloFrete({ ...base, modelo: 'A_PARTE' });
assert.equal(aParte.nota, 2790);
assert.equal(aParte.totalCliente, 32790);
assert.equal(aParte.sobraSerraria, 30000);
assert.equal(aParte.custoChegadoCliente, 35790);

const cobrado = calcularModeloFrete({ ...base, modelo: 'COBRADO', notaSobreFrete: true });
assert.equal(cobrado.nota, 3069);
assert.equal(cobrado.totalCliente, 36069);
assert.equal(cobrado.sobraSerraria, 30000);

const cobradoSemNotaFrete = calcularModeloFrete({ ...base, modelo: 'COBRADO' });
assert.equal(cobradoSemNotaFrete.nota, 2790);
assert.equal(cobradoSemNotaFrete.totalCliente, 35790);

const embutido = calcularModeloFrete({ ...base, modelo: 'EMBUTIDO', fretePago: 2500 });
assert.equal(embutido.precoPostoM3, 1100);
assert.equal(embutido.nota, 3069);
assert.equal(embutido.totalCliente, 36069);
assert.equal(embutido.sobraSerraria, 30500); // ganhou 500 no frete

const meia = calcularModeloFrete({ ...base, modelo: 'EMBUTIDO', fatorBase: 0.5 });
assert.equal(meia.nota, 1534.5);

assert.equal(normalizarModeloFrete('xx'), 'A_PARTE');
assert.equal(compararModelosFrete(base).length, 3);
console.log('frete-modelo: ok');
