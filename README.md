# Licita Saúde (nome provisório)

SaaS de prospecção e triagem de licitações do PNCP para distribuidores da área da saúde.
Triagem 100% sem IA neste MVP: regras, palavras-chave, medidas e similaridade de texto.

- Especificação: [`docs/ESPECIFICACAO.md`](docs/ESPECIFICACAO.md)
- Arquitetura, plano em etapas e decisões aprovadas: [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md)

## Situação

| Etapa | Conteúdo | Situação |
|---|---|---|
| 1 | Base: projeto, banco com RLS, login, menu, seed, páginas LGPD | Pronta |
| 2 | Onboarding, Configurações, usuários, admin de segmentos | Pronta |
| 3 | Catálogo e importação de Excel/CSV | Pronta |
| 4 | Coletor do PNCP | Pronta |
| 5 | Triagem e Oportunidades | Pronta |
| 6 | Busca | Pronta |
| 7 | Dashboard | Pronta |
| 8 | Integrações Google Agenda e Drive | Pronta |
| 9 | E-mail diário, convite por e-mail, excluir conta, testes de RLS completos | Pronta |
| 10 | Leitura do edital para os alertas de amostra, comodato e visita técnica | Pronta |
| 11 | Monitoramento das licitações (chat do pregão, convocações, resultado) | Partes 11.1 (chat do Compras.gov na tela: seção no cartão do Quadro, tela Monitoramento e Admin), 11.2 (alertas sem IA: sino com som e notificação, selo no cartão, prazo lido da mensagem, palavras-chave), 11.3 (o alerta urgente dispara a tarefa agendada do Claude da empresa) e 11.4 (eventos do PNCP na linha do tempo do cartão, com alerta no sino, para todos os portais) construídas. As chaves do Serpro já estão no Supabase e a medição de 11/12/2026 deu atraso máximo de 15 segundos; o robô está ligado desde 11/12/2026 (liga e desliga em Admin > Monitoramento): [`docs/MONITORAMENTO.md`](docs/MONITORAMENTO.md) |
| 12 | Quadro (Kanban) das licitações aprovadas | Pronta: quadro, painel do cartão com dados da ata e editor de colunas e status em Configurações |
| 13 | Proposta e disputa no Compras.gov.br, por extensão do navegador | Plano aprovado em 15/12/2026 ([`docs/PROPOSTA-E-DISPUTA.md`](docs/PROPOSTA-E-DISPUTA.md)). Parte 13.1 pronta: a proposta é preparada e conferida no site (nada vai ao portal). A validação 13.0 leu as telas de proposta e os textos oficiais em 16/12/2026 ([`docs/COMPRASGOV-TELAS.md`](docs/COMPRASGOV-TELAS.md)) e concluiu que o portal não tem robô oficial de lances (sem campo de valor final mínimo nem lance automático): os lances são da pessoa, e lance automático só por robô próprio, com plano próprio. Parte 13.2 (extensão: ligar e mostrar) aprovada em 16/12/2026 e construída: em Configurações, baixar a extensão, o código de ligação, a lista de navegadores ligados e o padrão das declarações da proposta; e a extensão (versão 0.2.0), que reconhece o pregão aberto, mostra a proposta e confere item a item com a tela do portal, só lendo; testada num pregão real em 16/12/2026. Parte 13.3 aprovada em 16/12/2026: a extensão cadastra e salva os itens no portal quando a proposta está marcada como pronta (entrega 1, versão 0.3.0; falta o teste num pregão real) e avisa o site do que cadastrou, que mostra "x de y itens no portal", quem e quando (entrega 3, versão 0.4.0, de 20/12/2026); e marca o Termo de Aceitação e as declarações de desempate pelo padrão de Configurações e passa as páginas da lista sozinha (entrega 2, versão 0.5.0, de 21/12/2026). Nada da 13.3 foi visto ainda num pregão real. Parte 13.4 aprovada e construída em 22/12/2026 (versão 0.6.0): na sala de disputa, a extensão só lê e mostra no painel a situação de cada item da proposta, o melhor valor, o seu valor, se está ganhando ou perdendo e o piso ao lado, com aviso sonoro opcional; nada da disputa vai para o site. Em 23/12/2026 a extensão foi usada num pregão real: a disputa bateu com o portal; no cadastro, a pessoa teve de abrir cada item à mão, e a versão 0.6.1 corrige o clique de abrir (falta novo teste) |
| 14 | Nota do segmento em 3 camadas (objeto, nomes dos itens, edital) | **A nota saiu do site em 29/12/2026:** achou uma palavra-chave ou um nome de produto do segmento, a licitação aparece em Oportunidades, sem pontos nem corte. Da etapa ficaram a regra de produtos do segmento (Admin > Segmentos), a busca pelos nomes-padrão e o dicionário que liga o catálogo ao nome-padrão. O estudo e a bancada de medição continuam em [`docs/BUSCA-POR-SEGMENTO.md`](docs/BUSCA-POR-SEGMENTO.md). O refino da busca é a próxima etapa e depende de autorização |

## Stack

- Next.js 16 (App Router, Cache Components) + TypeScript + Tailwind 4 + shadcn/ui
- Supabase: Postgres com Row Level Security, Auth e Storage
- Vercel (app) e GitHub Actions (coletor, a partir da etapa 4)

## Rodar local

Pré-requisitos: Node 22+ e pnpm 10+.

```bash
pnpm install
```

```bash
cp .env.example .env.local
```

Preencha `.env.local` com a URL e a chave *publishable* do projeto Supabase
(Project Settings > API). Depois:

```bash
pnpm dev
```

O app abre em http://localhost:3000.

### Variáveis de ambiente

| Variável | Obrigatória | Para que serve |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | sim | Endereço do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | sim | Chave pública do Supabase (a segurança vem do RLS) |
| `NEXT_PUBLIC_SITE_URL` | não | Endereço público do app nos links de e-mail; em branco usa o da requisição |
| `GOOGLE_CLIENT_ID` | para a integração | ID do cliente OAuth do Google (veja a seção Integrações) |
| `GOOGLE_CLIENT_SECRET` | para a integração | Chave secreta do cliente OAuth. Segredo: só no servidor (Vercel) e no GitHub Actions |
| `RESEND_API_KEY` | para os e-mails | Chave da API do Resend (veja a seção E-mails). Segredo: só no servidor (Vercel) e no GitHub Actions |
| `EMAIL_REMETENTE` | não | Remetente dos e-mails, de um domínio verificado no Resend: `Nome <avisos@seu-dominio.com.br>` |
| `SITE_URL` | só no agendador | Endereço público do app nos links do e-mail diário e dos eventos da agenda |
| `SERPRO_CONSUMER_KEY` e `SERPRO_CONSUMER_SECRET` | para o monitoramento | Chaves do Integra Compras (Área do Cliente do Serpro > Chaves de Acesso). Segredo: nos segredos das Edge Functions do Supabase (robô do chat) e do GitHub Actions (ferramenta de medição). Nunca na Vercel |

Nenhum segredo vai para o git: `.env*` está no `.gitignore`, exceto `.env.example`.
A chave `service_role` do Supabase nunca é usada no app web; ela só entra no coletor (etapa 4),
como segredo do GitHub Actions.

### Comandos

| Comando | O que faz |
|---|---|
| `pnpm dev` | Servidor de desenvolvimento |
| `pnpm build` / `pnpm start` | Build e servidor de produção. O build também empacota a extensão do navegador |
| `pnpm extensao:empacotar` | Gera o arquivo da extensão que o site oferece para baixar (`public/extensao/licita-saude-extensao.zip`); use antes do `pnpm dev` para testar o download |
| `pnpm lint` / `pnpm typecheck` | ESLint e checagem de tipos |
| `pnpm test` | Testes unitários (Vitest) |
| `pnpm test:db` | Aplica migrations e seed num Postgres local descartável e testa as regras de RLS |
| `pnpm coletor` | Roda uma rodada do coletor do PNCP (veja a seção Coletor) |
| `pnpm triagem` | Compara as licitações com o catálogo de cada organização (veja a seção Triagem) |
| `pnpm editais` | Lê o edital das licitações abertas e guarda os alertas e os trechos (veja Leitura do edital) |
| `pnpm publicadores` | Busca no PNCP quem publicou as licitações sem link do portal da disputa (veja a seção Busca) |
| `pnpm eventos` | Confere no PNCP as licitações que estão no Quadro (data, situação, arquivos, resultado dos itens) e cria os alertas (veja Monitoramento) |
| `pnpm nota:teste` | Mostra a nota em 3 camadas (objeto, nomes dos itens, edital) de 20 pregões reais de urologia, com a regra do arquivo `config/busca_urologia.json`. Só medição: o site não usa mais a nota desde 29/12/2026: [`docs/BUSCA-POR-SEGMENTO.md`](docs/BUSCA-POR-SEGMENTO.md) |
| `pnpm nota:amostra` | Calcula a mesma nota em editais abertos do PNCP e lista os de nota mais alta, para ajustar `config/busca_urologia.json`. Só consulta o PNCP |
| `pnpm nota:referencia` | Baixa de novo os 20 pregões de referência do teste da nota |
| `pnpm integracoes` | Sincroniza Google Agenda e Drive de cada organização (veja a seção Integrações) |
| `pnpm email-diario` | Envia o e-mail diário das empresas que estão na hora (veja a seção E-mails) |
| `pnpm validar-serpro` | Confere as chaves do Integra Compras e mede o atraso do chat do Compras.gov (validação da etapa 11; veja `docs/MONITORAMENTO.md`) |

`pnpm test:db` precisa de um Postgres 15+ local com as extensões `pg_trgm` e `unaccent`
e de um usuário com permissão para criar bancos. Ele usa
[`supabase/tests/shim_supabase.sql`](supabase/tests/shim_supabase.sql) para imitar os papéis
e o `auth.uid()` do Supabase.

## Banco de dados

- Migrations em [`supabase/migrations`](supabase/migrations), na ordem do nome do arquivo.
- [`supabase/seed.sql`](supabase/seed.sql): 9 licitações **fictícias** (marcadas `exemplo = true`)
  para testar sem esperar o coletor. Pode ser aplicado mais de uma vez sem duplicar.
- Tipos TypeScript em [`src/lib/supabase/tipos.ts`](src/lib/supabase/tipos.ts): gere de novo
  depois de cada migration e passe o resultado por `node scripts/juntar-tipos.mjs`, que mantém
  o formato do arquivo.

Aplicar num projeto Supabase novo: rode cada migration e depois o seed no SQL Editor do
Supabase, ou use a CLI:

```bash
supabase link --project-ref SEU_PROJECT_REF
```

