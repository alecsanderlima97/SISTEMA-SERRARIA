import { db, auth, validarSenhaOperacional, collection, getDocs, doc, getDoc, deleteDoc, updateDoc } from './firebase-init.js';

const listaHistorico = document.getElementById('listaHistorico');
const filtroCliente = document.getElementById('filtroHistoricoCliente');
const filtroTipo = document.getElementById('filtroHistoricoTipo');

let romaneiosCache = [];
let subprodutosCache = [];
const clientesHistoricoCache = new Map();
let historicoSelecionados = new Set();
let acaoPendente = null; // 'editar' ou 'excluir'
let cargaPendenteId = null;
let tipoPendente = 'madeira'; // 'madeira' ou 'subprodutos'

function numeroHistorico(item) {
    const texto = String(item.numero || item.numeroCarga || item.romaneio || item.romaneioCliente || '');
    const numero = Number((texto.match(/\d+/g) || []).join(''));
    return Number.isFinite(numero) ? numero : Number.MAX_SAFE_INTEGER;
}

function normalizarTipoSubprodutoHistorico(tipo) {
    const texto = String(tipo || '').trim();
    const chave = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
    return chave === 'PO DE SERRA' ? 'Po de Serra' : texto;
}

function dataHistoricoIso(item, tipo) {
    return tipo === 'subprodutos'
        ? String(item.data || item.criadoEm || '')
        : String(item.logistica?.dataCarregamento || item.data || item.dataCriacao || item.criadoEm || '');
}

function ordenarHistoricoRelatorio(a, b, tipo) {
    const data = dataHistoricoIso(a, tipo).localeCompare(dataHistoricoIso(b, tipo));
    return data || numeroHistorico(a) - numeroHistorico(b);
}

function ordenarHistoricoConformeFiltro(a, b, tipo) {
    const resultado = ordenarHistoricoRelatorio(a, b, tipo);
    return (document.getElementById('filtroHistoricoOrdem')?.value || 'recentes') === 'recentes' ? -resultado : resultado;
}

function atualizarContadorHistorico() {
    const el = document.getElementById('histRelContador');
    if (el) el.textContent = `${historicoSelecionados.size} selecionado(s)`;
}

async function obterClienteDoRomaneioHistorico(romaneio = {}) {
    try {
        const id = String(romaneio.clienteId || '').trim();
        if (id && clientesHistoricoCache.has(id)) return clientesHistoricoCache.get(id);

        if (id) {
            const clienteSnap = await getDoc(doc(db, 'clientes', id));
            if (clienteSnap.exists()) {
                const cliente = { id: clienteSnap.id, ...clienteSnap.data() };
                clientesHistoricoCache.set(id, cliente);
                return cliente;
            }
        }

        if (clientesHistoricoCache.size === 0) {
            const clientesSnap = await getDocs(collection(db, 'clientes'));
            clientesSnap.forEach(clienteDoc => clientesHistoricoCache.set(clienteDoc.id, { id: clienteDoc.id, ...clienteDoc.data() }));
        }

        const nome = String(romaneio.cliente || '').trim().toUpperCase();
        return [...clientesHistoricoCache.values()].find(cliente => String(cliente.nome || '').trim().toUpperCase() === nome) || {};
    } catch (error) {
        console.warn('Nao foi possivel buscar o cliente do romaneio:', error);
        return {};
    }
}

