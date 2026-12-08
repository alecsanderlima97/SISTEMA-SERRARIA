// Calculadora Comercial > "Fluxo de custo e preço mínimo".
// Só usa números reais: o que o usuário digita e, como sugestão marcada "do sistema", médias tiradas dos
// lançamentos (empreiteiros, entradas de tora, diesel do estoque, vendas). Campos sem dado ficam em branco.
import { calcularCustoMadeira } from './custo-madeira-core.mjs?v=1';

const KEY = 'orquestra_custo_madeira_v1';
const rs = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const nf = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => {
    let t = String(v ?? '').trim().replace(/[^\d,.-]/g, '');
    if (!t) return 0;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');           // 1.800.000,50
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');      // 1.800.000 (ponto de milhar)
    const x = Number(t);
    return Number.isFinite(x) ? x : 0;
};
const dataDe = s => { const d = new Date(String(s || '').length === 10 ? `${s}T12:00:00` : s); return Number.isNaN(d.getTime()) ? null : d; };

const CAMPOS = [
    // [id, rótulo, grupo, dica]
    ['volumeTora', 'm³ de tora do lote', 'base', 'Quantos m³ de tora você quer calcular'],
    ['valorMatoTotal', 'Valor pago pelo mato (R$ total)', 'proprio', 'Preço de compra do mato em pé'],
    ['empreiteiroM3', 'Empreiteiro (R$/m³)', 'proprio', 'Valor do cadastro do empreiteiro'],
    ['distanciaKm', 'Distância serraria → mato (km, só ida)', 'proprio', 'O cálculo considera ida e volta'],
    ['m3PorViagem', 'm³ por viagem do caminhão', 'proprio', ''],
    ['kmPorLitro', 'Consumo do caminhão (km/L)', 'proprio', ''],
    ['litrosMaquinasPorM3', 'Diesel das máquinas no mato (L por m³)', 'proprio', 'Carregadeira, motosserra, trator...'],
    ['precoDiesel', 'Preço do diesel (R$/L)', 'proprio', ''],
    ['precoToraPostaM3', 'Tora posta na serraria (R$/m³)', 'terceiro', 'Ex.: o que o empreiteiro cobra para entregar a tora do mato dele'],
    ['descargaM3', 'Descarga na serraria (R$/m³)', 'base', ''],
    ['outrosM3', 'Outros custos (R$/m³)', 'base', 'Opcional'],
    ['funcionarios', 'Funcionários no mês (R$)', 'fixo', ''],
    ['energia', 'Energia no mês (R$)', 'fixo', ''],
    ['outrosFixos', 'Outros fixos no mês (R$)', 'fixo', 'Manutenção, contador, aluguel...'],
    ['volumeToraMes', 'm³ de tora serrados no mês', 'fixo', 'Para dividir os custos fixos'],
    ['rendSerrada', 'Rendimento em madeira serrada (%)', 'rend', 'm³ serrado ÷ m³ de tora'],
    ['rendCavaco', 'Cavaco (% da tora)', 'rend', ''],
    ['rendPo', 'Pó de serra (% da tora)', 'rend', ''],
    ['precoCavacoM3', 'Preço de venda do cavaco (R$/m³)', 'rend', ''],
    ['precoPoM3', 'Preço de venda do pó (R$/m³)', 'rend', ''],
    ['margem', 'Margem desejada (%)', 'rend', '']
];

