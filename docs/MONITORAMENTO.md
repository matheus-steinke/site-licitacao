# Monitoramento das licitações: estudo e plano (etapa 11)

Estudo feito em 26/11/2026, a pedido do dono do projeto, antes de construir qualquer coisa.
Objetivo do módulo: avisar a empresa, em segundos, do que acontece numa licitação em que ela
está participando: mensagens do pregoeiro no chat, convocações com prazo, diligências,
suspensão ou remarcação e resultado. Portais iniciais: Compras.gov.br e Licitações-e (Banco do
Brasil).

Este documento separa o que foi **conferido na fonte** do que ainda é **hipótese**.

**Situação:** plano aprovado pelo dono do projeto em 26/11/2026, com a etapa 9 (e-mail) feita
antes. Em 10/12/2026 o Integra Compras foi contratado (pedido nº 649422), as chaves de acesso
foram conferidas e o primeiro teste real foi feito. No mesmo dia o dono do projeto aprovou
**começar a construção (11.1) sem esperar a medição do atraso,** por se tratar da API oficial;
a medição numa sessão real foi feita em 11/12/2026 (atraso mediano de 8,7 segundos, máximo de
14,8, consultando a cada 15 segundos; veja "Medição do atraso"). Veja também "Plano de
construção aprovado em 10/12/2026".

**Parte 11.1 construída em 10/12/2026:** banco, robô (Edge Function `monitorar` publicada e
agendador de 15 segundos), seção "Chat do pregão" no cartão do Quadro, tela "Monitoramento" e
Admin > Monitoramento. As chaves do Serpro estão nos segredos das Edge Functions do Supabase
(conferidas em 11/12/2026) e a medição do atraso ficou dentro da meta. **O robô foi ligado em
11/12/2026, às 10:12,** a pedido do dono do projeto. Nesse momento nenhum cartão estava em
monitoramento, então o robô ainda não consultou o Serpro; a primeira consulta real acontece
quando um cartão do Compras.gov chegar ao dia da disputa (ou for posto em "Ligado"). O extrato
do Serpro ainda não confirmou a cobrança por licitação. Veja "O que foi testado na 11.1".

**Parte 11.2 construída em 13/12/2026:** alertas sem IA (urgente e importante), prazo lido da
mensagem, sino com som e notificação do navegador, selo no cartão e palavras-chave da empresa.
Veja "Alertas do chat (11.2)".

**Parte 11.3 construída em 13/12/2026:** o alerta urgente dispara uma tarefa agendada na conta
do Claude da empresa, que abre uma sessão e começa a preparar a resposta. Entrou no lugar do
aviso por Telegram e por e-mail, por decisão do dono do projeto. Veja "Disparo da tarefa do
Claude (11.3)".

## Resumo

- **Compras.gov.br tem API oficial para o chat desde julho de 2026:** o Integra Compras, do
  Serpro. Custa R$ 1,56 por licitação monitorada no mês, sem limite de consultas, e não pede a
  senha de ninguém. É o caminho de baixo custo e quase instantâneo que estava faltando.
- **Ler o chat do Compras.gov sem a API não é viável:** a página pública exige captcha e o
  portal recusa navegadores automatizados.
- **O Licitações-e não tem API.** O histórico público de mensagens é protegido por captcha
  invisível (conferido: a consulta sem o captcha é recusada). Sobram dois modelos: uma extensão
  no navegador do próprio cliente ou um robô com a chave e a senha dele.
- **O modelo "login e senha" (Effecti, Licitei) funciona, mas é o mais caro e o mais
  arriscado.** Com a API oficial, ele deixou de ser necessário para o Compras.gov.
- **Peso de cada portal na nossa base:** das licitações da saúde ativas hoje, 873 são do
  Compras.gov e 86 do Licitações-e. O Compras.gov vale dez vezes mais.

## O que o mercado faz

