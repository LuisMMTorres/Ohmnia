# Gráficos: zoom, tela cheia e ondas quadradas sem deformação

Pedido de 30/11/2026: opções de visualização dos gráficos (tela cheia, zoom +, zoom −,
restaurar zoom etc.) e correção das ondas quadradas (PWM, acionamento de gate) que apareciam
como triângulos.

## O que mudou

### Barra de ferramentas em todos os gráficos de sinais

Todo gráfico feito com uPlot ganhou a mesma barra (`frontend/src/components/plotTools.tsx`):

| Botão | O que faz |
| --- | --- |
| ⛶ Tela cheia | Mostra o gráfico na tela inteira; Esc ou o mesmo botão volta |
| Zoom + / Zoom − | Aproxima/afasta o eixo horizontal (tempo ou frequência), em torno do centro |
| Y + / Y − | Aproxima/afasta o eixo vertical |
| Autoescala Y | Ajusta o eixo vertical aos sinais do trecho visível |
| ⟲ Restaurar zoom | Volta ao registro inteiro (o duplo clique faz o mesmo) |
| ↔ Zoom X | Arrastar aproxima só o tempo (comportamento de antes) |
| ⬚ Zoom em caixa | Arrastar um retângulo aproxima os dois eixos |
| ✋ Mover | Arrastar desloca o gráfico sem mudar o zoom |
| PNG | Salva a imagem do gráfico com a legenda |
| CSV | Salva os pontos do trecho visível (separador `;`, vírgula decimal) |

Roda do mouse: Ctrl + roda aproxima o tempo no ponto do mouse; Shift + roda aproxima o eixo
vertical; em tela cheia a roda sozinha aproxima o tempo.

Onde aparece: Simulador (osciloscópio, Bode, FFT/THD, XY), Análise de Projetos (formas de onda
e resposta em frequência) e as bancadas da Análise de dispositivos (curvas dos diodos, Zener,
transistores, tiristores, ampops e periféricos). O FFT e o modo XY, que eram desenhos fixos em
SVG, passaram para uPlot para ganhar zoom. O histograma do Monte Carlo, as curvas de datasheet
da Biblioteca e os osciloscópios de bancada (instrumentos com botões próprios) ficaram como
estavam.

### Rótulos do eixo em zoom profundo

Antes, os rótulos tinham sempre 3 algarismos significativos: num zoom de microssegundos em torno
de 9,05 ms todos liam "9,05 ms". Agora o número de algarismos cresce até os rótulos ficarem
diferentes (9,0502 ms, 9,0504 ms…), o espaço entre marcas aumenta para os rótulos longos não se
sobreporem, e a leitura do cursor na legenda também ganha algarismos com o zoom.

### Ondas quadradas deformadas

Causa: uma transitória longa é enviada ao navegador reduzida a ~4000 pontos (para o gráfico não
travar). A redução escolhia, em cada trecho, os pontos de mínimo e máximo **só do primeiro sinal**
e usava os mesmos instantes para os outros. Um PWM ou um sinal de gate, amostrado em instantes
escolhidos por outro sinal, virava uma sequência de rampas.

Correção:

1. A redução (`backend/src/circuitos/simulation/post/decimate.py`) guarda, em cada trecho, o
   primeiro e o último ponto e o mínimo e o máximo de **cada** sinal. Com o registro inteiro na
   tela, um PWM rápido aparece como uma faixa cheia entre os dois níveis (como num osciloscópio
   real), não como triângulos.
2. Ao dar zoom numa transitória reduzida, o Simulador pede de novo ao servidor só o trecho
   visível, com os pontos do próprio ngspice (parâmetros `start`/`stop` em
   `GET /simulations/{id}/plots/{plot}`). As bordas aparecem com o tempo de subida real (no teste,
   50 ns).

O passo máximo da `.tran` não precisou mudar: as fontes PULSE marcam as bordas como pontos de
parada do ngspice, então os dados da simulação já tinham as bordas; o problema estava só na
redução para exibição.

## Como conferir

1. Simulador → Importar netlist:

   ```
   PWM e gate
   VPWM pwm 0 PULSE(0 5 0 50n 50n 15u 50u)
   VG gate 0 PULSE(0 12 10u 50n 50n 20u 50u)
   R1 pwm out 1k
   C1 out 0 100n
   RG gate 0 10k
   .tran 0 20m 0 1u
   .end
   ```

2. Simular, adicionar os sinais `v(pwm)`, `v(gate)` e `v(out)`.
3. Clicar em Zoom + algumas vezes: os pulsos ficam retangulares; continuando, a borda de 50 ns
   aparece e os rótulos do tempo ficam diferentes entre si.
4. Testar Tela cheia, Mover, Zoom em caixa, Autoescala Y, Restaurar, PNG e CSV.

Capturas em `capturas/graficos-zoom/` na pasta do projeto.

## Testes

- `backend/tests/unit/simulation/test_decimate.py`: PWM como segundo sinal mantém os dois
  níveis em todo trecho; janela inclui um ponto de cada lado.
- `backend/tests/unit/api/test_api.py`: o trecho pedido com `start`/`stop` volta com mais pontos
  que o registro reduzido.
- `frontend/src/components/plotTools.test.ts`: rótulos distintos em zoom profundo.

## Limitações conhecidas

- O pedido do trecho detalhado ao dar zoom é feito no osciloscópio do Simulador. Na Análise de
  Projetos as formas de onda já vêm com 4096 pontos por período, e as bancadas têm poucos
  pontos, então não precisam.
- A tela cheia usa o modo de tela cheia do navegador quando ele permite; se não permitir, o
  gráfico ocupa a janela inteira.
- O PNG usa a cor de fundo da página (escura no tema escuro).
