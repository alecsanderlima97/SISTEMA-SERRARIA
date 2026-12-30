// Fechamento do mato (Fase 3): producao, venda e lucro estimados por mato, com visao mensal.
// So le dados (cargas, Controle de Producao, romaneios, Fluxo de custo). Nao grava nada.
import { custoRealMato } from './mato-custo-core.mjs?v=3';
import { normMato, diasDeProducao, producaoPorMato, precoMedioVenda, fechamentoMato } from './mato-fechamento-core.mjs?v=1';
import { hojeISO } from './data-local.js?v=1';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtN = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtR = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = d => (d ? new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR') : '-');
const mesBR = m => { const [a, b] = m.split('-'); return `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(b) - 1]}/${a}`; };
const FATOR_HA = { hectares: 1, alqueire_paulista: 2.42, alqueire_mineiro: 4.84, m2: 0.0001, km2: 100 };
const alqueiresDo = m => { const f = FATOR_HA[m.areaUnidade]; return f && Number(m.areaValor) ? Number(m.areaValor) * f / 2.42 : null; };

const st = { dados: null, matoId: '', erroProducao: '' };

// Fluxo de custo: usa o mais recente entre a nuvem (configuracoes_sistema/custo_madeira) e este computador.
async function lerCfgCusto() {
    let local = {};
    try { local = JSON.parse(localStorage.getItem('orquestra_custo_madeira_v1') || '{}'); } catch (_) { /* ok */ }
    try {
        const nuvem = await window.FS?.getDoc?.('configuracoes_sistema', 'custo_madeira');
        if (nuvem?.valores && String(nuvem.atualizadoEm || '') > String(local.atualizadoEm || '')) return nuvem;
    } catch (_) { /* sem acesso */ }
    return local;
}

function cfgCusto() {
    try {
        const v = st.cfgBruta?.valores || {};
        const num = x => (typeof x === 'number' ? x : window.numeroBR ? window.numeroBR(x) : Number(String(x || '').replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'))) || 0;
        return Object.fromEntries(['rendCavaco', 'rendPo', 'precoCavacoM3', 'precoPoM3', 'funcionarios', 'energia', 'outrosFixos', 'volumeToraMes'].map(k => [k, num(v[k])]));
    } catch (_) { return {}; }
}

async function carregar() {
    const FS = window.FS;
    const entradas = await FS.getCollection('entradas');
    let relatorios = [], romaneios = [];
    st.erroProducao = '';
    try { romaneios = await FS.getCollection('romaneios'); } catch (_) { st.erroProducao = 'Sem acesso aos romaneios: o preço de venda não pode ser calculado com este usuário. '; }
    try { relatorios = await FS.getCollection('patio_relatorios'); } catch (_) { st.erroProducao += 'Sem acesso ao Controle de Produção: a produção não pode ser calculada com este usuário.'; }
    st.cfgBruta = await lerCfgCusto();
    return { entradas, relatorios, romaneios };
}

function calcularTudo() {
    const matos = (window.obterMapaMatos?.() || []);
    const { entradas, relatorios, romaneios } = st.dados;
    const pertence = (e, m) => (e.mapaMatoId && m.id ? String(e.mapaMatoId) === String(m.id) : normMato(e.mato || e.mapaMatoNome) === normMato(m.nome));
    // usa o nome do mato cadastrado para cargas ligadas por id
    const entradasNorm = entradas.map(e => { const m = matos.find(x => e.mapaMatoId && String(x.id) === String(e.mapaMatoId)); return m ? { ...e, mato: m.nome } : e; });
    const { porMato, semDestino } = producaoPorMato({ entradas: entradasNorm, dias: diasDeProducao(relatorios, romaneios) });
    const precoGeral = precoMedioVenda(romaneios);
    const cfg = cfgCusto();
    const hoje = hojeISO();
    const linhas = matos.map(m => {
        const cargas = entradas.filter(e => pertence(e, m));
        const datas = cargas.map(e => e.data).filter(Boolean).sort();
        const inicio = datas[0] || '';
        const fimCargas = datas[datas.length - 1] || '';
        const finalizado = /FINALIZ/i.test(String(m.status || ''));
        // vendas do periodo do mato: da 1a carga ate 30 dias depois da ultima (ou hoje, se ainda em corte)
        const fimVenda = finalizado && fimCargas ? new Date(new Date(`${fimCargas}T12:00:00`).getTime() + 30 * 86400000).toISOString().slice(0, 10) : hoje;
        const precoPeriodo = inicio ? precoMedioVenda(romaneios, inicio, fimVenda) : { precoM3: null };
        const preco = precoPeriodo.precoM3 ? precoPeriodo : precoGeral;
        const prod = porMato.get(normMato(m.nome)) || { direto: 0, rateado: 0, porMes: new Map() };
        const custo = custoRealMato({ mato: m, entradas: cargas });
        const f = fechamentoMato({ custo, toraM3: custo.volume, serradaM3: prod.direto + prod.rateado, precoM3: preco.precoM3, cfg, alqueires: alqueiresDo(m), finalizado });
        return { m, custo, prod, f, inicio, fimCargas, finalizado, preco, precoDoPeriodo: Boolean(precoPeriodo.precoM3) };
    }).filter(l => l.custo.cargas || l.custo.compra);
    return { linhas, semDestino, cfg };
}

function painelMato(l, cfg) {
    const { m, custo, prod, f } = l;
    const meses = [...prod.porMes.entries()].sort(([a], [b]) => a.localeCompare(b));
    const fixosM3 = f.fixosM3;
    const varM3 = custo.volume > 0 ? (custo.total - custo.compra) / custo.volume : 0;
    const compraM3 = custo.volumeEstimado > 0 ? custo.compra / custo.volumeEstimado : (custo.volume > 0 ? custo.compra / custo.volume : 0);
    const kpi = (rot, val, sub = '', cls = '') => `<div class="${cls}"><span>${rot}</span><b>${val}</b><small>${sub}</small></div>`;
    return `
      <h3 class="mf-titulo">${esc(m.nome)} <small>${l.finalizado ? 'Mato finalizado — fechamento' : 'Mato em andamento — parcial'} · ${l.inicio ? `${dataBR(l.inicio)} a ${dataBR(l.fimCargas)}` : 'sem cargas'}</small></h3>
      <div class="rm-kpis">
        ${kpi('Tora extraída', `${fmtN(f.toraM3)} m³`, `${custo.cargas} carga(s)${f.toraPorAlqueire !== null ? ` · ${fmtN(f.toraPorAlqueire)} m³/alqueire` : ''}`)}
        ${kpi('Madeira serrada (estimada)', `${fmtN(f.serradaM3)} m³`, `${fmtN(prod.direto)} direto + ${fmtN(prod.rateado)} rateado${f.aproveitamento !== null ? ` · ${fmtN(f.aproveitamento, 1)}% aproveitamento` : ''}`)}
        ${kpi('Receita estimada', fmtR(f.receita), f.precoM3 ? `serrada a ${fmtR(f.precoM3)}/m³ ${l.precoDoPeriodo ? '(média do período)' : '(média geral)'}` : 'sem preço de venda')}
        ${kpi('Custo total', fmtR(f.custoTotal), `inclui ${fmtR(f.fixos)} de fixos rateados`)}
        ${kpi(l.finalizado ? 'Lucro do mato' : 'Lucro até agora', fmtR(f.lucro), f.margem !== null ? `${fmtN(f.margem, 1)}% de margem${f.lucroPorAlqueire !== null ? ` · ${fmtR(f.lucroPorAlqueire)}/alqueire` : ''}` : '', f.lucro >= 0 ? 'destaque' : 'mf-negativo')}
      </div>
      <div class="rm-tabela-wrap"><table class="rm-tabela">
        <thead><tr><th>Resultado</th><th class="num">Valor</th><th class="num">Por m³ de tora</th><th>Origem</th></tr></thead>
        <tbody>
          <tr><td>Madeira serrada</td><td class="num">${fmtR(f.receitaSerrada)}</td><td class="num">${f.toraM3 ? fmtR(f.receitaSerrada / f.toraM3) : '—'}</td><td><small>${fmtN(f.serradaM3)} m³ × preço médio dos romaneios</small></td></tr>
          <tr><td>Cavaco</td><td class="num">${fmtR(f.receitaCavaco)}</td><td class="num">${f.toraM3 ? fmtR(f.receitaCavaco / f.toraM3) : '—'}</td><td><small>${fmtN(f.cavacoM3)} m³ (${fmtN(cfg.rendCavaco || 0)}% da tora)</small></td></tr>
          <tr><td>Pó de serra</td><td class="num">${fmtR(f.receitaPo)}</td><td class="num">${f.toraM3 ? fmtR(f.receitaPo / f.toraM3) : '—'}</td><td><small>${fmtN(f.poM3)} m³ (${fmtN(cfg.rendPo || 0)}% da tora)</small></td></tr>
          <tr><td>(−) Compra do mato</td><td class="num">${fmtR(-f.compraApropriada)}</td><td class="num">${f.toraM3 ? fmtR(-f.compraApropriada / f.toraM3) : '—'}</td><td><small>${f.compraApropriada < custo.compra ? `parte já extraída: ${fmtN(custo.pctExtraido || 0)}% de ${fmtR(custo.compra)}` : 'valor do contrato'}</small></td></tr>
          <tr><td>(−) Empreiteiro, frete e descarga</td><td class="num">${fmtR(-(custo.total - custo.compra))}</td><td class="num">${f.toraM3 ? fmtR(-(custo.total - custo.compra) / f.toraM3) : '—'}</td><td><small>cargas conferidas</small></td></tr>
          <tr><td>(−) Fixos da serraria</td><td class="num">${fmtR(-f.fixos)}</td><td class="num">${fmtR(-fixosM3)}</td><td><small>fixos do mês ÷ m³ serrados no mês</small></td></tr>
        </tbody>
        <tfoot><tr><td><b>Lucro estimado</b></td><td class="num"><b>${fmtR(f.lucro)}</b></td><td class="num"><b>${f.lucroM3Tora !== null ? fmtR(f.lucroM3Tora) : '—'}</b></td><td></td></tr></tfoot>
      </table></div>
      ${meses.length ? `<h4 class="mf-sub">Mês a mês</h4>
      <div class="rm-tabela-wrap"><table class="rm-tabela">
        <thead><tr><th>Mês</th><th class="num">Tora (m³)</th><th class="num">Serrada (m³)</th><th class="num">Receita estimada</th><th class="num">Custo estimado</th><th class="num">Lucro estimado</th></tr></thead>
        <tbody>${meses.map(([mes, v]) => {
            const serr = v.direto + v.rateado;
            const rec = (f.precoM3 ? serr * f.precoM3 : 0) + v.tora * ((cfg.rendCavaco || 0) / 100 * (cfg.precoCavacoM3 || 0) + (cfg.rendPo || 0) / 100 * (cfg.precoPoM3 || 0));
            const cst = v.tora * (compraM3 + varM3 + fixosM3);
            return `<tr><td>${mesBR(mes)}</td><td class="num">${fmtN(v.tora)}</td><td class="num">${fmtN(serr)}</td><td class="num">${fmtR(rec)}</td><td class="num">${fmtR(cst)}</td><td class="num ${rec - cst < 0 ? 'mf-neg' : ''}">${fmtR(rec - cst)}</td></tr>`;
        }).join('')}</tbody>
      </table></div>
      <p class="rm-nota">No mês a mês, a compra do mato é diluída pelo volume estimado (${custo.volumeEstimado ? `${fmtN(custo.volumeEstimado)} m³` : 'não informado: usa o extraído'}); empreiteiro, frete e descarga pela média por m³ do mato.</p>` : ''}
      ${f.faltando.length || custo.faltando.length ? `<p class="rm-aviso">Para ficar mais preciso, falta: ${esc([...custo.faltando, ...f.faltando].join('; '))}.</p>` : ''}`;
}

function render() {
    const corpo = document.getElementById('mfCorpo');
    if (!corpo || !st.dados) return;
    const { linhas, semDestino, cfg } = calcularTudo();
    if (!linhas.length) { corpo.innerHTML = '<p class="rm-vazio">Nenhum mato com cargas ou contrato ainda.</p>'; return; }
    if (!linhas.some(l => l.m.id === st.matoId)) st.matoId = linhas[0].m.id;
    const sel = document.getElementById('mfMato');
    if (sel) sel.innerHTML = linhas.map(l => `<option value="${esc(l.m.id)}" ${l.m.id === st.matoId ? 'selected' : ''}>${esc(l.m.nome)}</option>`).join('');
    const atual = linhas.find(l => l.m.id === st.matoId);
    corpo.innerHTML = `
      ${st.erroProducao ? `<p class="rm-aviso">${esc(st.erroProducao)}</p>` : ''}
      ${painelMato(atual, cfg)}
      <h4 class="mf-sub">Todos os matos</h4>
      <div class="rm-tabela-wrap"><table class="rm-tabela">
        <thead><tr><th>Mato</th><th class="num">Tora</th><th class="num">Serrada</th><th class="num">Aproveit.</th><th class="num">m³/alqueire</th><th class="num">Receita</th><th class="num">Custo</th><th class="num">Lucro</th><th class="num">Lucro/m³ tora</th></tr></thead>
        <tbody>${linhas.sort((a, b) => (b.f.lucroM3Tora ?? -1e9) - (a.f.lucroM3Tora ?? -1e9)).map(l => `<tr class="${l.m.id === st.matoId ? 'melhor' : ''}" data-mf-mato="${esc(l.m.id)}" style="cursor:pointer">
          <td><b>${esc(l.m.nome)}</b><small>${l.finalizado ? 'finalizado' : 'em andamento'}</small></td>
          <td class="num">${fmtN(l.f.toraM3)}</td><td class="num">${fmtN(l.f.serradaM3)}</td>
          <td class="num">${l.f.aproveitamento !== null ? `${fmtN(l.f.aproveitamento, 1)}%` : '—'}</td>
          <td class="num">${l.f.toraPorAlqueire !== null ? fmtN(l.f.toraPorAlqueire) : '—'}</td>
          <td class="num">${fmtR(l.f.receita)}</td><td class="num">${fmtR(l.f.custoTotal)}</td>
          <td class="num ${l.f.lucro < 0 ? 'mf-neg' : ''}"><b>${fmtR(l.f.lucro)}</b></td>
          <td class="num">${l.f.lucroM3Tora !== null ? fmtR(l.f.lucroM3Tora) : '—'}</td></tr>`).join('')}</tbody>
      </table></div>
      ${semDestino > 0 ? `<p class="rm-aviso">${fmtN(semDestino)} m³ produzidos em meses sem tora registrada ficaram sem mato.</p>` : ''}
      <p class="rm-nota">Estimativa: a tora dos matos se mistura no pátio. A produção vai direto para o mato nos dias com <b>Mato da tora serrada</b> informado; nos outros dias é rateada pela tora recebida de cada mato no mês. Preço de venda = média real dos romaneios. Cavaco, pó e fixos vêm do <b>Fluxo de custo</b>. O lucro só é definitivo quando o mato é finalizado e a tora já foi serrada e vendida.</p>`;
}

function garantirModal() {
    let m = document.getElementById('modalFechamentoMato');
    if (m) return m;
    m = document.createElement('div');
    m.id = 'modalFechamentoMato';
    m.className = 'rm-overlay';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.setAttribute('aria-labelledby', 'mfTituloModal');
    m.innerHTML = `<div class="rm-janela">
      <header class="rm-topo">
        <div><h2 id="mfTituloModal"><i class="fa-solid fa-scale-balanced" aria-hidden="true"></i> Fechamento do mato</h2><p>Quanto cada mato rendeu: tora, madeira serrada, venda, custo e lucro.</p></div>
        <button type="button" class="rm-fechar" aria-label="Fechar" data-mf-fechar>×</button>
      </header>
      <div class="rm-filtros">
        <label>Mato <select id="mfMato"></select></label>
        <button type="button" class="btn-secondary" data-mf-imprimir><i class="fa-solid fa-print" aria-hidden="true"></i> Imprimir</button>
      </div>
      <div id="mfCorpo" class="rm-corpo"><p class="rm-vazio">Carregando…</p></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => {
        if (e.target === m || e.target.closest('[data-mf-fechar]')) window.fecharFechamentoMato();
        if (e.target.closest('[data-mf-imprimir]')) window.print();
        const linha = e.target.closest('[data-mf-mato]');
        if (linha) { st.matoId = linha.dataset.mfMato; render(); document.getElementById('mfCorpo')?.scrollTo({ top: 0, behavior: 'smooth' }); }
    });
    m.addEventListener('change', e => { if (e.target.id === 'mfMato') { st.matoId = e.target.value; render(); } });
    m.addEventListener('keydown', e => { if (e.key === 'Escape') window.fecharFechamentoMato(); });
    return m;
}

window.abrirFechamentoMato = async function(id = '') {
    if (id) st.matoId = id;
    const m = garantirModal();
    m.style.display = 'grid';
    document.body.classList.add('modal-open');
    m.querySelector('.rm-fechar')?.focus();
    try {
        st.dados = await carregar();
        render();
    } catch (error) {
        console.error('Fechamento do mato', error);
        document.getElementById('mfCorpo').innerHTML = '<p class="rm-vazio">Não foi possível carregar as cargas. Verifique a conexão.</p>';
    }
};
window.fecharFechamentoMato = function() {
    const m = document.getElementById('modalFechamentoMato');
    if (m) m.style.display = 'none';
    document.body.classList.remove('modal-open');
};
