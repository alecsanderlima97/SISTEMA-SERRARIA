import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const view = readFileSync(new URL('../js/views/financeiro-view.js', import.meta.url), 'utf8');
const html = view.slice(view.indexOf('`') + 1, view.lastIndexOf('`'));

test('a tela do Financeiro não repete ids (tela antiga duplicada)', () => {
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('nada do Financeiro fica fora da seção (apareceria em todas as telas)', () => {
    assert.equal(html.match(/<section\b/g).length, 1);
    assert.equal(html.match(/<\/section>/g).length, 1);
    assert.equal(html.slice(html.indexOf('</section>') + '</section>'.length).trim(), '');
});

test('a lista tem uma coluna de documento só (tipo e anexo mostravam o mesmo nome)', () => {
    const cabecalho = html.slice(html.indexOf('<colgroup>'), html.indexOf('id="financeiroLista"'));
    assert.equal(cabecalho.match(/<col /g).length, cabecalho.match(/<th\b/g).length);
    assert.doesNotMatch(cabecalho, /Anexos/);
});
