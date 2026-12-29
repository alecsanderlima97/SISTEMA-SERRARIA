(function() {
    const html = `            <!-- ====== TELA: FINANCEIRO ====== -->
            <section id="view-financeiro" class="view-section" style="display: none;">
                <header class="fin-topo hide-on-print">
                    <div class="fin-topo-titulo">
                        <h1>Financeiro</h1>
                        <div id="financeiroStatusEntrada" class="fin-status" role="status"></div>
                        <small id="financeiroSigewinStatus" class="fin-sigewin">SIGEWIN local: verificando conexão somente leitura...</small>
                    </div>
                    <div class="fin-topo-acoes">
                        <button type="button" class="fin-btn fin-btn-principal" onclick="document.getElementById('financeiroArquivosInput')?.click()"><i class="fa-solid fa-file-arrow-up" aria-hidden="true"></i> Importar documentos</button>
                        <button type="button" class="fin-btn" id="btnBuscarEmailFinanceiro" onclick="window.importarAnexosOutlookFinanceiro()"><i class="fa-solid fa-envelope" aria-hidden="true"></i> Buscar e-mail agora</button>
                        <button type="button" class="fin-btn" onclick="document.getElementById('financeiroCompararInput')?.click()"><i class="fa-solid fa-folder-open" aria-hidden="true"></i> Comparar pasta</button>
                        <button type="button" class="fin-btn" onclick="window.novoLancamentoFinanceiro()"><i class="fa-solid fa-plus" aria-hidden="true"></i> Lançar à mão</button>
                        <details class="financeiro-mais-acoes fin-mais">
                            <summary class="fin-btn">Mais <i class="fa-solid fa-chevron-down" aria-hidden="true"></i></summary>
                            <div class="financeiro-mais-acoes-menu fin-mais-menu">
                                <p>Conferir e pagar</p>
                                <button type="button" onclick="window.abrirConferenciaBoletosFinanceiro()">Conferir boletos</button>
                                <button type="button" onclick="window.imprimirBoletosFinanceiro()">Imprimir boletos</button>
                                <button type="button" onclick="window.abrirBaixaVencidosFinanceiro()">Dar baixa nos vencidos</button>
                                <button type="button" onclick="window.abrirRelatorioFinanceiro()">Gerar relatório</button>
                                <button type="button" onclick="window.abrirFornecedoresFinanceiro()">Ver por fornecedor</button>
                                <p>Trazer documentos</p>
                                <button type="button" onclick="document.getElementById('financeiroPastaInput')?.click()">Importar pasta inteira</button>
                                <button type="button" onclick="window.reverEmailsFinanceiro()">Rever e-mails já lançados</button>
                                <button type="button" onclick="document.getElementById('financeiroSigewinInput')?.click()">Importar NF-e do SIGEWIN</button>
                                <button type="button" onclick="window.sincronizarSigeWinFinanceiro?.()">Sincronizar SIGEWIN</button>
                                <button type="button" onclick="document.getElementById('financeiroFilaInput')?.click()">Importar fila do monitor</button>
                                <p>Arrumar registros</p>
                                <button type="button" onclick="window.limparDuplicadosFinanceiros()">Limpar duplicados</button>
                                <button type="button" onclick="window.revisarComprovantesFinanceiro()">Revisar comprovantes</button>
                                <button type="button" onclick="window.recalcularSugestoesVinculoFinanceiro()">Encontrar vínculos</button>
                                <button type="button" onclick="window.conciliarNfeComRomaneios()">Conciliar NF-e e romaneios</button>
                                <button type="button" onclick="window.reorganizarFinanceiro()">Reorganizar por tipo</button>
                            </div>
                        </details>
                    </div>
                    <input type="file" id="financeiroArquivosInput" multiple accept=".pdf,.xml,text/xml,application/xml,image/*" hidden>
                    <input type="file" id="financeiroPastaInput" webkitdirectory directory multiple hidden>
                    <input type="file" id="financeiroCompararInput" webkitdirectory directory multiple hidden>
                    <input type="file" id="financeiroSigewinInput" webkitdirectory directory multiple hidden>
                    <input type="file" id="financeiroFilaInput" multiple accept=".json,application/json" hidden>
                </header>

                <div id="financeiroResumoValores" class="fin-valores hide-on-print"></div>
                <div hidden><span id="financeiroKpiVencidos"></span><span id="financeiroKpiAberto"></span><span id="financeiroKpiPagoMes"></span><span id="financeiroKpiQtd"></span><span id="financeiroKpiDespesas"></span></div>

                <div class="fin-abas hide-on-print" role="tablist" aria-label="Financeiro">
                    <button type="button" role="tab" class="fin-aba" id="finAba-entrada" data-fin-aba="entrada" aria-controls="financeiroPainelEntrada" aria-selected="false" onclick="window.trocarAbaFinanceiro('entrada')">Entrada <span class="fin-aba-qtd">0</span></button>
                    <button type="button" role="tab" class="fin-aba" id="finAba-pagar" data-fin-aba="pagar" aria-controls="financeiroPainelLista" aria-selected="false" onclick="window.trocarAbaFinanceiro('pagar')">A pagar <span class="fin-aba-qtd">0</span></button>
                    <button type="button" role="tab" class="fin-aba" id="finAba-pagos" data-fin-aba="pagos" aria-controls="financeiroPainelLista" aria-selected="false" onclick="window.trocarAbaFinanceiro('pagos')">Pagos <span class="fin-aba-qtd">0</span></button>
                    <button type="button" role="tab" class="fin-aba" id="finAba-todos" data-fin-aba="todos" aria-controls="financeiroPainelLista" aria-selected="false" onclick="window.trocarAbaFinanceiro('todos')">Todos <span class="fin-aba-qtd">0</span></button>
                </div>

                <div id="financeiroPainelEntrada" class="fin-painel hide-on-print" role="tabpanel" aria-labelledby="finAba-entrada" hidden>
                    <div id="financeiroCaixaConferencia" class="financeiro-caixa-conferencia"></div>
                    <h3 class="fin-ent-titulo">Últimos que chegaram neste computador</h3>
                    <ul id="financeiroEntradasRecentes" class="fin-entradas"></ul>
                </div>

                <div id="financeiroPainelLista" class="fin-painel" role="tabpanel">
                    <details id="financeiroPrevisaoDetalhe" class="fin-detalhe hide-on-print">
                        <summary>Previsão de pagamentos</summary>
                        <div id="financeiroPrevisao">
                            <div class="fin-prev-periodos" role="group" aria-label="Período da previsão"><button type="button" data-prev-dias="7">7 dias</button><button type="button" data-prev-dias="15">15 dias</button><button type="button" data-prev-dias="30">1 mês</button><button type="button" data-prev-dias="60">2 meses</button><button type="button" data-prev-dias="90">3 meses</button></div>
                            <div id="financeiroPrevisaoCorpo"></div>
                        </div>
                    </details>
                    <details id="financeiroPastasDetalhe" class="fin-detalhe hide-on-print" hidden>
                        <summary>Filtrar por pasta</summary>
                        <div id="financeiroPastas" class="financeiro-folder-board"></div>
                    </details>
                    <div class="fin-lista-topo hide-on-print">
                        <div><h3 id="financeiroTituloLista">Contas a pagar</h3><small id="financeiroResumoLista">0 registros encontrados</small></div>
                        <div class="fin-lista-selecao">
                            <button type="button" class="fin-btn" id="btnMarcarFinanceiroSelecionados" onclick="window.marcarFinanceirosSelecionadosComoPagos()" style="display:none;">Dar baixa nos selecionados</button>
                            <button type="button" class="fin-btn fin-btn-perigo" id="btnExcluirFinanceiroSelecionados" onclick="window.excluirFinanceiroSelecionados()" style="display:none;">Excluir selecionados</button>
                        </div>
                        <div class="financeiro-filtros"><select id="financeiroFiltroClasse" onchange="window.renderFinanceiro()" aria-label="Filtrar por tipo de documento"><option value="TODOS">Todos os tipos</option><option value="boleto">Só boletos</option><option value="nota">Só notas fiscais</option><option value="comprovante">Só comprovantes</option><option value="outro">Outros</option></select><select id="financeiroFiltroStatus" aria-label="Filtrar por situação" onchange="window.renderFinanceiro()"><option value="TODOS">Todos os status</option><option value="ABERTO">Não pagos</option><option value="PENDENTE">Pendentes de conferência</option><option value="PAGO">Pagos</option><option value="VENCIDO">Vencidos</option></select><select id="financeiroOrdenacao" aria-label="Ordenar" onchange="window.renderFinanceiro()"><option value="VENCIMENTO_ASC">Vencimento: mais antigo</option><option value="VENCIMENTO_DESC">Vencimento: mais recente</option><option value="CRIADO_DESC">Cadastro: mais recente</option><option value="CRIADO_ASC">Cadastro: mais antigo</option></select><input type="search" id="financeiroBusca" oninput="window.renderFinanceiro()" placeholder="Buscar por fornecedor, valor ou documento..."></div>
                    </div>
                    <div id="financeiroListaBody" class="table-responsive">
                        <table class="financeiro-table orq-tabela-acoes-fixas">
                            <colgroup><col class="financeiro-col-selecao"><col class="financeiro-col-tipo"><col class="financeiro-col-descricao"><col class="financeiro-col-data"><col class="financeiro-col-valor"><col class="financeiro-col-status"><col class="financeiro-col-anexos"><col class="financeiro-col-acoes"></colgroup>
                            <thead><tr><th><input type="checkbox" id="financeiroSelecionarTodos" onchange="window.marcarTodosFinanceiro(this.checked)" title="Selecionar todos"></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('tipo')">Tipo <span data-sort-icon="tipo"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('descricao')">Descrição <span data-sort-icon="descricao"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('vencimento')">Data <span data-sort-icon="vencimento"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('valor')">Valor <span data-sort-icon="valor"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('status')">Status <span data-sort-icon="status"></span></button></th><th>Anexos</th><th class="orq-coluna-acoes-fixa">Ações</th></tr></thead>
                            <tbody id="financeiroLista"></tbody>
                        </table>
                    </div>
                </div>

                <dialog id="financeiroFormDialog" class="fin-dialogo" aria-labelledby="financeiroTituloForm">
                    <div class="fin-dialogo-topo">
                        <h2 id="financeiroTituloForm">Novo documento financeiro</h2>
                        <button type="button" class="fin-dialogo-fechar" aria-label="Fechar" onclick="window.fecharFormularioFinanceiro()">&times;</button>
                    </div>
                    <div class="fin-dialogo-corpo">
                        <div id="financeiroPrevia" class="fin-previa"></div>
                        <div id="financeiroFormBody">
                    <form id="financeiroForm" class="financeiro-form-grid financeiro-form-clean">
                        <input type="hidden" id="financeiroId">
                        <div class="financeiro-form-section fin-section-documento"><i class="fa-solid fa-file-invoice"></i> Identificação do documento</div>
                        <div class="input-group fin-pasta financeiro-classificacao-manual" hidden><label for="financeiroPasta">Pasta de destino</label><select id="financeiroPasta" onchange="window.atualizarSubpastasFinanceiro()"></select></div>
                        <div class="input-group fin-subpasta financeiro-classificacao-manual" hidden><label for="financeiroSubpasta">Subpasta</label><input type="text" id="financeiroSubpasta" list="financeiroSubpastasList" placeholder="Ex: Receita Federal"><datalist id="financeiroSubpastasList"></datalist></div>
                        <div class="financeiro-classificacao-bar fin-classificacao" role="status"><span id="financeiroClassificacaoResumo"><i class="fa-solid fa-wand-magic-sparkles"></i> Classificação automática ativada.</span><button type="button" id="btnAlternarClassificacaoFinanceira" class="btn-secondary" onclick="window.alternarClassificacaoFinanceira()"><i class="fa-solid fa-sliders"></i> Ajustar manualmente</button></div>
                        <div class="input-group fin-tipo"><label for="financeiroTipo">Tipo do registro</label><input type="text" id="financeiroTipo" list="financeiroClassesList" placeholder="Ex: Imposto" class="text-uppercase-input"><datalist id="financeiroClassesList"></datalist></div>
                        <div class="input-group fin-desc"><label for="financeiroDescricao">Fornecedor / descrição</label><input type="text" id="financeiroDescricao" list="financeiroDescricaoList" autocomplete="off" placeholder="Ex: FGTS, energia, fornecedor" class="text-uppercase-input"><datalist id="financeiroDescricaoList"></datalist></div>
                        <div class="input-group fin-venc"><label for="financeiroVencimento">Data de vencimento</label><input type="date" id="financeiroVencimento"></div>
                        <div class="input-group fin-valor"><label for="financeiroValor">Valor do documento</label><input type="text" id="financeiroValor" placeholder="R$ 0,00"></div>
                        <div class="input-group fin-status"><label>Pagamento</label><label class="financeiro-status-toggle" for="financeiroPago"><input type="checkbox" id="financeiroPago"><span id="financeiroStatusTexto">Não pago</span></label></div>
                        <div class="input-group fin-situacao"><label for="financeiroSituacaoDocumento">Condição do documento</label><select id="financeiroSituacaoDocumento" onchange="window.atualizarSituacaoFinanceiro?.()"><option value="A_PAGAR">A pagar / boleto recebido</option><option value="PAGO_A_VISTA">Pago à vista</option><option value="AGUARDANDO_BOLETO">Nota fiscal sem boleto</option><option value="AGUARDANDO_NOTA">Boleto sem nota fiscal</option></select></div>
                        <div class="financeiro-form-section fin-section-arquivo"><i class="fa-solid fa-paperclip"></i> Arquivo e leitura automática</div>
                        <div class="input-group fin-doc"><label for="financeiroDocumento">Arquivo principal</label><div class="financeiro-file-row"><select id="financeiroDocumentoCategoria" title="Tipo do arquivo"><option value="AUTO">Detectar tipo</option><option value="boleto">Boleto</option><option value="nota_fiscal">Nota fiscal</option><option value="xml">XML</option><option value="outro">Outro</option></select><label class="financeiro-file-compact" for="financeiroDocumento"><i class="fa-solid fa-file-arrow-up"></i> Escolher arquivo</label><input type="file" id="financeiroDocumento" accept=".pdf,.xml,text/xml,application/xml,image/*"><small id="financeiroDocumentoNome">Nenhum arquivo anexado</small><button type="button" id="btnLerDocumentoFinanceiro" class="btn-secondary" title="Ler dados do arquivo automaticamente"><i class="fa-solid fa-wand-magic-sparkles"></i></button></div></div>
                        <div class="financeiro-form-section fin-section-final"><i class="fa-solid fa-clipboard-check"></i> Observação e finalização</div>
                        <div class="input-group financeiro-obs fin-obs"><label for="financeiroObservacao">Observações internas</label><textarea id="financeiroObservacao" rows="2" placeholder="Parcela, referência, origem do boleto ou detalhe importante..."></textarea></div>
                        <div class="input-group fin-comprovante" style="display:none;"><label for="financeiroComprovante">Comprovante de pagamento</label><input type="file" id="financeiroComprovante" accept=".pdf,.xml,text/xml,application/xml,image/*"><small id="financeiroComprovanteNome">Nenhum comprovante anexado</small></div>
                        <div class="financeiro-form-actions fin-save"><button type="submit" class="btn-primary"><i class="fa-solid fa-floppy-disk"></i> Salvar registro</button></div>
                    </form>
                        </div>
                    </div>
                </dialog>

                <div id="financeiroRelatorioCard" class="glass-panel financeiro-relatorio-card hide-on-print" style="display:none;">
                    <div class="financeiro-list-header">
                        <div><h3 style="margin:0;"><i class="fa-solid fa-file-lines"></i> Fechamento financeiro</h3><small style="color:var(--text-muted);">Filtre o período e selecione os registros que entram no relatório.</small></div>
                        <div class="financeiro-card-tools"><button type="button" class="btn-secondary" onclick="window.fecharRelatorioFinanceiro()"><i class="fa-solid fa-xmark"></i> Fechar</button></div>
                    </div>
                    <div id="financeiroRelatorioBody" class="financeiro-collapsible">
                    <div class="financeiro-relatorio-filtros">
                        <div class="input-group"><label for="financeiroRelatorioInicio">Início</label><input type="date" id="financeiroRelatorioInicio"></div>
                        <div class="input-group"><label for="financeiroRelatorioFim">Fim</label><input type="date" id="financeiroRelatorioFim"></div>
                        <div class="input-group"><label for="financeiroRelatorioStatus">Status</label><select id="financeiroRelatorioStatus"><option value="TODOS">Todos</option><option value="ABERTO">Não pagos</option><option value="PAGO">Pagos</option><option value="VENCIDO">Vencidos</option></select></div>
                        <div class="financeiro-form-actions"><button type="button" class="btn-secondary" onclick="window.prepararRelatorioFinanceiro()"><i class="fa-solid fa-filter"></i> Filtrar</button></div>
                    </div>
                    <div id="financeiroRelatorioResumo" class="financeiro-relatorio-resumo"></div>
                    <div class="table-responsive">
                        <table class="financeiro-table">
                            <thead><tr><th><input type="checkbox" id="financeiroRelatorioTodos" onchange="window.marcarTodosRelatorioFinanceiro(this.checked)"></th><th>Tipo</th><th>Descrição</th><th>Vencimento</th><th>Valor</th><th>Status</th></tr></thead>
                            <tbody id="financeiroRelatorioLista"></tbody>
                        </table>
                    </div>
                    <div class="financeiro-form-actions" style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap;">
                        <button type="button" class="btn-secondary" onclick="window.imprimirRelatorioFinanceiro()"><i class="fa-solid fa-print"></i> Imprimir</button>
                        <button type="button" class="btn-secondary" onclick="window.baixarPdfRelatorioFinanceiro()"><i class="fa-solid fa-file-pdf"></i> Baixar PDF</button>
                        <button type="button" class="btn-secondary" onclick="window.enviarRelatorioFinanceiroWhatsapp()"><i class="fa-brands fa-whatsapp"></i> Enviar WhatsApp</button>
                    </div>
                    </div>
                </div>
            </section>

                <div id="financeiroPastas" class="financeiro-folder-board financeiro-collapsible hide-on-print"></div>

                <div class="glass-panel financeiro-form-card hide-on-print">
                    <div style="display:flex; justify-content:space-between; gap:12px; align-items:center; flex-wrap:wrap; margin-bottom:16px;">
                        <div><h3 id="financeiroTituloForm" style="margin:0;"><i class="fa-solid fa-plus-circle"></i> Novo documento financeiro</h3><small style="color:var(--text-muted);">Preencha os dados principais e anexe o boleto, nota ou comprovante.</small></div>
                        <div class="financeiro-card-tools"><button type="button" class="btn-secondary" onclick="window.limparFinanceiroForm()"><i class="fa-solid fa-eraser"></i> Limpar campos</button><button type="button" class="financeiro-collapse-icon" onclick="window.toggleFinanceiroBloco('financeiroFormBody', this)" title="Ocultar ou mostrar formulário"><i class="fa-solid fa-chevron-up"></i></button></div>
                    </div>

                    <div id="financeiroFormBody" class="financeiro-collapsible">
                    <form id="financeiroForm" class="financeiro-form-grid financeiro-form-clean">
                        <input type="hidden" id="financeiroId">
                        <div class="financeiro-form-section fin-section-documento"><i class="fa-solid fa-file-invoice"></i> Identificação do documento</div>
                        <div class="input-group fin-pasta financeiro-classificacao-manual" hidden><label for="financeiroPasta">Pasta de destino</label><select id="financeiroPasta" onchange="window.atualizarSubpastasFinanceiro()"></select></div>
                        <div class="input-group fin-subpasta financeiro-classificacao-manual" hidden><label for="financeiroSubpasta">Subpasta</label><input type="text" id="financeiroSubpasta" list="financeiroSubpastasList" placeholder="Ex: Receita Federal"><datalist id="financeiroSubpastasList"></datalist></div>
                        <div class="financeiro-classificacao-bar fin-classificacao" role="status"><span id="financeiroClassificacaoResumo"><i class="fa-solid fa-wand-magic-sparkles"></i> Classificação automática ativada.</span><button type="button" id="btnAlternarClassificacaoFinanceira" class="btn-secondary" onclick="window.alternarClassificacaoFinanceira()"><i class="fa-solid fa-sliders"></i> Ajustar manualmente</button></div>
                        <div class="input-group fin-tipo"><label for="financeiroTipo">Tipo do registro</label><input type="text" id="financeiroTipo" list="financeiroClassesList" placeholder="Ex: Imposto" class="text-uppercase-input"><datalist id="financeiroClassesList"></datalist></div>
                        <div class="input-group fin-desc"><label for="financeiroDescricao">Fornecedor / descrição</label><input type="text" id="financeiroDescricao" list="financeiroDescricaoList" autocomplete="off" placeholder="Ex: FGTS, energia, fornecedor" class="text-uppercase-input"><datalist id="financeiroDescricaoList"></datalist></div>
                        <div class="input-group fin-venc"><label for="financeiroVencimento">Data de vencimento</label><input type="date" id="financeiroVencimento"></div>
                        <div class="input-group fin-valor"><label for="financeiroValor">Valor do documento</label><input type="text" id="financeiroValor" placeholder="R$ 0,00"></div>
                        <div class="input-group fin-status"><label>Pagamento</label><label class="financeiro-status-toggle" for="financeiroPago"><input type="checkbox" id="financeiroPago"><span id="financeiroStatusTexto">Não pago</span></label></div>
                        <div class="input-group fin-situacao"><label for="financeiroSituacaoDocumento">Condição do documento</label><select id="financeiroSituacaoDocumento" onchange="window.atualizarSituacaoFinanceiro?.()"><option value="A_PAGAR">A pagar / boleto recebido</option><option value="PAGO_A_VISTA">Pago à vista</option><option value="AGUARDANDO_BOLETO">Nota fiscal sem boleto</option><option value="AGUARDANDO_NOTA">Boleto sem nota fiscal</option></select></div>
                        <div class="financeiro-form-section fin-section-arquivo"><i class="fa-solid fa-paperclip"></i> Arquivo e leitura automática</div>
                        <div class="input-group fin-doc"><label for="financeiroDocumento">Arquivo principal</label><div class="financeiro-file-row"><select id="financeiroDocumentoCategoria" title="Tipo do arquivo"><option value="AUTO">Detectar tipo</option><option value="boleto">Boleto</option><option value="nota_fiscal">Nota fiscal</option><option value="xml">XML</option><option value="outro">Outro</option></select><label class="financeiro-file-compact" for="financeiroDocumento"><i class="fa-solid fa-file-arrow-up"></i> Escolher arquivo</label><input type="file" id="financeiroDocumento" accept=".pdf,.xml,text/xml,application/xml,image/*"><small id="financeiroDocumentoNome">Nenhum arquivo anexado</small><button type="button" id="btnLerDocumentoFinanceiro" class="btn-secondary" title="Ler dados do arquivo automaticamente"><i class="fa-solid fa-wand-magic-sparkles"></i></button></div></div>
                        <div class="financeiro-form-section fin-section-final"><i class="fa-solid fa-clipboard-check"></i> Observação e finalização</div>
                        <div class="input-group financeiro-obs fin-obs"><label for="financeiroObservacao">Observações internas</label><textarea id="financeiroObservacao" rows="2" placeholder="Parcela, referência, origem do boleto ou detalhe importante..."></textarea></div>
                        <div class="input-group fin-comprovante" style="display:none;"><label for="financeiroComprovante">Comprovante de pagamento</label><input type="file" id="financeiroComprovante" accept=".pdf,.xml,text/xml,application/xml,image/*"><small id="financeiroComprovanteNome">Nenhum comprovante anexado</small></div>
                        <div class="financeiro-form-actions fin-save"><button type="submit" class="btn-primary"><i class="fa-solid fa-floppy-disk"></i> Salvar registro</button></div>
                    </form>
                    </div>
                </div>

                <div class="glass-panel financeiro-list-card">
                    <div class="financeiro-list-header hide-on-print">
                        <div><h3 id="financeiroTituloLista" style="margin:0;">Documentos financeiros</h3><small id="financeiroResumoLista" style="color:var(--text-muted);">0 registros encontrados</small><small id="financeiroSigewinStatus" style="display:block; margin-top:4px; color:var(--text-muted);">SIGEWIN local: verificando conexão somente leitura...</small></div>
                        <div class="financeiro-list-actions">
                            <input type="file" id="financeiroArquivosInput" multiple accept=".pdf,.xml,text/xml,application/xml,image/*" style="display:none;">
                            <input type="file" id="financeiroPastaInput" webkitdirectory directory multiple accept=".pdf,.xml,text/xml,application/xml,image/*" style="display:none;">
                            <input type="file" id="financeiroSigewinInput" webkitdirectory directory multiple accept=".xml,text/xml,application/xml" style="display:none;">
                            <input type="file" id="financeiroFilaInput" multiple accept=".json,application/json" style="display:none;">
                            <button type="button" class="btn-secondary" onclick="document.getElementById('financeiroArquivosInput')?.click()"><i class="fa-solid fa-file-arrow-up"></i> Importar documentos</button>
                            <button type="button" class="btn-secondary" onclick="window.importarAnexosOutlookFinanceiro()"><i class="fa-solid fa-envelope-open-text"></i> Buscar no e-mail</button>
                            <button type="button" class="btn-secondary" onclick="window.abrirConferenciaBoletosFinanceiro()"><i class="fa-solid fa-list-check"></i> Conferir boletos</button>
                            <button type="button" class="btn-secondary" onclick="window.imprimirBoletosFinanceiro()"><i class="fa-solid fa-print"></i> Imprimir boletos</button>
                            <details class="financeiro-mais-acoes">
                            <summary class="btn-secondary"><i class="fa-solid fa-ellipsis"></i> Mais ações</summary>
                            <div class="financeiro-mais-acoes-menu">
                            <button type="button" class="btn-secondary" onclick="document.getElementById('financeiroPastaInput')?.click()"><i class="fa-solid fa-folder-open"></i> Importar pasta</button>
                            <button type="button" class="btn-secondary" onclick="document.getElementById('financeiroSigewinInput')?.click()"><i class="fa-solid fa-file-import"></i> Importar NF-e do SIGEWIN</button>
                            <button type="button" class="btn-secondary" onclick="window.sincronizarSigeWinFinanceiro?.()"><i class="fa-solid fa-arrows-rotate"></i> Sincronizar SIGEWIN</button>
                            <button type="button" class="btn-secondary" onclick="document.getElementById('financeiroFilaInput')?.click()"><i class="fa-solid fa-list-check"></i> Importar fila</button>
                            <button type="button" class="btn-secondary" onclick="window.limparDuplicadosFinanceiros()"><i class="fa-solid fa-copy"></i> Limpar duplicados</button>
                            <button type="button" class="btn-secondary" onclick="window.revisarComprovantesFinanceiro()"><i class="fa-solid fa-magnifying-glass-dollar"></i> Revisar comprovantes</button>
                            <button type="button" class="btn-secondary" onclick="window.recalcularSugestoesVinculoFinanceiro()"><i class="fa-solid fa-link"></i> Encontrar vínculos</button>
                            <button type="button" class="btn-secondary" onclick="window.conciliarNfeComRomaneios()"><i class="fa-solid fa-file-circle-check"></i> Conciliar NF-e / romaneios</button>
                            </div>
                            </details>
                            <button type="button" class="btn-secondary" id="btnMarcarFinanceiroSelecionados" onclick="window.marcarFinanceirosSelecionadosComoPagos()" style="display:none; border-color:rgba(34,197,94,.55); color:#15803d;"><i class="fa-solid fa-check-double"></i> Marcar selecionados como pagos</button>
                            <button type="button" class="btn-danger" id="btnExcluirFinanceiroSelecionados" onclick="window.excluirFinanceiroSelecionados()" style="display:none;"><i class="fa-solid fa-trash-can"></i> Excluir selecionados</button>
                            <button type="button" class="btn-secondary financeiro-btn-report" onclick="window.abrirRelatorioFinanceiro()"><i class="fa-solid fa-file-lines"></i> Gerar relatório</button>
                            <button type="button" class="financeiro-collapse-icon" onclick="window.toggleFinanceiroBloco('financeiroListaBody', this)" title="Ocultar ou mostrar lista"><i class="fa-solid fa-chevron-up"></i></button>
                        </div>
                        <div class="financeiro-filtros"><select id="financeiroFiltroClasse" onchange="window.renderFinanceiro()" aria-label="Filtrar por tipo de documento"><option value="TODOS">Todos os tipos</option><option value="boleto">Só boletos</option><option value="nota">Só notas fiscais</option><option value="comprovante">Só comprovantes</option><option value="outro">Outros</option></select><select id="financeiroFiltroStatus" onchange="window.renderFinanceiro()"><option value="TODOS">Todos os status</option><option value="ABERTO">Não pagos</option><option value="PENDENTE">Pendentes de conferência</option><option value="PAGO">Pagos</option><option value="VENCIDO">Vencidos</option></select><select id="financeiroOrdenacao" onchange="window.renderFinanceiro()"><option value="VENCIMENTO_ASC">Vencimento: mais antigo</option><option value="VENCIMENTO_DESC">Vencimento: mais recente</option><option value="CRIADO_DESC">Cadastro: mais recente</option><option value="CRIADO_ASC">Cadastro: mais antigo</option></select><input type="search" id="financeiroBusca" oninput="window.renderFinanceiro()" placeholder="Buscar por fornecedor, valor ou documento..."></div>
                    </div>
                    <div id="financeiroListaBody" class="table-responsive financeiro-collapsible">
                        <table class="financeiro-table orq-tabela-acoes-fixas">
                            <colgroup><col class="financeiro-col-selecao"><col class="financeiro-col-tipo"><col class="financeiro-col-descricao"><col class="financeiro-col-data"><col class="financeiro-col-valor"><col class="financeiro-col-status"><col class="financeiro-col-anexos"><col class="financeiro-col-acoes"></colgroup>
                            <thead><tr><th><input type="checkbox" id="financeiroSelecionarTodos" onchange="window.marcarTodosFinanceiro(this.checked)" title="Selecionar todos"></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('tipo')">Tipo <span data-sort-icon="tipo"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('descricao')">Descrição <span data-sort-icon="descricao"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('vencimento')">Data <span data-sort-icon="vencimento"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('valor')">Valor <span data-sort-icon="valor"></span></button></th><th><button type="button" class="financeiro-sort-btn" onclick="window.ordenarFinanceiroPor('status')">Status <span data-sort-icon="status"></span></button></th><th>Anexos</th><th class="orq-coluna-acoes-fixa">Ações</th></tr></thead>
                            <tbody id="financeiroLista"></tbody>
                        </table>
                    </div>
                </div>
                <div id="financeiroRelatorioCard" class="glass-panel financeiro-relatorio-card hide-on-print" style="display:none;">
                    <div class="financeiro-list-header">
                        <div><h3 style="margin:0;"><i class="fa-solid fa-file-lines"></i> Fechamento financeiro</h3><small style="color:var(--text-muted);">Filtre o período e selecione os registros que entram no relatório.</small></div>
                        <div class="financeiro-card-tools"><button type="button" class="btn-secondary" onclick="window.fecharRelatorioFinanceiro()"><i class="fa-solid fa-xmark"></i> Fechar</button><button type="button" class="financeiro-collapse-icon" onclick="window.toggleFinanceiroBloco('financeiroRelatorioBody', this)" title="Ocultar ou mostrar relatório"><i class="fa-solid fa-chevron-up"></i></button></div>
                    </div>
                    <div id="financeiroRelatorioBody" class="financeiro-collapsible">
                    <div class="financeiro-relatorio-filtros">
                        <div class="input-group"><label for="financeiroRelatorioInicio">Início</label><input type="date" id="financeiroRelatorioInicio"></div>
                        <div class="input-group"><label for="financeiroRelatorioFim">Fim</label><input type="date" id="financeiroRelatorioFim"></div>
                        <div class="input-group"><label for="financeiroRelatorioStatus">Status</label><select id="financeiroRelatorioStatus"><option value="TODOS">Todos</option><option value="ABERTO">Não pagos</option><option value="PAGO">Pagos</option><option value="VENCIDO">Vencidos</option></select></div>
                        <div class="financeiro-form-actions"><button type="button" class="btn-secondary" onclick="window.prepararRelatorioFinanceiro()"><i class="fa-solid fa-filter"></i> Filtrar</button></div>
                    </div>
                    <div id="financeiroRelatorioResumo" class="financeiro-relatorio-resumo"></div>
                    <div class="table-responsive">
                        <table class="financeiro-table">
                            <thead><tr><th><input type="checkbox" id="financeiroRelatorioTodos" onchange="window.marcarTodosRelatorioFinanceiro(this.checked)"></th><th>Tipo</th><th>Descrição</th><th>Vencimento</th><th>Valor</th><th>Status</th></tr></thead>
                            <tbody id="financeiroRelatorioLista"></tbody>
                        </table>
                    </div>
                    <div class="financeiro-form-actions" style="margin-top:14px; display:flex; gap:10px; flex-wrap:wrap;">
                        <button type="button" class="btn-secondary" onclick="window.imprimirRelatorioFinanceiro()"><i class="fa-solid fa-print"></i> Imprimir</button>
                        <button type="button" class="btn-secondary" onclick="window.baixarPdfRelatorioFinanceiro()"><i class="fa-solid fa-file-pdf"></i> Baixar PDF</button>
                        <button type="button" class="btn-secondary" onclick="window.enviarRelatorioFinanceiroWhatsapp()"><i class="fa-brands fa-whatsapp"></i> Enviar WhatsApp</button>
                    </div>
                    </div>
                </div>
            </section>

`;
    document.currentScript.insertAdjacentHTML('beforebegin', html);
})();

