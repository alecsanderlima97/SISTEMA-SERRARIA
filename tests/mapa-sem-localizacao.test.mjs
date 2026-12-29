import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../js/mapa.js', import.meta.url), 'utf8');
const trecho = src.slice(src.indexOf('function queryMapa('), src.indexOf('function rotaUrl('));

test('mapa sem destino e com localização negada não quebra', () => {
    const { mapsUrl, earthUrl } = new Function('coordenadasValidas', `${trecho}; return { mapsUrl, earthUrl };`)(() => false);
    assert.equal(mapsUrl(null), '');
    assert.equal(earthUrl(null), '');
    assert.match(mapsUrl({ endereco: 'RUA TESTE' }), /RUA%20TESTE/);
});
