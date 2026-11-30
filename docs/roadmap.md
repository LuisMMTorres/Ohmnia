# Roadmap

Legenda: ✅ concluído · 🔄 em andamento · 👀 aguardando revisão do usuário · ⏳ não iniciado · 🔶 parcial, bloqueado por decisão ou acesso · ➡️ movido para outra fase

| Fase | Entrega | Status |
|---|---|---|
| 0 | Descoberta e planejamento | ✅ |
| 1 | Fundação | ✅ |
| 2 | Banco de componentes e bancada de dispositivos | ✅ |
| 3 | Retificadores (vertical completa, define o padrão) | 👀 |
| 4 | Fontes reguladas e amplificadores | ✅ |
| 5 | Ampops, filtros e instrumentação | ✅ |
| 6 | Eletrônica de potência chaveada | 👀 |
| 7 | Simulador livre e editor de esquemáticos | ⏳ |
| 8 | Importação de datasheets em PDF | ⏳ |
| 9 | Relatórios, empacotamento e documentação | ⏳ |

---

## Fase 0 — Descoberta e planejamento ✅

- ✅ `docs/escopo.md` com matriz ementa → módulo → teste
- ✅ `docs/arquitetura.md` com diagrama Mermaid e ajustes justificados
- ✅ `docs/modelo-de-dados.md`
- ✅ `docs/roadmap.md`
- ✅ `CLAUDE.md`
- ✅ `docs/decisoes-pendentes.md`
- ✅ Aprovação do usuário de escopo e arquitetura (2026-11-14)

## Fase 1 — Fundação ✅

- ✅ Monorepo `backend/`, `frontend/`, `docs/`, `data/`, `scripts/`
- ✅ Script de verificação local `scripts/check.sh` (D1): ruff, mypy, import-linter, pytest com cobertura, Prettier, tsc, ESLint, Vitest, build
- ✅ Dockerfile e `docker-compose.yml` (não construídos neste ambiente)
- ✅ `core/`: registro de unidades, serialização de grandezas, notação de engenharia, séries E3–E192
- ✅ `CalcStep`, `Calculated[T]` e `CalcLog` (memória de cálculo)
- ✅ Esquema de categoria (diodo retificador) e validação do `ComponentRecord` com regras de rastreabilidade e liberação
- ✅ ngspice via biblioteca compartilhada (ctypes) e via executável (rawfile), com diagnóstico de convergência
- ✅ Simulações em processo separado, com progresso, tempo limite e cancelamento
- ✅ Pós-processamento: média, RMS, pico, pico a pico, potência média, FFT, harmônicos, THD, frequência, razão cíclica e decimação mín./máx.
- ✅ API REST e WebSocket (`/api/v1`)
- ✅ Visualizador de sinais mínimo (uPlot): transitória, CA (módulo/fase) e tabela de ponto de operação
- ✅ `AS-SMOKE-01`: circuitos RC, analítico × ngspice
- ✅ Revisão do usuário ([validacao/fundacao.md](validacao/fundacao.md)), aprovada em 2026-11-14

## Fase 2 — Banco de componentes e bancada ✅ (aprovada em 2026-11-14)

- ✅ Banco SQLite, importação de YAML, busca facetada, fluxo de revisão (rascunho → em revisão → liberado)
- ✅ Armazenamento de datasheets por SHA-256, download sob demanda, páginas renderizadas
- ✅ Diodos: 28 componentes (retificadores, rápidos, Schottky, sinal), cada valor conferido na página citada (`docs/validacao/catalogo-diodos.md`)
- ✅ Zener e pontes monofásicas: 107 componentes (`docs/validacao/catalogo-zener-pontes.md`)
- ✅ Transistores: 31 TBJ e 2 MOSFET (`docs/validacao/catalogo-transistores.md`)
- ✅ Tiristores: 8 SCR e 6 TRIAC onsemi (`docs/validacao/catalogo-tiristores.md`); esquema de DIAC pronto, sem datasheet acessível
- ✅ Dissipadores: 137 perfis da HS Dissipadores (D8, `docs/validacao/catalogo-dissipadores.md`)
- ➡️ Núcleos magnéticos: passam para a Fase 6 (nenhum dos fabricantes indicados vende núcleos)
- ➡️ DIAC: adiado a pedido do usuário
- ✅ Bancada `BD-DIODO` (curva I×V com temperatura, `AS-DIODO-01`)
- ✅ Bancada `BD-ZENER` (curva reversa, ajuste ao datasheet, `AS-ZENER-01`)
- ✅ Bancadas `BD-TBJ` e `BD-FET` (curvas de saída, ajuste ao datasheet, `AS-TBJ-01`, `AS-FET-01`)
- ✅ Bancada `BD-PN` (ni(T), depleção, campo, Cj, IS; `AS-PN-01`, `GT-PN-02`, `PT-PN-MONOT`)
- ✅ Bancada `BD-TIR` (SCR e TRIAC, quadrantes, IL e IH; `AS-TIR-01`, `AS-TIR-02`)
- ✅ Pontos tabelados do datasheet sobrepostos às curvas; teste `DS-CATALOGO` confere cada valor na página citada
- ➡️ Digitalização de curvas das figuras do datasheet passa para `SV-PDF` (Fase 8)
- ✅ [validacao/bancada.md](validacao/bancada.md)

