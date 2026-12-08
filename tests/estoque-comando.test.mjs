import test from 'node:test';
import assert from 'node:assert/strict';
import { gerarCodigosEstoque, lerConteudoQr, interpretarComandoBaixa } from '../js/estoque-comando-core.mjs';

const itens = [
    { id: 'a', nome: 'FILTRO DE OLEO MOTOR', codigoInterno: 'EST-0003' },
    { id: 'b', nome: 'CORREIA A27', criadoEm: '2026-01-02' },
    { id: 'c', nome: 'LUVA DE RASPA', criadoEm: '2026-01-01' },
    { id: 'd', nome: 'FILTRO DE AR' }
];
const frotas = [
    { id: 'f1', codigo: 'MAQ-0001', modelo: 'PA CARREGADEIRA 924', placa: 'S/P' },
    { id: 'f2', codigo: 'TER-0002', modelo: 'TRATOR VALTRA', placa: 'ABC1D23' }
];
const funcionarios = [{ id: 'r1', nome: 'RAFAEL DOS SANTOS' }, { id: 'j1', nome: 'JOAO PEREIRA' }];

test('gera codigos sequenciais sem repetir os existentes', () => {
    const novos = gerarCodigosEstoque(itens);
    assert.deepEqual(novos, { c: 'EST-0004', b: 'EST-0005', d: 'EST-0006' });
});

test('le QR por URL ou codigo', () => {
    assert.deepEqual(lerConteudoQr('https://x.app/?view=estoque&item=est-0003'), { tipo: 'estoque', codigo: 'EST-0003' });
    assert.deepEqual(lerConteudoQr('https://x.app/?view=frotas&codigo=MAQ-0001'), { tipo: 'frota', codigo: 'MAQ-0001' });
    assert.equal(lerConteudoQr('TER-0002').tipo, 'frota');
});

test('baixa por voz com maquina', () => {
    const r = interpretarComandoBaixa('dar baixa em 2 filtros de oleo na pá carregadeira', itens, frotas, funcionarios);
    assert.equal(r.quantidade, 2);
    assert.equal(r.item.id, 'a');
    assert.equal(r.frota.id, 'f1');
    assert.equal(r.funcionario, null);
});

test('EPI para funcionario', () => {
    const r = interpretarComandoBaixa('entregar uma luva de raspa para o Rafael', itens, frotas, funcionarios);
    assert.equal(r.quantidade, 1);
    assert.equal(r.item.id, 'c');
    assert.equal(r.funcionario.id, 'r1');
    assert.equal(r.frota, null);
});

test('por codigo e item ambiguo', () => {
    const r = interpretarComandoBaixa('lancar 1 EST-0003 no TER-0002', itens, frotas);
    assert.equal(r.item.id, 'a');
    assert.equal(r.frota.id, 'f2');
    assert.equal(r.quantidade, 1);
    const amb = interpretarComandoBaixa('baixa de 1 filtro', itens, frotas);
    assert.equal(amb.item, null);
    assert.equal(amb.itensAmbiguos.length, 2);
});