```bash
supabase db push
```

As licitações de exemplo deixam de aparecer para os clientes assim que o coletor grava a
primeira licitação real. Para apagá-las do banco:

```sql
delete from public.compras where exemplo;
delete from public.orgaos where cnpj like '99%';
```

### Tornar um usuário ADMIN da plataforma

Depois que o usuário se cadastrar no app, rode no SQL Editor do Supabase:

```sql
insert into public.admins_plataforma (user_id)
select id from auth.users where email = 'seu-email@exemplo.com';
```

O item "Admin" aparece no menu desse usuário no próximo carregamento.

### Regras de acesso (RLS)

Dados globais:

| Tabela | Visitante | Usuário logado | Admin da plataforma | Coletor (service role) |
|---|---|---|---|---|
| `segmentos` | nada | lê | lê e edita | tudo |
| `orgaos`, `compra_itens`, `compra_arquivos`, `compra_editais` | nada | lê | lê | tudo |
| `compras` | nada | lê só as da área da saúde | lê todas | tudo |
| `compra_item_segmentos`, `compra_alteracoes` | nada | lê | lê | tudo |
| `coletor_rodadas`, `coletor_erros` | nada | nada | lê | tudo |
| `admins_plataforma` | nada | vê só a própria linha | vê só a própria linha | tudo |

Dados por organização (um usuário só enxerga a própria organização):

| Tabela | Membro | Responsável (dono) | Admin da plataforma |
|---|---|---|---|
| `organizacoes` | lê | lê e altera (menos o `plano`) | lê todas |
| `membros` | lê; altera só a própria preferência de e-mail | idem, e remove outros membros | lê todos |
| `convites` | nada | lê, cria e cancela | nada |
| `organizacao_segmentos` | lê | lê e altera | lê todos |
| `produtos`, `organizacao_exclusoes` | lê e altera | lê e altera | nada |
| `produto_arquivos` | lê, inclui e exclui | lê, inclui e exclui | nada |
| `importacoes` | lê e registra | lê e registra | nada |
| `oportunidades`, `oportunidade_itens` (e as views `oportunidades_lista` e `oportunidades_aprovadas`) | lê | lê | nada |
| `buscas_salvas` | lê, salva e exclui | lê, salva e exclui | nada |
| `integracoes` | lê e registra o estado do uso | conecta, configura e desconecta (por função) | nada |
| `integracao_vinculos` | lê e grava | lê e grava | nada |
| `quadro_etapas`, `quadro_status` (e as views `quadro_cartoes` e `quadro_status_uso`) | lê | lê; cria, altera, reordena e apaga por função | nada |
| `propostas`, `proposta_itens` (e a view `propostas_resumo`) | lê; prepara e altera por função | idem, e define o padrão para completar o grupo | nada |
| `email_envios` | lê | lê | nada |
| Storage `produtos` (arquivos) | só a pasta da própria organização | idem | nada |

Criação de organização e aceite de convite passam por funções do banco
(`criar_organizacao`, `aceitar_convite`), que conferem o usuário logado. Ninguém insere
direto nessas tabelas.

As oportunidades também só mudam por função do banco: `triagem_gravar` (o resultado da
triagem, chamado pelo coletor ou por um membro da organização) e `decidir_oportunidade`
(aprovar, descartar, reabrir, ganha/perdida). Um membro só tria e decide na própria organização.

O quadro das licitações aprovadas segue a mesma ideia: mover um cartão é a função
`quadro_mover`, e editar o cartão (próxima ação, prazo, responsável) é a função
`quadro_atualizar_cartao`, as duas para qualquer membro da empresa. A tela lê a view
`quadro_cartoes`, que respeita a RLS das tabelas de origem. O banco garante que não existe cartão "sem
etapa": toda oportunidade aprovada tem um status, todo status tem uma coluna, e nenhum dos
dois pode ser apagado enquanto estiver em uso (decisão 112 em `docs/ARQUITETURA.md`).

As colunas e os status só mudam pelas funções do editor (`quadro_salvar_etapa`,
`quadro_ordenar_etapas`, `quadro_excluir_etapa`, `quadro_salvar_status`,
`quadro_ordenar_status`, `quadro_excluir_status`), que só o responsável pela empresa pode
chamar. Elas mantêm um status inicial, um de ganha e um de perdida, e pedem um destino para
apagar o que tem licitações (decisões 124 a 129).

A proposta de uma licitação aprovada também só muda por função (`proposta_preparar`,
`proposta_salvar_item`, `proposta_adicionar_itens`, `proposta_remover_item`,
`proposta_atualizar_pelo_edital` e `proposta_marcar`), para qualquer membro da empresa.
Marcada como pronta, ela fica travada até alguém reabrir.

A exclusão da conta também é uma função do banco (`excluir_conta`), que só age sobre quem está
logado. O registro dos e-mails (`email_envios`) só é gravado pelo agendador.

Além dos testes de cada tabela, [`supabase/tests/rls_z_cobertura.sql`](supabase/tests/rls_z_cobertura.sql)
confere a estrutura inteira, para uma tabela nova não entrar sem proteção: toda tabela tem RLS
ligado e pelo menos uma regra, o visitante não tem permissão em nenhuma tabela nem executa
nenhuma função, as views respeitam as regras de quem consulta, as funções com privilégio fixam
o `search_path` e toda regra de tabela com `org_id` confere o usuário.

## Organizações e usuários

- No primeiro acesso o usuário passa pelo onboarding: empresa, estados, segmentos e tabela de
  preços (a importação da tabela chega na etapa 3). Quem cria a organização é o responsável.
- Neste MVP cada usuário pertence a uma única organização, e cada CNPJ a uma única
  organização. O CNPJ é validado pelos dígitos verificadores, inclusive no formato
  alfanumérico.
- **Convites:** em Configurações > Usuários, o responsável informa o e-mail da pessoa. O app
  envia o convite por e-mail (seção E-mails) e também mostra o link de cadastro, para copiar
  se o e-mail não chegar ou se o envio não estiver configurado. Quem entrar com aquele
  e-mail, já confirmado, vê o convite e aceita. Convites valem 14 dias.
- Só o responsável altera dados da empresa, estados, segmentos e usuários. Os membros
  consultam.

## Catálogo e tabela de preços

Menu **Catálogo**, disponível para qualquer usuário da empresa:

- **Produtos:** lista com busca (ID, referência, produto, marca), inclusão, edição e exclusão.
  Obrigatórios: ID, referência, produto, preço proposta e lance mínimo. Opcionais: segmento,
  palavras-chave/sinônimos, medidas, marca, fabricante e registro ANVISA.
- **Importar tabela:** aceita `.xlsx` e `.csv` (separado por ponto e vírgula ou vírgula, em
  UTF-8 ou no padrão do Excel brasileiro). Há modelos para download nos dois formatos.
  - A planilha é lida no navegador e mostrada numa prévia linha a linha antes de gravar.
  - Colunas são reconhecidas pelo título, em qualquer ordem, sem ligar para acentos; colunas
    desconhecidas são ignoradas e avisadas.
  - Preços aceitam vírgula ou ponto (`1.234,56`, `1234.56`, `R$ 98,5`).
  - **Erros** (a linha não entra): campo obrigatório vazio, preço que não é número, ID
    repetido na planilha (nenhuma das linhas repetidas entra).
  - **Avisos** (a linha entra): lance mínimo maior que o preço, preço zero, segmento não
    reconhecido, número ambíguo como `1.234`.
  - **Atualizar pelo ID** inclui os novos e atualiza os existentes. **Substituir tudo** também
    exclui o que não está na planilha, depois de uma confirmação com a quantidade.
  - Ao final, relatório do que foi incluído, alterado, ficou sem mudança, foi excluído e deu
    erro, com download da lista de linhas com problema. As últimas importações ficam na tela.
  - Limites: 5.000 produtos e 10 MB por arquivo. A gravação é uma transação só: ou entra
    tudo o que é válido, ou nada.
- **Arquivos por produto:** PDF, PNG ou JPG de até 20 MB (catálogo técnico, registro ANVISA,
  outro). O arquivo vai direto do navegador para o Supabase Storage (bucket privado
  `produtos`, pasta `{organização}/{produto}/`), e o download usa um link temporário de 60
  segundos. Excluir o produto apaga os arquivos dele.
- **Exclusões:** termos que a empresa não fornece (um por linha). Serão usados na triagem
  (etapa 5): item de licitação com o termo não casa com o catálogo.

O bucket `produtos` e as regras de acesso dele são criados pela migration do catálogo.
Bibliotecas de planilha: `read-excel-file`, `write-excel-file` e `papaparse` (em vez do
pacote `xlsx` do npm, que está parado numa versão com vulnerabilidades conhecidas).

## Coletor do PNCP

O coletor é um script Node/TypeScript ([`coletor/`](coletor)) que roda a cada 2 horas pelo
GitHub Actions ([`.github/workflows/coletor.yml`](.github/workflows/coletor.yml)). Ele é
global: coleta uma vez e todos os clientes enxergam.

### O que cada rodada faz

1. **Descobre editais** pela busca do PNCP, com as palavras-chave de todos os segmentos
   ativos (cada termo entre aspas), só Pregão Eletrônico e Dispensa, só "recebendo proposta".
   Ficam os que têm disputa de hoje até hoje + 30 dias.
2. **Baixa os itens** de cada edital novo e compara cada item com os segmentos (palavras-chave,
   sinônimos e exclusões). Só entra para os clientes o edital com **pelo menos um item da
   saúde**; os demais ficam marcados como descartados, sem itens, apenas para não serem
   baixados de novo. Dos que entram, baixa também a lista de arquivos.
   Nos segmentos com **regra de produtos** (hoje, Urologia), a busca inclui também os
   nomes-padrão e os nomes comerciais da regra, o item entra no segmento quando é de um
   nome de produto dela (por exemplo, "Endoprótese luminal" com "duplo J" no descritivo, sem
   nenhuma palavra-chave) e o edital é mantido quando o objeto cita um termo forte do
   segmento ("urologia") e há ao menos um item de material.
3. **Atualiza o que já conhece:** situação e data mudam? Grava o histórico em
   `compra_alteracoes` (adiada, suspensa, revogada). Editais que sumiram da busca de
   "recebendo proposta" são conferidos pelo **número de controle**, na mesma busca, 20 por
   chamada: ela devolve a licitação em qualquer situação. O que a busca não conhece vai ao
   endpoint de detalhe; se ele responder que a contratação foi excluída (410), a licitação
   fica marcada como **"Excluída do PNCP"** e não é mais conferida.
