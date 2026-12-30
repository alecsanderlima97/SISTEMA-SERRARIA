// Radar de Clientes > aba "Preços de mercado".
// Só dados reais: (1) o que já está lançado no sistema (romaneios, vendas de cavaco/pó, entradas de tora)
// e (2) cotações que o usuário registra (o que ouviu de cliente, fornecedor, concorrente ou viu em anúncio).
// Nada é estimado ou inventado: sem dado, a tela mostra "sem lançamentos".
// Cotações ficam em prospeccao/preco_* (tipoRegistro: 'cotacao_preco'), fora da Central de leads.
import { hojeISO } from './data-local.js?v=1';

const fmtR = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const fmtN = (v, d = 2) => Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toUpperCase();
const DIA = 86400000;

export const PRODUTOS_MERCADO = [
    { id: 'MATO_EM_PE', nome: 'Mato de eucalipto (em pé)', unidades: ['m³', 'st', 'ha', 'árvore'] },
    { id: 'TORA', nome: 'Tora de eucalipto', unidades: ['m³', 'st', 't'] },
    { id: 'SERRADA_1', nome: 'Madeira serrada 1ª classe', unidades: ['m³'] },
    { id: 'SERRADA_2', nome: 'Madeira serrada 2ª classe', unidades: ['m³'] },
    { id: 'SERRADA_3', nome: 'Madeira serrada 3ª classe', unidades: ['m³'] },
    { id: 'CAVACO', nome: 'Cavaco', unidades: ['m³', 't', 'st'] },
    { id: 'PO_SERRA', nome: 'Pó de serra', unidades: ['m³', 't', 'saco'] },
    { id: 'OUTRO', nome: 'Outro', unidades: ['m³', 't', 'un'] }
];
const FONTES = ['Cliente', 'Fornecedor', 'Concorrente', 'Anúncio (internet)', 'Corretor / intermediário', 'Outro'];
const nomeProduto = id => PRODUTOS_MERCADO.find(p => p.id === id)?.nome || id;

const st = { extras: null, cotacoes: [], periodo: 180, produto: 'TODOS', carregando: false, aviso: '' };

function dataDe(s) {
    const d = new Date(String(s || '').length === 10 ? `${s}T12:00:00` : s);
    return Number.isNaN(d.getTime()) ? null : d;
}
function estat(lista) {
    // lista: [{ preco, peso }] — média ponderada pelo volume quando houver
    const validos = lista.filter(x => Number(x.preco) > 0);
    if (!validos.length) return null;
    const peso = validos.reduce((t, x) => t + (Number(x.peso) || 1), 0);
    return {
        n: validos.length,
        media: validos.reduce((t, x) => t + x.preco * (Number(x.peso) || 1), 0) / peso,
        min: Math.min(...validos.map(x => x.preco)),
        max: Math.max(...validos.map(x => x.preco)),
        ultima: validos.reduce((u, x) => (!u || x.d > u.d ? x : u), null)
    };
}

async function carregarExtras() {
    const FS = window.FS;
    const [vendasSub, entradas, cotacoes] = await Promise.all([
        FS.getCollection('vendas_subprodutos').catch(() => null),
        FS.getCollection('entradas').catch(() => null),
        FS.getCollection('prospeccao').catch(() => [])
    ]);
    st.extras = { vendasSub, entradas };
    st.cotacoes = (cotacoes || []).filter(x => x.tipoRegistro === 'cotacao_preco');
}

