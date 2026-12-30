// Regras puras da entrada de nota fiscal no estoque (sem DOM, testaveis no node).

export const normalizar = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const digitos = v => String(v ?? '').replace(/\D/g, '');
const arredondar = (n, casas = 6) => Number(Number(n || 0).toFixed(casas));

// "2", "2,5", "1.234,56" e "2 BD" (a IA as vezes junta a unidade)
export function numeroNota(valor) {
    if (typeof valor === 'number') return Number.isFinite(valor) ? valor : 0;
    const m = String(valor ?? '').replace(/\s/g, '').match(/-?\d[\d.,]*/);
    if (!m) return 0;
    const t = m[0].includes(',') ? m[0].replace(/\./g, '').replace(',', '.') : m[0];
    return Number(t) || 0;
}

const CFOP_SEM_MERCADORIA = /^[1-7](?:90[1-9]|91[2-9]|92[0-5])$/; // remessa, conserto, comodato, vasilhame, entrega futura
const NCM_MADEIRA = /^44(?:01|03|04|06|07)/;
const TEXTO_SERVICO = /^(?:SERVICOS?|FRETE|ALUGUEL|LOCACAO|CONSERTO|RECAPAGEM|MANUTENCAO)\b|MAO DE OBRA|PRESTACAO DE SERVICO/;

/** Para onde vai cada linha da nota: 'estoque' ou o motivo de ficar so no Financeiro. */
export function destinoProdutoNota(produto = {}) {
    const cfop = digitos(produto.cfop), ncm = digitos(produto.ncm), texto = normalizar(produto.descricao);
    if (/933$/.test(cfop) || /^0+$/.test(ncm) || TEXTO_SERVICO.test(texto)) return { destino: 'fora', motivo: 'serviço' };
    if (/^2716/.test(ncm)) return { destino: 'fora', motivo: 'energia' };
    if (CFOP_SEM_MERCADORIA.test(cfop)) return { destino: 'fora', motivo: 'remessa, sem compra' };
    if (NCM_MADEIRA.test(ncm) || /\b(?:TORAS?|TORETES?)\b/.test(texto)) return { destino: 'fora', motivo: 'madeira: fica no Pátio' };
    return { destino: 'estoque', motivo: '' };
}

export const CATEGORIAS_ESTOQUE = ['ESCRITÓRIO', "EPI'S", 'CORREIAS INDUSTRIAIS', 'SERRAS E FACAS P/ PICADOR', 'PEÇAS', 'FILTROS', 'LUBRIFICANTES', 'DIESEL', 'HIGIENE', 'OUTROS'];
const REGRAS_CATEGORIA = [
    ['FILTROS', /\bFILTROS?\b|ELEMENTO FILTRANTE/, 'termo de filtro'],
    ['CORREIAS INDUSTRIAIS', /CORREIA|ESTEIRA|ROLETE/, 'termo de correia/esteira'],
    ['PEÇAS', /ROLAMENTO|PARAFUSO|\bPORCAS?\b|MANCAL|\bBOMBA|VALVULA|\bPECAS?\b|ACESSORIO|MANGUEIRA|RETENTOR|CILINDRO|ENGRENAGEM|\bCORRENTE|\bBUCHA|ARRUELA|ABRACADEIRA|VEDA|\bJUNTA\b|BATERIA|\bPNEU|\bCARTER|\bBICO\b/, 'peça ou acessório'],
    ['LUBRIFICANTES', /LUBRIFIC|GRAXA|\b\d{1,2}W-?\d{2}\b|FLUIDO (?:DE FREIO|HIDRAULICO|P)/, 'termo de lubrificante/óleo'],
    ['DIESEL', /DIESEL|GASOLINA|ETANOL|COMBUSTIVEL/, 'combustível'],
    ['LUBRIFICANTES', /\bOLEOS?\b/, 'termo de lubrificante/óleo'],
    ['SERRAS E FACAS P/ PICADOR', /\bSERRAS?\b|\bFACAS?\b|LAMINA|DISCO DE CORTE/, 'termo de corte'],
    ["EPI'S", /\bEPIS?\b|CAPACETE|\bLUVAS?\b|OCULOS|PROTETOR AURICULAR|BOTINA|MASCARA/, 'equipamento de proteção'],
    ['HIGIENE', /PAPEL HIGIENICO|SABAO|SABONETE|DETERGENTE|LIMPEZA|DESINFETANTE/, 'higiene/limpeza'],
    ['ESCRITÓRIO', /\bPAPEL\b|CANETA|TONER|IMPRESSORA|CARTUCHO/, 'material de escritório']
];
export function classificarProdutoNota(descricao) {
    const texto = normalizar(descricao);
    const regra = REGRAS_CATEGORIA.find(([, padrao]) => padrao.test(texto));
    return regra ? { categoria: regra[0], confianca: 'alta', motivo: regra[2] } : { categoria: 'OUTROS', confianca: 'revisar', motivo: 'nenhuma palavra-chave encontrada' };
}

