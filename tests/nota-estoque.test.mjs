import test from 'node:test';
import assert from 'node:assert/strict';
import {
    casarProdutoComEstoque, classificarProdutoNota, conversaoLinhaNota, destinoProdutoNota, identidadeNotaEstoque,
    itemAposEntradaNota, litrosPorEmbalagem, numeroNota, prepararItensNota, semelhancaProduto, textoUltimaCompra, ultimaCompraItem
} from '../js/nota-estoque-core.mjs';
import { arquivoPrincipalDoLancamento, chaveNotaFiscal, cobrancaQuitadaPeloComprovante, contaDoComprovante, mesmaNotaFiscal, notaDoBoleto, unirXmlComPdf } from '../js/financeiro-entrada-core.mjs';

const CNPJ = '11222333000181';
const CHAVE = '35261211222333000181550010000001231000001230';

test('serviço, frete, remessa e madeira ficam só no Financeiro', () => {
    const destino = p => destinoProdutoNota(p).destino;
    assert.equal(destino({ descricao: 'Serviço de solda', cfop: '5102' }), 'fora');
    assert.equal(destino({ descricao: 'TROCA DE EMBREAGEM', cfop: '5933' }), 'fora');
    assert.equal(destino({ descricao: 'MOTOR', cfop: '5915', ncm: '85015210' }), 'fora');
    assert.equal(destino({ descricao: 'PINUS EM TORA', cfop: '5101', ncm: '44032100' }), 'fora');
    assert.equal(destino({ descricao: 'OLEO P/ SERVICO PESADO 15W40', cfop: '5405', ncm: '27101932' }), 'estoque');
    assert.equal(destino({ descricao: 'CABO DE MADEIRA P/ MARRETA', cfop: '5102', ncm: '44170010' }), 'estoque');
});

test('categoria: filtro de óleo não é óleo e óleo de motor diesel não é diesel', () => {
    const categoria = d => classificarProdutoNota(d).categoria;
    assert.equal(categoria('FILTRO DE OLEO LUBRIFICANTE'), 'FILTROS');
    assert.equal(categoria('MANGUEIRA HIDRÁULICA 3/4'), 'PEÇAS');
    assert.equal(categoria('OLEO LUBRIFICANTE MOTOR DIESEL 15W40'), 'LUBRIFICANTES');
    assert.equal(categoria('OLEO DIESEL B S10'), 'DIESEL');
    assert.equal(categoria('Óleo hidráulico 68'), 'LUBRIFICANTES');
    assert.equal(categoria('PRODUTO QUALQUER'), 'OUTROS');
});

test('litros por embalagem saem do texto da nota', () => {
    assert.deepEqual(litrosPorEmbalagem('OLEO HIDRAULICO 68 BALDE 20L', 'BD'), { litros: 20, duvida: false });
    assert.deepEqual(litrosPorEmbalagem('OLEO 68 LUBRIFICANTE', 'L'), { litros: 1, duvida: false });
    assert.deepEqual(litrosPorEmbalagem('OLEO 2T CX 24X500ML', 'CX'), { litros: 12, duvida: false });
    assert.deepEqual(litrosPorEmbalagem('OLEO 68 LUBRIFICANTE', 'BD'), { litros: 20, duvida: true });
    assert.equal(litrosPorEmbalagem('OLEO 15W40 20L', 'LT').duvida, true, 'LT pode ser litro ou lata');
});

test('número aceita formato brasileiro e unidade junto', () => {
    assert.equal(numeroNota('1.234,56'), 1234.56);
    assert.equal(numeroNota('2 BD'), 2);
    assert.equal(numeroNota('2.0000'), 2);
    assert.equal(numeroNota(''), 0);
});

test('mesmo código de fornecedores diferentes não é o mesmo produto', () => {
    const estoque = [{ id: 'a', nome: 'ROLAMENTO 6205', codigoProduto: '001', comprasFornecedor: [{ chave: '11222333:001', fator: 1 }] }];
    assert.equal(casarProdutoComEstoque({ codigo: '001', descricao: 'X' }, CNPJ, estoque).certeza, 'certa');
    assert.equal(casarProdutoComEstoque({ codigo: '001', descricao: 'LUVA DE RASPA' }, '99888777000166', estoque).certeza, 'novo');
});

