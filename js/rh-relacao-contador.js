const moeda = valor => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = valor => {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
    const texto = String(valor ?? '').trim();
    if (!texto) return 0;
    return Number(texto.includes(',') ? texto.replace(/\./g, '').replace(',', '.') : texto) || 0;
};
const escapar = valor => String(valor ?? '').replace(/[&<>"']/g, caractere => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[caractere]));
const nomeFuncionario = funcionario => funcionario?.nome || funcionario?.nomeCompleto || funcionario?.nomeFuncionario || 'Cadastro sem nome';
const competencia = registro => String(registro?.competencia || registro?.dataReferencia || registro?.importadoEm || '').slice(0, 7);
const nomeMes = mes => {
    const [ano, numeroMes] = String(mes || '').split('-');
    if (!ano || !numeroMes) return mes || 'Mês selecionado';
    return new Date(Number(ano), Number(numeroMes) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
};
const nomeNormalizado = valor => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleUpperCase('pt-BR');

function obterMesAtual() {
    const hoje = new Date();
    return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

function holeriteMaisRecente(lista, funcionarioId, mes) {
    return lista
        .filter(item => item.funcionarioId === funcionarioId && competencia(item) === mes)
        .sort((a, b) => String(b.importadoEm || b.id || '').localeCompare(String(a.importadoEm || a.id || '')))[0] || null;
}

function faltasDoMes(funcionario, mes) {
    return (Array.isArray(funcionario?.faltas) ? funcionario.faltas : []).filter(falta => String(falta?.data || '').slice(0, 7) === mes);
}

function montarRelacaoContador(funcionarios = [], holerites = [], mes = obterMesAtual()) {
    const linhas = funcionarios.map(funcionario => {
        const holerite = holeriteMaisRecente(holerites, funcionario.id, mes);
        const faltas = faltasDoMes(funcionario, mes);
        return {
            id: funcionario.id,
            nome: nomeFuncionario(funcionario),
            faltas: faltas.length,
            descontoFaltas: faltas.reduce((total, falta) => total + numero(falta.valor), 0),
            bruto: holerite ? numero(holerite.valorBruto ?? holerite.totalProventos) : null,
            vale: holerite ? numero(holerite.vale) : null,
            temHolerite: Boolean(holerite),
            competencia: holerite ? competencia(holerite) : mes
        };
    }).sort((a, b) => nomeNormalizado(a.nome).localeCompare(nomeNormalizado(b.nome), 'pt-BR'));
    return {
        mes,
        linhas,
        totalFuncionarios: linhas.length,
        totalFaltas: linhas.reduce((total, linha) => total + linha.faltas, 0),
        totalBruto: linhas.reduce((total, linha) => total + (linha.bruto || 0), 0),
        totalVale: linhas.reduce((total, linha) => total + (linha.vale || 0), 0),
        pendentes: linhas.filter(linha => !linha.temHolerite).length
    };
}

const estado = { funcionarios: [], holerites: [], mes: obterMesAtual(), mesEscolhido: false, relacao: null };

function htmlRelacao(relacao) {
    const pendentes = relacao.pendentes ? `<p style="color:#b45309;background:#fff7ed;border:1px solid #fed7aa;padding:8px;border-radius:6px;"><strong>${relacao.pendentes}</strong> funcionário(s) sem holerite importado na competência. Os valores foram deixados pendentes.</p>` : '';
    return `<div style="font-family:Arial,sans-serif;color:#111;line-height:1.4;">
        <div style="border-bottom:2px solid #0f766e;padding-bottom:10px;margin-bottom:14px;"><h1 style="margin:0;font-size:20px;">Relação mensal para contabilidade</h1><p style="margin:4px 0 0;text-transform:capitalize;">Competência: ${escapar(nomeMes(relacao.mes))}</p></div>
        ${pendentes}
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:12px 0 16px;">
            <div style="border:1px solid #cbd5e1;padding:9px;border-radius:6px;"><small>Funcionários</small><strong style="display:block;font-size:18px;">${relacao.totalFuncionarios}</strong></div>
            <div style="border:1px solid #cbd5e1;padding:9px;border-radius:6px;"><small>Faltas</small><strong style="display:block;font-size:18px;">${relacao.totalFaltas}</strong></div>
            <div style="border:1px solid #cbd5e1;padding:9px;border-radius:6px;"><small>Valor bruto</small><strong style="display:block;font-size:16px;">${moeda(relacao.totalBruto)}</strong></div>
            <div style="border:1px solid #cbd5e1;padding:9px;border-radius:6px;"><small>Valor dos vales</small><strong style="display:block;font-size:16px;">${moeda(relacao.totalVale)}</strong></div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:12px;"><thead><tr style="background:#e2e8f0;"><th style="text-align:left;padding:7px;border:1px solid #cbd5e1;">Funcionário</th><th style="padding:7px;border:1px solid #cbd5e1;">Faltas</th><th style="text-align:right;padding:7px;border:1px solid #cbd5e1;">Valor bruto</th><th style="text-align:right;padding:7px;border:1px solid #cbd5e1;">Valor do vale</th><th style="padding:7px;border:1px solid #cbd5e1;">Situação</th></tr></thead><tbody>${relacao.linhas.map(linha => `<tr><td style="padding:7px;border:1px solid #cbd5e1;">${escapar(linha.nome)}</td><td style="text-align:center;padding:7px;border:1px solid #cbd5e1;">${linha.faltas}</td><td style="text-align:right;padding:7px;border:1px solid #cbd5e1;">${linha.temHolerite ? moeda(linha.bruto) : 'Pendente'}</td><td style="text-align:right;padding:7px;border:1px solid #cbd5e1;">${linha.temHolerite ? moeda(linha.vale) : 'Pendente'}</td><td style="padding:7px;border:1px solid #cbd5e1;color:${linha.temHolerite ? '#047857' : '#b45309'};">${linha.temHolerite ? 'Holerite importado' : 'Holerite pendente'}</td></tr>`).join('')}</tbody></table>
        <p style="font-size:11px;color:#475569;margin-top:14px;">Documento gerado pelo Orquestra MAD360 em ${new Date().toLocaleString('pt-BR')}.</p>
    </div>`;
}

function modalHtml() {
    if (document.getElementById('modalRelacaoContadorRH')) return;
    const modal = document.createElement('div');
    modal.id = 'modalRelacaoContadorRH';
    modal.className = 'modal-v2';
    modal.style.cssText = 'display:none;align-items:center;justify-content:center;z-index:12000;background:rgba(0,0,0,.82);padding:18px;';
    modal.innerHTML = `<style>.rh-relacao-contador-acoes{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end}@media(max-width:700px){.rh-relacao-contador-acoes{justify-content:stretch}.rh-relacao-contador-acoes button{flex:1}.rh-relacao-contador-conteudo{overflow-x:auto}}</style><div class="modal-content-v2 card-v2" style="max-width:1080px;width:98%;max-height:94vh;overflow:auto;">
        <div class="modal-header-v2"><div><h2 style="margin:0"><i class="fa-solid fa-file-invoice-dollar"></i> Relação mensal para contabilidade</h2><small style="color:var(--text-muted)">Faltas, valor bruto e vale por funcionário.</small></div><button type="button" class="btn-close-v2" data-rh-relacao-fechar>&times;</button></div>
        <div class="modal-body-v2">
            <div style="display:flex;align-items:end;gap:12px;flex-wrap:wrap;margin-bottom:14px;padding:14px;border:1px solid rgba(56,189,248,.24);border-radius:10px;background:rgba(56,189,248,.06);"><label style="min-width:220px;flex:1"><span style="display:block;margin-bottom:5px;color:var(--text-muted)">Competência</span><input type="month" id="rhRelacaoContadorMes" style="width:100%;padding:9px;border-radius:7px;"></label><button type="button" class="btn-primary" id="btnAtualizarRelacaoContadorRH"><i class="fa-solid fa-rotate"></i> Atualizar relação</button></div>
            <div id="rhRelacaoContadorStatus" role="status" aria-live="polite" style="color:var(--text-muted);margin:8px 0;">Carregando...</div>
            <div id="rhRelacaoContadorConteudo" class="rh-relacao-contador-conteudo"></div>
        </div>
        <div class="modal-footer-v2 rh-relacao-contador-acoes"><button type="button" class="btn-secondary" id="btnFecharRelacaoContadorRH">Fechar</button><button type="button" class="btn-secondary" id="btnImprimirRelacaoContadorRH"><i class="fa-solid fa-print"></i> Imprimir</button><button type="button" class="btn-primary" id="btnPdfRelacaoContadorRH"><i class="fa-solid fa-file-pdf"></i> Baixar PDF</button><button type="button" class="btn-primary" id="btnWhatsAppRelacaoContadorRH" style="background:#16a34a"><i class="fa-brands fa-whatsapp"></i> Enviar WhatsApp</button></div>
    </div>`;
    document.body.appendChild(modal);
    document.getElementById('rhRelacaoContadorMes').value = estado.mes;
    document.getElementById('btnFecharRelacaoContadorRH').addEventListener('click', fecharModal);
    document.getElementById('btnAtualizarRelacaoContadorRH').addEventListener('click', () => {
        estado.mesEscolhido = true;
        atualizarRelacao();
    });
    document.getElementById('btnImprimirRelacaoContadorRH').addEventListener('click', () => executarDocumento('printHtml'));
    document.getElementById('btnPdfRelacaoContadorRH').addEventListener('click', () => executarDocumento('downloadPdf'));
    document.getElementById('btnWhatsAppRelacaoContadorRH').addEventListener('click', () => executarDocumento('sendWhatsApp'));
}

function renderizarRelacao() {
    const relacao = montarRelacaoContador(estado.funcionarios, estado.holerites, estado.mes);
    estado.relacao = relacao;
    document.getElementById('rhRelacaoContadorConteudo').innerHTML = htmlRelacao(relacao);
    document.getElementById('rhRelacaoContadorStatus').textContent = `${relacao.totalFuncionarios} funcionário(s), ${relacao.totalFaltas} falta(s) e ${relacao.pendentes} holerite(s) pendente(s).`;
}

async function atualizarRelacao() {
    estado.mes = document.getElementById('rhRelacaoContadorMes')?.value || obterMesAtual();
    const status = document.getElementById('rhRelacaoContadorStatus');
    status.textContent = 'Atualizando relação...';
    try {
        estado.funcionarios = await window.FS.getCollection('funcionarios');
        estado.holerites = await window.FS.getCollection('holerites');
        const competencias = [...new Set(estado.holerites.map(competencia).filter(Boolean))].sort().reverse();
        if (!estado.mesEscolhido && competencias.length && !competencias.includes(estado.mes)) {
            estado.mes = competencias[0];
            document.getElementById('rhRelacaoContadorMes').value = estado.mes;
        }
        renderizarRelacao();
    } catch (error) {
        console.error('Relação mensal para contabilidade', error);
        status.textContent = error?.message || 'Não foi possível carregar os dados do RH.';
    }
}

function executarDocumento(acao) {
    if (!estado.relacao || !window.DocActions?.[acao]) return;
    const titulo = `Relação contábil - ${nomeMes(estado.relacao.mes)}`;
    const contentHtml = htmlRelacao(estado.relacao);
    if (acao === 'sendWhatsApp') {
        window.DocActions.sendWhatsApp({ title: titulo, filename: `relacao-contabil-${estado.relacao.mes}`, message: `Segue a relação mensal para contabilidade: ${nomeMes(estado.relacao.mes)}.`, contentHtml });
        return;
    }
    window.DocActions[acao]({ title: titulo, filename: `relacao-contabil-${estado.relacao.mes}`, contentHtml });
}

function fecharModal() {
    const modal = document.getElementById('modalRelacaoContadorRH');
    if (modal) modal.style.display = 'none';
}

async function abrirModal() {
    modalHtml();
    const modal = document.getElementById('modalRelacaoContadorRH');
    modal.style.display = 'flex';
    estado.mesEscolhido = false;
    await atualizarRelacao();
}

function instalar() {
    modalHtml();
    if (document.documentElement.dataset.rhRelacaoContadorInstalado === '1') return;
    document.addEventListener('click', event => {
        if (event.target.closest('#btnRelacaoContadorRH')) {
            event.preventDefault();
            abrirModal();
            return;
        }
        if (event.target.closest('[data-rh-relacao-fechar]')) fecharModal();
    });
    document.documentElement.dataset.rhRelacaoContadorInstalado = '1';
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalar); else instalar();
}

export { montarRelacaoContador, competencia };
