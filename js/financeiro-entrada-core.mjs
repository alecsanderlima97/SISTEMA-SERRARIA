// Regras puras da entrada de documentos do Financeiro (sem tela e sem banco), para dar para testar.

// Só estes identificadores provam sozinhos que dois lançamentos são o mesmo documento.
// CNPJ, número do documento e nosso número se repetem entre boletos diferentes do mesmo fornecedor,
// e a chave da NF-e se repete entre as parcelas da mesma nota.
export function identificadorProvaDuplicidade(id = '', ehNotaFiscal = false) {
    if (/^(linha|barcode):/.test(id)) return true;
    return ehNotaFiscal && /^(nfe|num):/.test(id);
}

// Junta o que veio da nuvem com o que mudou neste navegador e ainda não estava na resposta.
// protegidos: ids gravados/pendentes aqui; excluidos: ids apagados aqui durante a consulta.
export function mesclarNuvemComLocal(nuvem = [], locais = [], protegidos = new Set(), excluidos = new Set()) {
    const mapa = new Map(nuvem.filter(item => !excluidos.has(item.id)).map(item => [item.id, item]));
    locais.forEach(item => {
        if (item?.id && protegidos.has(item.id) && !excluidos.has(item.id)) mapa.set(item.id, item);
    });
    return [...mapa.values()];
}