const UNIDADE_LITRO = new Set(['L', 'LITRO', 'LITROS', 'LTS']);
/** Litros em cada embalagem comprada. duvida = o texto da nota nao deixa claro. */
export function litrosPorEmbalagem(descricao, unidade) {
    const texto = normalizar(descricao), un = normalizar(unidade).replace(/\W/g, '');
    if (UNIDADE_LITRO.has(un)) return { litros: 1, duvida: false };
    const caixa = texto.match(/\b(\d{1,3})\s*X\s*(\d+(?:[.,]\d+)?)\s*(ML|L|LT|LTS|LITROS?)\b/);
    if (caixa) return { litros: arredondar(numeroNota(caixa[1]) * numeroNota(caixa[2]) / (caixa[3] === 'ML' ? 1000 : 1)), duvida: false };
    const volume = texto.match(/\b(\d+(?:[.,]\d+)?)\s*(ML|LTS?|LITROS?|L)\b/);
    if (volume) {
        const litros = arredondar(numeroNota(volume[1]) / (volume[2] === 'ML' ? 1000 : 1));
        return { litros, duvida: un === 'LT' && litros > 1 }; // LT pode ser litro ou lata
    }
    if (un === 'LT') return { litros: 1, duvida: false };
    if (/BALDE/.test(texto) || ['BD', 'BALDE'].includes(un)) return { litros: 20, duvida: true };
    if (/TAMBOR/.test(texto) || ['TB', 'TAMBOR'].includes(un)) return { litros: 200, duvida: true };
    return { litros: 1, duvida: true };
}

/** Codigo do produto NAQUELE fornecedor: "001" de um nao e o "001" do outro. */
export function chaveProdutoFornecedor(cnpj, codigo) {
    const raiz = digitos(cnpj).slice(0, 8), cod = normalizar(codigo);
    return raiz.length === 8 && cod ? `${raiz}:${cod}` : '';
}

const PALAVRAS_FRACAS = new Set(['DE', 'DA', 'DO', 'P', 'PARA', 'COM', 'E', 'UN', 'L', 'LT', 'LTS', 'ML', 'BALDE', 'BD', 'GALAO', 'TAMBOR', 'CX', 'PC']);
const palavras = texto => [...new Set(normalizar(texto).replace(/\b\d+(?:[.,]\d+)?\s*(?:ML|LTS?|LITROS?|L|KG)\b/g, ' ').split(/[^A-Z0-9]+/).filter(p => p && !PALAVRAS_FRACAS.has(p)))];
export function semelhancaProduto(a, b) {
    const pa = palavras(a), pb = palavras(b);
    if (!pa.length || !pb.length) return 0;
    const [menor, maior] = pa.length <= pb.length ? [pa, new Set(pb)] : [pb, new Set(pa)];
    if (menor.some(p => /\d/.test(p) && !maior.has(p))) return 0; // oleo 46 nao e oleo 68
    return menor.filter(p => maior.has(p)).length / menor.length;
}

/** Item do estoque que corresponde ao produto. So 'certa' vem marcado como reconhecido. */
export function casarProdutoComEstoque(produto, cnpj, estoque = []) {
    const chave = chaveProdutoFornecedor(cnpj, produto.codigo);
    const lembrado = chave && estoque.find(i => (i.comprasFornecedor || []).some(c => c.chave === chave));
    if (lembrado) return { item: lembrado, certeza: 'certa', fator: Number(lembrado.comprasFornecedor.find(c => c.chave === chave).fator) || 0 };
    const nome = normalizar(produto.descricao);
    const igual = estoque.find(i => normalizar(i.nome) === nome);
    if (igual) return { item: igual, certeza: 'certa', fator: 0 };
    if (/DIESEL/.test(nome) && classificarProdutoNota(nome).categoria === 'DIESEL') { // qualquer diesel vai para o tanque que ja existe
        const tanques = estoque.filter(i => i.categoria === 'DIESEL' && /DIESEL/.test(normalizar(i.nome)));
        if (tanques.length === 1) return { item: tanques[0], certeza: 'parecido', fator: 0 };
    }
    const parecido = estoque.map(item => ({ item, nota: semelhancaProduto(item.nome, nome) })).filter(x => x.nota >= 0.6).sort((a, b) => b.nota - a.nota)[0];
    return parecido ? { item: parecido.item, certeza: 'parecido', fator: 0 } : { item: null, certeza: 'novo', fator: 0 };
}

