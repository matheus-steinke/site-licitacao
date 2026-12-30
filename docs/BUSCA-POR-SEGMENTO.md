# Nota por segmento em 3 camadas (medição de 15/12/2026)

**Situação em 29/12/2026: a nota saiu do site.** O dono do projeto decidiu que, achada uma
palavra-chave relevante, o pregão já deve aparecer; o refino da busca vem depois, com
autorização dele. No site ficaram a regra de produtos do segmento (nomes-padrão, nomes
comerciais, termos fortes do objeto), a busca por esses nomes no PNCP e o dicionário produto →
nome-padrão. A nota em 3 camadas descrita aqui continua existindo só como bancada de medição
(`pnpm nota:teste` e `pnpm nota:amostra`). Detalhes na decisão 180 de
[`ARQUITETURA.md`](ARQUITETURA.md). O texto abaixo é o registro do estudo e do período em
que a nota esteve ligada (15/12 a 29/12/2026).

**Situação anterior: ligado ao site em 15/12/2026 (etapa 14).** O dono do projeto aprovou as seis
propostas do fim deste documento. A regra de cada segmento mora no banco
(`segmentos.regra_nota`) e é editada em Admin > Segmentos; o arquivo
`config/busca_urologia.json` é a carga inicial e a bancada de medição (`pnpm nota:teste` e
`pnpm nota:amostra`): mudar o arquivo não muda o site. Como a nota entra no coletor, na
triagem e nas telas: decisões 156 a 162 de [`ARQUITETURA.md`](ARQUITETURA.md).

Origem: relatório "Palavras-chave para encontrar os pregões da Medhcir no PNCP"
(14/12/2026), com 20 pregões reais de que a empresa participou.

## O problema

Hoje o site reconhece um item como "Urologia" quando a descrição traz um termo do segmento
("cateter duplo j", "bainha de acesso ureteral", "sonda de foley"...). O relatório mostrou, e
a medição confirmou, dois defeitos:

- **Perde os pregões federais.** No PNCP, os itens do Compras.gov.br aparecem só com o
  nome-padrão do catálogo federal (PDM do CATMAT): "Sistema extrator", "Endoprótese luminal",
  "Introdutor ureteral". Nenhum termo comercial. Nos 20 pregões do relatório, a regra de hoje
  não reconhece **nenhum item** de urologia em 14.
- **Traz ruído.** Em 15/12/2026 havia 204 licitações abertas marcadas como Urologia; 143
  (70%) só por causa de sonda de Foley ou sonda uretral (1.585 dos 1.731 itens marcados).

## A nota

Uma nota por licitação e por segmento, sem IA, em três camadas:

1. **Objeto da compra.** Termo forte ("urolog", "litotri"...): 30 pontos. Termo médio
   ("opme", "consignação"...): 10 pontos.
2. **Nomes dos itens.** Cada nome-padrão da lista soma o seu peso uma vez. Se o item traz o
   descritivo, ele precisa confirmar o uso ("ureteral", "duplo j") e não pode trazer termo de
   exclusão ("biliar", "coronar"). Se vem só o nome, conta pelo nome. Três nomes distintos ou
   mais: bônus de 5.
3. **Texto do edital.** Cada termo comercial ("duplo j", "amplatz", "holmium"...) soma 2, até
   10 termos.

Rebaixamentos: -8 quando mais da metade dos itens que somaram é exclusiva ME/EPP (não vale
para empresa ME/EPP); -10 quando há mais itens excluídos (biliar, vascular) do que
confirmados.

Piso (15/12/2026): quando metade ou mais dos itens de material é do segmento, a nota fica,
no mínimo, em 20 ("revisar"). Serve para o pregão pequeno e todo do segmento, que soma poucos
pontos (um item só, de kit de nefrostomia). Contam os itens confirmados e de nome com peso 3
ou mais; fio-guia, introdutor percutâneo, eletrodo de bisturi e agulha de biópsia não contam,
porque outras áreas compram com o mesmo descritivo.

Faixas: 40 ou mais, **alta**; de 20 a 39, **revisar**; abaixo de 20, **descartar**.

