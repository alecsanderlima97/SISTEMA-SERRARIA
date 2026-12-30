process.env.TZ = 'America/Sao_Paulo';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { hojeISO } from '../js/data-local.js';
import { dataNotaAVista, notaSoDeTora, notasAVistaForaDasContas } from '../js/financeiro-entrada-core.mjs';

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

// Regras de soma do financeiro.js, tiradas do arquivo real para rodar sem tela.
function regrasDeSoma() {
    const src = readFileSync(new URL('../js/financeiro.js', import.meta.url), 'utf8');
    const trecho = nome => {
        const i = src.search(new RegExp(`^function ${nome}\\(`, 'm'));
        assert.ok(i >= 0, `função ${nome} não encontrada`);
        return src.slice(i, src.indexOf('\n}', i) + 2);
    };
    const inicioCategorias = src.indexOf('const FINANCEIRO_DOC_CATEGORIAS =');
    return new Function('window', 'notasAVistaForaDasContas', 'notaSoDeTora', 'dataNotaAVista', `${src.match(/^const FIN_REGEX_COMPROVANTE_NOME = .*$/m)[0]}
${src.slice(inicioCategorias, src.indexOf(';\n', inicioCategorias) + 1)}
${['normalizarTexto', 'normalizarCategoriaDocumentoFinanceiro', 'financeiroEhNotaFiscal', 'classeDocumentoFinanceiro', 'nomeProprioFinanceiro',
        'financeiroGeraCobranca', 'dataPagamentoFinanceiro', 'notasPagasAVistaFinanceiro', 'totalPagoNoMesFinanceiro',
        'lancamentosDeDespesaFinanceiro', 'dataDespesaFinanceiro', 'itensRelatorioFinanceiro'].map(trecho).join('\n')}
return { totalPago: totalPagoNoMesFinanceiro, despesas: lancamentosDeDespesaFinanceiro, dataDespesa: dataDespesaFinanceiro, itensRelatorio: itensRelatorioFinanceiro };`)(
        { dadosSerrariaEmitente: { cnpj: '11.222.333/0001-81' } }, notasAVistaForaDasContas, notaSoDeTora, dataNotaAVista);
}

