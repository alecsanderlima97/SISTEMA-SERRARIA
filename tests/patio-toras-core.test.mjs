import test from 'node:test';
import assert from 'node:assert/strict';
import { cargasDeTora, historicoToras, lugaresDaPilha, serradoPorDia } from '../js/patio-toras-core.mjs';

const cargas = cargasDeTora([
    { data: '2026-12-10', horario: '07:00', volume: 30 },            // antes da medida: já está na pilha
    { data: '2026-12-10', horario: '15:00', volume: 20 },
    { data: '2026-12-12', horario: '09:00', volume: 38.5, caminhao: 'TESTE' },
    { data: '2026-12-09', volume: 99 }, { data: '', volume: 5 }, { data: '2026-12-12', volume: 0 }
]);
const contagem = { m3: 100, data: '2026-12-10', hora: '12:00', rendimento: 50, serradoNoDia: 4 };

test('pilha cresce com a carga e diminui com a produção', () => {
    const r = historicoToras({ contagem, cargas, porDia: new Map([['2026-12-10', 10], ['2026-12-11', 15]]), hoje: '2026-12-12' });
    assert.deepEqual(r.dias.map(d => [d.chegou, d.serrou, d.saldo]), [[20, 12, 108], [0, 30, 78], [38.5, 0, 116.5]]);
    assert.equal(r.saldo, 116.5);
    assert.equal(r.dias[2].cargas[0].caminhao, 'TESTE');
});

test('sem rendimento não desconta a produção, e avisa', () => {
    const r = historicoToras({ contagem: { ...contagem, rendimento: null }, cargas, porDia: new Map([['2026-12-11', 15]]), hoje: '2026-12-12' });
    assert.equal(r.temRend, false);
    assert.equal(r.saldo, 158.5);
});

test('sem medida não inventa saldo; pilha não fica negativa', () => {
    assert.equal(historicoToras({ contagem: null, cargas, hoje: '2026-12-12' }), null);
    const r = historicoToras({ contagem: { m3: 10, data: '2026-12-10', rendimento: 50 }, porDia: new Map([['2026-12-11', 15]]), hoje: '2026-12-12' });
    assert.equal(r.saldo, 0);
    assert.equal(r.faltou, 20);
});

test('dia sem estoque inicial não vira produção falsa', () => {
    const item = { classe: '1', espessura: 2, largura: 10, comprimento: 2, volume: 50 };
    const r = serradoPorDia([{ data: '2026-12-10', itens: [item] }, { data: '2026-12-11', estoqueInicialDia: [{ ...item, volume: 50 }], itens: [{ ...item, volume: 62 }] }]);
    assert.equal(r.porDia.has('2026-12-10'), false);
    assert.equal(r.porDia.get('2026-12-11'), 12);
    assert.ok(r.semInicio.has('2026-12-10'));
});

test('quantidade de toras desenhadas representa o volume e respeita as medidas da pilha', () => {
    for (const v of [38.5, 500, 5000]) {
        const p = lugaresDaPilha(v);
        assert.ok(p.lugares.length <= 7001);
        assert.ok(Math.abs(p.lugares.length * p.m3PorTora - v) <= p.m3PorTora);
        assert.ok(p.lugares.every(l => l.y < 3.3 && l.z <= p.comprimento + p.d));
        assert.ok(p.fileiras <= 6);
    }
    assert.equal(lugaresDaPilha(0).lugares.length, 0);
});
