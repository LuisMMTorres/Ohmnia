# Valor do componente com peça real escolhida

Pedido de 30/11/2026: "preciso definir o valor dos elementos, ainda que o modelo esteja
selecionado". Antes, ao escolher uma peça do catálogo (ex.: C3 com **UVR 100uF 50V ·
Nichicon**), o painel do Simulador escondia todos os campos, inclusive a capacitância.

## O que mudou

- **Resistor, capacitor e indutor**: o campo de valor (resistência, capacitância, indutância)
  e a condição inicial continuam editáveis com a peça escolhida. O valor usado na simulação
  sempre foi o do esquemático; agora ele aparece.
  - Peça de valor único (ex.: UVR 100uF 50V): ao escolhê-la, o campo é preenchido com o valor
    nominal do datasheet (100u). Você pode mudar; se sair da faixa da série, a simulação avisa
    ("fora da faixa da série…"), sem trocar o valor.
  - Série com faixa de valores (ex.: MFR-25, K 100nF): o valor é o que você digitar.
- **Tolerância no Monte Carlo / pior caso**: com peça escolhida, passa a vir do datasheet
  (antes o capacitor com peça ficava sem variação). Série vendida em várias tolerâncias
  (ex.: 1 a 10 %): vale a que você digitar dentro da faixa; fora dela, usa a maior e avisa.
  Sem tolerância no datasheet: usa a do esquemático e avisa.
- **Limites (potência, tensão, corrente nominal)**: vêm do datasheet quando a peça tem um valor
  só. Quando o datasheet dá uma faixa para a série inteira (não é o limite deste modelo), o
  campo fica editável e o valor digitado é verificado, como no genérico.
- **Demais símbolos com peça** (potenciômetro, sensores, relé, motores, transformadores, 555…):
  os parâmetros que a peça fixa aparecem em cinza, marcados "· datasheet", e os que o datasheet
  não dá ficam editáveis (ex.: posição do cursor do potenciômetro, temperatura do sensor,
  número de espiras do transformador). Antes ficavam todos escondidos.
- Diodos, transistores, ampops, SCR, TRIAC, IGBT, LED: sem mudança (o modelo da peça substitui
  os parâmetros do símbolo).

## Como conferir

1. Simulador → selecione o capacitor → **Peça** = UVR 100uF 50V.
2. O campo **Capacitância (F)** mostra 100u e aceita outro valor.
3. **Tolerância (%) · datasheet** = 20 e **Tensão nominal (V) · datasheet** = 50, só leitura.

Captura: `capturas/valor-com-peca/1-capacitor-com-peca.png` (pasta do projeto).

## Testes

- `backend/tests/unit/schematic/test_part_values.py` (7 testes): valor do esquemático mantido,
  tolerância do datasheet no Monte Carlo (UVR ±20 %, CAT.8100M p. 1), série com faixa de
  tolerância, parâmetros fixados por tipo de peça, limite digitado quando a série dá faixa.
- `frontend/e2e/valor-com-peca.e2e.cjs`: escolhe a UVR, confere 100u, edita para 47u, confere
  os campos do datasheet só leitura.

## Limitações

- Nenhum dado novo de datasheet foi transcrito; tudo vem do que já está em `data/components`.
- A peça de valor único não troca sozinha para a irmã da série quando o valor muda (ex.:
  47 µF com UVR 100uF): o aviso pede outra peça.