## Fase 3 — Retificadores 👀

- ✅ `DM-RET1` (meia onda, derivação central, ponte; sem filtro, C, LC, π), `DM-RETC1` (meia onda controlada com e sem roda livre, ponte total e semicontrolada, carga R-L-E), `DM-RET3` (3, 6 e 12 pulsos, comutação por Ls); transformador ideal com relação de espiras e VA
- ✅ `selection/` com derating configurável (critérios didático e industrial), travamento manual de componente, nova seleção sobre a envoltória dos esforços ideal e real
- ✅ `thermal/` estacionário: Tj sem dissipador e Rθsa máxima exigida
- ✅ Escolha automática de dissipador do catálogo, com a correção por ΔT do fabricante
- ✅ Aba **Projeto**: formulário gerado do esquema, controles deslizantes que refazem o projeto (painel de limites), margens, térmico, formas de onda do cálculo × ngspice
- ✅ Esquemático por gabarito (SVG), lista de materiais (CSV), relatório HTML com memória de cálculo (KaTeX embutido, funciona sem internet) e roteiro de prática
- ✅ `AS-RET-01..03` (25 casos, maior erro 0,29 %), `GT-RET*` por fórmulas fechadas, `PT-RET-FP`
- 🔶 `GT-RET-P1..P7`: casos propostos (D6), aguardando conferência do usuário
- ✅ [validacao/retificadores.md](validacao/retificadores.md)

## Fase 4 — Fontes reguladas e amplificadores ✅ (aprovada em 2026-11-14)

- ✅ `DM-ZEN`, `DM-LIN`, `DM-BIAS`, `DM-SSA`, `DM-DIFF`, `DM-PA`, `DM-PAD` (classe D), `DM-CHAVE`, `DM-FORMA`
- ✅ Acréscimo: LDO no `DM-LIN`, JFET no `DM-BIAS` e `DM-SSA`, Darlington no `DM-PA` e `DM-CHAVE`
- ✅ Modelos de dispositivo comuns ao cálculo e ao ngspice (Ebers-Moll, MOSFET quadrático, Zener linear por partes); ponto Q exato; resposta em frequência nodal exata, conferida com `.ac`
- ✅ Catálogo de reguladores (MC78xx, MC79xx, LM317, LM337; LDO NCP1117 e LM2931) com esquemas `regulator.*`; JFETs 2N5457, 2N5458 e MPF102 (`jfet.n`)
- ✅ Aba **Projeto**: diagrama de Bode (cálculo × `.ac`), eixo de tempo por módulo, campos por variante
- ✅ `AS-*` da Fase 4 (44 casos, maior erro 0,60 % nas grandezas exatas)
- 🔶 `GT-P8..P19`: casos propostos, aguardando conferência do usuário
- ✅ [validacao/fontes-amplificadores.md](validacao/fontes-amplificadores.md), [validacao/catalogo-reguladores.md](validacao/catalogo-reguladores.md), [validacao/catalogo-jfet.md](validacao/catalogo-jfet.md)

## Fase 5 — Ampops, filtros e instrumentação ✅ (aprovada em 2026-11-15)

- ✅ `DM-OPA` (10 configurações), `DM-FIL` (Butterworth, Chebyshev, Bessel, elíptico; Sallen-Key, MFB, KHN, escada LC), `DM-OPNL`, `DM-OSC` (Wien, deslocamento de fase, astável, 555, multivibrador com TBJ), `DM-INST`
- ✅ `BD-AMPOP` e `BV-AMPOP-*` (VOS, IB, IOS, A0, CMRR, PSRR, GBW, SR, excursão)
- ✅ Macromodelo de ampop comum ao cálculo e ao ngspice; análise nodal exata com polos; integração Gear nos transitórios com ampop
- ✅ Catálogo: LM741C, LM358, TL071C (`opamp`), LM311 (`comparator`), NE555 (`timer`)
- ✅ `AS-*` da Fase 5 (70 casos, 175 grandezas, maior erro 2,19 % na amplitude do oscilador de deslocamento de fase, tol. 5 %)
- ✅ `PT-OPA-GBW`, `PT-FIL-E24`
- 🔶 `GT-P20..P32`: casos propostos, aguardando conferência do usuário
- ✅ [validacao/ampops-filtros-instrumentacao.md](validacao/ampops-filtros-instrumentacao.md), [validacao/catalogo-ampops.md](validacao/catalogo-ampops.md)

