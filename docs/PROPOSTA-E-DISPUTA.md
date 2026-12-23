# Proposta e disputa no Compras.gov.br (etapa 13)

Plano aprovado pelo dono do projeto em 15/12/2026. A parte **13.1 (proposta no site) está
pronta**, e a **13.2 (extensão: ligar, mostrar e conferir) também**, testada pelo dono do
projeto num pregão real em 16/12/2026. A validação (13.0) leu as telas de proposta e os
textos oficiais em 16/12/2026 e concluiu que **o portal não tem o robô oficial de lances**:
não há campo de valor final mínimo nem de lance automático, nem na proposta nem na disputa
(a parte da disputa foi conferida no portal pelo dono do projeto). Lance automático, se
houver, só por robô próprio (13.5), com plano e aprovação próprios. O resultado está na
seção "Validação 13.0" e o mapa das telas em [`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md).

Esta etapa cobre só o **Compras.gov.br**. O Licitações-e (parte 11.5 do monitoramento) ficou
de fora por enquanto, por decisão do dono do projeto na mesma data.

## O que se quer

1. **Cadastro de proposta:** preparar a proposta no site (itens, marca, modelo, preço e valor
   final mínimo, a partir do catálogo) e levar para a tela do Compras.gov.br por uma extensão
   do navegador.
2. **Disputa:** acompanhar a sala de lances pelo site e ter os lances dados automaticamente
   até o piso de cada item.

## O que se sabia ao aprovar o plano (15/12/2026)

- A **norma** prevê um robô de lances oficial. Pela IN SEGES/ME 73/2022 (art. 19), no
  cadastro da proposta o fornecedor pode informar o **valor final mínimo** de cada item, e o
  próprio sistema dá os lances por ele até esse piso, respeitando o intervalo mínimo de
  diferença do edital. O piso é sigiloso para os concorrentes e para o órgão.
- Por isso o desenho partiu de usar o robô oficial como motor dos lances: o site prepara o
  piso de cada item e a extensão o leva para a tela do portal. Um robô próprio só entraria se
  o acompanhamento da disputa mostrasse que o oficial não basta.
- **Correção da validação (16/12/2026):** a norma prevê, mas o sistema não mostrou esse campo
  na tela de proposta, e o manual oficial diz que a função "ainda será implementada". Ver
  "Validação 13.0".

Fontes: [TCU, "Envio de lances"](https://licitacoesecontratos.tcu.gov.br/5-3-envio-de-lances/)
e o [manual do fornecedor do pregão eletrônico](https://www.gov.br/compras/pt-br/acesso-a-informacao/manuais/manual-fase-externa/in-no-73-de-2022-manuais-do-criterio-menor-preco-ou-maior-desconto/Manual_PregoEletrnicofornecedorversao1ajustes.pdf).

## Validação 13.0 (16/12/2026)

Pregões usados: PE 49/2026, UASG 926658 (já fora da disputa, na etapa "Seleção de
fornecedores") e PE 88/2026, UASG 155911 (recebendo propostas). A leitura das telas foi feita
pelo Claude que opera o Chrome do dono do projeto, já logado, com um roteiro **só de leitura**
(não clica em enviar, salvar, lance, excluir nem anexar; não copia valores, CPF, senha ou
cookie). Nada foi enviado nem alterado no portal. O mapa completo das telas está em
[`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md).

### Respostas às perguntas da validação

| Pergunta | Resposta |
|---|---|
| Como é a tela de cadastro de proposta | Por item: quantidade ofertada, valor unitário (4 casas), marca/fabricante (até **50** caracteres) e modelo/versão (até **50**). Os campos têm identificadores estáveis (`data-test`) |
| Onde fica o valor final mínimo | **Não existe.** Não está na tela de proposta nem na de disputa, e não há lance automático (disputa conferida no portal pelo dono do projeto, informado em 16/12/2026) |
| O piso pode mudar durante a disputa | Pela norma, sim (art. 19, § 1º). Na tela, não visto |
| O portal aceita importar a proposta por planilha | **Não.** Não há importação nem campo de arquivo |
| A gravação | **Item a item**, pelo botão Salvar de cada item. Não existe "enviar tudo". A proposta salva já vale e pode ser editada até o prazo |
| Captcha na área logada | Nenhum desafio visível. As listagens usam um captcha invisível na chamada: a extensão lê a tela e não chama a API por conta própria |
| Sessão | Vale só na aba aberta pelo portal; endereço direto em outra aba ou F5 derruba para "Acesso não autorizado". A extensão trabalha na aba que a pessoa abriu |
| Tempo mínimo entre lances | A norma não prevê. A tela mostra "Intervalo mínimo entre Lances" em percentual do valor. Com item em disputa, não visto |
| Funciona com uma extensão preenchendo | Não testado (nada foi digitado). O preenchimento por teclado, que o dono do projeto já usa, funciona; por programa, o campo de valor tem máscara e precisa de teste |

### O robô oficial não existe no portal

