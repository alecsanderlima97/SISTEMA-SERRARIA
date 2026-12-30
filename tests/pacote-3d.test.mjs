import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as core from '../js/pacote-core.mjs';

// Funções reais do visualizador 3D e da montagem de carga, rodadas sem tela.
const ler = nome => readFileSync(new URL(`../js/${nome}`, import.meta.url), 'utf8');
const fonte = ler('visualizador-3d.js'), carga = ler('montagem-carga.js');
const funcao = nome => {
    const i = fonte.search(new RegExp(`^function ${nome}\\(`, 'm'));
    assert.notEqual(i, -1, `não achei ${nome}`);
    const resto = fonte.slice(i), linha = resto.slice(0, resto.indexOf('\n'));
    return linha.endsWith('}') ? linha : resto.slice(0, resto.search(/^\}/m) + 1);
};
const constante = nome => fonte.match(new RegExp(`^const ${nome} = .*;$`, 'm'))[0];
const regras = carga.slice(carga.indexOf('const ehViga'), carga.indexOf('// Amarras padrao'));
const { tabuas, amarrasPadrao, melhor, aviso, fitas } = new Function(...Object.keys(core), `${regras}
    const calc = () => ({ ehViga, largPacote, altPacote });
    const fmt = (n, d) => n.toFixed(d).replace('.', ',');
    ${['larguraTotal', 'amarrasQueCabem'].map(constante).join('\n')}
    ${['tabuasDoPacote', 'vigaCurta', 'amarrasPadrao', 'melhorConfiguracao', 'avisoPacote', 'fitasDoPacote'].map(funcao).join('\n')}
    return { tabuas: tabuasDoPacote, amarrasPadrao, melhor: melhorConfiguracao, aviso: avisoPacote, fitas: fitasDoPacote };`)(...Object.values(core));

const tabua = (alt, cam, am, extra = {}) => ({ tipo: 'tabua', esp: 1.7, larg: 11, comp: 1.2, alt, cam, am, ...extra });
// espaço aberto no meio: largura do vão menos o que as tabuinhas em pé ocupam, bloco a bloco
const vaoDe = d => { const n = d.zs.length / 2; return d.zs[n] - d.zs[n - 1] - 0.11; };
const perto = (a, b, m = 1e-6) => assert.ok(Math.abs(a - b) < m, `${a} ≠ ${b}`);

test('tirar tábua da fiada desconta das beiradas e não abre o meio', () => {
    const cheio = tabuas(tabua(50, 10, 36)), menor = tabuas(tabua(50, 8, 36));
    perto(vaoDe(cheio), 0.10);
    perto(vaoDe(menor), 0.10);
    perto(menor.z0, 0.11);
    perto(1.2 - menor.z1, 0.11);
    // 14 x 8,5 fecha 1,20: com 12 por fiada não sobra vão nem tabuinha em pé
    const fechada = tabua(20, 12, 0, { larg: 8.5 });
    const d = tabuas({ ...fechada, am: amarrasPadrao(fechada) });
    d.zs.slice(1).forEach((z, i) => perto(z - d.zs[i], 0.085));
});

test('tirar amarras fecha o meio, por igual em todos os blocos', () => {
    assert.equal(amarrasPadrao(tabua(50, 10, 0)), 36);
    let anterior = Infinity;
    for (let am = 36; am >= 0; am--) {
        const d = tabuas(tabua(50, 10, am));
        const emPe = d.pecas.filter(b => b.tipo === 'amarra' && b.sx > 1 && b.sz < 0.02);
        const alturas = [...new Set(emPe.map(b => b.y.toFixed(4)))].map(y => emPe.filter(b => b.y.toFixed(4) === y).length);
        const vao = vaoDe(d);
        assert.ok(vao <= anterior + 1e-9, `com ${am} amarras o meio abriu`);
        assert.ok(emPe.length ? Math.max(...alturas) - Math.min(...alturas) <= 1 : Math.abs(vao) < 1e-9, `${am} amarras`);
        if (Math.max(0, ...alturas) < 4) assert.ok(vao <= Math.max(0, ...alturas) * 0.021 + 1e-9, `vão vazio com ${am} amarras`);
        assert.equal(d.amarras <= am, true);
        perto((d.z0 + d.z1) / 2, d.largura / 2);
        anterior = vao;
    }
    assert.equal(tabuas(tabua(50, 10, 16)).amarras, 16);
});

test('melhor pacote: cabe em 1,20 x 1,20 e uma fiada a mais já não cabe', () => {
    const m = melhor(tabua(50, 8, 36), 2.6);
    assert.deepEqual([m.alt, m.cam, m.am, m.pecas], [60, 10, 42, 642]);
    perto(m.altura, 1.173);
    assert.ok(tabuas(tabua(61, 10, 42 + 6)).altura > 1.2);
    // madeira de 2,40: mesma base de 1,20 de largura, pacote com 2,40 de comprimento
    const longo = melhor(tabua(50, 8, 36, { comp: 2.4 }), 2.6);
    assert.deepEqual([longo.alt, longo.cam, longo.am], [60, 10, 24]);
    // caminhão mais baixo: dois empilhados têm de caber na altura dele
    assert.ok(melhor(tabua(50, 10, 36), 2).altura <= 1.001);
    // viga grossa: 11 fiadas + pezinho fecham 1,20, e todas as amarras contadas aparecem no desenho
    const viga = { tipo: 'viga', esp: 10, larg: 11, comp: 1.2, alt: 5, cam: 9, am: 0 };
    const v = melhor(viga, 2.6), d = tabuas({ ...viga, ...v });
    assert.deepEqual([v.alt, v.cam], [11, 10]);
    assert.ok(d.altura <= 1.2001 && d.amarras === v.am);
    assert.equal(melhor({ tipo: 'viga', esp: 10, larg: 11, comp: 2.4, alt: 5, cam: 9, am: 0 }, 2.6).alt, 11);
});

