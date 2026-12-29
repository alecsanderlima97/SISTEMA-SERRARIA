(function() {
    const html = `            <section id="view-mapa" class="view-section" style="display: none;">
                <header class="fin-topo">
                    <div class="fin-topo-titulo">
                        <h1>Mapa dos matos</h1>
                        <small id="mapaResumoLista" class="mato-apoio" role="status">Carregando...</small>
                    </div>
                    <div class="fin-topo-acoes">
                        <button type="button" class="fin-btn fin-btn-principal" onclick="window.novoMapaMato()"><i class="fa-solid fa-plus" aria-hidden="true"></i> Novo mato</button>
                        <button type="button" class="fin-btn" onclick="window.abrirFechamentoMato && window.abrirFechamentoMato()"><i class="fa-solid fa-scale-balanced" aria-hidden="true"></i> Rendimento e lucro</button>
                        <button type="button" class="fin-btn" onclick="window.obterMinhaLocalizacao()"><i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i> Onde estou</button>
                    </div>
                </header>
                <p id="mapaMinhaLocalizacaoTexto" class="mato-aviso" role="status" hidden></p>

                <div id="mapaResumoOperacional" class="mato-resumo" aria-live="polite"></div>

                <div class="mato-painel">
                    <div class="mato-lateral">
                        <div class="mato-filtros">
                            <input type="search" id="mapaBusca" aria-label="Buscar mato" placeholder="Mato, dono, cidade ou coordenada" oninput="window.renderMapaMatos()">
                            <select id="mapaFiltroStatus" aria-label="Filtrar por situação" onchange="window.renderMapaMatos()">
                                <option value="TODOS">Todas as situações</option>
                                <option value="EM_ANALISE">Em análise</option>
                                <option value="NEGOCIANDO">Negociando</option>
                                <option value="CONTRATADO">Contratado</option>
                                <option value="EM_CORTE">Em corte</option>
                                <option value="FINALIZADO">Finalizado</option>
                            </select>
                        </div>
                        <div id="mapaMatosLista" class="mato-lista"></div>
                    </div>
                    <div class="mato-principal">
                        <div id="mapaGeral" class="mato-mapa" role="region" aria-label="Mapa de satélite com os matos"></div>
                        <div id="mapaDetalhe" class="mato-detalhe" hidden></div>
                    </div>
                </div>

                <dialog id="mapaFormDialog" class="fin-dialogo mato-dialogo" aria-labelledby="mapaTituloForm">
                    <form id="formMapaMato">
                        <div class="fin-dialogo-topo">
                            <h2 id="mapaTituloForm">Novo mato</h2>
                            <button type="button" class="fin-dialogo-fechar" aria-label="Fechar" onclick="window.fecharMapaMato()">&times;</button>
                        </div>
                        <input type="hidden" id="mapaMatoId">
                        <input type="hidden" id="mapaPoligono">
                        <div class="mato-form">
                            <div class="mato-form-col">
                                <fieldset>
                                    <legend>O mato</legend>
                                    <div class="mato-campos">
                                        <div class="input-group mato-largo"><label for="mapaNomeMato">Nome do mato *</label><input type="text" id="mapaNomeMato" placeholder="Ex: Mato São Judas" required></div>
                                        <div class="input-group"><label for="mapaProprietario">Dono *</label><input type="text" id="mapaProprietario" placeholder="Nome do dono" required></div>
                                        <div class="input-group"><label for="mapaTelefone">Telefone</label><input type="tel" id="mapaTelefone" inputmode="tel" placeholder="(00) 00000-0000"></div>
                                        <div class="input-group"><label for="mapaStatus">Situação</label>
                                            <select id="mapaStatus"><option value="EM_ANALISE">Em análise</option><option value="NEGOCIANDO">Negociando</option><option value="CONTRATADO">Contratado</option><option value="EM_CORTE">Em corte</option><option value="FINALIZADO">Finalizado</option></select></div>
                                        <div class="input-group"><label for="mapaEmpreiteiroId">Empreiteiro</label><select id="mapaEmpreiteiroId"><option value="">Sem empreiteiro vinculado</option></select></div>
                                    </div>
                                </fieldset>
                                <fieldset>
                                    <legend>Tamanho e frete</legend>
                                    <div class="mato-campos">
                                        <div class="input-group"><label for="mapaAreaValor">Tamanho</label><input type="number" id="mapaAreaValor" inputmode="decimal" step="any" min="0" placeholder="Ex: 12"></div>
                                        <div class="input-group"><label for="mapaAreaUnidade">Unidade</label>
                                            <select id="mapaAreaUnidade"><option value="hectares">Hectares</option><option value="alqueire_paulista">Alqueire paulista</option><option value="alqueire_mineiro">Alqueire mineiro</option><option value="m2">m²</option><option value="km2">km²</option><option value="km">km</option><option value="pe">Pé</option><option value="outro">Outro</option></select></div>
                                        <small id="mapaConversaoArea" class="mato-apoio mato-largo"></small>
                                        <div class="input-group"><label for="mapaVolumeEstimado">Volume estimado (m³)</label><input type="number" id="mapaVolumeEstimado" inputmode="decimal" step="any" min="0"></div>
                                        <div class="input-group"><label for="mapaDistanciaKm">Distância até a serraria (km)</label><input type="number" id="mapaDistanciaKm" inputmode="decimal" step="any" min="0"></div>
                                        <div class="input-group"><label for="mapaCustoKm">Custo por km, ida e volta (R$)</label><input type="number" id="mapaCustoKm" inputmode="decimal" step="any" min="0"></div>
                                    </div>
                                </fieldset>
                                <details id="mapaContratoDetalhe" class="mato-dobra">
                                    <summary>Contrato e pagamento</summary>
                                    <div class="mato-campos">
                                        <div class="input-group"><label for="mapaPrecoMato">Valor do mato</label><input type="text" id="mapaPrecoMato" data-mascara="moeda" inputmode="decimal" placeholder="R$ 0,00"></div>
                                        <div class="input-group"><label for="mapaFormaPagamento">Forma de pagamento</label>
                                            <select id="mapaFormaPagamento"><option value="">Não informada</option><option>À vista</option><option>Parcelado</option><option>PIX</option><option>Transferência</option><option>Boleto</option><option>Cheque</option><option>Outro</option></select></div>
                                        <div class="input-group"><label for="mapaParcelas">Nº de parcelas</label><input type="number" id="mapaParcelas" min="1" step="1" inputmode="numeric" placeholder="1"></div>
                                        <div class="input-group"><label for="mapaPrimeiroVencimento">1º vencimento</label><input type="date" id="mapaPrimeiroVencimento"></div>
                                        <div class="input-group"><label for="mapaIntervaloDias">Dias entre parcelas</label><input type="number" id="mapaIntervaloDias" min="1" step="1" inputmode="numeric" placeholder="30"></div>
                                        <div class="input-group"><label for="mapaPrazoCorte">Prazo final do corte</label><input type="date" id="mapaPrazoCorte"></div>
                                        <div class="input-group"><label for="mapaValorEmpreiteiroM3">Empreiteiro (R$/m³)</label><input type="text" id="mapaValorEmpreiteiroM3" data-mascara="moeda" inputmode="decimal" placeholder="R$ 0,00"></div>
                                        <div class="input-group"><label for="mapaContrato">Arquivo do contrato</label><input type="file" id="mapaContrato" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,image/*,application/pdf"><small id="mapaContratoNome">Nenhum contrato anexado</small></div>
                                    </div>
                                    <div id="mapaParcelasPreview" class="mapa-parcelas" aria-live="polite"></div>
                                </details>
                                <details id="mapaObsDetalhe" class="mato-dobra">
                                    <summary>E-mail e observações</summary>
                                    <div class="mato-campos">
                                        <div class="input-group mato-largo"><label for="mapaEmail">E-mail</label><input type="email" id="mapaEmail" placeholder="email@exemplo.com"></div>
                                        <div class="input-group mato-largo"><label for="mapaObservacoes">Observações</label><textarea id="mapaObservacoes" rows="3" placeholder="Negociação, estrada, acesso, qualidade..."></textarea></div>
                                    </div>
                                </details>
                            </div>
                            <fieldset class="mato-form-local">
                                <legend>Onde fica *</legend>
                                <div class="mato-busca-local">
                                    <div class="input-group"><label for="mapaEndereco">Endereço ou referência</label><input type="text" id="mapaEndereco" placeholder="Estrada, bairro, cidade ou coordenada"></div>
                                    <button type="button" class="fin-btn" id="mapaAcharEndereco">Achar no mapa</button>
                                </div>
                                <p id="mapaLocalStatus" class="mato-apoio" role="status">Clique no mapa para marcar o mato.</p>
                                <div class="mato-contorno" id="mapaDesenhoAcoes" hidden>
                                    <button type="button" class="fin-btn fin-btn-principal" id="mapaDesenhoConcluir">Concluir contorno</button>
                                    <button type="button" class="fin-btn" id="mapaDesenhoDesfazer">Desfazer ponto</button>
                                    <button type="button" class="fin-btn" id="mapaDesenhoCancelar">Cancelar desenho</button>
                                </div>
                                <div id="mapaLeaflet" class="mato-mapa mato-mapa-form" role="region" aria-label="Mapa para marcar o local do mato"></div>
                                <div class="input-group"><label for="mapaColarLocal">Ou cole as coordenadas ou o link do Google Maps</label><input type="text" id="mapaColarLocal" placeholder="24°13'15.0&quot;S 48°45'57.0&quot;W"></div>
                                <div class="mato-campos">
                                    <div class="input-group"><label for="mapaLatitude">Latitude</label><input type="number" id="mapaLatitude" inputmode="decimal" step="any" min="-90" max="90"></div>
                                    <div class="input-group"><label for="mapaLongitude">Longitude</label><input type="number" id="mapaLongitude" inputmode="decimal" step="any" min="-180" max="180"></div>
                                </div>
                                <div class="mato-contorno">
                                    <button type="button" class="fin-btn" id="mapaDesenhar">Desenhar contorno</button>
                                    <label class="fin-btn mato-arquivo" title="No Google Earth: desenhe o polígono e use Exportar como arquivo KML">Importar contorno (KML/KMZ)<input type="file" id="mapaKml" accept=".kml,.kmz,application/vnd.google-earth.kml+xml,application/vnd.google-earth.kmz"></label>
                                    <button type="button" class="fin-btn" id="mapaKmlRemover" hidden>Remover contorno</button>
                                    <small id="mapaKmlStatus" class="mato-apoio" role="status">Nenhum contorno</small>
                                </div>
                            </fieldset>
                        </div>
                        <div class="mato-form-acoes">
                            <p id="mapaFormErro" class="mato-erro" role="alert" hidden></p>
                            <button type="button" class="fin-btn" onclick="window.fecharMapaMato()">Cancelar</button>
                            <button type="submit" class="fin-btn fin-btn-principal" id="mapaSalvar">Salvar mato</button>
                        </div>
                    </form>
                </dialog>
            </section>`;
    document.currentScript.insertAdjacentHTML('beforebegin', html);
})();
