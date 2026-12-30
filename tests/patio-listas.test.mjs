import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Funções do patio.js, tiradas do arquivo real para rodar sem tela.
const fonte = readFileSync(new URL('../js/patio.js', import.meta.url), 'utf8');
function trecho(nome) {
    const inicio = fonte.search(new RegExp(`^(async )?function ${nome}\\(|^window\\.${nome} = `, 'm'));
    assert.notEqual(inicio, -1, `não achei ${nome} no patio.js`);
    const fim = fonte.slice(inicio).search(/^\}/m);
    return fonte.slice(inicio, inicio + fim + 1);
}
const lote = (id, classe, medida, pacotes, extra = {}) => {
    const [espessura, largura, comprimento] = medida;
    return { id, classe, espessura, largura, comprimento, pacotes, pecas: 140, pecasRaw: '14x10', totalPecas: pacotes * 140, volumeUnidade: 0.314, volume: pacotes * 0.314, ...extra };
};
const lotes = () => [
    lote('a', '1ª Classe', [1.7, 8.5, 2.4], 3),
    lote('b', '1ª Classe', [1.7, 8.5, 2.4], 1200, { pecasRaw: '20x12+4', pecas: 244, totalPecas: 292800 }),
    lote('c', '2ª Classe', [1.7, 11, 1.2], 10),
    lote('d', '', [1.7, 8.5, 1.2], 2, { classificacao: '3ª Classe' })
];

function montar(nomes, ambiente, saida) {
    return new Function(...Object.keys(ambiente), `${nomes.map(trecho).join('\n')}\nreturn ${saida};`)(...Object.values(ambiente));
}
const base = ['formatDecimal', 'formatDecimalMockup', 'obterClasseItemFluxo', 'obterNumeroClasse', 'obterDetalhesPacoteEtiqueta', 'm3ListaPatio'];

test('lista do pátio: uma linha por lote, com total por classe e por cubagem', () => {
    const lista = montar([...base, 'chaveLotePatio', 'medidaLotePatio', 'pecasLotePatio', 'somarLotesPatio', 'numerosLotePatio', 'linhaLotePatioHtml', 'listaLotesPatioHtml'],
        { escapeHtmlPatio: v => String(v).replace(/</g, '&lt;'), ordenarItensPatio: v => [...v] }, 'listaLotesPatioHtml');
    const op = { dado: 'data-x', selecionado: () => false, idTodos: 't', todos: 'f', selecionar: 'f', mudar: 'f', editar: 'f', menu: 'f' };
    const html = lista(lotes(), op);
    assert.equal((html.match(/data-x=/g) || []).length, 4);
    assert.equal((html.match(/lp-classe-tit/g) || []).length, 3, '1ª, 2ª e 3ª, mesmo quando a classe veio em outro campo');
    assert.equal((html.match(/lp-subtotal/g) || []).length, 1, 'subtotal só na cubagem com mais de uma formação');
    assert.match(html, /1\.203<\/b><\/span><span class="lp-num lp-pecas">293\.220<\/span><span class="lp-num lp-m3">377,742</);
    assert.equal(lista([], op), '');
    // cada lote diz a própria cubagem e o m³ do pacote; a soma vem depois dos lotes e se chama "Soma"
    const linhas = html.split('<div class="lp-linha').slice(1);
    const dosLotes = linhas.filter(linha => linha.includes('data-x='));
    assert.ok(dosLotes.every(linha => /lp-medida">\d+,\d × \d+,\d × \d,\d\d</.test(linha) && linha.includes('lp-unidade">0,314<')));
    // quantidade colorida só quando há pacote; tirar e somar têm cores próprias
    const zerado = lista([lote('z', '1ª Classe', [1.7, 8.5, 2.4], 0)], op);
    assert.ok(dosLotes.every(linha => /lp-qtd lp-tem"><button[^>]*lp-tirar.*<button[^>]*lp-somar/.test(linha)));
    assert.ok(!zerado.includes('lp-tem'));
    assert.match(dosLotes[1], /20 × 12 \+ 4 am = 244 pç/);
    const soma = linhas.findIndex(linha => linha.includes('lp-subtotal'));
    assert.match(linhas[soma], /Soma 1,7 × 8,5 × 2,40<.*2 tipos de pacote/);
    assert.ok(linhas[soma - 1].includes('data-x="b"') && linhas[soma - 2].includes('data-x="a"'));
});

test('faixa de totais: as três classes fecham com o total do pátio', () => {
    const campos = {};
    const atualizar = montar([...base, 'atualizarConsolidatedStats'], {
        document: { getElementById: id => (campos[id] ??= {}) }, itensPatioTemp: lotes(), itensPatioSelecionados: new Set(), atualizarResumoProducaoRomaneios: () => {}
    }, 'atualizarConsolidatedStats');
    atualizar();
    assert.equal(campos.lblTotalPacotes.innerText, '1.215');
    assert.deepEqual([campos.lblPacotesHoje, campos.lblVolumeHoje, campos.lblPacotesClasse3].map(c => c.innerText), ['1.203', '10', '2']);
    assert.deepEqual([campos.lblPecasSelecionadasPatio, campos.lblTotalPecasPatio, campos.lblVolumeClasse3, campos.lblTotalVolume].map(c => c.innerText), ['377,742', '3,140', '0,628', '381,510']);
});

test('o que saiu em romaneio não é descontado de novo do pátio', async () => {
    const box = {};
    const atualizar = montar([...base, 'atualizarResumoProducaoRomaneios'], {
        document: { getElementById: () => box }, itensPatioTemp: lotes(),
        carregarRomaneiosPatioCache: async () => [{ pacotes: [{ origemPatio: true, patioQtdPacotes: 5, qualidade: '1ª', m3VendaTotal: 1.57 }, { qtdPacotes: 99, m3VendaTotal: 99 }] }]
    }, 'atualizarResumoProducaoRomaneios');
    await atualizar();
    assert.match(box.innerHTML, /Já saiu em romaneio/);
    assert.match(box.innerHTML, />5 <span/);
    assert.match(box.innerHTML, /1,570 m³/);
    assert.match(box.innerHTML, /1ª: 5 · 2ª: 0</);
    assert.doesNotMatch(box.innerHTML, /saldo/i);
});

test('Fluxo: pacote que não gravou não fica na tela nem vai na próxima gravação', async () => {
    const relatorio = { itens: lotes() };
    const avisos = [];
    const window = {};
    const falha = { ligada: true };
    montar(['alterarPacotesProducaoPatio'], {
        window, producaoPatioRelatorioAtual: relatorio, clonarItensParaDesfazer: v => structuredClone(v), montarUltimaAlteracaoPatio: v => v, formatCubagemFluxo: () => '',
        salvarRelatorioProducaoPatio: async () => { if (falha.ligada) throw new Error('sem internet'); }, renderizarProducaoPatio: async () => {}, animarAlteracaoFluxoPatio: () => {}, registrarDesfazerFluxoPatio: () => {},
        alert: v => avisos.push(v), console: { error: () => {} }
    }, 'null');
    await window.alterarPacotesProducaoPatio('a', 1);
    assert.equal(relatorio.itens[0].pacotes, 3);
    assert.equal(avisos.length, 1);
    falha.ligada = false;
    await window.alterarPacotesProducaoPatio('a', 1);
    assert.equal(relatorio.itens[0].pacotes, 4);
    assert.equal(relatorio.itens[0].totalPecas, 560);
});
