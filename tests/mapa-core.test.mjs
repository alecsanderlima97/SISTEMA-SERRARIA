import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mesclarMatos, lerCoordenadas, lerReferencia } from '../js/mapa-core.mjs';

test('mato salvo sem internet não some quando a nuvem carrega', () => {
    const r = mesclarMatos(
        [{ id: 'a', nome: 'NUVEM' }, { id: 'b', nome: 'ANTIGO' }],
        [{ id: 'b', nome: 'EDITADO', sincronizado: false }, { id: 'c', nome: 'NOVO', sincronizado: false }, { id: 'd', nome: 'EXCLUIDO EM OUTRO PC', sincronizado: true }]
    );
    assert.deepEqual(r.map(i => i.nome).sort(), ['EDITADO', 'NOVO', 'NUVEM']);
});

test('lê coordenadas coladas e links do Google Maps', () => {
    const esperado = { latitude: -24.2208, longitude: -48.7658 };
    for (const t of ['-24.2208, -48.7658', '-24,2208 -48,7658', 'https://www.google.com/maps/@-24.2208,-48.7658,15z',
        'https://www.google.com/maps/search/?api=1&query=-24.2208%2C-48.7658',
        'https://www.google.com/maps/place/X/@-24.1,-48.1,15z/data=!3d-24.2208!4d-48.7658']) assert.deepEqual(lerCoordenadas(t), esperado, t);
    for (const t of ['', 'Estrada do Bairro 12', 'https://maps.app.goo.gl/abc', '-124.5, -48.7']) assert.equal(lerCoordenadas(t), null, t);
});

test('lê graus, minutos e segundos como o Google Maps mostra', () => {
    const esperado = { latitude: -24.318472, longitude: -48.808722 };
    for (const t of [`24°19'06.5"S 48°48'31.4"W`, `24º19’06,5”S, 48º48’31,4”O`, `24° 19' 06.5'' S 48° 48' 31.4'' W`, `S 24°19'06.5" W 48°48'31.4"`,
        `-24°19'06.5" -48°48'31.4"`, `48°48'31.4"W 24°19'06.5"S`, `https://www.google.com/maps/place/24%C2%B019'06.5%22S+48%C2%B048'31.4%22W/@-24.3,-48.8,17z`]) assert.deepEqual(lerCoordenadas(t), esperado, t);
    for (const t of [`24°19'06.5" 48°48'31.4"`, `24°19'06.5"S`, `24°79'06.5"S 48°48'31.4"W`, `24°19'S 48°48'S`]) assert.equal(lerCoordenadas(t), null, t);
});

test('endereço comum com números não vira coordenada', () => {
    assert.equal(lerReferencia('Rodovia km 24,5 48,7'), null);
    assert.ok(lerReferencia(`24°19'06.5"S 48°48'31.4"W`));
});

test('rota funciona com a localização bloqueada', () => {
    const src = readFileSync(new URL('../js/mapa.js', import.meta.url), 'utf8');
    const trecho = src.slice(src.indexOf('function rotaUrl('), src.indexOf('function formatarArea('));
    const rotaUrl = new Function('queryMapa', 'coordenadasValidas', `let minhaLocalizacao = null; ${trecho}; return rotaUrl;`)(i => i?.endereco || '', o => !!o);
    assert.match(rotaUrl({ endereco: 'RUA TESTE' }), /destination=RUA%20TESTE/);
    assert.doesNotMatch(rotaUrl({ endereco: 'RUA TESTE' }), /origin=/);
    assert.equal(rotaUrl({}), '');
});

test('a tela do Mapa não repete ids nem deixa nada fora da seção', () => {
    const view = readFileSync(new URL('../js/views/mapa-view.js', import.meta.url), 'utf8');
    const html = view.slice(view.indexOf('`') + 1, view.lastIndexOf('`'));
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
    assert.equal(html.slice(html.indexOf('</section>') + 10).trim(), '');
});
