process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizarDataISO, mesCompleto, trechosPorMes, salariosDoPeriodo, horasExtrasParaDespesa,
    despesasPorDia, rotuloChave, maioresComOutros, resumoSerie, minimoEstoque, percentualDoMinimo
} from '../js/dashboard-core.js';

const perto = (a, b) => assert.ok(Math.abs(a - b) < 0.005, `${a} deveria ser ${b}`);
const soma = lista => lista.reduce((t, x) => t + x.valor, 0);

test('lançamento do dia 1º fica no próprio mês, no fuso do Brasil', () => {
    assert.equal(normalizarDataISO({ data: '2026-12-01' }), '2026-12-01');
    assert.equal(normalizarDataISO({ data: '2026-12-01T00:00:00.000Z' }), '2026-12-01');
    assert.equal(normalizarDataISO({ data: '01/12/2026' }), '2026-12-01');
});

test('registro feito às 22h não pula para o dia seguinte', () => {
    assert.equal(normalizarDataISO({ criadoEm: '2026-12-01T01:00:00.000Z' }), '2026-11-30');
    assert.equal(normalizarDataISO({ data: { toDate: () => new Date('2026-12-01T01:00:00Z') } }), '2026-11-30');
    assert.equal(normalizarDataISO({ data: 'texto' }), '');
});

test('só reconhece mês inteiro', () => {
    assert.equal(mesCompleto({ inicio: '2026-12-01', fim: '2026-12-31' }), '2026-12');
    assert.equal(mesCompleto({ inicio: '2028-02-01', fim: '2028-02-29' }), '2028-02');
    assert.equal(mesCompleto({ inicio: '2026-12-01', fim: '2026-12-15' }), '');
    assert.equal(mesCompleto({ inicio: '2026-11-01', fim: '2026-12-31' }), '');
});

test('divide o período por mês e vira o ano', () => {
    assert.deepEqual(trechosPorMes('2026-12-20', '2027-01-10').map(t => [t.mes, t.dias]), [['2026-12', 12], ['2027-01', 10]]);
    assert.deepEqual(trechosPorMes('2026-12-20', '2026-12-10'), []);
});

test('salário acompanha o período escolhido', () => {
    const equipe = [{ salario: 3100 }];
    perto(soma(salariosDoPeriodo(equipe, '2026-12-01', '2026-12-31')), 3100);
    perto(soma(salariosDoPeriodo(equipe, '2026-12-05', '2026-12-05')), 100);
    perto(soma(salariosDoPeriodo(equipe, '2026-10-01', '2026-12-31')), 9300);
});

test('salário conta só os dias entre admissão e desligamento', () => {
    perto(soma(salariosDoPeriodo([{ salario: 3100, admissao: '2026-12-22' }], '2026-12-01', '2026-12-31')), 1000);
    perto(soma(salariosDoPeriodo([{ salario: 3100, ativo: false, dataDemissao: '2026-12-10' }], '2026-12-01', '2026-12-31')), 1000);
    assert.equal(salariosDoPeriodo([{ salario: 3100, ativo: false }], '2026-12-01', '2026-12-31').length, 0);
});

test('descarregamento lançado na carga não entra de novo pelo RH', () => {
    const f = { horasExtras: [{ id: 'a', horas: 2 }, { id: 'descarga-e1', adicional: 200, referenciaEntradaId: 'e1' }] };
    assert.deepEqual(horasExtrasParaDespesa(f, new Set(['e1'])).map(h => h.id), ['a']);
    // Se a carga não existe mais, o crédito do funcionário continua valendo.
    assert.equal(horasExtrasParaDespesa(f, new Set()).length, 2);
});

test('hora extra de mês fechado continua nas despesas', () => {
    const f = { horasExtras: [{ id: 'aberta' }], historicoHorasExtras: [{ mes: '2026-11', lancamentos: [{ id: 'fechada' }] }, { mes: '2026-10' }] };
    assert.deepEqual(horasExtrasParaDespesa(f).map(h => h.id), ['aberta', 'fechada']);
});

test('salário é dividido pelos dias no gráfico e o total não muda', () => {
    const dias = despesasPorDia([
        { data: '2026-12-01', inicio: '2026-12-01', fim: '2026-12-31', valor: 3100 },
        { data: '2026-12-10', valor: 50 }
    ]);
    assert.equal(Object.keys(dias).length, 31);
    perto(dias['2026-12-01'], 100);
    perto(dias['2026-12-10'], 150);
    perto(Object.values(dias).reduce((a, b) => a + b, 0), 3150);
});

test('dias de meses diferentes ficam em ordem e mostram dd/mm', () => {
    const chaves = ['2027-01-02', '2026-12-31', '2026-12-05'].sort();
    assert.deepEqual(chaves.map(c => rotuloChave(c)), ['05/12', '31/12', '02/01']);
    assert.equal(rotuloChave('2026-12-05', true), '05/12/26');
    assert.equal(rotuloChave('2026-12'), '12/26');
    assert.equal(rotuloChave('1ª CLASSE'), '1ª CLASSE');
});

test('ranking soma o excedente em Outros', () => {
    const r = maioresComOutros(Array.from({ length: 10 }, (_, i) => [`m${i}`, i + 1]), 8);
    assert.equal(r.length, 8);
    assert.deepEqual(r[7], ['Outros (3)', 6]);
    assert.equal(r.reduce((t, [, v]) => t + v, 0), 55);
});

test('resumo da série conta dias negativos', () => {
    const r = resumoSerie([['a', -100], ['b', -40], ['c', 0]]);
    assert.equal(r.total, -140);
    assert.deepEqual(r.maior, ['b', -40]);
    assert.deepEqual(r.menor, ['a', -100]);
    assert.equal(r.temNegativo, true);
    assert.equal(resumoSerie([['a', 0]]), null);
});

test('mínimo do estoque segue o cadastro ou a categoria', () => {
    assert.equal(minimoEstoque({ limite_alerta: 0 }), 0);
    assert.equal(minimoEstoque({ limite_alerta: '', categoria: 'LUBRIFICANTES' }), 40);
    assert.equal(minimoEstoque({ categoria: 'DIESEL' }), 1000);
    assert.equal(minimoEstoque({}), 3);
    assert.equal(percentualDoMinimo({ categoria: 'DIESEL', quantidade: 250 }), 25);
    assert.equal(percentualDoMinimo({ limite_alerta: 0, quantidade: 0 }), 0);
});