test('produto parecido é sugestão, e viscosidade diferente não combina', () => {
    assert.ok(semelhancaProduto('OLEO HIDRAULICO 68', 'OLEO LUBRIFICANTE HIDRAULICO AW 68 BALDE 20L') >= 0.6);
    assert.equal(semelhancaProduto('OLEO HIDRAULICO 46', 'OLEO HIDRAULICO 68 20L'), 0);
});

const produtoOleo = { item: 1, codigo: 'H68', descricao: 'OLEO HIDRAULICO 68 BALDE 20L', ncm: '27101932', cfop: '5405', unidade: 'BD', quantidade: 2, valorUnitario: 400, valorTotal: 800 };
const nota = { cnpj: CNPJ, numero: '123', emitente: 'LUBRI TESTE', dataEmissao: '2026-12-28', doXml: true, produtos: [produtoOleo] };
const oleo = { id: 'o', nome: 'OLEO HIDRAULICO 68', categoria: 'LUBRIFICANTES', quantidade: 40, unitario: 10, precoGalao: 200, litrosPorGalao: 20 };

test('a segunda compra do mesmo fornecedor já vem reconhecida', () => {
    const primeira = prepararItensNota(nota, [oleo], { hoje: '2026-12-30' });
    assert.equal(primeira.semDuvida, false);
    assert.equal(primeira.linhas[0].itemId, 'o');
    const depois = itemAposEntradaNota(oleo, primeira.linhas[0], { precoAtual: 10, chaveFornecedor: '11222333:H68' });
    assert.equal(prepararItensNota(nota, [depois], { hoje: '2026-12-30' }).semDuvida, true);
});

test('pede atenção: PDF, nota antiga, diesel, nota que já entrou ou conta que não fecha', () => {
    const conhecido = [{ ...oleo, comprasFornecedor: [{ chave: '11222333:H68', fator: 20 }] }];
    const opcoes = { hoje: '2026-12-30' };
    assert.equal(prepararItensNota({ ...nota, doXml: false }, conhecido, opcoes).semDuvida, false);
    assert.equal(prepararItensNota({ ...nota, dataEmissao: '2026-10-01' }, conhecido, opcoes).semDuvida, false);
    assert.equal(prepararItensNota({ ...nota, produtos: [{ ...produtoOleo, codigo: 'D', descricao: 'OLEO DIESEL S10', unidade: 'L' }] }, [{ id: 'd', nome: 'OLEO DIESEL S10', categoria: 'DIESEL' }], opcoes).semDuvida, false);
    assert.equal(prepararItensNota(nota, conhecido, { ...opcoes, movimentos: [{ observacao: 'Entrada por NF-e 000123 serie 1 · Lubri Teste · codigo' }] }).semDuvida, false);
    assert.equal(prepararItensNota({ ...nota, produtos: [{ ...produtoOleo, valorTotal: 900 }] }, conhecido, opcoes).linhas[0].conferir, true);
    assert.ok(prepararItensNota({ ...nota, doXml: false, valor: 1500 }, conhecido, opcoes).avisos.some(a => /soma dos itens/.test(a)));
    assert.equal(prepararItensNota({ ...nota, produtos: [{ descricao: 'SERVICO DE TORNO' }] }, conhecido, opcoes).paraEstoque, 0);
});

test('diesel da nota vai para o tanque que já existe', () => {
    const tanque = [{ id: 'est_09', nome: 'DIESEL COMUM', categoria: 'DIESEL' }];
    assert.equal(casarProdutoComEstoque({ descricao: 'OLEO DIESEL B S10' }, CNPJ, tanque).item.id, 'est_09');
    assert.equal(casarProdutoComEstoque({ descricao: 'GASOLINA COMUM ADITIVADA' }, CNPJ, tanque).item, null);
    assert.equal(casarProdutoComEstoque({ descricao: 'OLEO MOTOR DIESEL 15W40' }, CNPJ, tanque).item, null);
});

test('lubrificante entra em litros, com preço médio, e o preço do galão acompanha', () => {
    const linha = { ...prepararItensNota(nota, [oleo]).linhas[0] };
    assert.deepEqual(conversaoLinhaNota(linha), { quantidade: 40, unitario: 20 });
    const depois = itemAposEntradaNota(oleo, linha, { precoAtual: 10 });
    assert.equal(depois.quantidade, 80);
    assert.equal(depois.unitario, 15);
    assert.equal(depois.precoGalao, 300);
    assert.equal(depois.quantidadeGaloes, 4);
});