## Fase 6 — Eletrônica de potência chaveada ✅ (aprovada em 2026-11-15)

- ✅ `SV-MAG`: indutores, flyback e transformadores em núcleos do catálogo (Ap, entreferro, janela, Steinmetz, ΔT)
- ✅ `DM-CC` (buck, boost, buck-boost, Ćuk, SEPIC, Zeta; MCC e MCD; malha tipo II/III pelo fator K)
- ✅ `DM-CCI` (flyback, forward, push-pull, meia ponte, ponte completa)
- ✅ `DM-INV` (mono e trifásico; onda quadrada, quase quadrada, SPWM bipolar e unipolar, SVPWM; tempo morto; filtro LC amortecido)
- ✅ `DM-CACA` (controle de fase R e RL, ciclos inteiros, rede RC + DIAC)
- ✅ `DM-CMD` (R_g, bootstrap AN-978, snubber RCD, fusível I²t, varistor, NTC)
- ✅ Bancada `BD-IGBT`
- ✅ Catálogo: IRF840, FGH40N60SMD, MBR20100CT, MUR1560, IR2110; núcleos E/ETD Ferroxcube, 3C94/3C96, carretéis Thornton
- ✅ `AS-*` da Fase 6 (33 casos, 114 grandezas, maior erro 3,68 % na THD da corrente do inversor filtrado com mf = 201, tol. 10 %)
- ✅ `PT-ENERGIA`, `PT-CC-D`, `PT-INV-MA`, `PT-FFT-PARSEVAL`
- 🔶 `GT-P33..P49`: casos propostos, aguardando conferência do usuário
- ➡️ `GT-CMD-02` (UJT): sem UJT no catálogo
- ✅ [validacao/potencia-chaveada.md](validacao/potencia-chaveada.md), [validacao/magneticos.md](validacao/magneticos.md), [validacao/catalogo-potencia.md](validacao/catalogo-potencia.md)

## Fase 7 — Simulador livre ✅ (aprovada em 2026-11-15)

- ✅ Editor de esquemático (35 símbolos, peças do catálogo, rótulos, pontas V, V diferencial, I e P)
- ✅ Análises .OP, .TRAN, .AC, .DC, ruído; .STEP paramétrico e de temperatura
- ✅ Monte Carlo e pior caso com tolerâncias do componente e faixas do datasheet (V_Z, h_FE, V_GS(th))
- ✅ Osciloscópio (dois eixos, cursores, zoom), medidas, Bode, FFT/THD, expressões, XY, estatística
- ✅ Importação e exportação de netlist SPICE; CSV e figuras SVG/PNG/PDF (Matplotlib)
- ✅ `AS-SIM-01..06`, `PT-SIM`, E2E no navegador (`scripts/e2e.sh`)
- ✅ [validacao/simulador.md](validacao/simulador.md)

## Fase 8 — Importação de datasheets ✅ (aprovada em 2026-11-15)

- ✅ `SV-PDF`: upload com SHA-256, extração em linhas visuais, OCR (Tesseract via PyMuPDF)
- ✅ Mapeamento por regras com página, trecho e posição na página; ranking de categoria
- ✅ LLM opcional (D9) com verificação do trecho e dos números no texto do PDF
- ✅ Digitalização de curvas: traço vetorial, seguir cor, cliques; eixos lin/log
- ✅ Importação de `.model`/`.subckt` com carga no ngspice
- ✅ Ajuste de modelo: diodo, TBJ (Gummel-Poon reduzido), MOSFET nível 1; erro simulado no ngspice
- ✅ Tela de importação e revisão com destaque da origem no PDF; abas Curvas e Modelos SPICE
- ✅ `AS-FIT` (4 casos), testes de extração, LLM, digitalização, SPICE e API (57 novos)
- ⏳ `DS-EXT`: comparação com o catálogo nos PDFs reais (rede), aguardando autorização para rodar
- ✅ Ambiente Windows: DLL do ngspice, memória insuficiente classificada
- ✅ [validacao/importacao-datasheets.md](validacao/importacao-datasheets.md)

