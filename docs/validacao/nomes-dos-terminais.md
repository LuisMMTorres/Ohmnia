# Nome dos terminais nos encapsulamentos e no esquemático — para revisão

Pedido de 2026-11-30: mostrar o **nome de cada terminal junto do número** em todos os
componentes (painel "Encapsulamento real") e indicar os terminais nos símbolos do
esquemático (TBJ B/C/E, MOSFET G/D/S, diodo A/K, SCR A/K/G, TRIAC MT1/MT2/G...).

## O que mudou

1. **Pinagens transcritas de 66 registros do catálogo** que estavam sem pinagem (lista abaixo).
   Cada uma aponta para o datasheet, a página e o local (regra 1). Quando o PDF baixado hoje não
   era idêntico (SHA-256) ao já cadastrado, ele entrou como um segundo datasheet do registro
   (`<registro>-pinagem`, com link, revisão e SHA-256), usado só pela pinagem.
2. **Painel "Encapsulamento real"** (esquemático, protoboard e Biblioteca): o desenho mostra
   número e nome curto de cada perna ("1 G  2 D  3 S") e, embaixo, uma tabela com o nome
   completo do datasheet ("pino 1 — Gate").
3. **Protoboard**: continua só com os números das pernas (pedido do usuário em 2026-11-30: os
   nomes ficam no esquemático e na descrição da peça). Ao clicar na peça, o painel lateral mostra
   o desenho com os nomes e a tabela.
4. **Esquemático**: letra do terminal ao lado de cada ligação dos semicondutores discretos
   (B/C/E, G/D/S, G/C/E, A/K, A/K/G, MT1/MT2/G), sempre na vertical certa, mesmo com a peça
   girada. Com peça do catálogo de pinagem conhecida, o número do pino aparece junto ("G 1").
   O nome da peça (M1, Q1...) passou para o lado sem ligação, para não sobrepor as letras.
5. **Pinagem "a verificar"**: agora os nomes aparecem (com o aviso), mas as pernas continuam sem
   ligação automática e fora da conferência, como antes.
6. Novos desenhos de encapsulamento: DIP-6 (optoacopladores), TO-18 metálico (2N2907A) e TO-220
   de 5 pinos / Pentawatt (LM2596, TDA2030A).
7. Leitura do catálogo: uma fonte sem `datasheet_id` aponta para o **primeiro** datasheet do
   registro (antes só funcionava com um datasheet único).

## Precisa da sua atenção

- **A verificar** (nomes mostrados, sem ligação automática):
  - BS250 (Diodes): o desenho E-Line não numera os pinos nem mostra a face plana com clareza.
  - Z0103MA (ST): desenho TO-92 em perspectiva, sem números.
  - LM7912 (TI): TO-220 desenhado deitado e sem números; leitura GROUND, INPUT, OUTPUT.
- **Numeração adotada** onde o fabricante só dá a ordem das pernas (sem números): BTA16, BTA24,
  TYN625 (ST), FGA25N120ANTD e FGH40N60SMD (onsemi). Numerei 1-2-3 da esquerda para a direita,
  com a face marcada para a frente, como no desenho.
- **Desenho aproximado**: 6A10 (corpo R-6) e 1N5338B/1N5349B (caixa 017AA) desenhados como
  DO-201AD; FGA25N120ANTD (TO-3PN) desenhado como TO-247 (mesma ordem e passo).
- **SMD, só na tabela**: BSS138 (SOT-23) e NCP1117 (DPAK) não encaixam na protoboard.
- **IRF9540N**: o documento antigo cadastrado (PD-94790A, digitalizado) não numera os pinos; a
  numeração veio da revisão atual da Infineon (Rev. 2.1, 2026-07-17).

## Ainda sem pinagem (datasheet inacessível na rede deste ambiente)

TIC106D, TIC106M, TIC116D, TIC126M (Bourns), BC337, C106D, MCR100-6, HT-32, K1050E70, DB6,
1N746A, 2N3819, 2N2646, IRG4BC30W, TIL111, PC817, TLP250, TLP521-4, 4N33, além de GBPC
(terminais faston, fora da protoboard), DF005S/DF10S (desenho sem números) e LM2931AC (o
datasheet só traz a pinagem da versão fixa). Essas peças continuam com o aviso "pinagem ainda
não transcrita"; no esquemático elas já mostram as letras dos terminais, só sem o número do pino.

## Como conferir

1. Biblioteca → abra uma peça (ex.: IRF9540N) → "Encapsulamento real e pinagem": desenho com
   "1 G 2 D 3 S" e tabela; o link "datasheet" abre o PDF na página indicada.
2. Simulador → coloque um transistor, MOSFET, diodo, SCR ou TRIAC: as letras aparecem nas
   ligações; escolha a peça do catálogo e o número do pino aparece junto.
3. Protoboard → "Montar automaticamente": as pernas mostram só o número; clique na peça para
   ver os nomes no painel.

