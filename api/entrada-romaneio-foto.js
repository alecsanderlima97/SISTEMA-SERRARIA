const { exigirUsuario } = require('./_firebase-auth');

const INSTRUCOES = `Leia a imagem de um romaneio de entrada de toras de serraria, inclusive escrita manual. Retorne somente JSON válido.
Schema: {"romaneioNum":"","data":"YYYY-MM-DD ou vazio","fornecedor":"","motorista":"","placa":"","caminhao":"","madeira":"","comprimentoM":null,"larguraM":null,"alturasEsquerda":[null,null,null,null],"alturasDireita":[null,null,null,null],"duvidas":["campos incertos"],"observacao":""}
Transcreva sem inventar. Valores de medida no papel costumam estar em centímetros: converta para metros apenas quando isso estiver claro (ex.: 720 cm = 7.20 m). Campos vazios devem ficar vazios/null. Placa ilegível não deve ser adivinhada. A altura da carroceria vem dos pontos anotados em cada lado; largura e comprimento vêm dos campos LAR. e COMP.`;

function jsonResposta(texto) {
    const inicio = texto.indexOf('{');
    const fim = texto.lastIndexOf('}');
    if (inicio < 0 || fim <= inicio) throw new Error('A IA não retornou os campos do romaneio.');
    return JSON.parse(texto.slice(inicio, fim + 1));
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido.' });
    try {
        const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
        if (!await exigirUsuario(req, body)) return res.status(401).json({ error: 'Sessão inválida. Entre novamente.' });
        const imagem = String(body.imagem || '');
        const match = imagem.match(/^data:(image\/(?:jpeg|png|webp));base64,([\s\S]+)$/i);
        if (!match || imagem.length > 6 * 1024 * 1024) return res.status(400).json({ error: 'Envie uma foto JPG, PNG ou WEBP de até 4 MB.' });
        const key = process.env.OPENAI_API_KEY;
        if (!key) return res.status(503).json({ error: 'Leitura indisponível: serviço de imagem não configurado no servidor.' });
        const modelRequest = model => fetch('https://api.openai.com/v1/responses', {
            method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
                model,
                instructions: INSTRUCOES,
                input: [{ role: 'user', content: [
                    { type: 'input_text', text: 'Extraia os dados desta imagem para a prévia de conferência.' },
                    { type: 'input_image', image_url: imagem, detail: 'high' }
                ] }]
            })
        });
        let response = await modelRequest(process.env.OPENAI_VISION_MODEL || 'gpt-6.1-terra');
        let data = await response.json().catch(() => ({}));
        const modelError = String(data.error?.message || '');
        if (!response.ok && /deprecated|deprecat|does not exist|not found|retired/i.test(modelError)) {
            response = await modelRequest('gpt-6.1-terra');
            data = await response.json().catch(() => ({}));
        }
        if (!response.ok) return res.status(502).json({ error: data.error?.message || 'Falha ao ler a imagem.' });
        const text = data.output_text || (data.output || []).flatMap(item => item.content || []).map(part => part.text || '').join('\n');
        return res.status(200).json({ dados: jsonResposta(text) });
    } catch (error) {
        console.error('entrada-romaneio-foto:', error?.message || error);
        return res.status(500).json({ error: 'Não foi possível ler o romaneio. Tente outra foto ou preencha manualmente.' });
    }
};