test('item sem preço recebe o preço da nota, não a média com zero', () => {
    const linha = { categoria: 'PEÇAS', quantidade: 2, unitario: 50, fator: 1 };
    assert.equal(itemAposEntradaNota({ quantidade: 10, unitario: 0 }, linha, { precoAtual: 0 }).unitario, 50);
});

test('a mesma nota gera sempre a mesma identidade', () => {
    assert.equal(identidadeNotaEstoque({ chave: CHAVE }), CHAVE);
    assert.equal(identidadeNotaEstoque({ cnpj: '11.222.333/0001-81', numero: '000123', serie: '1' }), '11222333000181_1_123');
    assert.equal(identidadeNotaEstoque({ financeiroId: 'fin_1/a' }), 'fin_1a');
});

const pdf = (extra = {}) => ({ id: 'pdf', tipo: 'NOTA FISCAL', descricao: 'LUBRI', valor: 799, conferenciaStatus: 'pendente', documento: { id: 'd1', nome: `${CHAVE}-nfe.pdf` }, ia: { fornecedor: 'LUBRI' }, ...extra });
const xml = (extra = {}) => ({ id: 'xml', tipo: 'NOTA FISCAL', descricao: 'LUBRI TESTE LTDA', valor: 800, dataEmissao: '2026-12-28', situacaoDocumento: 'AGUARDANDO_BOLETO', conferenciaStatus: 'pendente', documento: { id: 'd2', nome: 'nota.xml' }, ia: { chaveNfe: CHAVE, fonteVencimento: 'XML NF-e', produtos: [produtoOleo] }, ...extra });

test('XML e PDF da mesma nota viram um registro, com os dados do XML e os dois arquivos', () => {
    assert.equal(chaveNotaFiscal(pdf()), CHAVE);
    const { fica, sai } = unirXmlComPdf(pdf(), xml());
    assert.equal(fica.id, 'pdf');
    assert.equal(sai.id, 'xml');
    assert.equal(fica.valor, 800);
    assert.equal(fica.ia.produtos.length, 1);
    assert.equal(fica.documento.nome, `${CHAVE}-nfe.pdf`);
    assert.ok(fica.documentosVinculados.some(d => d.nome === 'nota.xml'));
});

test('juntar não muda o que já foi conferido nem mistura notas diferentes', () => {
    const conferida = pdf({ conferenciaStatus: 'conferido' });
    assert.equal(unirXmlComPdf(xml(), conferida).fica.valor, 799);
    assert.equal(unirXmlComPdf(conferida, xml({ conferenciaStatus: 'conferido' })), null);
    assert.equal(unirXmlComPdf(pdf(), xml({ ia: { chaveNfe: CHAVE.replace(/0$/, '9'), fonteVencimento: 'XML NF-e' } })), null);
    assert.equal(mesmaNotaFiscal({ valor: 10, ia: { numeroDocumento: '5' } }, { valor: 10, ia: { numeroDocumento: '5' } }), false);
});

test('comprovante: liga sozinho com um candidato e pergunta quando há dúvida', () => {
    const comp = { valor: 100, cnpj: CNPJ, data: '2026-12-10', codigo: '' };
    const conta = (id, data, extra = {}) => ({ id, valor: 100, cnpj: CNPJ, data, classe: 'boleto', codigo: '', ...extra });
    assert.deepEqual(contaDoComprovante(comp, [conta('a', '2026-12-12'), conta('b', '2026-12-12', { valor: 90 })]).ids, ['a']);
    assert.equal(contaDoComprovante(comp, [conta('a', '2026-12-11'), conta('b', '2027-01-11'), conta('c', '2026-11-11')]).ids[0], 'a', 'parcela que vence perto do pagamento');
    assert.deepEqual(contaDoComprovante(comp, [conta('a', '2026-12-20'), conta('b', '2026-12-12')]), { certeza: 'duvida', ids: ['b', 'a'], motivo: 'mesmo fornecedor e valor' });
    assert.equal(contaDoComprovante(comp, [conta('a', '2026-12-12', { cnpj: '99888777000166' })]).certeza, 'nenhuma');
    assert.equal(contaDoComprovante({ ...comp, codigo: '1' }, [conta('a', '2026-12-12', { codigo: '2' })]).certeza, 'nenhuma');
    assert.deepEqual(contaDoComprovante(comp, [conta('n', '2026-12-09', { classe: 'nota' })]).ids, ['n'], 'nota paga à vista, sem boleto');
});

