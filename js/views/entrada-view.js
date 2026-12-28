(function() {
    const html = `            <!-- ====== TELA: ENTRADA DE MADEIRA/TORA ====== -->
            <section id="view-entrada" class="view-section" style="display: none;">
                <div class="main-header">
                    <h1><i class="fa-solid fa-clipboard-check"></i> Conferência de Carga de Tora (M³)</h1>
                    <p>Cadastro de empreiteiros, controle de cubagem de cargas e financeiro de extração.</p>
                </div>

                <!-- TABS DE ENTRADA -->
                <div class="tabs-container hide-on-print" style="display: flex; gap: 15px; margin-bottom: 25px; border-bottom: 1.5px solid var(--panel-border); padding-bottom: 12px; flex-wrap: wrap; justify-content: flex-start;">
                    <button type="button" id="btnTabEntradaRegistro" onclick="window.switchTabEntrada('registro')" style="background: none; border: none; color: var(--accent-color); border-bottom: 3px solid var(--accent-color); padding: 10px 20px; font-weight: bold; cursor: pointer; font-family: 'Inter', sans-serif; display: flex; align-items: center; gap: 8px; transition: all 0.2s; font-size: 0.95rem;">
                        <i class="fa-solid fa-calculator"></i> Registrar M³
                    </button>
                    <button type="button" id="btnTabEntradaLista" onclick="window.switchTabEntrada('lista')" style="background: none; border: none; color: var(--text-muted); padding: 10px 20px; font-weight: bold; cursor: pointer; font-family: 'Inter', sans-serif; display: flex; align-items: center; gap: 8px; transition: all 0.2s; font-size: 0.95rem;">
                        <i class="fa-solid fa-list"></i> Últimas Entradas
                    </button>
                    <button type="button" id="btnTabEntradaDescarregamento" onclick="window.switchTabEntrada('descarregamento')" style="background: none; border: none; color: var(--text-muted); padding: 10px 20px; font-weight: bold; cursor: pointer; font-family: 'Inter', sans-serif; display: flex; align-items: center; gap: 8px; transition: all 0.2s; font-size: 0.95rem;">
                        <i class="fa-solid fa-truck-ramp-box"></i> Descarregamento
                    </button>
                    <button type="button" id="btnTabEntradaEmpreiteiros" onclick="window.switchTabEntrada('empreiteiros')" style="background: none; border: none; color: var(--text-muted); padding: 10px 20px; font-weight: bold; cursor: pointer; font-family: 'Inter', sans-serif; display: flex; align-items: center; gap: 8px; transition: all 0.2s; font-size: 0.95rem;">
                        <i class="fa-solid fa-users-gear"></i> Empreiteiros
                    </button>
                    <button type="button" id="btnRendimentoMatos" onclick="window.abrirRendimentoMatos()" style="background: none; border: none; color: var(--text-muted); padding: 10px 20px; font-weight: bold; cursor: pointer;">
                        <i class="fa-solid fa-chart-line"></i> Rendimento por mato
                    </button>
                </div>

                <!-- GRID UNIFICADO BILATERAL DE DUAS COLUNAS PARA ENTRADA DE TORAS -->
                <div class="form-table-grid" id="gridEntradasGeralLayout" style="max-width: 1350px; margin: 0 auto; position: relative;">
                    <!-- Coluna da Esquerda: Formulários -->
                    <div class="form-column-left" style="display: flex; flex-direction: column; gap: 2rem; width: 100%;">
                        
                        <!-- Cadastro de Empreiteiros -->
                        <div class="glass-panel" id="cardFormEmpreiteiro" style="margin-bottom: 0; display: none;">
                            <div class="section-title">
                                <h2><i class="fa-solid fa-users-gear"></i> Cadastro de Empreiteiros</h2>
                            </div>
                            <form id="formEmpreiteiro" class="grid-form form-empreiteiro">
                                <div class="input-group">
                                    <label for="empNome">Nome do Empreiteiro *</label>
                                    <input type="text" id="empNome" class="text-uppercase-input" required placeholder="Ex: José da Silva">
                                </div>
                                <div class="input-group">
                                    <label for="empContato">Contato (Telefone/WhatsApp)</label>
                                    <input type="text" id="empContato" placeholder="(00) 00000-0000">
                                </div>
                                <div class="input-group emp-matos-group">
                                    <label for="empMato">Matos</label>
                                    <div class="emp-matos-labels">
                                        <span>Mato</span>
                                        <span>Tora</span>
                                        <span>Lenha</span>
                                        <span>Outros</span>
                                        <span>Corte/Remocao</span>
                                        <span></span>
                                    </div>
                                    <div class="emp-matos-row">
                                        <input type="text" id="empMato" class="text-uppercase-input" placeholder="Ex: Mato Santa Rita">
                                        <input type="text" id="empMatoValor" placeholder="Tora R\$ / m3" style="margin-bottom: 0;">
                                        <input type="text" id="empMatoValorLenha" placeholder="Lenha R\$ / m3" style="margin-bottom: 0;">
                                        <input type="text" id="empMatoValorOutros" placeholder="Outros R\$ / m3" style="margin-bottom: 0;">
                                        <input type="text" id="empMatoValorCorte" placeholder="Corte/Remocao R\$ / m3" style="margin-bottom: 0;">
                                        <button type="button" id="btnAdicionarMatoEmpreiteiro" class="btn-primary"><i class="fa-solid fa-plus"></i> Adicionar</button>
                                    </div>
                                    <div id="empMatosLista" style="display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px;"></div>
                                </div>
                                <div class="input-group">
                                    <label for="empPix">Chave PIX para Pagamento</label>
                                    <input type="text" id="empPix" placeholder="CPF, Celular ou E-mail">
                                </div>
                                <div class="input-group" style="grid-column: 1 / -1; justify-content: flex-end;">
                                    <button type="submit" class="btn-primary"><i class="fa-solid fa-save"></i> Salvar Empreiteiro</button>
                                </div>
                            </form>
                        </div>

                        <!-- Calculadora de Cubagem -->
                        <div class="glass-panel" id="cardFormEntrada" style="margin-bottom: 0;">
                            <div class="section-title">
                                <h2><i class="fa-solid fa-calculator"></i> Calculadora de M³</h2>
                            </div>
                            <form id="formEntrada" class="grid-form">
                                <div class="input-group" style="grid-column:1 / -1; display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:10px 12px; border:1px solid var(--panel-border); border-radius:8px; background:rgba(15,143,166,.04);">
                                    <strong style="margin-right:auto;">Preencher pelo romaneio</strong>
                                    <button type="button" class="btn-secondary" id="btnFotoRomaneioEntrada"><i class="fa-solid fa-camera" aria-hidden="true"></i> Tirar foto</button>
                                    <button type="button" class="btn-secondary" id="btnAnexarRomaneioEntrada"><i class="fa-solid fa-paperclip" aria-hidden="true"></i> Anexar foto ou PDF</button>
                                    <input type="file" id="fotoRomaneioEntradaCamera" accept="image/*" capture="environment" hidden>
                                    <input type="file" id="fotoRomaneioEntradaArquivo" accept="image/*,.pdf,application/pdf" hidden>
                                </div>
                                <div class="input-group">
                                    <label for="entOrigemTora">Origem da tora *</label>
                                    <select id="entOrigemTora" required>
                                        <option value="EMPREITEIRO">Empreiteiro</option>
                                        <option value="COMPRA_AVULSA">Compra avulsa</option>
                                    </select>
                                </div>
                                <div class="input-group">
                                    <label for="entEmpreiteiro">Empreiteiro *</label>
                                    <select id="entEmpreiteiro" required>
                                        <option value="">Selecione o Empreiteiro...</option>
                                        <!-- Preenchido via JS -->
                                    </select>
                                </div>
                                <div class="input-group" id="grupoFornecedorAvulso" style="display:none;">
                                    <label for="entFornecedorAvulso">Fornecedor avulso *</label>
                                    <input type="text" id="entFornecedorAvulso" class="text-uppercase-input" placeholder="Ex: Fazenda Sao Pedro">
                                </div>
                                <div class="input-group">
                                    <label for="entMato">Mato</label>
                                    <select id="entMatoSelect" style="display: none;"></select>
                                    <input type="text" id="entMato" class="text-uppercase-input" placeholder="Ex: Mato Santa Rita">
                                </div>
                                <div class="input-group">
                                    <label for="entMapaMatoId">Local cadastrado no Mapa</label>
                                    <select id="entMapaMatoId">
                                        <option value="">Sem vínculo com o Mapa</option>
                                    </select>
                                </div>
                                <div class="input-group" id="grupoValorAvulso" style="display:none;">
                                    <label for="entValorAvulso">Valor compra avulsa (R$ / m³)</label>
                                    <input type="text" id="entValorAvulso" placeholder="R$ 0,00">
                                </div>
                                <div class="input-group">
                                    <label for="entProdutoCarga">Produto da carga *</label>
                                    <select id="entProdutoCarga" required>
                                        <option value="">Selecione...</option>
                                        <option value="TORA DE EUCALIPTO">TORA DE EUCALIPTO</option>
                                        <option value="TORA DE PINO">TORA DE PINO</option>
                                        <option value="LENHA">LENHA</option>
                                        <option value="OUTROS">OUTROS</option>
                                        <option value="CORTE/REMOCAO">CORTE/REMOCAO</option>
                                    </select>
                                </div>
                                <div class="input-group">
                                    <label for="entRomaneio">Nº Romaneio *</label>
                                    <input type="text" id="entRomaneio" class="text-uppercase-input" required placeholder="Ex: ROM-1004">
                                </div>
                                <div class="input-group">
                                    <label for="entMotorista">Nome do Motorista *</label>
                                    <input type="text" id="entMotorista" class="text-uppercase-input" required placeholder="Ex: Carlos Motorista">
                                </div>
                                <div class="input-group">
                                    <label for="entCaminhao">Caminhão da Frota Própria</label>
                                    <select id="entCaminhao">
                                        <option value="">Selecionar caminhão do Controle de Frota...</option>
                                    </select>
                                    <input type="text" id="entCaminhaoManual" class="text-uppercase-input" placeholder="Informe somente se não estiver cadastrado" style="display:none; margin-top:8px;">
                                </div>
                                <div class="input-group">
                                    <label for="entPlaca">Placa do Caminhão *</label>
                                    <input type="text" id="entPlaca" class="text-uppercase-input" required placeholder="ABC-1234">
                                </div>
                                <div class="input-group">
                                    <label for="entData">Data de Entrada</label>
                                    <input type="date" id="entData" required>
                                </div>
                                <div class="input-group">
                                    <label for="entHorario">Horário da Chegada</label>
                                    <input type="time" id="entHorario" required>
                                </div>

                                <!-- Medidas Base -->
                                <div style="grid-column: 1 / -1; margin-top: 15px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 5px;">
                                    <h3 style="color:var(--accent-color); font-size: 0.95rem;"><i class="fa-solid fa-ruler-combined"></i> Medidas da Carroceria / Carga</h3>
                                </div>

                                <div class="input-group">
                                    <label>Comprimento (m) *</label>
                                    <input type="text" id="entComp" inputmode="decimal" required placeholder="Ex: 7,20">
                                </div>
                                <div class="input-group">
                                    <label>Largura Média (m) *</label>
                                    <input type="text" id="entLarg" inputmode="decimal" required placeholder="Ex: 2,40">
                                </div>
                                <div style="grid-column:1 / -1; display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-top:4px; padding:10px 12px; border:1px solid rgba(15,118,110,.22); border-radius:8px; background:rgba(15,118,110,.05);">
                                    <button type="button" class="btn-secondary" id="btnTemDescarga" aria-pressed="false" data-ativo="false" style="display:inline-flex; align-items:center; gap:8px; min-height:38px;">
                                        <i class="fa-solid fa-truck-ramp-box" aria-hidden="true"></i>
                                        <span id="entTemDescargaLabel">Sem descarregamento</span>
                                    </button>
                                    <small id="entTemDescargaAjuda" style="color:#64748b; line-height:1.35;">Ative somente quando houver pagamento pelo descarregamento desta carga.</small>
                                </div>

                                <div id="entDescargaCampos" hidden style="grid-column:1 / -1; padding:12px; border:1px solid rgba(45,212,191,.28); border-radius:8px; background:rgba(45,212,191,.05);">
                                    <div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:14px; align-items:start;">
                                <div class="input-group" style="margin:0;">
                                    <label for="entValorDescarga">Valor descarregamento (R\$ / m³)</label>
                                    <input type="text" id="entValorDescarga" inputmode="decimal" placeholder="R\$ 0,00" value="R\$ 0,00">
                                    <label style="display:flex; align-items:center; gap:6px; margin-top:6px; color:#64748b; font-size:.75rem; cursor:pointer;"><input type="checkbox" id="entValorDescargaManual" style="accent-color:#0f766e;"> Valor manual, inclusive R\$ 0,00</label>
                                    <small id="entAvisoDescargaHorario" style="color:#22c55e; font-size: 0.75rem; line-height: 1.3;">Definido pelas regras de pagamento.</small>
                                </div>

                                <div class="input-group" style="margin:0;">
                                    <label for="entFuncionariosDescarga">Responsáveis pelo descarregamento</label>
                                    <div class="descarga-funcionarios-picker" id="entFuncionariosDescargaPicker">
                                        <button type="button" class="descarga-funcionarios-trigger" id="btnFuncionariosDescarga" aria-expanded="false" aria-controls="entFuncionariosDescargaMenu">
                                            <span id="entFuncionariosDescargaResumo">Carregando funcionários...</span>
                                            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
                                        </button>
                                        <div class="descarga-funcionarios-menu" id="entFuncionariosDescargaMenu" hidden>
                                            <div class="descarga-funcionarios-search">
                                                <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
                                                <input type="search" id="buscarFuncionariosDescarga" placeholder="Buscar funcionário" autocomplete="off">
                                            </div>
                                            <div class="descarga-funcionarios-lista" id="entFuncionariosDescargaLista"></div>
                                        </div>
                                    </div>
                                    <select id="entFuncionariosDescarga" multiple hidden aria-hidden="true" tabindex="-1">
                                        <option value="" disabled>Carregando funcionários...</option>
                                    </select>
                                    <small style="color:#94a3b8; font-size:.75rem; line-height:1.35;">Selecione um ou mais nomes. Com mais de um, a divisão dos metros aparecerá abaixo.</small>
                                </div>
                                    </div>
                                <div id="entDivisaoDescarga" style="display:none; margin-top:14px; border-top:1px solid rgba(45,212,191,.28); padding-top:12px;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                                        <strong style="color:#0f766e; font-size:.82rem;"><i class="fa-solid fa-people-group"></i> Metros creditados por responsável</strong>
                                        <button type="button" class="btn-secondary" id="btnDividirDescargaIgual" style="padding:6px 10px; font-size:.75rem;"><i class="fa-solid fa-arrows-left-right-to-line"></i> Dividir igualmente</button>
                                    </div>
                                    <div id="entDivisaoDescargaLista" style="display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px;"></div>
                                    <small id="entDivisaoDescargaResumo" style="display:block; margin-top:10px; color:#64748b;"></small>
                                </div>
                                </div>

                                <!-- Alturas -->
                                <div style="grid-column: 1 / -1; margin-top: 10px;">
                                    <p style="font-size: 0.8rem; color:#aaa; margin-bottom: 5px;">Alturas da carroceria: preencha de 1 a 4 pontos por lado. A média considera somente os pontos informados.</p>
                                </div>

                                <div class="entrada-alturas-grid" style="grid-column: 1 / -1; display:grid; grid-template-columns: repeat(4, minmax(105px, 1fr)); gap:10px;">
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#2cc990; font-size: 0.75rem;">Lado Esq. 1 (m)</label>
                                        <input type="text" id="entAltEsq1" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#2cc990; font-size: 0.75rem;">Lado Esq. 2 (m)</label>
                                        <input type="text" id="entAltEsq2" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#2cc990; font-size: 0.75rem;">Lado Esq. 3 (m)</label>
                                        <input type="text" id="entAltEsq3" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#2cc990; font-size: 0.75rem;">Lado Esq. 4 (m)</label>
                                        <input type="text" id="entAltEsq4" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>

                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#3498db; font-size: 0.75rem;">Lado Dir. 1 (m)</label>
                                        <input type="text" id="entAltDir1" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#3498db; font-size: 0.75rem;">Lado Dir. 2 (m)</label>
                                        <input type="text" id="entAltDir2" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#3498db; font-size: 0.75rem;">Lado Dir. 3 (m)</label>
                                        <input type="text" id="entAltDir3" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                    <div class="input-group" style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 8px;">
                                        <label style="color:#3498db; font-size: 0.75rem;">Lado Dir. 4 (m)</label>
                                        <input type="text" id="entAltDir4" inputmode="decimal" placeholder="m" style="padding: 8px; font-size: 0.9rem;">
                                    </div>
                                </div>

                                <!-- Resultado Real-Time -->
                                <div style="grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 15px; margin-top: 15px;">
                                    <div style="text-align: center; padding: 15px; background: rgba(44, 201, 144, 0.1); border: 1px dashed var(--accent-color); border-radius: 8px;">
                                        <h4 style="margin: 0; color:#ccc; font-size: 0.8rem;">Volume M³</h4>
                                        <div id="entResultadoVolume" style="font-size: 1.8rem; font-weight: bold; color:var(--accent-color); margin-top: 5px;">0.000 m³</div>
                                        <small id="entInfoMedia" style="color:#aaa; font-size: 0.75rem;">Média: 0.00m</small>
                                        <button type="button" class="btn-secondary btn-3d-madeira" onclick="window.verCargaTora3D()" style="margin-top:8px; width:100%;"><i class="fa-solid fa-cube"></i> Ver carga em 3D</button>
                                    </div>
                                    <div id="entCardFinanceiroEmpreiteiro" style="text-align: center; padding: 15px; background: rgba(52, 152, 219, 0.1); border: 1px dashed #3498db; border-radius: 8px;">
                                        <h4 style="margin: 0; color:#ccc; font-size: 0.8rem;">Acerto Empreiteiro</h4>
                                        <div id="entResultadoFinanceiro" style="font-size: 1.8rem; font-weight: bold; color:#3498db; margin-top: 5px;">R\$ 0,00</div>
                                        <small id="entInfoFinanceira" style="display:block; margin-top:8px; color:#d8e8f5; font-size: 0.78rem; line-height:1.45;">Acerto: 0,00 m³ × R\$ 0,00/m³ = R\$ 0,00</small>
                                    </div>
                                    <div id="entCardFinanceiroDescarga" style="text-align: center; padding: 15px; background: rgba(245, 158, 11, 0.1); border: 1px dashed #f59e0b; border-radius: 8px;">
                                        <h4 style="margin: 0; color:#ccc; font-size: 0.8rem;">Total Descarga</h4>
                                        <div id="entResultadoDescarga" style="font-size: 1.8rem; font-weight: bold; color:#f59e0b; margin-top: 5px;">R\$ 0,00</div>
                                        <small id="entInfoDescarga" style="color:#aaa; font-size: 0.75rem;">Aguardando medidas da carga.</small>
                                    </div>
                                </div>

                                <div class="input-group" style="grid-column: 1 / -1; justify-content: flex-end; margin-top: 15px;">
                                    <label for="entObservacaoCarga">Observação da carga</label>
                                    <textarea id="entObservacaoCarga" class="text-uppercase-input" rows="3" placeholder="Observações sobre a carga, produto ou conferência..." style="width:100%; resize:vertical;"></textarea>
                                </div>

                                <div class="input-group" style="grid-column: 1 / -1; justify-content: flex-end; margin-top: 15px; display:flex; gap:10px; flex-wrap:wrap;">
                                    <button type="button" id="btnCancelarEdicaoEntrada" class="btn-secondary" style="display:none; padding: 12px 24px; font-size: 1rem;"><i class="fa-solid fa-xmark"></i> Cancelar edição</button>
                                    <button type="submit" class="btn-primary" style="padding: 12px 24px; font-size: 1rem;"><i class="fa-solid fa-save"></i> Registrar Entrada</button>
                                </div>
                            </form>
                        </div>
                    </div>

                    <!-- Coluna da Direita: Listas de Dados -->
                    <div class="table-column-right" style="display: flex; flex-direction: column; gap: 2rem; width: 100%;">
                        
                        <!-- Lista de Empreiteiros -->
                        <div class="glass-panel" id="panelListaEmpreiteiros" style="margin-bottom: 0; display: none; width: 100%;">
                            <div class="section-title" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;">
                                <h2><i class="fa-solid fa-list-ul"></i> Empreiteiros</h2>
                                <div style="display: flex; gap: 8px; align-items: center;">
                                    <button type="button" id="btnNovoEmpreiteiro" class="btn-primary" style="padding: 8px 12px; font-size: 0.85rem; height: 35px; border-radius: 8px;"><i class="fa-solid fa-plus"></i> Novo Empreiteiro</button>
                                    <input type="text" id="filtroEmpreiteirosBusca" placeholder="Buscar por Nome ou Mato..." style="padding: 8px 12px; font-size: 0.85rem; width: 190px; margin-bottom: 0;">
                                    <button type="button" id="btnOrdenarEmpreiteiros" class="btn-primary" style="padding: 8px 12px; font-size: 0.85rem; height: 35px; border-radius: 8px;"><i class="fa-solid fa-arrow-down-a-z"></i> A-Z</button>
                                </div>
                            </div>
                            <div class="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th>Nome</th>
                                            <th>Contato</th>
                                            <th>Mato</th>
                                            <th>Valores (R\$/m³)</th>
                                            <th>PIX</th>
                                            <th>Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="listaEmpreiteiros">
                                        <!-- Preenchido via JS -->
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        <!-- Últimas Entradas -->
                        <div class="glass-panel" id="panelListaEntradas" style="margin-bottom: 0; display: none; flex-direction: column; width: 100%;">
                            <div class="section-title" style="display: flex; flex-direction: column; gap: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 12px; margin-bottom: 15px;">
                                <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap;">
                                    <h2 style="margin: 0;"><i class="fa-solid fa-list"></i> Últimas Entradas</h2>
                                    <button type="button" id="btnToggleFechamentoExtracao" class="btn-secondary" aria-expanded="false" style="height:34px; padding:0 12px; display:inline-flex; align-items:center; gap:7px;">
                                        <i class="fa-solid fa-file-invoice-dollar"></i><span>Mostrar fechamento</span>
                                    </button>
                                </div>
                                
                                <!-- Filtros Avançados por Nome e Período -->
                                <div class="filters-row" style="display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; width: 100%;">
                                    <div class="input-group" style="margin-bottom: 0; flex: 1; min-width: 150px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Buscar por Fornecedor / Mato / Romaneio</label>
                                        <input type="text" id="filtroEntradasNome" placeholder="Buscar..." style="padding: 8px 12px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                    <div class="input-group" style="margin-bottom: 0; width: 140px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Data Início</label>
                                        <input type="date" id="filtroEntradasDataInicio" style="padding: 8px 10px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                    <div class="input-group" style="margin-bottom: 0; width: 140px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Data Fim</label>
                                        <input type="date" id="filtroEntradasDataFim" style="padding: 8px 10px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                </div>
                            </div>
                            
                            <div class="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th style="width: 40px; text-align: center;"><input type="checkbox" id="checkAllEntradas" style="transform: scale(1.25); cursor: pointer;"></th>
                                            <th>Data/Hora</th>
                                            <th>Fornecedor</th>
                                            <th>Placa</th>
                                            <th>Dimensões</th>
                                            <th>Volume</th>
                                            <th>Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="listaEntradas">
                                        <!-- Preenchido via JS -->
                                    </tbody>
                                </table>
                            </div>

                            <!-- Painel de Relatório de Fechamento Consolidado -->
                            <div id="panelRelatorioConsolidado" data-fechamento-aberto="false" style="display:none; order: -1; margin-top: 0; margin-bottom: 20px; background: rgba(0, 0, 0, 0.25); border: 1px solid var(--panel-border); border-radius: 8px; padding: 15px;">
                                <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px dashed rgba(255,255,255,0.15); padding-bottom: 10px; margin-bottom: 10px;">
                                    <h3 style="margin: 0; color: var(--accent-color); font-size: 1rem;"><i class="fa-solid fa-file-invoice-dollar"></i> Fechamento Financeiro de Extração</h3>
                                    <div style="display:flex; align-items:center; justify-content:flex-end; gap:8px; flex-wrap:wrap;">
                                        <span class="badge" style="background: var(--primary-color);" id="fechamentoQtdCargas">0 Cargas Selecionadas</span>
                                        <span id="fechamentoEdicaoAviso" style="display:none; color:#facc15; font-size:.78rem; font-weight:800;">Editando fechamento</span>
                                        <button type="button" id="btnCancelarEdicaoFechamento" class="btn-secondary" style="display:none; height:30px; padding:0 9px;" title="Cancelar edição do fechamento"><i class="fa-solid fa-xmark"></i></button>
                                    </div>
                                </div>
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 15px;">
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Registros Selecionados</div>
                                        <div id="fechamentoRegistrosTotal" style="font-size: 1.4rem; font-weight: bold; color: var(--accent-color); margin-top: 5px;">0</div>
                                    </div>
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Volume Consolidado</div>
                                        <div id="fechamentoVolumeTotal" style="font-size: 1.4rem; font-weight: bold; color: var(--accent-color); margin-top: 5px;">0,000 m³</div>
                                    </div>
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Total a Pagar (Empreiteiros)</div>
                                        <div id="fechamentoValorTotal" style="font-size: 1.4rem; font-weight: bold; color: #3498db; margin-top: 5px;">R\$ 0,00</div>
                                    </div>
                                </div>
                                <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin-top: 15px;">
                                    <button type="button" id="btnGerarRelatorioConsolidado" class="btn-primary" style="width: 100%; background: var(--accent-color); color: #000; font-weight: bold; padding: 12px; font-size: 0.95rem; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 8px;">
                                        <i class="fa-solid fa-file-lines"></i> Gerar Relatório de Fechamento
                                    </button>
                                    <button type="button" id="btnSalvarFechamentoExtracao" class="btn-primary" style="width: 100%; background: #16a34a; color: white; font-weight: bold; padding: 12px; font-size: 0.95rem; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 8px;">
                                        <i class="fa-solid fa-folder-plus"></i> Salvar Fechamento
                                    </button>
                                </div>
                                <div id="panelFechamentosSalvosExtracao" style="margin-top: 18px; border-top: 1px dashed rgba(255,255,255,0.15); padding-top: 14px;">
                                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                                        <h3 style="margin:0; color:#eab308; font-size:0.98rem;"><i class="fa-solid fa-folder-tree"></i> Pastas de Fechamentos Salvos</h3>
                                        <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                            <select id="filtroFechamentoStatusExtracao" style="height:34px; border-radius:7px; background:#111827; color:white; border:1px solid var(--panel-border); padding:0 9px;">
                                                <option value="TODOS">Todos</option>
                                                <option value="ABERTO">Aberto</option>
                                                <option value="PARCIAL">Parcial</option>
                                                <option value="QUITADO">Quitado</option>
                                            </select>
                                            <input type="text" id="buscaFechamentoExtracao" placeholder="Buscar pasta..." style="height:34px; width:170px; border-radius:7px; padding:0 10px;">
                                            <button type="button" id="btnAtualizarFechamentosExtracao" class="btn-secondary" style="height:34px; padding:0 12px;"><i class="fa-solid fa-rotate"></i></button>
                                            <button type="button" class="btn-primary" onclick="window.quitarTodosFechamentosExtracaoPix && window.quitarTodosFechamentosExtracaoPix()" style="height:34px; padding:0 12px;" title="Registra o pagamento do saldo de todos os fechamentos em aberto como PIX"><i class="fa-brands fa-pix" aria-hidden="true"></i> Quitar todos (PIX)</button>
                                        </div>
                                    </div>
                                    <div id="listaFechamentosSalvosExtracao" class="fechamentos-salvos-lista">
                                        <div style="color:var(--text-muted); padding:14px; text-align:center;">Nenhum fechamento salvo ainda.</div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- Descarregamentos -->
                        <div class="glass-panel" id="panelDescarregamentos" style="margin-bottom: 0; display: none; width: 100%;">
                            <div class="section-title" style="display: flex; flex-direction: column; gap: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 12px; margin-bottom: 15px;">
                                <h2 style="margin: 0;"><i class="fa-solid fa-truck-ramp-box"></i> Descarregamento</h2>
                                <div class="filters-row" style="display: flex; gap: 10px; flex-wrap: wrap; align-items: flex-end; width: 100%;">
                                    <div class="input-group" style="margin-bottom: 0; flex: 1; min-width: 150px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Buscar por Fornecedor / Mato / Romaneio</label>
                                        <input type="text" id="filtroDescargaNome" placeholder="Buscar..." style="padding: 8px 12px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                    <div class="input-group" style="margin-bottom: 0; width: 140px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Data Início</label>
                                        <input type="date" id="filtroDescargaDataInicio" style="padding: 8px 10px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                    <div class="input-group" style="margin-bottom: 0; width: 140px;">
                                        <label style="font-size: 0.75rem; color: #ccc; margin-bottom: 4px;">Data Fim</label>
                                        <input type="date" id="filtroDescargaDataFim" style="padding: 8px 10px; font-size: 0.85rem; margin-bottom: 0; height: 38px;">
                                    </div>
                                    <div id="descargaSelecionadosInfo" style="padding:9px 12px; border:1px solid rgba(45,212,191,.35); border-radius:7px; color:#5eead4; font-weight:800; min-width:150px; text-align:center;">0 selecionados</div>
                                </div>
                            </div>
                            
                            <div class="table-container">
                                <table>
                                    <thead>
                                        <tr>
                                            <th style="width:40px; text-align:center;"><input type="checkbox" id="checkAllDescargas" style="transform: scale(1.2); cursor:pointer;"></th>
                                            <th>Data/Hora</th>
                                            <th>Fornecedor</th>
                                            <th>Dimensões</th>
                                            <th>Placa</th>
                                            <th>Volume</th>
                                            <th>Valor/m³</th>
                                            <th>Total</th>
                                            <th>Ações</th>
                                        </tr>
                                    </thead>
                                    <tbody id="listaDescarregamentos">
                                        <!-- Preenchido via JS -->
                                    </tbody>
                                </table>
                            </div>

                            <div style="margin-top: 20px; background: rgba(0, 0, 0, 0.25); border: 1px solid var(--panel-border); border-radius: 8px; padding: 15px;">
                                <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 15px;">
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Registros</div>
                                        <div id="descargaQtdTotal" style="font-size: 1.4rem; font-weight: bold; color: var(--accent-color); margin-top: 5px;">0</div>
                                    </div>
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Volume Total</div>
                                        <div id="descargaVolumeTotal" style="font-size: 1.4rem; font-weight: bold; color: var(--accent-color); margin-top: 5px;">0,00 m³</div>
                                    </div>
                                    <div style="text-align: center; padding: 10px; background: rgba(255, 255, 255, 0.02); border: 1px solid rgba(255,255,255,0.05); border-radius: 6px;">
                                        <div style="font-size: 0.8rem; color: #ccc;">Total Descarga</div>
                                        <div id="descargaValorTotal" style="font-size: 1.4rem; font-weight: bold; color: #f59e0b; margin-top: 5px;">R\$ 0,00</div>
                                    </div>
                                </div>
                                <button type="button" id="btnGerarRelatorioDescarga" class="btn-primary" style="width: 100%; margin-top: 15px; background: #f59e0b; color: #111827; font-weight: bold; padding: 12px; font-size: 0.95rem; border-radius: 6px; display: flex; align-items: center; justify-content: center; gap: 8px;">
                                    <i class="fa-solid fa-print"></i> Imprimir Relatório de Descarregamento
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </section>`;
    document.currentScript.insertAdjacentHTML('beforebegin', html);
})();

