// Regras puras do QR / comando de voz do estoque (sem DOM, testaveis no node).

export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Codigo interno de etiqueta: EST-0001, EST-0002... Mantem os existentes e numera os que faltam.
export function gerarCodigosEstoque(itens = []) {
    const usados = new Set();
    let maior = 0;
    for (const it of itens) {
        const c = String(it?.codigoInterno || '').toUpperCase().trim();
        if (!c) continue;
        usados.add(c);
        const m = c.match(/^EST-(\d+)$/);
        if (m) maior = Math.max(maior, Number(m[1]));
    }
    const novos = {};
    const semCodigo = itens
        .filter(it => it?.id && !String(it.codigoInterno || '').trim())
        .sort((a, b) => String(a.criadoEm || a.id).localeCompare(String(b.criadoEm || b.id)));
    for (const it of semCodigo) {
        let codigo;
        do { maior += 1; codigo = `EST-${String(maior).padStart(4, '0')}`; } while (usados.has(codigo));
        usados.add(codigo);
        novos[it.id] = codigo;
    }
    return novos;
}

// Le o conteudo de um QR (URL do sistema ou so o codigo).
export function lerConteudoQr(texto) {
    const bruto = String(texto || '').trim();
    if (!bruto) return null;
    try {
        const url = new URL(bruto);
        const p = url.searchParams;
        const view = (p.get('view') || '').toLowerCase();
        if (view === 'estoque' && p.get('item')) return { tipo: 'estoque', codigo: p.get('item').toUpperCase() };
        if (view === 'frotas' && (p.get('codigo') || p.get('veiculo'))) return { tipo: 'frota', codigo: (p.get('codigo') || p.get('veiculo')).toUpperCase() };
    } catch (_) { /* nao e URL */ }
    const codigo = bruto.toUpperCase();
    if (/^EST-\d+$/.test(codigo)) return { tipo: 'estoque', codigo };
    if (/^(MAQ|SER|TER)-\d+$/.test(codigo)) return { tipo: 'frota', codigo };
    return { tipo: 'desconhecido', codigo };
}

const NUMEROS = {
    um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, meio: 0.5, meia: 0.5
};
const PARADAS = new Set(['de', 'da', 'do', 'em', 'um', 'no', 'na', 'ao', 'dar', 'baixa', 'baixar', 'lancar', 'lanca', 'registrar', 'retirar', 'tirar', 'saida', 'usar', 'usei', 'colocar',
    'coloquei', 'trocar', 'troquei', 'para', 'pra', 'pro', 'com', 'sem', 'por', 'que', 'uma', 'uns', 'umas', 'dos', 'das', 'nos', 'nas',
    'estoque', 'item', 'itens', 'unidade', 'unidades', 'peca', 'pecas', 'maquina', 'veiculo', 'frota', 'litro', 'litros', 'metro', 'metros']);

const raiz = (t) => (t.length > 4 && t.endsWith('s') ? t.slice(0, -1) : t);
const tokens = (s) => norm(s).replace(/[^a-z0-9-]+/g, ' ').split(' ').filter(Boolean);

function quantidadeDoTexto(texto) {
    const limpo = norm(texto).replace(/\b(est|maq|ser|ter)-\d+\b/g, ' ');
    const m = limpo.match(/(\d+(?:[.,]\d+)?)/);
    if (m) return Number(m[1].replace(',', '.'));
    for (const t of tokens(limpo)) if (NUMEROS[t] !== undefined) return NUMEROS[t];
    return null;
}

function pontuar(textoTokens, alvoTexto) {
    const alvo = tokens(alvoTexto).filter(t => t.length >= 2 && !PARADAS.has(t)).map(raiz);
    if (!alvo.length) return 0;
    const presentes = new Set(textoTokens.map(raiz));
    const acertos = alvo.filter(t => presentes.has(t)).length;
    // mais palavras batendo vence; nome inteiro falado desempata
    return acertos ? acertos + (acertos === alvo.length ? 0.5 : 0) : 0;
}

function melhor(lista, pontos) {
    const ord = lista.map(x => ({ x, p: pontos(x) })).filter(o => o.p > 0).sort((a, b) => b.p - a.p);
    if (!ord.length) return { escolhido: null, empatados: [] };
    const empatados = ord.filter(o => o.p === ord[0].p).map(o => o.x);
    return { escolhido: empatados.length === 1 ? ord[0].x : null, empatados };
}

// "dar baixa em 2 filtros de oleo na pa carregadeira" -> { quantidade, item, frota, funcionario }
// "entregar 1 luva para o Rafael" -> funcionario Rafael (EPI)
export function interpretarComandoBaixa(texto, itens = [], frotas = [], funcionarios = []) {
    const tks = tokens(texto);
    const codigos = new Set(tks.map(t => t.toUpperCase()));

    // o que vem depois do ultimo "na/no/pra/para/..." e o destino (maquina ou pessoa); antes e o item
    const n = norm(texto);
    const seps = [...n.matchAll(/\b(na|no|nas|nos|pra|pro|para|maquina|trator|caminhao|funcionario)\b/g)];
    const corte = seps.length ? seps[seps.length - 1].index : -1;
    const primeiroSep = seps.length ? seps[0].index : -1;
    const parteItem = primeiroSep > 0 ? tokens(n.slice(0, primeiroSep)) : tks;
    const parteDestino = corte > 0 ? tokens(n.slice(primeiroSep)) : tks;

    let item = itens.find(it => it.codigoInterno && codigos.has(String(it.codigoInterno).toUpperCase())) || null;
    let itensAmbiguos = [];
    if (!item) {
        const r = melhor(itens, it => pontuar(parteItem, `${it.nome} ${it.codigoProduto || ''}`));
        item = r.escolhido;
        itensAmbiguos = item ? [] : r.empatados;
    }

    let frota = frotas.find(f => f.codigo && codigos.has(String(f.codigo).toUpperCase())) || null;
    let frotasAmbiguas = [];
    if (!frota) {
        const r = melhor(frotas, f => pontuar(parteDestino, `${f.modelo || ''} ${f.placa || ''} ${f.apelido || ''}`));
        frota = r.escolhido;
        frotasAmbiguas = frota ? [] : r.empatados;
    }

    let funcionario = null;
    let funcionariosAmbiguos = [];
    {
        const r = melhor(funcionarios, f => pontuar(parteDestino, f.nome || ''));
        funcionario = r.escolhido;
        funcionariosAmbiguos = funcionario ? [] : r.empatados;
    }

    return { quantidade: quantidadeDoTexto(texto), item, frota, funcionario, itensAmbiguos, frotasAmbiguas, funcionariosAmbiguos };
}
