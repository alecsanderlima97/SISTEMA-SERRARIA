import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pilhasDeTora, pixelDoMapa, metrosPorPixel, altitudeDaCor, recorteDoMato, dentro, limparAltitudes, arvoresNoMato } from '../js/mato-3d-core.mjs';

test('pilha de 3 m por 2,40 m guarda 7,2 m³ por metro', () => {
    const p = pilhasDeTora(104.5);
    assert.ok(Math.abs(p.metros - 14.5139) < 0.001);
    assert.equal(p.comprimentos.length, 2);
    assert.equal(p.porPilha, 72);
    const total = p.comprimentos.reduce((a, b) => a + b, 0) * 7.2;
    assert.ok(Math.abs(total - 104.5) < 1e-6);
});

test('volume que fecha pilhas exatas não cria pilha vazia', () => {
    assert.deepEqual(pilhasDeTora(216).comprimentos, [10, 10, 10]);
    assert.deepEqual(pilhasDeTora(0).comprimentos, []);
    assert.equal(pilhasDeTora(10, { altura: 0 }), null);
});

test('coordenada cai no quadrado certo do mapa', () => {
    const p = pixelDoMapa(-24.318472, -48.808722, 14);
    assert.deepEqual([Math.floor(p.x / 256), Math.floor(p.y / 256)], [5970, 9333]);
    assert.ok(Math.abs(metrosPorPixel(0, 0) - 156543.03) < 0.1);
});

test('altitude no formato Terrarium', () => {
    assert.equal(altitudeDaCor(128, 0, 0), 0);
    assert.equal(altitudeDaCor(131, 232, 128), 1000.5);
});

test('recorte do terreno', () => {
    assert.equal(recorteDoMato({ latitude: '', longitude: null }), null);
    assert.equal(recorteDoMato({ latitude: '-24.2', longitude: '-48.7' }).lado, 1000);
    const r = recorteDoMato({ poligono: [{ lat: -24.18, lng: -48.73 }, { lat: -24.18, lng: -48.71 }, { lat: -24.2, lng: -48.71 }] });
    assert.ok(Math.abs(r.lat + 24.19) < 1e-9 && r.lado > 2900 && r.lado < 3050);
});

test('ponto dentro do contorno', () => {
    const c = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    assert.equal(dentro({ x: 0.5, y: 0.5 }, c), true);
    assert.equal(dentro({ x: 1.5, y: 0.5 }, c), false);
});

test('buraco no relevo público é corrigido sem mexer no morro de verdade', () => {
    const lado = 40, morro = Array.from({ length: lado * lado }, (_, i) => 800 + (i % lado) * 5);
    const ruim = [...morro];
    for (const i of [0, 1, 20 * lado + 20, 20 * lado + 21, 21 * lado + 20]) ruim[i] = -2186;
    const r = limparAltitudes(ruim, lado);
    assert.equal(r.trocadas, 5);
    assert.ok(Math.min(...r.cotas) >= 800);
    assert.equal(r.cotas[30 * lado + 30], 950);
    assert.equal(limparAltitudes(morro, lado).trocadas, 0);
});

test('árvores ficam dentro do contorno e a parte cortada segue o volume que saiu', () => {
    const triangulo = [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.1 }, { x: 0.1, y: 0.9 }];
    const r = arvoresNoMato(triangulo, 1000, 0.25, 5000);
    assert.ok(Math.abs(r.arvores.length - 5000) < 250);
    assert.ok(r.arvores.every(a => dentro({ x: a.x / 1000 + 0.5, y: a.z / 1000 + 0.5 }, triangulo)));
    assert.equal(r.cortadas, Math.round(r.arvores.length * 0.25));
    assert.equal(arvoresNoMato(triangulo, 1000, 0, 5000).cortadas, 0);
    assert.equal(arvoresNoMato(triangulo, 1000, 1, 5000).cortadas, r.arvores.length);
    assert.equal(arvoresNoMato(triangulo, 1000, 0.00001, 5000).cortadas, 1);
    assert.equal(arvoresNoMato(triangulo, 1000, 0.99999, 5000).cortadas, r.arvores.length - 1);
    assert.equal(arvoresNoMato(triangulo, 50, 0, 5000).espaco, 3); // área pequena: plantio real, não amontoa
});
