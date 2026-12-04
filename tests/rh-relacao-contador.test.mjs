import test from 'node:test';
import assert from 'node:assert/strict';
import { montarRelacaoContador } from '../js/rh-relacao-contador.js';

test('monta a relação mensal com faltas, bruto, vale e pendências', () => {
    const funcionarios = [
        { id: 'b', nome: 'Bruno', faltas: [{ data: '2026-11-04', valor: 80 }, { data: '2026-10-28', valor: 50 }] },
        { id: 'a', nome: 'André', faltas: [{ data: '2026-11-12', valor: 100 }] }
    ];
    const holerites = [
        { funcionarioId: 'b', competencia: '2026-11', valorBruto: 5000, vale: 450, importadoEm: '2026-12-01T10:00:00.000Z' }
    ];
    const relacao = montarRelacaoContador(funcionarios, holerites, '2026-11');

    assert.deepEqual(relacao.linhas.map(linha => linha.nome), ['André', 'Bruno']);
    assert.equal(relacao.totalFaltas, 2);
    assert.equal(relacao.totalBruto, 5000);
    assert.equal(relacao.totalVale, 450);
    assert.equal(relacao.pendentes, 1);
    assert.equal(relacao.linhas[0].bruto, null);
});
