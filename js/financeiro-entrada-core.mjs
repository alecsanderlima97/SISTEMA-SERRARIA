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
