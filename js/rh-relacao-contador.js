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

function relatorioContador(relacao) {
    const mes = nomeMes(relacao.mes);
    return {
        titulo: 'Relação mensal para contabilidade',
        periodo: mes.charAt(0).toUpperCase() + mes.slice(1),
        arquivo: `relacao-contabil-${relacao.mes}`,
        mensagem: `Segue a relação mensal para contabilidade: ${mes}. O PDF foi baixado no aparelho para anexar.`,
        kpis: [
            { rotulo: 'Funcionários', valor: relacao.totalFuncionarios },
            { rotulo: 'Faltas', valor: relacao.totalFaltas },
            { rotulo: 'Valor bruto', valor: moeda(relacao.totalBruto) },
            { rotulo: 'Vales', valor: moeda(relacao.totalVale) }
        ],
        avisos: [relacao.pendentes ? `${relacao.pendentes} funcionário(s) sem holerite importado neste mês. Os valores deles ficaram pendentes.` : ''],
        secoes: [{
            colunas: ['Funcionário', { t: 'Faltas', num: true }, { t: 'Valor bruto', num: true }, { t: 'Vale', num: true }, 'Situação'],
            linhas: relacao.linhas.map(linha => [linha.nome, { v: linha.faltas, sub: linha.descontoFaltas ? moeda(linha.descontoFaltas) : '' },
                linha.temHolerite ? moeda(linha.bruto) : '-', linha.temHolerite ? moeda(linha.vale) : '-', linha.temHolerite ? { v: 'Importado', cor: 'verde' } : { v: 'Pendente', cor: 'laranja' }]),
            total: ['Total', relacao.totalFaltas, moeda(relacao.totalBruto), moeda(relacao.totalVale), '']
        }]
    };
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
            <iframe id="rhRelacaoContadorConteudo" class="rh-relacao-contador-conteudo" title="Prévia da relação" style="display:block;width:100%;border:1px solid #d5dbe2;border-radius:8px;background:#fff;"></iframe>
        </div>
        <div class="modal-footer-v2 rh-relacao-contador-acoes"><button type="button" class="btn-secondary" id="btnFecharRelacaoContadorRH">Fechar</button><button type="button" class="btn-primary" id="btnVerRelacaoContadorRH"><i class="fa-solid fa-file-lines" aria-hidden="true"></i> Ver relatório</button></div>
    </div>`;
    document.body.appendChild(modal);
    document.getElementById('rhRelacaoContadorMes').value = estado.mes;
    document.getElementById('btnFecharRelacaoContadorRH').addEventListener('click', fecharModal);
    document.getElementById('btnAtualizarRelacaoContadorRH').addEventListener('click', () => {
        estado.mesEscolhido = true;
        atualizarRelacao();
    });
    document.getElementById('btnVerRelacaoContadorRH').addEventListener('click', () => { if (estado.relacao) window.Relatorio.abrir(relatorioContador(estado.relacao)); });
}

function renderizarRelacao() {
    const relacao = montarRelacaoContador(estado.funcionarios, estado.holerites, estado.mes);
    estado.relacao = relacao;
    window.Relatorio.mostrarEm(document.getElementById('rhRelacaoContadorConteudo'), relatorioContador(relacao));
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