const DIAS_NOTA_ANTIGA = 30;
// quantidade x preco tem de dar o total da linha (tolera arredondamento de centavos)
const contaFecha = (quantidade, unitario, total) => !(total > 0) || Math.abs(quantidade * unitario - total) <= Math.max(0.05, total * 0.005);
/**
 * Linhas da nota para a pessoa confirmar (nada entra no estoque sem confirmacao).
 * semDuvida = tudo reconhecido: basta confirmar.
 * nota: { cnpj, numero, emitente, dataEmissao, doXml, produtos }
 * opcoes: { hoje, movimentos } — movimentos servem so para avisar que a nota ja entrou.
 */
export function prepararItensNota(nota = {}, estoque = [], opcoes = {}) {
    const linhas = (nota.produtos || []).map((p, indice) => {
        const quantidade = numeroNota(p.quantidade);
        const total = numeroNota(p.valorTotal ?? p.valor);
        const unitario = numeroNota(p.valorUnitario) || (quantidade > 0 ? total / quantidade : 0);
        const { destino, motivo } = destinoProdutoNota(p);
        const achado = destino === 'estoque' ? casarProdutoComEstoque(p, nota.cnpj, estoque) : { item: null, certeza: 'novo', fator: 0 };
        const categoria = achado.item?.categoria || classificarProdutoNota(p.descricao).categoria;
        const embalagem = categoria === 'LUBRIFICANTES' ? litrosPorEmbalagem(p.descricao, p.unidade) : { litros: 1, duvida: false };
        const linha = {
            contaErrada: !contaFecha(quantidade, unitario, total),
            indice, numeroItem: Number(p.item) || indice + 1, codigo: p.codigo || '', descricao: normalizar(p.descricao), ncm: p.ncm || '',
            unidade: normalizar(p.unidade) || 'UN', quantidade, unitario, total: total || arredondar(quantidade * unitario, 2), destino, motivo, categoria,
            itemId: achado.item?.id || '', certeza: achado.certeza, fator: achado.fator || embalagem.litros
        };
        linha.conferir = destino === 'estoque' && (achado.certeza !== 'certa' || categoria === 'DIESEL' || !(quantidade > 0) || (embalagem.duvida && !achado.fator) || !contaFecha(quantidade, unitario, total));
        return linha;
    });
    const doEstoque = linhas.filter(l => l.destino === 'estoque');
    const avisos = [];
    if (doEstoque.length && !nota.doXml) avisos.push('Itens lidos do PDF: confira as quantidades.');
    if (doEstoque.some(l => l.contaErrada)) avisos.push('Em um item, quantidade × preço não dá o total da nota. Confira.');
    const somaItens = linhas.reduce((s, l) => s + l.total, 0);
    if (doEstoque.length && !nota.doXml && nota.valor > 0 && Math.abs(somaItens - nota.valor) > Math.max(1, nota.valor * 0.02)) avisos.push('A soma dos itens lidos não bate com o valor da nota.');
    const dias = nota.dataEmissao && opcoes.hoje ? (new Date(`${opcoes.hoje}T12:00:00`) - new Date(`${String(nota.dataEmissao).slice(0, 10)}T12:00:00`)) / 864e5 : 0;
    if (doEstoque.length && dias > DIAS_NOTA_ANTIGA) avisos.push('Nota antiga: confira se a mercadoria já não foi contada no estoque.');
    const numero = String(nota.numero || '').replace(/^0+/, ''), emitente = normalizar(nota.emitente);
    const entrou = numero && emitente && (opcoes.movimentos || []).find(m => {
        const obs = normalizar(m.observacao);
        return new RegExp(`NF-E 0*${numero}\\b`).test(obs) && obs.includes(emitente);
    });
    if (doEstoque.length && entrou) avisos.push('Esta nota já tem entrada no estoque.');
    return { linhas, avisos, paraEstoque: doEstoque.length, semDuvida: doEstoque.length > 0 && !avisos.length && doEstoque.every(l => !l.conferir) };
}

export function conversaoLinhaNota(linha) {
    const fator = Number(linha.fator) > 0 ? Number(linha.fator) : 1;
    return { quantidade: arredondar(linha.quantidade * fator), unitario: arredondar(linha.unitario / fator) };
}