test('conta já paga só recebe o comprovante do próprio dia', () => {
    const comp = { valor: 100, cnpj: CNPJ, data: '2026-12-10' };
    const paga = { id: 'nov', valor: 100, cnpj: CNPJ, data: '2026-11-10', classe: 'boleto', pago: true };
    assert.equal(contaDoComprovante(comp, [paga]).certeza, 'nenhuma');
    assert.deepEqual(contaDoComprovante(comp, [{ ...paga, data: '2026-12-09' }]).ids, ['nov']);
});

test('um comprovante baixa uma parcela só, nunca a nota inteira', () => {
    const comp = { id: 'c', valor: 300, data: '2027-02-19' };
    const parcelas = [['p1', '2027-01-20'], ['p2', '2027-02-20'], ['p3', '2027-03-20']].map(([id, data]) => ({ id, valor: 300, data, pago: false }));
    assert.equal(cobrancaQuitadaPeloComprovante(comp, parcelas), 'p2');
    assert.equal(cobrancaQuitadaPeloComprovante(comp, parcelas, 'p3'), 'p3', 'vale a que a pessoa escolheu');
    assert.equal(cobrancaQuitadaPeloComprovante(comp, [{ ...parcelas[0], pago: true, comprovanteId: 'c' }, parcelas[1]]), '', 'comprovante já usado');
    assert.equal(cobrancaQuitadaPeloComprovante({ ...comp, valor: 310 }, [parcelas[0]]), 'p1', 'uma conta só, paga com juros');
    assert.equal(cobrancaQuitadaPeloComprovante({ ...comp, valor: 310 }, parcelas), '');
});

test('boleto liga à nota certa, com todas as parcelas, e não liga em dúvida', () => {
    const nota = (id, confianca, extra = {}) => ({ id, confianca, dias: 10, valor: 900, cobrado: 0, ...extra });
    assert.equal(notaDoBoleto({ valor: 300 }, [nota('a', 'alta', { cobrado: 600 }), nota('b', 'media')]), 'a');
    assert.equal(notaDoBoleto({ valor: 300 }, [nota('a', 'alta', { cobrado: 900 })]), '', 'a nota já está toda cobrada');
    assert.equal(notaDoBoleto({ valor: 900 }, [nota('a', 'media'), nota('b', 'media')]), '');
    assert.equal(notaDoBoleto({ valor: 900 }, [nota('a', 'baixa', { dias: 60 })]), '');
});

test('última compra mostra data, fornecedor, quantidade e preço', () => {
    const depois = itemAposEntradaNota(oleo, prepararItensNota(nota, [oleo]).linhas[0], { precoAtual: 10, nota });
    assert.equal(textoUltimaCompra(ultimaCompraItem(depois)), '28/12/2026 · LUBRI TESTE · 2 BD · R$ 400,00 por BD');
    const antiga = itemAposEntradaNota(depois, prepararItensNota(nota, [oleo]).linhas[0], { precoAtual: 10, nota: { ...nota, dataEmissao: '2026-01-05' } });
    assert.equal(antiga.compras[0].data, '2026-12-28', 'nota velha lançada depois não vira a última');
    const mov = { itemId: 'x', tipo: 'ENTRADA', quantidade: 5, unitario: 7, data: '2026-08-01', observacao: 'Entrada por NF-e 55 serie 1 · CASA TESTE · codigo 9 · NCM -' };
    assert.equal(textoUltimaCompra(ultimaCompraItem({ id: 'x', categoria: 'PEÇAS' }, [mov])), '01/08/2026 · CASA TESTE · 5 UN · R$ 7,00 por UN');
    assert.equal(textoUltimaCompra(ultimaCompraItem({ id: 'y' }, [mov])), '');
});

test('o botão do tipo abre o próprio documento, nunca o comprovante preso a ele', () => {
    const doc = (id, categoria) => ({ id, categoria });
    const ids = r => [r.principal?.id || '', r.outros.map(d => d.id)];
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('BOLETO', [doc('c', 'comprovante'), doc('b', 'boleto')])), ['b', ['c']]);
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('BOLETO', [doc('c', 'comprovante')])), ['', ['c']]);
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('NOTA FISCAL', [doc('x', 'xml'), doc('n', 'nota_fiscal')])), ['n', ['x']]);
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('BOLETO', [doc('o', 'outro')])), ['o', []]);
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('ENERGIA ELETRICA', [doc('b', 'boleto')])), ['b', []]);
    assert.deepEqual(ids(arquivoPrincipalDoLancamento('NOTA FISCAL', [])), ['', []]);
});