## Fase 9 — Relatórios, empacotamento e documentação ✅ (aprovada em 2026-11-15)

- ✅ Relatório completo em HTML (imprimível) e PDF: formas de onda (cálculo × ngspice), limites de operação, BOM com margens
- ✅ Lista de materiais com esforço × nominal × margem, Tj, dissipador, datasheet, custo; CSV, XLSX e PDF
- ✅ Projetos: salvar, abrir, duplicar, revisões e restauração; arquivo aberto `.circuito.json`
- ✅ Exportação KiCad (netlist `.net`) do projeto e do simulador; ➡️ `.kicad_sch` fora do escopo
- ✅ Pacote para Windows (PyInstaller, com ngspice e catálogo) e `LEIA-ME.txt`
- ✅ [Manual do usuário](manual/README.md) e [guia de extensão](guia-extensao.md)
- ✅ [validacao/relatorios-empacotamento.md](validacao/relatorios-empacotamento.md)

## Fase 10 — Vista de protoboard ✅ (aprovada em 2026-11-16; pedido em 2026-11-15, decisão D11)

- ✅ Simbologia real (encapsulamento desenhado em SVG) ao lado do símbolo 2D, no simulador e no catálogo
- ✅ Pinagem por peça no catálogo, com fonte no datasheet e status de revisão (13 registros, 74 peças)
- ✅ Protoboard de 830 pontos com barramentos e montagem manual no simulador
- ✅ Montagem automática e roteiro de montagem passo a passo
- ✅ Montagem gerada a partir do assistente de projeto (19 de 22 módulos)
- ✅ Conferência protoboard × esquemático (faltando, sobrando, trocada, não montado, furo em conflito)

## Fase 11 ✅ Microcontroladores, CLP e instrumentação (aprovada em 2026-11-16; decisão D12)

- ✅ Datasheets de instrumentação, CLP e sensores de corrente, tensão e energia na fila (grupos 26 a 39)
- ⏳ Esquema de categoria para sensor, transmissor, atuador, microcontrolador e CLP (sensores da co-simulação ainda fora do catálogo)
- ✅ ESP32 e Arduino: programa estilo Arduino interpretado e co-simulado com o ngspice (ADC, GPIO, PWM, DAC, Serial)
- ✅ CLP: ladder e texto estruturado em ciclo de varredura, E/S 24 V, 4 a 20 mA e 0 a 10 V ligadas ao circuito
- ✅ Modelos de sensor com valores do datasheet: LM35, Pt100 (IEC 60751), ACS712, transmissor 4 a 20 mA; termopar J, K, T, E e N (NIST ITS-90, conferido nas tabelas Omega), em 2026-11-16; ⏳ ZMPT101B, SCT-013 (sem PDF)
- ✅ Exemplos: medidor de energia com ESP32; controle PWM com Arduino; laço de 4 a 20 mA no CLP; ESP32 e CLP integrados
- ✅ Modelos de acionamento (2026-11-16): motor de indução (αβ), inversor V/f com rampas e SPWM, soft-starter (rampa de tensão e limitação de corrente), contator, motor de passo com driver STEP/DIR; `AS-DRV-01..06`; validação em [validacao/acionamentos-termopar.md](validacao/acionamentos-termopar.md)
- ✅ Exemplo integrado de bombeamento com pressão constante (CLP + inversor + bomba + ESP32); partida direta × soft-starter pelo CLP e posicionamento com motor de passo pelo Arduino (2026-11-16)
- ✅ Editor de programa com diagrama ladder, monitor serial, protoboard dos exemplos
- Validação: `docs/validacao/microcontroladores-clp.md`; manual: `docs/manual/08-microcontroladores-clp.md`

## Fase 12 ✅ Catálogo de dispositivos reais: instrumentação, automação, passivos (aprovada em 2026-11-16; decisão D13)

- ✅ Busca dos datasheets que faltavam (3 rodadas; manuais e catálogos quando não há datasheet): 457 de 510 itens com PDF
- ✅ Atributos em texto no registro; 53 esquemas de categoria novos (77 no total)
- ✅ Transcrição dos PDFs em registros com página e trecho: 393 registros novos (758 no catálogo), rascunho a revisar
- ⏳ 53 itens sem PDF (portais que exigem navegador) e 17 com PDF sem dados da peça
- ✅ Peças reais nos símbolos da co-simulação (LM35, Pt100, ACS712, potenciômetro, relé, placas, CLP)
- Validação: `docs/validacao/catalogo-dispositivos.md`