/**
 * Como o item fica depois da entrada. precoAtual = preco por unidade de saldo (por litro, no lubrificante).
 * Sem preco anterior, vale o da nota; com preco, media ponderada pelo saldo. Diesel usa o ultimo preco (igual ao tanque).
 */
export function itemAposEntradaNota(atual = {}, linha, { precoAtual = 0, chaveFornecedor = '', nota = {}, agora = '' } = {}) {
    const entrada = conversaoLinhaNota(linha);
    const saldo = Number(atual.quantidade || 0), base = Math.max(saldo, 0);
    const quantidade = arredondar(saldo + entrada.quantidade);
    const unitario = !(precoAtual > 0) || !(entrada.unitario > 0) || linha.categoria === 'DIESEL'
        ? (entrada.unitario || precoAtual || 0)
        : arredondar((base * precoAtual + entrada.quantidade * entrada.unitario) / (base + entrada.quantidade));
    const novo = { ...atual, quantidade, unitario, atualizadoEm: agora };
    if (nota.numero) novo.ultimaNotaFiscal = String(nota.numero);
    if (nota.emitente) {
        const compra = {
            data: String(nota.dataEmissao || agora).slice(0, 10), fornecedor: nota.emitente, cnpj: digitos(nota.cnpj), nota: String(nota.numero || ''),
            quantidade: linha.quantidade, unidade: linha.unidade || 'UN', preco: linha.unitario, precoSaldo: entrada.unitario
        };
        novo.compras = [compra, ...(atual.compras || [])].sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 10);
    }
    if (linha.codigo) novo.codigoProduto = atual.codigoProduto || linha.codigo;
    if (linha.categoria === 'LUBRIFICANTES') {
        novo.litrosPorGalao = Number(atual.litrosPorGalao) || (Number(linha.fator) > 1 ? Number(linha.fator) : 20);
        novo.precoGalao = arredondar(unitario * novo.litrosPorGalao, 4);
        novo.quantidadeGaloes = arredondar(quantidade / novo.litrosPorGalao, 4);
    }
    if (chaveFornecedor) {
        novo.comprasFornecedor = [{ chave: chaveFornecedor, fator: Number(linha.fator) || 1 }, ...(atual.comprasFornecedor || []).filter(c => c.chave !== chaveFornecedor)].slice(0, 20);
    }
    return novo;
}

/** Ultima compra do item: do historico ou, nos itens antigos, da ultima entrada registrada. */
export function ultimaCompraItem(item = {}, movimentos = []) {
    if (item?.compras?.length) return item.compras[0];
    const mov = movimentos.filter(m => m.itemId === item?.id && normalizar(m.tipo) === 'ENTRADA' && Number(m.quantidade) > 0)
        .sort((a, b) => String(b.criadoEm || b.data || '').localeCompare(String(a.criadoEm || a.data || '')))[0];
    if (!mov) return null;
    const emitente = String(mov.observacao || '').match(/NF-e\s+([^\s·]+).*?·\s*([^·]+)\s*·/i);
    return {
        data: mov.data || String(mov.criadoEm || '').slice(0, 10), fornecedor: emitente ? emitente[2].trim() : '', cnpj: '', nota: emitente ? emitente[1] : '',
        quantidade: Number(mov.quantidade), unidade: ['LUBRIFICANTES', 'DIESEL'].includes(item.categoria) ? 'L' : 'UN', preco: Number(mov.unitario || 0), precoSaldo: Number(mov.unitario || 0)
    };
}
export function textoUltimaCompra(compra) {
    if (!compra) return '';
    const data = /^\d{4}-\d{2}-\d{2}/.test(compra.data || '') ? compra.data.slice(0, 10).split('-').reverse().join('/') : '';
    const preco = compra.preco > 0 ? `R$ ${Number(compra.preco).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por ${compra.unidade}` : '';
    const quantidade = `${Number(compra.quantidade || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${compra.unidade}`;
    return [data, compra.fornecedor || 'fornecedor não informado', quantidade, preco].filter(Boolean).join(' · ');
}

/** Identidade da nota nos lancamentos do estoque: a mesma nota gera os mesmos ids e nao entra duas vezes. */
export function identidadeNotaEstoque(nota = {}) {
    const chave = digitos(nota.chave);
    if (chave.length === 44) return chave;
    const numero = digitos(nota.numero).replace(/^0+/, ''), cnpj = digitos(nota.cnpj);
    if (numero && cnpj) return `${cnpj}_${digitos(nota.serie) || '0'}_${numero}`;
    return String(nota.financeiroId || '').replace(/[^\w-]/g, '');
}
