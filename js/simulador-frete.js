// Simulador de modelo de frete (Calculadora Comercial). Usa o mesmo cálculo do romaneio.
import { compararModelosFrete, MODELOS_FRETE } from './frete-modelo-core.mjs?v=1';

const num = v => {
    let t = String(v ?? '').trim().replace(/[^\d,.-]/g, '');
    if (!t) return NaN;
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');           // 1.800.000,50
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');      // 1.800.000 (ponto de milhar)
    const x = Number(t);
    return Number.isFinite(x) ? x : NaN;
};
const rs = v => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

function calcular() {
    const out = document.getElementById('simFreteResultado');
    if (!out) return;
    const m3 = num(document.getElementById('simFreteM3')?.value);
    const preco = num(document.getElementById('simFretePreco')?.value);
    const frete = num(document.getElementById('simFreteValor')?.value);
    const pagoTxt = document.getElementById('simFretePago')?.value;
    const taxa = num(document.getElementById('simFreteTaxa')?.value);
    if (!(m3 > 0) || !(preco > 0) || !(frete >= 0)) { out.innerHTML = '<p class="simfrete-vazio">Preencha m³, preço da madeira e frete para comparar.</p>'; return; }
    const r = compararModelosFrete({
        madeira: m3 * preco, frete, fretePago: String(pagoTxt || '').trim() ? num(pagoTxt) : undefined, m3Venda: m3,
        taxa: taxa > 0 ? taxa : 0, fatorBase: Number(document.getElementById('simFreteBase')?.value) || 1,
        notaSobreFrete: Boolean(document.getElementById('simFreteNotaFrete')?.checked)
    });
    const maxSobra = Math.max(...r.map(c => c.sobraSerraria));
    const minCusto = Math.min(...r.map(c => c.custoChegadoCliente));
    const nomes = lista => lista.map(c => MODELOS_FRETE[c.modelo].rotulo).join(' / ');
    const melhores = r.filter(c => Math.abs(c.sobraSerraria - maxSobra) < 0.005);
    const baratos = r.filter(c => Math.abs(c.custoChegadoCliente - minCusto) < 0.005);
    out.innerHTML = `
      <div class="simfrete-posto"><span>Preço posto (madeira + frete por m³)</span><strong>${rs(preco + frete / m3)}/m³</strong><small>${rs(preco)} + ${rs(frete)} ÷ ${m3.toLocaleString('pt-BR')} m³</small></div>
      <div class="simfrete-tabela"><table data-no-auto-sort="true" data-no-column-resize="true">
        <thead><tr><th>Modelo</th><th>Cliente paga à serraria</th><th>Custo total p/ o cliente*</th><th>Nota</th><th>Frete pago pela serraria</th><th>Fica p/ serraria</th></tr></thead>
        <tbody>${r.map(c => `<tr${melhores.includes(c) ? ' class="melhor"' : ''}><td>${MODELOS_FRETE[c.modelo].rotulo}</td><td>${rs(c.totalCliente)}</td><td>${rs(c.custoChegadoCliente)}</td><td>${rs(c.nota)}</td><td>${rs(c.fretePagoSerraria)}</td><td><b>${rs(c.sobraSerraria)}</b></td></tr>`).join('')}</tbody>
      </table></div>
      <p class="simfrete-nota">*Inclui o frete que o cliente paga direto à transportadora no modelo "só madeira". Mais vantajoso para a serraria nesta simulação: <b>${nomes(melhores)}</b>${melhores.length > 1 ? ' (empate)' : ''}. Menor custo para o cliente: <b>${nomes(baratos)}</b>${baratos.length > 1 ? ' (empate)' : ''}. A "nota" foi tratada como repasse; se ela for imposto, confirme com o contador o efeito do frete na base.</p>`;
}

// máscara ao sair do campo: R$ nos valores, % na nota, milhar no m³
const MASC = { simFretePreco: 'moeda', simFreteValor: 'moeda', simFretePago: 'moeda', simFreteTaxa: 'pct', simFreteM3: 'num' };
document.addEventListener('focusout', e => {
    const tipo = MASC[e.target.id];
    if (!tipo || String(e.target.value).trim() === '') return;
    const v = num(e.target.value);
    if (!Number.isFinite(v)) return;
    e.target.value = tipo === 'moeda' ? rs(v) : tipo === 'pct' ? `${v.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%` : v.toLocaleString('pt-BR', { maximumFractionDigits: 3 });
    calcular();
});
document.addEventListener('input', e => { if (e.target.closest?.('.simfrete')) calcular(); });
document.addEventListener('change', e => { if (e.target.closest?.('.simfrete')) calcular(); });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', calcular); else calcular();