function preencherProdutosHistorico(tipo) {
    const select = document.getElementById('filtroHistoricoProduto');
    if (!select) return;
    const atual = select.value;
    const produtos = tipo === 'subprodutos'
        ? subprodutosCache.map(item => item.tipo)
        : romaneiosCache.flatMap(item => (item.pacotes || []).map(p => p.produtoNome || p.tipoMadeira));
    const unicos = [...new Set(produtos.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    select.innerHTML = '<option value="">Todos os produtos</option>' + unicos.map(item => `<option value="${item}">${item}</option>`).join('');
    select.value = unicos.includes(atual) ? atual : '';
}

window.toggleHistoricoRelatorio = function(id, checked) {
    if (checked) historicoSelecionados.add(id);
    else historicoSelecionados.delete(id);
    atualizarContadorHistorico();
};

window.toggleTodosHistoricoRelatorio = function(checked) {
    document.querySelectorAll('.check-historico-relatorio').forEach(input => {
        input.checked = checked;
        if (checked) historicoSelecionados.add(input.dataset.id);
        else historicoSelecionados.delete(input.dataset.id);
    });
    atualizarContadorHistorico();
};

function gerarHtmlDocumentoSubproduto(r) {
    return `
        <div class="doc-header">
            <div>
                <img src="logo.png" alt="VANMARTE" class="doc-logo" onerror="this.style.display='none'">
                <div style="margin-top:10px; color:#334155; font-size:13px;">
                    <strong>Venda de Subprodutos</strong><br>
                    Cliente: ${r.cliente || '-'}<br>
                    Documento: ${r.documento || '-'}
                </div>
            </div>
            <div class="doc-title">
                <h1>${r.cliente || 'Comprador'} - ${r.romaneio || r.romaneioCliente || '-'}</h1>
                <p><strong>Recibo</strong></p>
            </div>
        </div>
        <div class="doc-grid">
            <div class="doc-card">
                <h3>Dados do Cliente</h3>
                <p><strong>Cliente:</strong> ${r.cliente || '-'}</p>
                <p><strong>CPF/CNPJ:</strong> ${r.documento || '-'}</p>
                <p><strong>IE:</strong> ${r.ie || '-'}</p>
                <p><strong>Endereco:</strong> ${r.logradouro || '-'}</p>
                <p><strong>Cidade/Estado:</strong> ${r.cidadeEstado || '-'}</p>
            </div>
            <div class="doc-card">
                <h3>Transporte</h3>
                <p><strong>Data:</strong> ${r.data ? new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}</p>
                <p><strong>Motorista:</strong> ${r.motorista || '-'}</p>
                <p><strong>Caminhao:</strong> ${r.caminhao || '-'}</p>
                <p><strong>Placas:</strong> ${r.placaCaminhao || '-'} ${r.placaCarreta ? `/ ${r.placaCarreta}` : ''}</p>
            </div>
        </div>
        <table class="doc-table">
            <thead><tr><th>Subproduto</th><th>Unidade</th><th>Quantidade</th><th>Valor Unitario</th><th>Total</th></tr></thead>
            <tbody><tr><td><strong>${r.tipo || '-'}</strong></td><td>${r.unidade || '-'}</td><td>${Number(r.quantidade || 0).toLocaleString('pt-BR')}</td><td>R$ ${Number(r.valorUnitario || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td><td class="doc-money">R$ ${Number(r.total || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td></tr></tbody>
        </table>
        <div class="doc-signatures"><div>Assinatura do Motorista</div><div>Assinatura do Recebedor</div></div>
    `;
}

window.subprodutoDocActions = {
    current: null,
    set(record) {
        this.current = record;
        window.modalDetalhesActions = this;
        const botaoEmail = document.getElementById('btnModalEnviarEmail');
        if (botaoEmail) botaoEmail.style.display = 'none';
    },
    print() {
        if (!this.current) return;
        const docName = window.DocActions.buildDocumentName([this.current.cliente, this.current.romaneio || this.current.romaneioCliente]);
        window.DocActions.printHtml({ title: docName, contentHtml: gerarHtmlDocumentoSubproduto(this.current) });
    },
    pdf() {
        if (!this.current) return;
        const docName = window.DocActions.buildDocumentName([this.current.cliente, this.current.romaneio || this.current.romaneioCliente]);
        return window.DocActions.downloadPdf({ title: docName, filename: docName, contentHtml: gerarHtmlDocumentoSubproduto(this.current) });
    },
    whatsapp() {
        if (!this.current) return;
        const docName = window.DocActions.buildDocumentName([this.current.cliente, this.current.romaneio || this.current.romaneioCliente]);
        return window.DocActions.sendWhatsApp({ title: docName, filename: docName, message: `Segue o recibo de subprodutos ${docName}.`, contentHtml: gerarHtmlDocumentoSubproduto(this.current) });
    }
};

function formatarDataHistorico(valor) {
    if (!valor) return '-';
    if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
        return new Date(`${valor}T12:00:00`).toLocaleDateString('pt-BR');
    }
    const data = new Date(valor);
    return Number.isNaN(data.getTime()) ? '-' : data.toLocaleDateString('pt-BR');
}

async function renderizarHistorico() {
    if(!listaHistorico) return;
    const tipoAtivo = filtroTipo ? filtroTipo.value : 'madeira';
    if (tipoAtivo === 'paletes') { await window.HistoricoPaletes?.render(listaHistorico, filtroCliente?.value || ''); return; }
    atualizarCabecalhoHistorico(tipoAtivo);
    listaHistorico.innerHTML = `<tr><td colspan="${tipoAtivo === 'subprodutos' ? 7 : 6}" style="text-align:center;"><span class="saw-loader" aria-hidden="true"></span> Carregando...</td></tr>`;
    
    try {
        if (tipoAtivo === 'madeira') {
            const snap = await getDocs(collection(db, 'romaneios'));
            romaneiosCache = [];
            snap.forEach((doc) => {
                romaneiosCache.push({ id: doc.id, ...doc.data() });
            });

            // Ordenar mais recentes primeiro
            romaneiosCache.sort((a, b) => new Date(b.dataCriacao || b.criadoEm || b.id) - new Date(a.dataCriacao || a.criadoEm || a.id));
        } else {
            const snap = await getDocs(collection(db, 'vendas_subprodutos'));
            subprodutosCache = [];
            snap.forEach((doc) => {
                const venda = { id: doc.id, ...doc.data() };
                venda.tipo = normalizarTipoSubprodutoHistorico(venda.tipo);
                subprodutosCache.push(venda);
            });

            // Ordenar mais recentes primeiro
            subprodutosCache.sort((a, b) => new Date(b.data || b.criadoEm || b.id) - new Date(a.data || a.criadoEm || a.id));
        }

        preencherProdutosHistorico(tipoAtivo);
        aplicarFiltro();
    } catch (error) {
        console.error("Erro histórico:", error);
        listaHistorico.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--danger-color);">Erro ao carregar dados.</td></tr>';
    }
}

function atualizarCabecalhoHistorico(tipoAtivo) {
    const header = listaHistorico?.closest('table')?.querySelector('thead tr');
    if (!header) return;
    if (tipoAtivo === 'subprodutos') {
        header.innerHTML = `
            <th>Romaneio Nº</th>
            <th>Data</th>
            <th>Cliente</th>
            <th>Caminhão / Motorista</th>
            <th>Volume Total</th>
            <th>Valor Total</th>
            <th>Ações</th>
        `;
        return;
    }
    header.innerHTML = `
        <th>Romaneio Nº</th>
        <th>Data</th>
        <th>Cliente</th>
        <th>Volume Total</th>
        <th>Valor Total</th>
        <th>Ações</th>
    `;
}

