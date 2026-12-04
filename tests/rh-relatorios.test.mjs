import test from 'node:test';
import assert from 'node:assert/strict';
import { dadosHolerite, montarRelatorioRH, resumoHorasExtras } from '../js/rh-relatorios.js';

test('monta relatório mensal com bruto, líquido, vale e total efetivamente pago', () => {
    const funcionarios = [
        {
            id: 'f1',
            nome: 'Bruno Silva',
            salario: 2200,
            valorHeNormal: 40,
            valorHeEspecial: 60,
            horasExtras: [
                { data: '2026-11-04', horas: 2, tipo: 'NORMAL', adicional: 10 },
                { data: '2026-11-15', horas: 1.5, tipo: 'ESPECIAL', adicional: 0 }
            ],
            faltas: [{ data: '2026-11-12', valor: 80 }],
            feriasDias: 10,
            feriasInicio: '2027-01-05',
            feriasFim: '2027-01-14'
        },
        { id: 'f2', nome: 'Ana Costa', salario: 1900, horasExtras: [], faltas: [] }
    ];
    const holerites = [{
        id: 'h1', funcionarioId: 'f1', competencia: '2026-11', salarioBase: 2200,
        valorBruto: 3200, totalProventos: 3200, totalDescontos: 500, valorLiquido: 2700,
        vale: 450, baseInss: 3200, inss: 352, fgts: 256, matricula: '123',
        rubricas: [{ codigo: '1', descricao: 'Salário', valores: [2200] }]
    }];

    const relatorio = montarRelatorioRH(funcionarios, holerites, '2026-11');
    const bruno = relatorio.linhas.find(linha => linha.id === 'f1');
    const ana = relatorio.linhas.find(linha => linha.id === 'f2');

    assert.equal(bruno.proventos, 3200);
    assert.equal(bruno.liquido, 2700);
    assert.equal(bruno.vale, 450);
    assert.equal(bruno.pagoEfetivo, 3150);
    assert.equal(bruno.horasExtras, 3.5);
    assert.equal(bruno.valorHorasExtras, 180);
    assert.equal(bruno.faltas, 1);
    assert.equal(bruno.valorFaltas, 80);
    assert.equal(bruno.fgts, 256);
    assert.equal(bruno.rubricas.length, 1);
    assert.equal(ana.pagoEfetivo, null);
    assert.equal(relatorio.totalBruto, 3200);
    assert.equal(relatorio.totalLiquido, 2700);
    assert.equal(relatorio.totalVale, 450);
    assert.equal(relatorio.totalPagoEfetivo, 3150);
    assert.equal(relatorio.totalValorHorasExtras, 180);
    assert.equal(relatorio.pendentes, 1);
});

test('preserva informações complementares do holerite', () => {
    const folha = dadosHolerite({ valorBruto: 4000, valorLiquido: 3400, vale: 500, baseInss: 4000, inss: 440, fgts: 320, matricula: '9', pis: '123', cbo: '7152', rubricas: [] });
    assert.deepEqual(folha, {
        salarioBase: 0, proventos: 4000, descontos: 0, liquido: 3400, vale: 500,
        baseInss: 4000, inss: 440, fgts: 320, rubricas: [], matricula: '9', pis: '123',
        cbo: '7152', admissao: '', dataReferencia: '', fonte: ''
    });
});

test('calcula horas extras no mês mesmo sem o helper do navegador', () => {
    const resumo = resumoHorasExtras({ salario: 2200, valorHeNormal: 40, horasExtras: [{ data: '2026-11-02', horas: '1,5', tipo: 'NORMAL', adicional: 5 }] }, '2026-11');
    assert.equal(resumo.horas, 1.5);
    assert.equal(resumo.valor, 65);
});