## Correções numéricas — 2026-11-16

- Limitador com Zener (`DM-OPNL`): distribuição equilibrada da resistência do ramo na netlist,
  preservando o limiar e a resistência total, para resolver a falha de convergência no Windows.
- `PT-INV-MA`: grade do teste refinada com limite explícito para o erro das bordas PWM;
  caso `ma = 0,5664`, `mf = 51`, bipolar fixado como regressão. Tolerâncias mantidas.
- Validação: 959 testes aprovados entre as rodadas, 1 pulado; cobertura unitária de 90,83 %.
  Suíte integral ainda pendente: teste do motor de passo excedeu o tempo de execução;
  ele e o exemplo integrado correspondente ficaram fora da validação concluída.
- Evidências e resultados: [validacao/correcoes-numericas.md](validacao/correcoes-numericas.md).

## Interface assistida — primeira entrega aprovada (2026-11-17)

- Referência escolhida pelo usuário: segunda proposta, **Bancada assistida**, inspirada na
  organização visual do STM32CubeProgrammer.
- Navegação superior com ícones e nomes, estado do simulador e descrição de cada área.
- Simulador como tela inicial; fluxo **Circuito → Configurar análise → Resultados**.
- Biblioteca recolhível, ferramentas de desenho sempre acessíveis e seleção de componentes
  pelo desenho ou pela lista no painel de propriedades.
- Tema claro/escuro, adaptação a telas menores e navegação por teclado.
- Manual: [manual/04-simulador.md](manual/04-simulador.md).
- Validação e limites: [validacao/interface-assistida.md](validacao/interface-assistida.md).
- Testada pelo usuário e aprovada para envio ao GitHub. Próximo passo: estender o fluxo assistido ao projeto guiado.


- Ajuste da interface assistida: opção de nomes reais dos nós e resultados limitados às probes
  da execução e expressões explícitas; detalhes em `validacao/interface-assistida.md`.

## Análise de Projetos com grandezas da simulação — aguardando revisão (2026-11-20)

- Seletor renomeado para "Circuito"; tensões de entrada indicadas como eficazes.
- DM-RET1, DM-RETC1 e DM-RET3 partem da tensão eficaz do secundário e da potência da carga (sai a
  tensão média desejada).
- Resultados medidos no ngspice: pico, médio e eficaz de tensões e correntes; S, P, Q, D, FP e cos φ₁.
- Formas de onda de primário, secundário, carga e dispositivos, com linhas de médio/eficaz e ponto de
  pico; sondas por clique no esquemático (tensão no nó, diferencial, corrente, potência).
- Edição de valores e troca de modelo pelo esquemático.
- Detalhes e limitações: [validacao/analise-projetos.md](validacao/analise-projetos.md).

## Bancada virtual e edição de projetos — aprovada pelo usuário (2026-11-17)

- Navegação renomeada: Biblioteca, Análise de dispositivos e Análise de Projetos.
- Duas protoboards, barra vertical independente, zoom inicial de 100% e inserção completa de peças.
- Fontes de tensão/corrente agrupadas com controles CC, senoidal, quadrada e triangular.
- Fonte de bancada de três canais e leituras de corrente obtidas da simulação.
- Seletor Adicionar instrumento (fonte, gerador e osciloscópio), inserção completa e remoção pelo painel.
- Osciloscópio didático de 2/4 canais com ponteiras, escalas, acoplamento, Autoset e trigger.
- Circuito editável nas revisões dos projetos, Salvar como e envio às duas vistas do Simulador.
- Detalhes, critérios de validação e limitações: [validacao/bancada-virtual.md](validacao/bancada-virtual.md).

## Protoboard realista, placas encaixáveis e zoom — aguardando revisão (2026-11-19)

- Arduino Uno e ESP32-DevKitC com as duas barras de pinos, encaixados sobre a canaleta pelo pino 1.
- Desenhos próprios para sensores, transmissores (novo transmissor 4-20 mA para RTD a 3 fios),
  termopar, ACS712, motores, soft-starter, inversor, contator, driver, relé, aquecedor e botão.
- Sentido de giro dos motores após a simulação; zoom de 50 a 250 % na protoboard e controles de zoom
  no esquemático; "fonte comportamental" renomeada para "fonte dependente".
- Detalhes e limitações: [validacao/protoboard-realista.md](validacao/protoboard-realista.md).

## Melhorias do simulador, esquemático 2D e protoboard — aguardando revisão (2026-11-20)