// máscara por tipo de campo: moeda (R$ 1.800.000,00), pct (9,30%), num (1.863,00)
const TIPO = {
    valorMatoTotal: 'moeda', empreiteiroM3: 'moeda', precoDiesel: 'moeda', precoToraPostaM3: 'moeda', descargaM3: 'moeda', outrosM3: 'moeda',
    funcionarios: 'moeda', energia: 'moeda', outrosFixos: 'moeda', precoCavacoM3: 'moeda', precoPoM3: 'moeda',
    rendSerrada: 'pct', rendCavaco: 'pct', rendPo: 'pct', margem: 'pct'
};
function formatarCampo(id, texto) {
    if (String(texto ?? '').trim() === '') return '';
    const v = num(texto);
    const tipo = TIPO[id] || 'num';
    if (tipo === 'moeda') return rs(v);
    if (tipo === 'pct') return `${nf(v)}%`;
    return nf(v, Number.isInteger(v) ? 0 : 2);
}
const mostrarSugestao = (id, v) => (TIPO[id] === 'moeda' ? rs(v) : TIPO[id] === 'pct' ? `${nf(v)}%` : nf(v));

const st = { origem: 'PROPRIO', valores: {}, sugestoes: {}, refs: {}, carregado: false };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { /* sem storage */ }
st.sugestoes = {}; st.refs = {}; st.carregado = false;
// Guarda no navegador e na nuvem (configuracoes_sistema/custo_madeira) para valer em todos os computadores.
// Gravar na nuvem exige a permissao de gerente (regra ja existente); sem ela fica so neste computador.
const CLOUD = ['configuracoes_sistema', 'custo_madeira'];
let timerNuvem = null;
const salvar = () => {
    st.atualizadoEm = new Date().toISOString();
    try { localStorage.setItem(KEY, JSON.stringify({ origem: st.origem, valores: st.valores, atualizadoEm: st.atualizadoEm })); } catch (_) { /* ok */ }
    clearTimeout(timerNuvem);
    timerNuvem = setTimeout(() => {
        window.FS?.setDoc?.(CLOUD[0], CLOUD[1], { origem: st.origem, valores: st.valores, atualizadoEm: st.atualizadoEm })
            .catch(() => { /* sem permissao de gravar: fica so neste computador */ });
    }, 1200);
};
let nuvemLida = false;
async function lerNuvem() {
    if (nuvemLida || !window.FS?.getDoc) return false;
    nuvemLida = true;
    try {
        const d = await window.FS.getDoc(CLOUD[0], CLOUD[1]);
        if (d?.valores && String(d.atualizadoEm || '') > String(st.atualizadoEm || '')) {
            st.origem = d.origem || st.origem;
            st.valores = { ...d.valores };
            st.atualizadoEm = d.atualizadoEm;
            try { localStorage.setItem(KEY, JSON.stringify({ origem: st.origem, valores: st.valores, atualizadoEm: st.atualizadoEm })); } catch (_) { /* ok */ }
            return true;
        }
    } catch (_) { /* sem acesso: usa o local */ }
    return false;
}