// Executa a tarefa em vários itens ao mesmo tempo, com limite, sem parar se um falhar.
export async function executarEmParalelo(itens = [], limite = 3, tarefa) {
    const resultados = new Array(itens.length);
    let proximo = 0;
    const trabalhar = async () => {
        while (proximo < itens.length) {
            const indice = proximo++;
            try {
                resultados[indice] = { ok: true, valor: await tarefa(itens[indice], indice) };
            } catch (erro) {
                resultados[indice] = { ok: false, erro };
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhar));
    return resultados;
}

// Compara arquivos do computador com os documentos já guardados.
// 'sim' = conteúdo idêntico; 'provavel' = registro antigo sem assinatura, mas mesmo nome e tamanho; 'nao' = fora do sistema.
export function compararArquivosComSistema(arquivos = [], documentos = []) {
    const porHash = new Map();
    const porNome = new Map();
    const chaveNome = doc => `${String(doc.nome || '').trim().toLowerCase()}|${Number(doc.tamanho || 0)}`;
    documentos.forEach(doc => {
        const hash = String(doc.hash || '').toLowerCase();
        if (hash) { if (!porHash.has(hash)) porHash.set(hash, doc); }
        else if (doc.nome && Number(doc.tamanho) > 0 && !porNome.has(chaveNome(doc))) porNome.set(chaveNome(doc), doc);
    });
    const vistos = new Set();
    return arquivos.map(arquivo => {
        const hash = String(arquivo.hash || '').toLowerCase();
        const repetidoNaPasta = Boolean(hash && vistos.has(hash));
        if (hash) vistos.add(hash);
        const igual = hash ? porHash.get(hash) : null;
        const provavel = igual ? null : porNome.get(chaveNome(arquivo));
        return { arquivo, repetidoNaPasta, situacao: igual ? 'sim' : (provavel ? 'provavel' : 'nao'), documento: igual || provavel || null };
    });
}

// O e-mail só pode ser marcado como lançado quando TODOS os anexos válidos entraram.
export function emailTotalmenteLancado(chavesValidas = [], concluidas = new Set()) {
    return chavesValidas.length > 0 && chavesValidas.every(chave => concluidas.has(chave));
}

const soDigitos = v => String(v ?? '').replace(/\D/g, '');
const centavos = v => Math.round(Number(v || 0) * 100);

// Chave de 44 digitos: da leitura ou do nome do arquivo (o DANFE costuma vir com ela no nome).
export function chaveNotaFiscal(item = {}) {
    const lida = soDigitos(item.ia?.chaveNfe);
    if (lida.length === 44) return lida;
    for (const doc of [item.documento, ...(item.documentosVinculados || [])]) {
        const m = String(doc?.nome || '').match(/(?:^|\D)(\d{44})(?:\D|$)/);
        if (m) return m[1];
    }
    return '';
}

export function notaVeioDoXml(item = {}) {
    return /^XML/i.test(item.ia?.fonteVencimento || '');
}

// A mesma nota em dois arquivos: mesma chave ou, sem chave, mesmo CNPJ, numero e valor.
export function mesmaNotaFiscal(a = {}, b = {}) {
    const chaveA = chaveNotaFiscal(a), chaveB = chaveNotaFiscal(b);
    if (chaveA && chaveB) return chaveA === chaveB;
    const numero = i => soDigitos(i.ia?.numeroDocumento).replace(/^0+/, '');
    const cnpj = i => soDigitos(i.ia?.cnpj);
    return Boolean(numero(a) && cnpj(a).length === 14 && centavos(a.valor) > 0
        && numero(a) === numero(b) && cnpj(a) === cnpj(b) && centavos(a.valor) === centavos(b.valor));
}

const temLigacao = i => Boolean(i.processoVinculoId || i.vinculoRomaneioId || i.entradaEstoqueEm);
/**
 * XML e PDF da mesma nota viram um registro so. Devolve { fica, sai } ou null quando nao da para juntar
 * com seguranca (dois ja conferidos, ou os dois com vinculos). Valem os dados do XML; o que ja foi
 * conferido por uma pessoa nao muda.
 */
export function unirXmlComPdf(a, b) {
    if (!a || !b || a.id === b.id || notaVeioDoXml(a) === notaVeioDoXml(b) || !mesmaNotaFiscal(a, b)) return null;
    const xml = notaVeioDoXml(a) ? a : b, pdf = xml === a ? b : a;
    const peso = i => (i.conferenciaStatus !== 'pendente' ? 2 : 0) + (temLigacao(i) ? 1 : 0);
    const [fica, sai] = peso(xml) > peso(pdf) ? [xml, pdf] : [pdf, xml];
    if (sai.conferenciaStatus !== 'pendente' || temLigacao(sai)) return null;
    const novo = { ...fica, ia: { ...(pdf.ia || {}), ...(xml.ia || {}) }, leituraErro: '', leituraFalhou: null };
    if (fica.conferenciaStatus === 'pendente') {
        ['tipo', 'descricao', 'valor', 'dataEmissao', 'situacaoDocumento', 'geraCobranca', 'pago', 'pagoEm'].forEach(c => { if (xml[c] !== undefined) novo[c] = xml[c]; });
        if (xml.pagoOrigem) novo.pagoOrigem = xml.pagoOrigem;
        novo.vencimento = '';
    }
    if (!novo.emailOrigem && sai.emailOrigem) novo.emailOrigem = sai.emailOrigem;
    novo.documento = pdf.documento || xml.documento || null; // na tela abre o PDF; o XML fica anexado
    novo.documentosVinculados = [...(fica.documentosVinculados || []), sai.documento, ...(sai.documentosVinculados || [])].filter(Boolean);
    return { fica: novo, sai };
}

const diasEntre = (a, b) => (a && b ? Math.abs(new Date(`${a}T12:00:00`) - new Date(`${b}T12:00:00`)) / 864e5 : Infinity);
/**
 * De qual nota e o boleto? So liga sozinho quando ha UMA nota que serve no nivel mais forte.
 * candidatas: { id, confianca, dias, valor, cobrado } — cobrado = soma dos boletos que ja estao na nota.
 */
export function notaDoBoleto(boleto = {}, candidatas = []) {
    const cabe = c => !(centavos(c.valor) > 0) || centavos(c.cobrado) + centavos(boleto.valor) <= centavos(c.valor) * 1.05;
    for (const nivel of ['alta', 'media', 'baixa']) {
        const doNivel = candidatas.filter(c => c.confianca === nivel);
        if (!doNivel.length) continue;
        const servem = doNivel.filter(c => cabe(c) && (nivel === 'alta' || (c.dias ?? Infinity) <= 45));
        return servem.length === 1 ? servem[0].id : '';
    }
    return '';
}

/**
 * De qual conta e o comprovante? So liga sozinho quando ha UM candidato.
 * comp e contas: { id, valor, cnpj, fornecedor, data, codigo, classe, pago } — data da conta ja paga = dia do pagamento.
 */
export function contaDoComprovante(comp = {}, contas = []) {
    const porCodigo = comp.codigo ? contas.filter(c => c.codigo === comp.codigo) : [];
    if (porCodigo.length === 1) return { certeza: 'certa', ids: [porCodigo[0].id], motivo: 'mesmo código do boleto' };
    const mesmoFornecedor = c => (comp.cnpj && c.cnpj ? comp.cnpj === c.cnpj : Boolean(comp.fornecedor && comp.fornecedor === c.fornecedor));
    const iguais = contas.filter(c => centavos(comp.valor) > 0 && centavos(c.valor) === centavos(comp.valor) && mesmoFornecedor(c)
        && !(comp.codigo && c.codigo) && diasEntre(comp.data, c.data) <= (c.pago ? 3 : 45));
    const boletos = iguais.filter(c => c.classe === 'boleto');
    const candidatos = boletos.length ? boletos : iguais; // com boleto, a nota do mesmo valor vem junto pelo vinculo dela
    if (!candidatos.length) return { certeza: 'nenhuma', ids: [], motivo: '' };
    const motivo = 'mesmo fornecedor e valor';
    if (candidatos.length === 1) return { certeza: 'certa', ids: [candidatos[0].id], motivo };
    const porData = candidatos.map(c => ({ id: c.id, dias: diasEntre(comp.data, c.data) })).sort((a, b) => a.dias - b.dias);
    // parcelas iguais: vale a que vence perto do pagamento, se a outra esta longe
    if (porData[0].dias <= 5 && porData[1].dias >= 20) return { certeza: 'certa', ids: [porData[0].id], motivo: `${motivo}, vencimento mais próximo` };
    return { certeza: 'duvida', ids: porData.slice(0, 3).map(c => c.id), motivo };
}

/**
 * Qual cobranca do processo o comprovante quita. Uma nota pode ter varias parcelas: um comprovante baixa UMA.
 * cobrancas: { id, valor, data, pago, comprovanteId }. diretaId = a que a pessoa escolheu.
 */
export function cobrancaQuitadaPeloComprovante(comp = {}, cobrancas = [], diretaId = '') {
    const direta = cobrancas.find(c => c.id === diretaId);
    if (direta) return direta.pago ? '' : direta.id;
    if (cobrancas.some(c => c.pago && (c.comprovanteId === comp.id || centavos(c.valor) === centavos(comp.valor)))) return '';
    const abertas = cobrancas.filter(c => !c.pago);
    const iguais = abertas.filter(c => centavos(c.valor) === centavos(comp.valor));
    if (iguais.length) return iguais.sort((a, b) => (diasEntre(comp.data, a.data) - diasEntre(comp.data, b.data)) || 0)[0].id;
    return abertas.length === 1 ? abertas[0].id : '';
}

/**
 * Qual arquivo o botao com o nome do tipo abre, e quais vieram junto.
 * Vale o que esta escrito no botao: "Boleto" nunca abre o comprovante preso a ele.
 */
export function arquivoPrincipalDoLancamento(tipo = '', documentos = []) {
    const nome = String(tipo || '').toUpperCase();
    const classe = /COMPROVANTE|RECIBO/.test(nome) ? 'comprovante' : /BOLETO/.test(nome) ? 'boleto' : /NOTA|CUPOM|\bNF/.test(nome) ? 'nota' : 'outro';
    const aceitas = { nota: ['nota_fiscal', 'xml'], boleto: ['boleto'], comprovante: ['comprovante'] }[classe] || [];
    const cat = doc => String(doc?.categoria || 'outro').toLowerCase();
    const principal = aceitas.map(c => documentos.find(doc => cat(doc) === c)).find(Boolean)
        || documentos.find(doc => ['outro', 'auto'].includes(cat(doc)))
        || (classe === 'outro' ? documentos.find(doc => cat(doc) !== 'comprovante') : null)
        || null;
    return { principal, outros: documentos.filter(doc => doc !== principal) };
}

const RE_COMBUSTIVEL = /DIESEL|GASOLINA|ETANOL|COMBUSTIVEL/;
const RE_TORA = /\b(?:TORAS?|TORETES?)\b/;
const textoProduto = p => String(p?.descricao || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
// Emitente e numero da nota: a chave da NF-e vale mais que o texto lido do PDF.
function emitenteNumeroNota(nota = {}) {
    const chave = chaveNotaFiscal(nota);
    return chave
        ? { cnpj: chave.slice(6, 20), numero: Number(chave.slice(25, 34)) }
        : { cnpj: soDigitos(nota.ia?.cnpj), numero: Number(soDigitos(nota.ia?.numeroDocumento)) || 0 };
}
export const dataNotaAVista = (nota = {}) => String(nota.dataEmissao || nota.emissao || nota.pagoEm || '').slice(0, 10);

/**
 * Notas pagas a vista que sao um gasto por si so. Fica de fora o que ja esta nas contas:
 * boleto ligado a nota, abastecimento em posto lancado pela Frota e copia da mesma nota.
 * Nota emitida pela propria serraria (venda) nunca e gasto.
 */
export function notasAVistaForaDasContas(notas = [], contas = [], cnpjProprio = '') {
    const processos = new Set(contas.map(c => c.processoVinculoId).filter(Boolean));
    const postos = contas.filter(c => c.origem === 'FROTAS_ABASTECIMENTO_POSTO');
    const raizPropria = soDigitos(cnpjProprio).slice(0, 8);
    const vistas = new Set();
    return notas.filter(nota => {
        const { cnpj, numero } = emitenteNumeroNota(nota);
        if (nota.vinculoRomaneioId || (raizPropria && cnpj.slice(0, 8) === raizPropria)) return false;
        if (processos.has(nota.processoVinculoId)) return false;
        if (cnpj && numero) {
            const identidade = `${cnpj}:${numero}:${centavos(nota.valor)}`;
            if (vistas.has(identidade)) return false;
            vistas.add(identidade);
        }
        const produtos = nota.ia?.produtos || [];
        if (produtos.length && !produtos.some(p => RE_COMBUSTIVEL.test(textoProduto(p)))) return true;
        const posto = postos.findIndex(c => centavos(c.valor) === centavos(nota.valor)
            && Math.abs(new Date(`${c.vencimento}T12:00:00`) - new Date(`${dataNotaAVista(nota)}T12:00:00`)) <= 3 * 864e5);
        if (posto < 0) return true;
        postos.splice(posto, 1); // um abastecimento responde por uma nota
        return false;
    });
}

/** Nota so de tora: o gasto ja entra nas despesas pelas cargas recebidas no Patio. */
export function notaSoDeTora(nota = {}) {
    const produtos = nota.ia?.produtos || [];
    return produtos.length > 0 && produtos.every(p => /^4403/.test(soDigitos(p.ncm)) || RE_TORA.test(textoProduto(p)));
}
