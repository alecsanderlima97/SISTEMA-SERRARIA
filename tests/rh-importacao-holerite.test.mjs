import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHoleriteText } from '../js/rh-importacao-holerite.js';

const amostra = [
    'Empresa: 00797',
    '30/11/2026',
    '00001 FUNCIONARIO DE TESTE',
    'PIS: 12345678901 CBO: 7821-15 Folha: 01',
    'Local: 00001 GERAL Funcionário desde: 01/01/2024',
    'Cargo: 0201 SERRADOR Banco: C/C.:',
    '30 00001 Salario do mês 1,00 Mês 2.760,00 2.760,00',
    '30 00701 Adicional Cesta Básica 170,00',
    '30 07504 Adiantamentos no mês 1,00 1.250,00 1.250,00',
    '30 09101 INSS s/ Salários 12,00 base INSS 3.588,00 319,14',
    'Total vencimentos Total descontos',
    '5.500,00 1.605,02',
    'Vr. Líquido 3.894,98',
    'Salário Base Sal.Contr.INSS Base Cálc.F.G.T.S. F.G.T.S. do Mês',
    'via do empregador 2.760,00 3.588,00 3.588,00 287,04',
    'DPCUCA',
    '30/11/2026',
    '00001 FUNCIONARIO DE TESTE',
    'PIS: 12345678901 CBO: 7821-15 Folha: 01',
    'Local: 00001 GERAL Funcionário desde: 01/01/2024',
    'Cargo: 0201 SERRADOR Banco: C/C.:',
    '30 00001 Salario do mês 1,00 Mês 2.760,00 2.760,00',
    '30 00701 Adicional Cesta Básica 170,00',
    '30 07504 Adiantamentos no mês 1,00 1.250,00 1.250,00',
    '30 09101 INSS s/ Salários 12,00 base INSS 3.588,00 319,14',
    '5.500,00 1.605,02',
    '3.894,98',
    'DPCUCA'
].join('\n');

test('unifica as duas vias e extrai a competência do holerite', () => {
    const [registro] = parseHoleriteText(amostra, 1);

    assert.ok(registro);
    assert.equal(registro.competencia, '2026-11');
    assert.equal(registro.salarioBase, 2760);
    assert.equal(registro.vale, 1250);
    assert.equal(registro.totalProventos, 5500);
    assert.equal(registro.valorBruto, 5500);
    assert.equal(registro.baseInss, 3588);
    assert.equal(registro.fgts, 287.04);
    assert.equal(registro.valorLiquido, 3894.98);
    assert.equal(registro.funcao, 'SERRADOR');
    assert.equal(registro.pis, '12345678901');
    assert.ok(registro.rubricas.length >= 2);
    assert.equal(parseHoleriteText(amostra, 1).length, 1);
});
