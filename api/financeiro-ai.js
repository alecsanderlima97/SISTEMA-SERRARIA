const { exigirUsuario } = require('./_firebase-auth');
// precos de referencia do gpt-5-mini (estimativa de custo exibida no sistema)
const OPENAI_INPUT_USD_PER_1M = 0.25;
const OPENAI_OUTPUT_USD_PER_1M = 2.00;

function calcularCustoEstimadoOpenAI(usage = {}) {
    const inputTokens = Number(usage.input_tokens || 0);
    const outputTokens = Number(usage.output_tokens || 0);
    const totalTokens = Number(usage.total_tokens || inputTokens + outputTokens);
    return {
        inputTokens,
        outputTokens,
        totalTokens,
        estimatedCostUsd:
            (inputTokens / 1000000) * OPENAI_INPUT_USD_PER_1M +
            (outputTokens / 1000000) * OPENAI_OUTPUT_USD_PER_1M
    };
}

function extrairTextoOpenAI(data) {
    if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
    const textos = [];
    for (const item of data.output || []) {
        for (const content of item.content || []) {
            if (typeof content.text === 'string' && content.text.trim()) textos.push(content.text.trim());
        }
    }
    return textos.join('\n').trim();
}

function extrairJson(texto) {
    const limpo = String(texto || '').replace(/^```json/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
    const inicio = limpo.indexOf('{');
    const fim = limpo.lastIndexOf('}');
    if (inicio >= 0 && fim > inicio) return JSON.parse(limpo.slice(inicio, fim + 1));
    return JSON.parse(limpo);
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Metodo nao permitido.' });
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) return res.status(500).json({ error: 'OPENAI_API_KEY nao configurada na Vercel.' });

    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        if (!(await exigirUsuario(req, body))) return res.status(401).json({ error: 'Sessao invalida. Entre novamente no sistema.' });
        const textoDocumento = String(body.textoDocumento || '').slice(0, 14000);
        const imagemDocumento = String(body.imagemDocumento || '');
        const nomeArquivo = String(body.nomeArquivo || 'documento');
        const sugestaoLocal = body.sugestaoLocal || {};
        if ((!textoDocumento || textoDocumento.length < 20) && !imagemDocumento) {
            return res.status(400).json({ error: 'Texto/imagem do documento insuficiente para analise por IA.' });
        }
        const conteudoUsuario = [{
            type: 'input_text',
            text: JSON.stringify({
                nomeArquivo,
                sugestaoLocal,
                textoDocumento,
                formatoResposta: {
                    tipo: 'BOLETO|IMPOSTO|NOTA FISCAL|CONTA|COMPROVANTE|DOCUMENTO',
                    descricao: 'texto curto para lista',
                    fornecedor: '',
                    cnpj: '',
                    vencimento: 'yyyy-mm-dd ou vazio',
                    confiancaData: 'alta|media|baixa',
                    fonteVencimento: 'rotulo VENCIMENTO, linha digitavel, imagem ou vazio',
                    emissao: 'yyyy-mm-dd ou vazio',
                    numeroDocumento: '',
                    chaveNfe: 'chave de acesso da NF-e, normalmente 44 digitos, ou vazio',
                    linhaDigitavel: 'linha digitavel completa do boleto ou vazio',
                    codigoBarras: 'codigo de barras completo ou vazio',
                    banco: '',
                    nossoNumero: '',
                    valor: 0,
                    produtos: [{ codigo: '', descricao: '', ncm: '', cfop: '', unidade: '', quantidade: 0, valorUnitario: 0, valorTotal: 0 }],
                    categoriaSugerida: '',
                    pastaSugerida: 'BOLETOS|IMPOSTOS|NOTAS-FISCAIS|COMPROVANTES|IGNORADOS',
                    confianca: 'alta|media|baixa',
                    observacao: ''
                }
            })
        }];
        if (imagemDocumento.startsWith('data:image/')) {
            conteudoUsuario.push({
                type: 'input_image',
                image_url: imagemDocumento,
                detail: 'high'
            });
        }

        const modelo = process.env.OPENAI_MODEL || 'gpt-5-mini';
        const payload = {
            model: modelo,
            ...(/^(gpt-5|o\d)/.test(modelo) ? { reasoning: { effort: 'minimal' } } : {}),
            text: { format: { type: 'json_object' } },
            instructions: [
                'Voce extrai dados financeiros de documentos brasileiros para um sistema de serraria.',
                'Responda somente JSON valido, sem markdown.',
                'Nao invente valores. Se nao encontrar, use vazio ou 0 e marque confianca baixa.',
                'Datas devem estar em ISO yyyy-mm-dd. Valores em numero decimal.',
                'Nunca use a data de emissao, processamento, movimento, competencia, pagamento ou vencimento de outro campo como vencimento.',
                'Para vencimento, procure primeiro o rotulo VENCIMENTO/DATA DE VENCIMENTO/PAGAVEL. Se houver mais de uma data possivel ou o rotulo nao estiver legivel, deixe vencimento vazio, use confiancaData baixa e explique o conflito em observacao.',
                'Nao deduza vencimento somando dias a outra data e nao corrija uma data apenas porque parece antiga ou futura.',
                'Classifique tipo como BOLETO, IMPOSTO, NOTA FISCAL, CONTA, COMPROVANTE ou DOCUMENTO.',
                'Para boleto, o valor principal deve vir de (=) VALOR DO DOCUMENTO, VALOR COBRADO, VALOR A PAGAR ou da linha digitavel; nao use juros, multa, mora, desconto, abatimento ou quantidade como valor.',
                'Para boleto, fornecedor deve ser o BENEFICIARIO/CEDENTE, nunca o PAGADOR.',
                'Para nota fiscal, extraia fornecedor/emitente, cnpj do emitente, numeroDocumento, chaveNfe, valorTotal e produtos quando existirem.',
                'Em produtos, copie cada linha da tabela de produtos da nota: codigo, descricao completa, ncm, cfop, unidade, quantidade, valorUnitario e valorTotal da linha, como numeros decimais. Quantidade x valorUnitario deve dar valorTotal; se uma coluna estiver ilegivel, use 0 naquele campo e confianca baixa. Nunca invente linhas.',
                'Para boleto, extraia linhaDigitavel, codigoBarras, banco e nossoNumero somente quando estiverem legiveis. Nunca invente identificadores.',
                'Comprovante de pagamento (PIX, TED, pagamento de boleto, autenticacao bancaria) e tipo COMPROVANTE: use a data do pagamento em emissao e o valor pago; vencimento vazio. fornecedor e cnpj sao de quem RECEBEU (beneficiario/favorecido/recebedor), nunca de quem pagou; copie linhaDigitavel/codigoBarras se estiverem impressos.',
                'ATENCAO: boleto em aberto costuma ter impresso "Comprovante de Entrega", "Recibo do Pagador" e "Autenticacao mecanica" — isso NAO e comprovante de pagamento. So use COMPROVANTE se houver prova de pagamento feito (valor pago, data do pagamento, pagamento efetuado/realizado, PIX/transferencia enviada). Boleto com vencimento e valor do documento e tipo BOLETO.',
                'Se o texto vier vazio ou ruim, leia a imagem do documento.',
                'Documento com BENEFICIARIO, NOSSO NUMERO, LOCAL DE PAGAMENTO ou VALOR DO DOCUMENTO e boleto (tipo BOLETO), mesmo que o numero do documento cite a nota (ex.: NFE019456-3/3); nesse caso coloque o numero da nota em numeroDocumento.'
            ].join(' '),
            input: [{ role: 'user', content: conteudoUsuario }]
        };

        const response = await fetch('https://api.openai.com/v1/responses', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
        });

        const rawText = await response.text();
        let data = {};
        try { data = rawText ? JSON.parse(rawText) : {}; } catch { data = {}; }
        if (!response.ok) {
            return res.status(response.status).json({
                error: data.error?.message || rawText || 'Falha ao consultar OpenAI.',
                status: response.status
            });
        }

        const resposta = extrairJson(extrairTextoOpenAI(data));
        return res.status(200).json({
            dados: resposta,
            model: payload.model,
            usage: calcularCustoEstimadoOpenAI(data.usage)
        });
    } catch (error) {
        return res.status(500).json({ error: error.message || 'Erro interno na analise financeira por IA.' });
    }
};
