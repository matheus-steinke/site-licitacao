# Proposta e disputa no Compras.gov.br (etapa 13)

Plano aprovado pelo dono do projeto em 15/12/2026. A parte **13.1 (proposta no site) está
pronta**: é a única que não depende do portal. A validação (13.0), com um pregão real aberto
pelo dono do projeto, continua pendente e vem antes de qualquer parte da extensão.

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
- Se a tela da disputa deixa alterar o piso (a norma permite; ver "Validação 13.0").
- Se o portal aceita importar a proposta por planilha.
- Se o portal funciona normalmente com uma extensão lendo e preenchendo a página.
- O termo de uso da **conta gov.br** e qualquer termo aceito dentro da área logada do
  Compras.gov.br ou do Sicaf. O termo do portal gov.br e a IN 73/2022 já foram lidos (ver
  "Validação 13.0"); o conjunto precisa ser mostrado ao dono do projeto antes da parte 13.3.
- Se a tela impõe algum tempo mínimo entre lances (a norma em vigor não prevê).

## Validação 13.0 (em andamento desde 16/12/2026)

Pregão usado: PE 49/2026, UASG 926658 (Hospital Metropolitano Odilon Behrens, Belo
Horizonte/MG), com o dono do projeto logado e participando. A leitura das telas é feita pelo
Claude que opera o Chrome do dono do projeto, com um roteiro **só de leitura** (não clica em
enviar, salvar, lance, excluir nem anexar; não copia valores, CPF, senha ou cookie). O
relatório das telas ainda não chegou. Nada foi enviado nem alterado no portal.

### Já conferido nos textos oficiais (lidos em 16/12/2026)

