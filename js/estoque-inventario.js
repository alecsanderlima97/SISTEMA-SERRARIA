// Aplica um levantamento de estoque (contagem + fotos) com conferencia antes de gravar.
// Cada diferenca de saldo vira uma movimentacao "AJUSTE DE INVENTARIO" (fica no historico).
import { INVENTARIO, INVENTARIO_DATA } from './data/inventario-2026-12-08.mjs?v=1';
import { norm } from './estoque-comando-core.mjs?v=1';

const FLAG = `orquestra_inventario_${INVENTARIO_DATA}_aplicado`;
const dataBR = INVENTARIO_DATA.split('-').reverse().join('/');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const raiz = (t) => (t.length > 4 && t.endsWith('s') ? t.slice(0, -1) : t);
const tks = (s) => [...new Set(norm(s).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(t => t.length >= 2 && !['de', 'da', 'do', 'com', 'para'].includes(t)).map(raiz))];

// Quanto do nome ja cadastrado aparece no levantamento (nome + especificacao). Pede 2+ palavras em comum.
function similaridade(textoLevantamento, nomeCadastrado) {
    const ta = new Set(tks(textoLevantamento)), tb = tks(nomeCadastrado);
    if (!tb.length) return 0;
    const comuns = tb.filter(t => ta.has(t)).length;
    return comuns >= 2 ? comuns / tb.length : 0;
}

const alvoSaldo = (r) => (r.embalagens !== undefined ? r.embalagens * (r.litrosPorGalao || 20) : r.quantidade);
const textoContado = (r) => r.embalagens !== undefined
    ? `${r.embalagens} ${r.unidadeEmbalagem === 'balde' ? 'balde(s)' : 'galão(ões)'} · ${alvoSaldo(r)} L`
    : (r.quantidade === null ? 'pendente (não altera)' : `${r.quantidade} un`);
const textoSaldo = (item) => item ? `${Number(item.quantidade || 0).toLocaleString('pt-BR')} ${item.categoria === 'LUBRIFICANTES' ? 'L' : 'un'}` : '—';

// Sugere o item ja cadastrado de cada linha (cada item existente so e usado uma vez).
function sugerir(itens) {
    const pares = [];
    INVENTARIO.forEach((r, i) => itens.forEach(it => {
        let s = similaridade(`${r.nome} ${r.especificacao || ''}`, it.nome);
        if (it.categoria === r.categoria) s += 0.1;
        if (s >= 0.6) pares.push({ i, id: it.id, s });
    }));
    pares.sort((a, b) => b.s - a.s);
    const usadoItem = new Set(), escolha = {};
    for (const p of pares) {
        if (escolha[p.i] !== undefined || usadoItem.has(p.id)) continue;
        escolha[p.i] = p.id;
        usadoItem.add(p.id);
    }
    return INVENTARIO.map((r, i) => (r.ignorarPadrao ? 'ignorar' : (escolha[i] || 'novo')));
}

function modal() {
    let el = document.getElementById('invModal');
    if (!el) {
        el = document.createElement('div');
        el.id = 'invModal';
        el.className = 'estqr-modal';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-labelledby', 'invTitulo');
        document.body.appendChild(el);
    }
    el.hidden = false;
    return el;
}
window.fecharInventarioEstoque = () => { const el = document.getElementById('invModal'); if (el) el.hidden = true; };

window.abrirInventarioEstoque = function() {
    const itens = (window.listarItensEstoqueQr?.() || []).slice().sort((a, b) => String(a.nome).localeCompare(String(b.nome)));
    if (!itens.length) { alert('O estoque ainda não carregou. Abra a tela de Estoque e tente de novo.'); return; }
    const sug = sugerir(itens);
    const opcoes = (sel) => `<option value="novo"${sel === 'novo' ? ' selected' : ''}>+ Cadastrar como item novo</option><option value="ignorar"${sel === 'ignorar' ? ' selected' : ''}>Não importar</option>`
        + itens.map(it => `<option value="${esc(it.id)}"${sel === it.id ? ' selected' : ''}>${esc(it.nome)} (${esc(textoSaldo(it))})</option>`).join('');
    const el = modal();
    el.innerHTML = `<div class="estqr-box inv-box">
        <div class="estqr-head"><h3 id="invTitulo"><i class="fa-solid fa-clipboard-check"></i> Levantamento ${dataBR}</h3><button type="button" class="btn-secondary" onclick="window.fecharInventarioEstoque()" aria-label="Fechar">✕</button></div>
        <p class="estqr-ajuda">Confira em qual item do sistema cada linha vai entrar. O saldo vira o contado, a foto e a descrição são atualizadas, e cada diferença fica registrada nas movimentações como ajuste de inventário.</p>
        <div class="inv-lista">${INVENTARIO.map((r, i) => `<div class="inv-linha">
            <img src="${esc(r.foto)}" alt="" loading="lazy">
            <div class="inv-info"><b>${esc(r.nome)}</b><small>${esc(r.especificacao || '')}</small>${r.nota ? `<small class="inv-nota">${esc(r.nota)}</small>` : ''}
                <span class="inv-contado">Contado: <b>${esc(textoContado(r))}</b></span>
                <select data-i="${i}" aria-label="Item do sistema para ${esc(r.nome)}">${opcoes(sug[i])}</select></div>
        </div>`).join('')}</div>
        <div class="estqr-acoes" style="justify-content:flex-end"><button type="button" class="btn-secondary" onclick="window.fecharInventarioEstoque()">Cancelar</button><button type="button" class="btn-primary" id="invAplicar"><i class="fa-solid fa-check"></i> Aplicar levantamento</button></div>
    </div>`;
    el.querySelector('#invAplicar').addEventListener('click', () => aplicar(el, itens));
};

