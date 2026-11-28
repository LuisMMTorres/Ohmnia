# Peças agrupadas por tipo nos seletores

Pedido de 28/11/2026: separar as peças de cada componente por tipo (capacitor cerâmico,
poliéster, eletrolítico; resistores, indutores etc.).

## O que mudou

- Novo `backend/src/circuitos/components/grouping.py`: dá a cada peça do catálogo um grupo
  ("tipo") lido dos dados que o YAML já tem, transcritos do datasheet. Nada é chutado: peça
  cujo dado não diz o tipo fica em **Outros (tipo não informado no catálogo)**.
- Esquemático (painel do componente, campo **Peça**): o genérico continua no topo e as peças
  aparecem em grupos (`<optgroup>`). Lista com um tipo só (ampops, CLPs, inversores) continua
  sem grupos.
- Bancada de sensores, atuadores e placas (campo **Usar o datasheet de**): mesmos grupos.
- Análise de Projetos (seletor da peça de cada posição): os grupos continuam sendo
  "Recomendados / Atendem / Não atendem…"; dentro de cada um as peças vêm ordenadas por tipo e
  o tipo aparece antes do nome (ex.: "Eletrolítico de alumínio: UVR 100uF 50V (Nichicon)").
- Biblioteca: o tipo aparece embaixo da categoria, na tabela.

## De onde vem cada tipo

| Componente | Dado usado | Grupos |
|---|---|---|
| Capacitor | `dieletrico` | Cerâmico classe 1 (C0G/NP0), Cerâmico classe 2 (X7R…), Filme de poliéster (MKS/MKT), Filme de polipropileno (MKP), Supressão de interferência (classe X/Y), Eletrolítico de alumínio, Tântalo |
| Resistor fixo | `tecnologia` | Filme de carbono, Filme metálico, Filme espesso, Óxido metálico, Fio enrolado, Cimento, Shunt para medição de corrente, Rede de resistores |
| Potenciômetro / trimpot | `tipo` (ou notas) | Trimpot multivoltas, Trimpot de volta única, Multivoltas de precisão, Deslizante, Rotativo de precisão, Rotativo de carbono, Rotativo de fio |
| Indutor | `nucleo` | Choke de modo comum, Toroidal, Ferrite blindado, Ferrite sem blindagem |
| Diodo | categoria | Retificador, Recuperação rápida/ultrarrápida, Schottky, Sinal |
| Zener | parâmetro `Ptot` | Potência 500 mW, 1,3 W, 5 W |
| BJT, MOSFET, JFET, IGBT, SCR, TRIAC | encapsulamento (e "Darlington" no texto do datasheet) | Darlington, Baixa potência (TO-92…), Média potência (TO-126…), Potência (TO-220…) |
| Sensores de temperatura | `elemento`, `saida` | Termorresistência, Termopar, Silício (KTY), CI analógico, CI digital |
| Sensores de corrente | `principio` | TC, Hall malha fechada, Hall integrado (CI), Hall malha aberta |
| Hall, pressão, proximidade, umidade | `saida` | linear/engrenagem/industrial/chave; I²C/4–20 mA/tensão; eco TTL/NAMUR/analógica/PNP-NPN/2 fios; I²C/um fio |
| Chaves, relés, LEDs, lâmpadas, trafos, placas, motor de passo | `tipo`, `contatos`, `cor`, `tecnologia`, `aplicacao`, `microcontrolador`, `ligacao` | táctil, alavanca…; SPDT/DPDT/NA; cor; halógena…; força/corrente; AVR/ARM/C2000; bipolar/5 fases |

## Para conferir

- Os grupos de cada peça estão em `backend/tests/unit/test_part_grouping.py` (44 peças reais).
- Sensores de proximidade ficaram agrupados pela **saída**, não pelo princípio (indutivo,
  capacitivo, ultrassônico), porque vários registros não dizem o princípio no texto
  transcrito.
- Ficou em "Outros" por falta do dado: BS250 (registro sem encapsulamento).
- Sem grupos (um tipo só na lista): ampops, CLPs, inversores, soft-starters, contatores,
  motores CC e de indução, NTC.
- Capturas: `/mnt/project-files/capturas/pecas-por-tipo/`.