4. **Registra a rodada** em `coletor_rodadas` e cada falha em `coletor_erros`. O painel
   Admin > Rodadas do coletor mostra tudo.

Depois da coleta, o mesmo agendamento roda os outros passos: triagem, leitura dos editais,
"Quem publicou", **eventos do PNCP** (`pnpm eventos`: confere as licitações que estão no
Quadro de alguma empresa, também depois da disputa, e cria os alertas do sino; até 12 minutos
por rodada) e integrações.

Cuidados com o PNCP, que cai com frequência:

- Pausa de 300 ms entre chamadas, tempo limite de 30 s, no máximo 4 em paralelo (2 na
  busca).
- **Conexão derrubada:** em noites ruins a busca do PNCP corta cerca de 2 em cada 3
  conexões, ao acaso e em menos de meio segundo. Como a falha é rápida, o coletor insiste
  até 10 vezes com espera curta (de 0,5 s a 4 s).
- **Falhas lentas** (tempo esgotado, 429, 5xx): até 4 tentativas, com espera crescente a
  partir de 1,5 s. As duas contagens são separadas: quedas de conexão não gastam as
  tentativas das falhas lentas.
- Termos que ainda assim falham na busca ganham uma segunda passada no fim, um por vez.
- **Limite de requisições da API de consulta** (detalhe e plano B): ela responde 429 a quem
  chama muito, e a partir do GitHub Actions recusava quase tudo. Por isso tem fila própria
  (1,2 s entre chamadas), espera longa depois de um 429 (5 s, 10 s, 20 s) e, depois de três
  recusas seguidas, a rodada para de chamar o detalhe e avisa no resumo.
- **Plano B:** se a busca estiver fora do ar, lista todas as contratações com proposta aberta
  (`/api/consulta/v1/contratacoes/proposta`) e filtra pelo objeto. É mais pesado e menos
  preciso (não enxerga os itens antes de baixar), por isso só entra quando a busca falha.
- **Itens fora do ar:** depois de 5 falhas seguidas o coletor para de insistir, guarda os
  editais como pendentes (invisíveis para os clientes) e tenta de novo na rodada seguinte.
- Sem duplicar: a chave é o Controle PNCP (`{cnpj}-1-{sequencial com 6 dígitos}/{ano}`), e a
  gravação de cada edital é uma transação (`coletor_gravar_compra`).
- Limites por rodada: 1.500 editais com itens baixados e 45 minutos. O que sobrar fica para
  a seguinte, começando pelas disputas mais próximas.
- A busca pode usar no máximo 60% do tempo da rodada (27 minutos). Se o PNCP estiver lento e
  o tempo acabar, o coletor segue para os itens com o que já achou e avisa quantos termos
  ficaram para a rodada seguinte. A lista de termos começa de um ponto diferente a cada
  rodada, para que os termos cortados não sejam sempre os mesmos.
- O painel mostra o andamento dentro da busca ("buscando termos no PNCP: 125 de 294").

Uma rodada **parcial** (parte das chamadas falhou) não é falha: o que faltou entra na
próxima. Só termina como **erro** quando não consegue consultar o PNCP de jeito nenhum.

### Retenção: itens antigos são apagados

Quase todo o espaço do banco é ocupado pelos itens das licitações (cerca de 12 mil por dia).
Para caber no plano gratuito do Supabase (500 MB), ao fim de cada rodada o coletor apaga os
itens das licitações que atendem às duas condições:

- a disputa terminou há mais de **30 dias**;
- nenhuma organização aprovou a licitação (nem a marcou como ganha ou perdida).

O que **não** é apagado: a licitação em si (órgão, objeto, datas, situação, arquivos), as
oportunidades e as decisões de cada cliente, e os itens das licitações aprovadas (o
Dashboard depende deles). Na página de uma licitação limpa, no lugar da lista de itens
aparece um aviso com o link do PNCP. Se a disputa for remarcada para a frente, os itens são
baixados de novo.

Para mudar o prazo, crie a variável `COLETOR_DIAS_DE_RETENCAO` em Settings > Secrets and
variables > Actions > Variables (por exemplo `20`; mínimo `15`; `0` desliga a limpeza). Com 30
dias o banco estabiliza perto de 350 MB e depois cresce devagar (uns 20 MB por mês, dos
cabeçalhos das licitações): o plano gratuito deve durar de 6 a 8 meses. Com 90 dias não
caberia (cerca de 785 MB). A conta está na decisão 67 de `docs/ARQUITETURA.md`.

### Configurar o agendamento (uma vez)

No GitHub, em Settings > Secrets and variables > Actions do repositório:

1. Aba **Secrets** > New repository secret: `SUPABASE_SERVICE_ROLE_KEY`, com a chave
   `service_role` (ou "secret key") do Supabase, em Project Settings > API Keys. Essa chave
   ignora o RLS: nunca a coloque no código, no `.env.example` nem na Vercel.
2. Aba **Variables** > New repository variable: `SUPABASE_URL`, com
   `https://SEU-PROJETO.supabase.co`.

Depois, em Actions > Coletor do PNCP > Run workflow, dispare a primeira rodada. Para um teste
rápido, preencha "termos" com 5. Marque "Pular a coleta" para só refazer a triagem das
organizações, sem consultar o PNCP.

Atenção: em repositório público, o GitHub desativa workflows agendados após 60 dias sem
atividade no repositório. Basta reativar em Actions.

### Rodar na sua máquina

```bash
SUPABASE_URL=https://SEU-PROJETO.supabase.co SUPABASE_SERVICE_ROLE_KEY=... pnpm coletor --manual --termos 5
```

Opções: `--fonte busca|plano_b`, `--termos N` (só os N primeiros termos) e
`--simular segmentos.json` (não grava nada; lê os segmentos de um arquivo JSON). Ajustes por
variável de ambiente: `COLETOR_PAUSA_MS`, `COLETOR_PARALELAS`, `COLETOR_PARALELAS_BUSCA`,
`COLETOR_MAX_COMPRAS`, `COLETOR_MINUTOS` e `COLETOR_DIAS_DE_RETENCAO`.

### Quando um segmento é editado

Cada edital guarda com qual regra foi classificado (os termos de todos os segmentos mais a
versão do casamento de texto). Se você editar um segmento em Admin > Segmentos, a rodada
seguinte percebe a diferença e reclassifica os editais abertos, inclusive o que tinha sido
descartado. Vale também para o edital que nenhum termo acha mais (por exemplo, quando uma
palavra-chave é retirada do segmento): ele é reclassificado na conferência por número de
controle.

A reclassificação é leve: para os editais da saúde, o coletor usa os itens que já estão
guardados no banco (não baixa do PNCP e não regrava os itens) e grava só as marcas de
segmento que mudaram. A triagem das empresas é refeita só para os editais em que algo
mudou. O coletor ainda baixa os itens do PNCP quando: o edital tinha sido descartado (os
itens dele não ficam guardados), o edital sairia da saúde, os itens foram apagados pela
retenção ou algum item guardado é de antes de existir o campo "material ou serviço". Esses
casos seguem o limite de 1.500 por rodada; até lá vale a classificação anterior.

### Regra de produtos de um segmento

Em Admin > Segmentos, o campo "Regra de produtos (avançado)" aceita um JSON no formato de
[`config/busca_urologia.json`](config/busca_urologia.json). Quatro segmentos têm regra:
Urologia, Laparoscopia, Cirurgia Geral e Histeroscopia (os arquivos `config/busca_*.json` são a
carga inicial de cada uma; depois disso vale o que está no Admin). Nesses segmentos, item de
serviço não conta. Num nome de produto, `"buscar": false` tira o nome da busca do PNCP: use nos
nomes genéricos ("Capa uso médico", "Cânula instrumental"), que só são do segmento quando o
descritivo confirma e, buscados, gastariam o tempo da rodada com licitações de outra área. **Desde 29/12/2026 o site não
tem nota nem linha de corte.** Da regra valem os termos fortes do objeto (`objeto_forte`) e
os nomes-padrão dos itens (`pdm`: o que confirma, o que exclui e os nomes comerciais). Os
pesos, as faixas, os termos médios do objeto e os termos de edital continuam aceitos no
arquivo, mas não são usados. O formulário confere o JSON enquanto você edita e não salva
regra com erro. Deixar o campo vazio tira a regra: o segmento volta a valer só pelas
palavras-chave.

Para as empresas que escolheram o segmento, a licitação sem item do catálogo vira
oportunidade quando:

- um item cita uma palavra-chave do segmento (vale para qualquer segmento, com ou sem regra);
- um item é de um nome de produto da regra (nome-padrão confirmado ou nome comercial);
- o objeto cita um termo forte da regra e há ao menos um item de material.

Com a regra, ainda:

- item de serviço não conta para o segmento (consulta, teleconsulta, sobreaviso);
- o produto do catálogo cujo nome traz um nome comercial da regra casa com o item que o
  edital chama pelo nome-padrão (no máximo "verificar" quando a medida não confirma).

Salvar uma mudança na regra faz o coletor reclassificar os editais (como na edição das
palavras-chave) e refaz a triagem das empresas do segmento. O arquivo em `config/` foi a
carga inicial e serve à bancada de medição (`pnpm nota:teste`, `pnpm nota:amostra`), que
ainda calcula a nota em 3 camadas para estudo: mudar o arquivo não muda o site.

Para saber se falta vocabulário, veja em Admin > Rodadas do coletor quantos editais foram
descartados. Na primeira rodada real, 22 de 78 descartados eram da saúde e usavam nomes que
nenhum segmento conhecia; eles entraram como sinônimos na migration
`segmentos_vocabulario`. Odontologia não faz parte dos segmentos e é descartada.

### Casamento de texto (sem IA)

O mesmo código ([`src/lib/texto`](src/lib/texto)) serve ao coletor e à triagem:
minúsculas, sem acento, sem pontuação, sem preposições, no singular e sem a vogal final
(para "endoscópio" e "endoscopia" ou "cirúrgico" e "cirúrgica" contarem como iguais).

- Na **descrição de um item**, um termo casa quando todas as palavras dele aparecem
  inteiras, em qualquer posição. Muitos órgãos descrevem no formato do catálogo federal
  ("SERINGA - ADICIONAL: GRADUADA; ...; ESTERILIDADE: ESTÉRIL, DESCARTÁVEL"), com as
  palavras longe umas das outras.
- Em **textos longos** (o objeto, no plano B), as palavras precisam estar próximas, para não
  juntar pedaços de assuntos diferentes.
- Sempre palavras inteiras: "uti" não casa com "utilizado".

## Triagem e Oportunidades

