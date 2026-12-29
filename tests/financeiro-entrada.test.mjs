import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    compararArquivosComSistema,
    emailTotalmenteLancado,
    executarEmParalelo,
    identificadorProvaDuplicidade,
    mesclarNuvemComLocal
} from '../js/financeiro-entrada-core.mjs';

const src = readFileSync(new URL('../js/financeiro.js', import.meta.url), 'utf8');
const funcao = nome => {
    const inicio = src.search(new RegExp(`^function ${nome}\\(`, 'm'));
    assert.ok(inicio >= 0, `função ${nome} não encontrada`);
    return src.slice(inicio, src.indexOf('\n}', inicio) + 2);
};
const assinaturas = new Function('identificadorProvaDuplicidade', `${[
    'normalizarTexto', 'normalizarAssinaturaFinanceira', 'limparNomeArquivoDuplicidadeFinanceira',
    'normalizarDescricaoDuplicidadeFinanceira', 'valorCentavosFinanceiro', 'grupoTipoFinanceiro',
    'extrairIdentificadoresFinanceiros', 'obterAssinaturasDocumentoFinanceiro', 'obterAssinaturasLancamentoFinanceiro'
].map(funcao).join('\n')}
function obterDocumentosIndexadosFinanceiro(item) { return [item.documento].filter(Boolean); }
return obterAssinaturasLancamentoFinanceiro;`)(identificadorProvaDuplicidade);
const emComum = (a, b) => assinaturas(a).filter(chave => assinaturas(b).includes(chave));
const boleto = (valor, vencimento, ia = {}) => ({
    tipo: 'BOLETO', descricao: 'FORNECEDOR X', valor, vencimento,
    ia: { cnpj: '11.222.333/0001-81', fornecedor: 'FORNECEDOR X', ...ia },
    documento: { nome: `${vencimento}.pdf`, tamanho: valor, hashArquivo: `h${valor}${vencimento}` }
});

test('dois boletos do mesmo fornecedor (CNPJ) não são duplicados', () => {
    assert.deepEqual(emComum(boleto(100, '2026-11-10'), boleto(250, '2026-12-10')), []);
});

test('parcelas da mesma nota não são duplicadas', () => {
    const chaveNfe = '35261211222333000181550010000001231000001230';
    assert.deepEqual(emComum(
        boleto(100, '2026-11-10', { chaveNfe, numeroDocumento: '12345' }),
        boleto(100, '2026-12-10', { chaveNfe, numeroDocumento: '12345' })
    ), []);
});

test('mesmo código de barras continua sendo duplicado', () => {
    const codigoBarras = '1'.repeat(44);
    assert.ok(emComum(boleto(100, '2026-11-10', { codigoBarras }), boleto(100, '2026-11-10', { codigoBarras })).length);
});

test('leitura automática nunca exclui lançamento', () => {
    const inicio = src.indexOf('window.analisarFinanceiroDocumento');
    assert.doesNotMatch(src.slice(inicio, src.indexOf('\n};', inicio)), /excluirFinanceiroNuvem/);
});

test('resposta da nuvem não apaga documento recém-chegado nem ressuscita excluído', () => {
    const r = mesclarNuvemComLocal(
        [{ id: 'a', v: 'nuvem' }, { id: 'x' }],
        [{ id: 'a', v: 'local' }, { id: 'novo' }, { id: 'velho' }],
        new Set(['novo']), new Set(['x'])
    );
    assert.deepEqual(r, [{ id: 'a', v: 'nuvem' }, { id: 'novo' }]);
});

test('comparação da pasta usa o conteúdo e não confunde contas de mesmo nome', () => {
    const r = compararArquivosComSistema(
        [{ nome: 'outro.pdf', tamanho: 1, hash: 'AA' }, { nome: 'fatura.pdf', tamanho: 9, hash: 'cc' }, { nome: 'antigo.pdf', tamanho: 5, hash: 'dd' }],
        [{ nome: 'boleto.pdf', tamanho: 1, hash: 'aa' }, { nome: 'fatura.pdf', tamanho: 9, hash: 'bb' }, { nome: 'antigo.pdf', tamanho: 5, hash: '' }]
    );
    assert.deepEqual(r.map(x => x.situacao), ['sim', 'nao', 'provavel']);
});

test('e-mail só é marcado quando todos os anexos entraram', () => {
    assert.equal(emailTotalmenteLancado(['m|1', 'm|2'], new Set(['m|1'])), false);
    assert.equal(emailTotalmenteLancado(['m|1', 'm|2'], new Set(['m|1', 'm|2'])), true);
    assert.equal(emailTotalmenteLancado([], new Set()), false);
});

test('fila paralela respeita o limite e continua depois de uma falha', async () => {
    let ativos = 0;
    let pico = 0;
    const r = await executarEmParalelo([1, 2, 3, 4, 5], 2, async n => {
        pico = Math.max(pico, ++ativos);
        await new Promise(ok => setTimeout(ok, 2));
        ativos--;
        if (n === 2) throw new Error('falhou');
        return n;
    });
    assert.equal(pico, 2);
    assert.deepEqual(r.map(x => x.ok), [true, false, true, true, true]);
});
