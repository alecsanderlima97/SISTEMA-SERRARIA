import assert from 'node:assert/strict';
import {
    deveRestaurarImportadoSemAprovacao,
    statusConferenciaAposLeitura
} from '../js/financeiro-conferencia-core.mjs';

assert.equal(statusConferenciaAposLeitura('pendente', false), 'pendente');
assert.equal(statusConferenciaAposLeitura('conferido', true), 'pendente');
assert.equal(statusConferenciaAposLeitura('conferido', false), 'conferido');

assert.equal(deveRestaurarImportadoSemAprovacao({
    tipo: 'BOLETO',
    observacao: 'IMPORTADO RAPIDO DE PASTA FINANCEIRA: conta.pdf',
    conferenciaStatus: 'conferido'
}), true);

assert.equal(deveRestaurarImportadoSemAprovacao({
    tipo: 'BOLETO',
    observacao: 'IMPORTADO RAPIDO DA FILA DO MONITOR: conta.pdf',
    conferenciaStatus: 'conferido',
    conferidoEm: '2026-12-01T10:00:00.000Z'
}), false);

assert.equal(deveRestaurarImportadoSemAprovacao({
    tipo: 'COMPROVANTE',
    observacao: 'IMPORTADO RAPIDO DE E-MAIL: comprovante.pdf',
    conferenciaStatus: 'conferido'
}), false);

assert.equal(deveRestaurarImportadoSemAprovacao({
    tipo: 'BOLETO',
    observacao: 'CADASTRADO MANUALMENTE',
    conferenciaStatus: 'conferido'
}), false);

console.log('financeiro-conferencia: testes de permanencia e restauracao passaram');
