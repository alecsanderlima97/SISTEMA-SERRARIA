import test from 'node:test';
import assert from 'node:assert/strict';
import { custoRealMato } from '../js/mato-custo-core.mjs';

const mato = { precoMato: 120000, volumeEstimado: 2000, distanciaKm: 40, custoKm: 6, valorEmpreiteiroM3: 50,
    parcelas: 3, primeiroVencimento: '2026-10-10', intervaloDias: 30, parcelasPagas: [1] };
const entradas = [
    { volume: 30, totalEmpreiteiro: 1500, totalDescarga: 150 },
    { volume: 20, totalEmpreiteiro: 0, totalDescarga: 100 }
];

test('soma custos reais e estimados do mato', () => {
    const c = custoRealMato({ mato, entradas, hoje: new Date('2026-12-07T12:00:00Z') });
    assert.equal(c.cargas, 2);
    assert.equal(c.volume, 50);
    assert.equal(c.empreiteiro, 1500);
    assert.equal(c.empreiteiroEstimado, 1000);
    assert.equal(c.fretePorCarga, 480);
    assert.equal(c.frete, 960);
    assert.equal(c.descarga, 250);
    assert.equal(c.total, 120000 + 1500 + 1000 + 960 + 250);
    assert.equal(c.saldoM3, 1950);
    assert.equal(c.pctExtraido, 2.5);
    assert.equal(c.variavelM3, 74.2);
    assert.equal(c.projecaoM3, 60 + 74.2);
    assert.equal(c.pago, 40000);
    assert.equal(c.aPagar, 80000);
    assert.equal(c.vencidas, 1); // 10/11 vencida, 10/12 ainda nao
    assert.deepEqual(c.faltando, []);
});

test('sem dados nao inventa valores', () => {
    const c = custoRealMato({ mato: {}, entradas: [{ volume: 10 }] });
    assert.equal(c.total, 0);
    assert.equal(c.projecaoM3, null);
    assert.equal(c.faltando.length, 3);
});