A triagem compara **cada item** das licitações dos estados da empresa com o catálogo dela,
sem IA. O código fica em [`src/lib/triagem`](src/lib/triagem) e é o mesmo no coletor, no app
e nos testes.

### O que vira oportunidade

Uma licitação da área da saúde, com disputa futura, nos estados da empresa, que tenha:

1. **item compatível com o catálogo** (aparece primeiro);
2. ou **item a verificar** (casou em parte, ou a medida é diferente);
3. ou só **item de um segmento de interesse** da empresa.

Quem marcou só "Urologia" não vê licitação de seringas, a não ser que algum item dela case
com um produto do catálogo.

### Como um item casa com um produto

- **Do nome do produto** saem as palavras que o definem. Marca, fabricante, registro e frases
  de embalagem ("DESCARTÁVEL. ESTÉRIL. ATÓXICO...") ficam de fora. De
  `KIT CATETER DUPLO J SOFT 4.7FR X 26CM MARCA: X / FABRICANTE: Y` ficam "kit, cateter, duplo, j, soft".
- **O item precisa ser do mesmo tipo do produto:** a primeira palavra da descrição do item tem
  de estar no nome do produto. "SONDA de aspiração flexível" não casa com "BAINHA para
  aspiração flexível", e "cateter intravenoso com agulha" não casa com "agulha de punção".
- **Palavras-chave do produto** (coluna opcional da tabela de preços) valem mais que o nome:
  se o item contém a palavra-chave inteira, o texto casa 100%. Use para sinônimos que o
  edital usa e o seu nome não ("alça de ressecção" para um produto chamado "alça TURP loop").
- **Medidas** são lidas dos dois lados: French ("6Fr", "CH 6", "calibre: 18"), cm, mm, µm,
  ml, polegadas do fio guia ("0,035\""), gauge e faixas ("22-30 cm", "26 a 28 cm"), inclusive
  "6 x 26" sem unidade. Medida igual (com tolerância) confirma; **medida diferente nunca é
  compatível**: o item fica para verificar, com a diferença explicada ("pede 7 Fr; produto 6 Fr").
- **Erros de digitação** são tolerados pela semelhança de escrita (trigramas, o mesmo
  princípio do `pg_trgm`).
- **Exclusões** (Catálogo > Exclusões) tiram o item do catálogo e do segmento.

O score vai de 0 a 100. Os limites ficam em **Configurações > Triagem** (padrão: 60 para
compatível, 50 para verificar).

### Alertas

| Alerta | Quando aparece |
|---|---|
| Exclusivo ME/EPP – repassar a parceiro | item exclusivo e a empresa não é ME/EPP (o item não é descartado) |
| Exclusivo ME/EPP | item exclusivo e a empresa é ME/EPP |
| Referência abaixo do seu mínimo | valor de referência do edital menor que o lance mínimo do produto |
| Lote completo / incompleto (faltam itens X, Y) | a descrição dos itens começa com "LOTE n", "GRUPO n" ou "(Ln)" |
| Licitação exclusiva ME/EPP | palavra no objeto do edital |
| Exige amostra | frase clara no edital ou no termo de referência ("será exigida amostra", "deverá apresentar amostra no prazo de 5 dias") |
| Cita amostra, conferir | a palavra aparece no objeto, nos itens ou no edital, sem frase clara de exigência |
| Prevê comodato / Cita comodato, conferir | "em regime de comodato" e variações no edital / a palavra aparece |
| Cita visita técnica, conferir | "visita técnica" ou "vistoria" no objeto ou no edital |

O PNCP não informa o lote de cada item (veja `docs/ARQUITETURA.md`): o alerta de lote só
existe quando o órgão escreve o lote na descrição.

### Leitura do edital

Depois da triagem, o coletor baixa o **edital** e o **termo de referência** de cada licitação
aberta, extrai o texto e procura frases sobre amostra, comodato e visita técnica. Sem IA: são
regras de texto (`src/lib/edital/regras.ts`), tiradas de uma medição com 60 editais reais
(`docs/ARQUITETURA.md`).

- **O sistema nunca diz que o edital não exige.** Ou há frase clara ("Exige amostra"), ou a
  palavra aparece e a pessoa confere ("Cita amostra, conferir"). Uma frase como "não há
  exigência de amostra" aparece como citação, com o trecho. Ausência de alerta não é garantia.
- **Na tela da oportunidade,** o bloco "O que o edital diz" mostra até três trechos por
  assunto, com o nome do arquivo. O e-mail diário e o evento da agenda levam "Exige amostra"
  e "Prevê comodato".
- **Só os trechos são guardados,** não o texto inteiro (não caberia no plano gratuito do banco).
- **Documento digitalizado** (imagem) não é lido: a tela avisa. Na medição, 59 de 60
  licitações tinham texto.
- **A leitura é refeita** quando o órgão publica outro arquivo ou quando as regras mudam.
- No workflow, o passo "Leitura dos editais" usa até 10 minutos por rodada e instala o
  `pdftotext` (pacote `poppler-utils`). Para a primeira carga, dispare o workflow à mão com
  "Pular a coleta" marcado e `editais_minutos` em 40.

Na sua máquina (precisa do `pdftotext`: `sudo apt-get install poppler-utils`):

```bash
SUPABASE_URL=https://SEU-PROJETO.supabase.co SUPABASE_SERVICE_ROLE_KEY=... pnpm editais --max 20
```

### Quando a triagem roda

- **Depois de cada rodada do coletor**, no mesmo workflow do GitHub Actions (`pnpm triagem`),
  para todas as organizações: só as licitações novas ou alteradas desde a última vez.
- **No app, ao abrir Oportunidades**, se a empresa mudou catálogo, exclusões, segmentos,
  estados, porte ou limites: a tela compara tudo de novo em lotes e mostra o andamento.
  Decisões já tomadas (aprovada, descartada) são mantidas.

Para rodar à mão: `pnpm triagem` (todas as organizações) ou `pnpm triagem --org <id>`, com as
mesmas variáveis do coletor (`SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`).

### Se aparecer coisa demais ou de menos

Na calibração com 117 mil itens reais, quase todo engano veio de **nomes genéricos** no
catálogo ("FRASCO COLETOR", "FIO GUIA"), que casam com itens de outras áreas (coletor de
laboratório, fio guia de intubação). O que resolve, na ordem:

1. **Exclusões:** inclua os termos que não são seus ("intubação", "dreno de tórax", "laboratório").
2. **Palavras-chave no produto:** para o que o edital chama por outro nome.
3. **Limites do score:** suba o de "verificar" para ver menos, desça para ver mais.

### Itens dos seus segmentos, pintados

Cada segmento de interesse da empresa tem **uma cor**, a mesma em todas as telas. No cartão
da lista, cada segmento presente na licitação aparece numa etiqueta colorida com a
quantidade de itens ("Urologia/Endourologia · 14 itens").

Na página de detalhe, os itens que pertencem aos segmentos de interesse da empresa aparecem
pintados, com **uma cor por segmento**, uma faixa na borda e uma etiqueta com o nome do
segmento. Uma legenda mostra quantos itens há de cada um, e o botão "Só dos meus segmentos"
esconde o resto. Itens que a empresa excluiu (Catálogo > Exclusões) não são pintados. As
cores ficam em [`src/lib/segmentos-cores.ts`](src/lib/segmentos-cores.ts).

### Situações de uma oportunidade

Nova → Aprovada (agendada) ou Descartada (com motivo). Depois da data da disputa, a aprovada
aparece como **Disputada** (não é um status gravado) e pode ser marcada como Ganha ou
Perdida. Tudo pode ser desfeito.

## Busca

A tela de Busca pesquisa em **todas** as licitações da área da saúde coletadas do PNCP, não
só nas oportunidades da empresa.

- **Palavra-chave:** procura no objeto e na descrição dos itens. Todas as palavras precisam
  aparecer no mesmo item (ou no objeto). Acento e maiúsculas não importam, e a palavra vale
  pelo começo: "cateter" acha "cateteres", "uretero" acha "ureteroscópio". Palavras de
  ligação ("de", "para", "com") são ignoradas. Cada resultado mostra quantos itens têm o
  termo e até três deles.
- **Filtros:** estados (padrão: os da empresa), segmentos, período da disputa (padrão: de
  hoje em diante), modalidade, situação no PNCP e "só com itens do meu catálogo". Nenhum
  estado ou segmento marcado vale como todos.
- **Plataforma da disputa:** cada resultado da Busca e cada cartão de Oportunidades mostra,
  no canto superior direito, o portal em que o pregão acontece (Compras.gov.br, BLL Compras,
  Licitanet etc.). O nome sai do link que o órgão informa ao PNCP
  (`src/lib/plataforma.ts`). Para ensinar um portal novo, acrescente o endereço e o nome na
  lista desse arquivo.
- **Quando o órgão não informa o link,** o coletor busca no PNCP quem enviou a licitação
  (passo "Quem publicou", `pnpm publicadores`) e a tela mostra uma de três coisas:
  - a plataforma deduzida por uma regra, sempre com o aviso "confira no edital". Hoje há uma
    regra: licitações do Estado de Santa Catarina (como as da Secretaria de Estado da Saúde)
    aparecem como "Portal de Compras SC (e-LIC)";
  - "Publicada por X", quando não há regra. Quem publica muitas vezes é só o sistema de
    gestão da prefeitura (IPM, Betha), que nem sempre é onde a disputa acontece;
  - "Plataforma não informada", quando nem isso se sabe.

  As regras ficam em `REGRAS_POR_PUBLICADOR`, no mesmo arquivo. O sistema nunca mostra uma
  dedução sem o aviso.

  O passo "Quem publicou" usa até 8 minutos por rodada e começa pelas oportunidades com
  disputa mais próxima. O PNCP recusa parte das consultas que saem do GitHub Actions; na
  primeira rodada foram 55 licitações consultadas. O que não deu tempo fica na fila para a
  rodada seguinte e, até lá, a tela mostra "Plataforma não informada".
- **Só com itens do meu catálogo** usa a triagem, que é feita nas licitações dos estados da
  empresa com disputa futura. Em outros estados o filtro não encontra nada.
- **Buscas salvas:** guardam a palavra-chave e os filtros com um nome, para todos os
  usuários da empresa (até 30). "De hoje em diante" continua valendo como hoje no dia em
  que a busca salva é aberta.
- **Abrir detalhes:** se a licitação é uma oportunidade da empresa, abre a página da
  oportunidade. Senão, abre a mesma página sem as ações e sem os itens do catálogo, com os
  itens dos segmentos da empresa pintados.

Os filtros ficam no endereço da página (`/busca?q=...&ufs=SC`), então um link de busca pode
ser copiado e enviado a um colega.