**IN SEGES/ME 73/2022**, texto no
[site do Compras.gov.br](https://www.gov.br/compras/pt-br/acesso-a-informacao/legislacao/instrucoes-normativas/instrucao-normativa-seges-me-no-73-de-30-de-setembro-de-2022)
(página atualizada em 14/10/2024):

- **O piso pode ser alterado durante a disputa.** Art. 19, § 1º: "O valor final mínimo ou o
  percentual de desconto final máximo de que trata o caput poderá ser alterado pelo fornecedor
  durante a fase de disputa, sendo vedado: I - valor superior a lance já registrado pelo
  fornecedor no sistema, quando adotado o critério de julgamento por menor preço".
- **O piso é sigiloso.** Art. 19, § 2º: "possuirá caráter sigiloso para os demais fornecedores
  e para o órgão ou entidade promotora da licitação, podendo ser disponibilizado estrita e
  permanentemente aos órgãos de controle externo e interno".
- **Os lances do robô oficial.** Art. 19, II: "os lances serão de envio automático pelo
  sistema, respeitado o valor final mínimo estabelecido e o intervalo de que trata o inciso I"
  (o intervalo mínimo de diferença de valores ou percentuais, fixado no edital; art. 22, § 1º).
- **Intervalo entre lances.** A norma só fala de intervalo de **valor ou percentual** entre
  lances, definido no edital. Não há no texto tempo mínimo em segundos entre lances. O único
  prazo em segundos é o do art. 21, § 3º: o licitante pode, "uma única vez, excluir seu último
  lance ofertado, no intervalo de quinze segundos após o registro no sistema".
- **Retirar ou trocar a proposta.** Art. 18, § 4º: só "até a abertura da sessão pública".
- **Responsabilidade.** Art. 13, III: cabe ao licitante "responsabilizar-se formalmente pelas
  transações efetuadas em seu nome, assumir como firmes e verdadeiras suas propostas e seus
  lances, inclusive os atos praticados diretamente ou por seu representante, excluída a
  responsabilidade do provedor do sistema ou do órgão ou entidade promotora da licitação por
  eventuais danos decorrentes de uso indevido da senha, ainda que por terceiros". Art. 13, IV:
  acompanhar as operações no sistema e arcar com a perda de negócios por não ver mensagens ou
  por desconexão.
- A IN não cita robôs, programas nem extensões de terceiros, nem para permitir nem para
  proibir.

**Termo de Uso e Aviso de Privacidade do portal gov.br**
([texto](https://www.gov.br/pt-br/termos-de-uso), atualizado em 10/11/2025). É o termo para
onde aponta o rodapé do site do Compras.gov.br:

- Item 4: "As credenciais de acesso (login e senha) só poderão ser utilizadas pelo usuário
  cadastrado. Ele se compromete de manter em sigilo sua senha, sendo esta pessoal e
  intransferível, não sendo possível, em qualquer hipótese, a alegação de uso indevido, após o
  ato de compartilhamento."
- Item 4: o usuário responde por danos causados "inclusive no ato do descumprimento do
  estabelecido nestes Termos de Uso ou de qualquer ato praticado a partir de seu acesso ao
  serviço".
- O texto em vigor **não tem** cláusula sobre robôs, automação ou programas de terceiros. A
  frase "uma versão do termo proíbe robôs sem autorização", que constava deste documento, não
  foi encontrada nesta versão.

O que isso muda no desenho: confirma a regra de que a senha do gov.br nunca passa pelo site
nem pela extensão (a extensão trabalha na sessão que a própria pessoa abriu), e confirma que
tudo o que for preenchido ou enviado é responsabilidade da empresa, por isso a pessoa revisa e
envia.

### Ainda falta

- O relatório das telas (sala de disputa e cadastro de proposta). O cadastro precisa de um
  pregão que ainda esteja recebendo propostas.
- O termo de uso da conta gov.br: a página pública
  (`cadastro.acesso.gov.br/termo-de-uso`) não abriu pelo acesso automático, que é barrado pela
  proteção do site. Será copiado do navegador do dono do projeto.
- Algum termo aceito dentro da área logada do Compras.gov.br ou do Sicaf, se existir.

### Observado no caminho

- A página pública de acompanhamento do pregão pede captcha (hCaptcha). O site não contorna
  captcha.
- O PE 49/2026 está no site como "nova" e sem nenhum item casado com o catálogo (o item 7 é
  fio guia não vascular), embora a empresa esteja participando. Fica como dado para a
  calibragem da triagem.

## Partes

Cada parte termina com algo funcionando e com a lista do que testar.

| Parte | O que entrega |
|---|---|
| 13.0 Validação | Sem código de produção. Com um pregão real aberto pelo dono do projeto: mapear as telas de cadastro de proposta **sem enviar nada**, conferir os pontos da lista acima e ler os termos de uso. Termina com um relatório e a decisão de seguir ou não |
| 13.1 Proposta no site (**pronta**) | Página "Proposta" de cada cartão do Quadro: para cada item, produto, marca/fabricante, modelo/versão, quantidade, valor unitário e valor final mínimo vindos do catálogo, com conferências. Detalhes na seção "Proposta no site (13.1)" |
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

## Proposta no site (13.1)

Plano aprovado em 15/12/2026 ("Aprovar plano 13.1"), com três escolhas do dono do projeto.
Nesta parte **nada vai ao portal**: a proposta fica guardada no site, para a equipe conferir.

**Onde fica.** No painel de cada cartão do Quadro há o bloco "Proposta" (situação, quantos
itens entram e quanto somam) e o botão que abre a página `/quadro/<licitação>/proposta`. Vale
para **todos os cartões**, de qualquer portal: preparar não depende do portal; levar para o
portal (13.2 em diante) é só Compras.gov.br. Virou página, e não aba do painel, porque cada
item tem muitos campos.

**Como nasce.** "Preparar proposta" copia os itens que a triagem casou com o catálogo:

- item **compatível** entra marcado; item **a verificar** entra desmarcado, para conferir no
  edital; item **exclusivo para ME/EPP** entra desmarcado quando a empresa não é ME/EPP;
- **Modelo/Versão** = a referência do produto; **Marca/Fabricante** = "MARCA / FABRICANTE" do
  catálogo (um só quando o outro está vazio); **valor unitário** = preço de proposta;
  **valor final mínimo** = lance mínimo; **quantidade ofertada** = a do edital.

São os mesmos campos da tela do Compras.gov.br (quantidade ofertada, valor unitário com até
4 casas, marca/fabricante, modelo/versão). O campo do valor final mínimo no portal ainda
será confirmado na 13.0.

**A proposta é uma cópia.** Cada item guarda o que o edital dizia e o que o catálogo tinha
quando entrou. Refazer a triagem, mudar o catálogo ou o órgão retificar o edital não mexe
nela: a tela compara e avisa, e a pessoa decide ("Atualizar pelo catálogo", "Atualizar pelo
edital"). Por isso a chave do item é o número dele no edital.

**O que a pessoa faz na página.** Marca ou desmarca o item, altera os campos (salva ao sair
do campo), troca o produto, inclui item do edital que a triagem não trouxe (para escolher o
produto ou como item que a empresa não fornece), tira item, marca a proposta como **pronta**
(trava a edição e registra quem e quando) e reabre.

**Conferências** (regras em `src/lib/proposta/conferir.ts`, sem IA):

| Tipo | Quando |
|---|---|
| Erro (impede marcar como pronta; o banco repete a regra) | item que entra sem quantidade, sem valor unitário, sem marca/fabricante, sem modelo/versão, ou com valor final mínimo acima do valor unitário; proposta sem nenhum item marcado |
| Aviso (não impede) | sem valor final mínimo; valor (ou o próprio mínimo) acima do estimado; quantidade diferente da pedida; item a verificar; exclusivo ME/EPP; sem produto do catálogo; o edital mudou; o item saiu do edital; o catálogo mudou |

**Grupo (lote).** Quando o julgamento é por grupo, o portal exige proposta para todos os
itens. A API do PNCP **não informa o grupo**: o site só o reconhece quando a descrição do
item começa pelo lote ("LOTE 1 - ..."), e diz isso na tela ("confira no edital"). Quando
reconhece e a proposta entra com só parte do grupo, avisa quais itens faltam e quais estão
desmarcados. O botão **"Completar o grupo"** inclui os que faltam como item que a empresa
não fornece, com o **valor, a marca e o modelo padrão** que o dono define em Configurações
("Proposta: completar o grupo"). Nesses itens o valor final mínimo é igual ao valor (não há
lance) e o aviso de "acima do estimado" não aparece, porque o valor alto é de propósito.

**Proposta por planilha** (pedido do dono do projeto em 16/12/2026, "Construir importação").
É mais uma opção para chegar à mesma proposta, com os mesmos campos; a ideia é que o fluxo da
tela fique bom o bastante para a planilha ser pouco usada no dia a dia. Os botões ficam no
alto da página da proposta.

- **Baixar planilha:** um Excel com uma linha por item do edital. Colunas de consulta (cinza):
  descrição, unidade, quantidade e valor estimado do edital, sugestão da triagem. Colunas da
  proposta (amarelas): ID DO PRODUTO, MARCA/FABRICANTE, MODELO/VERSÃO, QUANTIDADE OFERTADA,
  VALOR UNITÁRIO, VALOR FINAL MÍNIMO. Com proposta, os itens marcados para entrar vêm
  preenchidos como estão (importar de volta sem mexer não muda nada). Sem proposta, os itens
  que a triagem confirmou (e que a empresa pode disputar) vêm só com o ID do produto. A
  segunda aba explica como preencher.
- **Importar planilha** (.xlsx ou .csv). **A planilha manda** (decisões do dono do projeto):
  1. a planilha importada **passa a ser a proposta**; item que estava na proposta e não está
     preenchido nela **sai** (dá para incluir de novo);
  2. em cada linha, a **célula preenchida vale por cima de tudo**;
  3. célula em branco **com o ID do produto na linha** vem do catálogo (marca/fabricante,
     modelo = referência, valor = preço de proposta, mínimo = lance mínimo). Por isso
     **bastam duas colunas: ITEM e ID DO PRODUTO**;
  4. célula em branco **sem ID** fica em branco na proposta ("se a planilha veio incompleta é
     porque o usuário decidiu assim"); a proposta mostra o que falta e não fica pronta sem ele;
  5. a quantidade em branco é a do edital, como no resto do site;
  6. linha sem nada nas colunas da proposta é item que **fica de fora**.
- **Conferência antes de gravar.** O arquivo é lido no navegador e o site mostra: quantos
  itens entram, quantos são novos, mudam e saem, o valor total, as linhas com erro, os itens
  que entram com dado faltando e os itens com preço diferente do catálogo. Nada é gravado
  antes do botão de confirmar. Linha com erro não entra: item que não existe no edital, ID
  que não está no catálogo, item repetido, número que não dá para ler, quantidade zero, valor
  negativo, texto com mais de 200 caracteres. A pessoa corrige o arquivo ou importa sem
  essas linhas. O ID "001" que o Excel transformou em 1 é reconhecido.
- Proposta **pronta** não aceita planilha: é preciso reabrir. O item que veio da planilha
  leva o selo "Veio da planilha", e a página mostra qual foi a última planilha importada,
  quando e por quem.
- A planilha é a cotação oficial **no site**. A comparação com o que já estiver cadastrado
  no Compras.gov.br vem com a extensão (13.2 em diante).
- Regras em `src/lib/proposta/planilha.ts` (puras, com testes); o Excel é gerado em
  `planilha-excel.ts`; o banco grava tudo de uma vez pela função `proposta_importar`.

**Banco.** Tabelas `propostas` (uma por oportunidade, situação rascunho ou pronta) e
`proposta_itens`; view `propostas_resumo`; três colunas em `organizacoes`
(`proposta_grupo_valor`, `proposta_grupo_marca`, `proposta_grupo_modelo`). Os membros leem;
tudo muda por função (`proposta_preparar`, `proposta_salvar_item`,
`proposta_adicionar_itens`, `proposta_remover_item`, `proposta_atualizar_pelo_edital`,
`proposta_marcar`, `proposta_importar`). A proposta guarda quando, por quem e de que arquivo
veio a última planilha (`planilha_em`, `planilha_por`, `planilha_arquivo`). Teste em
`supabase/tests/rls_m_proposta.sql`.

**O que depende do usuário.** O catálogo importado não tinha marca nem fabricante: sem
eles, cada item acusa "informe a marca/fabricante". Preencher no catálogo (importação com as
colunas MARCA e FABRICANTE, ou edição do produto) resolve para as próximas propostas.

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
- **Termos de uso conferidos em parte.** O termo do portal gov.br e a IN 73/2022 foram lidos
  na 13.0 (seção "Validação 13.0"); falta o termo da conta gov.br. O conjunto é mostrado ao
  dono do projeto antes da 13.3.
- **A extensão depende da tela do portal.** Quando o portal mudar, a extensão pode parar de
  reconhecer os campos e precisar de ajuste. Ela deve avisar e não preencher quando não
  reconhecer a tela.
