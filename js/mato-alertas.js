// Painel inicial: avisos dos matos (prazo de corte acabando/vencido e parcelas da compra vencidas ou vencendo em 7 dias).
// So le dados. Usuario sem acesso ao Mapa nao ve nada.
import { avisosMato, parcelasPagasMato } from './mato-custo-core.mjs?v=3';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let carregando = false;

async function renderAlertasMatos() {
    const box = document.getElementById('dashAlertasMatos');
    if (!box || carregando || !window.FS?.getCollection) return;
    carregando = true;
    try {
        let matos = window.obterMapaMatos?.() || [];
        if (!matos.length) matos = await window.FS.getCollection('mapa_matos');
        let fin = window.obterLancamentosFinMatos?.() || null;
        if (!fin) {
            try { fin = (await window.FS.getCollection('financeiro_lancamentos')).filter(l => l.origem === 'MAPA_MATO_PARCELA'); } catch (_) { fin = []; }
        }
        const hoje = new Date();
        const itens = matos.flatMap(m => {
            const pagas = parcelasPagasMato(m, fin).pagas;
            return avisosMato({ ...m, parcelasPagas: pagas }, hoje).map(a => ({ ...a, mato: m.nome }));
        }).sort((a, b) => (a.tipo === 'vencido' ? 0 : 1) - (b.tipo === 'vencido' ? 0 : 1));
        if (!itens.length) { box.hidden = true; box.innerHTML = ''; return; }
        box.hidden = false;
        box.innerHTML = `
            <div class="dash-matos-topo"><strong><i class="fa-solid fa-tree" aria-hidden="true"></i> Matos: ${itens.length} aviso(s)</strong>
            <button type="button" class="btn-secondary" onclick="window.navegarPara && window.navegarPara('view-mapa')">Abrir Mapa</button></div>
            <ul>${itens.slice(0, 8).map(a => `<li class="dash-mato-${a.tipo}"><b>${esc(a.mato)}</b> · ${esc(a.texto)}</li>`).join('')}</ul>
            ${itens.length > 8 ? `<small>+${itens.length - 8} aviso(s) no Mapa.</small>` : ''}`;
    } catch (_) {
        box.hidden = true; // sem permissao no Mapa
    } finally {
        carregando = false;
    }
}

document.addEventListener('app:section-change', e => { if (e.detail?.id === 'view-dashboard') setTimeout(renderAlertasMatos, 300); });
document.addEventListener('mapa:updated', () => setTimeout(renderAlertasMatos, 300));
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(renderAlertasMatos, 1500));
else setTimeout(renderAlertasMatos, 1500);
window.renderAlertasMatos = renderAlertasMatos;