async function carregarSugestoes() {
    const FS = window.FS;
    if (!FS) return;
    const pegar = c => FS.getCollection(c).catch(() => null);
    const [empreiteiros, entradas, movs, vendasSub, romaneios] = await Promise.all([pegar('empreiteiros'), pegar('entradas'), pegar('estoque_movimentacoes'), pegar('vendas_subprodutos'), pegar('romaneios')]);
    const desde90 = Date.now() - 90 * 864e5;
    if (Array.isArray(empreiteiros)) {
        st.refs.empreiteiros = [];
        empreiteiros.forEach(e => {
            const matos = Array.isArray(e.matos) && e.matos.length ? e.matos : [{ nome: e.mato, valorMetro: e.valorMetro }];
            matos.forEach(m => { const v = num(m?.valorMetro ?? m?.valorTora); if (v > 0) st.refs.empreiteiros.push({ rotulo: `${e.nome || 'Empreiteiro'}${m?.nome ? ` · ${m.nome}` : ''}`, valor: v }); });
        });
    }
    if (Array.isArray(entradas)) {
        const recentes = entradas.filter(e => (dataDe(e.data)?.getTime() || 0) >= desde90);
        const vol = recentes.reduce((t, e) => t + num(e.volume), 0);
        if (vol > 0) st.sugestoes.volumeToraMes = Math.round(vol / 3);
        const desc = recentes.filter(e => num(e.valorDescargaM3) > 0);
        if (desc.length) st.sugestoes.descargaM3 = desc.reduce((t, e) => t + num(e.valorDescargaM3), 0) / desc.length;
        const pagos = recentes.filter(e => num(e.valorMetroEmpreiteiro) > 0 && num(e.volume) > 0);
        const vp = pagos.reduce((t, e) => t + num(e.volume), 0);
        if (vp) st.refs.mediaEmpreiteiro = pagos.reduce((t, e) => t + num(e.valorMetroEmpreiteiro) * num(e.volume), 0) / vp;
    }
    if (Array.isArray(movs)) {
        const diesel = movs.filter(m => /DIESEL/i.test(`${m.itemNome || ''} ${m.categoria || ''}`) && /ENTRADA/i.test(m.tipo || '') && num(m.unitario) > 0)
            .sort((a, b) => String(b.data || b.criadoEm).localeCompare(String(a.data || a.criadoEm)));
        if (diesel[0]) st.sugestoes.precoDiesel = num(diesel[0].unitario);
    }
    if (Array.isArray(vendasSub)) {
        const med = re => { const l = vendasSub.filter(v => re.test(String(v.tipo || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()) && /m/i.test(v.unidade || 'm³') && num(v.valorUnitario) > 0 && (dataDe(v.data)?.getTime() || 0) >= desde90); const q = l.reduce((t, v) => t + (num(v.quantidade) || 1), 0); return q ? l.reduce((t, v) => t + num(v.valorUnitario) * (num(v.quantidade) || 1), 0) / q : 0; };
        const c = med(/CAVACO/); if (c) st.sugestoes.precoCavacoM3 = c;
        const p = med(/PO|SERRAGEM/); if (p) st.sugestoes.precoPoM3 = p;
    }
    if (Array.isArray(romaneios)) {
        let v = 0, m3 = 0;
        romaneios.forEach(r => {
            if (String(r.status || '').toLowerCase() === 'cancelado') return;
            if ((dataDe(r.logistica?.dataCarregamento || r.dataCriacao || r.data)?.getTime() || 0) < desde90) return;
            (r.pacotes || []).forEach(pc => { const vol = num(pc.m3VendaTotal); if (vol && num(pc.precoM3)) { v += vol * num(pc.precoM3); m3 += vol; } });
        });
        if (m3) st.refs.precoMedioVenda = v / m3;
    }
}

function valor(id) {
    const digitado = st.valores[id];
    if (digitado !== undefined && String(digitado).trim() !== '') return num(digitado);
    return st.sugestoes[id] || 0;
}

// Etapas do fluxograma: cada bloco mostra o custo e abre só os campos daquela etapa.
const ROTULO = Object.fromEntries(CAMPOS.map(c => [c[0], c[1]]));
ROTULO.freteClienteM3 = 'Frete até o cliente (R$/m³)';
ROTULO.notaPct = '% da nota';
TIPO.freteClienteM3 = 'moeda';
TIPO.notaPct = 'pct';

function campoHtml(id) {
    const sug = st.sugestoes[id];
    const v = st.valores[id] ?? '';
    const ph = sug ? `${mostrarSugestao(id, sug)} (do sistema)` : (TIPO[id] === 'moeda' ? 'R$ 0,00' : TIPO[id] === 'pct' ? '0,00%' : '0');
    return `<label>${esc(ROTULO[id] || id)}<input data-cmad="${id}" data-mascara="${TIPO[id] === 'moeda' || TIPO[id] === 'pct' ? TIPO[id] : 'off'}" inputmode="decimal" value="${esc(formatarCampo(id, v))}" placeholder="${esc(ph)}">${sug && String(v).trim() === '' ? '<small class="cmad-sis">usando valor do sistema</small>' : ''}</label>`;
}

function render() {
    const raiz = document.getElementById('cmadRaiz');
    if (!raiz) return;
    const proprio = st.origem === 'PROPRIO';
    const emp = st.refs.empreiteiros || [];
    const r = calcularCustoMadeira({
        origem: st.origem, volumeTora: valor('volumeTora'), valorMatoTotal: valor('valorMatoTotal'), empreiteiroM3: valor('empreiteiroM3'),
        distanciaKm: valor('distanciaKm'), m3PorViagem: valor('m3PorViagem'), kmPorLitro: valor('kmPorLitro'), litrosMaquinasPorM3: valor('litrosMaquinasPorM3'),
        precoDiesel: valor('precoDiesel'), precoToraPostaM3: valor('precoToraPostaM3'), descargaM3: valor('descargaM3'), outrosM3: valor('outrosM3'),
        fixosMes: { funcionarios: valor('funcionarios'), energia: valor('energia'), outros: valor('outrosFixos') }, volumeToraMes: valor('volumeToraMes'),
        rendSerrada: valor('rendSerrada'), rendCavaco: valor('rendCavaco'), rendPo: valor('rendPo'),
        precoCavacoM3: valor('precoCavacoM3'), precoPoM3: valor('precoPoM3'), margem: valor('margem')
    });
    const vol = valor('volumeTora');
    const et = id => r.etapas.find(e => e.id === id) || { total: 0, porM3: 0 };
    const fixosM3 = vol ? r.fixosRateados / vol : 0;
    const freteCli = valor('freteClienteM3');
    const nota = valor('notaPct');
    const final = p => (p ? (p + freteCli) * (1 + nota / 100) : 0);

    const nos = [
        { id: 'mato', icone: 'fa-tree', titulo: proprio ? 'Compra do mato' : 'Tora comprada', valor: proprio ? et('mato').porM3 : et('tora_posta').porM3,
          sub: proprio ? 'mato em pé' : 'posta na serraria', campos: proprio ? ['valorMatoTotal'] : ['precoToraPostaM3'] },
        ...(proprio ? [
            { id: 'corte', icone: 'fa-person-digging', titulo: 'Corte (empreiteiro)', valor: et('empreiteiro').porM3, sub: 'por m³', campos: ['empreiteiroM3'], extra: 'emp' },
            { id: 'transp', icone: 'fa-truck', titulo: 'Transporte', valor: et('transporte').porM3, sub: r.viagens ? `${r.viagens} viagem(ns) · ${nf(r.litrosCaminhao, 0)} L` : 'caminhão ida e volta', campos: ['distanciaKm', 'm3PorViagem', 'kmPorLitro', 'precoDiesel'] },
            { id: 'maq', icone: 'fa-tractor', titulo: 'Máquinas no mato', valor: et('maquinas').porM3, sub: 'diesel', campos: ['litrosMaquinasPorM3', 'precoDiesel'] }
        ] : []),
        { id: 'serraria', icone: 'fa-industry', titulo: 'Serraria', valor: et('descarga').porM3 + et('outros').porM3 + fixosM3, sub: 'descarga + fixos do mês', campos: ['descargaM3', 'funcionarios', 'energia', 'outrosFixos', 'volumeToraMes', 'outrosM3'] },
        { id: 'producao', icone: 'fa-layer-group', titulo: 'Produção', valor: null, sub: `${nf(valor('rendSerrada'), 0)}% serrada · ${nf(valor('rendCavaco'), 0)}% cavaco · ${nf(valor('rendPo'), 0)}% pó`, campos: ['rendSerrada', 'rendCavaco', 'rendPo'] }
    ];
    const aberto = st.aberto || '';
    const blocoNo = (n, i) => `
        ${i ? '<span class="cmad-seta" aria-hidden="true"></span>' : ''}
        <button type="button" class="cmad-no${aberto === n.id ? ' aberto' : ''}" data-cmad-no="${n.id}" aria-expanded="${aberto === n.id}">
          <i class="fa-solid ${n.icone}" aria-hidden="true"></i>
          <span class="cmad-no-tit">${esc(n.titulo)}</span>
          ${n.valor === null ? '' : `<strong>${rs(n.valor)}<small>/m³ tora</small></strong>`}
          <span class="cmad-no-sub">${esc(n.sub)}</span>
        </button>`;
    const noAberto = nos.find(n => n.id === aberto) || (aberto === 'venda' ? { id: 'venda', titulo: 'Venda e entrega ao cliente', campos: ['margem', 'precoCavacoM3', 'precoPoM3', 'freteClienteM3', 'notaPct'] } : null);
    const saida = (tipo, titulo, m3, custo, preco, extra = '') => `
        <div class="cmad-saida cmad-saida-${tipo}">
          <span class="cmad-no-tit">${titulo}</span>
          <small>${nf(m3)} m³ gerados</small>
          <div><small>Custo</small><b>${rs(custo)}/m³</b></div>
          <div><small>Preço mínimo c/ margem</small><b>${rs(preco)}/m³</b></div>
          ${freteCli || nota ? `<div class="cmad-cli"><small>Chega no cliente${freteCli ? ' (c/ frete' : ''}${nota ? `${freteCli ? ' e' : ' (c/'} nota` : ''})</small><b>${rs(final(preco))}/m³</b></div>` : ''}
          ${extra}
        </div>`;
    const comparaVenda = st.refs.precoMedioVenda && r.custoM3SerradaLiquido
        ? `<small class="${st.refs.precoMedioVenda >= r.custoM3SerradaLiquido ? 'cmad-pos' : 'cmad-neg'}">Você vende em média a ${rs(st.refs.precoMedioVenda)}/m³ (${st.refs.precoMedioVenda >= r.custoM3SerradaLiquido ? 'acima' : 'abaixo'} do custo)</small>` : '';
    const falta = [!vol && 'm³ de tora do lote', !valor('rendSerrada') && 'rendimento da madeira serrada (bloco Produção)', r.rendimentoTotal > 100 && 'rendimentos somam mais de 100%'].filter(Boolean);

    raiz.innerHTML = `
      <div class="cmad-topo">
        <div class="cmad-origem" role="radiogroup" aria-label="Origem da tora">
          <label class="${proprio ? 'ativo' : ''}"><input type="radio" name="cmadOrigem" value="PROPRIO"${proprio ? ' checked' : ''}> Mato próprio</label>
          <label class="${proprio ? '' : 'ativo'}"><input type="radio" name="cmadOrigem" value="TERCEIRO"${proprio ? '' : ' checked'}> Tora de terceiro (posta)</label>
        </div>
        <div class="cmad-lote">${campoHtml('volumeTora')}</div>
      </div>
      <p class="cmad-dica">Clique em cada etapa para preencher. Valores "do sistema" vêm dos seus lançamentos (90 dias).</p>
      ${falta.length ? `<p class="cmad-falta" role="status">Falta: ${esc(falta.join(' · '))}</p>` : ''}

      <div class="cmad-fluxograma" role="list">
        ${nos.map(blocoNo).join('')}
      </div>

      ${noAberto ? `
      <div class="cmad-editor" role="region" aria-label="${esc(noAberto.titulo)}">
        <div class="cmad-editor-tit"><b>${esc(noAberto.titulo)}</b><button type="button" class="cmad-fechar" data-cmad-no="${noAberto.id}" aria-label="Fechar">&times;</button></div>
        ${noAberto.extra === 'emp' && emp.length ? `<label class="cmad-emp">Pegar do cadastro de empreiteiros<select data-cmad-emp><option value="">Escolha…</option>${emp.map((e, i) => `<option value="${i}">${esc(e.rotulo)} — ${rs(e.valor)}/m³</option>`).join('')}</select></label>${st.refs.mediaEmpreiteiro ? `<small class="cmad-sis">Média paga nas entradas: ${rs(st.refs.mediaEmpreiteiro)}/m³</small>` : ''}` : ''}
        <div class="cmad-campos">${noAberto.campos.map(campoHtml).join('')}</div>
      </div>` : ''}

      <div class="cmad-total-linha">
        <div><small>Tora posta na serraria</small><b>${rs(r.custoToraPostaM3)}/m³</b></div>
        <div><small>Custo total por m³ de tora</small><b>${rs(r.custoTotalPorM3Tora)}/m³</b></div>
        <div><small>Custo do lote${vol ? ` (${nf(vol, 0)} m³)` : ''}</small><b>${rs(r.custoTotal)}</b></div>
      </div>

      <div class="cmad-saidas-tit"><span>Saídas da produção</span><button type="button" class="cmad-link" data-cmad-no="venda">Margem, preços de cavaco/pó e entrega ao cliente ✎</button></div>
      ${aberto === 'venda' ? '' : ''}
      <div class="cmad-saidas">
        ${saida('serrada', 'Madeira serrada', r.m3Serrada, r.custoM3SerradaLiquido, r.precoSugeridoSerrada, comparaVenda)}
        ${saida('cavaco', 'Cavaco', r.m3Cavaco, r.custoM3Produto, r.precoSugeridoPorVolume, valor('precoCavacoM3') ? `<small>Você vende a ${rs(valor('precoCavacoM3'))}/m³</small>` : '')}
        ${saida('po', 'Pó de serra', r.m3Po, r.custoM3Produto, r.precoSugeridoPorVolume, valor('precoPoM3') ? `<small>Você vende a ${rs(valor('precoPoM3'))}/m³</small>` : '')}
      </div>
      <p class="cmad-dica">Madeira serrada: custo já abatendo o que entra com cavaco e pó. Cavaco e pó: custo dividido por volume (preço mínimo para não ter prejuízo).</p>`;
}