Os textos são comparados em minúsculas e sem acento; os termos valem como começo de palavra
("urolog" casa com urologia e urológico; "renal" não casa com "adrenal").

## Onde ajustar

Tudo fica em [`config/busca_urologia.json`](../config/busca_urologia.json): termos do objeto,
nomes-padrão com peso, confirmação e exclusão, termos do edital, pesos da pontuação e faixas.
Não é preciso mexer no código. Depois de mudar, rode `pnpm nota:teste`.

Pontos da fórmula do relatório que precisaram de uma definição:

| Ponto | Como ficou |
|---|---|
| "Item principal exclusivo ME/EPP" | Mais da metade dos itens que somaram pontos é exclusiva |
| "Termo de exclusão dominante" | Mais itens excluídos do que confirmados |
| Item só com o nome, sem descritivo | Conta com o peso cheio (`pdm_sem_descritivo: 1`; dá para reduzir) |
| Listas `catmat_semente` e `ncm_semente` | Guardadas no arquivo, ainda sem efeito na nota |
| Piso pela maioria dos itens | `maioria_dos_itens: 0.5` (fração dos itens de material) e `maioria_peso_minimo: 3` (peso mínimo do nome para contar). Sem os campos, não há piso |

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm nota:teste` | Mostra a nota de cada um dos 20 pregões do relatório |
| `pnpm nota:amostra` | Busca editais abertos no PNCP, calcula a nota e lista os de nota mais alta. Só consulta o PNCP; não usa o banco |
| `pnpm nota:referencia` | Baixa de novo os 20 pregões (use depois de acrescentar termos do edital) |

## Resultado nos 20 pregões do relatório

19 de 20 em alta ou revisar (meta: 18). Sem o texto do edital, 18 de 20.

| Faixa | Pregões |
|---|---|
| Alta (17) | Todos os de objeto "urologia" e os de objeto genérico achados pelos itens (HC-UFMG, HCE, HMAM) |
| Revisar (2) | SESA-CE 880/2026 (24) e SESA-CE 90771/2024 (32): objeto genérico e poucos itens |
| Descartar (1) | Hospital Geral de Salvador 90038/2025 (10): equipamentos; só "Introdutor ureteral" está na lista |

## Resultado em editais abertos (15/12/2026)

1.030 editais abertos achados pelos termos da configuração: **6 alta, 5 revisar, 1.019
descartar**. O texto do edital foi lido nos 70 de nota mais alta.

Acertos (5): Nova Friburgo/RJ (96), SES-DF (92), Volta Redonda/RJ (90), Hospital Gaffrée e
Guinle/RJ (64) e Santa Casa do Pará (44, um dos 20 do relatório).

Falsos positivos de nota mais alta:

| Nota | Edital | Por que pontuou | O que é |
|---|---|---|---|
| 40 alta | Entre Rios de Minas/MG 85/2026 | "urologia" no objeto | Serviços médicos (consultas) em várias especialidades |
| 34 revisar | Hosp. Odilon Behrens/MG 74/2026 | "urologia" no objeto, 1 fio guia | Material de arteriografia e cirurgia vascular (9 itens) |
| 30 revisar | CIM Norte/ES 28/2026 | "procedimentos urológicos" no objeto | Bolsa coletora, equipo, dispositivo de incontinência |
| 30 revisar | Cons. Vale do Teles Pires/MT 65/2026 | "urologia" no objeto | Serviço médico de urologia (sobreaviso) |
| 30 revisar | Nova Prata/RS 1327/2026 | "urologia" no objeto | Teleconsulta |
| 21 revisar | HC de Pernambuco 4963/2026 | 1 conjunto de nefrostomia, "comodato" | Nefrologia (hemodiálise) |
| 16 descartar | PB 220/2026 | OPME, consignação, introdutor percutâneo | Endovascular e neuroestimulação |
| 16 descartar | GHC/RS 1165/2026 | "material médico hospitalar", termos no edital | Material geral (tem 1 sonda dormia e 1 basket de CPRE) |
| 14 descartar | BA 311/2026 | OPME, "amplatz" e "pigtail" no edital | Cateteres de hemodinâmica (curva Amplatz) |
| 14 descartar | SC 494/2026 | OPME, consignação, "basket" e "dormia" no edital | Material de CPRE (cálculo biliar) |

Os quatro últimos já ficam em "descartar"; estão na lista para mostrar a margem.

O que a nota deixa de fora (63 editais com algum item de urologia em texto livre, todos em
"descartar"): licitações gerais com poucos itens do segmento. Exemplos: Hospital
Universitário de Montes Claros/MG (4 de 131 itens: duplo J e alça de ressecção), "Insumos
hospitalares" em SP (2 duplo J em 7 itens, nota 10), Chapadão do Sul/MS (ureterorrenoscópio,
cistoscópio e ressectoscópio em 53 itens, nota 12), município do PA (3 duplo J em 510 itens).
A nota mede "este pregão é de urologia", não "há um item que eu vendo".

## Decisões do dono do projeto (aprovadas em 15/12/2026: "ligar como proposto")

1. **Onde a configuração mora no site.** O arquivo `config/` serve à medição. No site, os
   termos de segmento são editados em Admin > Segmentos. Proposta: a regra de nota passa a
   fazer parte do segmento (editável no Admin), e o arquivo vira a carga inicial.
2. **O que a nota substitui.** Proposta: substitui só o nível "só segmento" das
   Oportunidades (onde está o ruído). O casamento item a item com o catálogo continua, e
   uma licitação geral com um item do catálogo continua aparecendo por ele.
3. **Itens em texto livre.** A camada 2 só conhece nomes-padrão. Proposta: os termos
   comerciais também valerem na descrição dos itens (órgãos estaduais e municipais).
4. **Serviços.** Proposta: licitação só de serviço (o PNCP informa material ou serviço por
   item) não recebe nota de produto. Resolve 3 dos 6 falsos positivos acima.
5. **Exclusiva ME/EPP.** A especificação manda não descartar ("repassar a parceiro"). A nota
   rebaixa 8 pontos. Proposta: rebaixar, mas nunca tirar da lista só por isso.
6. **Dicionário produto → nome-padrão** (seção 4 do relatório). Proposta: usar como sinônimo
   no catálogo, para o produto "Cateter duplo J" casar com o item "Endoprótese luminal".

## Laparoscopia, Cirurgia Geral e Histeroscopia (29/12/2026)

Pedido do dono do projeto: "Refine as buscas de Laparoscopia, Cirurgia Geral e Histeroscopia.
Na Urologia já foi melhorado, então faça um estudo e melhore nos outros três." Plano aprovado
em 29/12/2026.

### Estudo

- **Banco de produção:** quais termos traziam cada licitação aberta e quais nomes-padrão
  federais apareciam sem marca nenhuma.
- **Amostra do PNCP:** 213 pregões achados pelos termos dos três segmentos, com todos os
  itens, medidos com o código do site (regra de então × regra proposta). A amostra veio da
  busca pelos termos que o site já usava, então favorece a regra antiga: o ganho real tende a
  ser maior que o medido.

| Segmento | Abertas antes | Amostra: antes → depois | O que estava errado |
|---|---|---|---|
| Histeroscopia | 4 | 26 → 39 de 55 (federais 13 → 23) | Pregão federal lista "Endoscópio rígido", "Camisa endoscópica", "Elemento de trabalho", "Eletrodo bisturi elétrico p/ elemento de trabalho": nenhum item cita histeroscopia |
| Laparoscopia | 36 | 54 → 57 de 63 (federais 26 → 30) | Faltavam nomes federais (grampeador linear endoscópico, clipe, seladora, agulha de Veress); manutenção entrava como compra |
| Cirurgia Geral | 353 | 98 → 102 de 107 | Ruído: de 353 abertas, 87 tinham item do núcleo; 116 entravam só por fio de sutura, 34 só por lâmina de bisturi, 23 só por instrumental comum, 17 só por dreno, 76 por termos soltos (boa parte "hemostático" de odontologia), 9 só por serviço |

### O que mudou

1. **Regra de produtos nos três segmentos** (`config/busca_laparoscopia.json`,
   `busca_cirurgia_geral.json`, `busca_histeroscopia.json`; carga pela migration
   `regras_de_tres_segmentos`): nomes-padrão federais com o que confirma e o que exclui,
   nomes comerciais e termos fortes do objeto. Nome genérico ("Clipe uso cirúrgico" na
   Laparoscopia, "Camisa endoscópica" na Histeroscopia) só conta quando o descritivo
   confirma (`pdm_sem_descritivo: 0`).
2. **Serviço deixa de contar** nos três, como na Urologia (manutenção, exame, esterilização).
3. **Busca no PNCP:** entram os nomes-padrão específicos e os termos fortes do objeto. Os
   nomes genéricos ficam fora (`"buscar": false`), para não gastar o tempo da rodada.
4. **Termos da Cirurgia Geral:** saem "lâmina de bisturi", "pinça hemostática", "afastador
   cirúrgico", "instrumental cirúrgico", "marcador de instrumental" e "hemostático" sozinho
   (fica "hemostático absorvível"). Item odontológico e veterinário deixa de contar.

### Resultado em produção (30/12/2026, depois de duas rodadas do coletor)

Licitações abertas com a marca do segmento, antes e depois (entre parênteses, as que têm
ao menos um item de material marcado, que é o que conta em Oportunidades):

| Segmento | Antes | Depois |
|---|---|---|
| Histeroscopia | 4 (3) | 9 (8) |
| Laparoscopia | 36 (33) | 44 (40) |
| Cirurgia Geral | 353 (344) | 312 (306) |

- **Histeroscopia:** entraram, por exemplo, um pregão de "Instrumentais e insumos para
  endoscopia ginecológica" (PE, pelo "Endoscópio rígido" de 3 mm) e um de eletrodos e
  elementos de trabalho (SP), que nenhuma palavra-chave alcançava.
- **Cirurgia Geral:** a estimativa dada ao dono antes da aprovação era "cerca de 280". Ficou
  em 312 porque, junto com a saída do material básico, a regra passou a reconhecer nomes
  federais que antes não tinham marca (bisturi elétrico, dreno cirúrgico, placa
  eletrocirúrgica, caneta, clipe, cera para osso). Das 306 com item de material: 143 têm fio
  de sutura, 53 têm item de eletrocirurgia, 49 têm dreno, 27 têm hemostático.
- **Reclassificação:** 1.209 das 1.268 licitações abertas já estavam na regra nova; as 59
  restantes (1 de Cirurgia Geral) entram nas rodadas seguintes, a cada 2 horas.
- **Busca no PNCP:** de 341 para 369 termos. O tempo da busca já não cobria todos numa
  rodada (8 a 60 ficavam para a seguinte); com 369, ficaram 42 e 56. A lista gira a cada
  rodada, então nenhum termo fica sempre de fora.
- Nenhuma empresa tem esses três segmentos marcados: nada mudou nas Oportunidades de
  ninguém.

### Decisões do dono do projeto

- **Cirurgia Geral:** mantém fio de sutura e dreno; saem lâmina de bisturi e instrumental
  comum (pinça, tesoura, afastador), que são material de consumo geral.
- **Histeroscopia:** alça de ressecção e elemento de trabalho contam, mesmo sendo os mesmos
  itens da Urologia (RTU): quem vende um costuma vender o outro. O custo conhecido é a
  Histeroscopia mostrar também pregões que são de urologia.

### Limites conhecidos

- "Trocarte" não é termo forte do objeto: aparece em dreno torácico e em fratura vertebral.
  No item, "Trocarte" de artroscopia, ortopedia e biópsia é excluído.
- Portal que marca material como "serviço" (erro do órgão): a licitação fica de fora nos
  segmentos com regra. Em 29/12/2026 eram 5 licitações abertas de compra nessa situação.
- Para medir de novo: o teste `src/lib/nota/regras-dos-segmentos.test.ts` confere as três
  regras com descrições reais de itens.