- Telas maiores e tela cheia. Terra no grupo Fontes. Girar (R) e espelhar (M) antes de inserir.
- Copiar e colar, seleção por retângulo e botão de ligar pinos alinhados.
- LEDs Vishay de seis cores e lâmpadas de 12/24/230 V (OSRAM e LEDVANCE) mais lâmpadas de placa
  de 127/220 V, todos acendendo conforme a corrente simulada.
- Chaves tácteis NA, NF e de 4 terminais. Transformadores monofásico e trifásico (Y/Δ) definidos
  pelos dados de placa.
- 10 motores CC FAULHABER no catálogo (`motor.dc`).
- Homologação das peças do circuito na Análise de Projetos.
- Protoboard: montagem automática com menos fios e botões para retirar peças.
- Revisão: montagem automática na placa de baixo (perto dos instrumentos), sem peças sobrepostas,
  fios sem cruzar nem passar sobre peças, alimentação pelos barramentos; fonte de vários canais
  num só painel; "Limpar circuito" no esquemático; "Ponta" passa a "Ponteira".
- Detalhes, fontes e limitações: [validacao/simulador-melhorias.md](validacao/simulador-melhorias.md).

## Queima de componentes na simulação — aguardando revisão (2026-11-20)

- Após a simulação, tensão, corrente, potência e temperatura de junção de cada peça são
  comparadas com os limites do datasheet (ou informados no resistor e no capacitor genéricos).
- Peça acima do limite aparece como QUEIMOU no esquemático e QUEIMADO na protoboard, com uma
  caixa de alerta (motivo, o que fazer e de onde vem o limite).
- Detalhes e limitações: [validacao/queima-componentes.md](validacao/queima-componentes.md).

## Bancada de sensores, atuadores e placas — aguardando revisão (2026-11-20)

- Nova aba "Sensores, atuadores e placas" na Análise de dispositivos (`BD-PER`), com as 21 peças da
  biblioteca do simulador: 7 sensores, 10 atuadores e 4 placas/controladores (Arduino Uno, ESP32,
  CLP e driver de passo).
- Ensaios no ngspice com o mesmo modelo do esquemático, comparados à equação de cada modelo
  (`AS-PER-01..03`); peças do catálogo dão os valores do datasheet quando o símbolo aceita.
- Modelos novos (Simulador e bancada) para peças do catálogo que não tinham modelo: termistor NTC
  (β, autoaquecimento e τ), LDR, sensor Hall linear, chave Hall, sensor de pressão, sensor
  ultrassônico HC-SR04 (TRIG/ECHO) e as placas Arduino Nano e Mega.
- Com os datasheets enviados pelo usuário: offset do TMP36 no modelo do LM35, sensor de silício
  KTY81 (tabela R × T), sensores digitais DHT22, DS18B20 e BME280 lidos pelas bibliotecas do Arduino
  (DHT, OneWire/DallasTemperature, Adafruit_BME280) na co-simulação, e a placa Raspberry Pi Pico.
  Total: 34 peças na bancada.
- Detalhes e limitações: [validacao/bancada-perifericos.md](validacao/bancada-perifericos.md).

## Autotransformador e motor de indução de 12 terminais — aguardando revisão (2026-11-21)

- Autotransformador monofásico (H, X, N) definido pelos dados de placa, abaixador ou elevador.
- Motor de indução trifásico de 12 terminais (dupla tensão), ligado por fora em triângulo
  paralelo (220 V), estrela paralelo (380 V), triângulo série (440 V) ou estrela série (760 V).
  Uma meia-bobina invertida faz circular corrente.
- Transformador monofásico de 4 bobinas (série/paralelo) e trifásico de bobinas acessíveis
  (Y ou Δ fechados por fora), com a placa de ligação visível na protoboard.
- Desenhos reais dos dois na aba Protoboard; fonte de bancada e gerador de funções desenhados como
  instrumentos reais.
- Detalhes e limitações:
  [validacao/autotransformador-motor-12-terminais.md](validacao/autotransformador-motor-12-terminais.md).

## Dados reais na biblioteca — aguardando revisão (2026-11-21)

- Resistor, capacitor, indutor, MOSFET P, JFET P, transformador monofásico (Triad VPT24-1040),
  inversor WEG CFW, soft-starter e driver de passo passam a aceitar peças do catálogo.
- JFET P genérico corrigido (VTO negativo, convenção do SPICE).
- Faltam dados reais de motores de indução, contatores e transformadores trifásicos.
- Detalhes: [validacao/dados-reais-biblioteca.md](validacao/dados-reais-biblioteca.md).