function aplicarFiltro() {
    const tipoAtivo = filtroTipo ? filtroTipo.value : 'madeira';
    const termo = (filtroCliente ? filtroCliente.value : '').toLowerCase();
    const produto = document.getElementById('filtroHistoricoProduto')?.value || '';
    const inicio = document.getElementById('histRelDataInicio')?.value || '';
    const fim = document.getElementById('histRelDataFim')?.value || '';

    if (tipoAtivo === 'paletes') { window.HistoricoPaletes?.render(listaHistorico, termo, false); return; }
    const header = listaHistorico?.closest('table')?.querySelector('thead tr');
    if (header && !header.querySelector('.check-todos-historico')) {
        header.insertAdjacentHTML('afterbegin', '<th><input class="check-todos-historico" type="checkbox" onchange="window.toggleTodosHistoricoRelatorio(this.checked)"></th>');
    }
    
    if (!listaHistorico) return;
    listaHistorico.innerHTML = '';
    
    if (tipoAtivo === 'madeira') {
        const filtrados = romaneiosCache.filter(r => {
            const texto = `${r.cliente || ''} ${r.numero || ''} ${r.numeroCarga || ''}`.toLowerCase();
            const data = dataHistoricoIso(r, 'madeira').slice(0, 10);
            const produtos = (r.pacotes || []).map(p => p.produtoNome || p.tipoMadeira || '').join(' ');
            return (!termo || texto.includes(termo)) && (!produto || produtos.includes(produto))
                && (!inicio || data >= inicio) && (!fim || data <= fim);
        }).sort((a, b) => ordenarHistoricoConformeFiltro(a, b, 'madeira'));

        if(filtrados.length === 0) {
            listaHistorico.innerHTML = `<tr><td colspan="6" style="text-align:center;">Nenhum romaneio de madeira encontrado.</td></tr>`;
            return;
        }

        filtrados.forEach(r => {
            const tr = document.createElement('tr');
            
            const numero = r.numero || r.numeroCarga || '-';
            const data = formatarDataHistorico(r.logistica?.dataCarregamento || r.data || r.dataCriacao || r.criadoEm);
            const cliente = r.cliente || '-';
            
            const volume = volumeRomaneioHistorico(r);
            const valor = valorRomaneioHistorico(r);

            tr.innerHTML = `
                <td style="text-align:center;"><input type="checkbox" class="check-historico-relatorio" data-id="${r.id}" ${historicoSelecionados.has(r.id) ? 'checked' : ''} onclick="event.stopPropagation()" onchange="window.toggleHistoricoRelatorio('${r.id}', this.checked)"></td>
                <td><strong>${numero}</strong></td>
                <td>${data}</td>
                <td>${cliente}</td>
                <td>${volume.toLocaleString('pt-BR', { minimumFractionDigits: 3, maximumFractionDigits: 3 })} m³</td>
                <td style="color:#00ff88; font-weight:bold;">R$ ${valor.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                <td>
                    <div style="display: flex; gap: 8px; justify-content: center; align-items: center; white-space: nowrap;">
                        <button onclick="verDetalhesRomaneio('${r.id}')" class="btn-icon" style="color:var(--accent); font-size:1rem; padding: 4px;" title="Ver Detalhes">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        <button onclick="window.enviarEmailRomaneioHistorico('${r.id}')" class="btn-icon" style="color:#60a5fa; font-size:1rem; padding: 4px;" title="Enviar por e-mail">
                            <i class="fa-solid fa-envelope"></i>
                        </button>
                        <button onclick="window.iniciarEditarCarga('${r.id}')" class="btn-icon" style="color:var(--primary-color); font-size:1rem; padding: 4px;" title="Editar Carga">
                            <i class="fa-solid fa-pencil"></i>
                        </button>
                        <button onclick="window.iniciarExcluirCarga('${r.id}')" class="btn-icon" style="color:var(--danger-color); font-size:1rem; padding: 4px;" title="Excluir Carga">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            listaHistorico.appendChild(tr);
        });
    } else {
        const filtrados = subprodutosCache.filter(r => {
            const texto = `${r.cliente || ''} ${r.romaneio || ''} ${r.romaneioCliente || ''}`.toLowerCase();
            return (!termo || texto.includes(termo)) && (!produto || r.tipo === produto)
                && (!inicio || r.data >= inicio) && (!fim || r.data <= fim);
        }).sort((a, b) => ordenarHistoricoConformeFiltro(a, b, 'subprodutos'));

        if(filtrados.length === 0) {
            listaHistorico.innerHTML = `<tr><td colspan="7" style="text-align:center;">Nenhuma venda de subproduto encontrada.</td></tr>`;
            return;
        }

        filtrados.forEach(r => {
            const tr = document.createElement('tr');
            
            const numero = r.romaneio || r.romaneioCliente || '-';
            const dataStr = r.data ? new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR') : '-';
            const cliente = r.cliente || '-';
            const tipoSub = r.tipo || '-';
            const volumeStr = `${parseFloat(r.quantidade || 0).toFixed(2)} ${r.unidade || 'm³'}`;
            const valorTotal = r.total || 0;
            const transporteHtml = `
                <strong>${r.caminhao || '-'}</strong><br>
                <small style="color:#aaa;">Motorista: ${r.motorista || '-'}</small><br>
                <small style="color:#aaa;">Placa caminhão: ${r.placaCaminhao || '-'}</small><br>
                <small style="color:#aaa;">Placa carreta: ${r.placaCarreta || '-'}</small>
                ${r.dimensoesCaminhao ? `<br><small style="color:#aaa;">Dimensões: ${r.dimensoesCaminhao}</small>` : ''}
            `;

            tr.innerHTML = `
                <td style="text-align:center;"><input type="checkbox" class="check-historico-relatorio" data-id="${r.id}" ${historicoSelecionados.has(r.id) ? 'checked' : ''} onclick="event.stopPropagation()" onchange="window.toggleHistoricoRelatorio('${r.id}', this.checked)"></td>
                <td><strong>${numero}</strong></td>
                <td>${dataStr}</td>
                <td>${cliente} <br><small style="color:#aaa;">(${tipoSub})</small></td>
                <td>${transporteHtml}</td>
                <td>${volumeStr}</td>
                <td style="color:#00ff88; font-weight:bold;">R$ ${valorTotal.toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                <td>
                    <div style="display: flex; gap: 8px; justify-content: center; align-items: center; white-space: nowrap;">
                        <button onclick="verDetalhesRomaneio('${r.id}')" class="btn-icon" style="color:var(--accent); font-size:1rem; padding: 4px;" title="Ver Detalhes">
                            <i class="fa-solid fa-eye"></i>
                        </button>
                        <button onclick="window.iniciarExcluirCarga('${r.id}')" class="btn-icon" style="color:var(--danger-color); font-size:1rem; padding: 4px;" title="Excluir Venda">
                            <i class="fa-solid fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            listaHistorico.appendChild(tr);
        });
    }
    atualizarContadorHistorico();
}

window.enviarEmailRomaneioHistorico = async function(id) {
    const romaneio = romaneiosCache.find(item => item.id === id);
    if (!romaneio || typeof window.definirDocumentoRomaneioAtual !== 'function') {
        alert('Romaneio nao encontrado para envio.');
        return;
    }
    try {
        const cliente = await obterClienteDoRomaneioHistorico(romaneio);
        window.definirDocumentoRomaneioAtual(romaneio, {
            ...cliente,
            email: cliente.email || romaneio.clienteEmail || romaneio.emailCliente || romaneio.email || '',
            contato: cliente.contato || cliente.telefone || cliente.whatsapp || romaneio.clienteContato || romaneio.telefone || ''
        });
        window.romaneioDocActions.email();
    } catch (error) {
        console.error('Erro ao buscar contato do cliente:', error);
        alert('Nao foi possivel consultar o cadastro do cliente. Tente novamente.');
    }
};

window.verDetalhesRomaneio = async (id) => {
    const tipoAtivo = filtroTipo ? filtroTipo.value : 'madeira';
    const modal = document.getElementById('modalDetalhesRomaneio');
    const conteudo = document.getElementById('conteudoDetalhesRomaneio');
    
    if(!modal || !conteudo) return;

    modal.style.display = 'flex';
    conteudo.innerHTML = '<p>Carregando detalhes...</p>';

    if (tipoAtivo === 'subprodutos') {
        const r = subprodutosCache.find(x => x.id === id);
        if(!r) {
            conteudo.innerHTML = '<p style="color:var(--danger-color);">Registro não encontrado.</p>';
            return;
        }

        conteudo.innerHTML = `
            <div style="border-bottom: 1px dashed var(--border); padding-bottom: 20px;">
                <h3 style="color: var(--accent-color); margin-bottom: 15px; display: flex; align-items: center; gap: 8px;"><i class="fa-solid fa-leaf"></i> Venda de Subproduto - Detalhes</h3>
                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                    <div>
                        <p><strong>Cliente:</strong> ${r.cliente}</p>
                        <p><strong>Nº Nosso Romaneio:</strong> ${r.romaneio || '-'}</p>
                        <p><strong>Nº Romaneio Cliente:</strong> ${r.romaneioCliente || '-'}</p>
                        <p><strong>CPF/CNPJ:</strong> ${r.documento || '-'}</p>
                        <p><strong>Insc. Estadual:</strong> ${r.ie || '-'}</p>
                        <p><strong>Endereço:</strong> ${r.logradouro || '-'}</p>
                        <p><strong>Cidade/Estado:</strong> ${r.cidadeEstado || '-'}</p>
                    </div>
                    <div>
                        <p><strong>Data da Venda:</strong> ${r.data ? new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR') : '-'}</p>
                        <p><strong>Motorista:</strong> ${r.motorista || '-'}</p>
                        <p><strong>Caminhão:</strong> ${r.caminhao || '-'}</p>
                        <p><strong>Placa Caminhão:</strong> ${r.placaCaminhao || '-'}</p>
                        <p><strong>Placa Carreta:</strong> ${r.placaCarreta || '-'}</p>
                        <p><strong>Medidas H x L x C:</strong> ${r.medidas?.alt || 0}m x ${r.medidas?.larg || 0}m x ${r.medidas?.comp || 0}m</p>
                    </div>
                </div>
            </div>
            
            <div style="margin-top: 20px; padding: 15px; background: rgba(0,255,136,0.05); border-radius: 8px; border: 1px solid rgba(0,255,136,0.1);">
                <table style="width:100%; border-collapse: collapse; font-size: 0.95rem;">
                    <thead>
                        <tr style="border-bottom: 1px solid rgba(255,255,255,0.1); text-align: left;">
                            <th style="padding: 8px 0;">Subproduto</th>
                            <th>Unidade</th>
                            <th>Quantidade</th>
                            <th>Valor Unitário</th>
                            <th style="text-align: right;">Total Geral</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td style="padding: 8px 0; font-weight: bold; color: var(--accent-color);">${r.tipo}</td>
                            <td>${r.unidade}</td>
                            <td>${parseFloat(r.quantidade || 0).toFixed(2)}</td>
                            <td>R$ ${parseFloat(r.valorUnitario || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                            <td style="text-align: right; font-weight: bold; color: #00ff88;">R$ ${parseFloat(r.total || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        `;
        window.subprodutoDocActions.set(r);
        return;
    }

    const r = romaneiosCache.find(x => x.id === id);
    if(!r) {
        conteudo.innerHTML = '<p style="color:var(--danger-color);">Registro não encontrado.</p>';
        return;
    }

    // Gerar HTML dos detalhes
    let pacotesHtml = '';
    if(r.pacotes) {
        pacotesHtml = `
            <table class="package-table" style="margin-top:20px;">
                <thead>
                    <tr>
                        <th>Qualidade</th>
                        <th>Madeira</th>
                        <th>Qtd</th>
                        <th>Pçs/Pct</th>
                        <th>m³ Venda</th>
                        <th>Total Wood</th>
                    </tr>
                </thead>
                <tbody>
                    ${r.pacotes.map(p => `
                        <tr>
                            <td><span style="color:#00ff88; font-weight:bold;">${p.qualidade || 'PADRÃO'}</span></td>
                            <td>${p.produtoNome}<br><small>${p.medidas}</small></td>
                            <td>${p.qtdPacotes}</td>
                            <td>${p.pecasPorPacote}</td>
                            <td>${p.m3VendaTotal.toFixed(3)}</td>
                            <td>R$ ${p.valorTotalWood.toLocaleString('pt-BR')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    }

    conteudo.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; border-bottom: 1px dashed var(--border); padding-bottom: 20px;">
            <div>
                <p><strong>Cliente:</strong> ${r.cliente}</p>
                <p><strong>Nº Ordem:</strong> ${r.numero || r.numeroCarga}</p>
                <p><strong>Data Carreg.:</strong> ${r.logistica?.dataCarregamento || r.data}</p>
            </div>
            <div>
                <p><strong>Motorista:</strong> ${r.logistica?.motorista || '-'}</p>
                <p><strong>Placa:</strong> ${r.logistica?.placa || '-'}</p>
                <p><strong>Frete:</strong> R$ ${r.logistica?.valorFrete || 0} / m³</p>
            </div>
        </div>
        ${pacotesHtml}
        ${r.observacaoCarga ? `<div style="margin-top: 15px; padding: 10px; background: rgba(255,255,255,0.05); border-radius: 8px; border: 1px solid rgba(255,255,255,0.1);"><p style="margin:0; font-weight:bold; color:var(--warning);">Observação da Carga:</p><p style="margin: 5px 0 0 0; font-size:0.9rem; color:#eee; white-space:pre-wrap;">${r.observacaoCarga}</p></div>` : ''}
        <div style="margin-top: 20px; text-align: right; background: rgba(0,255,136,0.1); padding: 15px; border-radius: 8px;">
            <p style="font-size: 1.2rem; color: #00ff88; font-weight: 800; margin: 0;">TOTAL DA CARGA: R$ ${(r.financeiro?.totalGeral || r.valorFinal || 0).toLocaleString('pt-BR', {minimumFractionDigits: 2})}</p>
            <small>Taxa aplicada: ${r.financeiro?.taxaNF || 0}%</small>
        </div>
    `;
    if (typeof window.definirDocumentoRomaneioAtual === 'function') {
        const cliente = await obterClienteDoRomaneioHistorico(r);
        window.definirDocumentoRomaneioAtual(r, {
            ...cliente,
            email: cliente.email || r.clienteEmail || r.emailCliente || r.email || '',
            contato: cliente.contato || cliente.telefone || cliente.whatsapp || r.clienteContato || r.telefone || ''
        });
        window.modalDetalhesActions = window.romaneioDocActions;
    }
    atualizarContadorHistorico();
}

// Mesmo volume e valor da lista: romaneio antigo não tem pacotes, só o total.
function volumeRomaneioHistorico(r) {
    return r.pacotes ? r.pacotes.reduce((acc, p) => acc + Number(p.m3VendaTotal || 0), 0) : Number(r.volumeTotalItem || 0);
}
function valorRomaneioHistorico(r) {
    return Number((r.financeiro ? r.financeiro.totalGeral : r.valorFinal) || 0);
}

window.gerarRelatorioHistoricoMensal = function() {
    const R = window.Relatorio;
    const tipoAtivo = filtroTipo ? filtroTipo.value : 'madeira';
    const inicio = document.getElementById('histRelDataInicio')?.value || '';
    const fim = document.getElementById('histRelDataFim')?.value || '';
    const busca = (filtroCliente ? filtroCliente.value : '').trim();
    const termo = busca.toLowerCase();
    const produto = document.getElementById('filtroHistoricoProduto')?.value || '';
    if (tipoAtivo === 'paletes') return window.HistoricoPaletes?.relatorio(termo, inicio, fim);

    const doPeriodo = (r, texto, dataIso) => (historicoSelecionados.size === 0 || historicoSelecionados.has(r.id))
        && (!inicio || dataIso >= inicio) && (!fim || (dataIso && dataIso <= fim)) && (!termo || texto.toLowerCase().includes(termo));
    const comum = {
        periodo: R.periodo(inicio, fim),
        filtros: [busca ? `Busca: ${busca}` : '', produto ? `Produto: ${produto}` : '', historicoSelecionados.size ? 'Só as vendas marcadas' : '']
    };
    const porCliente = (itens, valor) => {
        const grupos = new Map();
        itens.forEach(r => {
            const nome = r.cliente || 'Sem cliente';
            if (!grupos.has(nome)) grupos.set(nome, { itens: [], valor: 0 });
            grupos.get(nome).itens.push(r);
            grupos.get(nome).valor += valor(r);
        });
        return [...grupos.entries()].sort((a, b) => b[1].valor - a[1].valor);
    };

    if (tipoAtivo === 'subprodutos') {
        const valor = r => Number(r.total || 0);
        const itens = subprodutosCache.filter(r => doPeriodo(r, `${r.cliente || ''} ${r.romaneio || ''} ${r.romaneioCliente || ''}`, String(r.data || '')) && (!produto || r.tipo === produto))
            .sort((a, b) => ordenarHistoricoConformeFiltro(a, b, 'subprodutos'));
        if (!itens.length) return alert('Nenhuma venda de subproduto neste período.');
        const total = itens.reduce((acc, r) => acc + valor(r), 0);
        const quantidade = lista => R.somarPorUnidade(lista, r => r.quantidade, r => r.unidade);
        return R.abrir({
            ...comum,
            titulo: 'Vendas de subprodutos',
            arquivo: `vendas-subprodutos-${inicio}-${fim}`,
            kpis: [{ rotulo: 'Vendas', valor: itens.length }, { rotulo: 'Quantidade', valor: quantidade(itens) }, { rotulo: 'Total', valor: R.moeda(total) }],
            secoes: [
                { titulo: 'Por cliente', colunas: ['Cliente', { t: 'Vendas', num: true }, { t: 'Quantidade', num: true }, { t: 'Valor', num: true }],
                    linhas: porCliente(itens, valor).map(([nome, g]) => [nome, g.itens.length, quantidade(g.itens), R.moeda(g.valor)]), total: ['Total', itens.length, quantidade(itens), R.moeda(total)] },
                { titulo: 'Vendas', colunas: ['Data', 'Romaneio', 'Cliente', 'Material', { t: 'Quantidade', num: true }, { t: 'Valor', num: true }],
                    linhas: itens.map(r => [R.data(r.data), r.romaneio, r.cliente, r.tipo, quantidade([r]), R.moeda(valor(r))]),
                    total: [{ v: 'Total', colunas: 4 }, quantidade(itens), R.moeda(total)] }
            ]
        });
    }

    const itens = romaneiosCache.filter(r => {
        const produtos = (r.pacotes || []).map(p => p.produtoNome || p.tipoMadeira || '').join(' ');
        return doPeriodo(r, `${r.cliente || ''} ${r.numero || ''} ${r.numeroCarga || ''}`, dataHistoricoIso(r, 'madeira').slice(0, 10)) && (!produto || produtos.includes(produto));
    }).sort((a, b) => ordenarHistoricoConformeFiltro(a, b, 'madeira'));
    if (!itens.length) return alert('Nenhuma venda de madeira serrada neste período.');
    const classes = {};
    itens.forEach(r => (r.pacotes || []).forEach(p => {
        const classe = classes[p.qualidade || 'Sem classe'] ||= { volume: 0, valor: 0, pacotes: 0 };
        classe.volume += Number(p.m3VendaTotal || 0);
        classe.valor += Number(p.valorTotalWood || 0);
        classe.pacotes += Number(p.qtdPacotes || 0);
    }));
    const m3 = valor => `${R.numero(valor, 3)} m³`;
    const totalVolume = itens.reduce((acc, r) => acc + volumeRomaneioHistorico(r), 0);
    const totalValor = itens.reduce((acc, r) => acc + valorRomaneioHistorico(r), 0);
    const listaClasses = Object.entries(classes).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));
    const somaClasses = campo => listaClasses.reduce((acc, [, c]) => acc + c[campo], 0);
    R.abrir({
        ...comum,
        titulo: 'Vendas de madeira serrada',
        arquivo: `vendas-madeira-${inicio}-${fim}`,
        kpis: [{ rotulo: 'Romaneios', valor: itens.length }, { rotulo: 'Volume', valor: m3(totalVolume) }, { rotulo: 'Total', valor: R.moeda(totalValor) }],
        secoes: [
            listaClasses.length ? { titulo: 'Por classe', colunas: ['Classe', { t: 'Pacotes', num: true }, { t: 'Volume', num: true }, { t: 'Valor da madeira', num: true }],
                linhas: listaClasses.map(([classe, c]) => [classe, c.pacotes, m3(c.volume), R.moeda(c.valor)]),
                total: ['Total', somaClasses('pacotes'), m3(somaClasses('volume')), R.moeda(somaClasses('valor'))],
                nota: 'Só o valor da madeira. O total dos romaneios já vem com frete, nota e ajustes.' } : null,
            { titulo: 'Por cliente', colunas: ['Cliente', { t: 'Romaneios', num: true }, { t: 'Volume', num: true }, { t: 'Valor', num: true }],
                linhas: porCliente(itens, valorRomaneioHistorico).map(([nome, g]) => [nome, g.itens.length, m3(g.itens.reduce((acc, r) => acc + volumeRomaneioHistorico(r), 0)), R.moeda(g.valor)]),
                total: ['Total', itens.length, m3(totalVolume), R.moeda(totalValor)] },
            { titulo: 'Romaneios', colunas: ['Data', 'Romaneio', 'Cliente', { t: 'Volume', num: true }, { t: 'Valor', num: true }],
                linhas: itens.map(r => [R.data(dataHistoricoIso(r, 'madeira')), r.numero || r.numeroCarga, r.cliente, m3(volumeRomaneioHistorico(r)), R.moeda(valorRomaneioHistorico(r))]),
                total: [{ v: 'Total', colunas: 3 }, m3(totalVolume), R.moeda(totalValor)] }
        ]
    });
};

window.fecharModalDetalhes = () => {
    document.getElementById('modalDetalhesRomaneio').style.display = 'none';
};

window.reimprimirReciboSubproduto = (id) => {
    const r = subprodutosCache.find(x => x.id === id);
    if (!r) return;

    document.getElementById('printCavRomaneio').textContent = r.romaneio || '';
    document.getElementById('printCavRomaneioCliente').textContent = r.romaneioCliente || '';
    document.getElementById('printCavCliente').textContent = r.cliente || '';
    document.getElementById('printCavDoc').textContent = r.documento || '';
    document.getElementById('printCavIE').textContent = r.ie || '';
    document.getElementById('printCavLogradouro').textContent = r.logradouro || '';
    document.getElementById('printCavCidadeEstado').textContent = r.cidadeEstado || '';
    
    document.getElementById('printCavMotorista').textContent = r.motorista || '';
    document.getElementById('printCavCaminhao').textContent = r.caminhao || '';
    document.getElementById('printCavPlacaCaminhao').textContent = r.placaCaminhao || '';
    document.getElementById('printCavPlacaCarreta').textContent = r.placaCarreta || '';
    
    let medidasStr = '---';
    if (r.medidas && r.medidas.alt > 0 && r.medidas.larg > 0 && r.medidas.comp > 0) {
        medidasStr = `${parseFloat(r.medidas.alt).toFixed(2)}m (Alt) x ${parseFloat(r.medidas.larg).toFixed(2)}m (Larg) x ${parseFloat(r.medidas.comp).toFixed(2)}m (Comp)`;
    }
    document.getElementById('printCavMedidas').textContent = medidasStr;

    const dataVenda = r.data ? new Date(r.data + 'T12:00:00').toLocaleDateString('pt-BR') : new Date().toLocaleDateString('pt-BR');
    document.getElementById('printCavData').textContent = dataVenda;
    document.getElementById('printCavTipo').textContent = r.tipo || '';
    document.getElementById('printCavQtd').textContent = r.quantidade.toLocaleString('pt-BR');
    document.getElementById('printCavUni').textContent = r.unidade || '';
    document.getElementById('printCavValorUni').textContent = r.valorUnitario.toLocaleString('pt-BR', { minimumFractionDigits: 2 });
    document.getElementById('printCavTotal').textContent = r.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 });

    const printArea = document.getElementById('printAreaSubprodutos');
    if (printArea) {
        printArea.style.display = 'block';
        window.print();
        printArea.style.display = 'none';
    }
};

window.fecharModalSeguranca = () => {
    document.getElementById('modalConfirmacaoSeguranca').style.display = 'none';
    document.getElementById('senhaSeguranca').value = '';
    acaoPendente = null;
    cargaPendenteId = null;
};

window.iniciarEditarCarga = (id) => {
    const r = romaneiosCache.find(x => x.id === id);
    if (!r) return;

    acaoPendente = 'editar';
    cargaPendenteId = id;
    tipoPendente = 'madeira';

    const modal = document.getElementById('modalConfirmacaoSeguranca');
    const aviso = document.getElementById('avisoSegurancaTexto');
    const btn = document.getElementById('btnConfirmarSeguranca');

    if (modal && aviso && btn) {
        aviso.innerHTML = `⚠️ AVISO DE SEGURANÇA:<br>Você está prestes a EDITAR a carga finalizada <strong>${r.numero || r.numeroCarga}</strong>.<br>Esta operação reabrirá a carga no editor de romaneios. Ao finalizá-la novamente, as alterações atualizarão este registro e recalcularão o estoque e as contas.`;
        btn.style.background = 'var(--primary-color)';
        btn.innerHTML = '<i class="fa-solid fa-pencil"></i> Autorizar Edição';
        document.getElementById('senhaSeguranca').value = '';
        modal.style.display = 'flex';
    }
};

window.iniciarExcluirCarga = (id) => {
    const tipoAtivo = filtroTipo ? filtroTipo.value : 'madeira';
    tipoPendente = tipoAtivo;
    
    let item = null;
    let identificador = '';
    
    if (tipoAtivo === 'subprodutos') {
        item = subprodutosCache.find(x => x.id === id);
        identificador = item ? (item.romaneio || item.romaneioCliente || 'Sem número') : '';
    } else {
        item = romaneiosCache.find(x => x.id === id);
        identificador = item ? (item.numero || item.numeroCarga || 'Sem número') : '';
    }
    
    if (!item) return;

    acaoPendente = 'excluir';
    cargaPendenteId = id;

    const modal = document.getElementById('modalConfirmacaoSeguranca');
    const aviso = document.getElementById('avisoSegurancaTexto');
    const btn = document.getElementById('btnConfirmarSeguranca');

    if (modal && aviso && btn) {
        if (tipoAtivo === 'subprodutos') {
            aviso.innerHTML = `⚠️ AVISO DE CRITICALIDADE MÁXIMA:<br>Você está prestes a EXCLUIR permanentemente a venda de subproduto <strong>${identificador}</strong>.<br>Esta operação é irreversível e apagará o registro correspondente do banco de dados.`;
        } else {
            aviso.innerHTML = `⚠️ AVISO DE CRITICALIDADE MÁXIMA:<br>Você está prestes a EXCLUIR permanentemente a carga finalizada <strong>${identificador}</strong>.<br>Esta operação é irreversível, estornará as quantidades de madeira de volta para o estoque e apagará o registro financeiro correspondente.`;
        }
        btn.style.background = 'var(--danger-color)';
        btn.innerHTML = '<i class="fa-solid fa-trash"></i> Confirmar Exclusão Definitiva';
        document.getElementById('senhaSeguranca').value = '';
        modal.style.display = 'flex';
    }
};

// Inicialização segura do módulo histórico
function inicializarModuloHistorico() {
    if(filtroCliente) {
        filtroCliente.removeEventListener('input', aplicarFiltro);
        filtroCliente.addEventListener('input', aplicarFiltro);
    }
    
    if(filtroTipo) {
        filtroTipo.onchange = () => {
            historicoSelecionados.clear();
            atualizarContadorHistorico();
            renderizarHistorico();
        };
    }

    ['filtroHistoricoProduto', 'histRelDataInicio', 'histRelDataFim', 'filtroHistoricoOrdem'].forEach(id => {
        const campo = document.getElementById(id);
        if (campo) campo.onchange = aplicarFiltro;
    });
    
    // Vinculação do clique de confirmação de segurança
    const btnConfirmarSeguranca = document.getElementById('btnConfirmarSeguranca');
    if (btnConfirmarSeguranca) {
        btnConfirmarSeguranca.onclick = async () => {
            const senha = document.getElementById('senhaSeguranca').value;
            if (!senha) {
                alert("Por favor, digite a senha!");
                return;
            }

            const user = auth.currentUser;
            if (!user) {
                alert("Usuário não autenticado ou sessão expirada.");
                return;
            }

            btnConfirmarSeguranca.disabled = true;
            const textoOriginal = btnConfirmarSeguranca.innerHTML;
            btnConfirmarSeguranca.innerHTML = '<span class="saw-loader" aria-hidden="true"></span> Validando senha...';

            try {
                // A senha operacional e independente do login, inclusive para contas Google.
                await validarSenhaOperacional(senha);
                
                // Se chegou aqui, a senha está correta!
                if (acaoPendente === 'editar') {
                    const r = romaneiosCache.find(x => x.id === cargaPendenteId);
                    if (r) {
                        if (window.carregarRomaneioParaEdicao) {
                            window.carregarRomaneioParaEdicao(r);
                            window.fecharModalSeguranca();
                        } else {
                            alert("Módulo Romaneio V2 não está carregado ou pronto.");
                        }
                    }
                } else if (acaoPendente === 'excluir') {
                    if (tipoPendente === 'subprodutos') {
                        const r = subprodutosCache.find(x => x.id === cargaPendenteId);
                        if (r) {
                            const docRef = doc(db, "vendas_subprodutos", cargaPendenteId);
                            await deleteDoc(docRef);

                            alert(`Venda de subproduto ${r.romaneio || r.romaneioCliente} excluída com sucesso!`);
                            window.fecharModalSeguranca();
                            await renderizarHistorico(); // Atualizar tabela de histórico
                            
                            // Disparar evento para atualizar dashboard se estiver aberto
                            document.dispatchEvent(new Event('historicoUpdated'));
                        }
                    } else {
                        const r = romaneiosCache.find(x => x.id === cargaPendenteId);
                        if (r) {
                            const pacotesPatio = (r.pacotes || []).filter(p => p.origemPatio && p.patioRelatorioId && p.patioItemId);
                            const devolverAoPatio = pacotesPatio.length > 0 && confirm(
                                `Esta carga utilizou ${pacotesPatio.reduce((total, p) => total + Number(p.patioQtdPacotes || p.qtdPacotes || 0), 0)} pacote(s) do patio.\n\nDeseja devolver esses pacotes para a lista do patio?`
                            );

                            if (devolverAoPatio) {
                                if (typeof window.estornarPacotesPatioRomaneio !== 'function') {
                                    throw new Error('Modulo de devolucao ao patio indisponivel. Atualize o sistema e tente novamente.');
                                }
                                await window.estornarPacotesPatioRomaneio(pacotesPatio, {
                                    numero: r.numero || r.numeroCarga || '-',
                                    cliente: r.cliente || '-',
                                    usuario: window.AppUserContext?.nome || auth.currentUser?.email || 'Usuario'
                                });
                            }

                            // 1. Estornar Estoque das Madeiras do Romaneio antes de deletar
                            if (r.pacotes) {
                                for (const p of r.pacotes) {
                                    if (p.produtoId) {
                                        const totalPecasVendidas = (p.pecasPorPacote || 0) * (p.qtdPacotes || 1);
                                        await window.FS.ajustarQuantidadeProduto(p.produtoId, totalPecasVendidas);
                                    }
                                }
                            }

                            // 2. Excluir o documento do Romaneio no Firestore
                            const docRef = doc(db, "romaneios", cargaPendenteId);
                            await deleteDoc(docRef);

                            alert(devolverAoPatio
                                ? `Carga ${r.numero || r.numeroCarga} excluída e pacotes devolvidos ao patio com sucesso!`
                                : `Carga ${r.numero || r.numeroCarga} excluída. Os pacotes não foram devolvidos ao patio.`);
                            window.fecharModalSeguranca();
                            await renderizarHistorico(); // Atualizar tabela de histórico
                            
                            // Disparar evento para atualizar dashboard se estiver aberto
                            document.dispatchEvent(new Event('historicoUpdated'));
                        }
                    }
                }
            } catch (error) {
                console.error("Erro na validação de segurança:", error);
                alert("Senha incorreta! Operação de segurança negada.");
            } finally {
                btnConfirmarSeguranca.disabled = false;
                btnConfirmarSeguranca.innerHTML = textoOriginal;
            }
        };
    }
    
}

// Executar de forma segura
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializarModuloHistorico);
} else {
    inicializarModuloHistorico();
}

window.renderizarHistorico = renderizarHistorico;
const historicoLoader = window.SectionLoader?.register('view-historico', renderizarHistorico);
document.addEventListener('historicoUpdated', () => {
    historicoLoader?.invalidate();
    if (document.getElementById('view-historico')?.classList.contains('active-section')) {
        historicoLoader?.load(true);
    }
});
