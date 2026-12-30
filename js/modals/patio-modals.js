(function() {
    const html = `    <!-- MODAL: CONTROLE DE PRODUÇÃO E CONTAGEM DE PÁTIO -->
    <div id="modalControleProducao" class="modal-v2 patio-wood-theme" style="display: none; overflow-y: auto; background: rgba(0, 0, 0, 0.88); z-index: 9999;">
        <div class="modal-content-v2" style="max-width: 1200px; width: 95%; padding: 25px; border-radius: 16px; border: none; font-family: var(--font-main);">

            <!-- TOPO DA TELA -->
            <div class="patio-topo hide-on-print">
                <div class="patio-topo-titulo">
                    <h2>Controle de produção</h2>
                    <p id="patioUltimaAlteracao" style="display:none;"></p>
                </div>
                <div class="patio-topo-acoes">
                    <button type="button" id="btnToggleCadastroPatio" class="btn-patio-print" onclick="window.toggleCardCadastroPatio()" aria-controls="cardCadastroLotePatio" aria-expanded="false"><i id="iconeToggleCadastroPatio" class="fa-solid fa-plus"></i> <span id="textoToggleCadastroPatio">Novo lote</span></button>
                    <button type="button" id="btnImprimirEtiquetasFisicas" class="btn-patio-print"><i class="fa-solid fa-tags"></i> Imprimir etiquetas</button>
                    <button type="button" id="btnImprimirEtiquetas" class="btn-patio-print"><i class="fa-solid fa-file-lines"></i> Ver relatório</button>
                    <details class="orq-mais">
                        <summary>Mais</summary>
                        <div class="orq-mais-menu">
                            <button type="button" id="btnResumoProducaoPatio"><i class="fa-solid fa-chart-column"></i> Resumo da produção</button>
                            <button type="button" id="btnImportarFluxoPatio"><i class="fa-solid fa-file-import"></i> Importar do Fluxo do pátio</button>
                            <button type="button" id="btnEtiquetasAvulsasPatio"><i class="fa-solid fa-tag"></i> Etiquetas avulsas</button>
                            <button type="button" onclick="window.montarCargaPatio3D()"><i class="fa-solid fa-cube"></i> Montar carga em 3D</button>
                            <button type="button" id="btnZerarEtiquetas" class="perigo"><i class="fa-solid fa-circle-minus"></i> Zerar quantidades</button>
                            <button type="button" id="btnLimparTudoPatio" class="perigo"><i class="fa-solid fa-trash-can"></i> Limpar tudo</button>
                        </div>
                    </details>
                </div>
                <button type="button" onclick="window.fecharModalPatio()" class="btn-patio-exit patio-topo-sair"><i class="fa-solid fa-xmark"></i> Fechar</button>
            </div>

            <!-- ETIQUETA AVULSA -->
            <div id="painelEtiquetaAvulsaPatio" class="glass-panel etq-avulsa hide-on-print" style="display: none;">
                <div class="patio-topo">
                    <div class="patio-topo-titulo"><h3>Etiqueta avulsa</h3></div>
                    <button type="button" id="btnFecharEtiquetaAvulsaPatio" class="btn-patio-exit"><i class="fa-solid fa-xmark"></i> Fechar</button>
                </div>
                <div class="etq-avulsa-corpo">
                    <form id="formEtiquetaAvulsaPatio">
                        <div class="input-group etq-3"><label for="etqAvProduto">Produto</label><input type="text" id="etqAvProduto" data-etiqueta-avulsa value="Eucalipto" class="text-uppercase-input"></div>
                        <div class="input-group etq-3"><label for="etqAvClassificacao">Classificação</label><input type="text" id="etqAvClassificacao" data-etiqueta-avulsa placeholder="Ex: 1ª CLASSE"></div>
                        <div class="input-group etq-2"><label for="etqAvBitola1">Bitola 1</label><input type="text" id="etqAvBitola1" data-etiqueta-avulsa placeholder="1,8"></div>
                        <div class="input-group etq-2"><label for="etqAvBitola2">Bitola 2</label><input type="text" id="etqAvBitola2" data-etiqueta-avulsa placeholder="7,0"></div>
                        <div class="input-group etq-2"><label for="etqAvBitola3">Bitola 3</label><input type="text" id="etqAvBitola3" data-etiqueta-avulsa placeholder="2,40"></div>
                        <div class="input-group etq-3"><label for="etqAvAlturas">Altura (peças)</label><input type="text" id="etqAvAlturas" data-etiqueta-avulsa></div>
                        <div class="input-group etq-3"><label for="etqAvLargura">Largura (peças)</label><input type="text" id="etqAvLargura" data-etiqueta-avulsa></div>
                        <div class="input-group etq-6"><label for="etqAvAmarras">Amarras, pezinhos e meios</label><input type="text" id="etqAvAmarras" data-etiqueta-avulsa></div>
                        <div class="input-group etq-3"><label for="etqAvTotalPecas">Total de peças</label><input type="text" id="etqAvTotalPecas" data-etiqueta-avulsa readonly></div>
                        <div class="input-group etq-3"><label for="etqAvTotalM3">Total (m³)</label><input type="text" id="etqAvTotalM3" data-etiqueta-avulsa readonly></div>
                        <div class="orq-acoes etq-6">
                            <button type="button" id="btnLimparEtiquetaAvulsaPatio" class="btn-patio-print"><i class="fa-solid fa-eraser"></i> Limpar</button>
                            <button type="button" id="btnImprimirEtiquetaAvulsaPatio" class="btn-patio-print"><i class="fa-solid fa-print"></i> Imprimir</button>
                            <button type="button" id="btnAdicionarEtiquetaAvulsaPatio" class="btn-patio-print"><i class="fa-solid fa-plus"></i> Adicionar</button>
                        </div>
                    </form>
                    <div id="previewEtiquetaAvulsaPatio"></div>
                </div>
            </div>

            <!-- TOTAIS: pátio, por classe e o que já saiu em romaneio -->
            <div class="patio-kpi-grid">
                <div class="patio-kpi-card">
                    <span class="kpi-label">Total no pátio</span>
                    <div class="kpi-value"><span id="lblTotalPacotes">0</span> <span class="kpi-un">pct</span></div>
                    <small><span id="lblTotalVolume">0,000</span> m³</small>
                </div>
                <div class="patio-kpi-card patio-kpi-n1">
                    <span class="kpi-label">1ª classe</span>
                    <div class="kpi-value"><span id="lblPacotesHoje">0</span> <span class="kpi-un">pct</span></div>
                    <small><span id="lblPecasSelecionadasPatio">0,000</span> m³</small>
                </div>
                <div class="patio-kpi-card patio-kpi-n2">
                    <span class="kpi-label">2ª classe</span>
                    <div class="kpi-value"><span id="lblVolumeHoje">0</span> <span class="kpi-un">pct</span></div>
                    <small><span id="lblTotalPecasPatio">0,000</span> m³</small>
                </div>
                <div class="patio-kpi-card patio-kpi-n3">
                    <span class="kpi-label">3ª classe</span>
                    <div class="kpi-value"><span id="lblPacotesClasse3">0</span> <span class="kpi-un">pct</span></div>
                    <small><span id="lblVolumeClasse3">0,000</span> m³</small>
                </div>
                <div id="resumoPatioRomaneios" class="patio-kpi-romaneio hide-on-print"></div>
            </div>
            <div class="patio-dados hide-on-print">
                <div class="input-group" style="margin-bottom: 0; display:none;">
                    <label><i class="fa-solid fa-calendar-day"></i> Data da Contagem</label>
                    <input type="date" id="patioData" required>
                </div>
                <div class="input-group" style="margin-bottom: 0; display:none;">
                    <label><i class="fa-solid fa-cloud-sun"></i> Período / Turno</label>
                    <select id="patioPeriodo">
                        <option value="Manhã (Início do Dia)">Manhã (Início do Dia)</option>
                        <option value="Tarde (Fechamento do Pátio)">Tarde (Fechamento do Pátio)</option>
                        <option value="Contagem Especial">Contagem Especial</option>
                    </select>
                </div>
                <div class="input-group" style="margin-bottom: 0; display:none;">
                    <label><i class="fa-solid fa-clock"></i> Horário da Contagem</label>
                    <input type="time" id="patioHorario" required>
                </div>
                <div class="input-group">
                    <label for="patioSerrando">Madeira sendo serrada *</label>
                    <input type="text" id="patioSerrando" class="text-uppercase-input" placeholder="Ex: TÁBUA DE 1,7 / 8,5 / 1,20" required>
                </div>
                <div class="input-group">
                    <label for="patioMato">Mato da tora</label>
                    <input type="text" id="patioMato" class="text-uppercase-input" list="listaMatosSerrados" placeholder="Ex: MATO DO JOÃO (vários: separe com /)" autocomplete="off">
                    <datalist id="listaMatosSerrados"></datalist>
                </div>
            </div>

            <div id="painelResumoProducaoPatio" class="glass-panel hide-on-print" style="display:none;"></div>
            <!-- FORMULÁRIO DE LANÇAMENTO (abre em "Novo lote" ou ao editar uma linha) -->
            <div id="cardCadastroLotePatio" class="hide-on-print" style="display:none;">
                    <form id="formAdicionarItemPatio" class="patio-form-grid package-entry-grid">
                        <div class="input-group patio-campo-tipo">
                            <label for="patioItemTipo">Tipo</label>
                            <select id="patioItemTipo">
                                <option value="TÁBUA">TÁBUA</option>
                                <option value="VIGA">VIGA</option>
                                <option value="VIGOTA">VIGOTA</option>
                                <option value="RIPA">RIPA</option>
                                <option value="TABUADO">TABUADO</option>
                                <option value="OUTROS">OUTROS</option>
                            </select>
                        </div>
                        <div class="input-group patio-campo-classe">
                            <label for="patioItemClasse">Classe</label>
                            <select id="patioItemClasse" class="patio-classe-select patio-classe-1">
                                <option value="1ª CLASSE">1ª Classe</option>
                                <option value="2ª CLASSE">2ª Classe</option>
                                <option value="3ª CLASSE">3ª Classe</option>
                            </select>
                        </div>
                        <div class="input-group patio-especie-compacta">
                            <label>Espécie</label>
                            <div>
                                <label><input type="radio" name="patioItemEspecie" value="EUCALIPTO" checked> Eucalipto</label>
                                <label><input type="radio" name="patioItemEspecie" value="PINOS"> Pinos</label>
                                <label><input type="radio" name="patioItemEspecie" value="OUTROS"> Outros</label>
                            </div>
                        </div>
                        <div class="input-group patio-campo-medida">
                            <label for="patioItemEsp">Esp. (cm)</label>
                            <input type="text" id="patioItemEsp" placeholder="Ex: 1,8" required>
                        </div>
                        <div class="input-group patio-campo-medida">
                            <label for="patioItemLarg">Larg. (cm)</label>
                            <input type="text" id="patioItemLarg" placeholder="Ex: 7,0" required>
                        </div>
                        <div class="input-group patio-campo-medida">
                            <label for="patioItemComp">Comp. (m)</label>
                            <input type="text" id="patioItemComp" placeholder="Ex: 2,40" required>
                        </div>
                        <div class="input-group patio-campo-pacotes">
                            <label for="patioItemPacotes">Pacotes</label>
                            <input type="number" id="patioItemPacotes" min="1" placeholder="Qtd" required>
                        </div>
                        <div class="input-group patio-campo-formacao">
                            <label>Altura × largura + amarras</label>
                            <div class="package-entry-calc">
                                <input type="number" id="patioItemAltura" class="calc-patio" placeholder="Alt." aria-label="Altura (peças)">
                                <input type="number" id="patioItemCamada" class="calc-patio" placeholder="Larg." aria-label="Largura (peças)">
                                <input type="number" id="patioItemAmarras" class="calc-patio" placeholder="Am." aria-label="Amarras">
                            </div>
                        </div>
                        <div class="patio-totais-inline">
                        <div class="input-group package-entry-total patio-campo-pecas">
                            <label for="patioItemPecas">Peças/pacote</label>
                            <input type="number" id="patioItemPecas" min="1" placeholder="Total" required readonly>
                        </div>
                        <div class="input-group package-entry-total patio-campo-volume">
                            <label for="patioItemVolumePreview">Volume (m³)</label>
                            <input type="text" id="patioItemVolumePreview" placeholder="0,000" readonly>
                        </div>
                        </div>
                        <div id="patioItemConfigSugestao" class="patio-config-suggestion" hidden></div>
                        <div class="btn-add-lote-col">
                            <button type="submit" class="btn-patio-save"><i class="fa-solid fa-plus"></i> Adicionar</button>
                        </div>
                    </form>
                </div>

            <!-- LISTA DE PÁTIO -->
            <div class="lp-topo hide-on-print">
                <span id="patioSelecaoResumo" aria-live="polite"></span>
                <button type="button" id="btnEditarSelecionadosPatio" class="btn-patio-print" onclick="window.editarCubagemSelecionadaPatio()" disabled><i class="fa-solid fa-pen-to-square"></i> Editar cubagem</button>
                <button type="button" id="btnExcluirSelecionadosPatio" class="btn-patio-zerar" onclick="window.excluirSelecionadosPatio()" disabled><i class="fa-solid fa-trash-can"></i> Excluir selecionados</button>
            </div>
            <div id="listaItensPatioTemp" class="lp-lista"><p class="lp-vazio">Nenhum lote na lista. Use "Novo lote" para começar.</p></div>

            <!-- SALVAR: acompanha a rolagem até o fim da lista -->
            <div class="patio-salvar-barra hide-on-print">
                <button type="button" id="btnSalvarRelatorioPatio" class="btn-patio-save"><i class="fa-solid fa-floppy-disk"></i> Salvar Lançamento do Pátio</button>
            </div>

            <!-- HISTÓRICO DE CONTAGENS -->
            <details class="patio-historico-caixa hide-on-print">
                <summary>Histórico de contagens</summary>
                <div class="table-container patio-historico">
                    <table>
                        <thead>
                            <tr><th>Data / hora</th><th>Período</th><th>Madeira serrando</th><th class="num">Pacotes</th><th class="num">Peças</th><th class="num">Volume</th><th>Ações</th></tr>
                        </thead>
                        <tbody id="listaHistoricoPatio">
                            <tr>
                                <td colspan="7" class="patio-historico-vazio">Carregando histórico...</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </details>

        </div>
    </div>`;
    const modalEdicaoGrupo = `
        <div id="modalEdicaoGrupoCubagemPatio" class="modal-v2" style="display:none; align-items:center; justify-content:center; padding:18px; z-index:13000;">
            <div style="width:min(560px, 100%); background:#fffdf7; border:1px solid #d6c2a0; border-radius:10px; box-shadow:0 24px 70px rgba(15,23,42,.35); padding:22px; color:#172033;">
                <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:16px; margin-bottom:8px;">
                    <div><h3 style="margin:0; font-size:1.08rem;"><i class="fa-solid fa-pen-ruler" style="color:#0f766e;"></i> Editar cubagem em grupo</h3><p id="edicaoGrupoCubagemResumo" style="margin:6px 0 0; color:#64748b; font-size:.84rem;"></p></div>
                    <button type="button" onclick="window.fecharEdicaoGrupoCubagemPatio()" title="Fechar" style="border:0; background:transparent; color:#64748b; font-size:1.2rem; cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
                </div>
                <p style="margin:0 0 16px; color:#475569; font-size:.82rem; line-height:1.45;">As quantidades e configuracoes de cada ramificacao serao mantidas. Apenas a classe e as medidas serao atualizadas.</p>
                <div style="display:grid; grid-template-columns:repeat(4, minmax(0, 1fr)); gap:10px;">
                    <div class="input-group" style="margin:0;"><label>Classe</label><select id="edicaoGrupoClasse"><option value="1a CLASSE">1a</option><option value="2a CLASSE">2a</option><option value="3a CLASSE">3a</option></select></div>
                    <div class="input-group" style="margin:0;"><label>Esp.</label><input id="edicaoGrupoEsp" type="text" inputmode="decimal" placeholder="1,7"></div>
                    <div class="input-group" style="margin:0;"><label>Larg.</label><input id="edicaoGrupoLarg" type="text" inputmode="decimal" placeholder="8,5"></div>
                    <div class="input-group" style="margin:0;"><label>Comp.</label><input id="edicaoGrupoComp" type="text" inputmode="decimal" placeholder="1,20"></div>
                </div>
                <div style="display:flex; justify-content:flex-end; gap:10px; margin-top:20px;">
                    <button type="button" class="btn-secondary" onclick="window.fecharEdicaoGrupoCubagemPatio()">Cancelar</button>
                    <button type="button" class="btn-primary" onclick="window.salvarEdicaoGrupoCubagemPatio()"><i class="fa-solid fa-floppy-disk"></i> Salvar cubagem</button>
                </div>
            </div>
        </div>`;
    document.currentScript.insertAdjacentHTML('beforebegin', html + modalEdicaoGrupo);
})();