test('pago no mês não repete nota e comprovante do mesmo gasto', () => {
    const { totalPago } = regrasDeSoma();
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

const notaAVista = (id, extra = {}) => ({
    id, tipo: 'NOTA FISCAL', descricao: 'LOJA DE PECAS', valor: 100, vencimento: '', dataEmissao: '2026-12-10', situacaoDocumento: 'PAGO_A_VISTA',
    geraCobranca: false, pago: true, pagoEm: '2026-12-10', ...extra,
    ia: { fornecedor: 'LOJA DE PECAS', cnpj: '99888777000166', numeroDocumento: id.replace(/\D/g, ''), produtos: [{ descricao: 'ROLAMENTO 6205', ncm: '84821010' }], ...extra.ia }
});
const idsDeDespesa = lista => regrasDeSoma().despesas(lista).map(i => i.id).sort();

test('nota paga à vista soma em Despesas pela data da nota', () => {
    const { despesas, dataDespesa } = regrasDeSoma();
    const lista = [
        { id: 'b1', tipo: 'BOLETO', descricao: 'FORNECEDOR X', valor: 200, vencimento: '2026-12-20' },
        { id: 'n1', tipo: 'NOTA FISCAL', descricao: 'FORNECEDOR X', valor: 200, dataEmissao: '2026-12-01', situacaoDocumento: 'AGUARDANDO_BOLETO' },
        notaAVista('n2', { pagoEm: '2027-01-05' })
    ];
    const itens = despesas(lista);
    assert.deepEqual(itens.map(i => [i.id, dataDespesa(i)]), [['b1', '2026-12-20'], ['n2', '2026-12-10']]);
});

test('relatório financeiro não soma nota e boleto da mesma compra e inclui a nota à vista', () => {
    const { despesas, itensRelatorio } = regrasDeSoma();
    const lista = despesas([
        { id: 'b1', tipo: 'BOLETO', descricao: 'FORNECEDOR X', valor: 200, vencimento: '2026-12-20' },
        { id: 'n1', tipo: 'NOTA FISCAL', descricao: 'FORNECEDOR X', valor: 200, vencimento: '2026-12-20', dataEmissao: '2026-12-01', situacaoDocumento: 'AGUARDANDO_BOLETO' },
        { id: 'b2', tipo: 'BOLETO', descricao: 'OUTRO MES', valor: 70, vencimento: '2027-01-02' },
        { id: 'b3', tipo: 'BOLETO', descricao: 'SEM DATA', valor: 15 },
        notaAVista('n2')
    ]);
    const dezembro = { inicio: '2026-12-01', fim: '2026-12-31' };
    const ids = (filtro, vencido) => itensRelatorio(lista, { ...dezembro, ...filtro }, vencido).map(l => l.item.id);
    assert.deepEqual(ids(), ['n2', 'b1']);
    assert.deepEqual(ids({ status: 'PAGO' }), ['n2']);
    assert.deepEqual(ids({ status: 'ABERTO' }), ['b1']);
    assert.deepEqual(ids({ status: 'VENCIDO' }, () => true), ['b1']);
});

test('nota à vista não soma quando o gasto já está em outra conta', () => {
    // o boleto dela apareceu depois e foi ligado
    assert.deepEqual(idsDeDespesa([
        notaAVista('n1', { processoVinculoId: 'p1' }),
        { id: 'b1', tipo: 'BOLETO', descricao: 'LOJA DE PECAS', valor: 100, vencimento: '2026-12-20', processoVinculoId: 'p1' }
    ]), ['b1']);
    // comprovante ligado não é conta: a nota continua sendo o gasto
    assert.deepEqual(idsDeDespesa([
        notaAVista('n1', { processoVinculoId: 'p1' }),
        { id: 'c1', tipo: 'COMPROVANTE', descricao: 'LOJA DE PECAS', valor: 100, situacaoDocumento: 'PAGO_A_VISTA', geraCobranca: false, processoVinculoId: 'p1' }
    ]), ['n1']);
    // a mesma nota gravada duas vezes (XML e PDF antigos)
    assert.deepEqual(idsDeDespesa([notaAVista('n1'), { ...notaAVista('n1'), id: 'copia' }]), ['n1']);
    // tora já entra pelas cargas
    assert.deepEqual(idsDeDespesa([notaAVista('n1', { ia: { produtos: [{ descricao: 'TORA DE PINUS', ncm: '44032100' }] } })]), []);
});

test('nota de venda da serraria nunca vira despesa nem pagamento', () => {
    const venda = [
        notaAVista('n1', { descricao: 'COMERCIO DE MADEIRAS VANMART LTDA', ia: { fornecedor: 'COMERCIO DE MADEIRAS VANMART LTDA' } }),
        notaAVista('n2', { ia: { cnpj: '11222333000181' } }),
        notaAVista('n3', { ia: { cnpj: '', chaveNfe: `352612${'11222333000181'}550010000001231000001234` } }),
        notaAVista('n4', { vinculoRomaneioId: 'rom_1' })
    ];
    assert.deepEqual(idsDeDespesa(venda), []);
    assert.equal(regrasDeSoma().totalPago(venda, new Date(2026, 11, 15)), 0);
});

test('nota do posto não repete o abastecimento que a Frota já lançou', () => {
    const diesel = { ia: { produtos: [{ descricao: 'ÓLEO DIESEL S10', ncm: '27101921' }] } };
    const frota = { id: 'f1', tipo: 'DIESEL POSTO', descricao: 'ABASTECIMENTO POSTO - CAMINHAO', valor: 100, vencimento: '2026-12-09', origem: 'FROTAS_ABASTECIMENTO_POSTO' };
    assert.deepEqual(idsDeDespesa([frota, notaAVista('n1', diesel)]), ['f1']);
    assert.deepEqual(idsDeDespesa([frota, notaAVista('n1', diesel), notaAVista('n2', diesel)]), ['f1', 'n2']); // um abastecimento, uma nota
    assert.deepEqual(idsDeDespesa([frota, notaAVista('n1')]), ['f1', 'n1']); // peça de mesmo valor é outro gasto
    assert.deepEqual(idsDeDespesa([{ ...frota, vencimento: '2026-11-30' }, notaAVista('n1', diesel)]), ['f1', 'n1']);
});
