process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hojeISO } from '../js/data-local.js';

globalThis.window = globalThis.window || {};
const { consumoPorLeitura } = await import('../js/frotas-relatorio.js');

test('às 22h30 do dia 31 ainda é dia 31', t => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2027-01-01T01:30:00Z') });
    assert.equal(hojeISO(), '2026-12-31');
    assert.equal(hojeISO(7), '2027-01-07');
    assert.equal(hojeISO(-30), '2026-12-01');
});

test('nenhuma tela usa a data UTC como hoje', () => {
    const pasta = new URL('../js/', import.meta.url);
    const erradas = readdirSync(pasta)
        .filter(nome => nome.endsWith('.js') && !nome.startsWith('romaneio'))
        .filter(nome => /new Date\(\)\.toISOString\(\)\.(slice\(0, ?10\)|split\('T'\)\[0\])/.test(readFileSync(new URL(nome, pasta), 'utf8')));
    assert.deepEqual(erradas, []);
});

test('consumo não conta o diesel de antes da primeira leitura', () => {
    // 100 L gastos entre 1000 h e 1050 h
    const ab = [{ data: '2026-12-10', horimetro: 1050, qtd: 100 }, { data: '2026-12-01', horimetro: 1000, qtd: 100 }];
    assert.deepEqual(consumoPorLeitura(ab), { rodado: 50, consumo: 2 });
});

test('abastecimento sem leitura entra só quando está entre duas leituras', () => {
    const ab = [
        { data: '2026-12-01', horimetro: 1000, qtd: 80 },
        { data: '2026-12-05', horimetro: 0, qtd: 50 },
        { data: '2026-12-10', horimetro: 1100, qtd: 150 },
        { data: '2026-12-15', horimetro: 0, qtd: 999 }
    ];
    assert.equal(consumoPorLeitura(ab).consumo, 2);
    assert.equal(consumoPorLeitura(ab.slice(0, 2)).consumo, 0);
    assert.equal(consumoPorLeitura([{ data: '2026-12-01', horimetro: 900, qtd: 1 }, { data: '2026-12-02', horimetro: 100, qtd: 1 }]).consumo, 0);
});

test('pago no mês não repete nota e comprovante do mesmo gasto', () => {
    const src = readFileSync(new URL('../js/financeiro.js', import.meta.url), 'utf8');
    const trecho = nome => {
        const i = src.search(new RegExp(`^function ${nome}\\(`, 'm'));
        assert.ok(i >= 0, `função ${nome} não encontrada`);
        return src.slice(i, src.indexOf('\n}', i) + 2);
    };
    const inicioCategorias = src.indexOf('const FINANCEIRO_DOC_CATEGORIAS =');
    const totalPago = new Function(`${src.match(/^const FIN_REGEX_COMPROVANTE_NOME = .*$/m)[0]}
${src.slice(inicioCategorias, src.indexOf(';\n', inicioCategorias) + 1)}
${['normalizarTexto', 'normalizarCategoriaDocumentoFinanceiro', 'financeiroEhNotaFiscal', 'classeDocumentoFinanceiro',
        'financeiroGeraCobranca', 'dataPagamentoFinanceiro', 'totalPagoNoMesFinanceiro'].map(trecho).join('\n')}
return totalPagoNoMesFinanceiro;`)();
    const pago = { pago: true, pagoEm: '2026-12-01', valor: 100 };
    const lista = [
        { ...pago, tipo: 'BOLETO', descricao: 'FORNECEDOR X' },
        { ...pago, tipo: 'NOTA FISCAL', descricao: 'FORNECEDOR X', situacaoDocumento: 'AGUARDANDO_BOLETO' },
        { ...pago, tipo: 'COMPROVANTE', descricao: 'FORNECEDOR X', geraCobranca: false, situacaoDocumento: 'PAGO_A_VISTA' },
        { ...pago, tipo: 'NOTA FISCAL', descricao: 'COMPRA NO BALCAO', situacaoDocumento: 'PAGO_A_VISTA', geraCobranca: false, valor: 30 },
        { ...pago, tipo: 'BOLETO', descricao: 'OUTRO MES', pagoEm: '2026-11-30' },
        { tipo: 'BOLETO', descricao: 'EM ABERTO', valor: 500 }
    ];
    assert.equal(totalPago(lista, new Date(2026, 11, 15)), 130);
});