// ---- dados do próprio sistema ----
function dadosProprios(radarDados) {
    const desde = Date.now() - st.periodo * DIA;
    const linhas = [];
    // madeira serrada por classe (romaneios)
    const porClasse = new Map();
    (radarDados?.romaneios || []).forEach(r => {
        if (String(r.status || '').toLowerCase() === 'cancelado') return;
        const d = dataDe(r.logistica?.dataCarregamento || r.logistica?.dataDescarregamento || r.dataCriacao || r.data);
        if (!d || d.getTime() < desde) return;
        (r.pacotes || []).forEach(p => {
            const vol = Number(p.m3VendaTotal || p.m3VendaExato || 0);
            const preco = Number(p.precoM3 || 0);
            if (!(vol > 0 && preco > 0)) return;
            const q = norm(p.qualidade);
            const id = /^1|PRIMEIRA/.test(q) ? 'SERRADA_1' : /^2|SEGUNDA/.test(q) ? 'SERRADA_2' : /^3|TERCEIRA/.test(q) ? 'SERRADA_3' : 'SERRADA_1';
            if (!porClasse.has(id)) porClasse.set(id, []);
            porClasse.get(id).push({ preco, peso: vol, d });
        });
    });
    porClasse.forEach((lista, id) => linhas.push({ produto: id, origem: 'Suas vendas (romaneios)', unidade: 'm³', s: estat(lista) }));

    // cavaco e pó (vendas de subprodutos)
    if (st.extras?.vendasSub) {
        const grupos = new Map();
        st.extras.vendasSub.forEach(v => {
            const d = dataDe(v.data || v.criadoEm);
            if (!d || d.getTime() < desde) return;
            const t = norm(v.tipo);
            const id = /CAVACO/.test(t) ? 'CAVACO' : /PO|SERRAGEM/.test(t) ? 'PO_SERRA' : null;
            if (!id) return;
            const un = String(v.unidade || 'm³');
            const k = `${id}|${un}`;
            if (!grupos.has(k)) grupos.set(k, { id, un, lista: [] });
            grupos.get(k).lista.push({ preco: Number(v.valorUnitario || 0), peso: Number(v.quantidade || 0), d });
        });
        grupos.forEach(g => linhas.push({ produto: g.id, origem: 'Suas vendas (subprodutos)', unidade: g.un, s: estat(g.lista) }));
    }

    // o que você paga ao empreiteiro por m³ de tora (entradas) — é o valor de extração/compra lançado, não preço do mato em pé
    if (st.extras?.entradas) {
        const lista = st.extras.entradas.map(e => ({ preco: Number(e.valorMetroEmpreiteiro || 0), peso: Number(e.volume || 0), d: dataDe(e.data) }))
            .filter(x => x.d && x.d.getTime() >= desde);
        const s = estat(lista);
        if (s) linhas.push({ produto: 'TORA', origem: 'Você pagou ao empreiteiro (entradas)', unidade: 'm³', s });
    }
    return linhas.filter(l => l.s);
}

function dadosCotacoes() {
    const desde = Date.now() - st.periodo * DIA;
    const grupos = new Map();
    st.cotacoes.forEach(c => {
        const d = dataDe(c.data);
        if (!d || d.getTime() < desde) return;
        const k = `${c.produto}|${c.unidade}`;
        if (!grupos.has(k)) grupos.set(k, { produto: c.produto, unidade: c.unidade, lista: [] });
        grupos.get(k).lista.push({ preco: Number(c.valor || 0), peso: 1, d });
    });
    return [...grupos.values()].map(g => ({ produto: g.produto, origem: 'Cotações registradas', unidade: g.unidade, s: estat(g.lista) })).filter(l => l.s);
}