function instalar() {
    const raiz = document.getElementById('cmadRaiz');
    if (!raiz || raiz.dataset.pronto) return;
    raiz.dataset.pronto = '1';
    // ao sair do campo, formata sem perder o foco do próximo campo
    let renderizando = false;
    raiz.addEventListener('focusout', e => {
        const el = e.target;
        if (renderizando || !el.matches?.('[data-cmad]')) return;
        const formatado = formatarCampo(el.dataset.cmad, el.value);
        el.value = formatado;
        st.valores[el.dataset.cmad] = formatado;
        salvar();
        setTimeout(() => {
            const ativo = document.activeElement?.dataset?.cmad;
            renderizando = true;
            render();
            renderizando = false;
            if (ativo) { const alvo = document.querySelector(`[data-cmad="${ativo}"]`); alvo?.focus(); alvo?.select?.(); }
        }, 0);
    });
    raiz.addEventListener('click', e => {
        const no = e.target.closest('[data-cmad-no]');
        if (!no) return;
        st.aberto = st.aberto === no.dataset.cmadNo ? '' : no.dataset.cmadNo;
        render();
        if (st.aberto) document.querySelector('.cmad-editor input')?.focus();
    });
    raiz.addEventListener('change', e => {
        if (e.target.matches('[data-cmad]')) return; // tratado no focusout
        if (e.target.name === 'cmadOrigem') { st.origem = e.target.value; salvar(); render(); return; }
        if (e.target.matches('[data-cmad-emp]')) {
            const it = (st.refs.empreiteiros || [])[Number(e.target.value)];
            if (it) { st.valores.empreiteiroM3 = rs(it.valor); salvar(); render(); }
            return;
        }
        if (e.target.matches('[data-cmad]')) { st.valores[e.target.dataset.cmad] = formatarCampo(e.target.dataset.cmad, e.target.value); salvar(); render(); }
    });
    render();
    lerNuvem().then(mudou => { if (mudou) render(); });
    carregarSugestoes().catch(() => { /* sem permissão: segue só com o digitado */ }).finally(render);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
document.addEventListener('app:section-change', instalar);
