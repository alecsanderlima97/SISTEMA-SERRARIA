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
    assert.equal(c.fretePorCarga, 240);
    assert.equal(c.frete, 480);
    assert.equal(c.descarga, 250);
    assert.equal(c.total, 120000 + 1500 + 1000 + 480 + 250);
    assert.equal(c.saldoM3, 1950);
    assert.equal(c.pctExtraido, 2.5);
    assert.equal(c.variavelM3, 64.6);
    assert.equal(c.projecaoM3, 60 + 64.6);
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

import { parcelasPagasMato, avisosMato } from '../js/mato-custo-core.mjs';

test('parcelas pagas vem do Financeiro quando lancadas', () => {
    const m = { id: 'm1', parcelasPagas: [1, 2] };
    const fin = [
        { origem: 'MAPA_MATO_PARCELA', matoId: 'm1', parcelaNumero: 2, pago: false },
        { origem: 'MAPA_MATO_PARCELA', matoId: 'm1', parcelaNumero: 3, pago: true },
        { origem: 'OUTRO', matoId: 'm1', parcelaNumero: 1, pago: false }
    ];
    assert.deepEqual(parcelasPagasMato(m, fin), { pagas: [1, 3], lancadas: [2, 3] });
});

test('avisos de prazo e parcelas', () => {
    const m = { prazoCorte: '2026-12-20', precoMato: 3000, parcelas: 3, primeiroVencimento: '2026-11-01', parcelasPagas: [] };
    const a = avisosMato(m, new Date('2026-12-08T12:00:00Z'));
    // prazo em 12 dias + parcelas 1 (01/11) e 2 (01/12) vencidas; a 3 (01/01) passa de 7 dias
    assert.deepEqual(a.map(x => x.tipo), ['alerta', 'vencido', 'vencido']);
    assert.match(a[1].texto, /Parcela 1 vencida/);
    assert.equal(avisosMato({ ...m, status: 'FINALIZADO', parcelasPagas: [1, 2, 3] }, new Date('2026-12-08T12:00:00Z')).length, 0);
});