No banco, a busca usa um índice de texto do Postgres (`to_tsvector` com as palavras sem
acento) na descrição dos itens e no objeto. A função `buscar_licitacoes` roda com as
permissões de quem chama: uma empresa nunca vê as oportunidades de outra.

A **busca do catálogo** também deixou de diferenciar acentos: "canula" acha "CÂNULA".

## Dashboard

O Dashboard mostra só as licitações que a empresa **aprovou** em Oportunidades.

- **Licitações disputadas:** aprovadas (ou marcadas como ganha ou perdida) com a data da
  disputa já passada.
- **Licitações agendadas:** aprovadas com a disputa ainda por acontecer.
- **Valor estimado em disputa:** nas agendadas, a soma de quantidade do item × **lance mínimo**
  do produto vinculado, da tabela de preços da empresa. Só entram os itens "compatível"; os
  "verificar" ficam de fora. Não é o valor de referência do edital. Como o cálculo é feito na
  hora, mudar o lance mínimo no Catálogo muda o valor.
- **Período:** filtra pela data da disputa e vale para os cartões, os gráficos e a lista.
  Atalhos: últimos 12 meses (padrão, do começo do mês de 11 meses atrás em diante), este mês,
  este ano e tudo; ou datas livres. A tela escreve o período por extenso.
- **Gráficos:** licitações por mês da disputa e por estado, com disputadas e agendadas em
  cores diferentes. Passar o mouse (ou focar com o teclado) mostra os números, e "Ver em
  tabela" abre os mesmos dados em tabela.
- **Próximas disputas:** as agendadas do período, da mais próxima para a mais distante, com
  o valor pelo lance mínimo de cada uma.

Uma agendada que o PNCP mostra como suspensa, revogada ou anulada continua na conta enquanto
estiver aprovada; a tela avisa quantas são. Para tirá-la, desfaça a aprovação na página da
licitação. A regra dos números está em [`src/lib/dashboard/resumo.ts`](src/lib/dashboard/resumo.ts)
e a consulta, na view `oportunidades_aprovadas`.

## Monitoramento do chat (Compras.gov.br)

O plano, as regras e o contrato estão em [`docs/MONITORAMENTO.md`](docs/MONITORAMENTO.md).
Resumo do que existe (partes 11.1 a 11.4):

- **No cartão do Quadro,** a seção "Chat do pregão" mostra as mensagens da sessão e das
  diligências, destaca as dirigidas ao CNPJ da empresa e traz a chave "Monitorar"
  (Automático, Ligado, Desligado). O botão "Filtrar" reduz o chat às mensagens dirigidas à
  empresa, a alguns itens (com sugestão dos itens do catálogo), sem as de fornecedores ou com
  um texto.
- **Tela Monitoramento** (menu): as licitações aprovadas do Compras.gov em três grupos (sendo
  acompanhadas, começam no dia da disputa, paradas com chat guardado), com a hora da última
  conferência de cada uma e quanto do limite do mês já foi usado. No chat, as mensagens mais
  novas ficam em cima, o botão "Marcar todas como vistas" marca de uma vez os alertas
  daquela licitação e o botão "Tela cheia" abre o chat na tela inteira (fecha pelo botão, por
  Esc ou pelo "voltar" do celular).
- **Admin > Monitoramento:** liga e desliga o robô, mostra a última rodada, o consumo do
  Serpro no mês de apuração (dia 21 a dia 20), o limite de cada empresa e os erros.