- A tela de proposta **não tem** campo de valor final mínimo.
- O [manual oficial do fornecedor](https://www.gov.br/compras/pt-br/acesso-a-informacao/manuais/manual-fase-externa/in-no-73-de-2022-manuais-do-criterio-menor-preco-ou-maior-desconto/Manual_PregoEletrnicofornecedorversao1ajustes.pdf)
  (arquivo de novembro de 2022) diz, no item 5.3: "A possibilidade de parametrização de lances
  prevista no art. 19 da IN SEGES/ME n.º 73, de 2022, ainda será implementada em breve no
  sistema." Não foi encontrada, no site do Compras.gov.br, notícia de que a função entrou.
- **Fechado em 16/12/2026:** o dono do projeto conferiu no portal e informou que **não
  existe campo de valor final mínimo nem lance automático** na disputa.
- Consequência: a decisão 1 ("o robô oficial é o motor dos lances") **deixa de valer**. Os
  lances são dados pela pessoa na sala de disputa. Lance automático só com robô próprio
  (parte 13.5), que tem plano e aprovação próprios.
- O **valor final mínimo** continua na proposta do site: é o piso da empresa para cada item,
  serve de referência para quem dá o lance e será o limite do robô próprio, se ele vier.

### O que a validação muda no desenho

1. **Não há "envio final".** A decisão 2 ("a pessoa clica no envio final") passou a significar:
   a extensão preenche os campos do item e a pessoa clica em Salvar de cada item. **Mudou em
   16/12/2026:** o dono do projeto decidiu que a extensão também salva (seção "Extensão:
   cadastrar no portal (13.3)").
2. **Termo de Aceitação e declarações de desempate** são declarações da empresa. A
   recomendação inicial era a extensão não marcar nenhuma. O dono do projeto decidiu em
   16/12/2026 que a extensão **marca seguindo o padrão da empresa**, definido pelo
   responsável em Configurações, com registro de quem autorizou e quando (seção "Extensão:
   ligar e mostrar (13.2)"). A extensão só passa a marcar na 13.3.
3. **Marca e modelo com até 50 caracteres no portal.** O site aceita até 200. Falta uma
   conferência no site que avise quando passar de 50 (a marca vem do catálogo como "MARCA /
   FABRICANTE", que pode estourar). Feito na 13.2: é aviso, não impede marcar como pronta.
4. **A extensão lê e escreve na tela**, na aba que a pessoa abriu, e não chama a API do
   portal. Onde não reconhecer a tela, avisa e não preenche.
5. **Na disputa só aparecem os itens em que a empresa tem proposta**, 10 por página.

### Recomendação

- **Proposta (13.2 e 13.3): seguir.** A tela é estável o bastante, o portal não tem
  importação por planilha (a extensão resolve um trabalho real) e nada na norma ou no termo
  lido proíbe. O risco que resta é o campo de valor aceitar o preenchimento por programa, que
  se testa na 13.3 sem salvar (preencher e "Desfazer alterações"), com o dono do projeto
  olhando.
- **Disputa (13.4 e 13.5):** sem o robô oficial, a 13.4 passa a ser acompanhar a sala com os
  lances dados pela pessoa, e o lance automático depende da 13.5. As duas precisam antes do
  mapa da sala com um **item em disputa** (posição, cronômetro, campo e botão de lance), que
  ainda não foi lido.

### Ainda falta

- **Para a 13.4 e a 13.5** (não para a proposta): o mapa da sala com um item **em disputa**:
  posição, cronômetro, campo e botão de lance e como a lista se atualiza. A pergunta do valor
  final mínimo está respondida (não existe).
  Em 22/12/2026 foi lido o acompanhamento **público** de uma disputa ao vivo: ele não mostra
  lances nem cronômetro e não se atualiza sozinho, então não serve; a 13.4 depende da sala
  do fornecedor, que só abre em pregão com proposta da empresa (ver
  [`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md)).
  No mesmo dia a **sala do fornecedor foi lida ao vivo** (modo Aberto/Fechado, um item do
  início ao fim): seletores, situações e a forma de atualização estão no mesmo documento.
  Falta ver um lance de concorrente chegando e o modo Aberto. Com esse mapa a 13.4 foi
  construída (seção "Extensão: acompanhar a disputa (13.4)").
- O termo de uso da **conta gov.br** (a página pública não abre por acesso automático, que é
  barrado pela proteção do site) e algum termo aceito na área logada, se existir. O conjunto é
  mostrado ao dono do projeto antes da 13.3.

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

**Termo de Aceitação da tela de proposta** (lido na tela em 16/12/2026). São nove
declarações da empresa: ciência e concordância com o edital, custos trabalhistas na proposta,
requisitos de habilitação, inexistência de impedimento, reserva de cargos, ciência das
condições locais, trabalho de menores, vedação a tratamento desumano e reserva para aprendiz.
Nenhuma trata de automação.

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
tudo o que for preenchido ou enviado é responsabilidade da empresa. Por isso a extensão só
cadastra a proposta que uma pessoa marcou como pronta no site, confere o que gravou e mostra
o resultado.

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
| 13.0 Validação (**feita**: sem robô oficial no portal; ficaram para depois o mapa da sala em disputa, que só a 13.4 e a 13.5 usam, e o termo da conta gov.br) | Sem código de produção. Com um pregão real aberto pelo dono do projeto: mapear as telas de cadastro de proposta **sem enviar nada**, conferir os pontos da lista acima e ler os termos de uso. Termina com um relatório e a decisão de seguir ou não |
| 13.1 Proposta no site (**pronta**) | Página "Proposta" de cada cartão do Quadro: para cada item, produto, marca/fabricante, modelo/versão, quantidade, valor unitário e valor final mínimo vindos do catálogo, com conferências. Detalhes na seção "Proposta no site (13.1)" |
| 13.2 Extensão: ligar e mostrar (**pronta**; testada pelo dono do projeto num pregão real em 16/12/2026) | Extensão para Chrome e Edge, ligada à empresa por um código (nunca pela senha). Reconhece o pregão aberto no Compras.gov.br, mostra a proposta preparada ao lado e confere com a tela, só lendo |
| 13.3 Cadastrar no portal (**plano aprovado em 16/12/2026; as três entregas prontas. Usada num pregão real em 23/12/2026: preencheu, mas a pessoa teve de abrir cada item à mão; a versão 0.6.1 corrige o clique de abrir e espera novo teste**) | A extensão preenche os campos da proposta, confere e **salva** cada item, e marca as declarações conforme o padrão da empresa. Começa sozinha quando a proposta está marcada como pronta. O site registra o que foi cadastrado |
| 13.4 Acompanhar a disputa (**aprovada e pronta em 22/12/2026, versão 0.6.0; vista numa disputa real em 23/12/2026, modo Aberto: os valores bateram**) | A extensão lê a sala de disputa e mostra no painel, por item da proposta: situação, melhor valor, meu valor, ganhando ou perdendo e o piso ao lado, com aviso quando o melhor valor chega ao piso. Só no painel da extensão: painel no site e sino ficaram de fora por decisão do dono do projeto. Os lances são dados pela pessoa (o portal não tem robô oficial). Detalhes na seção "Extensão: acompanhar a disputa (13.4)" |
| 13.5 Robô próprio | É o único caminho para lance automático. Tem plano e aprovação próprios: piso nunca ultrapassado, modo de simulação, armar por pregão, botão de parar |

## Decisões aprovadas (15/12/2026)

1. O **robô oficial** do Compras.gov.br (valor final mínimo) é o motor dos lances. Robô
   próprio fica para depois, se for preciso. **Deixou de valer em 16/12/2026:** o portal não
   tem o robô oficial (seção "Validação 13.0").
2. **A pessoa clica no envio final** da proposta, pelo menos no começo. **Mudou em
   16/12/2026:** a extensão salva os itens (seção "Extensão: cadastrar no portal (13.3)").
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
4 casas, marca/fabricante, modelo/versão). O campo do valor final mínimo **não existe** na tela de proposta
do portal (validação 13.0); no site ele continua como o piso da empresa para a disputa.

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

## Extensão: ligar e mostrar (13.2)

Plano aprovado em 16/12/2026 ("Aprovar plano 13.2"), com as escolhas recomendadas. Nesta
parte a extensão **só lê e mostra**: não digita, não clica e não salva nada no portal.

**O que entrega**

- No site, em Configurações, o bloco "Extensão do navegador": baixar a extensão, gerar o
  código de ligação e ver ou desligar os navegadores ligados.
- A extensão para Chrome e Edge, em painel lateral: reconhece o pregão aberto no
  Compras.gov.br e mostra a proposta preparada no site.
- A comparação item a item com o que está na tela do portal, feita dentro do navegador: nada
  do que a extensão lê no portal é enviado ao site.
- No site, o aviso quando marca/fabricante ou modelo/versão passam de 50 caracteres.

**Escolhas aprovadas**

1. Qualquer pessoa da empresa liga o próprio navegador; o responsável pode desligar o de
   qualquer um, e cada pessoa desliga o seu.
2. O limite de 50 caracteres é **aviso**, não erro: não impede marcar a proposta como pronta.
3. Instalação privada: arquivo baixado do site e carregado no modo de desenvolvedor do
   navegador. Sem publicação na loja.

**Declarações da proposta (decisão do dono do projeto em 16/12/2026)**

O responsável pela empresa define em Configurações a resposta padrão: se a extensão pode
marcar as nove declarações do Termo de Aceitação e confirmar, e a resposta ("sim", "não" ou
"a extensão não marca") para cada declaração de desempate (equidade entre mulheres e homens;
programa de integridade). Para salvar, ele marca que leu e autoriza em nome da empresa. Cada
autorização fica registrada com nome, data e hora e a versão do texto do termo que estava na
tela; o registro não é apagado nem alterado. As outras pessoas da empresa veem o padrão e o
registro, sem poder mudar. Na 13.3, a extensão compara o texto do termo na tela do portal com
a versão autorizada e, se for diferente, não marca e avisa. A extensão passou a usar o
padrão na entrega 2 da 13.3 (versão 0.5.0, de 21/12/2026); antes disso ele só ficava
guardado.

**Entregas**

| Entrega | O que é | Situação |
|---|---|---|
| 1 | Banco, ligação por código, bloco em Configurações, padrão das declarações e aviso de 50 caracteres | Pronta em 16/12/2026 |
| 2 | Extensão: ligar com o código, reconhecer o pregão e mostrar a proposta; baixar e instalar pela tela de Configurações | Pronta em 16/12/2026 (versão 0.1.0) |
| 3 | Comparação item a item com a tela do portal | Pronta em 16/12/2026 (versão 0.2.0), testada com uma imitação da tela e, no mesmo dia, pelo dono do projeto num pregão real ("deu tudo certo") |

**Fora da 13.2:** preencher campos, clicar em Salvar, disputa, robô próprio, publicação na
loja e outros navegadores. O valor final mínimo (piso) não é enviado à extensão nesta parte.

**Como a ligação funciona**

- O site gera um código de uso único (10 letras e números, sem I, O, 0 e 1), que vale 10
  minutos e serve para um navegador. A extensão troca o código por uma chave própria daquele
  navegador. O banco guarda só o resumo (sha256) do código e da chave: nem quem lê o banco
  consegue reaproveitar.
- A extensão não fala direto com o banco. Ela chama uma função na borda do Supabase
  (`extensao`, entrega 2), que usa as funções `extensao_ligar` e `extensao_proposta`,
  liberadas só para o serviço. O visitante sem login continua sem executar nenhuma função do
  banco.
- A extensão encontra a licitação pelo código de 17 dígitos que o portal põe no endereço
  (`compra=`: UASG, modalidade, número e ano), o mesmo que o PNCP informa no link do sistema
  de origem.
- Desligar um navegador apaga a chave dele na hora. Quem sai da empresa perde as ligações.
- A extensão só age nas páginas de `cnetmobile.estaleiro.serpro.gov.br/comprasnet-web`: lê a
  tela, não chama a API do portal e não toca nas páginas de login do gov.br.

**O que a versão 0.1.0 faz (entrega 2)**

- Abre em painel lateral ao clicar no ícone. Sem ligação, pede o código; ligada, mostra a
  empresa e a pessoa no rodapé, com "Desligar este navegador" (que apaga a chave no banco).
- Olha só o **endereço** da aba do Compras.gov.br (não a página): pega o código de 17 dígitos
  de `compra=` e reconhece se é a tela de proposta ou a de disputa. O portal troca de tela
  sem recarregar; o painel acompanha a mudança de endereço. Por pedir acesso só ao endereço
  do portal, a extensão não enxerga o endereço de nenhum outro site.
- Pede a proposta ao serviço e mostra, conforme a situação: pronta (com a data), em preparo
  (com aviso), sem proposta (com o link para preparar no site), licitação fora do Quadro ou
  licitação que o site não conhece.
- Por item: quantidade, valor unitário, marca/fabricante e modelo/versão, cada um com
  "Copiar" (o valor vai para a área de transferência com vírgula e sem ponto de milhar, como
  o portal aceita). Avisa a marca ou o modelo com mais de 50 caracteres.
- Chave recusada (navegador desligado no site) apaga a chave do navegador e volta a pedir o
  código. Versão antiga demais recebe o pedido de atualizar.
- Não lê a página do portal (isso veio na 0.2.0). Não digita, não clica e não salva nada.

**O que a versão 0.2.0 acrescenta (entrega 3): a conferência com a tela**

- Só na tela "Cadastrar proposta", e só enquanto o painel está aberto, a extensão **lê os
  cartões de item que estão à vista** (a cada 2,5 segundos, para acompanhar o que a pessoa
  faz) e compara com a proposta do site. A comparação acontece no painel: nada do que foi
  lido sai do navegador, e o pedido ao serviço continua levando só o código da compra.
- **Item fechado** no portal: dá para conferir só o valor ("Meu valor (unitário)"). O painel
  diz "valor igual" ou "valor diferente: no portal está R$ X" e pede para abrir o item para
  conferir quantidade, marca e modelo. Item com "Proposta não cadastrada" aparece como
  "ainda sem proposta no portal".
- **Item aberto** no portal: compara os quatro campos da tela (quantidade, valor,
  marca/fabricante, modelo/versão) e lista os diferentes. Maiúsculas e espaços a mais não
  contam como diferença; campo em branco nunca conta como igual. O que está nos campos é o
  que está digitado, que pode ainda não estar salvo: quando os campos estão iguais mas o
  valor salvo é outro, o painel diz "falta salvar o item".
- **Resumo da página** no alto: quantos itens da proposta estão na página, quantos sem
  diferença, com diferença e ainda sem proposta; lembra de passar as páginas (o portal mostra
  os itens em páginas) e avisa quando há proposta no portal em item que não entra na
  proposta do site.
- **Na dúvida, não reconhece.** O portal não dá um identificador estável ao cartão do item
  (ver [`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md)); a extensão acha o cartão pelo botão de
  abrir o item e pelo número ao lado do nome. Cartão sem número claro, com número repetido
  ou com formulário pela metade fica como "não reconhecido" e o painel manda conferir à mão,
  em vez de comparar errado. Tela sem nenhum cartão reconhecido não marca nenhum item, e
  nunca aparece "não está nesta página" quando há cartão sem reconhecer.
- Continua sem digitar, clicar, rolar a página ou chamar o portal. Para ler a página a
  extensão passou a pedir a permissão `scripting`, que só vale no endereço do portal.
- **Limite conhecido:** a leitura foi feita a partir do mapa das telas de 16/12/2026. O
  dono do projeto testou num pregão real no mesmo dia e funcionou. Pregão com itens em
  **grupo** e mudanças de tela do portal podem fazer a conferência dizer "não reconheci".

**Como foi testada.** Testes das peças (endereço, formatos, conversa com o serviço, manifesto)
e do serviço em `src/lib/extensao/`; as funções do banco em `supabase/tests/rls_n_extensao.sql`.
A extensão inteira foi carregada num Chromium de teste com uma **imitação** da página do
portal (o teste não acessa o Compras.gov.br): ligar, mostrar a proposta, trocar de tela,
copiar, ficar sem conexão, ser desligada no site e desligar por ela mesma. Por fim, a mesma
extensão falou com o serviço publicado, com uma empresa de teste criada e apagada em seguida.
A conferência (0.2.0) tem testes da leitura da tela e da comparação em
`src/lib/extensao/tela.test.ts`, em cima de uma imitação dos cartões
(`src/lib/extensao/imitacao-do-portal.ts`), e foi exercitada no Chromium de teste: itens
fechados e abertos, digitar sem salvar, salvar, cartão sem reconhecer, tela sem itens, troca
para a disputa; o teste confere que a página do portal fica idêntica depois das leituras, que
a extensão não faz nenhuma chamada ao portal e que os pedidos ao site levam só ação, compra
e versão. O dono do projeto testou a extensão num pregão de verdade em 16/12/2026 e
informou que funcionou.

## Extensão: cadastrar no portal (13.3)

Plano aprovado em 16/12/2026 ("Aprovar plano 13.3"), depois de três decisões do dono do
projeto no mesmo dia, que mudam o que estava aprovado:

1. **A extensão salva no portal.** Motivo dado: no Compras.gov.br a proposta pode ser
   alterada sem dificuldade, e um engano se corrige. A ressalva registrada: só até a
   abertura da sessão.
2. **Não para na primeira diferença.** O importante é terminar a proposta: item com problema
   é pulado e a extensão segue.
3. **Sem clique para começar.** Abrir o painel na tela de proposta já é o pedido. Ajuste
   aceito: o "pode cadastrar" é a proposta **marcada como pronta** no site.

**Como funciona**

- Começa sozinha quando as três coisas são verdade: painel aberto, tela "Cadastrar proposta"
  daquele pregão e proposta marcada como pronta. Antes, uma **contagem de 5 segundos** com
  "Cancelar"; durante, um botão "Pausar". Cancelado ou pausado, só volta com "Cadastrar
  agora".
- Antes de gravar, busca a proposta de novo no site. Se mudou ou deixou de estar pronta,
  mostra a de agora e não grava a antiga.
- Por item, na ordem do número: abre o item, digita **só os campos que estão diferentes**,
  relê a tela e confere. Só clica em Salvar se os quatro campos estiverem iguais aos da
  proposta e se o "Valor total" que a tela calcula bater com quantidade x valor (sinal de que
  a tela entendeu o que foi digitado).
- **Item que o portal não aceita** (o campo muda o valor, o total não bate, o item não abre,
  o texto não cabe): tenta uma segunda forma de digitar; se continuar, desfaz a edição, fecha
  o item, marca como pendente com o motivo e **segue para o próximo**.
- **Depois de salvar**, espera o portal mostrar o valor salvo. Igual ao enviado: confirmado.
  Não apareceu em 12 segundos: pendente ("o portal não confirmou"). **Diferente do enviado:
  para tudo**, mostra o que foi gravado e o que foi enviado, e só continua quando a pessoa
  mandar.
- **A proposta do site é a oficial.** Na primeira passada, valor que já estava no portal é
  substituído, e o painel mostra o que substituiu. Item que já está igual nos quatro campos
  é só conferido, sem gravar.
- **Só a primeira passada é automática.** O que a extensão cadastrou fica anotado no
  navegador (número do item, quando, e a "assinatura" dos dados). Item anotado não é
  regravado sozinho: se mudar no portal depois, o painel mostra "mudou no portal depois do
  cadastro" e oferece "Gravar de novo". Se a proposta mudar no site (reaberta e marcada como
  pronta de novo), os itens que mudaram são atualizados.
- **Nunca:** excluir proposta, clicar fora do bloco do item, mexer em item que não está na
  proposta do site, dar lance, chamar o portal por conta própria. Desde a entrega 2, os
  cliques fora do bloco do item são só os que ela pede: o link e o diálogo do Termo de
  Aceitação, as opções das duas declarações de desempate e os botões "Próxima Página" e
  "Página Anterior".

**Entregas**

| Entrega | O que é | Situação |
|---|---|---|
| 1 | Preencher e salvar sozinha os itens da página aberta, com as conferências e o resumo (o termo a pessoa aceita à mão) | Pronta em 16/12/2026 (versão 0.3.0), testada com a imitação da tela. **Falta o teste num pregão real** |
| 2 | Marcar o Termo de Aceitação e as declarações de desempate pelo padrão de Configurações, e passar as páginas sozinha | Pronta em 21/12/2026 (versão 0.5.0), testada com a imitação da tela. **Não foi vista no portal real**; o diálogo do termo nunca foi visto por dentro |
| 3 | Registro no site de quem cadastrou, quando e quais itens, e a contagem "x de y no portal" | Pronta em 20/12/2026 (versão 0.4.0), testada com a imitação da tela e do serviço. **Não foi vista no portal real** (depende do teste da entrega 1) |

**O que foi mostrado ao dono do projeto antes de aprovar (termos).** A IN 73/2022 não cita
robôs nem extensões e põe na empresa a responsabilidade por tudo o que é feito em seu nome; o
Termo de Aceitação não trata de automação; o termo de uso do portal gov.br trata a senha
como pessoal e não tem cláusula de automação. **O termo de uso da conta gov.br não foi
lido** (a página barra acesso automático e isso não é contornado): a 13.3 foi aprovada com
essa lacuna.

**Como foi testada (entrega 1).** As peças têm testes em `src/lib/extensao/cadastrar.test.ts`
sobre a imitação do portal, que ganhou comportamento (abrir, digitar, total, salvar, aviso de
sucesso, abrir o próximo) e defeitos de propósito: campo que muda o valor, tela que mostra
mas não entende, gravação com valor diferente. A extensão inteira rodou num Chromium de
teste: proposta em preparo (não toca), contagem e Cancelar, proposta que muda no site antes
de gravar, substituição, item já igual, item que o portal não aceita (pulado e desfeito),
gravação divergente (para tudo), Continuar, mudança à mão no portal (não regrava), "Gravar
de novo", e a conferência de que nunca clicou na lixeira nem tocou em item fora da proposta.
**Nada disso foi visto no portal real**: a forma de digitar e as frases que a extensão
procura ("Valor total", "Operação realizada com sucesso") vêm do mapa das telas.

### Entrega 3: o registro no site (20/12/2026, versão 0.4.0)

**O que sai do navegador.** Para cada item que a extensão cadastrou, um aviso com três
coisas: o número do item, o **selo** e um **sinal**. Nenhum valor, quantidade, marca ou
modelo lido do portal.

- O **selo** é um resumo (md5) do que o item da proposta leva ao portal (quantidade, valor,
  marca e modelo), calculado pelo site (`proposta_item_selo`) e entregue à extensão junto
  com a proposta. A extensão só o devolve. Serve para o site saber a qual conteúdo da
  proposta o aviso se refere: se o item mudar no site depois, o selo muda e o aviso antigo
  deixa de valer.
- O **sinal** é uma de três palavras: `gravado` (a extensão digitou e salvou), `conferido`
  (o item já estava, ou voltou a estar, igual à proposta) e `mudou` (o que está **salvo** no
  portal deixou de ser o da proposta depois do cadastro: valor salvo diferente, ou a
  proposta do item excluída no portal). O que alguém digitou e não salvou não conta. O
  `mudou` só é enviado quando duas leituras seguidas da tela viram a mudança.

O plano aprovado dizia "só 'item n confere', sem valores". O sinal `mudou` é o complemento
disso ("o item n deixou de conferir"), também sem valor; fica registrado aqui porque vai um
passo além do texto aprovado.

**Quando a extensão avisa.** Depois de cada leitura da tela, com o cadastro parado (nunca
no meio da gravação de um item), ela manda de uma vez os itens que têm novidade (até 100
por pedido). O que o site já aceitou fica marcado na anotação do navegador
(`cadastro:<compra>`, campo `noSite`) e não é enviado de novo, nem depois de reabrir o
painel. Se o serviço não responde, ela espera (30 segundos, dobrando até 10 minutos) e
tenta de novo sozinha; o painel mostra "Falta avisar o site de n itens".

**O que o site guarda.** Uma linha por aviso em `proposta_portal_registros`: proposta,
número do item, sinal, selo, a pessoa que ligou aquele navegador (com o nome copiado, para o
registro sobreviver à saída dela), o navegador e a hora. A tabela não tem coluna para valor.
O cliente só lê; quem grava é a função `extensao_registrar`, chamada só pelo serviço, que
aceita apenas itens que **entram** na proposta daquela empresa para aquele pregão. Aviso
repetido (mesmo sinal, mesmo selo, mesma pessoa) não vira linha nova; o registro de uma
proposta para em 5.000 linhas.

**O que o site mostra.** A visão `proposta_no_portal` pega o último aviso de cada item e
compara o selo dele com o da proposta de hoje:

| Situação | Quando | O que a tela diz |
|---|---|---|
| `confere` | Último aviso é `gravado` ou `conferido` e o item não mudou no site depois | "No portal: gravado (ou conferido) em dia e hora (pessoa)" |
| `proposta_mudou` | O item mudou no site depois do aviso | "Mudou aqui depois do cadastro no portal": falta levar de novo |
| `mudou_no_portal` | Último aviso é `mudou` | "Mudou no portal (visto em dia e hora)": conferir no portal |
| `fora` | O item deixou de entrar na proposta | Sem marca |

Na página da proposta há o bloco "No portal, pela extensão": "x de y itens da proposta
gravados ou conferidos no Compras.gov.br", o último registro (hora e pessoa) e a lista do
que pede atenção. O painel do cartão, no Quadro, mostra "No portal, pela extensão: x de y
itens". O bloco aparece quando há algum aviso, ou quando a proposta está pronta e o pregão
é do Compras.gov.br.

**Limite que a tela declara.** O site sabe o que a extensão viu com a tela do portal
aberta. Alteração feita direto no portal depois disso só chega ao site quando a extensão
abrir aquela tela de novo (e só para os itens da página à vista). Por isso o texto diz
"gravado em tal hora", nunca "está no portal", e termina com "antes da disputa, confira no
portal".

**Como foi testada.** Banco: `supabase/tests/rls_o_registro_no_portal.sql` (quem pode
avisar, item fora da proposta, aviso repetido, quem lê, as quatro situações, o registro de
quem saiu da empresa). Serviço: `src/lib/extensao/servico.test.ts` (o pedido é remontado
campo a campo: o que vier a mais no item é descartado). Extensão:
`src/lib/extensao/registro.test.ts`. A extensão inteira rodou num Chromium de teste, com o
portal e o serviço imitados: serviço fora do ar na primeira tentativa (o painel avisa e
tenta de novo), um pedido só com os itens gravados e o conferido, nada reenviado depois,
`mudou` quando o valor salvo é trocado à mão, `gravado` de novo depois de "Gravar de novo",
nada enviado quando alguém digita e não salva, e a conferência de que nenhum valor, marca
ou modelo aparece nos avisos. A tela da proposta foi vista no navegador com avisos de
mentira (notebook e celular). **Nada disso foi visto no portal real**, e o bloco do Quadro
não foi aberto no navegador.

### Entrega 2: declarações pelo padrão e páginas (21/12/2026, versão 0.5.0)

Feita depois da entrega 3, a pedido do dono do projeto ("Adiantar entrega 2", 21/12/2026).

**Declarações.** A proposta que o site entrega à extensão passa a levar o padrão de
Configurações (aceitar ou não o termo, a versão do texto autorizado, a resposta de cada
declaração de desempate, quem autorizou e quando). Com a proposta pronta, antes dos itens:

- **Termo de Aceitação.** Se o padrão autoriza e o termo ainda não está aceito, a extensão
  clica no link "Termo de Aceitação", espera o diálogo, **compara o texto das nove
  declarações com o texto autorizado**, marca as nove caixas e clica em Confirmar. A
  comparação ignora pontuação, maiúsculas e espaços; qualquer palavra a mais ou a menos, ou
  um número de caixas diferente de nove, faz a extensão fechar o diálogo sem marcar nada e
  mostrar no painel o trecho que não reconheceu. Também não marca se a versão do texto
  autorizada em Configurações não for a que a extensão conhece (peça ao responsável para
  autorizar de novo, ou atualize a extensão).
- **Declarações de desempate** (equidade entre mulheres e homens; programa de integridade).
  Marca "Sim" ou "Não" conforme o padrão, só se a frase na tela for a conhecida. Com "a
  extensão não marca", não toca.
- **Não troca o que já está marcado.** Termo já aceito e resposta de desempate já marcada
  ficam como estão. Resposta diferente do padrão vira aviso no painel: "no portal está Sim,
  e o padrão da empresa é Não".
- **Itens só depois.** O portal avisa que só libera o cadastro com o termo aceito e as
  declarações marcadas. Enquanto esse aviso está na tela e a extensão não tem o que marcar
  (sem padrão, texto diferente, "não marca"), ela não tenta os itens: o painel diz o que
  falta marcar à mão e continua sozinho quando a pessoa marcar. Há o botão "Tentar
  cadastrar os itens mesmo assim", para o caso de o aviso estar errado.
- O quadro "Declarações" do painel mostra, para cada uma, a situação e por quê; depois de
  marcar, "aceito pela extensão em tal hora, pelo padrão autorizado por fulano em tal data".
  Essa anotação fica **só no navegador**. Nada sobre o termo ou as declarações é enviado ao
  site (um registro no site de quem aceitou o termo em cada pregão não foi construído).

**Páginas.** O portal mostra 10 itens por página. Depois de cadastrar os itens da página
aberta, a extensão vê, pelos números, se falta item da proposta para a frente ou para trás,
clica em "Próxima Página" (ou "Página Anterior"), espera a lista trocar e continua. Anda uma
página de cada vez e nunca passa a página com um item em edição. Item da proposta que não
aparece em página nenhuma fica marcado "Não encontrei este item nas páginas do portal que
percorri". Se a página não trocar, ela avisa e não insiste sozinha; se não achar os botões
de página, pede para a pessoa passar à mão e continua de onde parou. Item que ela teve à
vista numa página e não cadastrou (não conseguiu ler o cartão, por exemplo) não a faz voltar
àquela página sozinha: fica marcado "a extensão passou por este item e não cadastrou", e o
resumo diz quais são. "Procurar de novo nas
páginas" repete a busca. A contagem inicial diz tudo o que vai ser feito: "Vou marcar 3
declarações pelo padrão da empresa, cadastrar 2 itens desta página e procurar 3 itens nas
outras páginas no portal em 5 s".

**Peças.** `extensao/lib/declaracoes-na-tela.js` (lê e clica no termo e nas declarações; é
injetada na página), `lib/declaracoes.js` (o texto autorizado, o plano e a ordem dos
passos), `lib/paginas.js` (para onde ir), e os acréscimos em `lib/ler-tela.js` (botões de
página) e `lib/agir-na-tela.js` (pedido `pagina`). No banco, só a função
`extensao_proposta` mudou (migration `20261221205251_declaracoes_para_a_extensao`).

**Como foi testada.** `src/lib/extensao/declaracoes.test.ts` e `paginas.test.ts`, sobre a
imitação do portal, que ganhou o termo (link, diálogo com nove caixas, "Marcar todas",
Confirmar que só acende com tudo marcado), as declarações de desempate (com o `value`
invertido, como no portal), o aviso que trava os itens, a paginação e defeitos de
propósito: texto do termo alterado, com declaração a mais, com oito caixas, Confirmar que
não confirma, caixa que não marca, opção que não responde ao clique, página que não troca.
Banco: `supabase/tests/rls_n_extensao.sql` (sem padrão, vai vazio; com padrão, vai o da
empresa do navegador). A extensão inteira rodou num Chromium de teste: pregão de 25 itens
em 3 páginas com o termo pendente (aceitou o termo, marcou as duas declarações, gravou os
itens das três páginas, avisou o item que não existe, não regravou nada em "Procurar de
novo") e pregão com o texto do termo alterado e uma declaração já marcada diferente do
padrão (não aceitou, mostrou o trecho, não trocou a resposta, não tentou os itens, e
seguiu sozinha quando o termo foi aceito à mão); pregão em que o botão de página não troca
a página (avisou, não insistiu sozinha, e "Procurar de novo" tentou uma vez só); pregão
começado pela última página (voltou pelas páginas com "Página Anterior"); e pregão com dois
itens que a extensão não consegue ler, em páginas diferentes (foi até a última página,
parou e avisou, sem ir e voltar). Conferido também
que nada sobre as declarações aparece nos pedidos ao site. **Nada disso foi visto no portal real.** O mapa
de 16/12 descreve o diálogo do termo (título, nove caixas, "Marcar todas", Confirmar) mas a
estrutura dele por dentro não foi vista: se for diferente do que a extensão procura, ela
não marca e diz por quê, e o termo continua sendo aceito à mão.

## Extensão: acompanhar a disputa (13.4)

Plano aprovado pelo dono do projeto em 22/12/2026, com duas decisões: **o piso vai para a
extensão** (só com a proposta pronta) e **a disputa fica só no painel da extensão**, sem
painel no site e sem sino, por enquanto. Pronta no mesmo dia, na versão 0.6.0.

**O que a pessoa vê.** Com o painel aberto na sala de disputa
(`/seguro/fornecedor/disputa?compra=`) de um pregão com proposta no site, o painel troca a
lista de cadastro pelo quadro **Disputa**:

- no alto: a aba que está à vista no portal, quantos itens da proposta estão em disputa
  (ganhando, perdendo, sem posição), quantos têm o melhor valor no piso ou abaixo dele, o
  último aviso e a hora da última leitura;
- um cartão por item da proposta, os que estão em disputa primeiro: a situação, "Ganhando"
  ou "Perdendo", o melhor valor, o meu valor, o piso e, quando a tela mostra, o tempo
  restante (marcado como aproximado);
- contra o piso: "O melhor valor está R$ x acima do piso", "chegou ao piso" ou "está R$ x
  abaixo do piso", e "Seu valor ainda pode baixar R$ x até o piso".

**Regras da leitura**

| Regra | Por quê |
|---|---|
| Só lê a aba à vista (`p-tabpanel-active`) | As três abas ficam na página ao mesmo tempo; misturar daria item aguardando como se estivesse em disputa. Para acompanhar, o portal fica na aba "Em disputa" |
| A etapa vem do texto da situação, nunca do relógio | No período aleatório o relógio some com a disputa aberta |
| Sem polegar na tela, "sem posição" | Na etapa fechada a sala não diz quem está ganhando; o painel não repete a posição anterior |
| A sala não mostra número de posição | Só ganhando ou perdendo |
| O relógio é aproximado | Pode atrasar com a aba do portal em segundo plano; o painel avisa quando ela está escondida |
| Só compara com o piso valor em reais por unidade | O piso do site é em reais por unidade. Pregão por desconto ou valor total aparecem como estão na tela, sem comparação |
| Cartão sem número claro não é lido | Grupo de itens não foi visto no mapa: o painel conta "cartões que não reconheci" e manda acompanhar pelo portal |
| Situação desconhecida aparece com o texto da tela | Sem adivinhar o que quer dizer |
| Indicador de conexão diferente de verde gera aviso | Os valores podem estar parados |

**Aviso sonoro.** Desligado no começo; a pessoa liga por um botão do quadro (a escolha fica
no navegador). Toca quando um item em disputa passa de ganhando para perdendo, ou quando o
melhor valor chega ao piso (ou passa dele). Só vale de uma leitura para a seguinte: abrir
o painel, trocar de aba no portal ou um item entrar em disputa não tocam.

**O que a extensão não faz na sala.** Não dá lance, não digita no campo de lance, não clica
em nada, não troca de aba, não chama o portal e não envia ao site nada do que leu. Ao
serviço do site vai o mesmo pedido de sempre (a proposta do pregão).

**O piso.** `extensao_proposta` devolve `valor_final_minimo` em cada item, só com a
proposta marcada como pronta e só no item que tem piso (migration
`20261222184925_piso_para_a_extensao`). Com a proposta em preparo o painel mostra a sala
sem o piso e diz por quê.

**Como foi testado.** Testes de unidade da leitura e das regras em cima de uma imitação da
sala (`src/lib/extensao/imitacao-da-sala.ts`, feita a partir do mapa) e a extensão de
verdade no Chromium, com a imitação no lugar do portal: leitura das etapas, lance de
concorrente (passa a perder, melhor valor fura o piso), período aleatório, troca de aba,
situação desconhecida, conexão, grupo de itens, proposta em preparo e o aviso sonoro.

**No portal real (23/12/2026, Pregão 916/2026 da UASG 92601, modo Aberto):** o dono do
projeto acompanhou a disputa pelo painel: os valores bateram com os do portal e a
atualização foi rápida.

**Ainda não visto no portal real:** itens em grupo, a etapa fechada e a queda do indicador
de conexão.

**Pontos de extensão (não feitos):** painel da disputa no site e alerta no sino (pedem a
decisão de mandar ao site valores lidos da sala); usar o prazo com segundos da mensagem de
início da etapa fechada no lugar do relógio da tela; robô próprio (13.5).

## Regras que valem para a etapa toda

- A senha do gov.br **nunca passa pelo site**. A extensão trabalha na sessão que a pessoa
  abriu no navegador dela e se liga à empresa por um código.
- Na validação (13.0) nada é enviado no portal.
- O site continua sem IA.
- Robô próprio (13.5) só com plano e aprovação próprios.

## Fora desta etapa

Licitações-e e outros portais, anexar documentos, responder no chat e negociação.

## Riscos

- **Proposta e lance vinculam a empresa.** Um erro de preenchimento vira compromisso. A
  proposta pode ser corrigida no portal só até a abertura da sessão; por isso a extensão só
  grava a proposta marcada como pronta, nunca salva campo diferente do da proposta, confere
  o valor depois de gravar e para tudo se o portal gravar outro valor.
- **O termo é um compromisso da empresa.** A extensão aceita o Termo de Aceitação em nome
  da empresa quando o responsável autorizou em Configurações. Por isso só aceita com o
  texto igual ao autorizado, nunca troca resposta já marcada e deixa anotado no painel o
  que marcou, quando e por autorização de quem.
- **Gravação automática depende da tela.** O preenchimento por programa ainda não foi visto
  no portal real (o campo de valor tem máscara). As travas fazem o item ficar pendente em
  vez de ser gravado errado, mas só o teste num pregão real mostra se o cadastro funciona.
- **As declarações também vinculam.** O Termo de Aceitação e as declarações de desempate são
  declarações legais da empresa. Com a decisão de 16/12/2026, a extensão vai marcá-las pelo
  padrão autorizado pelo responsável; a responsabilidade pelo conteúdo continua sendo da
  empresa, e o padrão precisa ser revisto quando a situação dela mudar.
- **Termos de uso conferidos em parte.** O termo do portal gov.br e a IN 73/2022 foram lidos
  na 13.0 (seção "Validação 13.0"); falta o termo da conta gov.br. O conjunto é mostrado ao
  dono do projeto antes da 13.3.
- **A extensão depende da tela do portal.** Quando o portal mudar, a extensão pode parar de
  reconhecer os campos e precisar de ajuste. Ela deve avisar e não preencher quando não
  reconhecer a tela.
- **O quadro da disputa é um apoio, não a fonte.** O que vale é a tela do portal. A leitura
  é feita a cada segundo, o relógio pode atrasar e a comparação com o piso depende de o
  piso estar certo no site. O lance é sempre conferido e dado pela pessoa no portal.