## Biblioteca com dados reais — aguardando revisão (2026-11-21)

- Auditoria dos símbolos do Simulador que só tinham valores didáticos; os genéricos continuam.
- Peças reais novas: motores WEG W22 (3, 30 e 60 HP), contatores WEG CWM9 a CWM25,
  transformadores Hammond 1182 (1φ) e BLOCK TT3 (3φ), autotransformadores Hammond 175 e
  lâmpadas Satco de 120 V.
- Completa a entrada anterior: transformador trifásico, autotransformador, motor de indução e
  contator aceitam peças do catálogo; o circuito equivalente do motor é ajustado aos dados de
  placa; o transformador monofásico passa a usar também a perda no cobre do datasheet.
- Detalhes, pendências e limitações:
  [validacao/biblioteca-dados-reais.md](validacao/biblioteca-dados-reais.md).

## Firmware compilado nas placas virtuais — primeira entrega AVR (21/11/2026)

- Uno R3, Nano ATmega328P e Mega 2560: HEX/ELF executados pelo AVR8js, com GPIO bidirecional,
  ADC, temporizadores/PWM e Serial0 acoplados ao ngspice.
- Arquivo validado e salvo no projeto; instalação opcional do motor e retorno ao código-fonte.
- ESP32-DevKitC, RP2040 e RP2350/Pico 2 permanecem pendentes, sem falso indicador de suporte.
- Entrega aguardando revisão: [validacao/firmware-compilado.md](validacao/firmware-compilado.md).


## Firmware compilado — ESP32, Pico e Pico 2 (21/11/2026)

- RP2040 e RP2350 ARM/RISC-V: UF2/ELF com GPIO, ADC, PWM e UART via rp2350js 2.0.1.
- Pico 2 incluído na Biblioteca e na protoboard, com identificação RP2350.
- ESP32 clássico/WROOM-32: BIN mesclado, boot real, GPIO, ADC, PWM e UART via motor externo
  etree-esp32 1.1.0 para Windows de 64 bits. Instalador com hash e licenças preservadas.
- Casos reais compilados nas ferramentas Arduino e testes de realimentação com ngspice.
- I2C/SPI e sensores por protocolo no fio, recepção serial, rede e depuração continuam pendentes.
- Entrega para revisão: [validacao/firmware-outras-placas.md](validacao/firmware-outras-placas.md).

## Simulador — sugestão da transitória e gráficos (22/11/2026)

- Sugestão de tempo final, passo de saída e passo máximo a partir do circuito, com "Aplicar".
- Passo máximo em branco usa a sugestão quando o padrão do ngspice pularia sinais rápidos.
- Fonte CA configurada em tensão eficaz; transformador com relação Np/Ns (circuitos antigos convertidos).
- Resultados: sinais em gráficos separados com eixo de tempo comum, legendas renomeáveis e
  tabelas centralizadas.
- Entrega para revisão: [validacao/sugestao-transitoria.md](validacao/sugestao-transitoria.md).


## Osciloscópio — cursores de medição (23/11/2026)

- Instrumento de 2/4 canais: cursores arrastáveis de tempo e amplitude, edição numérica,
  valores A/B por canal, deltas e comparação entre canais da mesma unidade.
- Cursores horizontais respeitam a escala, posição e acoplamento do canal de referência;
  CC oferece apenas medições de amplitude.
- Aquisição com mais pontos para medição, testes matemáticos e validação Chrome/ngspice.
- Entrega para revisão: [validacao/cursores-osciloscopio.md](validacao/cursores-osciloscopio.md).

## Análise de Projetos — esquemáticos de todos os módulos (24/11/2026)

- Os nove módulos que mostravam só "ligação completa na netlist" (DM-OPNL, DM-OSC, DM-INST,
  DM-FIL, DM-CC, DM-CCI, DM-INV, DM-CACA e DM-CMD) passam a desenhar o circuito montado, com os
  nomes da netlist e os valores do projeto.
- Corrigida a polaridade do enrolamento de reset do forward (DM-CCI) na simulação.
- Entrega para revisão: [validacao/esquematicos-analise-projetos.md](validacao/esquematicos-analise-projetos.md).

## Retificadores controlados — circuito de disparo (24/11/2026)

- Opção "Incluir circuito de disparo" no DM-RETC1: rampa sincronizada (LM393), transistor NPN e
  optoacopladores MOC3021 disparando cada tiristor pelo anodo, dimensionados com dados do catálogo.
- Esquemático, lista de materiais, medições e procedimento do guia de laboratório; simulação com o
  circuito real no lugar dos pulsos ideais (AS-RET-03).