Testes: `tests/unit/components/test_pinout_names.py` (toda pinagem nomeia cada perna do seu
encapsulamento e cita página e local) e `tests/unit/breadboard/test_unverified_pinout.py`
(pinagem "a verificar" mostra os nomes, mas não liga nada).

Capturas: pasta do projeto `capturas/nomes-dos-terminais/`.

## Pinagens transcritas

| Registro | Desenho | Pinos (número e nome) | Página | Status |
|---|---|---|---|---|
| `onsemi-2n2907a` | to-18 | 1 EMITTER, 2 BASE, 3 COLLECTOR | p. 5 | extraído |
| `onsemi-2n3906` | to-92 | 1 EMITTER, 2 BASE, 3 COLLECTOR | p. 8 | extraído |
| `onsemi-bc327` | to-92 | 1 Collector, 2 Base, 3 Emitter | p. 1 | extraído |
| `onsemi-bc556b-bc558b` | to-92 | 1 COLLECTOR, 2 BASE, 3 EMITTER | p. 8 | extraído |
| `onsemi-bc557` | to-92 | 1 Collector, 2 Base, 3 Emitter | p. 1 | extraído |
| `onsemi-tip120-tip127` | to-220 | 1 Base, 2 Collector, 3 Emitter | p. 1 | extraído |
| `onsemi-tip41c` | to-220 | 1 Base, 2 Collector, 3 Emitter | p. 1 | extraído |
| `diodes-bs250` | to-92 | 1 D, 2 G, 3 S | p. 1 | **a verificar** |
| `infineon-irf540n` | to-220 | 1 Gate, 2 Drain, 3 Source | p. 1 | extraído |
| `infineon-irfz44n` | to-220 | 1 Gate, 2 Drain, 3 Source | p. 1 | extraído |
| `infineon-irf9540n` | to-220 | 1 Gate, 2 Drain, 3 Source | p. 1 | extraído |
| `onsemi-bs170` | to-92 | 1 Drain, 2 Gate, 3 Source | p. 1 | extraído |
| `onsemi-bss138` | sot-23 | 1 Gate, 2 Source, 3 Drain | p. 1 | extraído |
| `vishay-2n7000` | to-92 | 1 S, 2 G, 3 D | p. 1 | extraído |
| `vishay-irf740` | to-220 | 1 GATE, 2 DRAIN, 3 SOURCE | p. 1 | extraído |
| `vishay-irfz44` | to-220 | 1 GATE, 2 DRAIN, 3 SOURCE | p. 1 | extraído |
| `diodes-incorporated-6a10` | do-201ad | 1 Catodo, 2 Anodo | p. 1 | extraído |
| `onsemi-1n5338b` | do-201ad | 1 Catodo, 2 Anodo | p. 1 | extraído |
| `onsemi-1n5349b` | do-201ad | 1 Catodo, 2 Anodo | p. 1 | extraído |
| `onsemi-mur1560` | to-220-2 | 1 CATHODE, 3 ANODE | p. 9 | extraído |
| `onsemi-fga25n120antd` | to-247 | 1 G, 2 C, 3 E | p. 1 | extraído |
| `onsemi-fgh40n60smd` | to-247 | 1 G, 2 C, 3 E | p. 1 | extraído |
| `onsemi-2n5060` | to-92 | 1 Cathode, 2 Gate, 3 Anode | p. 1 | extraído |
| `onsemi-mac218a` | to-220 | 1 Main Terminal 1, 2 Main Terminal 2, 3 Gate | p. 2 | extraído |
| `onsemi-mac97` | to-92 | 1 Main Terminal 1, 2 Gate, 3 Main Terminal 2 | p. 2 | extraído |
| `stmicroelectronics-bta16-600b` | to-220 | 1 A1, 2 A2, 3 G | p. 1 | extraído |
| `stmicroelectronics-bta24-600bw` | to-220 | 1 A1, 2 A2, 3 G | p. 1 | extraído |
| `stmicroelectronics-tyn625` | to-220 | 1 K, 2 A, 3 G | p. 1 | extraído |
| `stmicroelectronics-z0103ma` | to-92 | 1 A1, 2 G, 3 A2 | p. 1 | **a verificar** |
| `ween-bt131-600` | to-92 | 1 T2, 2 G, 3 T1 | p. 2 | extraído |
| `ween-bt134-600e` | to-126 | 1 T1, 2 T2, 3 G | p. 2 | extraído |
| `ween-bt136-600` | to-220 | 1 T1, 2 T2, 3 G | p. 2 | extraído |
| `ween-bt137-600` | to-220 | 1 T1, 2 T2, 3 G | p. 2 | extraído |
| `ween-bt138-600` | to-220 | 1 T1, 2 T2, 3 G | p. 2 | extraído |
| `ween-bt139-600` | to-220 | 1 T1, 2 T2, 3 G | p. 2 | extraído |
| `ween-bt152-600r` | to-220 | 1 K, 2 A, 3 G | p. 2 | extraído |
| `onsemi-2n5460` | to-92 | 1 SOURCE, 2 DRAIN, 3 GATE | p. 6 | extraído |
| `onsemi-bf245a` | to-92 | 1 GATE, 2 SOURCE, 3 DRAIN | p. 7 | extraído |
| `onsemi-bf245b` | to-92 | 1 GATE, 2 SOURCE, 3 DRAIN | p. 7 | extraído |
| `onsemi-j111` | to-92 | 1 DRAIN, 2 SOURCE, 3 GATE | p. 6 | extraído |
| `onsemi-j112` | to-92 | 1 DRAIN, 2 SOURCE, 3 GATE | p. 6 | extraído |
| `ti-lm324` | dip-14 | 1 1OUT, 2 1IN–, 3 1IN+, 4 VCC+, 5 2IN+, 6 2IN–, 7 2OUT, 8 3OUT, 9 3IN–, 10 3IN+, 11 VCC–, 12 4IN+, 13 4IN–, 14 4OUT | p. 3 | extraído |
| `ti-op07` | dip-8 | 1 OFFSET N1, 2 IN–, 3 IN+, 4 V–, 5 NC, 6 OUT, 7 V+, 8 OFFSET N2 | p. 3 | extraído |
| `ti-lm393` | dip-8 | 1 1OUT, 2 1IN–, 3 1IN+, 4 GND, 5 2IN+, 6 2IN–, 7 2OUT, 8 VCC | p. 3 | extraído |
| `ti-lm386` | dip-8 | 1 GAIN, 2 –INPUT, 3 +INPUT, 4 GND, 5 VOUT, 6 VS, 7 BYPASS, 8 GAIN | p. 3 | extraído |
| `stmicroelectronics-tda2030a` | to-220-5 | 1 NON INVERTING INPUT, 2 INVERTING INPUT, 3 -VS, 4 OUTPUT, 5 +VS | p. 2 | extraído |
| `infineon-ir2110` | dip-14 | 1 LO, 2 COM, 3 VCC, 4 NC, 5 VS, 6 VB, 7 HO, 8 NC, 9 VDD, 10 HIN, 11 SD, 12 LIN, 13 VSS, 14 NC | p. 5 | extraído |
| `onsemi-lm2931-5` | to-220 | 1 Input, 2 Ground, 3 Output | p. 1 | extraído |
| `onsemi-lm317` | to-220 | 1 Adjust, 2 Vout, 3 Vin | p. 1 | extraído |
| `onsemi-lm337` | to-220 | 1 Adjust, 2 Vin, 3 Vout | p. 1 | extraído |
| `onsemi-mc7805c-mc7815c` | to-220 | 1 Input, 2 Ground, 3 Output | p. 1 | extraído |
| `onsemi-mc7905c-mc7915c` | to-220 | 1 Ground, 2 Input, 3 Output | p. 1 | extraído |
| `onsemi-ncp1117` | dpak | 1 Ground, 2 Output, 3 Input | p. 1 | extraído |
| `onsemi-ncp1117-adj` | dpak | 1 Adjust, 2 Output, 3 Input | p. 1 | extraído |
| `ti-lm317` | to-220 | 1 ADJUST, 2 OUTPUT, 3 INPUT | p. 5 | extraído |
| `ti-lm337` | to-220 | 1 ADJUSTMENT, 2 INPUT, 3 OUTPUT | p. 3 | extraído |
| `ti-lm7805` | to-220 | 1 INPUT, 2 GND, 3 OUTPUT | p. 3 | extraído |
| `ti-lm7812` | to-220 | 1 INPUT, 2 GND, 3 OUTPUT | p. 3 | extraído |
| `ti-lm7912` | to-220 | 1 GROUND, 2 INPUT, 3 OUTPUT | p. 1 | **a verificar** |
| `ti-lm2596` | to-220-5 | 1 VIN, 2 Output, 3 Ground, 4 Feedback, 5 ON/OFF | p. 4 | extraído |
| `onsemi-moc3021` | dip-6 | 1 ANODE, 2 CATHODE, 3 N/C, 4 MAIN TERM., 5 NC, 6 MAIN TERM. | p. 1 | extraído |
| `onsemi-moc3041` | dip-6 | 1 ANODE, 2 CATHODE, 3 N/C, 4 MAIN TERM., 5 NC, 6 MAIN TERM. | p. 1 | extraído |
| `vishay-4n25` | dip-6 | 1 A, 2 C, 3 NC, 4 E, 5 C, 6 B | p. 1 | extraído |
| `vishay-4n35` | dip-6 | 1 A, 2 C, 3 NC, 4 E, 5 C, 6 B | p. 1 | extraído |
| `vishay-6n137` | dip-8 | 1 NC, 2 ANODE, 3 CATHODE, 4 NC, 5 GND, 6 VO, 7 VE, 8 VCC | p. 1 | extraído |
| `vishay-gbu4a-gbu4m` | sip-4 | 1 +, 2 ~, 3 ~, 4 − | p. 1 | extraído |
