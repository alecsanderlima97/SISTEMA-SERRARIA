// Contas do Início que não dependem da tela nem do banco.
// Testes: tests/dashboard-core.test.mjs
const numero = v => Number(v) || 0;
const doisDigitos = n => String(n).padStart(2, '0');
const isoLocal = d => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
const CAMPOS_DATA = ['data', 'dataCarregamento', 'dataCriacao', 'criadoEm', 'dataEmissao', 'vencimento'];

/** Dia do registro (AAAA-MM-DD) no fuso do aparelho. */
export function normalizarDataISO(item, campos = null) {
    const raw = (campos || CAMPOS_DATA).map(campo => item?.[campo]).find(v => v !== undefined && v !== null && v !== '');
    if (!raw) return '';
    if (typeof raw === 'string') {
        const texto = raw.trim();
        const br = texto.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        if (br) return `${br[3]}-${br[2]}-${br[1]}`;
        // Só a data, ou meia-noite UTC (data gravada sem hora): vale o dia escrito.
        if (/^\d{4}-\d{2}-\d{2}(T00:00(:00(\.0+)?)?Z)?$/.test(texto)) return texto.slice(0, 10);
    }
    const data = raw.toDate ? raw.toDate() : new Date(raw.seconds ? raw.seconds * 1000 : raw);
    return isNaN(data.getTime()) ? '' : isoLocal(data);
}

/** "AAAA-MM" quando o período é um mês inteiro; vazio quando é parcial ou pega mais de um mês. */
export function mesCompleto({ inicio = '', fim = '' } = {}) {
    const [ano, mes] = inicio.split('-').map(Number);
    if (!ano || !mes) return '';
    const chave = inicio.slice(0, 7);
    return inicio === `${chave}-01` && fim === `${chave}-${doisDigitos(diasNoMes(ano, mes))}` ? chave : '';
}

const diasNoMes = (ano, mes) => new Date(ano, mes, 0).getDate();
const diaDoAno = iso => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 86400000; };
const contarDias = (inicio, fim) => Math.max(0, diaDoAno(fim) - diaDoAno(inicio) + 1);
const maior = (a, b) => (a > b ? a : b);
const menor = (a, b) => (a < b ? a : b);

/** Divide o período em pedaços de mês: [{ mes, inicio, fim, dias, diasMes }]. */
export function trechosPorMes(inicio, fim) {
    const trechos = [];
    if (!inicio || !fim || inicio > fim) return trechos;
    let [ano, mes] = inicio.split('-').map(Number);
    for (;;) {
        const chave = `${ano}-${doisDigitos(mes)}`;
        if (chave > fim.slice(0, 7)) return trechos;
        const diasMes = diasNoMes(ano, mes);
        const de = maior(inicio, `${chave}-01`), ate = menor(fim, `${chave}-${doisDigitos(diasMes)}`);
        trechos.push({ mes: chave, inicio: de, fim: ate, dias: contarDias(de, ate), diasMes });
        if (++mes > 12) { mes = 1; ano++; }
    }
}

/**
 * Salários proporcionais aos dias do período, um lançamento por mês.
 * Mês inteiro = salário inteiro; admissão e desligamento contam só os dias trabalhados.
 */
export function salariosDoPeriodo(funcionarios, inicio, fim) {
    return trechosPorMes(inicio, fim).map(trecho => {
        const valor = (funcionarios || []).reduce((total, f) => {
            const admissao = normalizarDataISO(f, ['dataAdmissao', 'admissao']);
            const saida = normalizarDataISO(f, ['dataDemissao', 'desligamento']);
            // Desligado com data conta até o último dia; sem data, não há como saber quando saiu.
            if (!saida && (f.ativo === false || f.status === 'INATIVO' || f.status === 'DESLIGADO')) return total;
            const de = admissao ? maior(trecho.inicio, admissao) : trecho.inicio;
            const ate = saida ? menor(trecho.fim, saida) : trecho.fim;
            return de > ate ? total : total + numero(f.salario) * contarDias(de, ate) / trecho.diasMes;
        }, 0);
        return { ...trecho, valor };
    }).filter(trecho => trecho.valor > 0);
}

/**
 * Horas extras que contam como despesa: as abertas e as de meses já fechados no RH.
 * O crédito de descarregamento fica de fora quando a carga já lança o mesmo valor.
 */
export function horasExtrasParaDespesa(funcionario, cargasComDescarga = new Set()) {
    return [
        ...(funcionario?.horasExtras || []),
        ...(funcionario?.historicoHorasExtras || []).flatMap(f => (Array.isArray(f?.lancamentos) ? f.lancamentos : []))
    ].filter(item => !(item.referenciaEntradaId && cargasComDescarga.has(String(item.referenciaEntradaId))));
}

/** Soma por dia. Despesa com início e fim (salários) é dividida pelos dias dela. */
export function despesasPorDia(fontes) {
    const dias = {};
    (fontes || []).forEach(fonte => {
        if (!fonte.inicio || !fonte.fim) {
            dias[fonte.data] = (dias[fonte.data] || 0) + numero(fonte.valor);
            return;
        }
        const total = contarDias(fonte.inicio, fonte.fim), base = diaDoAno(fonte.inicio);
        for (let i = 0; i < total; i++) {
            const dia = new Date((base + i) * 86400000).toISOString().slice(0, 10);
            dias[dia] = (dias[dia] || 0) + numero(fonte.valor) / total;
        }
    });
    return dias;
}

/** Rótulo de uma chave de data: "05/12", "05/12/26" ou "12/26". Outros textos passam iguais. */
export function rotuloChave(chave, comAno = false) {
    const m = String(chave).match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
    if (!m) return String(chave);
    const ano = m[1].slice(2);
    return m[3] ? `${m[3]}/${m[2]}${comAno ? `/${ano}` : ''}` : `${m[2]}/${ano}`;
}

/** Maiores valores; o que passa do limite é somado em "Outros" para o total bater. */
export function maioresComOutros(entradas, limite = 8) {
    const ordenadas = [...entradas].sort((a, b) => numero(b[1]) - numero(a[1]));
    if (ordenadas.length <= limite) return ordenadas;
    const resto = ordenadas.slice(limite - 1);
    return [...ordenadas.slice(0, limite - 1), [`Outros (${resto.length})`, resto.reduce((t, [, v]) => t + numero(v), 0)]];
}

/** Total, maior e menor de uma série, contando os valores negativos. */
export function resumoSerie(entradas) {
    const validas = (entradas || []).filter(([, v]) => numero(v) !== 0);
    if (!validas.length) return null;
    const ordenadas = [...validas].sort((a, b) => numero(b[1]) - numero(a[1]));
    return {
        total: validas.reduce((t, [, v]) => t + numero(v), 0),
        maior: ordenadas[0],
        menor: ordenadas[ordenadas.length - 1],
        temNegativo: numero(ordenadas[ordenadas.length - 1][1]) < 0
    };
}

/** Estoque mínimo do item: o cadastrado ou o padrão da categoria. */
export function minimoEstoque(item = {}) {
    if (item.limite_alerta !== undefined && item.limite_alerta !== null && item.limite_alerta !== '') return numero(item.limite_alerta);
    return item.categoria === 'DIESEL' ? 1000 : item.categoria === 'LUBRIFICANTES' ? 40 : 3;
}

/** Saldo em % do mínimo: compara litros e unidades na mesma régua. */
export function percentualDoMinimo(item) {
    const minimo = minimoEstoque(item);
    return minimo > 0 ? Math.max(0, numero(item.quantidade)) / minimo * 100 : 0;
}
