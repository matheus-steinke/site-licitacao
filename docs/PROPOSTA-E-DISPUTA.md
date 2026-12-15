# Proposta e disputa no Compras.gov.br (etapa 13)

Plano aprovado pelo dono do projeto em 15/12/2026. **Nada foi construído ainda.** A etapa
começa pela validação (13.0), com um pregão real aberto pelo dono do projeto.

Esta etapa cobre só o **Compras.gov.br**. O Licitações-e (parte 11.5 do monitoramento) ficou
de fora por enquanto, por decisão do dono do projeto na mesma data.

## O que se quer

1. **Cadastro de proposta:** preparar a proposta no site (itens, marca, modelo, preço e valor
   final mínimo, a partir do catálogo) e levar para a tela do Compras.gov.br por uma extensão
   do navegador.
2. **Disputa:** acompanhar a sala de lances pelo site e ter os lances dados automaticamente
   até o piso de cada item.

## O que já se sabe

- O Compras.gov.br tem um **robô de lances oficial**. Pela IN SEGES/ME 73/2022 (art. 19), no
  cadastro da proposta o fornecedor pode informar o **valor final mínimo** de cada item, e o
  próprio sistema dá os lances por ele até esse piso, respeitando o intervalo mínimo de
  diferença do edital. As fontes consultadas dizem que o piso é sigiloso para os concorrentes
  e para o órgão.
- Por isso o desenho parte de usar o robô oficial como motor dos lances: o site prepara o
  piso de cada item e a extensão o leva para a tela do portal. Um robô próprio só entra se o
  acompanhamento da disputa mostrar que o oficial não basta.

Fontes: [TCU, "Envio de lances"](https://licitacoesecontratos.tcu.gov.br/5-3-envio-de-lances/)
e o [manual do fornecedor do pregão eletrônico](https://www.gov.br/compras/pt-br/acesso-a-informacao/manuais/manual-fase-externa/in-no-73-de-2022-manuais-do-criterio-menor-preco-ou-maior-desconto/Manual_PregoEletrnicofornecedorversao1ajustes.pdf).

## O que ainda não foi conferido (fica para a 13.0)

- Como é hoje a tela de cadastro de proposta e onde fica o campo do valor final mínimo.
- Se o piso pode ser alterado durante a disputa.
- Se o portal aceita importar a proposta por planilha.
- Se o portal funciona normalmente com uma extensão lendo e preenchendo a página.
- O que os **termos de uso** do Compras.gov.br e do gov.br dizem sobre automação por
  terceiros. Uma versão do termo do gov.br proíbe robôs sem autorização; o texto em vigor
  precisa ser lido e mostrado ao dono do projeto antes da parte 13.3.
- Os intervalos mínimos entre lances que valem hoje.

## Partes

Cada parte termina com algo funcionando e com a lista do que testar.

| Parte | O que entrega |
|---|---|
| 13.0 Validação | Sem código de produção. Com um pregão real aberto pelo dono do projeto: mapear as telas de cadastro de proposta **sem enviar nada**, conferir os pontos da lista acima e ler os termos de uso. Termina com um relatório e a decisão de seguir ou não |
| 13.1 Proposta no site | Aba "Proposta" no cartão do Quadro: para cada item compatível, produto, marca, modelo, preço unitário e valor final mínimo vindos do catálogo, com conferências (piso acima do preço, item sem preço, valor acima do estimado) |
| 13.2 Extensão: ligar e mostrar | Extensão para Chrome e Edge, ligada à empresa por um código (nunca pela senha). Reconhece o pregão aberto no Compras.gov.br e mostra a proposta preparada ao lado, só para leitura |
| 13.3 Preenchimento assistido | A extensão preenche os campos da proposta; a pessoa revisa e clica em enviar. O site registra o que foi preenchido |
| 13.4 Acompanhar a disputa | A extensão lê a sala de disputa: posição por item, melhor lance, item que chegou ao piso. Painel no site e alerta no sino. Os lances são do robô oficial |
| 13.5 Robô próprio | Só se a 13.4 mostrar necessidade. Tem plano e aprovação próprios: piso nunca ultrapassado, modo de simulação, armar por pregão, botão de parar |

## Decisões aprovadas (15/12/2026)

1. O **robô oficial** do Compras.gov.br (valor final mínimo) é o motor dos lances. Robô
   próprio fica para depois, se for preciso.
2. **A pessoa clica no envio final** da proposta, pelo menos no começo.
3. A extensão é feita só para **Chrome e Edge**.
4. **Instalação privada** no começo; a extensão não é publicada na loja do Chrome.

## Regras que valem para a etapa toda

- A senha do gov.br **nunca passa pelo site**. A extensão trabalha na sessão que a pessoa
  abriu no navegador dela e se liga à empresa por um código.
- Na validação (13.0) nada é enviado no portal.
- O site continua sem IA.
- Robô próprio (13.5) só com plano e aprovação próprios.

## Fora desta etapa

Licitações-e e outros portais, anexar documentos, responder no chat e negociação.

## Riscos

- **Proposta e lance vinculam a empresa.** Um erro de preenchimento vira compromisso. Por
  isso a pessoa revisa e envia, e o site guarda o registro do que foi preenchido.
- **Termos de uso ainda não conferidos.** Serão lidos na 13.0 e mostrados ao dono do projeto
  antes da 13.3.
- **A extensão depende da tela do portal.** Quando o portal mudar, a extensão pode parar de
  reconhecer os campos e precisar de ajuste. Ela deve avisar e não preencher quando não
  reconhecer a tela.
