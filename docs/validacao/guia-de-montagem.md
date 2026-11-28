# Guia de montagem do esquemático — validação

Data: 28/11/2026. Pedido: "cria uma opção na aba esquemático para que eu gere o guia de
montagem do esquemático, listando os componentes, modelos e o esquema de montagem".

## O que foi feito

Na barra do Simulador (vistas Esquemático 2D e Protoboard) há o menu **Guia de montagem…**,
com duas opções:

- **Guia de montagem (PDF)**: documento A4, gerado no servidor (PyMuPDF, como o relatório de
  projeto), com páginas numeradas.
- **Guia de montagem (HTML, imprimível)**: a mesma página para abrir no navegador, com botão
  "Imprimir / salvar em PDF".

O documento tem:

1. **Lista de materiais**: designador, quantidade, tipo, valor (com unidade e vírgula decimal,
   tolerância, tensão ou potência quando informadas), peça/modelo, fabricante, encapsulamento,
   pinagem (datasheet, revisão, página, situação da revisão) e observações (faixas de cor,
   polaridade). Em cada linha, o **desenho da peça como fica na protoboard, com os pinos
   indicados** (número e nome: "1 E, 2 B, 3 C"; "+" e "−" no eletrolítico). Peças iguais ficam na
   mesma linha ("D1, D2, D3, D4").
2. **Instrumentos e fontes de bancada**, com o ajuste (tensão, amplitude, frequência) e a fonte
   implícita dos integrados (ALIM), quando houver.
3. **Esquemático**, recortado ao desenho, sem grade, pinos abertos nem ponteiras.
4. **Montagem na protoboard**: o desenho da placa com peças, fios e instrumentos, e o resultado
   da conferência automática.

O passo a passo furo a furo foi retirado do documento a pedido do usuário (comentário no PDF de
exemplo, 28/11/2026); ele continua no painel da vista Protoboard.

Se a protoboard do circuito ainda estiver vazia, o guia usa a montagem automática do sistema e
avisa no documento (o circuito do usuário não é alterado).

### Modelo real das peças genéricas (regra 1)

Para um símbolo genérico (sem peça do catálogo), o guia procura no catálogo as peças do mesmo
tipo cuja **pinagem transcrita do datasheet é igual à desenhada** na protoboard (mesmo
encapsulamento e mesma função em cada pino) e cita até três, com o documento e a página da
pinagem. Exemplos: o NPN genérico (TO-92, E-B-C) indica 2N3904 da onsemi, e não o P2N2222A
(C-B-E); o MOSFET genérico (TO-220, G-D-S) indica IRF540, IRF640N, IRF840. Potenciômetro e trimpot
citam a peça de referência do desenho (Bourns PTV09A e 3386P). Quando nenhuma peça tem a mesma
pinagem, o guia diz isso e pede para escolher a peça no esquemático; nada é suposto. Resistores,
capacitores e indutores não recebem modelo: o que importa é o valor. Placas (Arduino, ESP32) já
são desenhadas como a placa real e também não recebem.

## Como os desenhos são feitos

O servidor não tem renderizador do editor. O navegador desenha o esquemático e a protoboard fora
da tela, sempre nas cores do tema claro (papel branco, mesmo com o sistema em modo escuro), copia
os estilos calculados para atributos SVG e envia os dois desenhos junto com o circuito. O
servidor remove scripts e eventos do SVG antes de usá-lo.

## Como executar

```
scripts/check.sh            # verificação completa
```

No aplicativo: Simulador → escolher ou desenhar um circuito → menu **Guia de montagem…**.

## Testes

- `backend/tests/unit/api/test_assembly_guide.py` (9 testes, incluindo o desenho de cada peça na
  tabela, no HTML e no PDF): valores com unidade, limpeza do
  SVG, guia com montagem automática, modelo real só com a mesma pinagem (2N3904 sim, P2N2222A
  não), peça do catálogo com fabricante e página da pinagem, agrupamento de peças iguais e
  fonte implícita, PDF com o desenho como imagem, circuito vazio recusado.
- `frontend/src/schematic/assemblyGuide.test.ts`: conversão das cores calculadas para SVG.
- Teste no navegador (Chromium) com quatro exemplos (emissor comum, ponte retificadora, Arduino
  com LM35/MOSFET, filtro RC), em tema claro e escuro, HTML e PDF: sem erros.

Capturas: `capturas/guia-de-montagem/` na pasta do projeto.

## Limitações conhecidas

- O desenho da protoboard no PDF ocupa a largura da página A4; os furos ficam pequenos. A
  posição exata de cada perna está no passo a passo, e o HTML pode ser ampliado.
- O valor de transistores e CIs genéricos fica vazio (o símbolo não tem valor de compra); o
  modelo real indicado vem do catálogo.
- Potência dos resistores: só aparece se o parâmetro "potência nominal" foi preenchido.
