import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

function carregar() {
    const window = { dadosSerrariaEmitente: { nomeFantasia: 'SERRARIA <TESTE>', cnpj: '00' } };
    new Function('window', 'document', readFileSync(new URL('../js/relatorio-padrao.js', import.meta.url), 'utf8'))(window, { baseURI: 'http://localhost/' });
    return window.Relatorio;
}

test('texto digitado pelo usuário nunca vira HTML no relatório', () => {
    const R = carregar();
    const ruim = '<img src=x onerror=alert(1)>';
    const html = carregar().montarHtml({
        titulo: ruim, periodo: ruim, filtros: [ruim], avisos: [ruim], assinaturas: [ruim], kpis: [{ rotulo: ruim, valor: ruim, nota: ruim }],
        graficos: [{ titulo: ruim, src: `"${ruim}` }],
        secoes: [{ titulo: ruim, colunas: [ruim], linhas: [[ruim], [{ v: ruim, sub: ruim, cor: `verde" ${ruim}` }]], total: [ruim], nota: ruim }, { colunas: ['A'], linhas: [], vazio: ruim }]
    });
    assert.ok(!html.includes('<img src=x'));
    assert.ok(html.includes('&lt;img src=x'));
    assert.ok(html.includes('SERRARIA &lt;TESTE&gt;'));
});

test('quantidades de unidades diferentes não são somadas', () => {
    const { somarPorUnidade } = carregar();
    const vendas = [{ q: 100, u: 'm3' }, { q: 20, u: 'm³' }, { q: 8, u: 'ton' }, { q: '1.5', u: 'TON' }];
    assert.equal(somarPorUnidade(vendas, v => v.q, v => v.u), '120,00 m³ + 9,50 ton');
    assert.equal(somarPorUnidade([], v => v.q, v => v.u), '0,00');
});

test('zero aparece como zero e só o que falta vira traço', () => {
    const html = carregar().montarHtml({ titulo: 'T', secoes: [{ colunas: ['A', 'B', { t: 'C', num: true }], linhas: [[0, '', null]], total: [{ v: 'Total', colunas: 2 }, 0] }] });
    assert.ok(html.includes('<td>0</td><td>-</td><td class="num">-</td>'));
    assert.ok(html.includes('<td colspan="2">Total</td><td class="num">0</td>'));
});

test('período com um lado só ou sem datas', () => {
    const { periodo } = carregar();
    assert.equal(periodo('2026-12-01', '2026-12-31'), '01/12/2026 a 31/12/2026');
    assert.equal(periodo('2026-12-01', '2026-12-01'), '01/12/2026');
    assert.equal(periodo('2026-12-01', ''), 'A partir de 01/12/2026');
    assert.equal(periodo('', '2026-12-31'), 'Até 31/12/2026');
    assert.equal(periodo('', ''), 'Todo o período');
});

test('gráficos vão dois por linha e tabela curta fica inteira na mesma página', () => {
    const grafico = n => ({ titulo: `G${n}`, src: 'data:,' });
    const linhas = n => Array.from({ length: n }, () => ['x']);
    const html = carregar().montarHtml({
        titulo: 'T', graficos: [1, 2, 3].map(grafico),
        secoes: [{ colunas: ['A'], linhas: linhas(12) }, { colunas: ['A'], linhas: linhas(13) }]
    });
    assert.equal(html.match(/<div class="rel-graficos">/g).length, 2);
    assert.equal(html.match(/<section class="rel-secao rel-junta">/g).length, 1);
    assert.equal(html.match(/<section class="rel-secao">/g).length, 1);
});
