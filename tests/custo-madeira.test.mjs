import assert from 'node:assert/strict';
import { calcularCustoMadeira } from '../js/custo-madeira-core.mjs';

// mato próprio, 100 m³: mato 10.000, empreiteiro 50/m³, 2 viagens de 50 m³ a 30 km (ida) com 2 km/L e diesel 6,
// máquinas 1 L/m³, descarga 1,30/m³
const r = calcularCustoMadeira({
    origem: 'PROPRIO', volumeTora: 100, valorMatoTotal: 10000, empreiteiroM3: 50,
    distanciaKm: 30, kmPorLitro: 2, m3PorViagem: 50, precoDiesel: 6, litrosMaquinasPorM3: 1, descargaM3: 1.3,
    fixosMes: { funcionarios: 9000, energia: 2000 }, volumeToraMes: 1000,
    rendSerrada: 50, rendCavaco: 30, rendPo: 10, precoCavacoM3: 40, precoPoM3: 20, margem: 20
});
assert.equal(r.viagens, 2);
assert.equal(r.litrosCaminhao, 60);                     // 2 × 30 × 2 ÷ 2
assert.equal(r.etapas.find(e => e.id === 'transporte').total, 360);
assert.equal(r.etapas.find(e => e.id === 'maquinas').total, 600);
assert.equal(r.custoToraPosta, 10000 + 5000 + 360 + 600 + 130);
assert.equal(r.fixosRateados, 1100);                    // 11.000 × 100/1000
assert.equal(r.custoTotal, 17190);
assert.equal(r.m3Serrada, 50);
assert.equal(r.receitaSub, 30 * 40 + 10 * 20);
assert.equal(r.custoM3SerradaLiquido, (17190 - 1400) / 50);
assert.equal(r.precoSugeridoSerrada, Math.round((17190 - 1400) / 50 * 1.2 * 100) / 100);
assert.equal(r.custoM3Produto, Math.round(17190 / 90 * 100) / 100);

// terceiro: tora posta 200/m³
const t = calcularCustoMadeira({ origem: 'TERCEIRO', volumeTora: 10, precoToraPostaM3: 200, descargaM3: 1.5, rendSerrada: 50 });
assert.equal(t.custoToraPosta, 2015);
assert.equal(t.custoM3SerradaLiquido, 403);

// sem dados não inventa
const z = calcularCustoMadeira({ origem: 'PROPRIO' });
assert.equal(z.custoTotal, 0);
assert.equal(z.custoM3SerradaLiquido, 0);
console.log('custo-madeira: ok');
