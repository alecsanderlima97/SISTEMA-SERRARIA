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
const salvar = () => { try { localStorage.setItem(KEY, JSON.stringify({ origem: st.origem, valores: st.valores })); } catch (_) { /* ok */ } };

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

function render() {
    const raiz = document.getElementById('cmadRaiz');
    if (!raiz) return;
    const proprio = st.origem === 'PROPRIO';
    const campo = ([id, rot, grupo, dica]) => {
        if ((grupo === 'proprio' && !proprio) || (grupo === 'terceiro' && proprio)) return '';
        const sug = st.sugestoes[id];
        const v = st.valores[id] ?? '';
        return `<label>${esc(rot)}<input data-cmad="${id}" inputmode="decimal" value="${esc(formatarCampo(id, v))}" placeholder="${sug ? mostrarSugestao(id, sug) + ' (do sistema)' : esc(dica || (TIPO[id] === 'moeda' ? 'R$ 0,00' : TIPO[id] === 'pct' ? '0,00%' : ''))}">${sug && String(v).trim() === '' ? '<small class="cmad-sis">usando valor do sistema</small>' : ''}</label>`;
    };
    const grupo = (g, tit) => `<fieldset class="cmad-grupo"><legend>${tit}</legend><div class="cmad-campos">${CAMPOS.filter(c => c[2] === g).map(campo).join('')}</div></fieldset>`;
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
    const falta = [];
    if (!vol) falta.push('m³ de tora do lote');
    if (!valor('rendSerrada')) falta.push('rendimento em madeira serrada');
    if (r.rendimentoTotal > 100) falta.push('rendimentos somam mais de 100%');

    const passos = [...r.etapas.map(e => ({ t: e.rotulo, v: e.total, m: e.porM3 })), { t: 'Custos fixos do mês (parte deste lote)', v: r.fixosRateados, m: vol ? r.fixosRateados / vol : 0 }];
    raiz.innerHTML = `
      <p class="cmad-dica">Preencha com os seus números. Onde aparece <b>"do sistema"</b>, o valor veio dos seus lançamentos (média dos últimos 90 dias) e é usado se você deixar o campo em branco.</p>
      <div class="cmad-origem" role="radiogroup" aria-label="Origem da tora">
        <label><input type="radio" name="cmadOrigem" value="PROPRIO"${proprio ? ' checked' : ''}> Mato próprio (compramos o mato; empreiteiro corta e nosso caminhão busca)</label>
        <label><input type="radio" name="cmadOrigem" value="TERCEIRO"${proprio ? '' : ' checked'}> Empreiteiro com mato dele (entrega a tora na serraria)</label>
      </div>
      ${proprio && emp.length ? `<label class="cmad-emp">Pegar valor do cadastro de empreiteiros<select data-cmad-emp><option value="">Escolha…</option>${emp.map((e, i) => `<option value="${i}">${esc(e.rotulo)} — ${rs(e.valor)}/m³</option>`).join('')}</select></label>` : ''}
      ${st.refs.mediaEmpreiteiro ? `<p class="cmad-dica">Média paga ao empreiteiro nas entradas (90 dias, do sistema): <b>${rs(st.refs.mediaEmpreiteiro)}/m³</b>.</p>` : ''}
      ${grupo('base', 'Lote de tora')}
      ${proprio ? grupo('proprio', 'Mato próprio: compra, empreiteiro, transporte e máquinas') : grupo('terceiro', 'Tora comprada posta na serraria')}
      ${grupo('fixo', 'Custos fixos da serraria (mês)')}
      ${grupo('rend', 'Rendimento, subprodutos e margem')}

      <h3 class="cmad-tit">Fluxo do custo${vol ? ` · ${nf(vol)} m³ de tora` : ''}</h3>
      ${falta.length ? `<p class="cmad-falta" role="status">Para o resultado completo falta: ${esc(falta.join(', '))}.</p>` : ''}
      <ol class="cmad-fluxo">
        ${passos.map(p => `<li><span>${esc(p.t)}</span><b>${rs(p.v)}</b><small>${rs(p.m)}/m³ tora</small></li>`).join('')}
        <li class="cmad-sub"><span>Tora posta na serraria</span><b>${rs(r.custoToraPosta)}</b><small>${rs(r.custoToraPostaM3)}/m³</small></li>
        <li class="cmad-total"><span>Custo total do lote (com fixos)</span><b>${rs(r.custoTotal)}</b><small>${rs(r.custoTotalPorM3Tora)}/m³ tora</small></li>
      </ol>
      ${r.viagens ? `<p class="cmad-dica">${r.viagens} viagem(ns) · ${nf(r.litrosCaminhao, 0)} L de diesel no caminhão.</p>` : ''}

      <div class="cmad-result">
        <div><small>Madeira serrada gerada</small><strong>${nf(r.m3Serrada)} m³</strong><small>cavaco ${nf(r.m3Cavaco)} m³ · pó ${nf(r.m3Po)} m³</small></div>
        <div><small>Receita de cavaco + pó</small><strong>${rs(r.receitaSub)}</strong></div>
        <div class="cmad-destaque"><small>Custo do m³ serrado (abatendo cavaco e pó)</small><strong>${rs(r.custoM3SerradaLiquido)}</strong><small>Preço com margem: <b>${rs(r.precoSugeridoSerrada)}</b></small></div>
        <div><small>Custo por m³ de qualquer produto (rateio por volume)</small><strong>${rs(r.custoM3Produto)}</strong><small>Preço com margem: <b>${rs(r.precoSugeridoPorVolume)}</b> · mínimo p/ cavaco e pó</small></div>
        ${st.refs.precoMedioVenda ? `<div><small>Seu preço médio de venda (90 dias, do sistema)</small><strong>${rs(st.refs.precoMedioVenda)}</strong><small>${r.custoM3SerradaLiquido ? (st.refs.precoMedioVenda >= r.custoM3SerradaLiquido ? `${rs(st.refs.precoMedioVenda - r.custoM3SerradaLiquido)}/m³ acima do custo` : `<span class="cmad-neg">${rs(r.custoM3SerradaLiquido - st.refs.precoMedioVenda)}/m³ abaixo do custo</span>`) : ''}</small></div>` : ''}
      </div>
      <p class="cmad-dica">A conta é uma estimativa com os números informados; não inclui impostos/% da nota nem frete de entrega ao cliente.</p>`;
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
    carregarSugestoes().catch(() => { /* sem permissão: segue só com o digitado */ }).finally(render);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
document.addEventListener('app:section-change', instalar);