export function renderPrecosMercado(el, radarDados) {
    if (!st.extras && !st.carregando) {
        st.carregando = true;
        el.innerHTML = '<p class="radar-vazio">Carregando preços…</p>';
        carregarExtras().catch(() => { st.extras = { vendasSub: null, entradas: null }; }).finally(() => { st.carregando = false; renderPrecosMercado(el, radarDados); });
        return;
    }
    if (st.carregando) return;
    const filtro = l => st.produto === 'TODOS' || l.produto === st.produto;
    const linhas = [...dadosProprios(radarDados), ...dadosCotacoes()].filter(filtro)
        .sort((a, b) => PRODUTOS_MERCADO.findIndex(p => p.id === a.produto) - PRODUTOS_MERCADO.findIndex(p => p.id === b.produto) || a.origem.localeCompare(b.origem));
    const desde = Date.now() - st.periodo * DIA;
    const cotacoesLista = st.cotacoes.filter(c => (dataDe(c.data)?.getTime() || 0) >= desde && (st.produto === 'TODOS' || c.produto === st.produto))
        .sort((a, b) => String(b.data).localeCompare(String(a.data)));
    const semPermissao = [!st.extras?.vendasSub && 'vendas de cavaco/pó', !st.extras?.entradas && 'entradas de tora'].filter(Boolean);
    const hoje = hojeISO();

    el.innerHTML = `
      <div class="pm-filtros">
        <label>Produto <select id="pmProduto">${['TODOS', ...PRODUTOS_MERCADO.map(p => p.id)].map(id => `<option value="${id}"${st.produto === id ? ' selected' : ''}>${id === 'TODOS' ? 'Todos' : esc(nomeProduto(id))}</option>`).join('')}</select></label>
        <label>Período <select id="pmPeriodo">${[[30, '30 dias'], [90, '90 dias'], [180, '6 meses'], [365, '12 meses'], [730, '24 meses']].map(([v, t]) => `<option value="${v}"${st.periodo === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
      </div>
      <p class="radar-dica">Só aparecem preços reais: o que está lançado no sistema e as cotações que você registrar abaixo. Média ponderada pelo volume quando houver. Sem lançamento, o produto não aparece.</p>
      ${semPermissao.length ? `<p class="radar-dica">Sem acesso a: ${esc(semPermissao.join(', '))} (permissão do usuário).</p>` : ''}
      <div class="radar-tabela-wrap"><table class="radar-tabela pm-tabela">
        <thead><tr><th>Produto</th><th>Origem do preço</th><th>Unid.</th><th>Lançamentos</th><th>Média</th><th>Menor</th><th>Maior</th><th>Último</th></tr></thead>
        <tbody>${linhas.map(l => `<tr>
          <td><b>${esc(nomeProduto(l.produto))}</b></td>
          <td>${esc(l.origem)}</td>
          <td>${esc(l.unidade)}</td>
          <td class="num">${l.s.n}</td>
          <td class="num"><b>${fmtR(l.s.media)}</b></td>
          <td class="num">${fmtR(l.s.min)}</td>
          <td class="num">${fmtR(l.s.max)}</td>
          <td class="num">${fmtR(l.s.ultima.preco)}<small>${l.s.ultima.d.toLocaleDateString('pt-BR')}</small></td></tr>`).join('')
          || '<tr><td colspan="8" class="radar-vazio">Sem lançamentos neste período.</td></tr>'}</tbody>
      </table></div>

      <h3 class="pm-tit">Registrar cotação</h3>
      <form id="pmForm" class="pm-form" novalidate>
        <label>Produto<select name="produto" required>${PRODUTOS_MERCADO.map(p => `<option value="${p.id}">${esc(p.nome)}</option>`).join('')}</select></label>
        <label>Valor (R$)<input name="valor" data-mascara="moeda" inputmode="decimal" placeholder="R$ 0,00" required></label>
        <label>Unidade<select name="unidade"></select></label>
        <label>Data<input type="date" name="data" value="${hoje}" max="${hoje}" required></label>
        <label>Cidade / UF<input name="cidade" placeholder="Ex.: ITAPEVA/SP" class="text-uppercase-input"></label>
        <label>Fonte<select name="fonte">${FONTES.map(f => `<option>${esc(f)}</option>`).join('')}</select></label>
        <label class="pm-obs">Observação<input name="obs" placeholder="Ex.: mato com 7 anos, retirada por conta do comprador" class="text-uppercase-input"></label>
        <button type="submit" class="btn-primary"><i class="fa-solid fa-plus" aria-hidden="true"></i> Salvar cotação</button>
        <p id="pmAviso" class="pm-aviso" role="status">${esc(st.aviso)}</p>
      </form>

      <h3 class="pm-tit">Cotações registradas (${cotacoesLista.length})</h3>
      <div class="radar-tabela-wrap"><table class="radar-tabela">
        <thead><tr><th>Data</th><th>Produto</th><th>Valor</th><th>Cidade</th><th>Fonte</th><th>Obs.</th><th></th></tr></thead>
        <tbody>${cotacoesLista.map(c => `<tr>
          <td>${dataDe(c.data)?.toLocaleDateString('pt-BR') || '—'}</td>
          <td>${esc(nomeProduto(c.produto))}</td>
          <td class="num">${fmtR(c.valor)} / ${esc(c.unidade)}</td>
          <td>${esc(c.cidade || '—')}</td>
          <td>${esc(c.fonte || '—')}</td>
          <td>${esc(c.obs || '')}</td>
          <td><button type="button" class="btn-icon" data-pm-excluir="${esc(c.id)}" aria-label="Excluir cotação" title="Excluir cotação"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></td></tr>`).join('')
          || '<tr><td colspan="7" class="radar-vazio">Nenhuma cotação registrada no período.</td></tr>'}</tbody>
      </table></div>`;
    st.aviso = '';
    atualizarUnidades(el);
}

function atualizarUnidades(el) {
    const form = el.querySelector('#pmForm');
    if (!form) return;
    const prod = PRODUTOS_MERCADO.find(p => p.id === form.produto.value) || PRODUTOS_MERCADO[0];
    form.unidade.innerHTML = prod.unidades.map(u => `<option>${esc(u)}</option>`).join('');
}

export function instalarPrecosMercado(raiz, { render }) {
    raiz.addEventListener('change', e => {
        if (e.target.id === 'pmProduto') { st.produto = e.target.value; render(); }
        else if (e.target.id === 'pmPeriodo') { st.periodo = Number(e.target.value) || 180; render(); }
        else if (e.target.name === 'produto' && e.target.closest('#pmForm')) atualizarUnidades(raiz);
    });
    raiz.addEventListener('submit', async e => {
        if (e.target.id !== 'pmForm') return;
        e.preventDefault();
        const f = e.target;
        const aviso = raiz.querySelector('#pmAviso');
        const valorTxt = String(f.valor.value || '').trim();
        const valor = window.numeroBR ? window.numeroBR(valorTxt) : Number(valorTxt.replace(/\./g, '').replace(',', '.'));
        if (!(valor > 0)) { aviso.textContent = 'Informe um valor maior que zero.'; f.valor.focus(); return; }
        if (!f.data.value) { aviso.textContent = 'Informe a data.'; f.data.focus(); return; }
        const id = `preco_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const reg = {
            tipoRegistro: 'cotacao_preco',
            produto: f.produto.value,
            unidade: f.unidade.value,
            valor,
            data: f.data.value,
            cidade: String(f.cidade.value || '').toUpperCase().trim().slice(0, 80),
            fonte: f.fonte.value,
            obs: String(f.obs.value || '').toUpperCase().trim().slice(0, 200),
            criadoEm: new Date().toISOString(),
            criadoPor: window.App?.userName || ''
        };
        try {
            await window.FS.setDoc('prospeccao', id, reg);
            st.cotacoes.push({ id, ...reg });
            st.aviso = 'Cotação salva.';
            render();
        } catch (_) {
            aviso.textContent = 'Não foi possível salvar (sem permissão ou sem conexão).';
        }
    });
    raiz.addEventListener('click', async e => {
        const b = e.target.closest('[data-pm-excluir]');
        if (!b) return;
        const id = b.dataset.pmExcluir;
        if (!confirm('Excluir esta cotação?')) return;
        try {
            await window.FS.deleteDoc('prospeccao', id);
            st.cotacoes = st.cotacoes.filter(c => c.id !== id);
            render();
        } catch (_) { alert('Não foi possível excluir (sem permissão ou sem conexão).'); }
    });
}