test('viga de 1,20: tirar viga ou amarra também não abre o meio', () => {
    const viga = (cam, am) => tabuas({ tipo: 'viga', esp: 8, larg: 11, comp: 1.2, alt: 12, cam, am });
    perto(vaoDe(viga(10, 18)), 0.10);
    perto(vaoDe(viga(8, 18)), 0.10);
    perto(vaoDe(viga(10, 12)), 0);
    perto(vaoDe(viga(10, 0)), 0);
});

test('avisa quando o pacote passa do tamanho do caminhão', () => {
    assert.equal(aviso(tabua(60, 10, 42), 2.6), '');
    assert.match(aviso(tabua(70, 10, 48), 2.6), /passa do limite de 1,20 m/);
    assert.match(aviso(tabua(50, 11, 36), 2.6), /no máximo 10 por fiada/);
});

test('fitas abraçam as tábuas; no pátio, que manda só a caixa do pacote, usam a largura dela', () => {
    const menor = tabuas(tabua(50, 8, 36));
    perto(fitas(menor)[0].sz, menor.z1 - menor.z0 + 0.01);
    const caixa = fitas({ comprimento: 1.2, largura: 1.2, altura: 1 });
    assert.ok(caixa.every(f => [f.x, f.y, f.z, f.sx, f.sy, f.sz].every(Number.isFinite)));
    perto(caixa[0].sz, 1.21);
});

test('madeira de 2,40: pezinho e amarras de 1,20 aparecem, mas não contam como peça', () => {
    const p = am => tabua(50, 10, am, { comp: 2.4 });
    assert.equal(amarrasPadrao(p(0)), 20); // só as 4 tabuinhas em pé de cada bloco, que têm 2,40
    for (const am of [20, 0]) {
        const d = tabuas(p(am)), apoio = d.pecas.filter(b => b.tipo === 'apoio');
        assert.equal(apoio.length, 16); // 8 do pezinho + 8 atravessadas
        assert.ok(apoio.every(b => Math.abs(b.sz - 1.2) < 1e-9));
        assert.equal(d.pecas.length - apoio.length, 500 + am);
        assert.equal(d.amarras, am);
        perto(d.altura, 0.986);
    }
    // na de 1,20 as amarras são a medida do cliente e continuam contando
    assert.equal(tabuas(tabua(50, 10, 36)).pecas.filter(b => b.tipo === 'apoio').length, 0);
});

test('amarras em pé nunca entram uma na outra, mesmo com vão estreito (11,5)', () => {
    const emPe = d => d.pecas.filter(b => b.tipo === 'amarra' && b.sx > 1 && b.sy > b.sz && b.sz < 0.03);
    for (const esp of [1.7, 2.2, 2.5]) for (const larg of [9, 9.5, 11, 11.5, 14, 14.5]) for (const tira of [0, 3, 7, 12]) {
        const p = tabua(50, Math.floor(120 / larg), 0, { esp, larg });
        const d = tabuas({ ...p, am: amarrasPadrao(p) - tira });
        const ocupado = [...d.zs.map(z => [z, larg / 100]), ...emPe(d).filter(b => b.y === emPe(d)[0].y).map(b => [b.z, esp / 100])].sort((a, b) => a[0] - b[0]);
        ocupado.slice(1).forEach(([z, w], i) => assert.ok(z - ocupado[i][0] >= (w + ocupado[i][1]) / 2 - 1e-9, `${esp} x ${larg}: peças encavaladas`));
    }
    const p = tabua(50, 10, 36, { larg: 11.5 }), d = tabuas(p);
    assert.equal(emPe(d).length, 20); // as 36 do cadastro continuam todas no desenho
    perto(d.z1 - d.z0, 1.218); // 10 x 11,5 + 4 x 1,7
    // regra do pátio: 4 em pé por bloco no 11,5, então 1,22 não é erro
    assert.equal(aviso(p, 2.6), '');
    const m = melhor(p, 2.6);
    assert.deepEqual([m.alt, m.cam, m.am], [60, 10, 42]);
    // 8 x 14,5 deixa 4 cm: com 4 em pé daria 1,23, e aí avisa e sugere 3 por bloco
    const largo = tabua(50, 8, 36, { larg: 14.5 });
    assert.match(aviso(largo, 2.6), /Largura 1,23 m passa do limite de 1,22 m: o vão do meio tem 4,0 cm .* Com 31 amarras/);
    assert.equal(aviso({ ...largo, am: 31 }, 2.6), '');
    const ml = melhor(largo, 2.6), dl = tabuas({ ...largo, ...ml });
    assert.ok(dl.z1 - dl.z0 <= 1.2245 && dl.amarras === ml.am);
});