| Empresa | Como monitora | Fonte da informação |
|---|---|---|
| Effecti | "Monitoramento em tempo real do chat do pregoeiro", em vários portais (ComprasNet, Licitações-e, BLL, BEC/SP, Compras Públicas, Licitanet, BNC). O site não explica a técnica; segundo o dono do projeto, que usa o produto, pede login e senha dos portais e avisa quase na hora. | [effecti.com.br](https://effecti.com.br/), [chat do pregão](https://www.effecti.com.br/chat-do-pregao-eletronico/) e relato do usuário |
| Licitei | Pede o CPF do gov.br e a senha ("Minha Conta > Portais") e roda um robô na nuvem com as credenciais da empresa. | [licitei.com.br](https://www.licitei.com.br/portais/comprasnet) (via busca) |
| Licitech | Extensão instalada no navegador do cliente, ligada ao painel por um token; atua na aba em que o pregão está aberto. | [licitech.com.br](https://www.licitech.com.br/robo-de-lances-comprasnet-bll) (via busca) |
| ConLicitação | Botão "Ativar monitoramento de chat" em cada licitação; aviso por notificação e som no navegador; palavras-chave. Diz cobrir mais de 500 portais. Não fala em credenciais. | [conlicitacao.com.br](https://conlicitacao.com.br/ferramentas/monitoramento-de-chat/) |
| Serpro (governo) | Diz que "diversas empresas utilizam robôs para coletar informações de licitações, lances, chats e diligências diretamente nos portais" e que isso sobrecarrega os sistemas. Criou o Integra Compras para substituir a prática. | [notícia do Serpro, 12/06/2026](https://www.serpro.gov.br/menu/noticias/noticias-2026/integra-compras) |

São três modelos técnicos:

1. **Robô na nuvem com as credenciais do cliente.** Entra no portal como se fosse o
   fornecedor e lê o chat de dentro da sala. Rápido e funciona com o computador do cliente
   desligado. É o que a Effecti e a Licitei fazem.
2. **Extensão no navegador do cliente.** Lê a tela que o cliente já abriu, com o login que ele
   mesmo fez. Rápido, não guarda senha, mas só funciona com o navegador aberto.
3. **API oficial.** Só existe para o Compras.gov, desde 2026.

## Compras.gov.br

### O que foi conferido

- **A página pública do chat exige captcha (hCaptcha)** e não há API aberta para as mensagens.
  Um projeto que tentou em setembro de 2026 registrou que o portal recusa navegador
  automatizado mesmo depois de uma pessoa resolver o captcha. Fontes:
  [fórum GestGov](https://gestgov.discourse.group/t/existe-uma-api-para-listar-as-mensagens-de-uma-licitacao/28407),
  [VastiMV/licita-ec2#24](https://github.com/VastiMV/licita-ec2/issues/24),
  [ramonreissouza/GovHealth#41](https://github.com/ramonreissouza/GovHealth/pull/41)
  (lidos pelo resumo da busca, não na página). Conclusão: o plano anterior, de consultar a
  área pública a cada 5 a 15 minutos, está descartado.
- **Integra Compras está à venda na Loja Serpro** (produto criado em 17/07/2026, ativo). Lido
  direto na [loja](https://loja.serpro.gov.br/product/integracompras) e na
  [documentação técnica](https://apicenter.estaleiro.serpro.gov.br/documentacao/integra-compras/):
  - **Para quem:** "empresas privadas que desenvolvem soluções digitais para fornecedores",
    citando textualmente "plataformas de monitoramento de licitações". Empresas de qualquer
    porte.
  - **O que entrega:** duas consultas, o chat de mensagens da sessão pública e o chat de
    diligências.
  - **Preço:** "Pague conforme o volume de contratação monitorada/consultada dentro de
    determinado mês". Faixa 1 (de 1 a 2.000 no mês): **R$ 1,56 por contratação**. Cai até
    R$ 0,80 acima de 128 mil. A página promete "sem limitação de consultas".
  - **Contratação:** on-line, assinada com o certificado digital **e-CNPJ**; as chaves ficam
    disponíveis em até 10 minutos; cancela a qualquer momento.
  - **Acesso:** chave e segredo do contrato (OAuth2, token de 1 hora). Nenhuma senha de
    fornecedor.
  - **Há ambiente de demonstração e de homologação**, além do de produção.
- **Formato da consulta** (da especificação OpenAPI oficial):
  `GET /integra-compras/v1/chat/{chaveCompra}?desde=<data-hora>&ordem=asc` e
  `/chat/{chaveCompra}/diligencias`.
  - `chaveCompra` = UASG (6 dígitos) + modalidade (2) + número (5) + ano (4).
  - `desde` traz só o que chegou depois de um instante: é o que permite consultar com
    frequência e receber só as novidades.
  - Cada mensagem traz: identificador único, texto, data e hora, item ou grupo, **categoria**
    (por exemplo, 8 = solicitação ao participante, 12 = fase recursal, 7 = julgamento de
    propostas), tipo do remetente (sistema, fornecedor, governo) e, quando há,
    **o CNPJ do destinatário**.
- **A chave da compra já está nos nossos dados.** O link que o PNCP guarda para as licitações
  do Compras.gov termina em `compra=<chave>`. Conferido no banco: 873 licitações ativas.

### O que ainda é hipótese

- **Unidade de cobrança.** A loja fala em "contratação monitorada no mês"; a documentação diz
  que as respostas 200, 206 e 404 são "bilhetadas". A leitura mais provável é: cada licitação
  consultada conta uma vez no mês, com consultas ilimitadas. Se fosse por consulta, consultar
  a cada 15 segundos seria inviável. **Precisa ser confirmado com o Serpro antes de contratar.**
- **Atraso da API.** A loja diz que a solução funciona "sem interferir nos ambientes
  produtivos", o que sugere uma cópia dos dados. Não sei de quantos segundos é o atraso. Só
  medindo numa sessão real.
- **Limite de frequência.** Não há limite documentado. A confirmar no teste.

### O que o contrato diz (lido em 10/12/2026)

Contrato de adesão do Integra Compras, assinado em 10/12/2026 com o e-CNPJ.

- **Cobrança por licitação, não por consulta.** A tabela de preços do contrato tem como unidade
  de medida "Por Contratação Pública" (R$ 1,56 na faixa de 1 a 2.000) e o anexo diz que o
  Serpro "mensalmente apura quantas contratações foram monitoradas/consultadas". Isso confirma
  a hipótese da cobrança. Como a documentação técnica fala em "solicitações cobradas" (respostas
  200, 206 e 404), a validação ainda confere o primeiro extrato na Área do Cliente antes de
  consultar com frequência.
- **Sem valor mínimo mensal** no contrato nem na loja: paga-se o que foi consultado. O mês de
  apuração vai do dia 21 ao dia 20; a nota fiscal vence em até 30 dias.
- **Prazo indeterminado, cancelamento sem ônus** com 30 dias de antecedência. Os preços podem
  ser reajustados pelo IPCA uma vez por ano.
- **Prazo de entrega:** o contrato dá até 10 dias úteis para liberar o serviço (a loja promete
  10 minutos).
- **Guardar as chaves é responsabilidade nossa** (anexo, item 4.4). Ficam só em segredos
  (GitHub Actions hoje), nunca no código nem em conversa.
- **Guardar as mensagens tem condição** (cláusula 3.1.5): só quando for "razoável fruição dos
  serviços" e "indispensável" à atividade, mantendo registro interno dos acessos e das
  finalidades. Para o projeto: guardar só as mensagens das licitações que o cliente acompanha,
  pelo tempo em que forem úteis, e registrar cada consulta (hora, licitação e motivo).
- **Proibido** usar os dados para enriquecer ou "higienizar" cadastros de pessoas.
- **Disponibilidade:** o desconto na fatura só começa abaixo de 94% no mês, e há paradas de
  manutenção no fim de semana. O módulo precisa mostrar quando a conferência falhou, em vez de
  parecer que não há novidade.
- **Limite de frequência:** o contrato não fala. No teste real, a API informou um limite de
  999.999.999 consultas por minuto, ou seja, nenhum na prática.

O ambiente de demonstração foi testado em 10/12/2026 com o token público da documentação e
respondeu 401 (não autenticado) em todas as consultas: não serve para validar. A validação vai
direto na produção, com as chaves do contrato.

### Primeiro teste real (10/12/2026)

Com o token temporário que a Área do Cliente gera ao criar as chaves, quatro consultas ao pregão
60001-05-00319/2026 (sessão aberta no mesmo dia, às 14:30):

- **Funciona:** 246 mensagens no chat, da abertura da sessão ("A sessão pública está aberta",
  14:30:01) até a última do pregoeiro (18:10). Cada resposta levou cerca de 1 segundo.
- **A hora vem no horário de Brasília, sem indicação de fuso** ("2026-12-10 14:30:01.880"),
  e não em UTC como diz a especificação. O cliente da API já lê assim.
- **O `desde` inclui a mensagem daquele instante** e usa o mesmo horário: funciona para trazer
  só as novidades, ignorando as mensagens já vistas pelo identificador.
- **Sem limite de frequência na prática:** a resposta informa um limite de 999.999.999
  consultas por minuto.
- A resposta traz o total de mensagens e de páginas nos cabeçalhos (`register-count`,
  `pages-count`); 206 quando há mais páginas, 404 com lista vazia quando não há mensagens
  (foi o caso do chat de diligências).
- **Para conferir no extrato:** foram 4 respostas cobráveis (duas 206, uma 200, uma 404) para
  **uma** licitação. Se o extrato mostrar 1 unidade, a cobrança por licitação está confirmada.

### Medição do atraso (11/12/2026)

Fluxo "Validar Serpro" com as chaves definitivas, das 08:51 às 09:51, em dois pregões com
sessão marcada para as 09:00 (155180-05-00092/2026 e 155012-05-00084/2026), uma consulta a
cada 15 segundos em cada um.

- **Atraso entre a hora da mensagem no portal e a chegada pela API** (142 mensagens): mediana
  **8,7 s**, 90% até **14,1 s**, máximo **14,8 s**, mínimo 0,3 s. Nenhuma mensagem demorou mais
  que o intervalo de 15 segundos entre as consultas, e 29 chegaram em menos de 2 segundos. Ou
  seja: a API entrega a mensagem praticamente na hora, e o atraso medido é a espera pela
  próxima consulta. Fica bem abaixo do limite de 1 minuto.
- **Consultas feitas: 486.** Por resposta: 200 = 203; 206 = 5; 404 = 278. **Erros: 0.** Nenhum
  bloqueio por frequência.
- **Tempo de resposta da API:** mediana 0,44 s, máximo 3,63 s.
- **Limites desta medição:**
  - Só o pregão 155180-05-00092/2026 teve mensagens (a primeira, "A sessão pública está
    aberta", às 09:00:10, chegou em 0,4 s). O outro respondeu 404 a hora inteira: o chat não
    tinha mensagens (sessão não aberta nesse horário).
  - As 142 mensagens eram todas do sistema (abertura e encerramento de itens). Não houve
    mensagem de pregoeiro nem de fornecedor na hora medida; no teste de 10/12 elas vieram pela
    mesma consulta, mas o atraso delas não foi cronometrado.
  - Mede a API. O robô do site (Edge Function + agendador) ainda não rodou contra o Serpro;
    na tela soma-se a releitura do navegador, a cada 10 segundos.
- **Para conferir no extrato do Serpro:** hoje foram 486 consultas para **2** licitações (uma
  delas só com respostas 404). Somando o teste de 10/12 (4 consultas, 1 licitação), o período
  deve mostrar 2 ou 3 unidades se a cobrança for por licitação, e cerca de 490 se for por
  consulta.

### Custo estimado

| Uso no mês | Serpro | Infraestrutura |
|---|---|---|
| 10 licitações acompanhadas | R$ 15,60 | zero ou perto disso |
| 30 licitações | R$ 46,80 | idem |
| 300 licitações (vários clientes) | R$ 468,00 | cerca de R$ 30 |

O custo cresce com o número de licitações acompanhadas, não com o número de consultas (se a
hipótese da cobrança se confirmar). Num plano pago do nosso produto, vira um limite de
licitações monitoradas por mês.

## Licitações-e (Banco do Brasil)

### O que foi conferido

- Desde 2024 as licitações novas ficam no portal novo, `licitacoes-e2.bb.com.br`. As chaves
  de acesso antigas continuam valendo.
- **O chat fica na área identificada** (chave e senha do representante). Fonte: cartilha do
  fornecedor do próprio BB.
- **Existe um histórico público de mensagens** no portal novo
  (`licitacao/<número>/historico-mensagens`), mas a consulta é protegida por captcha invisível
  (Cloudflare Turnstile). Testado em 26/11/2026: uma consulta direta, sem o captcha, voltou
  **403 (recusada)**. Um programa no servidor não consegue ler sem burlar a proteção.
- **Não encontrei API oficial** nem produto equivalente ao Integra Compras para o BB.
- O link que o PNCP guarda já traz o número da licitação no BB (86 licitações ativas).

### Caminhos possíveis

| Caminho | Rapidez | Guarda senha? | Funciona com o computador desligado? | Risco |
|---|---|---|---|---|
| Extensão no navegador do cliente | segundos | não | não | médio: quebra quando o portal muda de tela |
| Robô na nuvem com chave e senha | segundos | sim | sim | alto: captcha, bloqueio, responsabilidade pela senha |
| Só o PNCP (situação, data, arquivos, resultado) | horas | não | sim | baixo, mas sem chat |

## Por que não começar pelo modelo "login e senha"

É o modelo que você viu funcionar na Effecti, e funciona. Mesmo assim, não recomendo começar
por ele:

1. **No Compras.gov ele deixou de ser necessário.** A API oficial entrega as mesmas mensagens,
   com a mesma rapidez, sem senha.
2. **A senha do Compras.gov é a do gov.br.** Ela abre a vida digital inteira da pessoa
   (imposto de renda, INSS, assinatura de documentos), não só o portal de compras. Os termos
   do gov.br dizem que a senha é "pessoal e intransferível", e uma versão do termo proíbe
   robôs sem autorização. Se vazar de um sistema nosso, a responsabilidade é nossa (LGPD).
3. **Os portais combatem robôs.** Captcha no Compras.gov, captcha invisível no BB. Manter um
   robô logado é uma disputa permanente, com servidores de navegador ligados o dia inteiro.
   Não é baixo custo.

Fica registrado como alternativa para o Licitações-e, se a extensão não der conta.

## Plano proposto (etapa 11)

Meta: **aviso em até 30 segundos** para mensagens do Compras.gov, a confirmar na validação.

### 11.0 Validação (antes de construir)

1. Confirmar com o Serpro a unidade de cobrança e se há limite de frequência. **Cobrança:
   confirmada pelo contrato (por licitação); falta conferir no primeiro extrato. Limite de
   frequência: não há, na prática (veja "Primeiro teste real").**
2. Contratar o Integra Compras com o e-CNPJ. **Feito em 10/12/2026.**
3. Acompanhar uma sessão real e medir o atraso entre a mensagem aparecer no portal e chegar
   pela API. Custo do teste: R$ 1,56 por licitação acompanhada. **Feito em 11/12/2026: atraso
   mediano de 8,7 s e máximo de 14,8 s, com consultas a cada 15 s (veja "Medição do atraso").**

Se o atraso passar de 1 minuto ou a cobrança for por consulta, o plano volta para a mesa.

Como a validação roda (ferramenta pronta, sem gravar nada no banco):

- As chaves de acesso (Consumer Key e Consumer Secret, da Área do Cliente do Serpro) ficam em
  dois segredos do GitHub Actions: `SERPRO_CONSUMER_KEY` e `SERPRO_CONSUMER_SECRET`.
- O fluxo "Validar Serpro (Integra Compras)", em Actions, roda `pnpm validar-serpro` à mão.
  **Primeiro, só conferir:** uma licitação, duas ou três consultas, para ver as chaves
  funcionando e o formato real das mensagens. Depois, olhar na Área do Cliente quantas
  unidades foram apuradas (uma licitação ou várias consultas).
- **Depois, medir:** acompanhar até 5 licitações em sessão por uma ou duas horas, uma consulta
  a cada 10 segundos. Cada mensagem traz a hora em que apareceu no portal; a ferramenta compara
  com a hora em que recebeu e mostra a mediana e o pior atraso, o tempo de resposta da API e se
  o Serpro limitou a frequência.

## Plano de construção aprovado em 10/12/2026

O plano abaixo substitui a divisão antiga (11.1 a 11.4). Cada parte termina com algo
funcionando.

| Parte | O que entrega |
|---|---|
| 11.1 Chat na tela | Banco, robô que consulta o Serpro, seção "Chat" no cartão do Quadro, tela "Monitoramento" e, no Admin, a saúde do robô e o consumo do Serpro |
| 11.2 Alertas sem IA (construída em 13/12/2026) | Classificação de cada mensagem (urgente, importante, informativa), prazo lido do texto, sino com som e notificação do navegador, selo no cartão, palavras-chave da empresa. Veja "Alertas do chat (11.2)" |
| 11.3 Aviso fora do sistema (construída em 13/12/2026) | O alerta urgente dispara a tarefa agendada do Claude da empresa. Telegram e e-mail saíram do plano em 13/12/2026. Veja "Disparo da tarefa do Claude (11.3)" |
| 11.4 Eventos do PNCP (construída em 14/12/2026) | Mudança de data e situação, arquivos novos e resultado na linha do tempo do cartão, para todos os portais, com alerta no sino. Veja "Eventos do PNCP (11.4)" |
| 11.5 Licitações-e | Deixada de fora em 15/12/2026 por decisão do dono do projeto: a próxima etapa é a proposta e a disputa no Compras.gov.br (etapa 13, [`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md)). Quando voltar, tem plano e aprovação próprios |

### O que é monitorado (decisões de 10/12/2026)

- **Toda licitação aprovada do Compras.gov.br,** sem o cliente precisar pedir. A chave da
  compra (UASG, modalidade, número e ano, 17 dígitos) é lida do link que o PNCP guarda.
- **Começa no dia da disputa** e segue enquanto o cartão estiver num status em andamento.
- **Depois que o cartão vai para ganha, perdida ou sem resultado, segue por mais 28 dias**
  (recursos, diligências e convocação do segundo colocado acontecem nesse período).
- **A chave do cartão vale sempre:** "ligado" monitora mesmo antes da disputa ou depois dos 28
  dias; "desligado" não monitora; "automático" segue a regra acima.
- **Limite de 100 licitações por empresa em cada mês de apuração do Serpro** (do dia 21 ao dia
  20), porque o Serpro cobra por licitação consultada no mês. O admin da plataforma muda o
  limite de cada empresa. Quando o limite acaba, entram primeiro as de disputa mais antiga e
  as demais aparecem como "fora do limite do mês".
- **O chat fica guardado até 90 dias depois de o cartão ser encerrado** (ou até a licitação
  sair do quadro). Depois disso é apagado: o contrato pede guardar só o indispensável.
- Uma licitação acompanhada por duas empresas é consultada uma vez só.
- A tela mostra sempre **a hora da última conferência,** nunca "sem novidades".
- Não se guarda o CPF de destinatário de mensagem: só CNPJ. Quando a mensagem é dirigida a uma
  pessoa física, fica registrado apenas que ela tinha destinatário.

### Como o robô funciona

- **Onde roda:** dentro do próprio Supabase, sem servidor novo. Um agendador do banco
  (`pg_cron`) dispara a cada 15 segundos e chama, pelo `pg_net`, a Edge Function `monitorar`.
- **Horário:** em dia útil, das 7h30 às 19h30 (Brasília), a cada 15 segundos; fora disso, a
  cada 5 minutos. Se não há nada a conferir ou o robô está desligado, o agendador nem chama.
- **Rodada:** a função pede ao banco a lista do que conferir (`monitoramento_rodada_iniciar`),
  consulta o Serpro em paralelo (chat da sessão em toda rodada; diligências cerca de uma vez
  por minuto; só o que é novo, pelo parâmetro `desde`) e devolve tudo de uma vez
  (`monitoramento_rodada_gravar`). O banco não deixa duas rodadas começarem em menos de 8
  segundos e ignora mensagem repetida.
- **Erros:** depois de 5 erros seguidos numa licitação, ela passa a ser tentada de 5 em 5
  minutos, para não gastar consultas. O erro aparece na tela e no Admin.
- **Segredos:** as chaves do Serpro ficam nos segredos das Edge Functions do Supabase
  (`SERPRO_CONSUMER_KEY` e `SERPRO_CONSUMER_SECRET`), guardadas pelo dono do projeto. O
  agendador se identifica para a função com um passe aleatório criado dentro do banco, que
  ninguém lê pela API. O token do Serpro fica só na memória da função.
- **Chave geral:** o robô nasce desligado (`monitoramento_config.ligado`). Quem liga e
  desliga é o admin da plataforma, na tela Admin.
- **Registro das consultas:** `serpro_consumo` guarda, por licitação e mês de apuração,
  quantas consultas foram feitas. Serve para conferir a fatura e atende à cláusula do contrato
  que pede registro dos acessos.

### Tabelas

| Tabela | Conteúdo |
|---|---|
| `monitoramento_config` | Uma linha: robô ligado ou não, endereço da função, hora e resumo da última rodada |
| `monitoramento_compras` | Uma linha por licitação conferida: de onde continuar, última conferência, erro |
| `chat_mensagens` | Mensagens do chat da sessão e das diligências (texto, hora, categoria, remetente, item, CNPJ destinatário). `alertas_em` marca as que já passaram pelas regras de alerta |
| `chat_alertas` | Um alerta por mensagem e por empresa: nível, motivos, palavras-chave que casaram, prazo lido (tipo, instante e trecho), versão das regras e quem marcou como visto |
| `chat_alertas_lista` (view) | O alerta com a mensagem e a licitação, para o sino. Só mostra o que está no quadro |
| `claude_tarefas` | A tarefa do Claude de cada empresa: endereço de disparo, ligada ou não, desde quando |
| `privado.claude_chaves` | A chave de disparo de cada tarefa. Nenhum papel da API lê (nem a chave de serviço) |
| `claude_envios` | Um registro por disparo (alerta ou teste): licitação, mensagens, mensagens que foram como contexto, motivos, situação, tentativas, link da sessão, erro |
| `monitoramento_consumo` | Licitações que contaram no limite mensal de cada empresa |
| `serpro_consumo` | Consultas feitas ao Serpro, por licitação e mês de apuração |
| `monitoramento_situacao` (view) | Cada cartão do quadro com a situação do monitoramento |

Lê o chat quem é de uma empresa que tem a licitação no quadro. Só o robô (chave de serviço)
grava.

### Telas (11.1)

- **Cartão do Quadro, seção "Chat do pregão":** situação do monitoramento com a hora da última
  conferência, chave "Monitorar" (Automático, Ligado, Desligado) e as mensagens por dia, com
  remetente (Pregoeiro, Fornecedor, Sistema), item, selo "Diligência" e destaque "Para a sua
  empresa" quando o destinatário é o CNPJ da empresa.
- **Monitoramento (menu):** lista em três grupos (sendo acompanhadas, começam no dia da
  disputa, paradas com chat guardado), quanto do limite do mês foi usado e o chat da licitação
  escolhida. Licitações de outros portais ficam fora da lista, com a contagem no rodapé.
- **Ajustes de 18/12/2026 (pedido do dono do projeto, depois de acompanhar um pregão real):**
  as mensagens **mais novas ficam em cima** (o botão "Ver mensagens anteriores" foi para o fim
  da lista; quem desceu para ler as antigas não é tirado do lugar quando chega mensagem nova);
  botão **"Marcar todas como vistas"**, com a contagem, que marca de uma vez os alertas do chat
  daquela licitação (mesmo com filtro na tela); o botão do resumo do filtro passou a se chamar
  **"Limpar filtro"**; e a lista de mensagens ganhou altura e largura: a tela Monitoramento
  usa a largura toda, o título da página e o consumo do mês ficam na coluna da esquerda, a
  situação, o filtro e a chave "Monitorar" dividem uma linha, e o chat vai do alto até o fim
  da tela (a altura é medida na tela). No cartão do Quadro, o chat pode ocupar até 80% da
  altura da tela.
- **Tela cheia (18/12/2026, pedido do dono do projeto, vendo pelo celular):** botão "Tela
  cheia" ao lado do "Filtrar". Na tela Monitoramento o chat se abre por cima da página
  inteira, com o nome do pregão, a situação, o filtro e o "Marcar todas" (a chave "Monitorar"
  sai, para sobrar altura), e fecha pelo botão "Fechar tela cheia", pela tecla Esc ou pelo
  "voltar" do celular: o estado fica no endereço (`?id=...&tela=cheia`), então fechar não
  recarrega o chat nem perde o lugar da leitura. No cartão do Quadro, que é um painel por cima
  da página, o botão é um link que leva à tela Monitoramento já em tela cheia.
- **Link comprido não alarga mais a lista (19/12/2026).** No PE 88/2026 uma mensagem trazia
  um link de 192 caracteres, com um trecho de 109 sem ponto de quebra; a lista de cada dia é
  uma grade, e a coluna crescia até caber a maior "palavra", o que alargava todas as
  mensagens daquele dia e fazia o chat rolar para o lado. A coluna passou a ter a largura da
  lista (`grid-cols-1`) e o texto quebra em qualquer ponto (`overflow-wrap: anywhere`). A
  mesma correção foi para o sino dos alertas e a linha do tempo do cartão.
- **Admin > Monitoramento:** ligar e desligar o robô (com confirmação e aviso do custo), última
  rodada, consumo do Serpro no mês de apuração, limite de cada empresa e as licitações
  conferidas com o erro da última tentativa.
- **Situações que a tela mostra:** acompanhando (com a hora da última conferência), ainda não
  conferida, começa no dia da disputa, fora do limite do mês, a última conferência falhou (com
  a hora da tentativa e da última que deu certo), desligado, encerrado e chat não acompanhado
  (outro portal). Nunca "sem novidades".
- **Filtro do chat** (pedido em 11/12/2026, para pregões com muitos itens), no botão
  "Filtrar" acima das mensagens:
  - **Para a minha empresa:** só as mensagens com o CNPJ da empresa como destinatário.
  - **Por item:** os itens ou grupos digitados ("3, 7, 12" ou "G1"). O botão "Itens do meu
    catálogo" preenche com os itens que a triagem casou com o catálogo. Junto aparecem sempre
    as mensagens gerais (sem item) e as dirigidas à empresa, para um aviso de suspensão ou uma
    convocação não sumir por causa do filtro.
  - **Ocultar fornecedores:** tira as mensagens escritas por fornecedores.
  - **Buscar no texto.**
  - A tela diz quantas mensagens passaram ("Mostrando 30 de 321") e o que o filtro inclui. O
    filtro é aplicado na consulta ao banco (vale para o chat inteiro, não só para o que já
    está na tela) e fica guardado no navegador, por licitação.
  - Limites: o PNCP não informa o grupo dos itens do Compras.gov, então em disputa por grupo a
    pessoa digita o grupo; e a API não diz qual fornecedor escreveu cada mensagem.
- **Atualização:** o navegador relê a situação e as mensagens novas a cada 10 segundos (20 na
  lista), só com a aba visível. O aviso sonoro e a notificação vieram na 11.2 (abaixo).

### O que foi testado na 11.1 (10/12/2026)

- Robô em produção, de ponta a ponta, **sem chamar o Serpro:** a função recusa quem não tem o
  passe, responde "desligado" com a chave geral desligada e conclui uma rodada vazia com ela
  ligada.
- Telas no navegador (computador e celular), com uma empresa de teste temporária e mensagens
  de teste gravadas pela mesma função do banco que o robô usa: as mensagens apareceram
  sozinhas na tela aberta em cerca de 10 segundos; destaque "Para a sua empresa"; erro de
  consulta mostrado com a hora; chave Automático/Ligado/Desligado; "fora do limite do mês" com
  o limite reduzido no Admin; ligar e desligar o robô pelo Admin. Durante o teste o endereço
  da função ficou vazio no banco, para o agendador não disparar nada. Tudo foi apagado depois.
- **Filtro do chat (11/12/2026):** com 321 mensagens de teste em 40 itens, as contagens de
  cada filtro bateram com o esperado (6 para a empresa; 30 nos itens do catálogo, contando
  gerais e dirigidas; 219 sem fornecedores; busca por texto), inclusive "ver mensagens
  anteriores" com filtro e o filtro guardado depois de recarregar a página.
- **Chaves do Serpro no Supabase (11/12/2026, de madrugada):** o dono do projeto guardou as
  chaves nos segredos das Edge Functions. A conferência gratuita (abaixo) respondeu
  `"chaves": {"situacao": "ok"}`: a função enxerga as chaves e o Serpro as aceita.
- **Atraso numa sessão ao vivo (11/12/2026):** medido com a ferramenta de validação, não com
  o robô: mediana 8,7 s, máximo 14,8 s (veja "Medição do atraso").
- **Ainda não testado:** uma rodada real do robô (Edge Function) consultando o chat de uma
  licitação. O robô está ligado desde 11/12/2026, mas sem cartão em monitoramento; a primeira
  rodada real acontece quando houver um. Conferir nesse dia a hora da última conferência na
  tela Monitoramento e a rodada em Admin > Monitoramento.

### Conferir as chaves sem gastar consultas

Com o robô desligado, o banco pode pedir à função que só confira as chaves: ela pede o token
ao Serpro (isso não entra na cobrança) e não consulta nenhuma licitação. No editor de SQL do
Supabase:

```sql
select net.http_post(
  url := (select url_do_robo from public.monitoramento_config),
  headers := jsonb_build_object('Content-Type', 'application/json', 'x-conferir', 'chaves',
    'x-passe', (select passe from privado.monitoramento_passe limit 1)),
  body := '{}'::jsonb, timeout_milliseconds := 30000);
-- alguns segundos depois, com o número devolvido acima:
select status_code, content from net._http_response where id = <número>;
```

A resposta traz `chaves.situacao`: `ok`, `faltando` (segredos não guardados), `recusadas` (o
Serpro não aceitou o par) ou `erro` (com o detalhe).

### Alertas do chat (11.2, construída em 13/12/2026)

Sem IA. As regras ficam em [`src/lib/monitoramento/alertas.ts`](../src/lib/monitoramento/alertas.ts)
(com testes), usadas pelo robô. `VERSAO_DOS_ALERTAS` (hoje 1) fica gravada em cada alerta.

**Níveis**

| Nível | Quando |
|---|---|
| Urgente | A mensagem é com a empresa (o destinatário é o CNPJ dela, ou o texto cita o CNPJ ou a razão social) e quem escreveu foi o pregoeiro ou o sistema. A confirmação de uma resposta já enviada (categoria 13) não conta |
| Importante | Aviso do pregoeiro a todos (sem destinatário); abertura ou alteração da sessão (categorias 1 e 11); fase recursal (12); palavras de suspensão, reabertura, retomada, adiamento, revogação ou anulação; julgamento, solicitação ou recurso em item que casou com o catálogo da empresa; palavra-chave da empresa; ou mensagem de outro fornecedor que cita a empresa |
| Sem alerta | O resto (lances, conversa de outros fornecedores, mensagens dirigidas a outros participantes). Continua no chat |

**Prazo lido do texto.** Só quando está escrito, e sempre com o trecho de onde saiu. A tela
mostra o rótulo ("Prazo lido na mensagem", "Retorno lido na mensagem" ou "Data citada na
mensagem"), a contagem ("faltam 1 h 52 min") e "Confira na mensagem". O que é lido:

- data e hora ("11:40:00 do dia 10/12/2026", "11/12/2026 às 12:10");
- hora com "até" ("até às 14h30"), no dia da mensagem e só se ainda não passou;
- retorno com hora, quando há palavra de retorno antes ("retornaremos às 14h", "retomada
  amanhã às 09:00"), no dia da mensagem ou no seguinte com "amanhã" escrito. Hora que já
  passou no dia não é lida (pode ser relato, ou outro dia que a mensagem não diz);
- prazo em minutos ou horas ("no prazo de 2 (duas) horas"), contado da hora da mensagem;
- prazo em dias ("3 dias úteis") e data sem hora ("até o dia 15/12"): fica só o trecho, sem
  instante, porque a contagem depende do órgão.

**Como roda.** Depois de gravar as mensagens da rodada, o robô pede a fila
(`monitoramento_alertas_pendentes`: mensagens com `alertas_em` vazio e, para cada licitação,
as empresas com monitoramento ativo e dentro do mês, com CNPJ, razão social, palavras-chave e
itens compatíveis), classifica e grava (`monitoramento_alertas_gravar`). Até 3 lotes de 200
mensagens por rodada. Se os alertas falharem, a rodada do chat vale do mesmo jeito e as
mensagens ficam na fila para a rodada seguinte. Mensagem recebida antes de 13/12/2026 não
gera alerta.

**Telas**

- **Sino** (menu lateral; no celular, no topo): contagem dos alertas abertos (vermelho com
  urgente, âmbar só com importantes), lista com o porquê de cada um, o prazo lido, "Abrir o
  chat" e "Marcar como visto". O título da aba mostra os urgentes: "(1) Quadro".
- **Som, aviso na tela e notificação do navegador** quando chega alerta novo. Cada alerta
  avisa uma vez por navegador; alerta com mais de 12 horas não toca. A preferência (urgentes
  e importantes, só urgentes, sem som) fica no navegador, no painel do sino, junto com
  "Testar o som" e "Ativar notificações do navegador".
- **O aviso na tela tem um "x" no canto superior direito** (pedido do dono do projeto em
  29/12/2026): a pessoa fecha assim que ler, sem esperar os 15 segundos (importante) ou 60
  (urgente). Fechar o aviso não marca o alerta como visto: ele continua no sino.
- **Selo** com a contagem no cartão do Quadro e na lista da tela Monitoramento.
- **No chat,** a mensagem com alerta ganha a etiqueta do nível, o motivo, o prazo e o botão
  "Marcar como visto".
- **Configurações > Alertas do chat:** palavras-chave da empresa (até 30, com 3 a 40 letras;
  maiúsculas e acentos não fazem diferença), só o responsável edita.

O navegador busca os alertas abertos a cada 10 segundos (`chat_alertas_lista`), também com a
aba em segundo plano. "Visto" vale para a empresa toda (`alertas_marcar_vistos`).

**Limites conhecidos**

- Para ouvir, o site precisa estar aberto em uma aba. O navegador só libera o som depois do
  primeiro clique na página, e pode espaçar as buscas de uma aba em segundo plano (até cerca
  de 1 minuto). Aviso com o site fechado é a parte 11.3 (tarefa do Claude, só para os
  urgentes).
- Navegador de celular pode não mostrar a notificação; ficam o som e o aviso na tela.
- Em disputa por grupo ("G1"), a mensagem não casa com os itens do catálogo.
- O prazo é lido por padrões de texto: uma redação diferente pode ficar sem prazo (o alerta
  aparece do mesmo jeito). Por isso a tela sempre manda conferir na mensagem.

**O que foi testado (13/12/2026)**

- Regras: 125 testes em `src/lib/monitoramento` (classificação, prazo, fila, robô, textos).
- Banco: `supabase/tests/rls_g_alertas_do_chat.sql` (quem lê, quem grava, visto, palavras).
- Navegador, com uma empresa temporária em produção e cinco mensagens de teste em uma
  licitação com o monitoramento desligado (sem consulta ao Serpro), classificadas pelas
  regras de verdade e gravadas por `monitoramento_alertas_gravar`: sino com contagem, selo no
  cartão, aviso na tela, notificação, som (teste e alerta novo com a página aberta), título da
  aba, "Abrir o chat", destaque no chat, marcar um e marcar todos como vistos, não tocar de
  novo ao recarregar, palavras-chave em Configurações e sino no celular. Tudo apagado depois.
- Robô: Edge Function `monitorar` versão 6 publicada, conferida linha a linha com o código
  local; responde e recusa passe errado.
- **Ainda não testado:** o passo de alertas dentro de uma rodada real do robô (com mensagens
  vindas do Serpro). Acontece na primeira licitação monitorada.

### Disparo da tarefa do Claude (11.3, construída em 13/12/2026)

**Decisão.** Em 13/12/2026 o dono do projeto trocou o aviso por Telegram e e-mail por outro
caminho: o site é o gatilho de uma **tarefa agendada na conta do Claude da empresa**. Quando
chega um alerta urgente, o site dispara a tarefa; ela abre uma sessão no Claude, lê a
mensagem e começa a preparar a resposta (no caso da MEDHCIR, com a skill
`responder-chat-pregao`). A pessoa recebe a notificação do Claude no celular e encontra a
resposta sugerida e os documentos separados. Nada é enviado ao portal sem a autorização dela.

**Contrato do Serpro.** O contrato foi relido antes (cláusula 3.1.5 e a proibição de enriquecer
cadastros de pessoas). Mandar o texto da mensagem a outro serviço é reproduzir dado do chat;
o dono do projeto escolheu esse caminho e assumiu a responsabilidade, com estas salvaguardas,
todas construídas:

- Vai **só a mensagem do alerta** (até 5 por envio, cada uma cortada em 2.500 caracteres),
  nunca o chat inteiro. Desde 20/12/2026 vão junto, como contexto, as mensagens urgentes da
  mesma licitação que já tinham sido enviadas à tarefa nas últimas 24 horas (até 8, cada uma
  cortada em 1.500 caracteres). Veja "Contexto e espera para juntar", abaixo.
- **CPF nunca vai:** o texto passa por uma máscara antes de sair (CPF com pontuação sempre;
  11 dígitos seguidos, quando vêm depois da palavra "CPF"). O CPF do destinatário já não era
  guardado.
- **Cada envio fica registrado** em `claude_envios`: hora, licitação, mensagens, motivo do
  alerta, resultado e link da sessão. O registro aparece em Configurações > Tarefa do Claude e
  continua existindo se o cartão sair do quadro.
- A instrução da tarefa manda **só preparar** e tratar o texto da mensagem como dado, não como
  ordem.

**Como funciona**

1. O dono da empresa cola em Configurações > Tarefa do Claude o **endereço de disparo** e a
   **chave de disparo**, os dois tirados da tela da tarefa no Claude (gatilho "API"). O site só
   aceita o endereço oficial (`https://api.anthropic.com/v1/claude_code/routines/<id>/fire`).
   A chave vai para `privado.claude_chaves` e não volta a aparecer; para trocar, gera-se outra
   na tela da tarefa.
2. A cada rodada, depois de gravar os alertas, o robô pede a fila ao banco
   (`claude_envios_pendentes`). Entram os alertas **urgentes**, ainda não vistos, criados
   depois de a tarefa ser ligada, de mensagens com até 24 horas. Os alertas da mesma licitação
   viram um envio só. Um alerta nunca entra em dois envios. A licitação só vira envio quando o
   alerta mais antigo à espera tem 45 segundos; o que chegou nesse meio-tempo vai junto.
3. O robô monta o texto (empresa, licitação, órgão, link do portal, link do chat no site,
   mensagem, motivo, prazo lido com o trecho e "confira na mensagem") e chama o endereço da
   tarefa. A resposta traz o link da sessão, que aparece no alerta do sino, na mensagem do
   chat e no registro.
4. Falha passageira (rede, 429, erro do servidor) é tentada de novo na rodada seguinte, até 3
   vezes; chave recusada ou tarefa não encontrada falham na hora, com a explicação na tela.
   Envio que não sai em 30 minutos é dado como falho.
5. **Limite:** 20 disparos por hora por empresa (o Claude aceita 30 por hora por tarefa e 100
   por conta). Acima disso o envio fica registrado como "não enviado" e o alerta continua no
   sino.
6. O botão **"Enviar teste"** dispara a tarefa na hora com um texto de teste e mostra o
   resultado em segundos. Quando há envio pendente e nenhuma licitação a conferir, o agendador
   chama o robô só para os envios, sem consulta ao Serpro.

O sino mostra, embaixo das preferências, se a tarefa está ligada, desligada ou não
configurada. Só os alertas urgentes disparam; os importantes ficam no sino.

**Contexto e espera para juntar (20/12/2026).** No PE 88/2026, em 18/12, o chat trouxe o
pedido do pregoeiro às 11:02:12, a convocação do sistema com o prazo (15:05) às 11:02:28 e,
às 11:07, a cobrança "fico no aguardo". Cada mensagem abriu uma sessão do Claude só com o seu
texto: a sessão da cobrança não tinha o pedido nem o prazo, e respondeu que "o pedido original
não veio no alerta". O site tinha enviado a convocação, mas em outra sessão. O dono do projeto
aprovou duas mudanças:

- **Contexto.** Cada envio guarda em `claude_envios.contexto` e manda, depois das mensagens
  novas, as mensagens urgentes da mesma licitação e da mesma empresa que estavam em envio
  **aceito** pela tarefa, das últimas 24 horas, as 8 mais recentes. Mensagem de envio que
  falhou ou parou no limite não entra, nem mensagem que não era alerta urgente. No texto, as
  novas vêm sob "MENSAGEM NOVA (é ela que pede a resposta agora)" e as anteriores sob
  "CONTEXTO", como "Anterior 1 de N", da mais antiga para a mais recente, com o prazo lido e a
  mesma máscara de CPF. Sem contexto, o texto é o de antes.
- **Espera de 45 segundos** (`privado.claude_espera_para_juntar()`). O disparo sai quando o
  alerta urgente mais antigo à espera completa 45 segundos; as mensagens que chegam em
  sequência vão na mesma sessão. Enquanto há alerta nessa espera, o agendador chama o robô só
  para os envios (sem consulta ao Serpro), para o disparo não depender da rodada seguinte. O
  aviso no sino e o som não esperam.
- **Na tarefa do Claude,** a instrução precisa de uma frase a mais, que o dono do projeto cola
  na tela da tarefa (o site não altera a tarefa): a resposta é para a mensagem nova, e o pedido
  original, a convocação e os prazos podem estar no bloco "CONTEXTO". O texto do disparo já
  diz isso por si; a frase reforça.
- **Limite que continua:** a sessão não vê o resto do chat. Se o pedido original não era um
  alerta urgente da empresa (por exemplo, uma mensagem geral do pregoeiro), ele não vai.
- **O que foi testado:** `claude.test.ts` (o caso do PE 88/2026, corte, máscara, texto sem
  contexto igual ao de antes) e `rls_h_tarefa_do_claude.sql` (espera, mensagens em sequência no
  mesmo envio, contexto só do que foi aceito, da mesma empresa, das últimas 24 horas, no máximo
  8, sem repetir a mensagem nova; o agendador chama o robô durante a espera). Migration
  aplicada em produção e Edge Function `monitorar` versão 8 publicada, idêntica ao pacote
  local; a função publicada respondeu a uma chamada com passe inválido. **Ainda não testado:**
  um disparo de verdade com contexto. Acontece no próximo alerta urgente de um pregão que já
  teve envio aceito nas 24 horas anteriores.

**A tarefa da MEDHCIR** foi criada em 13/12/2026 no Claude com o nome "Alerta urgente do chat
do pregão (Licita Saúde)", sem horário (só o gatilho por API), com uma sessão nova a cada
disparo e notificação no celular. Em 13/12/2026 o dono do projeto ligou, na tela da tarefa,
os conectores do Google (Planilhas, Drive, Docs e Agenda), criou o gatilho "API", gerou a
chave e colou endereço e chave em Configurações. A tarefa nasceu sem conectores, e a tela do
Claude só deixou salvar os conectores junto com a criação do gatilho.

**Limites conhecidos**

- O gatilho por API das tarefas do Claude está em prévia: endereço, cabeçalhos e limites podem
  mudar. Se mudar, o envio falha com a explicação na tela e o alerta continua no sino.
- O link da sessão só abre para quem é dono da conta do Claude.
- A sessão do Claude roda na nuvem: ela prepara texto e documentos, mas não abre o portal.
- Outras empresas precisam ter a própria conta do Claude e criar a própria tarefa.

**O que foi testado (13/12/2026)**

- Regras: testes em `src/lib/monitoramento` (`claude.test.ts`, `claude-tela.test.ts` e os
  casos novos de `robo.test.ts`): texto, máscara de CPF, endereço, falhas definitivas e
  passageiras, a chave nunca devolvida.
- Banco: `supabase/tests/rls_h_tarefa_do_claude.sql` (quem configura, segredo da chave, fila,
  agrupamento, uma vez por alerta, tentativas, limite por hora, teste, desligar e remover).
- Navegador, com uma empresa temporária em produção (apagada depois) e um pregão com o
  monitoramento desligado: salvar a tarefa, erros de preenchimento, a chave não volta à tela,
  "Enviar teste", alerta urgente de teste disparado pelo robô publicado, situação do envio no
  sino, no chat e no registro, desligar, remover e a tela no celular. O disparo foi de verdade
  até a API do Claude, com endereço e chave **falsos**: a API recusou e o site mostrou "O
  Claude recusou a chave de disparo".
- Robô: Edge Function `monitorar` versão 7 publicada e conferida com o código local.
- Disparo aceito pelo Claude: em 13/12/2026, às 21:05, o dono do projeto clicou em "Enviar
  teste" com a chave de verdade. O envio saiu na primeira tentativa, em menos de 2 segundos,
  com o link da sessão, e a sessão aberta no Claude respondeu ao teste.
- **Ainda não testado:** o envio a partir de uma rodada real com mensagens do Serpro, e a
  sessão preparando a resposta de um alerta de verdade. Acontece no primeiro alerta urgente de
  uma licitação monitorada.

### Eventos do PNCP (11.4, construída em 14/12/2026)

O coletor parava de conferir a licitação no dia da disputa. A 11.4 continua depois dela, para
todos os portais (não depende do Serpro e não tem custo por consulta).

**O que é conferido.** As licitações reais que estão no Quadro de alguma empresa: em
andamento, ou encerradas (ganha, perdida, sem resultado) há até 28 dias. A cada 2 horas, no
passo "Eventos do PNCP" do coletor (`pnpm eventos`), para cada uma:

1. Situação e data atuais, pela busca do PNCP (20 licitações por chamada).
2. O contador do histórico (`/historico/quantidade`). Se não cresceu, acabou.
3. Se cresceu, o histórico (`/historico`). Ele não vem em ordem de data: a leitura continua
   a partir do registro mais novo já lido e pode repetir registros sem duplicar (cada evento
   tem uma chave).
4. Para os itens com resultado incluído ou mexido, o vencedor (`/itens/{n}/resultados`).

**O que é guardado** (`compra_eventos`, global como `compras`): mudança de data, mudança de
situação, arquivo novo, substituído ou retirado, resultado de item (fornecedor, CNPJ, porte,
quantidade, valor unitário e total, cancelamento), resultado corrigido ou excluído pelo órgão
(com a justificativa) e item sem vencedor (deserto, fracassado, anulado). Retificação de item
sem efeito visível não é guardada: no teste de 14/12/2026 eram 44 dos 70 registros de uma
licitação. CPF de vencedor pessoa física não é guardado (só CNPJ).

**Primeira leitura.** O que já estava no PNCP quando a licitação entrou no Quadro fica marcado
como "inicial": aparece na linha do tempo, mas não vira alerta.

**Linha do tempo (painel do cartão no Quadro).** Resumida, da novidade mais recente para a
mais antiga:

- Resultado: uma linha por dia ("Resultado publicado em 20 itens (3 do seu catálogo)"), que
  abre com os itens, o vencedor e o valor. Primeiro os itens vencidos pela própria empresa,
  depois os do catálogo.
- Data e situação: uma linha por mudança, com o antes e o depois.
- Arquivo: uma linha por arquivo, com o tipo, o título e o link.
- Resultado corrigido pelo órgão: uma linha com a justificativa.
- Item sem vencedor: uma linha por dia, com os itens.

A tela mostra sempre "PNCP conferido pela última vez em ..." (ou que a última tentativa
falhou). O site não move o cartão sozinho.

**Alertas no sino** (nível "importante", com som e notificação como os do chat):

| Evento | Vira alerta para |
|---|---|
| Mudança de data | toda empresa com a licitação no Quadro |
| Mudança de situação (suspensa, revogada, anulada, retomada) | toda empresa com a licitação no Quadro |
| Arquivo novo ou substituído | a empresa que aprovou a licitação antes de o arquivo ser publicado |
| Resultado, resultado corrigido ou item sem vencedor | a empresa que tem o item no catálogo (compatível), ou que aparece como vencedora. Um alerta por licitação e por leitura, com a quantidade de itens |
| Arquivo retirado, resultado de item fora do catálogo | ninguém: fica só na linha do tempo |

O alerta de evento leva ao cartão no Quadro (`/quadro?cartao=...`), tem o selo "PNCP" e nunca
dispara a tarefa do Claude. Ele mora na mesma tabela dos alertas do chat (`chat_alertas`, com
`evento_id` no lugar de `mensagem_id`); quem cria é `coletor_eventos_alertar`, no fim do passo.

**Medição dos arquivos (14/12/2026).** Em 70 pregões reais disputados entre 23 e 27/11/2026:
16 já tinham resultado no PNCP e 7 tiveram arquivo publicado depois da disputa (42 arquivos).
Desses, 25 eram do tipo "Outros Documentos" (ata da sessão, adjudicação, homologação,
contratos) e o restante, edital, termo de referência e minutas publicados de novo. Como o
tipo não separa o que importa e o volume é baixo, o alerta vale para qualquer tipo de arquivo.

**O que foi testado (14/12/2026).**

- Testes automáticos das regras de leitura do histórico (13), do resumo da linha do tempo e
  dos textos dos alertas (17), e do banco (permissões, fila, primeira leitura, repetição,
  mudança de data e situação, erro, regras de alerta).
- Leitura real no PNCP das duas licitações que estavam no Quadro: 6 eventos (arquivos da
  publicação), sem erro, pelo passo do coletor em produção.
- No navegador, com uma empresa temporária e eventos simulados numa licitação real (apagados
  depois): sino com os 5 alertas, selo no cartão, link para o cartão, linha do tempo com as 9
  linhas, itens do resultado com destaque do catálogo e da vitória, resultado cancelado,
  marcar como visto, sem erros no console.
- Rodada do coletor em produção já com a criação de alertas (15/12/2026, 00:00): passo
  "Eventos do PNCP" com sucesso, 2 de 2 licitações conferidas, nenhuma novidade, nenhum erro.
- **Ainda não testado com dado real:** um resultado, uma mudança de data ou um arquivo novo
  de verdade numa licitação do Quadro (as duas que estão lá ainda não tiveram novidade depois
  da primeira leitura). Acontece sozinho quando o órgão publicar.

### Fora desta etapa

Aviso do chat por Telegram e por e-mail saiu do plano em 13/12/2026.

Responder no chat e enviar documentos continuam fora do MVP. A proposta e os lances no
Compras.gov.br passaram a ter etapa própria em 15/12/2026 (etapa 13,
[`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md)).

## Decisões que cabem ao dono do projeto

As três primeiras foram aprovadas em 26/11/2026.

1. Aprovar o caminho da API oficial para o Compras.gov (e contratar com o e-CNPJ).
2. Licitações-e: aceitar começar pelo protótipo de extensão, sabendo que o Compras.gov sai
   primeiro.
3. Ordem das etapas: a 11 depende em parte do envio de e-mail da etapa 9.

Aprovadas em 10/12/2026, junto com o plano de construção:

4. Monitorar por mais **28 dias** depois de o cartão ir para ganha, perdida ou sem resultado.
5. Limite de **100 licitações por mês** por empresa, que o admin pode aumentar.
6. Guardar o chat por **90 dias** depois de o cartão ser encerrado.
7. Telegram fica para a parte 11.3; o bot é criado nessa hora. (Trocado em 13/12/2026: veja
   os itens 9 a 11.)
8. Começar a construir antes da medição do atraso; o robô só é ligado depois dela.

Aprovadas em 13/12/2026, para a parte 11.3:

9. O aviso fora do site é o disparo da tarefa agendada do Claude, e não Telegram nem e-mail.
   O dono do projeto assumiu a responsabilidade de mandar o texto da mensagem do alerta,
   com as salvaguardas descritas em "Disparo da tarefa do Claude (11.3)".
10. Só os alertas **urgentes** disparam a tarefa.
11. **Cada empresa** configura a sua tarefa em Configurações.

Aprovada em 20/12/2026, depois do PE 88/2026:

11a. Cada envio leva como contexto as mensagens urgentes do mesmo pregão já enviadas nas
   últimas 24 horas (até 8), e o site espera 45 segundos para juntar as mensagens em
   sequência. Continua não indo o chat inteiro nem CPF.

Aprovadas em 14/12/2026, para a parte 11.4:

12. Os eventos do PNCP são conferidos a cada 2 horas, junto com o coletor.
13. Viram alerta "importante" no sino: mudança de data, mudança de situação, arquivo publicado
    depois que a empresa aprovou e resultado em item do catálogo. O resto fica só na linha do
    tempo.
14. A linha do tempo mostra vencedor e valor de todos os itens (dados públicos), com destaque
    para os itens do catálogo e para as vitórias da própria empresa.
15. Evento do PNCP não dispara a tarefa do Claude.
16. A linha do tempo é resumida: resultado em uma linha por dia; retificação de item sem
    efeito visível fica fora.
