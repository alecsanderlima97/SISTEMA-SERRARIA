import assert from 'node:assert/strict';
import { lerKml, areaContorno, parcelasContrato, situacaoPrazoCorte, simplificar, centroide } from '../js/mato-geo-core.mjs';

// quadrado de ~0,01° x 0,01° perto de Itapeva (~1,02 km x 1,11 km ≈ 113 ha)
const kml = `<?xml version="1.0"?><kml><Document><Placemark><name>Mato Teste</name><Polygon><outerBoundaryIs><LinearRing><coordinates>
-48.880,-24.110,0 -48.870,-24.110,0 -48.870,-24.100,0 -48.880,-24.100,0 -48.880,-24.110,0
</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark></Document></kml>`;
const { poligonos, nome } = lerKml(kml);
assert.equal(nome, 'Mato Teste');
assert.equal(poligonos.length, 1);
const a = areaContorno(poligonos);
assert.ok(a.hectares > 105 && a.hectares < 120, `área ${a.hectares}`);
assert.ok(Math.abs(a.alqueiresPaulista - a.hectares / 2.42) < 1e-9);
const c = centroide(poligonos);
assert.ok(Math.abs(c.lat + 24.106) < 0.01 && Math.abs(c.lng + 48.876) < 0.01);
assert.equal(simplificar(Array.from({ length: 1000 }, (_, i) => ({ lat: i, lng: i })), 400).length, 400);

const p = parcelasContrato({ valor: 100000, parcelas: 3, primeiroVencimento: '2026-01-31', intervaloDias: 30 });
assert.equal(p.length, 3);
assert.equal(p[0].valor + p[1].valor + p[2].valor, 100000);
assert.equal(p[2].valor, 33333.34);
assert.equal(parcelasContrato({ valor: 0, parcelas: 3, primeiroVencimento: '2026-01-31' }).length, 0);

const hoje = new Date('2026-12-07T12:00:00');
assert.equal(situacaoPrazoCorte('2026-12-20', hoje).tipo, 'alerta');
assert.equal(situacaoPrazoCorte('2026-11-30', hoje).tipo, 'vencido');
assert.equal(situacaoPrazoCorte('2027-06-30', hoje).tipo, 'ok');
assert.equal(situacaoPrazoCorte('2026-11-30', hoje, 'FINALIZADO').tipo, 'ok');
console.log('mato-geo: ok');
