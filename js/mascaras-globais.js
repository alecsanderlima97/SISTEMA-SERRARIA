// Máscaras globais (todas as telas): R$ nos campos de valor, % nas taxas, e CPF/CNPJ/telefone/CEP.
// - Valores e % são formatados ao SAIR do campo (não atrapalha a digitação).
// - Leitura: window.numeroBR(texto) entende "1800000", "1.800.000", "1.800.000,50", "R$ 6,19", "9,30%" e "6.40".
// - Um campo fica fora com data-mascara="off". Campos de texto livre (obs, nome, descrição...) nunca são tocados.
(function () {
    function numeroBR(v) {
        if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
        let t = String(v ?? '').trim().replace(/[^\d,.-]/g, '');
        if (!t || t === '-' ) return 0;
        if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
        else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');
        const n = Number(t);
        return Number.isFinite(n) ? n : 0;
    }
    window.numeroBR = numeroBR;

    const MOEDA_RE = /(valor|pre[cç]o|preco|custo|unitario|unit[aá]rio|sal[aá]rio|rh-vale|desconto|acr[eé]scimo|r\$)/i;
    // nunca é dinheiro: quantidades e medidas
    const QTD_RE = /(qtd|quant|pecas|pe[cç]as|m3|m³|vol|altura|largura|comp|espess|esp\b|peso|km|litro|\bl\b|horas|dias|parcela|cupim|amarra|camada|capacidade|nivel|n[ií]vel|metros?)/i;
    const PCT_RE = /(taxa|percent|porcent|margem|rendimento|%)/i;
    const TEXTO_RE = /(obs|descri|nome|destino|requisi|cnpj|cpf|endere|instagram|telefone|whats|cargo|texto|retirado|cidade|placa|motorista|email|cep|busca|search|numero|n[uú]mero|codigo|c[oó]digo|ie\b|senha|usuario|chave|lote|nota)/i;
    const ehLivre = el => !el || el.tagName !== 'INPUT' || el.readOnly || el.disabled || el.dataset.mascara === 'off'
        || !['text', ''].includes((el.getAttribute('type') || 'text').toLowerCase());

    function rotulo(el) {
        const lab = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`) : null;
        return `${el.id || ''} ${el.name || ''} ${el.placeholder || ''} ${(lab || el.closest('label'))?.textContent || ''}`;
    }
    function tipoMascara(el) {
        if (ehLivre(el)) return '';
        if (el.dataset.mascara) return el.dataset.mascara;
        const r = rotulo(el);
        const idNome = `${el.id || ''} ${el.name || ''}`;
        if (/cpf|cnpj|documento/i.test(idNome) && !/obs/i.test(idNome)) return /cnpj/i.test(idNome) ? 'cnpj' : (/cpf/i.test(idNome) ? 'cpf' : 'doc');
        if (/(telefone|celular|whats|fone|contato)/i.test(idNome) && !/email|nome/i.test(idNome)) return 'tel';
        if (/(^|[^a-z])cep|cep(\s|$)/i.test(idNome)) return 'cep';
        if (TEXTO_RE.test(idNome)) return '';
        const idDinheiro = /(valor|pre[cç]o|preco|custo|unitario|sal[aá]rio)/i.test(idNome);
        if (!idDinheiro && QTD_RE.test(idNome) || (!idDinheiro && QTD_RE.test(el.placeholder || '') && !/R\$/.test(el.placeholder || ''))) return '';
        if (PCT_RE.test(r) && !/R\$/.test(el.placeholder || '')) return 'pct';
        if (MOEDA_RE.test(r) || /R\$|0,00/.test(el.placeholder || '') || (/(adicional|ajuste|frete)/i.test(r) && /R\$/.test(r))) return 'moeda';
        return '';
    }

    const brl = n => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    const parseavel = v => /^[\sR$\d.,%-]+$/.test(String(v)) && /\d/.test(String(v));
    const digitos = v => String(v || '').replace(/\D/g, '');
    const fmtDoc = d => (d.length <= 11
        ? d.slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
        : d.slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2'));
    const fmtTel = d => { d = d.slice(0, 11); if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2'); return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2'); };
    const fmtCep = d => d.slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2');

    function formatarAoSair(el) {
        const tipo = tipoMascara(el);
        const v = el.value;
        if (!tipo || String(v).trim() === '') return;
        let novo = v;
        if (tipo === 'moeda' && parseavel(v)) novo = brl(numeroBR(v));
        else if (tipo === 'pct' && parseavel(v)) novo = `${numeroBR(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`;
        else return;
        if (novo !== v) { el.value = novo; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
    }
    // Máscara ao vivo de dinheiro: milhar aparece enquanto digita; centavos só depois da vírgula.
    // "1800000" -> "R$ 1.800.000"   "1800000,5" -> "R$ 1.800.000,5"   (ao sair: "R$ 1.800.000,50")
    function mascaraMoedaAoVivo(el, ev) {
        if (!el || /[a-z]/i.test(String(el.value).replace(/R\$/g, ''))) return;
        let raw = String(el.value || '');
        if (ev?.data === '.' && !raw.includes(',')) { const i = raw.lastIndexOf('.'); raw = raw.slice(0, i) + ',' + raw.slice(i + 1); }
        let caret = el.selectionStart ?? raw.length;
        // apagou só um separador (ponto de milhar): apaga o dígito antes dele
        if (ev?.inputType === 'deleteContentBackward' && el.dataset.mascaraAnterior) {
            const dig = t => t.replace(/[^\d,]/g, '');
            if (dig(raw) === dig(el.dataset.mascaraAnterior) && caret > 0) {
                let i = caret - 1;
                while (i >= 0 && !/\d/.test(raw[i])) i--;
                if (i >= 0) { raw = raw.slice(0, i) + raw.slice(i + 1); caret = i; }
            }
        }
        const contaAntes = raw.slice(0, caret).replace(/[^\d,]/g, '').length;
        const neg = raw.includes('-');
        const semR = raw.replace(/R\$/g, '');
        const temVirgula = semR.includes(',');
        const [parteInt, ...resto] = semR.split(',');
        let int = parteInt.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        const dec = resto.join('').replace(/\D/g, '').slice(0, 2);
        if (!int && !temVirgula && !neg) { el.value = ''; el.dataset.mascaraAnterior = ''; return; }
        if (!int && temVirgula) int = '0';
        const intFmt = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
        const novo = `R$ ${neg ? '-' : ''}${intFmt}${temVirgula ? ',' + dec : ''}`;
        el.dataset.mascaraAnterior = novo;
        if (novo === el.value) return;
        el.value = novo;
        // devolve o cursor para depois do mesmo número de dígitos
        let pos = 0, cont = 0;
        while (pos < novo.length && cont < contaAntes) { if (/[\d,]/.test(novo[pos])) cont++; pos++; }
        if (contaAntes === 0) pos = 3 + (neg ? 1 : 0);
        try { if (document.activeElement === el) el.setSelectionRange(pos, pos); } catch (_) { /* ok */ }
    }
    function mascaraPctAoVivo(el, ev) {
        let raw = String(el.value || '');
        if (ev?.data === '.' && !raw.includes(',')) raw = raw.replace(/\.(?=[^.]*$)/, ',');
        const [i, ...r] = raw.replace(/[^\d,-]/g, '').split(',');
        const novo = i + (raw.includes(',') ? ',' + r.join('').slice(0, 2) : '');
        if (novo !== el.value) el.value = novo;
    }
    window.mascaraMoedaAoVivo = mascaraMoedaAoVivo;

    function mascararDigitando(el, ev) {
        const tipo = tipoMascara(el);
        if (tipo === 'moeda') { mascaraMoedaAoVivo(el, ev); return; }
        if (tipo === 'pct') { mascaraPctAoVivo(el, ev); return; }
        if (!['cpf', 'cnpj', 'doc', 'tel', 'cep'].includes(tipo)) return;
        if (/[a-z@]/i.test(el.value)) return; // e-mail ou texto (ex.: campo "contato" com e-mail): não mexe
        const d = digitos(el.value);
        if (!d) return;
        const novo = tipo === 'tel' ? fmtTel(d) : tipo === 'cep' ? fmtCep(d) : tipo === 'cpf' ? fmtDoc(d.slice(0, 11)) : fmtDoc(d);
        if (novo !== el.value) el.value = novo;
    }
    function prepararTeclado(el) {
        const tipo = tipoMascara(el);
        if (!tipo || el.dataset.mascaraPronta) return;
        el.dataset.mascaraPronta = '1';
        if (!el.getAttribute('inputmode')) el.setAttribute('inputmode', ['moeda', 'pct'].includes(tipo) ? 'decimal' : 'numeric');
        if (['moeda', 'pct'].includes(tipo) && !el.placeholder) el.placeholder = tipo === 'moeda' ? 'R$ 0,00' : '0,00%';
    }

    document.addEventListener('focusin', e => { if (e.target.tagName === 'INPUT') prepararTeclado(e.target); });
    document.addEventListener('focusout', e => { if (e.target.tagName === 'INPUT') formatarAoSair(e.target); }, true);
    document.addEventListener('input', e => { if (e.target.tagName === 'INPUT' && e.isTrusted) mascararDigitando(e.target, e); });
    window.aplicarMascaraCampo = formatarAoSair;
})();
