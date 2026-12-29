(function() {
    const html = `            <!-- ====== HOME DASHBOARD ====== -->
            <section id="view-dashboard" class="view-section">
                <div class="main-header" style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 15px; margin-bottom: 25px;">
                    <div>
                        <h1><i class="fa-solid fa-gauge-high"></i> Painel de Controle</h1>
                        <p>Visão geral do sistema e indicadores de desempenho</p>
                    </div>
                    <div class="hide-on-print dashboard-actions" style="margin: 0; display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end;">
                        <button type="button" class="btn-action-card" id="btnAbrirControleProducao" data-dashboard-permission="controle-producao" onclick="window.abrirModalPatio()" style="padding: 12px 24px; gap: 10px;">
                            <i class="fa-solid fa-industry" style="font-size: 1.15rem;"></i> Controle de Producao Geral
                        </button>
                        <button type="button" class="btn-action-card" id="btnAbrirProducaoPatio" data-dashboard-permission="fluxo-patio" onclick="window.abrirProducaoPatio()" style="padding: 12px 24px; gap: 10px; background: rgba(37,99,235,0.12); border-color: rgba(96,165,250,0.35);">
                            <i class="fa-solid fa-truck-ramp-box" style="font-size: 1.15rem;"></i> Fluxo do Patio
                        </button>
                        <button type="button" class="btn-action-card" id="btnAbrirPatio3D" data-dashboard-permission="fluxo-patio" onclick="window.verPatio3D()" style="padding: 12px 24px; gap: 10px; background: rgba(15,118,110,0.12); border-color: rgba(15,118,110,0.4);">
                            <i class="fa-solid fa-warehouse" style="font-size: 1.15rem;"></i> Pátio em 3D
                        </button>
                    </div>
                </div>

                <div class="glass-panel hide-on-print" style="margin: -8px 0 18px 0; padding: 14px; border-radius: 8px;">
                    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap:10px; align-items:end;">
                        <div class="input-group" style="margin:0;">
                            <label>Mes dos KPIs</label>
                            <input type="month" id="dashFiltroMes">
                        </div>
                        <div class="input-group" style="margin:0;">
                            <label>Data inicial</label>
                            <input type="date" id="dashFiltroInicio">
                        </div>
                        <div class="input-group" style="margin:0;">
                            <label>Data final</label>
                            <input type="date" id="dashFiltroFim">
                        </div>
                        <button type="button" class="btn-primary" onclick="window.aplicarFiltroDashboard && window.aplicarFiltroDashboard()" style="height:42px; padding: 0 16px;"><i class="fa-solid fa-filter"></i> Aplicar</button>
                        <button type="button" class="btn-secondary" onclick="window.voltarMesAtualDashboard && window.voltarMesAtualDashboard()" style="height:42px; padding: 0 16px;"><i class="fa-solid fa-calendar-day"></i> Mes atual</button>
                    </div>
                    <small id="dashPeriodoInfo" style="display:block; margin-top:8px; color: var(--text-muted);">Indicadores baseados no periodo selecionado.</small>
                </div>

                <div id="dashAlertasMatos" class="glass-panel dash-alertas-matos" hidden aria-live="polite"></div>

                <div id="panelProducaoPatio" class="glass-panel fluxo-patio-panel" data-dashboard-permission="fluxo-patio" style="display: none; margin-bottom: 25px; padding: 22px; border-radius: 10px;">
                    <div style="display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 14px; margin-bottom: 16px;">
                        <div>
                            <h2 style="margin: 0; font-size: 1.25rem;"><i class="fa-solid fa-truck-ramp-box" style="color: #60a5fa;"></i> Fluxo do Pátio</h2>
                            <p id="producaoPatioInfo" style="margin: 4px 0 0 0; color: var(--text-muted); font-size: 0.9rem;">Atualizacao operacional do fluxo do patio.</p>
                            <div id="producaoPatioUltimaAlteracao" class="fluxo-patio-status" style="display:none;"></div>
                        </div>
                        <button type="button" class="btn-secondary" onclick="window.fecharProducaoPatio()" style="padding: 8px 14px; border-radius: 8px;"><i class="fa-solid fa-xmark"></i> Fechar</button>
                    </div>
                    <div id="producaoPatioResumoMobile" class="fp-resumo-mobile" aria-live="polite"></div>
                    <div class="fluxo-patio-toolbar" style="display:grid; grid-template-columns:minmax(200px, 1fr) minmax(180px, 1fr) auto auto auto auto auto; gap:10px; align-items:end; margin-bottom:16px;">
                        <div class="input-group" style="margin:0;"><label>Madeira sendo serrada</label><input type="text" id="producaoPatioSerrando" class="text-uppercase-input" placeholder="Ex: 1,7/11,0/1,20"></div>
                        <div class="input-group" style="margin:0;"><label for="producaoPatioMato">Mato da tora</label><input type="text" id="producaoPatioMato" class="text-uppercase-input" list="listaMatosSerradosFluxo" placeholder="Ex: MATO DO JOÃO" autocomplete="off"><datalist id="listaMatosSerradosFluxo"></datalist></div>
                        <button type="button" class="btn-primary" onclick="window.salvarSerrandoProducaoPatio()" style="height:42px;"><i class="fa-solid fa-floppy-disk"></i> Atualizar</button>
                        <button type="button" class="btn-secondary" onclick="window.toggleFormProducaoPatio()" style="height:42px;"><i class="fa-solid fa-plus"></i> Nova cubagem</button>
                        <button type="button" class="btn-secondary btn-foto-contagem" onclick="window.abrirFotoContagemPatio()" style="height:42px;"><i class="fa-solid fa-camera"></i> Ler foto</button>
                        <button type="button" class="btn-secondary" onclick="window.imprimirListaProducaoPatio()" style="height:42px;"><i class="fa-solid fa-print"></i> Imprimir</button>
                        <button type="button" class="btn-secondary btn-patio3d-operador" onclick="window.verPatio3D()" style="height:42px;"><i class="fa-solid fa-warehouse"></i> Pátio em 3D</button>
                        <button type="button" class="btn-secondary" onclick="window.verPctsPatio3D()" style="height:42px;"><i class="fa-solid fa-cube"></i> Ver PCTs em 3D</button>
                    </div>
                    <div id="formProducaoPatio" class="package-entry-grid" data-aberto="0" style="display:none; margin-bottom:16px;">
                        <div class="input-group" style="margin:0;"><label>Classe</label><select id="prodPatioClasse"><option value="1a CLASSE">1a</option><option value="2a CLASSE">2a</option><option value="3a CLASSE">3a</option></select></div>
                        <div class="input-group" style="margin:0;"><label>Esp.</label><input type="text" id="prodPatioEsp" inputmode="decimal" placeholder="1,7"></div>
                        <div class="input-group" style="margin:0;"><label>Larg.</label><input type="text" id="prodPatioLarg" inputmode="decimal" placeholder="11,0"></div>
                        <div class="input-group" style="margin:0;"><label>Comp.</label><input type="text" id="prodPatioComp" inputmode="decimal" placeholder="1,20"></div>
                        <div class="input-group" style="margin:0;"><label>Pacotes</label><input type="number" id="prodPatioPacotes" min="1" value="1"></div>
                        <div class="input-group" style="margin:0;"><label>Alturas</label><input type="number" id="prodPatioAlturas" min="1" placeholder="50"></div>
                        <div class="input-group" style="margin:0;"><label>Largura</label><input type="number" id="prodPatioLarguraPacote" min="1" placeholder="10"></div>
                        <div class="input-group" style="margin:0;"><label>Amarras</label><input type="number" id="prodPatioAmarras" min="0" value="0"></div>
                        <div class="package-entry-total">
                            <span>Pecas do pacote</span>
                            <strong id="prodPatioTotalPecas">0 pcs</strong>
                        </div>
                        <div class="package-entry-total">
                            <span>Volume total</span>
                            <strong id="prodPatioTotalVolume">0,000 m3</strong>
                        </div>
                        <div id="prodPatioConfigSugestao" class="patio-config-suggestion" hidden></div>
                        <button type="button" class="btn-primary" onclick="window.adicionarCubagemProducaoPatio()" style="height:42px;"><i class="fa-solid fa-check"></i> Adicionar</button>
                    </div>
                    <p class="fp-legenda-mobile">Primeiro a 1ª classe, depois a 2ª e a 3ª, da maior cubagem para a menor. Cor = classe: 1ª verde · 2ª amarelo · 3ª vermelho. (altura × largura) + amarras = peças por pacote.</p>
                    <div id="resumoProducaoPatioClasses" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(160px, 1fr)); gap:10px; margin-bottom:16px;"></div>
                    <div class="fluxo-patio-selection-bar" id="fluxoPatioSelectionBar">
                        <label class="fluxo-patio-select-all"><input type="checkbox" id="fluxoPatioSelecionarTodos" onchange="window.selecionarTodosFluxoPatio(this.checked)"> Selecionar todos</label>
                        <span id="fluxoPatioSelecaoResumo">Nenhum lote selecionado</span>
                        <div class="fluxo-patio-selection-actions">
                            <button type="button" class="btn-secondary" id="btnEditarSelecionadosFluxoPatio" onclick="window.editarCubagemSelecionadaFluxoPatio()" disabled><i class="fa-solid fa-pen-to-square"></i> Editar cubagem</button>
                            <button type="button" class="btn-secondary" id="btnExcluirSelecionadosFluxoPatio" onclick="window.excluirSelecionadosFluxoPatio()" disabled><i class="fa-solid fa-trash-can"></i> Excluir selecionados</button>
                            <button type="button" class="btn-danger" id="btnLimparTudoFluxoPatio" onclick="window.limparTudoFluxoPatio()"><i class="fa-solid fa-trash-can-arrow-up"></i> Limpar tudo</button>
                        </div>
                    </div>
                    <div class="table-container">
                        <table>
                            <thead class="fluxo-patio-head"><tr><th class="hide-on-print">Sel.</th><th>Classe</th><th>Cubagem</th><th>Pacotes</th><th>Volume</th><th>Acoes</th></tr></thead>
                            <tbody id="producaoPatioLista"><tr><td colspan="6" style="text-align:center; padding: 18px; color: var(--text-muted);">Abra a producao para carregar os dados.</td></tr></tbody>
                        </table>
                    </div>
                    <div id="producaoPatioCards" class="fluxo-patio-cards" aria-live="polite"></div>
                </div>

                <!-- Cards de Resumo -->
                <div class="dashboard-grid" data-dashboard-permission="indicadores">
                    <div class="kpi-card glass-panel" data-dashboard-view="madeira">
                        <div class="kpi-icon"><i class="fa-solid fa-truck-moving"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-total-cargas">0</h3>
                            <p>Total de Cargas</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="madeira">
                        <div class="kpi-icon"><i class="fa-solid fa-layer-group"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-volume-total">0 m³</h3>
                            <p>Madeira Vendida</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="toras">
                        <div class="kpi-icon"><i class="fa-solid fa-tree"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-entrada-toras">0 m³</h3>
                            <p>Conferência de Carga de Tora</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="financeiro" title="Madeira serrada + cavaco/pó de serra no período">
                        <div class="kpi-icon" style="color:#0f766e;"><i class="fa-solid fa-sack-dollar"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-faturamento-geral">R\$ 0,00</h3>
                            <p>Faturamento Geral</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="madeira">
                        <div class="kpi-icon"><i class="fa-solid fa-dollar-sign"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-faturamento-madeira">R\$ 0,00</h3>
                            <p>Faturamento Madeira</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="subprodutos">
                        <div class="kpi-icon"><i class="fa-solid fa-leaf"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-faturamento-sub">R\$ 0,00</h3>
                            <p>Fat. Cavaco/Pó</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="subprodutos">
                        <div class="kpi-icon"><i class="fa-solid fa-fill-drip"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-volume-sub">0 m³</h3>
                            <p>Vol. Cavaco/Pó</p>
                        </div>
                    </div>
	                    <div class="kpi-card glass-panel" data-dashboard-view="rendimento">
	                        <div class="kpi-icon"><i class="fa-solid fa-industry"></i></div>
	                        <div class="kpi-data">
	                            <h3 id="dash-rendimento-serraria">0%</h3>
	                            <p>Rendimento Serraria</p>
	                        </div>
	                    </div>
	                    <div class="kpi-card glass-panel">
	                        <div class="kpi-icon"><i class="fa-solid fa-user-tie"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-total-clientes">0</h3>
                            <p>Clientes Ativos</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="estoque">
                        <div class="kpi-icon"><i class="fa-solid fa-boxes-stacked"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-total-estoque">0</h3>
                            <p>Itens Acabando</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="despesas">
                        <div class="kpi-icon" style="color:#ef4444;"><i class="fa-solid fa-arrow-trend-down"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-despesas-mes">R\$ 0,00</h3>
                            <p>Despesas</p>
                        </div>
                    </div>
                    <div class="kpi-card glass-panel" data-dashboard-view="financeiro">
                        <div class="kpi-icon" style="color:#16a34a;"><i class="fa-solid fa-scale-balanced"></i></div>
                        <div class="kpi-data">
                            <h3 id="dash-comparativo-financeiro">R\$ 0,00</h3>
                            <p>Comparativo Financeiro</p>
                        </div>
                    </div>
                </div>

                <!-- Gráficos -->
                <div class="charts-container">
                    <div class="chart-box glass-panel" style="min-height: 360px; padding-bottom: 28px;">
	                        <h3 id="chartDashboardBarTitle"><i class="fa-solid fa-chart-bar"></i> Volume por Espessura</h3>
                        <canvas id="chartVolumeEspessura"></canvas>
                    </div>
                    <div class="chart-box glass-panel" style="min-height: 360px; padding-bottom: 28px;">
                        <h3 id="chartDashboardLineTitle"><i class="fa-solid fa-chart-line"></i> Vendas por Período</h3>
	                        <canvas id="chartVendasPeriodo"></canvas>
	                </div>
                <div id="dashboardResumoAnalitico" class="glass-panel" style="margin-top: 20px; padding: 18px; border-radius: 8px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;">
                    <div><small style="color: var(--text-muted);">Maior carga</small><strong id="dash-resumo-maior-carga" style="display:block; color: var(--accent-color); margin-top: 4px;">-</strong></div>
                    <div><small style="color: var(--text-muted);">Dia mais vendido</small><strong id="dash-resumo-melhor-dia" style="display:block; color: var(--accent-color); margin-top: 4px;">-</strong></div>
                    <div><small style="color: var(--text-muted);">Mais vendidas</small><strong id="dash-resumo-madeiras" style="display:block; color: var(--accent-color); margin-top: 4px;">-</strong></div>
                </div>
                <div id="dashboardRelatorioMensal" class="glass-panel" style="margin-top: 14px; padding: 14px 16px; border-radius: 8px; display:flex; justify-content:space-between; gap:12px; align-items:center; flex-wrap:wrap; opacity:0.92;">
                    <div>
                        <strong style="display:block;">Relatório mensal painel de controle</strong>
                        <small id="dash-relatorio-mensal-info" style="color: var(--text-muted);">Fechamento mensal ainda não salvo.</small>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;"><button type="button" class="btn-secondary" onclick="window.visualizarRelatorioMensalDashboard && window.visualizarRelatorioMensalDashboard()" style="padding:8px 12px;"><i class="fa-solid fa-eye"></i> Visualizar mês</button><button type="button" class="btn-secondary" onclick="window.salvarRelatorioMensalDashboard && window.salvarRelatorioMensalDashboard()" style="padding:8px 12px;"><i class="fa-solid fa-floppy-disk"></i> Salvar mês</button></div>
                </div>
                </div>
            </section>`;
    document.currentScript.insertAdjacentHTML('beforebegin', html);
})();