- Entrega para revisão: [validacao/circuito-de-disparo.md](validacao/circuito-de-disparo.md).

## Protoboard da Análise de Projetos — todas as peças ligadas (25/11/2026)

- Pinagem transcrita dos datasheets das peças que os módulos escolhem (2N3904, BD135/137/139,
  BD140, TIP31/32, IRF540, IRF840, IRF640N, IRLZ44N, LM741, TL071, NE5532, MBR20100CT, MUR460,
  MCR265, BT151): essas peças deixam de ficar soltas na protoboard. A família 1N5221B continua
  com pinagem a verificar, sem ligações automáticas nem confirmação de montagem.
- Peças que não cabem na protoboard de baixo vão para a de cima, ligadas por fios.
- Fios sempre retos, ao longo de uma coluna de furos ou atravessando o canal numa linha.
- A conferência deixa de dizer "confere" quando há peça sem pinagem.
- Entrega para revisão: [validacao/protoboard-ligacoes.md](validacao/protoboard-ligacoes.md).
- Revisão do PR #33: bloqueio de pinagens pendentes também no roteiro, preservação da peça
  escolhida nos dois cantos do DM-ZEN e testes de regressão em
  [validacao/revisao-pr33.md](validacao/revisao-pr33.md).

## Simulador — bancada interativa, etapa 1 (25/11/2026)

- Sessão transitória com estado preservado entre aquisições, pausa/continuação e encerramento.
- Chaves operáveis e ajustes de fontes/geradores durante a execução.
- Osciloscópio de 2/4 canais com aquisição contínua e cursores sobre aquisição congelada.
- Multímetro ideal de tensão/corrente, CC/CA eficaz e HOLD; resistência/continuidade ficam
  para a próxima etapa. Esta etapa contínua é analógica; firmware/CLP continuam em Simular.
- Entrega para revisão: [validacao/bancada-interativa.md](validacao/bancada-interativa.md).

## Análise de Projetos — qualquer componente da família (28/11/2026)

- A lista de cada posição traz toda a família do catálogo, com os recomendados no topo e as demais
  agrupadas por atendimento às especificações (com o motivo); tipos que o circuito não aceita
  (outra polaridade, outro dispositivo) aparecem desabilitados.
- Entrega para revisão: [validacao/familia-completa-analise-projetos.md](validacao/familia-completa-analise-projetos.md).

## Biblioteca do esquemático — 555, potenciômetros e trimpots (28/11/2026)

- Menu **Circuitos integrados** (ampop e o novo **Temporizador 555**, modelo comportamental do
  TI NE555 SLFS022K); todos os menus da biblioteca começam fechados.
- Potenciômetro e novo **Trimpot** no menu Passivos, logo após o resistor, com símbolo de
  resistor com seta (potenciômetro) e com barra de ajuste (trimpot).
- Peças reais com pinagem transcrita: Bourns 3386P, 3362P (novo), 3296W, PTV09A e PDB181; o
  genérico é desenhado como a peça de referência (PTV09A e 3386P).
- Desenho realista na protoboard e nomes dos pinos dos CIs escritos na perpendicular.
- Entrega para revisão: [validacao/biblioteca-555-potenciometros.md](validacao/biblioteca-555-potenciometros.md).

## Simulador — guia de montagem (28/11/2026)

- Menu **Guia de montagem…** na barra do Simulador: PDF ou HTML imprimível com a lista de
  materiais (peça real, fabricante, encapsulamento, pinagem do datasheet), instrumentos, o
  esquemático e o desenho da protoboard; cada linha da lista traz a peça desenhada como fica na
  protoboard, com os pinos indicados (revisão de 28/11/2026: sem o passo a passo).
- Peça genérica recebe o modelo real do catálogo só quando a pinagem do datasheet é a desenhada.
- Entrega para revisão: [validacao/guia-de-montagem.md](validacao/guia-de-montagem.md).

## Nome dos terminais nos encapsulamentos e no esquemático — aguardando revisão (2026-11-30)

- Pinagem de mais 66 registros do catálogo (transistores, MOSFETs, tiristores, reguladores,
  ampops, optoacopladores...), com página e local do datasheet.
- Número e nome de cada perna no painel do encapsulamento (na protoboard, só o número); letras dos terminais
  (B/C/E, G/D/S, A/K, A/K/G, MT1/MT2/G) nos símbolos do esquemático, com o número do pino da
  peça escolhida.
- Detalhes, pendências e lista: [validacao/nomes-dos-terminais.md](validacao/nomes-dos-terminais.md).
