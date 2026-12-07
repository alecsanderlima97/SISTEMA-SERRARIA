import test from 'node:test';
import assert from 'node:assert/strict';
import { producaoPorMato, precoMedioVenda, fechamentoMato } from '../js/mato-fechamento-core.mjs';

test('producao direta e rateio pela tora do mes', () => {
    const entradas = [
        { data: '2026-11-03', volume: 30, mato: 'Mato A' },
        { data: '2026-11-05', volume: 10, mato: 'MATO B' }
    ];
    const dias = [
        { data: '2026-11-04', volume: 8, matos: ['mato a'] },
        { data: '2026-11-06', volume: 4, matos: [] },
        { data: '2026-12-01', volume: 5, matos: [] }
    ];
    const { porMato, semDestino } = producaoPorMato({ entradas, dias });
    const a = porMato.get('MATO A'), b = porMato.get('MATO B');
    assert.equal(a.direto, 8);
    assert.equal(a.rateado, 3);
    assert.equal(b.rateado, 1);
    assert.equal(semDestino, 5);
    assert.equal(a.porMes.get('2026-11').tora, 30);
});

test('preco medio real dos romaneios no periodo', () => {
    const roms = [
        { data: '2026-11-10', pacotes: [{ valorTotalWood: 1800, m3VendaExato: 2 }, { valorTotalWood: 900, m3VendaTotal: 1 }] },
        { data: '2026-10-01', pacotes: [{ valorTotalWood: 5000, m3VendaExato: 1 }] },
        { data: '2026-11-12', status: 'CANCELADO', pacotes: [{ valorTotalWood: 5000, m3VendaExato: 1 }] }
    ];
    const p = precoMedioVenda(roms, '2026-11-01', '2026-11-30');
    assert.equal(p.precoM3, 900);
    assert.equal(p.romaneios, 1);
});

test('fechamento: receita, fixos, lucro e por alqueire', () => {
    const f = fechamentoMato({
        custo: { total: 100000 }, toraM3: 1000, serradaM3: 450, precoM3: 900,
        cfg: { rendCavaco: 30, rendPo: 10, precoCavacoM3: 40, precoPoM3: 20, funcionarios: 90000, energia: 22000, volumeToraMes: 2000 },
        alqueires: 10
    });
    assert.equal(f.receita, 450 * 900 + 300 * 40 + 100 * 20);
    assert.equal(f.fixos, 56000);
    assert.equal(f.lucro, 419000 - 156000);
    assert.equal(f.aproveitamento, 45);
    assert.equal(f.toraPorAlqueire, 100);
    assert.deepEqual(f.faltando, []);
});

test('mato em andamento usa so a parte da compra ja extraida', () => {
    const f = fechamentoMato({ custo: { total: 110000, compra: 100000, volumeEstimado: 2000 }, toraM3: 500, finalizado: false });
    assert.equal(f.compraApropriada, 25000);
    assert.equal(f.custoTotal, 35000);
    const g = fechamentoMato({ custo: { total: 110000, compra: 100000, volumeEstimado: 2000 }, toraM3: 500, finalizado: true });
    assert.equal(g.custoTotal, 110000);
});