async function aplicar(el, itens) {
    const escolhas = [...el.querySelectorAll('select[data-i]')].map(s => ({ r: INVENTARIO[Number(s.dataset.i)], destino: s.value }));
    const ids = escolhas.filter(e => !['novo', 'ignorar'].includes(e.destino)).map(e => e.destino);
    if (new Set(ids).size !== ids.length) { alert('Duas linhas estão apontando para o mesmo item do sistema. Ajuste antes de aplicar.'); return; }
    if (!confirm('Aplicar o levantamento agora? Os saldos serão ajustados para o contado.')) return;
    const botao = el.querySelector('#invAplicar');
    botao.disabled = true;
    let feitos = 0, ajustes = 0;
    const falhas = [];
    for (const { r, destino } of escolhas) {
        if (destino === 'ignorar') continue;
        botao.textContent = `Gravando ${feitos + 1}...`;
        try {
            const agora = new Date().toISOString();
            const campos = { nome: r.nome, categoria: r.categoria, especificacao: r.especificacao || '', foto: r.foto, inventarioEm: INVENTARIO_DATA };
            if (r.embalagens !== undefined) {
                Object.assign(campos, { quantidadeGaloes: r.embalagens, litrosPorGalao: r.litrosPorGalao || 20, unidadeEmbalagem: r.unidadeEmbalagem || 'galao' });
            }
            const item = destino === 'novo'
                ? { id: `est_inv_${r.ref}`, nome: r.nome, categoria: r.categoria, quantidade: 0, unitario: 0, limite_alerta: null, origemCadastro: `INVENTARIO_${INVENTARIO_DATA}`, criadoEm: agora }
                : itens.find(it => it.id === destino);
            if (!item) throw new Error('item não encontrado');
            const antes = destino === 'novo' ? 0 : Number(item.quantidade || 0);
            const alvo = alvoSaldo(r);
            const opcoes = { campos };
            if (alvo !== null && alvo !== undefined) opcoes.absoluto = alvo;
            const novo = await window.aplicarSaldoEstoque(item, 0, opcoes);
            const delta = Number(novo?.quantidade ?? antes) - antes;
            if (Math.abs(delta) > 1e-9) {
                await window.registrarMovimentacaoEstoque({
                    tipo: delta > 0 ? 'ENTRADA' : 'SAÍDA',
                    itemId: item.id, itemNome: r.nome, categoria: r.categoria,
                    quantidade: Math.abs(delta), unitario: Number(item.unitario || 0),
                    destino: 'AJUSTE DE INVENTÁRIO',
                    observacao: `AJUSTE DE INVENTÁRIO ${dataBR}: saldo ${antes} → ${novo.quantidade} (levantamento)`
                });
                ajustes++;
            }
            feitos++;
        } catch (err) {
            console.error('Inventario:', r.nome, err);
            falhas.push(r.nome);
        }
    }
    try { localStorage.setItem(FLAG, new Date().toISOString()); } catch (_) {}
    window.recarregarTelaEstoque?.();
    window.fecharInventarioEstoque();
    alert([`Levantamento aplicado: ${feitos} item(ns) atualizado(s), ${ajustes} ajuste(s) de saldo registrado(s).`,
        falhas.length ? `Não gravou (tente de novo): ${falhas.join(', ')}` : ''].filter(Boolean).join('\n\n'));
    document.querySelector('.inv-botao')?.remove();
}

// Botao na barra do estoque (some depois de aplicado neste computador).
function instalar() {
    let aplicado = false;
    try { aplicado = !!localStorage.getItem(FLAG); } catch (_) {}
    const bar = document.querySelector('#view-estoque .estqr-bar');
    if (!bar || aplicado || document.querySelector('#view-estoque .inv-botao')) return;
    bar.insertAdjacentHTML('beforeend', `<button type="button" class="btn-secondary inv-botao" onclick="window.abrirInventarioEstoque()"><i class="fa-solid fa-clipboard-check"></i> Aplicar levantamento ${dataBR}</button>`);
}
setInterval(instalar, 2000);
instalar();
