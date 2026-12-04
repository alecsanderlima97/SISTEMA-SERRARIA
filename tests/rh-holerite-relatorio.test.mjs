import test from 'node:test';
import assert from 'node:assert/strict';
import { agruparPorMes, dadosResumo } from '../js/rh-holerite-relatorio.js';

test('agrupa o recebido por competência e mantém cada funcionário separado', () => {
    const registros = [
        { funcionarioId: 'jean', funcionarioNome: 'Jean', competencia: '2026-10', valorBruto: 3000, valorLiquido: 2400 },
        { funcionarioId: 'jean', funcionarioNome: 'Jean', competencia: '2026-11', valorBruto: 3100, valorLiquido: 2500 },
        { funcionarioId: 'marcos', funcionarioNome: 'Marcos Dias', competencia: '2026-11', valorBruto: 3300, valorLiquido: 2600 }
    ];
    const resultado = agruparPorMes(registros, 'valorLiquido', new Map());

    assert.deepEqual(resultado.meses, ['2026-10', '2026-11']);
    assert.deepEqual(resultado.datasets.map(item => item.label), ['Jean', 'Marcos Dias']);
    assert.deepEqual(resultado.datasets.map(item => item.data), [[2400, 2500], [0, 2600]]);
});

test('soma proventos, descontos, vale e líquido para os cards do relatório', () => {
    const resumo = dadosResumo([
        { salarioBase: 2500, vale: 500, totalProventos: 3000, totalDescontos: 600, valorLiquido: 2400 },
        { salarioBase: 2800, vale: 300, totalProventos: 3300, totalDescontos: 800, valorLiquido: 2500 }
    ]);

    assert.deepEqual(resumo, { salarioBase: 5300, vale: 800, totalProventos: 6300, totalDescontos: 1400, valorLiquido: 4900 });
});