- **Alertas (sino no menu):** o robô classifica cada mensagem nova, sem IA. Urgente quando é
  com a empresa (dirigida ao CNPJ, ou cita o CNPJ ou a razão social); importante quando é
  aviso do pregoeiro, sessão, recurso, suspensão, item do catálogo ou palavra-chave da
  empresa. O sino mostra a contagem, o porquê e o prazo lido da mensagem (com "confira na
  mensagem"); alerta novo toca um som, abre um aviso na tela e a notificação do navegador. O
  cartão do Quadro e a lista do Monitoramento ganham um selo. As palavras-chave ficam em
  Configurações > Alertas do chat; o som e a notificação são escolhidos no painel do sino,
  em cada navegador. Para ouvir, o site precisa estar aberto em uma aba.
- **Linha do tempo no PNCP (cartão do Quadro, todos os portais):** depois da disputa, o
  coletor continua conferindo no PNCP, a cada 2 horas, as licitações que estão no Quadro (em
  andamento, ou encerradas há até 28 dias). O painel do cartão mostra, resumido: resultado
  (uma linha por dia, que abre com os itens, o vencedor e o valor, com os itens do catálogo e
  as vitórias da empresa em destaque), mudança de data e de situação (antes e depois),
  arquivos e resultado corrigido pelo órgão, e a hora da última conferência. Mudança de data,
  de situação, arquivo publicado depois da aprovação e resultado em item do catálogo viram
  alerta "importante" no sino (não disparam a tarefa do Claude). O site não move o cartão
  sozinho. É o passo "Eventos do PNCP" do coletor (`pnpm eventos`).
- **Tarefa do Claude (alerta urgente):** o alerta urgente dispara uma tarefa agendada na conta
  do Claude da empresa, que abre uma sessão e começa a preparar a resposta. O alerta, a
  mensagem do chat e Configurações mostram se o envio saiu e o link da sessão. Veja
  "Ligar a tarefa do Claude", abaixo.

A tela nunca diz "sem novidades": mostra a hora da última conferência. Com a página aberta, o
chat se atualiza sozinho a cada 10 segundos e a lista, a cada 20.

### Ligar a tarefa do Claude

Cada empresa liga a sua, em **Configurações > Tarefa do Claude** (só o responsável):

1. No Claude, abra a tarefa em [claude.ai/code/routines](https://claude.ai/code/routines) e
   escolha editar. A instrução da tarefa precisa dizer que o texto do disparo é o alerta a
   tratar e que ela só prepara a resposta, sem enviar nada.
2. Na linha do gatilho, clique em "+" e escolha "API". Aparecem o endereço de disparo e o
   botão para gerar a chave. A chave aparece uma vez só.
3. Cole o endereço e a chave em Configurações, salve e clique em **Enviar teste**. Em alguns
   segundos a tela mostra "Enviado ao Claude" com o link da sessão, ou o motivo da falha.

A chave fica em uma tabela fechada do banco (`privado.claude_chaves`) e não volta à tela; ela
não vai para o git, para a Vercel nem para conversa com ninguém. Vai ao Claude só a mensagem
do alerta (nunca o chat inteiro, nem CPF), uma vez por alerta, com até 20 disparos por hora
por empresa, e cada envio fica registrado na mesma tela. Desde 20/12/2026 o site espera 45
segundos depois da primeira mensagem urgente (as que chegam em sequência vão na mesma sessão)
e manda junto, num bloco "CONTEXTO", até 8 mensagens urgentes do mesmo pregão já enviadas nas
últimas 24 horas. A instrução da tarefa deve dizer que a resposta é para a mensagem nova e
que o pedido original e os prazos podem estar no contexto. O link "Chat no Licita Saúde" do
texto usa `monitoramento_config.url_do_site` (já configurado em produção). O gatilho por API
das tarefas do Claude está em prévia e pode mudar; os detalhes e o que foi testado estão em
[`docs/MONITORAMENTO.md`](docs/MONITORAMENTO.md).

### Como o robô roda

Dentro do Supabase, sem servidor novo: o agendador do banco (`pg_cron`, tarefa
`monitoramento-tique`) dispara a cada 15 segundos e chama a Edge Function `monitorar`
([`supabase/functions/monitorar/`](supabase/functions/monitorar/index.ts)), que consulta o
Serpro, grava as mensagens, classifica os alertas e dispara a tarefa do Claude. A lógica está em
[`src/lib/monitoramento/robo.ts`](src/lib/monitoramento/robo.ts) e o cliente da API, em
[`src/lib/monitoramento/serpro.ts`](src/lib/monitoramento/serpro.ts); os alertas, em
`alertas.ts`, e o disparo, em `claude.ts` (todos com testes).

Para o robô funcionar, três coisas precisam estar no lugar:

1. **A função publicada.** Depois de mudar `robo.ts`, `serpro.ts`, `alertas.ts`, `claude.ts` ou a função, publique de
   novo: `supabase functions deploy monitorar --no-verify-jwt` (a função confere um passe que
   só o banco conhece; por isso não usa JWT).
2. **As chaves do Serpro nos segredos das Edge Functions.** No painel do Supabase: Edge
   Functions > Secrets > adicionar `SERPRO_CONSUMER_KEY` e `SERPRO_CONSUMER_SECRET`. Elas não
   vão para o git, para a Vercel nem para o chat com ninguém. Para conferir se foram aceitas sem
   gastar consultas, veja "Conferir as chaves sem gastar consultas" em
   [`docs/MONITORAMENTO.md`](docs/MONITORAMENTO.md).
3. **O endereço da função no banco e a chave geral ligada.** O endereço fica em
   `monitoramento_config.url_do_robo` (já configurado em produção). A chave geral é o botão
   "Ligar o robô" em Admin > Monitoramento. Sem as chaves do Serpro, o robô roda mas cada
   licitação aparece com o erro "As chaves do Serpro não estão guardadas no Supabase".

O Serpro cobra por licitação consultada no mês (R$ 1,56 no contrato atual). Por isso cada
empresa tem um limite mensal (100 por padrão), que só o admin muda, e a tabela `serpro_consumo`
registra as consultas para conferir com a fatura.

## Proposta (preparada no site)

No painel de cada cartão do Quadro há o bloco **Proposta**, que abre a página da proposta
daquela licitação. Nada do que se faz ali é enviado ao portal: a proposta fica guardada no
site, para a equipe conferir (levar ao Compras.gov.br é a próxima parte da etapa 13).

- **Preparar proposta** copia os itens que a triagem casou com o catálogo. Compatível entra
  marcado; "a verificar" e exclusivo ME/EPP (quando a empresa não é ME/EPP) entram
  desmarcados.
- Cada item tem os campos do portal: **Marca/Fabricante** (a marca e o fabricante do
  catálogo), **Modelo/Versão** (a referência do produto), **Quantidade ofertada**, **Valor
  unitário** (o preço de proposta, até 4 casas) e **Valor final mínimo** (o lance mínimo). O
  campo salva ao sair dele.
- Em vermelho, o que impede marcar como pronta (falta quantidade, valor, marca ou modelo;
  mínimo acima do valor). Em amarelo, o que merece atenção (acima do estimado, edital ou
  catálogo que mudou depois, item a verificar).
- **Incluir item do edital** traz um item que a triagem não trouxe, para escolher o produto
  ou como item que a empresa não fornece.
- **Grupo (lote):** o PNCP não informa o grupo; o site só reconhece quando a descrição do
  item começa pelo lote. Nesse caso avisa se a proposta entra com só parte do grupo e
  oferece **Completar o grupo**, que usa o valor, a marca e o modelo padrão definidos pelo
  responsável em Configurações > "Proposta: completar o grupo". Confira sempre no edital.
- **Marcar como pronta** trava a proposta e registra quem e quando; "Reabrir" destrava. O
  botão fica no resumo, em cima, e de novo depois do último item.
- **Baixar planilha / Importar planilha** (no alto da página): outro caminho para a mesma
  proposta. A planilha baixada traz todos os itens do edital; basta escrever o **ID do
  produto** na linha dos itens que entram (o resto vem do catálogo; a quantidade, do
  edital). Célula preenchida vale por cima do catálogo; linha sem nada preenchido fica de
  fora. Ao importar (.xlsx ou .csv), **a planilha passa a ser a proposta**: o item que não
  está nela sai. Antes de gravar, o site mostra o que entra, muda e sai e as linhas com
  erro. Proposta marcada como pronta precisa ser reaberta para importar.

Para os itens já nascerem completos, o catálogo precisa ter **marca** e **fabricante**
(colunas MARCA e FABRICANTE na importação, ou os campos na edição do produto).

## Extensão do navegador (Compras.gov.br)

A extensão para Chrome e Edge abre um painel ao lado da página do Compras.gov.br e mostra a
proposta que a empresa preparou no site para o pregão que está aberto, conferindo com o que
está na tela. Com a proposta **marcada como pronta**, ela também cadastra os itens no portal:
marca as declarações pelo padrão da empresa, digita, confere, salva e passa as páginas.
Nunca exclui proposta e não dá lances. Plano e regras em
[`docs/PROPOSTA-E-DISPUTA.md`](docs/PROPOSTA-E-DISPUTA.md).

### Para quem usa

1. Em **Configurações > Extensão do navegador**, clique em "Baixar a extensão" e siga o
   "Como instalar" (descompactar, abrir `chrome://extensions` ou `edge://extensions`, ligar o
   modo do desenvolvedor e "Carregar sem compactação"). A instalação é privada: a extensão
   não está na loja.
2. Clique no ícone do Licita Saúde: o painel abre ao lado da página.
3. No site, clique em "Gerar código de ligação" e digite o código no painel. O código vale 10
   minutos e serve para um navegador. A senha do gov.br nunca é pedida.
4. Entre no Compras.gov.br e abra a tela "Cadastrar proposta" do pregão. O painel reconhece o
   pregão pelo endereço da página e mostra os itens da proposta, com botões de copiar (o
   valor é copiado do jeito que se digita no portal).
5. Ainda nessa tela, o painel **confere com o portal** os itens que estão à vista: no item
   fechado compara o valor; no item aberto, os quatro campos (o que está digitado, que pode
   ainda não estar salvo). No alto fica o resumo da página. O portal mostra os itens em
   páginas: ao passar a página, a conferência acompanha. Quando a extensão não reconhece a
   tela, ela avisa e pede para conferir à mão.

6. **Cadastro no portal.** Se a proposta está marcada como pronta no site, o painel avisa o
   que vai fazer ("Vou marcar 3 declarações pelo padrão da empresa, cadastrar 2 itens desta
   página e procurar 3 itens nas outras páginas no portal em 5 s"; dá para cancelar) e
   então:
   - **Declarações.** Aceita o Termo de Aceitação e marca as duas declarações de desempate,
     pelo padrão que o responsável autorizou em Configurações. Só aceita o termo se o texto
     na tela do portal for igual ao autorizado; se não for, fecha sem marcar e mostra o
     trecho diferente. Não troca resposta que já esteja marcada no portal: se for diferente
     do padrão, avisa. Sem padrão em Configurações, não marca nada: aceite o termo e marque
     as declarações no portal, e ela segue sozinha para os itens.
   - **Itens.** Abre cada item, digita os campos que estão diferentes, confere e clica em
     Salvar. Item que o portal não aceitar fica como pendente, com o motivo, e a extensão
     segue; se o portal gravar um valor diferente do enviado, ela para e avisa.
   - **Páginas.** O portal mostra 10 itens por página. A extensão passa as páginas sozinha
     até cadastrar todos os itens da proposta, e avisa se algum item não aparecer em
     página nenhuma, se passar por um item e não conseguir cadastrar, ou se não conseguir
     passar a página (aí, passe à mão: ela continua).

   Não mexa na tela do portal enquanto ela trabalha.

7. **Registro no site.** Depois de cadastrar, a extensão avisa o Licita Saúde de quais itens
   gravou ou conferiu. Vai só o número do item e um sinal ("gravado", "conferido" ou
   "mudou"); nenhum valor lido do portal. Na página da proposta aparece o bloco "No portal,
   pela extensão": "x de y itens gravados ou conferidos", o último registro (hora e pessoa)
   e, em cada item, a marca com a situação. O cartão do Quadro mostra a mesma contagem. Se
   o item for alterado no site depois, a marca vira "Mudou aqui depois do cadastro no
   portal" (falta levar de novo); se a extensão vir que o valor salvo no portal foi
   trocado, vira "Mudou no portal". O site mostra o que a extensão viu com a tela do portal
   aberta: antes da disputa, confira no portal.

8. **Disputa.** Na hora da sessão, abra a sala de disputa do pregão no portal ("Enviar
   lance") com o painel aberto e deixe o portal na aba **Em disputa**. O painel mostra o
   quadro "Disputa": para cada item da proposta, a situação (etapa aberta, período
   aleatório, etapa fechada, encerrado), "Ganhando" ou "Perdendo", o melhor valor, o seu
   valor, o tempo restante (aproximado) e o **piso** que você definiu no site, com a
   distância até ele e destaque quando o melhor valor chega ao piso.
   - A extensão **só lê**: os lances são seus, no portal. Ela lê apenas a aba que está à
     vista; item que está em outra aba aparece como "não está na aba".
   - A sala não mostra número de posição, só ganhando ou perdendo; na etapa fechada nem
     isso, e o painel mostra "sem posição".
   - O piso só vem com a proposta marcada como pronta no site.
   - "Ligar aviso sonoro" faz o painel tocar quando você passa a perder um item ou quando
     o melhor valor chega ao piso.
   - O que vale é a tela do portal: o quadro é um apoio e é atualizado a cada segundo.

A proposta do site é a oficial: valor que já estava no portal é substituído, e o painel
mostra o que trocou. Depois de cadastrado, o item não é regravado sozinho; se alguém mudar
no portal, o painel mostra e oferece "Gravar de novo".

Para **atualizar** a extensão, baixe o arquivo de novo, descompacte por cima da mesma pasta
e clique em "Atualizar" (a seta circular) no cartão dela em `chrome://extensions`. A ligação
continua valendo.

O painel avisa quando a proposta ainda não foi marcada como pronta, quando não há proposta,
quando a licitação não foi aprovada no Quadro e quando o site não conhece a licitação. A
lista de navegadores ligados fica em Configurações; cada pessoa desliga o seu e o responsável
desliga o de qualquer um. "Desligar este navegador", no rodapé do painel, faz o mesmo de
dentro da extensão.

Em Configurações > "Proposta: declarações no Compras.gov.br" o responsável guarda a resposta
padrão da empresa para o Termo de Aceitação e para as declarações de desempate, com registro
de quem autorizou e quando. A extensão (versão 0.5.0 em diante) marca por esse padrão antes
de cadastrar os itens; o que ela marcou aparece no quadro "Declarações" do painel e fica
anotado só no navegador.

### O que a extensão acessa

- **O endereço** das abas do Compras.gov.br (`cnetmobile.estaleiro.serpro.gov.br/comprasnet-web`),
  para ler o código do pregão. Ela não lê o endereço de nenhum outro site, não toca nas
  páginas de login do gov.br e não chama a API do portal.
- **A tela "Cadastrar proposta"** do portal, para ler os itens à vista (número, situação,
  valor salvo e os campos do item aberto, o termo, as declarações de desempate e os botões
  de página), conferir com a proposta e, com a proposta pronta, marcar as declarações pelo
  padrão da empresa, preencher e salvar os itens e passar as páginas. A leitura fica no
  navegador.
- **A sala de disputa** do portal, só para ler a aba que está à vista (número e situação
  de cada item, melhor valor, meu valor, o sinal de ganhando ou perdendo, o relógio e o
  indicador de conexão). Nela a extensão não clica, não digita e não dá lance, e nada do
  que leu sai do navegador.
- **O serviço do Licita Saúde**, para ligar o navegador, buscar a proposta e avisar o que
  foi cadastrado. Do portal, vão só o código do pregão (que está no endereço) e, para cada
  item que a extensão cadastrou, o número do item e um sinal ("gravado", "conferido" ou
  "mudou"), junto com o selo que o próprio site deu ao item. Nenhum valor, quantidade, marca
  ou modelo que aparece na tela do portal vai para o site, e nada sobre o termo ou as
  declarações. Do site para a extensão vêm a proposta e o padrão das declarações (com quem
  autorizou e quando) e, com a proposta marcada como pronta, o valor final mínimo (piso) de
  cada item, para o quadro da disputa.
- **O armazenamento do próprio navegador**, onde ficam a chave daquela ligação e a anotação
  do que a extensão cadastrou e das declarações que marcou em cada pregão, e se o aviso sonoro da disputa está ligado. No banco fica só o resumo (sha256) da chave.

### Para quem mantém

- **Código:** pasta [`extensao/`](extensao/) (Manifest V3, sem etapa de build): `painel.js`
  (a tela), `lib/compra.js` (lê o endereço), `lib/servico.js` (fala com o serviço),
  `lib/formato.js` e `config.js` (endereços do serviço e do site); `lib/ler-tela.js` (lê os
  cartões de item; é injetada na página e por isso não usa nada de fora dela),
  `lib/comparar.js` (a conferência), `lib/agir-na-tela.js` (a única que escreve na página:
  abrir, preencher, salvar e desfazer um item, e passar a página), `lib/cadastrar.js`
  (decide o que fazer e confere), `lib/registro.js` (decide o que avisar ao site),
  `lib/declaracoes-na-tela.js` (lê e marca o termo e as declarações de desempate; também
  injetada), `lib/declaracoes.js` (o texto autorizado do termo, o plano e a ordem dos
  passos) e `lib/paginas.js` (para que página ir). Os testes ficam em `src/lib/extensao/`:
  `extensao.test.ts`, `tela.test.ts`, `cadastrar.test.ts`, `declaracoes.test.ts`,
  `paginas.test.ts` (em cima de `imitacao-do-portal.ts`) e `registro.test.ts`.
- **Se a tela do portal mudar:** os seletores e as frases que a leitura procura estão no alto
  de `lib/ler-tela.js` e de `lib/declaracoes-na-tela.js`; atualize também a imitação e
  [`docs/COMPRASGOV-TELAS.md`](docs/COMPRASGOV-TELAS.md).
- **Se um item não abrir sozinho no cadastro:** o item fica pendente com um "detalhe
  técnico para o suporte" (como o botão de abrir é feito, sem nenhum texto da tela). Com
  ele, ajuste `clicar` em `extensao/lib/agir-na-tela.js` (e a cópia em
  `lib/declaracoes-na-tela.js`).
- **Se a sala de disputa mudar:** o quadro "Disputa" passa a dizer que não reconheceu a
  sala (ou os cartões). Ajuste os seletores de `extensao/lib/ler-disputa.js`, a imitação em
  `src/lib/extensao/imitacao-da-sala.ts` e o mapa em
  [`docs/COMPRASGOV-TELAS.md`](docs/COMPRASGOV-TELAS.md). As regras (etapa, posição, piso,
  aviso sonoro) ficam em `extensao/lib/disputa.js`, com testes em
  `src/lib/extensao/disputa.test.ts`.
- **Se o texto do Termo de Aceitação mudar:** a extensão para de aceitar sozinha (é o
  esperado). Atualize o texto e a versão em `src/lib/proposta/declaracoes.ts` e em
  `extensao/lib/declaracoes.js` (um teste confere que são iguais), publique a extensão nova
  e peça ao responsável para autorizar de novo em Configurações.
- **Serviço:** Edge Function `extensao`
  ([`supabase/functions/extensao/`](supabase/functions/extensao/index.ts)), com a lógica em
  [`src/lib/extensao/servico.ts`](src/lib/extensao/servico.ts). Ela repassa o pedido às
  funções do banco `extensao_ligar`, `extensao_proposta`, `extensao_registrar` e
  `extensao_desligar_pela_chave`, liberadas só para o serviço. Em "registrar" o serviço
  remonta cada item só com número, selo e sinal; o que vier a mais é descartado. O registro
  fica em `proposta_portal_registros` e a situação de cada item na visão
  `proposta_no_portal`. Depois de mudar o serviço, publique de novo:
  `supabase functions deploy extensao --no-verify-jwt` (quem confere o acesso é o banco, pelo
  código ou pela chave do navegador; por isso não usa JWT). Não há segredo a configurar.
- **Empacotar:** `pnpm build` (ou `pnpm extensao:empacotar`) gera
  `public/extensao/licita-saude-extensao.zip` a partir da pasta `extensao/`. O arquivo não vai
  para o git. O download pede login no site.
- **Versão nova:** aumente `version` em `extensao/manifest.json`. Para deixar de atender
  versões antigas (por exemplo, quando a tela do portal mudar), aumente
  `VERSAO_MINIMA_DA_EXTENSAO` em `servico.ts` e publique a função: a extensão antiga passa a
  pedir a atualização.
- **Outro ambiente:** troque os endereços em `extensao/config.js` e em `host_permissions` do
  `extensao/manifest.json`.

## Painel ADMIN

Disponível para quem está em `admins_plataforma`, pelo item "Admin" do menu:

- **Segmentos:** nome, ordem, ativo, palavras-chave, sinônimos e exclusões (um termo por
  linha; vírgula não separa termos, por causa de medidas como "0,035"). Segmento escolhido
  por alguma organização não pode ser excluído, só desativado.
- **Organizações:** empresas cadastradas, com porte, plano, estados, segmentos e usuários.
- **Rodadas do coletor:** as últimas rodadas com situação, duração, fonte (busca ou plano
  B) e contagens; cada rodada abre a lista de erros. No topo, quantas licitações da saúde
  estão no banco, quantas aguardam itens e quantas foram descartadas.
- **Monitoramento:** chave geral do robô do chat, última rodada, consumo do Serpro, limite
  mensal de cada empresa e licitações com erro (veja "Monitoramento do chat").

## Configurar o login no Supabase

No painel do Supabase, em **Authentication**:

1. **URL Configuration**
   - *Site URL*: o endereço público do app (ex.: `https://site-licitacao.vercel.app`).
   - *Redirect URLs*: adicione `https://SEU-DOMINIO/auth/callback`,
     `https://SEU-DOMINIO/auth/confirm` e, para desenvolvimento,
     `http://localhost:3000/auth/callback` e `http://localhost:3000/auth/confirm`.
2. **E-mails de confirmação**
   - O servidor de e-mail padrão do Supabase só envia para os endereços dos membros da
     organização no Supabase e tem limite baixo por hora. Para testar com outros e-mails,
     configure um SMTP próprio (o do Resend serve: veja a seção E-mails) ou desligue
     temporariamente *Confirm email* em Sign In / Providers > Email.
   - Recomendado: em Email Templates, troque o link de "Confirm signup" por
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email` e o de
     "Reset password" por
     `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`.
     Assim o link funciona mesmo aberto em outro navegador ou aparelho. Sem essa troca, o
     link padrão continua funcionando no mesmo navegador em que o cadastro foi feito.
3. **Login com Google** (Sign In / Providers > Google)
   - No Google Cloud Console, crie um projeto, configure a tela de consentimento OAuth e
     crie uma credencial "ID do cliente OAuth" do tipo "Aplicativo da Web".
   - Em "URIs de redirecionamento autorizados", informe
     `https://SEU-PROJETO.supabase.co/auth/v1/callback`.
   - Copie o Client ID e o Client Secret para o provedor Google no Supabase e ative-o.
   - O login usa só os escopos básicos (e-mail e perfil), que não exigem verificação do
     Google. Os escopos de Agenda e Drive são pedidos à parte, pela integração (seção
     Integrações). O mesmo cliente OAuth serve para os dois.
   - Enquanto isso não for feito, o botão "Entrar com Google" mostra um aviso e o login por
     e-mail e senha funciona normalmente.

## Deploy na Vercel

1. Importe o repositório do GitHub na Vercel (framework Next.js, detectado sozinho).
2. Em Settings > Environment Variables, cadastre `NEXT_PUBLIC_SUPABASE_URL` e
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` para Production e Preview. Para as integrações e os
   e-mails, cadastre também `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `RESEND_API_KEY`
   (seções Integrações e E-mails). Variável nova só vale depois de um novo deploy.
3. Faça o deploy. A região das funções é São Paulo (`gru1`, definida em `vercel.json`),
   a mesma do banco.
4. Coloque o endereço gerado em *Site URL* e *Redirect URLs* no Supabase (seção acima).

Cada push no branch de produção publica uma nova versão.

## Integrações

A área Integrações liga a empresa a serviços externos. O Google (Agenda e Drive) é o único
provedor implementado. Outlook/Microsoft 365, WhatsApp e webhook aparecem como "em breve": o
banco e o código já têm o lugar deles (coluna `provedor` e
[`src/lib/integracoes/provedores.ts`](src/lib/integracoes/provedores.ts)).

### O que a integração com o Google faz

Uma conta do Google por empresa, conectada pelo responsável. Com ela conectada, **ao aprovar
uma oportunidade** (ou pelo botão "Sincronizar", na página da licitação):

- **Agenda:** cria o evento `PE <nº>/<ano> - <Órgão>` na agenda escolhida, com início na hora
  da disputa e 1 hora de duração. A descrição traz os itens compatíveis com as quantidades e
  o produto sugerido, os itens a verificar, os alertas, o link do PNCP e o link da
  oportunidade. Dispensa sai como `Dispensa <nº>/<ano> - <Órgão>`.
- **Drive:** dentro de uma pasta principal (nome configurável, padrão "Licitações"), cria
  `<Mês AAAA>/PE <nº>.<ano> - <Órgão> DD.MM`, com as subpastas `0. Planejamento`,
  `1. Edital e Anexos`, `2. Habilitação`, `3. Proposta atualizada` e `4. Resultados`, e salva
  os arquivos do PNCP em `1. Edital e Anexos`.

Regras:

- **Não duplica.** Antes de criar qualquer coisa no Google, o app reserva o vínculo no banco
  (`integracao_vinculos`, um evento e uma pasta por oportunidade).
- **Se a data da disputa mudar** (ou os itens, os alertas, a situação), o evento é atualizado.
  A pasta do Drive não é renomeada nem movida.
- **Desfazer a aprovação ou descartar** tira o evento da agenda. As pastas ficam, porque
  podem ter documentos. Marcar como ganha ou perdida não mexe em nada.
- **Arquivos do edital:** o evento e as pastas aparecem na hora; os arquivos sobem logo
  depois da resposta. O que não couber no tempo da requisição (ou passar de 25 MB) é enviado
  pelo coletor, na rodada seguinte. Um arquivo que falha é tentado três vezes.
- **Acesso revogado:** se o Google recusar o acesso, a integração fica marcada como "Precisa
  reconectar" e nada mais é tentado até o responsável conectar de novo.
- **Preferências** (só o responsável): criar automaticamente ao aprovar ou só pelo botão;
  ligar ou desligar Agenda e Drive; usar outra agenda (pelo ID dela); nome da pasta principal.

Quem faz o quê: o app sincroniza na hora, com a sessão de quem clicou. O coletor
(`pnpm integracoes`, último passo do workflow, a cada 2 horas) acompanha as mudanças de data
detectadas no PNCP, tira da agenda o que deixou de estar aprovado e termina os envios
pendentes, mesmo com o app fechado.

### Configurar (uma vez)

1. **Google Cloud Console** (https://console.cloud.google.com): crie um projeto.
2. **APIs e serviços > Biblioteca:** ative a *Google Calendar API* e a *Google Drive API*.
3. **Google Auth Platform** (tela de consentimento):
   - *Branding:* nome do app, e-mail de suporte e de contato.
   - *Público-alvo:* Externo. Enquanto estiver em "Teste", cadastre os e-mails que vão usar.
   - *Acesso a dados:* adicione os escopos `.../auth/calendar.events` e `.../auth/drive.file`.
4. **Clientes > Criar cliente > Aplicativo da Web**, com estes *URIs de redirecionamento
   autorizados*:
   - `https://SEU-APP.vercel.app/integracoes/google/retorno` (a integração)
   - `https://SEU-PROJETO.supabase.co/auth/v1/callback` (o botão "Entrar com Google")
   - `http://localhost:3000/integracoes/google/retorno` (opcional, para rodar local)
5. Cadastre o **ID do cliente** e a **chave secreta** em três lugares:

| Onde | Caminho | O quê |
|---|---|---|
| Vercel | Settings > Environment Variables | `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET`; depois, um novo deploy |
| GitHub | Settings > Secrets and variables > Actions | Variable `GOOGLE_CLIENT_ID` e Secret `GOOGLE_CLIENT_SECRET` (opcional: Variable `SITE_URL` com o endereço do app, para o link nos eventos atualizados pelo coletor) |
| Supabase | Authentication > Sign In / Providers > Google | ID e chave secreta (login com Google) |

A chave secreta nunca vai para o código nem para variável `NEXT_PUBLIC_`. Sem as variáveis
na Vercel, a página Integrações avisa que falta configurar; sem elas no GitHub, o passo do
coletor só registra que não há nada a fazer.

### Segurança

- **Menor escopo possível.** `calendar.events` cria e altera eventos; não dá acesso a
  configurações nem à lista de agendas (por isso a outra agenda é informada pelo ID).
  `drive.file` só enxerga arquivos e pastas que o próprio app criou.
- **Token cifrado.** O token de atualização é cifrado (AES-256-GCM) antes de ir para o banco,
  com uma chave derivada de `GOOGLE_CLIENT_SECRET`. Quem lê a tabela vê só o texto cifrado.
  Consequência: se a chave secreta do cliente for trocada no Google, cada empresa precisa
  conectar de novo.
- **Só o responsável** conecta, configura e desconecta (funções `integracao_conectar`,
  `integracao_configurar` e `integracao_desconectar`). Desconectar apaga o token e pede ao
  Google para invalidá-lo; os eventos e as pastas já criados continuam na conta.
- **Volta do Google conferida** por um código de uso único guardado em cookie (10 minutos),
  para a conexão só valer no navegador e na empresa que a pediram.
- O app só baixa arquivos de endereços do próprio PNCP.

### O que o Google exige para aprovar o app

Enquanto a tela de consentimento estiver em **"Teste"**:

- só entram os e-mails cadastrados como usuários de teste (até 100);
- **o acesso expira em 7 dias**: depois disso a integração passa a "Precisa reconectar".
  Serve para testar, não para o uso do dia a dia.

Para uso real, publique o app (**"Em produção"**). A partir daí:

- `drive.file` é um escopo comum (não sensível) e não exige verificação.
- `calendar.events` é um escopo **sensível**. Sem verificação, o Google mostra a tela "O
  Google não verificou este app" (o usuário clica em Avançado para continuar) e limita o app
  a 100 usuários. O acesso deixa de expirar em 7 dias.
- Para tirar o aviso e o limite, peça a **verificação**. O Google costuma exigir: domínio
  próprio verificado no Search Console (um endereço `*.vercel.app` não serve), página inicial
  e Política de Privacidade publicadas nesse domínio, logotipo, a justificativa de uso de cada
  escopo e um vídeo curto mostrando a tela de consentimento e o uso da Agenda. A análise
  leva de alguns dias a algumas semanas. Não há auditoria de segurança paga, que só vale
  para escopos restritos (não é o caso).

As regras mudam: confira a página oficial antes de pedir a verificação
(https://support.google.com/cloud/answer/9110914).

## E-mails

O app envia dois e-mails, pelo [Resend](https://resend.com):

- **Convite:** quando o responsável convida alguém em Configurações > Usuários.
- **E-mail diário:** as licitações novas da empresa, uma vez por dia.

Confirmação de cadastro e troca de senha são e-mails do Supabase, não passam por aqui (veja
"SMTP do Supabase", abaixo).

### O e-mail diário

- Cada empresa escolhe a hora em Configurações > Notificações (horário de Brasília; padrão
  7h) e pode desligar. Cada pessoa também pode deixar de receber, sem afetar os colegas.
- Entram as oportunidades **novas desde o último e-mail**: licitações dos estados e segmentos
  da empresa que ainda não foram decididas e ainda vão ser disputadas. As que têm item do
  catálogo vêm primeiro; dentro de cada grupo, a disputa mais próxima. O e-mail lista até 15
  e diz quantas mais há na lista completa.
- **Dia sem oportunidade nova não gera e-mail.**
- Licitação revogada, anulada ou excluída do PNCP não entra.
- No primeiro e-mail de uma empresa entram as últimas 24 horas. Depois de dias sem envio
  (falha, ou e-mail desligado e religado), o e-mail volta no máximo 72 horas.
- Um envio por empresa por dia: a tabela `email_envios` guarda o resultado ("enviado",
  "vazio" ou "erro"), que aparece em Configurações > Notificações. Se o envio falhar, o
  agendador tenta de novo na hora seguinte, com as mesmas oportunidades; quem já recebeu não
  recebe de novo.
- O botão **Enviar um e-mail de teste para mim**, na mesma tela, manda na hora um e-mail com
  as oportunidades novas do momento, só para quem clicou. Não conta como o envio do dia.

Quem envia é o workflow [`.github/workflows/email-diario.yml`](.github/workflows/email-diario.yml),
que roda de hora em hora (minuto 7) e chama `pnpm email-diario`. O GitHub pode atrasar alguns
minutos; o e-mail sai na primeira execução depois da hora escolhida. Em Actions > E-mail
diário > Run workflow dá para rodar à mão: "simular" só mostra o que seria enviado, e "agora"
ignora a hora escolhida (o limite de um envio por dia continua valendo).

### Configurar o Resend (uma vez)

1. Crie a conta em resend.com e, em **API Keys**, gere uma chave com permissão de envio
   ("Sending access").
2. Na **Vercel**, em Settings > Environment Variables, cadastre `RESEND_API_KEY` (marque como
   sensível) e faça um novo deploy. É o que envia os convites e o e-mail de teste.
3. No **GitHub**, em Settings > Secrets and variables > Actions > Secrets, cadastre
   `RESEND_API_KEY` com a mesma chave. É o que envia o e-mail diário.
4. **Verifique um domínio** no Resend (Domains > Add Domain) e crie os registros DNS que ele
   mostrar (SPF, DKIM). Sem isso, o Resend só entrega para o e-mail da própria conta do
   Resend: serve para você testar, mas os convites e o e-mail diário dos outros usuários
   falham (o app avisa e mostra o link do convite para copiar).
5. Com o domínio verificado, cadastre o remetente em `EMAIL_REMETENTE`, no formato
   `Licita Saúde <avisos@seu-dominio.com.br>`: na Vercel como variável de ambiente e no
   GitHub como **Variable** (não é segredo).
6. Opcional: no GitHub, a Variable `SITE_URL` com o endereço do app. Em branco, o workflow usa
   o endereço da Vercel que está escrito nele; troque quando o app tiver domínio próprio.

Sem `RESEND_API_KEY`, nada quebra: o convite continua funcionando pelo link, a tela de
Notificações avisa que o envio não está configurado e o workflow termina sem fazer nada.

O plano gratuito do Resend permite 100 e-mails por dia e 3.000 por mês (confira os limites
atuais no site). Cada pessoa que recebe o e-mail diário conta um envio.

### SMTP do Supabase (opcional, recomendado)

O servidor de e-mail padrão do Supabase só envia para os membros do projeto no Supabase e tem
limite baixo por hora, então a confirmação de cadastro de um cliente novo não chega. Com o
domínio verificado no Resend, use o SMTP dele: no Supabase, em Authentication > Emails > SMTP
Settings, ative "Custom SMTP" com host `smtp.resend.com`, porta `465`, usuário `resend`, a
chave da API como senha e um remetente do domínio verificado.

## Excluir a conta (LGPD)

Em Configurações > Excluir conta, qualquer pessoa apaga a própria conta, digitando EXCLUIR
para confirmar. Não há como desfazer.

- **Responsável pela empresa:** a empresa é apagada junto, com o catálogo, os arquivos
  enviados (Storage), as oportunidades e decisões, as buscas salvas, os convites, o registro
  dos e-mails e a ligação com o Google (o app pede ao Google para invalidar o acesso; os
  eventos e as pastas já criados continuam na conta do Google do cliente). As outras pessoas
  da empresa continuam com o login, sem empresa.
- **Membro:** sai da empresa e tem o login apagado. Os dados da empresa continuam.
- As licitações públicas do PNCP não são dados do cliente e continuam no sistema.

Quem ainda não tem empresa (cadastro pela metade, ou a empresa foi excluída pelo responsável)
encontra a mesma opção no rodapé da tela de primeiros passos.

A exclusão é feita pela função `excluir_conta` do banco, que só age sobre quem está logado.
Transferir a empresa para outro responsável antes de sair ainda não existe: é ponto de
extensão.

## Estrutura

```
docs/                  especificação e arquitetura
scripts/               utilitários (teste do banco, empacotar a extensão)
extensao/              extensão do navegador para Chrome e Edge (painel ao lado do Compras.gov.br)
supabase/migrations/   schema e RLS
supabase/seed.sql      licitações de exemplo
supabase/tests/        testes de RLS
supabase/functions/    Edge Functions: monitorar (robô do chat do Compras.gov) e extensao (serviço da extensão)
src/app/(publico)/     entrar, cadastrar, recuperar e redefinir senha
src/app/(legal)/       termos de uso e política de privacidade
src/app/onboarding/    primeiros passos (empresa, estados, segmentos, tabela)
src/app/(app)/         área logada (menu + telas), incluindo admin/
src/app/auth/          ações de login e rotas de retorno do Supabase
src/components/        componentes (ui/ = shadcn)
src/lib/               Supabase, autenticação, formatação, acesso a dados
src/lib/importacao/    leitura e validação da tabela de preços (Excel/CSV)
src/lib/texto/         normalização e casamento de termos (coletor e triagem)
src/lib/triagem/       motor da triagem (medidas, pontuação, alertas) e execução em lotes
src/lib/busca/         filtros da tela de Busca (leitura do endereço, buscas salvas)
src/lib/integracoes/   Google Agenda e Drive (OAuth, cifra, sincronização)
src/lib/email/         Resend, e-mail diário e convite
src/lib/monitoramento/ cliente do Serpro, robô do chat, regras de alerta e textos da situação do monitoramento
coletor/               coletor do PNCP, triagem, integrações e e-mail diário (rodam no GitHub Actions)
.github/workflows/     agendamento do coletor (a cada 2 horas) e do e-mail diário (toda hora)
src/proxy.ts           renova a sessão e redireciona visitantes para o login
```

O nome do produto fica em [`src/lib/app.ts`](src/lib/app.ts). As cores do site ficam nas variáveis de
[`src/app/globals.css`](src/app/globals.css) (paleta e contrastes em `docs/ARQUITETURA.md`, decisão 109).
