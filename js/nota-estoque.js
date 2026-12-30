// Janela "O que entra no estoque?": mostra os produtos da nota e devolve o que a pessoa confirmou.
// Nao grava nada; quem chama decide o que fazer com a resposta.
import { CATEGORIAS_ESTOQUE, classificarProdutoNota, conversaoLinhaNota, litrosPorEmbalagem } from './nota-estoque-core.mjs?v=1';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
const reais = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = v => Number(v || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
const unidadeSaldo = categoria => (categoria === 'LUBRIFICANTES' || categoria === 'DIESEL' ? 'L' : 'un');
const ROTULO = { certa: ['ok', 'Já conhecido'], parecido: ['aviso', 'Parecido: confira'], novo: ['aviso', 'Produto novo'] };

function htmlLinha(l, estoque, ultimaCompra) {
    const [classe, rotulo] = l.conferir && l.certeza === 'certa' ? ['aviso', 'Confira'] : ROTULO[l.certeza];
    const novo = !l.itemId, un = unidadeSaldo(l.categoria), conv = conversaoLinhaNota(l), id = `ne${l.indice}`;
    const ultima = l.itemId ? ultimaCompra(estoque.find(i => i.id === l.itemId)) : null;
    const opcoes = [...estoque].sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'))
        .map(i => `<option value="${esc(i.id)}"${i.id === l.itemId ? ' selected' : ''}>${esc(i.nome)}</option>`).join('');
    return `
        <label class="ne-topo"><input type="checkbox" data-campo="marcado"${l.marcado ? ' checked' : ''}>
            <span><b>${esc(l.descricao)}</b><small>${l.marcado ? '' : esc(l.motivo ? `Só no Financeiro: ${l.motivo}` : 'Não vai para o estoque')}</small></span>
            ${l.marcado ? `<em class="ne-tag ${classe}">${rotulo}</em>` : ''}</label>
        ${l.marcado ? `<div class="ne-campos">
            <div><label for="${id}q">Quantidade (${esc(l.unidade)})</label><input id="${id}q" type="number" min="0" step="any" inputmode="decimal" data-campo="quantidade" value="${l.quantidade || ''}"></div>
            <div><label for="${id}p">Preço unitário (R$)</label><input id="${id}p" type="number" min="0" step="any" inputmode="decimal" data-campo="unitario" value="${l.unitario || ''}"></div>
            ${un === 'L' || !/^(UN|PC|PCA|PECA|UND|UNID)$/.test(l.unidade) ? `<div><label for="${id}f">1 ${esc(l.unidade)} equivale a (${un})</label><input id="${id}f" type="number" min="0" step="any" inputmode="decimal" data-campo="fator" value="${l.fator || 1}"></div>` : ''}
            <div class="ne-largo"><label for="${id}i">Item do estoque</label><select id="${id}i" data-campo="itemId"><option value="">Cadastrar como produto novo</option>${opcoes}</select></div>
            ${novo ? `<div class="ne-largo"><label for="${id}n">Nome no estoque</label><input id="${id}n" type="text" data-campo="nome" value="${esc(l.nome)}"></div>
            <div class="ne-largo"><label for="${id}c">Categoria</label><select id="${id}c" data-campo="categoria">${CATEGORIAS_ESTOQUE.map(c => `<option${c === l.categoria ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>` : ''}
        </div>
        <p class="ne-entra">Entra <b>${num(conv.quantidade)} ${un}</b> a <b>${reais(conv.unitario)}</b> por ${un === 'L' ? 'litro' : 'unidade'}${l.categoria === 'DIESEL' ? ' no tanque. Se foi abastecido no posto, desmarque.' : ''}${ultima ? `<small>Última compra: ${esc(ultima)}</small>` : ''}</p>` : ''}`;
}

/**
 * dados: { titulo, linhas, avisos, estoque, ultimaCompra(item) -> texto, posicao }
 * Devolve { acao: 'lancar', linhas } | { acao: 'ignorar' } | { acao: 'depois' }.
 */
export function confirmarItensNota({ titulo, linhas, avisos = [], estoque = [], ultimaCompra = () => null, posicao = '' }) {
    const itens = linhas.map(l => ({ ...l, marcado: l.destino === 'estoque', nome: l.descricao }))
        .sort((a, b) => Number(b.marcado) - Number(a.marcado));
    const focoAnterior = document.activeElement;
    document.getElementById('notaEstoqueOverlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'notaEstoqueOverlay';
    overlay.className = 'fin-baixa-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'notaEstoqueTitulo');
    overlay.innerHTML = `
        <div class="fin-baixa-caixa ne-caixa">
            <header><h3 id="notaEstoqueTitulo" tabindex="-1">Colocar no estoque?${posicao ? ` <small>${esc(posicao)}</small>` : ''}</h3><button type="button" class="fin-baixa-fechar" data-acao="depois" aria-label="Fechar e decidir depois">×</button></header>
            <p>${esc(titulo)}</p>
            <div class="ne-avisos">${avisos.map(a => `<p class="ne-aviso">${esc(a)}</p>`).join('')}</div>
            <div class="fin-baixa-lista">${itens.map((l, i) => `<section class="ne-item" data-i="${i}">${htmlLinha(l, estoque, ultimaCompra)}</section>`).join('')}</div>
            <p class="ne-erro" role="alert" hidden></p>
            <footer>
                <button type="button" class="btn-secondary" data-acao="ignorar">Nada vai para o estoque</button>
                <button type="button" class="btn-secondary" data-acao="depois">Decidir depois</button>
                <button type="button" class="btn-primary" data-acao="lancar"></button>
            </footer>
        </div>`;
    document.body.appendChild(overlay);
    const botao = overlay.querySelector('[data-acao="lancar"]');
    const erro = overlay.querySelector('.ne-erro');
    const atualizarBotao = () => {
        const n = itens.filter(l => l.marcado).length;
        botao.textContent = n ? `Colocar ${n} ${n === 1 ? 'item' : 'itens'} no estoque` : 'Marque um item';
        botao.disabled = !n;
    };
    atualizarBotao();
    overlay.querySelector('#notaEstoqueTitulo').focus();

    return new Promise(resolver => {
        const terminar = resposta => {
            overlay.remove();
            focoAnterior?.focus?.();
            resolver(resposta);
        };
        overlay.addEventListener('change', e => {
            const campo = e.target.dataset?.campo, caixa = e.target.closest('.ne-item');
            if (!campo || !caixa) return;
            const l = itens[Number(caixa.dataset.i)];
            if (campo === 'marcado') l.marcado = e.target.checked;
            else if (['quantidade', 'unitario', 'fator'].includes(campo)) l[campo] = Number(e.target.value) || 0;
            else l[campo] = campo === 'nome' ? e.target.value.trim().toUpperCase() : e.target.value;
            if (campo === 'itemId') l.categoria = estoque.find(i => i.id === l.itemId)?.categoria || classificarProdutoNota(l.descricao).categoria;
            if (campo === 'itemId' || campo === 'categoria') l.fator = l.categoria === 'LUBRIFICANTES' ? litrosPorEmbalagem(l.descricao, l.unidade).litros : 1;
            if (campo !== 'marcado') { l.certeza = l.itemId ? 'certa' : 'novo'; l.conferir = false; }
            const idFoco = e.target.id;
            caixa.innerHTML = htmlLinha(l, estoque, ultimaCompra);
            (idFoco ? caixa.querySelector(`#${idFoco}`) : caixa.querySelector('[data-campo="marcado"]'))?.focus();
            erro.hidden = true;
            atualizarBotao();
        });
        overlay.addEventListener('keydown', e => {
            if (e.key === 'Escape') { e.stopPropagation(); terminar({ acao: 'depois' }); return; }
            if (e.key !== 'Tab') return;
            const focaveis = [...overlay.querySelectorAll('button:not(:disabled), input, select')];
            const primeiro = focaveis[0], ultimo = focaveis[focaveis.length - 1];
            if (e.shiftKey && (document.activeElement === primeiro || document.activeElement.id === 'notaEstoqueTitulo')) { e.preventDefault(); ultimo.focus(); }
            else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primeiro.focus(); }
        });
        overlay.addEventListener('click', e => {
            const acao = e.target.closest('[data-acao]')?.dataset.acao;
            if (!acao) return;
            if (acao !== 'lancar') { terminar({ acao }); return; }
            const marcadas = itens.filter(l => l.marcado);
            const ruim = marcadas.find(l => !(l.quantidade > 0) || !(l.fator > 0) || l.unitario < 0 || (!l.itemId && !l.nome));
            if (ruim) {
                erro.textContent = `Preencha quantidade e nome: ${ruim.descricao}`;
                erro.hidden = false;
                return;
            }
            terminar({ acao: 'lancar', linhas: marcadas });
        });
    });
}
