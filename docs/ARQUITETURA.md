# Arquitetura e plano (aprovado em 22/11/2026)

Complementa [`ESPECIFICACAO.md`](ESPECIFICACAO.md). Em caso de conflito, vale a especificação, exceto nas decisões registradas abaixo, que foram aprovadas depois dela.

## Visão geral

```
 Navegador ──► Next.js (Vercel): telas + API ──► Supabase
                    │                            ├─ Postgres + RLS
                    │                            ├─ Auth (e-mail/senha, Google)
                    │                            └─ Storage (arquivos de produto)
                    ├──► Google Agenda / Drive (OAuth próprio da integração)
                    └──► Resend (e-mail diário)

 GitHub Actions (cron) ──► Coletor Node/TS ──► PNCP ──► Supabase (dados globais)
                              └─ triagem por organização ao fim de cada rodada
```

- **Front + API:** Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, na Vercel.
- **Banco, login, arquivos:** Supabase, com RLS em todas as tabelas.
- **Coletor em Node/TypeScript:** usa o mesmo código de normalização e casamento de texto que a triagem e os testes.
- **Agendamento no GitHub Actions:** gratuito (repositório público), aceita execuções longas e permite instalar `pdftotext`. O coletor é um script independente e pode migrar para Railway sem reescrita.
- **Motor de triagem em TypeScript puro:** normalização, regex de medidas, similaridade por trigramas e pontuação numa biblioteca testável sem banco. O `pg_trgm` do Postgres fica para a tela de Busca.
- **Quando a triagem roda:** ao fim de cada rodada do coletor (para todas as organizações) e no app, ao abrir Oportunidades, quando o cliente mudou catálogo, exclusões, UFs, segmentos, porte ou limites.
- **Integrações:** interface comum por provedor (conectar, desconectar, reagir a "oportunidade aprovada" e "data mudou"). Google é o primeiro; Outlook, WhatsApp e webhook ficam como provedores vazios.

## Modelo de dados

### Globais (PNCP e plataforma)

Leitura para qualquer usuário logado; escrita só pelo coletor (service role) ou por admin da plataforma.

| Tabela | Conteúdo | Relações |
|---|---|---|
| `orgaos` | CNPJ, razão social, esfera | — |
| `compras` | Controle PNCP (único), UF, município, modalidade, número, objeto, situação, datas, valor estimado | → `orgaos` |
| `compra_itens` | nº, descrição, quantidade, unidade, valor unitário, lote/grupo, benefício ME/EPP, medidas extraídas | → `compras` |
| `compra_arquivos` | título, tipo, URL do PNCP | → `compras` |
| `compra_editais` | leitura automática do edital: alertas (amostra, comodato, visita técnica), trechos, quais arquivos foram lidos e com que versão das regras; termos das regras de nota achados no texto (`termos`, sem uso desde 29/12/2026) | → `compras` |
| `compra_item_segmentos` | quais segmentos casaram com cada item | → `compra_itens`, `segmentos` |
| `compra_alteracoes` | histórico de mudança de data e situação | → `compras` |
| `segmentos` | nome, palavras-chave, sinônimos, exclusões e, opcional, a regra de produtos (`regra_nota`, JSON; desde 29/12/2026 sem nota nem corte) | — |
| `monitoramento_config`, `monitoramento_compras`, `chat_mensagens`, `serpro_consumo` | robô do monitoramento: chave geral e última rodada; licitações conferidas e hora da última conferência; mensagens do chat do pregão (lê quem tem a licitação no quadro); consultas feitas ao Serpro | → `compras` |
| `compra_eventos`, `compra_acompanhamento` | eventos do PNCP das licitações que estão no Quadro de alguma empresa (mudança de data e de situação, arquivos, resultado dos itens com vencedor e valor), já resumidos pelo coletor, e até onde o histórico de cada licitação foi lido e quando foi conferido | → `compras` |
| `chat_alertas` (por organização, com RLS) | alertas da empresa: um por mensagem do chat (com nível, motivos, prazo lido e visto) ou por evento do PNCP (11.4b) | → `oportunidades`, `chat_mensagens`, `compra_eventos` |
| `coletor_rodadas`, `coletor_erros` | início, fim, fonte (busca ou plano B), contagens, erros por chamada | erros → rodadas |
| `admins_plataforma` | quem é admin | → usuário |

### Por organização (todas com `org_id` e RLS)

| Tabela | Conteúdo | Relações |
|---|---|---|
| `organizacoes` | razão social, CNPJ, porte, plano, UFs, limites do score, controle da triagem (configuração, marca, versão do motor), e-mail diário (ligado, hora) | — |
| `membros`, `convites` | usuário, papel (dono ou membro), preferência de receber o e-mail diário; convites por e-mail | → `organizacoes`, usuário |
| `organizacao_segmentos` | segmentos de interesse | → `segmentos` |
| `organizacao_exclusoes` | termos que a empresa não fornece (opcionalmente por segmento) | → `segmentos` |
| `produtos` | ID do cliente (único na organização), referência, produto, preço proposta, lance mínimo e colunas opcionais | → `segmentos` |
| `produto_arquivos` | catálogo técnico, registro ANVISA (caminho no Storage) | → `produtos` |
| `importacoes` | arquivo, modo, relatório do que entrou, mudou e deu erro | — |
| `oportunidades` | status, motivo do descarte, quem e quando decidiu, prioridade (catálogo, verificar ou segmento), score, contagens de itens (total e por segmento), segmentos, alertas, valor estimado; no quadro: status, próxima ação, prazo, responsável, valor ganho, datas da ata, observações; única por organização e compra | → `compras`, `quadro_status`, `membros` |
| `oportunidade_itens` | item, produto sugerido, nível (compatível ou verificar), score e detalhe do casamento, alertas, lote | → `oportunidades`, `compra_itens`, `produtos` |
| `buscas_salvas` | nome e filtros (palavra-chave, estados, segmentos, período, modalidade, situação, só catálogo); da organização | — |
| `integracoes` | provedor, conta, credenciais cifradas, agenda e pasta-raiz | — |
| `integracao_vinculos` | ID do evento ou da pasta já criados, para não duplicar e poder atualizar | → `oportunidades` |
| `quadro_etapas`, `quadro_status` | colunas do quadro e os status de cada uma: ordem, resultado (andamento, ganha, perdida, sem resultado), status inicial, próxima ação e prazo padrão. As views `quadro_cartoes` e `quadro_status_uso` servem às telas | status → etapa |
| `email_envios` | registro do e-mail diário: um por empresa e por dia, com o resultado | — |
| `monitoramento_consumo` | licitações que contaram no limite mensal de monitoramento da empresa (mês de apuração do Serpro). A view `monitoramento_situacao` mostra cada cartão com a situação do monitoramento | → `compras` |
| `claude_tarefas`, `claude_envios` | tarefa agendada do Claude que a empresa ligou ao site (endereço de disparo, ligada ou não) e o registro de cada disparo (alerta ou teste, licitação, mensagens, mensagens de contexto, motivos, situação, link da sessão, erro). A chave de disparo fica em `privado.claude_chaves`, sem acesso pela API | → `compras`, `chat_alertas` |

As tabelas são criadas na etapa que as usa, não todas de uma vez.

## Telas

- **Públicas:** entrar, cadastrar, recuperar senha, Termos de Uso, Política de Privacidade.
- **Onboarding:** empresa, UFs, segmentos, tabela de preços.
- **Oportunidades** (tela inicial): caixa de entrada e página de detalhe.
- **Quadro:** as licitações aprovadas em colunas, com arrastar, filtros e painel do cartão (com o chat do pregão e a linha do tempo no PNCP).
- **Monitoramento:** as licitações acompanhadas, a hora da última conferência e o chat de cada uma.
- **Sino dos alertas** (menu lateral e topo do celular, em toda a área logada): alertas ainda não vistos (do chat do pregão e dos eventos do PNCP), com som e notificação do navegador.
- **Busca:** filtros e buscas salvas.
- **Catálogo:** tabela editável, importação com pré-visualização, arquivos do produto, exclusões.
- **Dashboard.**
- **Integrações:** Google Agenda e Drive.
- **Configurações:** empresa, UFs, segmentos, triagem (limites do score), alertas do chat (palavras-chave), tarefa do Claude (disparo no alerta urgente e registro dos envios), quadro (colunas e status), notificações, usuários, excluir conta.
- **Admin:** segmentos, rodadas do coletor, organizações, monitoramento (robô, consumo do Serpro e limite de cada empresa).

## Plano em etapas

| # | Etapa | Teste ao fim |
|---|---|---|
| 1 | Base: projeto, banco com RLS, login (e-mail e Google), menu, seed de segmentos e de licitações de exemplo, páginas LGPD | Cadastrar, entrar, ver o app publicado |
| 2 | Onboarding, Configurações, usuários da organização, admin de segmentos | Criar empresa, convidar usuário, editar segmento |
| 3 | Catálogo: tabela, importação Excel/CSV, arquivos, exclusões (com testes da importação) | Importar a planilha real |
| 4 | Coletor do PNCP, plano B, log de rodadas, admin de rodadas | Ver licitações reais entrando a cada 2 horas |
| 5 | Triagem e Oportunidades: caixa de entrada, detalhe, aprovar/descartar (com testes da triagem) | Conferir os casamentos contra a triagem manual |
| 6 | Busca e buscas salvas | Pesquisar e salvar filtros |
| 7 | Dashboard | Conferir cartões e valor estimado |
| 8 | Integrações Google Agenda e Drive | Aprovar e ver evento e pastas criados |
| 9 | E-mail diário, convite por e-mail, excluir conta, testes de RLS, README final | Receber o e-mail; revisão geral |
| 10 | Leitura do edital (`pdftotext`) para os alertas, com os trechos | Alertas de amostra, comodato e visita técnica com o trecho do edital |
| 11 | Monitoramento das licitações (Compras.gov.br e Licitações-e), incluído em 26/11/2026. Estudo e plano em [`MONITORAMENTO.md`](MONITORAMENTO.md), aprovados pelo dono do projeto em 26/11/2026; construção em partes (11.1 a 11.5) aprovada em 10/12/2026; 11.1, 11.2, 11.3 e 11.4 construídas; 11.5 (Licitações-e) deixada de fora em 15/12/2026 | Receber o aviso de uma mensagem do pregoeiro em segundos |
| 12 | Quadro (Kanban) das licitações aprovadas, incluído em 09/12/2026: banco e regras; tela do quadro; campos de ata e editor de colunas | Aprovar uma licitação e acompanhar o cartão pelas colunas, sem nunca ficar "sem etapa" |
| 13 | Proposta e disputa no Compras.gov.br por extensão do navegador, incluída em 15/12/2026. Plano em [`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md), aprovado na mesma data; partes 13.0 (validação) a 13.5. **13.1 (proposta no site) pronta** (decisão 168), com a opção de planilha (decisão 169); **13.2 (extensão: ligar e mostrar) aprovada em 16/12/2026, com as três entregas prontas** (decisão 170: ligação por código, navegadores ligados e padrão das declarações em Configurações; decisão 171: a extensão 0.1.0 e o serviço dela; decisão 172: a conferência com a tela, na 0.2.0), testada pelo dono do projeto num pregão real em 16/12/2026; 13.0 feita em 16/12/2026 (telas de proposta em [`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md); **o portal não tem robô oficial de lances**, decisão 173; o mapa da sala em disputa fica para a 13.4); **13.3 (extensão cadastra e salva no portal) aprovada em 16/12/2026, entrega 1 pronta** (decisão 174), à espera do teste num pregão real; **entrega 3 pronta em 20/12/2026** (decisão 176: o site registra o que a extensão cadastrou e mostra "x de y no portal"); **entrega 2 pronta em 21/12/2026** (decisão 177: a extensão 0.5.0 marca o termo e as declarações pelo padrão e passa as páginas); as três à espera do teste num pregão real; **13.4 (acompanhar a disputa) aprovada e pronta em 22/12/2026** (decisão 178: a extensão 0.6.0 lê a sala de disputa e mostra o piso ao lado; só no painel, nada vai ao site), **vista funcionando numa disputa real em 23/12/2026**; no mesmo pregão o cadastro (13.3) funcionou em parte, e a 0.6.1 corrige o clique de abrir o item (decisão 179), à espera de novo teste | Preparar a proposta no site, ver a extensão preencher a tela do portal e acompanhar a disputa |
| 14 | Nota do segmento em 3 camadas ligada ao site (15/12/2026): regra no segmento, coletor, triagem, telas e dicionário produto → nome-padrão. Estudo em [`BUSCA-POR-SEGMENTO.md`](BUSCA-POR-SEGMENTO.md) | **A nota saiu do site em 29/12/2026 (decisão 180):** em Oportunidades aparece toda licitação com item de palavra-chave ou de nome de produto do segmento, ou com termo forte no objeto. Ficaram a regra de produtos, a busca pelos nomes-padrão e o dicionário produto → nome-padrão |
| 15 | Regra de produtos em Laparoscopia, Cirurgia Geral e Histeroscopia (29/12/2026), pedida pelo dono do projeto depois da Urologia. Estudo em [`BUSCA-POR-SEGMENTO.md`](BUSCA-POR-SEGMENTO.md) | Marcar um desses segmentos em Configurações e ver as licitações dele em Oportunidades: pregão federal de histeroscópio aparece; manutenção e material odontológico não |

## Decisões aprovadas

1. **Data da disputa** = `dataEncerramentoProposta` do PNCP (fim do recebimento de propostas, abertura da sessão), interpretada em `America/Sao_Paulo`.
2. **Modalidades coletadas:** Pregão Eletrônico e Dispensa Eletrônica, com filtro por modalidade.
3. **O que vira oportunidade:** toda licitação nas UFs do cliente que case com o catálogo **ou** com os segmentos dele; as de catálogo aparecem no topo.
4. **Status "Disputada"** é calculado (aprovada com data de disputa passada), não gravado. Gravados: nova, aprovada, descartada, ganha, perdida.
5. **Google Agenda:** agenda principal por padrão, com campo para informar o ID de outra agenda (o escopo `calendar.events` não lista agendas).
6. **Google Drive:** o app cria a pasta-raiz (nome configurável); o cliente pode movê-la depois. Escolher pasta existente fica para depois.
7. **Agendador:** GitHub Actions (repositório público, sem custo de minutos). Atenção: em repositório público, o GitHub desativa workflows agendados após 60 dias sem atividade no repositório.
8. **Infra:** projetos Supabase e Vercel criados pelo Claude nas contas do dono do projeto.

## Decisões tomadas na etapa 2

9. **Um usuário, uma organização:** o banco tem a restrição `membros_user_id_unico`. Para
   permitir mais de uma organização por usuário no futuro, basta removê-la e adicionar um
   seletor de organização.
10. **Papéis:** `dono` (responsável, quem criou a organização) e `membro`. Só o dono altera
    dados da empresa, estados, segmentos e usuários.
11. **Convites por link:** o convite fica vinculado ao e-mail; quem entra com esse e-mail,
    já confirmado, pode aceitar. Desde a etapa 9 o convite também vai por e-mail (decisão 95).
12. **CNPJ único:** cada CNPJ pertence a uma organização. Quem tentar cadastrar um CNPJ já
    usado é orientado a pedir convite ao responsável.
13. **Nome e e-mail do membro** são copiados para `membros` na entrada, porque `auth.users`
    não é visível ao cliente.
14. **Admin sem empresa** acessa o painel Admin normalmente, mas precisa passar pelo
    onboarding para usar as telas de cliente.

## Decisões tomadas na etapa 3

15. **Qualquer membro mantém o catálogo** (produtos, importação, arquivos, exclusões), não só
    o responsável. Dados da empresa e usuários continuam só com o responsável.
16. **Planilhas sem o pacote `xlsx` do npm:** ele está parado na versão 0.18.5, com
    vulnerabilidades conhecidas (as correções só saem pelo CDN do SheetJS). Usamos
    `read-excel-file`, `write-excel-file` e `papaparse`.
17. **A planilha é lida no navegador** para a prévia, e as células seguem para o servidor,
    que valida tudo de novo com o mesmo código antes de gravar.
18. **Importação atômica** pela função `importar_produtos` do banco. O id interno do produto
    não muda numa atualização, então arquivos e vínculos futuros (oportunidades) se mantêm.
19. **ID repetido na planilha:** nenhuma das linhas repetidas entra, para não gravar a errada.
20. **"Substituir tudo" preserva** os produtos cujas linhas vieram com erro (não exclui por
    causa de um erro de digitação) e exige confirmar a quantidade a excluir.
21. **Upload direto do navegador para o Storage**, porque a Vercel limita o corpo das
    requisições a 4,5 MB. Pelo mesmo motivo a importação aceita até 5.000 produtos por vez.
22. **Edição de produto numa página própria**, não em células da tabela: funciona melhor no
    celular e comporta os campos opcionais e os arquivos.
23. **Busca do catálogo** ainda diferencia acentos ("canula" não acha "cânula"). A busca sem
    acento entra na etapa 6, junto com a busca de licitações.

## Decisões tomadas na etapa 4

24. **Descoberta pela busca, com filtro por itens.** A busca do PNCP enxerga a descrição dos
    itens; depois de baixar os itens, só fica o edital com pelo menos um item que case com
    algum segmento. O edital descartado fica gravado sem itens (`area_saude = false`), só
    para não ser baixado a cada rodada.
25. **Edital sem itens ainda fica invisível** (`area_saude` nulo) até a API de itens responder.
26. **Plano B só quando a busca falha:** ele precisa paginar todas as contratações abertas
    (centenas de chamadas) e filtra pelo objeto, então é mais pesado e menos preciso.
27. **Gravação por função do banco** (`coletor_gravar_compra`): uma transação por edital, com
    histórico de mudança de situação e de data. Itens são atualizados no lugar, mantendo o
    id (as oportunidades da etapa 5 vão apontar para eles).
28. **Casamento de termos por palavras inteiras e próximas**, sem preposições e no singular,
    em `src/lib/texto`. É a base da triagem da etapa 5.
29. **Sinônimos genéricos removidos do seed** (ex.: "trocar", "material de consumo", "age",
    "laboratório"): deixavam passar editais fora da saúde.
30. **Chave de serviço do Supabase só no GitHub Actions**, como segredo. O app web continua
    usando apenas a chave pública.

31. **Na descrição de um item, o casamento não exige palavras próximas.** A primeira rodada
    real descartou editais de seringas e aventais porque muitos órgãos usam o formato do
    catálogo federal, com as palavras do termo distantes. A proximidade ficou só para
    textos longos.
32. **Reclassificação automática:** cada compra guarda um resumo da regra com que foi
    classificada (`classificacao_versao`). Se os segmentos ou o casamento mudam, a rodada
    seguinte baixa os itens de novo e reclassifica, inclusive o que foi descartado. (Desde
    15/12/2026 a licitação da saúde é reclassificada pelos itens guardados: decisão 166.)
33. **Busca com 2 chamadas simultâneas e segunda passada** nos termos que falham.
34. **Falha no banco não encerra a rodada:** gravações são repetidas e, se uma falhar de
    vez, a compra fica para a próxima rodada.
35. **Quedas de conexão contam à parte:** até 10 tentativas com espera curta, sem gastar as
    4 tentativas das falhas lentas (ver "O que a API do PNCP mostrou").
36. **Vocabulário dos segmentos ajustado com dados reais.** Dos 78 editais descartados na
    rodada de 22/11/2026, 22 eram da saúde: os itens usavam nomes que nenhum segmento
    conhecia ("maca clínica", "adesivo cirúrgico", "monitor multiparâmetro", "marca-passo"
    com hífen). Entraram 29 sinônimos (migration `segmentos_vocabulario`), testados contra
    esses itens antes de gravar. Outros 3 só esperavam a reclassificação da decisão 32. Os
    53 restantes continuam fora, como devem: cozinha, obras, limpeza, veterinário,
    manutenção, medicina do trabalho, odontologia.
37. **Odontologia fica fora.** A taxonomia da especificação não tem segmento odontológico;
    por isso instrumental e equipamento de dentista são descartados, e o segmento de
    equipamentos ganhou a exclusão "odontológico". Se for de interesse, basta criar o
    segmento em Admin > Segmentos.
38. **Lista de Oportunidades mostra as 200 disputas mais próximas** e avisa quando há
    mais. Filtros e paginação entram com a triagem (etapa 5). Valor estimado zero no PNCP
    aparece como "não informado" (o órgão não informou ou o valor é sigiloso).
39. **Aviso de navegação instantânea no modo de desenvolvimento.** O `next dev` acusa
    "uncached data outside of Suspense" em todas as páginas logadas: elas leem a sessão e
    depois o banco, cobertas só pelo `loading.tsx` do grupo `(app)`. É um aviso (nível
    `warning`, só em desenvolvimento): o build passa e a navegação mostra o esqueleto
    enquanto os dados chegam. O ajuste fino (um `<Suspense>` por bloco da página, como
    descreve `node_modules/next/dist/docs/01-app/02-guides/instant-navigation.md`) fica
    para a etapa 5, quando a tela de Oportunidades for refeita.
40. **A busca tem teto de tempo próprio** (60% da rodada) e a lista de termos gira a cada
    rodada. Com 294 termos a busca leva uns 20 minutos num dia normal; sem o teto, num dia
    ruim ela consumiria a rodada inteira e nenhum item seria baixado. Os termos que não
    couberem ficam para a rodada seguinte, que começa a lista de outro ponto.

## Decisões tomadas na etapa 5

41. **O motor lê tudo do nome do produto.** O catálogo real que serviu de base (129 produtos)
    não tinha palavras-chave, medidas nem segmento preenchidos: só o nome, com marca,
    fabricante, medidas e frases de embalagem. O motor separa as palavras que definem o
    produto, descobre as marcas pelo próprio catálogo ("MARCA: X / FABRICANTE: Y") e lê as
    medidas do nome. Palavras-chave e o campo de medidas, quando existem, somam.
42. **O item precisa ser do mesmo tipo do produto.** Na primeira calibração, com 117 mil
    itens reais, "ter palavras em comum" dava 428 itens compatíveis, quase todos errados
    ("cateter intravenoso com agulha" casando com "agulha de punção"). A regra passou a ser:
    a primeira palavra da descrição do item tem de estar no nome do produto, e o tipo do
    produto tem de estar no começo do item. Resultado: 33 compatíveis, quase todos certos.
43. **A medida ajusta o score do texto, não soma pontos.** Somando, uma medida igual
    compensava um texto fraco ("cateter venoso 4 Fr" para "cateter duplo J 4 Fr").
    Medida diferente nunca é "compatível": fica para verificar, com a diferença explicada.
44. **Três níveis de oportunidade:** item compatível com o catálogo (prioridade 3), só itens
    a verificar (2) e só segmento de interesse (1). A lista mostra nessa ordem.
45. **Limites padrão do score: 60 (compatível) e 50 (verificar)**, ajustáveis em
    Configurações > Triagem. Com 40 para verificar entrava ruído demais.
46. **A triagem roda em lotes e sabe o que falta.** Cada compra tem `conteudo_alterado_em`
    e cada organização uma marca (`triagem_marca`): só é triado o que mudou depois da marca.
    Gatilhos no banco marcam a triagem como desatualizada quando catálogo, exclusões,
    segmentos, estados, porte ou limites mudam, e ela recomeça.
47. **Quem executa:** o coletor, ao fim de cada rodada (chave de serviço), e o app, com a
    sessão do usuário, quando a empresa mudou algo, ao abrir Oportunidades, com andamento na
    tela. As mesmas funções do banco atendem os dois e conferem a permissão. Assim a chave
    de serviço continua só no GitHub Actions (decisão 30) e o cliente não espera 2 horas
    para ver o efeito de uma mudança no catálogo.
48. **Mudança de configuração no meio de um lote não grava resultado velho:** o lote leva o
    instante da configuração com que foi calculado; se a organização mudou algo, a gravação
    é recusada e o lote é refeito.
49. **Decisão do cliente é preservada.** Uma oportunidade nova que deixa de casar some; uma
    já aprovada ou descartada fica (sem itens), para não apagar o histórico.
50. **O cliente não escreve nas tabelas de oportunidade:** só lê. Triagem e decisão passam
    por funções do banco (`triagem_gravar`, `decidir_oportunidade`), que conferem que o item
    é da compra, o produto é da organização e a compra é de um estado atendido.
51. **Lote pelo começo da descrição** ("LOTE 1 - ...", "GRUPO 2 - ...", "(L3) ..."), já que o
    PNCP não informa o lote do item. Sem isso na descrição, não há alerta de lote.
52. **"Disputada" não é gravado:** é a aprovada cuja data de disputa passou (decisão 4).
    Ganha e Perdida só podem ser marcadas depois da data.
53. **Valor estimado da oportunidade** = soma de quantidade x valor de referência dos itens
    compatíveis. O valor pelo lance mínimo aparece no detalhe e será a base do Dashboard.
54. **Páginas de Oportunidades em blocos (`<Suspense>`):** o título aparece na hora e a lista
    chega em seguida. Com isso o aviso de navegação do `next dev` (decisão 39) não aparece
    mais nessas duas páginas; as demais continuam como estavam.
55. **Calibração com dados reais antes de publicar:** uma organização temporária com cópia
    do catálogo e todos os estados, os 117 mil itens baixados para um arquivo local e o
    motor rodado sobre eles a cada ajuste. A organização temporária foi apagada no fim.
56. **Sigla "rtu" removida da Urologia.** Na primeira triagem real, uma licitação de
    eletrônica apareceu como Urologia porque um item citava "Modbus RTU". Siglas curtas que
    têm outro sentido fora da saúde não devem ser sinônimo de segmento.
57. **Itens dos segmentos pintados no detalhe** (pedido do dono do projeto em 24/11/2026,
    incluído na especificação). Uma cor por segmento de interesse da empresa, pela ordem dos
    segmentos; a etiqueta com o nome acompanha a cor, para não depender só dela. Os itens
    dos segmentos são carregados à parte, sem o limite de 300 da lista geral, e o filtro
    "Só dos meus segmentos" troca na própria tela, sem recarregar.
58. **Contagem por segmento gravada na oportunidade** (`itens_por_segmento`), para o cartão
    da lista mostrar uma etiqueta colorida por segmento com a quantidade de itens (pedido
    em 24/11/2026). A triagem já sabia a contagem; antes gravava só o total. Contar na hora
    da listagem exigiria reaplicar as exclusões da empresa em milhares de itens a cada
    abertura da tela. A versão do motor passou para 2, o que refaz a triagem de todas as
    organizações na próxima rodada ou ao abrir Oportunidades.

## Decisões tomadas na etapa 6

59. **Busca por índice de texto do Postgres, não por trigramas.** O plano falava em `pg_trgm`,
    mas o banco já estava com 102 MB em três dias de coleta e um índice de trigramas sobre
    146 mil descrições ocuparia quase o tamanho da tabela. O índice de texto
    (`to_tsvector('simple', ...)` sobre o texto sem acento) ficou com 13 MB e responde em
    0,2 a 0,6 s. A busca por começo de palavra cobre plural e variações ("cateter" acha
    "cateteres") sem depender de dicionário de idioma.
60. **Todas as palavras no mesmo item (ou no objeto).** "cateter duplo j" não acha uma
    licitação que tem "cateter" num item e "duplo" em outro. Palavras de ligação saem da
    consulta; palavras de até 2 letras valem inteiras ("j" não acha "jelco").
61. **A busca cobre todas as licitações da saúde, inclusive de outros estados e com disputa
    passada.** O padrão da tela é: estados da empresa, de hoje em diante.
62. **Filtros no endereço da página.** A tela é um formulário comum (GET): funciona sem
    JavaScript, o link pode ser compartilhado e a busca salva guarda os mesmos filtros.
63. **Buscas salvas são da organização**, não do usuário, e guardam "hoje" como "hoje" (não
    a data do dia em que foram salvas). Limite de 30 por organização.
64. **"Só com itens do meu catálogo" usa as oportunidades já triadas** (estados da empresa,
    disputa futura). Triar sob demanda licitações de outros estados ficou fora.
65. **Licitação que não é oportunidade tem página própria** (`/busca/licitacao/[id]`), com o
    mesmo componente da oportunidade, sem ações e sem itens do catálogo.
66. **Busca do catálogo sem acento** por uma coluna gerada (`produtos.busca`), com as
    palavras do ID, da referência, do nome e da marca em minúsculas e sem acento. Fecha a
    decisão 23.
67. **Retenção dos itens (aprovada em 24/11/2026).** O coletor traz cerca de 200 licitações
    e 12 mil itens por dia. Quase todo o espaço é dos itens (0,64 KB cada, com índices e
    segmentos): uns 7,7 MB por dia. O plano gratuito do Supabase tem 500 MB e, sem limpeza,
    encheria em cerca de dois meses. Regra: ao fim de cada rodada o coletor chama
    `coletor_remover_itens_antigos`, que apaga os itens das licitações com disputa encerrada há
    mais de N dias que nenhuma organização aprovou (nem marcou como ganha ou perdida). Ficam a
    licitação (objeto, datas, situação, arquivos), as oportunidades e as decisões; a página de
    detalhe avisa que a lista completa está no PNCP. A função só pode ser chamada com a chave
    de serviço, recusa menos de 15 dias e limpa no máximo 200 licitações por rodada.
    - **Por que 30 dias, e não os 90 cogitados:** uma licitação fica no banco cerca de 12 dias
      antes da disputa mais os N dias depois. Com 90 dias seriam (12 + 90) × 7,7 ≈ 785 MB, mais
      do que o plano inteiro. Com 30 dias, (12 + 30) × 7,7 ≈ 323 MB.
    - **O que continua crescendo:** o cabeçalho e os arquivos de cada licitação (uns 0,65 MB
      por dia, 235 MB por ano) nunca são apagados. Com 30 dias de retenção, o plano gratuito
      deve durar de 6 a 8 meses, em vez de 2. Quando apertar, as saídas são: reduzir os dias
      (`COLETOR_DIAS_DE_RETENCAO`), apagar também as licitações antigas que não viraram
      oportunidade de ninguém, ou mudar de plano (decisão do usuário: avaliar o plano pago
      quando chegar a hora).
    - **Disputa remarcada:** se uma licitação já limpa reaparece com disputa futura, o coletor
      baixa os itens de novo e a marca `itens_removidos_em` é apagada.
    - A limpeza não muda `conteudo_alterado_em`, então não dispara triagem de novo.

## Decisões tomadas na etapa 7

68. **O Dashboard só conta o que a empresa aprovou.** Disputada = aprovada, ganha ou perdida
    com a data da disputa já passada; agendada = aprovada com disputa futura. São as mesmas
    regras das abas "Disputadas" e "Agendadas" de Oportunidades, então os números batem
    (com o período "Tudo").
69. **Valor em disputa = quantidade × lance mínimo, só nos itens "compatível"** das
    agendadas. Itens "verificar" não entram, porque o casamento ainda não foi conferido por
    ninguém. O cálculo é feito na consulta (view `oportunidades_aprovadas`, com
    `security_invoker`), então acompanha a tabela de preços na hora: mudou o lance mínimo,
    mudou o valor. Agendada sem item compatível conta na quantidade e soma zero; o cartão
    avisa quantas são.
70. **Um filtro de período só, sobre a data da disputa, para tudo** (cartões, gráficos e
    lista). Atalhos: últimos 12 meses (padrão), este mês, este ano e tudo, mais datas livres.
    "Últimos 12 meses" vai do começo do mês de 11 meses atrás **em diante**, sem data final,
    para as agendadas aparecerem no padrão. A tela escreve o período por extenso ("Disputas
    de 01/12/2025 em diante"). O período fica no endereço, como na Busca.
71. **Agendada suspensa, revogada ou anulada continua na conta**, como manda a especificação
    (agendada = aprovada com disputa futura), mas a tela avisa quantas são e a lista de
    próximas disputas mostra a situação. Para tirar da conta, o cliente desfaz a aprovação.
72. **Gráficos sem biblioteca:** colunas e barras em HTML e CSS, renderizadas no servidor.
    Por mês (colunas empilhadas, até 12 meses, no horário de Brasília, com os meses vazios
    preenchidos) e por estado (barras, os 8 maiores e "Outros"). Duas cores conferidas para
    daltonismo e contraste (`--grafico-disputadas`, `--grafico-agendadas`), legenda, total na
    ponta de cada barra, detalhe ao passar o mouse ou focar com o teclado, e "Ver em tabela"
    com os mesmos números.
73. **A agregação é feita no app** (`src/lib/dashboard/resumo.ts`), a partir das linhas da
    view: uma empresa aprova dezenas ou centenas de licitações, não milhares, e assim a regra
    fica coberta por testes unitários. Há um teto de 10 mil linhas por consulta.

## Ajuste do coletor depois da etapa 7 (25/11/2026)

74. **A conferência das licitações conhecidas passou do detalhe para a busca.** O detalhe
    (`/api/consulta/v1/orgaos/...`) tem um limite de requisições baixo: chamado a partir do
    GitHub Actions, respondia 429 ("Limite de requisições excedido") em quase tudo. Numa
    rodada, 395 de 400 conferências falharam, depois de 22 minutos de tentativas, e isso
    vinha acontecendo havia pelo menos um dia: mudanças de situação demoravam a aparecer.
    A busca do portal aceita o número de controle entre aspas, com `status=todos`, e devolve a
    licitação em qualquer situação (suspensa, revogada, anulada). Várias de uma vez:
    `"A" OR "B" OR ...`. O coletor confere em **lotes de 20 controles por chamada**: 400
    conferências viram 20 chamadas, numa API que não bloqueia o GitHub. Conferido na API real
    com 25 controles: voltaram os 23 existentes e nenhum estranho.
75. **O detalhe só entra para o que a busca não conhece**, um por vez, para descobrir se a
    licitação foi excluída. A API de consulta (detalhe e plano B) ganhou uma fila própria,
    com 1,2 s entre chamadas, e espera longa depois de um 429 (5 s, 10 s, 20 s). Depois de
    três recusas seguidas, a rodada para de chamar o detalhe e avisa no resumo. O limite
    exato do PNCP não é publicado e não foi possível medi-lo a partir do GitHub; a fila lenta
    é uma margem de segurança, e o plano B (que também usa a consulta) pode continuar lento
    quando a busca estiver fora do ar.
76. **Licitação excluída do PNCP** (o detalhe responde 410, "A contratação informada foi
    excluída") é marcada com a **situação 99**, um código nosso (o PNCP usa de 1 a 4), pela
    função `coletor_marcar_excluida` (só a chave de serviço). Ela continua no banco, aparece
    como "Excluída do PNCP" nas telas, entra no histórico de alterações e deixa de ser
    conferida. A resposta 410 não conta como erro da rodada.

## Decisões tomadas na etapa 8

77. **Uma conta do Google por empresa**, conectada pelo responsável e usada nas aprovações de
    qualquer membro (tabela `integracoes`, uma linha por provedor). OAuth próprio da
    integração, separado do "Entrar com Google" do Supabase; o mesmo cliente OAuth serve aos
    dois.
78. **Sem SDK do Google:** chamadas REST diretas (token, eventos da Agenda, arquivos do
    Drive), que rodam igual na Vercel e no GitHub Actions e são testadas com um Google falso.
79. **Token cifrado com chave derivada do segredo do cliente OAuth** (AES-256-GCM, HKDF).
    Evita mais um segredo para cadastrar em dois lugares; o token já seria inútil sem o
    segredo do cliente. Custo: trocar o segredo no Google obriga a reconectar.
80. **Quem escreve o quê:** conectar, configurar e desconectar são funções do banco, só para
    o dono. O membro lê a integração (o app precisa do token cifrado para agir quando ele
    aprova) e só atualiza o estado do uso (`pasta_raiz_id`, `erro`). Os vínculos
    (`integracao_vinculos`) são gravados pelo app com a sessão do membro.
81. **Reservar antes de criar.** O vínculo entra no banco como "pendente" (único por
    oportunidade, provedor e tipo) antes da chamada ao Google; é isso que impede duplicar.
    Uma reserva sem resultado há mais de 90 segundos é retomada.
82. **O evento acompanha a licitação por uma assinatura do conteúdo** (data, itens, alertas,
    situação): mudou, atualiza. A especificação pede a atualização quando a data muda; o
    resto vem junto. Se o evento foi apagado da agenda, é recriado na atualização.
83. **Sair de "aprovada" remove o evento** (desfazer ou descartar), para a agenda não ficar
    com disputa que a empresa desistiu. As pastas ficam. A especificação não trata do caso.
84. **A pasta do Drive não é renomeada nem movida quando a data muda** (o nome leva o dia e o
    mês, e ela fica na pasta do mês original): o cliente pode já ter organizado os arquivos.
85. **Título do evento e nome da pasta:** "PE" para pregão, como na especificação;
    "Dispensa" para dispensa eletrônica. Quando o número do PNCP já traz o ano ("0975/26"),
    ele não é repetido.
86. **Sincronização em dois lugares, com o mesmo código** (`src/lib/integracoes/sincronizar.ts`):
    no app, na hora, com a sessão do usuário (evento e pastas dentro da requisição; arquivos
    do edital depois da resposta, por até 45 segundos, com limite de 25 MB por arquivo); e
    no coletor (`pnpm integracoes`), a cada rodada, com a chave de serviço, para acompanhar as
    mudanças de data detectadas no PNCP e terminar os envios (limite de 150 MB por arquivo).
    Por isso as credenciais do Google ficam também no GitHub Actions.
    O link da oportunidade na descrição do evento fica gravado no vínculo: o coletor, que não
    sabe o endereço do app, reaproveita esse link. Sem isso, app e coletor montavam descrições
    diferentes e um "corrigia" o evento do outro a cada rodada (visto em produção em 25/11/2026).
87. **Acesso revogado para de insistir:** a integração guarda o erro, o coletor a ignora e a
    tela pede para conectar de novo. O botão "Sincronizar" tenta e, se der certo, limpa o erro.
88. **Agenda escolhida pelo ID** (decisão 5): em branco, a principal. O evento guarda em qual
    agenda foi criado; trocar a agenda nas preferências vale para os próximos.

## Decisões tomadas na etapa 9

89. **Agendador do e-mail diário: um workflow próprio no GitHub Actions, de hora em hora**
    (`email-diario.yml`, minuto 7), separado do coletor (que roda a cada 2 horas e pode levar
    meia hora). A hora é da empresa, no horário de Brasília; o envio sai na primeira execução
    depois dela. A chave de serviço continua só no GitHub: o app web não lê dados de outras
    empresas. A Vercel gratuita só agenda uma vez por dia, por isso não serve aqui.
90. **O que entra no e-mail:** oportunidades novas (status "nova", prioridade de 1 a 3, ainda
    por disputar, fora as revogadas, anuladas e excluídas) criadas desde o último e-mail.
    Primeiro e-mail: últimas 24 horas. Depois de dias sem envio: no máximo 72 horas, para não
    despejar um mês de uma vez. Até 15 no corpo; o resto fica no link da lista.
91. **Dia sem oportunidade nova não gera e-mail** (registro "vazio"). Escolha do Claude, a
    confirmar com o dono do projeto: e-mail vazio todo dia ensina a pessoa a ignorar o aviso.
92. **Um registro por empresa e por dia, criado antes de enviar** (`email_envios`, único por
    empresa, tipo e dia). O `criado_em` dele, no relógio do banco, fecha a janela: o que
    chegar depois fica para o dia seguinte e uma nova tentativa usa a mesma janela. Enquanto
    não termina, o registro fica como "erro" ("O envio não foi concluído."), e o agendador
    tenta de novo na hora seguinte. A chave de idempotência do Resend
    (`diario/{empresa}/{dia}/{pessoa}`) evita que alguém receba duas vezes.
93. **Duas chaves de liga e desliga:** a empresa (responsável) liga ou desliga e escolhe a hora;
    cada pessoa escolhe se recebe (`membros.recebe_email_diario`, a única coluna de `membros`
    que o próprio usuário altera). Um e-mail por pessoa, sem expor os endereços dos colegas.
94. **Resend por REST, sem SDK,** como no Google: o mesmo código roda na Vercel (convite e
    e-mail de teste) e no GitHub Actions (e-mail diário) e é testado com um Resend falso. Sem
    `RESEND_API_KEY` o app funciona e avisa. Sem domínio verificado, o Resend só entrega para
    o e-mail da própria conta: o app traduz esse erro e mantém o link do convite para copiar.
95. **O convite por e-mail não substitui o link:** o convite é criado primeiro e o link
    continua na tela; o e-mail é um acréscimo que pode falhar sem perder o convite.
96. **E-mail de teste** pelo botão em Notificações: usa a sessão de quem clicou (RLS), vai só
    para essa pessoa e não mexe no registro do dia.
97. **Excluir a conta é uma função do banco** (`excluir_conta`, com a confirmação "EXCLUIR"):
    o responsável leva a empresa junto, em cascata; o membro só sai. O app apaga antes os
    arquivos do Storage (pela lista do banco e pela pasta da empresa) e, depois, pede ao Google
    para invalidar o acesso. As outras pessoas da empresa ficam com o login, sem empresa.
    Transferir a empresa para outro responsável fica como ponto de extensão.
98. **Teste de cobertura do RLS** (`rls_z_cobertura.sql`): em vez de depender de lembrar de
    cada tabela, confere a estrutura inteira (RLS ligado, regras existentes, visitante sem
    permissão, views com `security_invoker`, funções com `search_path` fixo, regras por
    `org_id`). As mesmas consultas foram rodadas na produção em 26/11/2026, sem achados.

## Medição da etapa 10.0: texto dos editais (26/11/2026)

Antes de construir a etapa 10, medimos uma amostra real: 60 licitações abertas da área da
saúde (as 8 oportunidades da primeira empresa e 52 sorteadas), 121 arquivos do PNCP, texto
extraído com `pdftotext`. Nada foi gravado no banco.

- **Texto legível: 59 de 60 licitações.** A que faltou foi erro do próprio PNCP ao baixar
  (HTTP 422). Dos 120 arquivos baixados, 104 eram PDF, 13 ZIP (quase sempre com PDFs dentro;
  um com páginas HTML) e 3 DOCX. Só 11 arquivos eram imagem digitalizada, e em todos os casos
  outro documento da mesma licitação tinha texto.
- **A palavra "amostra" sozinha não serve de alerta:** aparece em 50 das 59 (85%), quase
  sempre em cláusula padrão ("caso o termo de referência exija", lista de infrações) ou na
  descrição de produto ("volume de amostra sanguínea").
- **Frases inteiras separam bem os casos claros.** Com regras como "será exigida amostra",
  "deverá apresentar amostra no prazo de N dias", "as amostras deverão ser entregues em" e
  "não há exigência de amostra": 18 editais (31%) exigem, 3 (5%) dizem que não exigem, 29
  (49%) só citam e 9 (15%) não citam. Lidos um a um, 16 dos 18 "exige" estavam certos e 2
  eram modelos com campo em branco; os 3 "não exige" estavam certos. Há exigência real que as
  regras não pegam (achamos uma em três editais conferidos e corrigimos a regra), então o
  grupo "só cita" continua precisando do trecho para a pessoa conferir.
- **O alerta atual (objeto e itens) erra:** marcou "amostra" em 10 das 60, nenhuma delas entre
  as que exigem, e uma em que o edital diz que não há exigência. Das 18 que exigem, não
  marcou nenhuma.
- **Comodato é um alerta bom:** 10 editais citam (17%) e, nos 7 com "em regime de comodato" e
  variações, todos tratavam de comodato de verdade. O alerta atual não marcou nenhum.
- **Visita técnica ou vistoria:** 18 citam (31%); 7 dizem que não é exigida, 2 parecem exigir
  (um deles é cláusula condicional).
- **Exclusiva ME/EPP pelo texto não compensa:** 77% dos editais citam, e o PNCP já informa o
  benefício item a item.
- **Lote:** 26% citam "lote N" ou "grupo N" no texto. Não medimos se dá para ligar itens a
  lotes; continua sem promessa.
- **Peso:** edital e termo de referência somam 1,1 MB na mediana (3,1 MB na média, 25 MB o
  maior) e 61 páginas na mediana. O texto tem 240 KB em média (65 KB comprimido); os trechos
  dos alertas, cerca de 2 KB. Baixar leva 3,7 s por licitação em média e extrair, 0,3 s.
- **Conta do banco:** guardar o texto inteiro das cerca de 1.700 licitações abertas daria
  uns 400 MB brutos, num banco que hoje tem 124 MB e limite de 500 MB. Guardar só os trechos
  dá poucos MB.

## Decisões tomadas na etapa 10

99. **Só os trechos são guardados** (decisão do dono do projeto, 26/11/2026): o texto inteiro
    do edital é lido na memória do coletor e descartado. A coluna `compras.texto_edital`,
    prevista no início e nunca usada, saiu. Consequência aceita: não dá para pesquisar dentro
    dos editais na Busca.
100. **O sistema nunca afirma que o edital não exige** (decisão do dono do projeto,
    26/11/2026). Há dois níveis: "exige" (frase clara) e "cita" (a pessoa confere). A frase
    "não há exigência de amostra" entra como citação, com o trecho na frente dos outros.
    Edital lido sem nenhuma citação não gera aviso de "nada encontrado": a ausência de alerta
    não é uma garantia. Os textos estão em `src/lib/triagem/alertas.ts` e têm teste que
    proíbe "não exige", "sem exigência" e "dispensa".
101. **A leitura é global, não por empresa:** uma linha por licitação em `compra_editais`,
    feita pelo coletor, como os outros dados do PNCP. A triagem de cada empresa não muda: os
    alertas do edital são combinados com os da triagem na hora de mostrar (lista, detalhe,
    e-mail diário e evento da agenda), pela view `oportunidades_lista`. O alerta do edital
    substitui o do mesmo tipo vindo do objeto; nenhum alerta some.
102. **Quais arquivos:** os do tipo Edital, Termo de Referência e Aviso de Contratação Direta
    (até 8, 40 MB cada). Sem nenhum deles, lê o que houver. Na medição, incluir os outros
    anexos quase não mudou o resultado.
103. **Formatos:** PDF pelo `pdftotext` (pacote `poppler-utils`), DOCX, ODT, HTML, texto puro e
    ZIP com esses formatos dentro (biblioteca `fflate`). Imagem digitalizada fica "sem texto":
    OCR está fora do MVP. Arquivo de fora não é confiável: há limite de tamanho e de
    quantidade, o endereço tem de ser `https` do `pncp.gov.br`, e o `pdftotext` roda sem as
    variáveis de ambiente do coletor (onde está a chave de serviço).
104. **Regras por frase, com versão** (`src/lib/edital/regras.ts`, `VERSAO_DAS_REGRAS`): as
    mesmas da medição. Quando a versão sobe, os editais abertos são relidos. Visita técnica
    nunca sobe para "exige": na medição, as frases que pareciam exigir eram condicionais.
105. **Quando relê:** arquivo novo na licitação (a assinatura da lista de arquivos muda), regra
    nova ou falha anterior (até 5 tentativas, com 3 horas de intervalo). Só licitações
    abertas, dos segmentos atendidos; primeiro as que já são oportunidade de alguma empresa.
106. **Falha do PNCP não apaga o que se sabia:** se nada foi baixado e já havia uma leitura boa,
    os alertas dela ficam. Três licitações seguidas sem nenhum arquivo entregue param o passo
    (o PNCP está fora do ar) e essas falhas não contam como tentativa.
107. **Passo próprio no workflow do coletor** (`pnpm editais`, depois da triagem e antes das
    integrações), com 10 minutos por rodada; o que não couber fica para a próxima. A entrada
    `editais_minutos` do disparo manual serve para a primeira carga.
108. **Lote continua fora:** não medimos se o texto do edital permite ligar itens a lotes.

## Decisões tomadas na etapa 12 (quadro)

110. **O quadro é das oportunidades aprovadas, não um cadastro à parte.** O cartão é a própria
    linha de `oportunidades`, com campos novos. Decisão do dono do projeto (09/12/2026): só
    entra o que for aprovado no site; a planilha do Kanban antigo segue em paralelo e a
    importação é um segundo passo.
111. **Dois níveis, como no Kanban de referência:** coluna (`quadro_etapas`) e status
    (`quadro_status`). Cada empresa tem os seus, a partir de um padrão de 8 colunas e 27
    status criado junto com a empresa. O status "A verificar" do Kanban antigo ficou de fora,
    por decisão do dono do projeto.
112. **"Sem etapa" é impossível por construção,** em três camadas: (a) `quadro_status.etapa_id`
    é obrigatório e aponta para uma coluna da mesma empresa; (b) coluna com status e status
    com cartões não são apagados (chave estrangeira sem cascata); (c) `oportunidades` tem um
    CHECK que exige status do quadro para aprovada, ganha e perdida, e o proíbe para nova e
    descartada. Um gatilho coloca a aprovada no status inicial antes de o CHECK reclamar, de
    modo que nem uma gravação direta na tabela cria cartão solto.
113. **Situação e status andam juntos por gatilho** (`privado.oportunidade_no_quadro`). Mudou o
    status do quadro: a situação (aprovada, ganha, perdida) acompanha o "resultado" do status.
    Mudou a situação pelos botões antigos: o cartão vai ao status inicial ou ao primeiro status
    de ganha ou de perdida. Assim `decidir_oportunidade` não precisou mudar e o Dashboard
    continua lendo a mesma coluna.
114. **Resultado "sem resultado"** (não participado, apenas consulta, via distribuidor,
    cancelado, revogado após a disputa): a oportunidade continua "aprovada" no banco, mas sai
    dos números do Dashboard (disputadas, agendadas e valor em disputa). "ATA vencida" conta
    como ganha; "Habilitação" e "Suspenso", como em andamento.
115. **Próxima ação e prazo padrão são aplicados no banco, ao trocar de status,** para valerem
    em qualquer caminho (arrastar, botão, e mais tarde o monitoramento). Dias úteis pulam
    sábado e domingo; feriados não entram. O prazo contado a partir da disputa acompanha
    quando o PNCP muda a data, enquanto a ação do cartão for a padrão do status.
116. **Mover é uma função do banco** (`quadro_mover`), para qualquer membro da empresa. Status
    de ganha ou de perdida só depois da data da disputa, como já era. O "Desfazer" manda de
    volta a ação e o prazo que o cartão tinha.
117. **Textos padrão:** as ações e os prazos vieram da planilha do Kanban de referência. Uma
    ação citava uma ferramenta de uso interno e foi trocada por "Registrar o resultado da
    disputa". Cada empresa edita os seus na parte 3.
118. **A tela lê uma view só** (`quadro_cartoes`): o cartão, o status, a coluna, o nome do
    responsável e os dados da licitação numa linha. Ela corre com a permissão de quem
    consulta, então a RLS das tabelas de origem continua valendo.
119. **Editar o cartão é outra função do banco** (`quadro_atualizar_cartao`): próxima ação,
    prazo, responsável e, para a parte 3, valor ganho, datas da ata e observações. Só muda o
    campo que foi enviado; campo desconhecido é recusado. O responsável precisa ser um membro
    da empresa.
120. **Arrastar sempre termina em um status.** Soltar em uma coluna com mais de um status abre
    a lista para escolher; com um só, vai direto. Soltar na própria coluna não faz nada. No
    celular não há arrastar: a troca é pelo painel do cartão, na mesma lista de status.
121. **A tela responde antes do banco.** O cartão muda de coluna na hora, já com a próxima ação
    padrão do status de destino, e o prazo chega em seguida, calculado pelo banco. Se o banco
    recusar (por exemplo, "Homologada" antes da disputa), o cartão volta e a tela diz o
    motivo. O aviso de "movido" traz o "Desfazer", que devolve status, ação e prazo.
122. **O quadro se atualiza sozinho a cada minuto,** para duas pessoas da mesma empresa não
    trabalharem com telas diferentes por muito tempo. Não há tempo real neste MVP.
123. **Prazo no cartão:** vencido em vermelho e "vence hoje" em laranja, os dois com a faixa
    lateral na mesma cor; os demais só com a data. "Adiar o prazo" oferece +1, +3, +7, +14,
    +30 e +60 dias a partir do prazo atual (ou de hoje, se já venceu).
124. **O editor fica em Configurações > Quadro** (`/configuracoes/quadro`), com atalho no
    próprio quadro. Só o responsável pela empresa altera; os demais consultam. É a mesma regra
    das outras configurações da empresa.
125. **As tabelas continuam fechadas para escrita direta.** O editor usa seis funções do banco
    (`quadro_salvar_etapa`, `quadro_ordenar_etapas`, `quadro_excluir_etapa`,
    `quadro_salvar_status`, `quadro_ordenar_status`, `quadro_excluir_status`), que conferem o
    responsável e seguram a empresa durante a mudança, para duas edições não se atropelarem.
126. **O que o editor nunca deixa acontecer:** ficar sem status inicial (ele só troca de lugar,
    marcando outro, e é sempre "em andamento"); ficar sem nenhum status de ganha ou sem nenhum
    de perdida (os botões "ganhamos" e "perdemos" da licitação dependem deles); e apagar algo
    que deixaria licitação solta.
127. **Apagar pede destino.** Status com licitações só é apagado dizendo para qual status elas
    vão; elas são tratadas como movidas e recebem a ação e o prazo padrão do destino. Coluna
    com status só é apagada dizendo qual coluna os recebe; eles entram no fim dela, com as
    licitações. Vazio apaga direto.
128. **Mudar um status que já tem licitações:** se muda o resultado, a situação delas
    (aprovada, ganha, perdida) e o Dashboard acompanham, e a mudança para ganha ou perdida é
    recusada enquanto houver licitação por disputar nele; se muda a ação padrão, as que ainda
    estavam com a ação padrão antiga recebem a nova e as escritas à mão ficam como estão; o
    prazo de quem já está no status não muda, a regra nova vale para as próximas.
129. **Limites:** até 20 colunas e 100 status por empresa; nome de coluna com até 40 letras e
    de status com até 60, sem repetir dentro da empresa (maiúsculas não diferenciam).
130. **Reordenar é por setas,** que funcionam no celular e no teclado; a lista muda na hora e
    volta atrás se o banco recusar. As outras mudanças são em janelas e gravam ao confirmar.
131. **No painel do cartão,** valor ganho e datas da ata (assinatura, renovação, vigente até)
    aparecem quando o status é de licitação ganha ou quando algum deles já foi preenchido;
    observações aparecem sempre. O valor é lido como se escreve no Brasil: "48.250" são
    quarenta e oito mil. Mudar a data da ata recalcula o prazo dos status de ciclo (decisão 119).
132. **Ordem padrão das colunas (10/12/2026):** a pedido do dono do projeto, "Recurso" vem
    logo depois de "Amostra": A disputar, Seleção, Amostra, Recurso, Ganha sem ATA, Com ATA,
    Encerrada, Suspenso/Revogado. Vale para as empresas novas; cada empresa reordena as suas
    no editor.
133. **Validação do monitoramento (10/12/2026):** com o Integra Compras contratado, as chaves
    do Serpro ficam só em segredos do GitHub Actions (`SERPRO_CONSUMER_KEY` e
    `SERPRO_CONSUMER_SECRET`). A medição do passo 11.0 roda à mão pelo fluxo "Validar Serpro",
    que não grava nada no banco e aceita no máximo 5 licitações por rodada (cada uma é
    cobrada). O cliente da API fica em `src/lib/monitoramento/serpro.ts`. O que o contrato
    exige (guardar mensagens só quando indispensável e registrar as consultas) está em
    [`MONITORAMENTO.md`](MONITORAMENTO.md) e vale para o desenho das tabelas da etapa 11.1.

## Decisões tomadas na etapa 11 (monitoramento)

Plano, regras e desenho do robô estão em [`MONITORAMENTO.md`](MONITORAMENTO.md). Aqui ficam as
decisões técnicas.

134. **Construção antes da medição (10/12/2026):** o dono do projeto aprovou começar a parte
    11.1 sem esperar a medição do atraso. O robô nasce desligado e só é ligado depois da
    medição de 11/12/2026 e de as chaves do Serpro estarem guardadas no Supabase.
135. **Regra do que é monitorado:** licitação aprovada do Compras.gov, do dia da disputa em
    diante, enquanto o cartão está em andamento e por mais 28 dias depois; chave por cartão
    (automático, ligado, desligado); limite de 100 por empresa a cada mês de apuração do
    Serpro (dia 21 a dia 20), em `organizacoes.limite_monitoramento`, que só o admin muda;
    chat guardado por 90 dias depois de o cartão ser encerrado. A regra mora no banco (view
    `monitoramento_situacao`), não no robô.
136. **O robô roda no Supabase:** `pg_cron` a cada 15 segundos chama, pelo `pg_net`, a Edge
    Function `monitorar`. Sem servidor novo. O GitHub Actions não serve (intervalo mínimo de
    5 minutos). A função usa a chave de serviço que o próprio Supabase injeta; ela não sai de
    lá.
137. **Quem chama a função é o banco:** a função é pública na rede (sem JWT), então confere um
    passe aleatório que o agendador manda. O passe é criado dentro do banco
    (`privado.monitoramento_passe`), fora do schema exposto, e nem a chave de serviço o lê:
    a conferência é feita por `monitoramento_rodada_iniciar`.
138. **As chaves do Serpro ficam em três lugares, todos guardados pelo dono do projeto:**
    segredos do GitHub Actions (só para a ferramenta de medição) e segredos das Edge
    Functions do Supabase (para o robô). Nunca na Vercel nem no navegador.
139. **Cliente da API compartilhado:** `src/lib/monitoramento/serpro.ts` não usa nada que só
    exista no Node, para rodar também na Edge Function (Deno). A função fica em
    `supabase/functions/monitorar/`.
140. **Dados pessoais:** CPF de destinatário de mensagem não é guardado, só CNPJ. O texto das
    mensagens é público no portal, mas só o lê quem tem a licitação no quadro.
141. **Registro das consultas:** `serpro_consumo` conta as consultas por licitação e mês de
    apuração, para conferir a fatura e cumprir o contrato.
142. **Tipos do banco:** a ferramenta do Supabase passou a gerar um formato diferente
    (`ComputedFields`, `NonNullable<Json>`). `src/lib/supabase/tipos.ts` mantém o formato
    anterior e os argumentos de função que aceitam nulo.
143. **Telas do chat leem direto do banco, pelo navegador:** a seção do cartão e a tela
    Monitoramento usam o cliente do Supabase no navegador (RLS) e releem a situação e as
    mensagens novas a cada 10 segundos (20 na lista), só com a aba visível. Sem Realtime por
    enquanto: é mais simples e o atraso que importa é o do Serpro. As mudanças (chave do
    cartão, ligar o robô, limite) passam por server actions e funções do banco.
144. **Textos da situação num só lugar:** `src/lib/monitoramento/chat.ts` decide o que a tela
    diz em cada situação (com testes). A tela mostra a hora da última conferência e nunca
    afirma que não há novidades.
145. **Teste das telas sem gastar consultas:** as mensagens de teste entram por
    `monitoramento_rodada_gravar`, a mesma função que o robô usa, com o endereço da função
    vazio no banco durante o teste, para o agendador não chamar o Serpro.
146. **Filtro do chat aplicado no banco:** as condições (destinatário, itens, sem
    fornecedores, texto) são montadas por `condicoesDoFiltro` em
    `src/lib/monitoramento/chat.ts` e vão na consulta a `chat_mensagens`, porque a tela só
    carrega as 200 mensagens mais recentes. Os itens digitados só aceitam número ou grupo
    (letra e número), então nada do que a pessoa digita vira condição solta. A escolha fica
    no `localStorage`, por licitação; guardar no banco os itens que a empresa disputa fica
    para a 11.2, se os alertas precisarem.
147. **Conferência das chaves do Serpro sem custo:** com o passe do agendador, o cabeçalho
    `x-conferir: chaves` e o robô desligado, a função só pede o token ao Serpro e responde se
    as chaves estão guardadas e foram aceitas.
148. **Medição do atraso (11/12/2026):** numa sessão real, com consultas a cada 15 segundos,
    as mensagens chegaram com atraso mediano de 8,7 s e máximo de 14,8 s (486 consultas, sem
    erro). A API entrega quase na hora; o atraso é o intervalo entre consultas. O intervalo de
    15 segundos do robô fica mantido. O dono do projeto mandou ligar o robô no mesmo dia.
149. **Plataforma da disputa pelo link (11/12/2026):** o nome da plataforma nos cards de
    Oportunidades e da Busca sai do `link_sistema_origem` do PNCP, em
    `src/lib/plataforma.ts`: uma lista das plataformas mais comuns pelo endereço e, para as
    demais, o próprio endereço. Na coleta de 11/12/2026, 77% das licitações traziam o link
    (varia muito por estado: em PE e RJ quase todas; em SC e GO, menos da metade). Sem link,
    a tela diz "Plataforma não informada". O PNCP também informa quem enviou a licitação
    (`usuarioNome`, só na consulta de detalhe): nas sem link costuma ser o sistema de gestão
    da prefeitura (IPM, Betha, Elotech), que nem sempre é onde a disputa acontece. Guardar
    esse nome fica como melhoria possível, mostrado como "publicada por", nunca como
    plataforma. A view `oportunidades_lista` e a função `buscar_licitacoes` passaram a
    devolver o link.
150. **Quem publicou e plataforma deduzida (11/12/2026):** aprovado pelo dono do projeto com
    a condição do aviso "confira no edital". Para as licitações sem link, um passo novo do
    coletor (`pnpm publicadores`, `coletor/publicador-leitura.ts`) consulta o detalhe no PNCP
    e guarda o `usuarioNome` em `compras.publicado_por` (com `publicado_por_em` para não
    repetir a consulta). É um passo à parte porque a busca do PNCP, usada na coleta, não traz
    esse dado; a fila começa pelas oportunidades com disputa mais próxima. Na tela
    (`src/lib/plataforma.ts`): com link, vale o link; sem link e com regra por quem publicou,
    a plataforma deduzida e o aviso "confira no edital"; sem regra, "Publicada por X"; sem
    nada, "Plataforma não informada". Primeira regra: Estado de Santa Catarina (publicado por
    "Secretaria de Estado da Administração de Santa Catarina", ou por "Secretaria de Estado da
    Saúde" com UF SC) = "Portal de Compras SC (e-LIC)", conferida em 29 licitações estaduais
    de SC sem link (11 da SES e 18 da SEA, do Fundo Estadual de Saúde e do FUMPOF). Regras
    novas entram na lista `REGRAS_POR_PUBLICADOR`, só com aprovação do dono do projeto.
    Limite conhecido: a consulta de detalhe do PNCP recusa (429) boa parte das chamadas que
    saem do GitHub Actions. Na primeira rodada o passo consultou 55 licitações em 8 minutos
    (14 recusadas, que ficam na fila). Isso basta para o que chega de novo a cada rodada; a
    carga inicial (cerca de 900 licitações) foi feita uma vez, em 11/12/2026, de fora do
    GitHub Actions, gravando pelo mesmo `coletor_gravar_publicador`.
151. **Alertas do chat, sem IA (11.2, 13/12/2026):** as regras são TypeScript puro
    (`src/lib/monitoramento/alertas.ts`), rodam dentro do robô logo depois de gravar as
    mensagens e ficam gravadas em `chat_alertas` (um alerta por mensagem e por empresa, com a
    versão das regras). Classificar no robô, e não na tela, deixa o alerta pronto para os
    avisos fora do sistema (11.3) e igual para todas as pessoas da empresa. O banco entrega a
    fila (`monitoramento_alertas_pendentes`) e grava o resultado
    (`monitoramento_alertas_gravar`), os dois só para a chave de serviço; a falha dos alertas
    não derruba a rodada do chat. Dois níveis: urgente (é com a empresa e veio do pregoeiro
    ou do sistema) e importante (pregoeiro a todos, sessão, recurso, suspensão, item do
    catálogo, palavra-chave). O prazo só é lido quando está escrito e vai sempre com o
    trecho; prazo em dias fica sem instante. "Visto" é da empresa (`alertas_marcar_vistos`);
    som e notificação são preferência do navegador (`localStorage`), porque dependem da
    permissão de cada navegador. Na tela, um componente só (`AlertasAoVivo`, no layout da
    área logada) busca os alertas abertos a cada 10 segundos e abastece uma central
    (`central-de-alertas.ts`, com `useSyncExternalStore`) de onde leem o sino, os selos e o
    chat. As palavras-chave ficam em `organizacoes.alerta_palavras` (até 30), editadas pelo
    responsável. Detalhes, limites e testes em `docs/MONITORAMENTO.md`.
152. **Alerta urgente dispara a tarefa do Claude (11.3, 13/12/2026):** o dono do projeto trocou
    o aviso por Telegram e e-mail pelo disparo de uma tarefa agendada na conta do Claude da
    empresa, e assumiu a responsabilidade de mandar o texto da mensagem (caminho C da releitura
    do contrato do Serpro), com as salvaguardas: só a mensagem do alerta, nunca o chat inteiro;
    CPF mascarado; cada envio registrado. O disparo é o gatilho por API das tarefas do Claude
    (`POST https://api.anthropic.com/v1/claude_code/routines/{id}/fire`, com a chave da tarefa
    e o texto em `text`); o recurso está em prévia e pode mudar. Cada empresa guarda a sua
    tarefa: o endereço em `claude_tarefas` e a chave em `privado.claude_chaves`, tabela sem
    permissão para nenhum papel da API (nem a chave de serviço): só funções `security definer`
    gravam, e só `claude_envios_pendentes` a entrega, ao robô que apresentar o passe do
    agendador. O robô (`src/lib/monitoramento/claude.ts`, passo 5 da rodada) pede a fila, monta
    o texto e grava o resultado (`claude_envios_gravar`); a falha do envio não derruba a rodada.
    O banco decide o que enviar: alertas urgentes, ainda não vistos, criados depois de a tarefa
    ser ligada, de mensagem com até 24 horas, juntando os da mesma licitação em um envio (até 5
    mensagens); um alerta nunca é enviado duas vezes; até 3 tentativas em falha passageira e 20
    disparos por hora por empresa (acima disso o envio fica registrado como não enviado).
    Quando há envio pendente e nenhuma rodada a fazer, o agendador chama o robô só para os
    envios (cabeçalho `x-so: envios`), sem consulta ao Serpro. Só o endereço oficial é aceito
    (conferido no banco e de novo no robô, sem seguir redirecionamento). O site continua sem
    IA: ele só entrega o alerta. Detalhes em `docs/MONITORAMENTO.md`.
153. **Eventos do PNCP na linha do tempo (11.4, 14/12/2026):** o coletor parava de conferir a
    licitação no dia da disputa. O passo novo (`pnpm eventos`, a cada 2 horas, depois de "Quem
    publicou") confere as licitações reais que estão no Quadro de alguma empresa (em
    andamento, ou encerradas há até 28 dias, a regra do chat). Para cada uma: situação e data
    pela busca do PNCP (20 por chamada) e, só quando o contador do histórico cresceu, o
    histórico (`/historico`, que não vem em ordem: a leitura continua pela data do registro
    mais novo já lido e é idempotente pela chave do evento) e o vencedor dos itens com
    resultado. O que entra no banco já é o evento resumido (`compra_eventos`): data, situação,
    arquivo novo, substituído ou retirado, resultado, resultado corrigido e item sem vencedor.
    Retificação de item sem efeito visível não é guardada. A primeira leitura de uma
    licitação entra como "inicial" (aparece na linha do tempo, não vira alerta). São dados
    públicos e globais, como `compras`; o CPF de vencedor pessoa física não é guardado.
    **Alertas (11.4b):** o fim do passo chama `coletor_eventos_alertar`, que cria alertas
    "importante" na mesma tabela dos alertas do chat (`chat_alertas`, agora com `evento_id`),
    para o sino, o selo e o "marcar como visto" serem os mesmos: um por mudança de data, de
    situação e por arquivo publicado depois da aprovação da empresa; e um por licitação e por
    leitura para os resultados em itens do catálogo (ou vencidos pela empresa), com a
    quantidade de itens. Evento do PNCP nunca dispara a tarefa do Claude. A tela resume
    (resultado = uma linha por dia) e o site não move o cartão sozinho. Medição de 14/12/2026
    em 70 pregões disputados entre 23 e 27/11: 16 já tinham resultado e 7 tiveram arquivo
    depois da disputa (42 arquivos; 25 eram "Outros Documentos": atas, adjudicação,
    homologação, contratos), por isso o alerta de arquivo vale para todos os tipos.

## Decisões tomadas na etapa 13 (proposta e disputa)

154. **Plano da etapa 13 (15/12/2026):** o dono do projeto mudou o escopo: em vez do
    Licitações-e (11.5, deixado de fora por enquanto), a próxima etapa é o cadastro de
    proposta e a disputa no Compras.gov.br, por extensão do navegador. Aprovado: (1) o robô
    oficial do portal (valor final mínimo por item, IN SEGES/ME 73/2022, art. 19) é o motor
    dos lances, e um robô próprio só entra depois, com plano e aprovação próprios; (2) a
    pessoa clica no envio final da proposta; (3) extensão só para Chrome e Edge; (4)
    instalação privada, fora da loja do Chrome. A senha do gov.br nunca passa pelo site: a
    extensão usa a sessão aberta pela pessoa e se liga à empresa por um código. A etapa
    começa pela validação 13.0 (pregão real, sem enviar nada, com a leitura dos termos de
    uso) e só segue com o relatório dela. Detalhes em `docs/PROPOSTA-E-DISPUTA.md`.
168. **Proposta no site, parte 13.1 (aprovada em 15/12/2026, "Aprovar plano 13.1").** Feita
    antes da 13.0 porque não depende do portal. Escolhas do dono do projeto: (1)
    Modelo/Versão é a `referencia` do produto e Marca/Fabricante é "MARCA / FABRICANTE" do
    catálogo; como o catálogo importado não tinha os dois, o item sem marca acusa erro até
    alguém preencher; (2) o botão "Completar o grupo" inclui os itens que a empresa não
    fornece com valor, marca e modelo padrão definidos pelo responsável em Configurações
    (`organizacoes.proposta_grupo_*`), com o valor final mínimo igual ao valor; (3) a
    proposta existe em todo cartão do Quadro, de qualquer portal. Decisões de construção:
    - **Página, não aba do painel** (`/quadro/[id]/proposta`): cada item tem seis campos. O
      painel do cartão mostra só o resumo (`propostas_resumo`).
    - **Cópia, com chave no número do item.** O coletor regrava `compra_itens` e a triagem
      regrava `oportunidade_itens`; por isso `proposta_itens` guarda o que o edital e o
      catálogo diziam e não aponta para essas tabelas. A tela compara com o que há hoje e
      avisa; "Atualizar pelo catálogo" e "Atualizar pelo edital" são escolhas da pessoa. No
      segundo, a quantidade ofertada só acompanha a do edital se era igual à antiga.
    - **Erro e aviso.** Erro é o que o portal recusaria ou o que viraria compromisso errado
      (sem quantidade, valor, marca, modelo; mínimo acima do valor) e impede "pronta"; o
      banco repete a regra em `proposta_marcar`. O resto é aviso. As regras são puras
      (`src/lib/proposta/conferir.ts`) para a tela responder na hora.
    - **Grupo.** A API do PNCP não traz o grupo do item (`compra_itens.grupo` segue vazio):
      só dá para reconhecer pelo começo da descrição (`extrairLote`, agora em
      `src/lib/triagem/lote.ts`). A tela diz isso e manda conferir no edital. No item que só
      completa o grupo não há aviso de "acima do estimado".
    - **Pronta trava.** Marcar como pronta registra quem e quando e bloqueia a edição até
      reabrir: é o que a extensão (13.2 e 13.3) vai ler.
    - Tudo muda por função do banco (qualquer membro da empresa); só o responsável altera o
      padrão do grupo. Nada vai ao portal nesta parte.

169. **Proposta por planilha (16/12/2026, "Construir importação").** Mais uma opção para a
    mesma proposta da decisão 168, com os mesmos campos. Decisões do dono do projeto: (1) "a
    planilha manda": a célula preenchida vale por cima de tudo, e a planilha incompleta é
    escolha do usuário; (2) a planilha importada passa a ser a cotação oficial e substitui a
    proposta (item que não está nela sai); (3) há o botão "Baixar planilha"; (4) bastam o
    número do item e o ID do produto: o resto vem do catálogo. Decisões de construção:
    - **O arquivo é lido no navegador** (`lerPlanilha`, a mesma leitura do catálogo) e só as
      colunas da proposta seguem para o servidor, que confere contra o edital, o catálogo e
      a proposta de hoje (`src/lib/proposta/planilha.ts`, puro) e devolve a conferência.
      Nada é gravado antes de a pessoa confirmar; na confirmação o servidor confere de novo.
    - **Gravação de uma vez só** pela função `proposta_importar` (tudo ou nada): apaga os
      itens que não vieram, grava os que vieram com `entra = true` e registra quando, quem e
      de que arquivo (`propostas.planilha_*`). O item novo nasce com origem `planilha`; o
      que já estava guarda a origem (triagem, à mão, grupo).
    - **Linha em branco fica de fora.** A planilha baixada traz todos os itens do edital;
      por isso a linha sem nada nas colunas da proposta não é erro: é item que não entra.
    - **Quantidade em branco = a do edital**, com ou sem ID, como em "Preparar" e em "Incluir
      item". Os demais campos em branco só vêm do catálogo quando a linha tem o ID.
    - **Erro por linha não derruba o arquivo.** A linha com erro não entra e a pessoa decide:
      corrigir ou importar sem ela (a conferência mostra o que sai por causa disso). Valores
      em texto são lidos como na tela da proposta (`1.234,56`); o que for ambíguo é erro,
      não palpite. O ID que o Excel transformou em número ("001" virou 1) é reconhecido
      quando só um produto serve.
    - **Ida e volta.** A planilha baixada com proposta traz os itens marcados como estão;
      importar de volta sem mexer não muda nada (teste em `planilha.test.ts`). Sem proposta,
      traz só o ID nos itens que a triagem confirmou, o mesmo recorte do "Preparar".
    - Proposta pronta não aceita planilha (precisa reabrir). Nada vai ao portal.

170. **Extensão: ligar e mostrar, parte 13.2 (aprovada em 16/12/2026, "Aprovar plano 13.2").**
    A extensão só lê e mostra; preencher fica para a 13.3. Escolhas do dono do projeto:
    qualquer membro liga o próprio navegador e o responsável desliga o de qualquer um; o
    limite de 50 caracteres do portal é aviso; instalação privada. No mesmo dia ele decidiu
    que a extensão **marca o Termo de Aceitação e as declarações de desempate seguindo o
    padrão da empresa**, definido pelo responsável em Configurações, com registro de quem
    autorizou e quando (a recomendação inicial era não marcar). Primeira entrega (banco e
    Configurações):
    - **Ligação por código, nunca por senha.** `extensao_gerar_codigo` (qualquer membro)
      devolve um código de uso único, válido por 10 minutos; `extensao_ligar` troca o código
      pela chave do navegador (`lsx_` + 64 caracteres). O banco guarda só o sha256 do código
      e da chave (`privado.extensao_codigos`, `privado.extensao_chaves`); a lista que o
      cliente lê fica em `extensao_ligacoes`. Até 10 navegadores ativos por pessoa.
    - **A extensão não fala com o banco.** `extensao_ligar` e `extensao_proposta` são
      liberadas só para `service_role` e serão chamadas pela Edge Function `extensao`
      (entrega 2), que já tem a chave de serviço por natureza. Assim a regra "visitante não
      executa nenhuma função" (`rls_z_cobertura.sql`) continua valendo e a chave de serviço
      segue fora da Vercel.
    - **Achar a licitação.** `extensao_proposta` recebe o código de 17 dígitos do endereço
      do portal (`compra=`) e procura em `compras.link_sistema_origem` (índice de expressão
      `compras_codigo_comprasgov_idx`). Responde com a situação (`sem_codigo`,
      `licitacao_desconhecida`, `fora_do_quadro`, `sem_proposta`, `em_preparo`, `pronta`) e,
      havendo proposta, só os itens que entram, **sem o valor final mínimo**.
    - **Desligar** (`extensao_desligar`: quem ligou ou o responsável) apaga a chave na hora;
      sair da empresa apaga as ligações (chave estrangeira para `membros`).
    - **Padrão das declarações.** `proposta_declaracoes` (uma linha por empresa) e
      `proposta_declaracoes_historico` (registro que só cresce), gravados por
      `proposta_declaracoes_salvar` (só o responsável), com nome, data e a versão do texto
      do termo (`VERSAO_DO_TERMO`, em `src/lib/proposta/declaracoes.ts`, onde fica também o
      texto das nove declarações). Na 13.3 a extensão compara o texto da tela com a versão
      autorizada e não marca se for diferente.
    - **Aviso de 50 caracteres** em marca/fabricante e modelo/versão
      (`src/lib/proposta/conferir.ts`): aviso, não impede marcar como pronta.
    - **Tela.** Dois cartões em Configurações: "Proposta: declarações no Compras.gov.br" e
      "Extensão do navegador". Com o código na tela, a lista se atualiza sozinha a cada 5
      segundos até o navegador aparecer.

171. **A extensão 0.1.0 e o serviço dela (13.2, entrega 2, 16/12/2026).**
    - **Sem etapa de build.** A pasta `extensao/` é JavaScript puro (Manifest V3, módulos
      ES): o que está no git é o que o navegador carrega. `scripts/empacotar-extensao.mjs`
      junta a pasta num zip em `public/extensao/` a cada `pnpm build`; o zip não vai para o
      git e o download passa pelo login do site (o proxy protege o caminho).
    - **Permissões mínimas.** `sidePanel`, `storage` e dois endereços: o do portal
      (`.../comprasnet-web/*`) e o do serviço. Sem a permissão `tabs`: o navegador só entrega
      à extensão o endereço das abas do portal. Não há script injetado na página nesta
      entrega; o pregão é reconhecido pelo endereço da aba (`chrome.tabs.query` e
      `onUpdated`, que também acompanha a troca de tela sem recarregar).
    - **Tudo acontece no painel.** O painel lateral faz as chamadas ao serviço e guarda a
      chave em `chrome.storage.local`; o script de fundo só liga "abrir o painel ao clicar no
      ícone". Cada consulta tem um número de rodada: resposta atrasada de um pregão que já
      saiu da tela é descartada.
    - **Serviço.** Edge Function `extensao`, sem JWT, com a lógica em
      `src/lib/extensao/servico.ts` (pura, testada com `fetch` falso). Um só endereço, `POST`
      com `acao` = `ligar`, `proposta` ou `desligar`; a chave do navegador vai no cabeçalho
      `Authorization`, nunca no corpo nem no endereço. Pedido acima de 2 mil caracteres, sem
      versão ou malformado não chega ao banco. Erro do banco vira "indisponível", sem
      detalhes. `VERSAO_MINIMA_DA_EXTENSAO` permite aposentar versões antigas.
    - **Desligar pela extensão.** Função nova `extensao_desligar_pela_chave` (só para o
      serviço): apaga a chave e registra quem ligou como quem desligou.
    - **Copiar.** Os botões de copiar são a ponte manual enquanto a extensão não preenche: o
      valor copiado usa vírgula decimal e não tem ponto de milhar, como o campo do portal.
    - **Modalidade.** Do código de 17 dígitos, só `05` = pregão foi conferido na validação;
      outra modalidade aparece como "Compra" (sem chute).
    - **Sem limite de tentativas no serviço.** O código de ligação tem 10 caracteres de um
      alfabeto de 32 e vale 10 minutos; a chave tem 256 bits. Adivinhar não é viável; se um
      dia houver abuso do endereço, o limite entra na função.

172. **Conferência com a tela do portal, extensão 0.2.0 (13.2, entrega 3, 16/12/2026).**
    - **Leitura injetada sob demanda, sem script fixo na página.** O painel chama
      `chrome.scripting.executeScript` com a função `lerTelaDeProposta` (`lib/ler-tela.js`)
      só quando a aba está em "Cadastrar proposta" do pregão cuja proposta está no painel, e
      só com o painel à vista, a cada 2,5 s. Não há `content_scripts` no manifesto: fechado o
      painel, nada roda na página. A permissão nova é `scripting`, limitada pelo mesmo
      endereço do portal que já estava em `host_permissions`.
    - **Só lê.** A função não clica, não digita, não rola e não chama o portal; devolve
      número do item, situação, valor salvo e os campos do item aberto. O endereço da aba é
      conferido antes e depois da leitura: leitura feita no meio de uma troca de tela é
      descartada.
    - **Como acha o cartão.** O portal não dá id nem seletor estável ao cartão
      ([`COMPRASGOV-TELAS.md`](COMPRASGOV-TELAS.md)). A leitura parte do botão
      `btn-expandir-proposta`, sobe até o menor bloco que tem "Quantidade solicitada" e um
      só botão desses, e toma como número o primeiro texto só de dígitos seguido do nome.
    - **Na dúvida, não reconhece.** Sem número, número repetido na página ou formulário com
      campos faltando ou repetidos: o cartão vai para "não reconhecidos" e o painel avisa.
      Situação que a tela mostra de um jeito novo vira "não consegui ler", nunca "confere".
      Com cartão sem reconhecer na página, o painel não afirma que um item "não está nesta
      página".
    - **Comparação pura e no navegador.** `lib/comparar.js` recebe os itens da proposta e o
      que foi lido; números à brasileira com tolerância de 0,00005; textos comparados sem
      diferenciar maiúsculas e espaços; campo em branco nunca é "igual". Item aberto só é
      "igual" com os quatro campos iguais e, se a tela mostra valor salvo, com ele igual
      também (senão: "falta salvar"). Nada do que foi lido vai ao serviço.
    - **Redesenho mínimo.** O painel só mexe no quadro da conferência e na linha de cada
      item quando o resultado muda, para não piscar nem desfazer o "Copiado".
    - **Teste.** `tela.test.ts` roda a leitura num DOM simulado (happy-dom, só nesse
      arquivo) sobre `imitacao-do-portal.ts`. A heurística ainda **não foi vista no portal
      real**: pregão com itens em grupo e mudanças de tela podem cair em "não reconheci".

173. **Sem robô oficial no Compras.gov.br (16/12/2026).** O dono do projeto conferiu no
    portal e informou que a disputa não tem campo de valor final mínimo nem lance
    automático; a tela de proposta também não tem (13.0) e o manual oficial diz que a função
    "ainda será implementada".
    - A decisão 1 de 15/12/2026 ("o robô oficial é o motor dos lances") deixa de valer.
    - Os lances são dados pela pessoa. A 13.4 (acompanhar a disputa) não conta com lance
      automático; a 13.5 (robô próprio) é o único caminho para isso e continua dependendo de
      plano e aprovação próprios.
    - O valor final mínimo continua na proposta do site como o piso da empresa por item. Ele
      continua sem ir para a extensão enquanto nenhuma parte precisar dele (passou a ir na
      13.4, decisão 178).
    - A 13.4 e a 13.5 precisam antes do mapa da sala com um item em disputa (posição,
      cronômetro, campo e botão de lance). Lido em 22/12/2026 (`COMPRASGOV-TELAS.md`).

174. **A extensão cadastra e salva no portal, 0.3.0 (13.3, entrega 1, 16/12/2026).** Três
    decisões do dono do projeto mudaram o aprovado em 15/12: a extensão clica em Salvar,
    segue para o próximo item quando um falha, e começa sem clique quando a proposta está
    marcada como pronta. Plano em [`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md).
    - **Três peças.** `lib/ler-tela.js` continua só lendo; `lib/agir-na-tela.js` é a única
      que escreve na página (abrir, fechar, preencher, salvar, desfazer, sempre dentro do
      bloco de um item achado pelo número, e nunca a lixeira); `lib/cadastrar.js` decide e
      confere, sem tocar em nada (testável sem navegador).
    - **Toda ação é seguida de uma releitura.** Quem diz se pode salvar é a leitura feita
      depois de digitar, com as mesmas regras da conferência, mais o "Valor total" da tela:
      se ele não bate com quantidade x valor, a tela mostrou o texto mas não entendeu.
    - **Digitar em duas formas.** Primeiro troca o valor do campo e dispara os eventos de
      digitação e de saída do campo; se a tela não aceitar, `execCommand("insertText")`. O
      valor vai com as 4 casas que o portal usa.
    - **Depois de salvar.** Confirmado quando o valor salvo é o enviado (se já era o mesmo
      antes do clique, só vale com o aviso de sucesso). Valor salvo diferente do enviado e
      do anterior trava o pregão: nenhuma gravação até a pessoa mandar continuar.
    - **Anotação no navegador.** `chrome.storage.local`, chave `cadastro:<compra>`, com a
      assinatura dos dados gravados. É o que faz "só a primeira passada é automática" e o
      que detecta mudança feita à mão no portal. Some junto com a ligação.
    - **Pendências ficam só na memória do painel.** Item que falhou não é tentado de novo
      sozinho naquela sessão do painel; reabrindo o painel, tenta de novo.
    - **Uma passada por vez.** Cada passada tem um número; a que foi interrompida por troca
      de tela não mexe no estado da nova, e ação pedida por uma passada antiga não chega à
      página (a aba e o endereço são conferidos antes de cada ação).
    - **Sem permissão nova** e sem mudança no serviço: nada do portal vai ao site nesta
      entrega (o registro no site é a entrega 3).
175. **Envio ao Claude com contexto e espera para juntar (20/12/2026, aprovado pelo dono do
    projeto).** No PE 88/2026, quatro mensagens urgentes em cinco minutos abriram quatro
    sessões do Claude, cada uma só com a sua mensagem; a que cobrava a resposta não levava a
    convocação com o prazo. Mudou a salvaguarda da decisão 152: além da mensagem do alerta,
    cada envio leva as mensagens urgentes da mesma licitação que já tinham sido aceitas pela
    tarefa nas últimas 24 horas, até 8 (`claude_envios.contexto`), cortadas em 1.500
    caracteres, com a mesma máscara de CPF. Continua não indo o chat. E a licitação só vira
    envio quando o alerta urgente mais antigo à espera tem 45 segundos
    (`privado.claude_espera_para_juntar()`); o agendador chama o robô, só para os envios,
    enquanto há alerta nessa espera. Migration `20261220002452_envio_ao_claude_com_contexto`;
    Edge Function `monitorar` versão 8.
176. **Registro no site do cadastro no portal, extensão 0.4.0 (13.3, entrega 3,
    20/12/2026).** Parte do plano aprovado em 16/12 ("o site registra quem cadastrou, quando
    e quais itens, e a contagem x de y no portal").
    - **Selo em vez de valor.** `proposta_item_selo` resume quantidade, valor, marca e modelo
      do item (md5). `extensao_proposta` entrega o selo de cada item; a extensão devolve
      número, selo e sinal (`gravado`, `conferido`, `mudou`). Assim o site sabe a que
      conteúdo o aviso se refere sem receber nada lido do portal, e uma mudança posterior
      no site invalida o aviso sozinha (o selo deixa de bater).
    - **O sinal `mudou`** (o salvo no portal deixou de ser o da proposta) vai um passo além
      do texto aprovado ("só item n confere") e está registrado como tal em
      `PROPOSTA-E-DISPUTA.md`. Só vale o que está salvo no portal, visto em duas leituras
      seguidas.
    - **Registro só de acréscimo.** `proposta_portal_registros` (RLS: membro lê; ninguém
      grava pela API) e a função `extensao_registrar` (só `service_role`), que confere a
      chave, acha a proposta pelo código da compra e ignora item que não entra nela. A visão
      `proposta_no_portal` (security_invoker) dá a situação pelo último aviso de cada item.
    - **O serviço remonta o pedido.** A ação `registrar` de `servico.ts` copia só número,
      selo e sinal de cada item; qualquer outro campo é descartado antes do banco. O teto do
      pedido subiu de 2.000 para 12.000 caracteres (100 itens).
    - **A extensão marca o que o site aceitou** na anotação do navegador (`noSite`), envia
      só com o cadastro parado e espera antes de tentar de novo quando o serviço falha.
    - **A tela diz o fato e a hora**, não o estado do portal: `src/lib/proposta/portal.ts`
      resume "x de y" e separa o que pede atenção.
    - Migration `20261220045139_registro_do_cadastro_no_portal`; Edge Function `extensao`
      versão 2 (publicada como um arquivo só, montado com esbuild, como a `monitorar`).
177. **Declarações pelo padrão e páginas, extensão 0.5.0 (13.3, entrega 2, 21/12/2026).**
    Parte do plano aprovado em 16/12 ("marca as declarações conforme o padrão da empresa");
    o dono do projeto pediu para adiantar em 21/12. Escolhas feitas na construção, a
    confirmar com ele:
    - **O padrão vai junto com a proposta.** `extensao_proposta` passa a devolver
      `declaracoes` (aceitar o termo, versão do texto, as duas respostas, quem autorizou e
      quando), lido de `proposta_declaracoes`. Nada novo é guardado e o serviço não mudou
      (repassa o que o banco devolve). Migration `20261221205251_declaracoes_para_a_extensao`.
    - **Termo só com texto igual.** A extensão guarda o texto da versão autorizada
      (`extensao/lib/declaracoes.js`; um teste garante que é o mesmo de
      `src/lib/proposta/declaracoes.ts`) e compara com o que lê no diálogo, sem contar
      pontuação, maiúsculas e espaços. Sobrou ou faltou texto, o número de caixas não é
      nove, ou a versão autorizada não é a que a extensão conhece: fecha o diálogo sem
      marcar e mostra o trecho. Mesma regra para a frase de cada declaração de desempate.
    - **Não troca resposta já marcada.** Resposta de desempate que já está no portal fica
      como está; se for diferente do padrão, o painel avisa.
    - **Itens só depois das declarações.** Se o portal mostra o aviso de que falta o termo
      ou as declarações e a extensão não tem o que marcar, os itens não são tentados; o
      painel diz o que falta e oferece "Tentar cadastrar os itens mesmo assim".
    - **Páginas.** `lib/ler-tela.js` lê se há "Próxima Página" e "Página Anterior";
      `lib/paginas.js` decide para onde ir pelos números dos itens à vista (uma página de
      cada vez, primeiro para a frente); `lib/agir-na-tela.js` ganhou o pedido `pagina`,
      que só clica nesses dois botões e nunca com item em edição. Item que não aparece em
      página nenhuma é avisado ("Não encontrei o item n"); troca de página que falha não é
      repetida sozinha na mesma página; sem botões de página à vista, pede para passar à mão.
      O painel lembra os itens que já teve à vista e não cadastrou, para não voltar à página
      deles sozinho (dois itens ilegíveis em páginas diferentes o fariam ir e voltar).
    - **Nada das declarações vai ao site.** O que a extensão marcou fica anotado só no
      navegador (`declaracoes:<compra>`). Um registro no site de quem aceitou o termo em
      cada pregão não foi feito (ficou como oferta).
    - **Só clica onde a entrega pede.** As exceções à regra "nunca clicar fora do bloco do
      item" são: o link do termo, as caixas e os botões do diálogo do termo, os dois pares
      de opções de desempate (e a sanfona que os guarda) e os dois botões de página.
    - **Não visto no portal real.** O diálogo do termo nunca foi visto por dentro: a
      extensão procura títulos, frases e `data-test` do mapa de 16/12. Se a tela real for
      diferente, ela se recusa a marcar e diz por quê.

178. **Acompanhar a disputa, extensão 0.6.0 (13.4, 22/12/2026).** Plano aprovado pelo dono do
    projeto em 22/12/2026, depois do mapa da sala do fornecedor lido no mesmo dia.
    - **Duas decisões dele.** O piso vai para a extensão; e a disputa fica **só no painel
      da extensão**: sem painel no site e sem sino, por enquanto. Assim continua valendo que
      nenhum valor lido do portal sai do navegador. Levar a disputa ao site fica como ponto
      de extensão (pediria uma decisão sobre mandar lances lidos ao site).
    - **O piso vai junto com a proposta.** `extensao_proposta` passa a pôr
      `valor_final_minimo` no item, só com a proposta `pronta` e só no item que entra e tem
      piso. Nada novo é guardado e o serviço não mudou. Migration
      `20261222184925_piso_para_a_extensao`. Escolha da construção: o piso vem em toda
      consulta da proposta pronta (também na tela de cadastro, onde não é mostrado), para
      não mudar o serviço.
    - **Só leitura.** `lib/ler-disputa.js` é injetada na sala e lê a aba à vista
      (`p-tabpanel-active`): número, texto da situação, relógio, melhor valor, meu valor e
      o polegar. Não clica, não digita, não troca de aba e não chama o portal.
      `lib/disputa.js` (pura, com testes) decide a etapa **pelo texto da situação, nunca
      pelo relógio**, junta com a proposta e calcula a distância até o piso. A leitura é a
      cada segundo, com o painel aberto.
    - **Na dúvida, não afirma.** Sem saber qual aba está à vista, não lê item nenhum.
      Cartão sem número claro (grupo de itens) é contado como não reconhecido. Sem polegar
      na tela (etapa fechada), mostra "sem posição", nunca repete a anterior. Valor que não
      está em reais por unidade (pregão por desconto, valor total) aparece como está na
      tela e não é comparado com o piso. Situação desconhecida aparece com o texto da tela.
    - **Aviso sonoro opcional**, ligado por um botão do painel (fica guardado no
      navegador): toca quando um item em disputa passa de ganhando para perdendo ou quando
      o melhor valor chega ao piso, só de uma leitura para a seguinte (abrir o painel ou
      trocar de aba não toca). O último aviso fica escrito no quadro.
    - **De passagem:** o botão de página apagado passa a ser reconhecido também pela classe
      `p-disabled` (visto no paginador da página pública), em `ler-tela.js` e
      `agir-na-tela.js`.
    - **Não visto no portal real.** A leitura foi testada com uma imitação da sala feita a
      partir do mapa (`src/lib/extensao/imitacao-da-sala.ts`). O mapa não viu lance de
      concorrente chegando, o modo Aberto com prorrogação, nem itens em grupo.

179. **Primeiro uso num pregão real e o clique de abrir, extensão 0.6.1 (23/12/2026).** O
    dono do projeto usou a extensão no Pregão 916/2026 da UASG 92601 (modo Aberto).
    - **Disputa (13.4, versão 0.6.0):** "valores bateram e atualiza rápido". Primeira vez
      vista no portal real, e no modo Aberto.
    - **Cadastro (13.3, versão 0.5.0): funcionou em parte.** A extensão preencheu, mas só
      depois de a pessoa abrir cada item à mão (e as outras partes recolhidas da tela): o
      `.click()` direto no botão de abrir não abriu o item no portal real. O site não
      recebeu registro desse cadastro (a investigar com o próximo uso).
    - **Correção (escolha da construção, sem ver o HTML real do botão):** abrir o item, o
      link do termo, a sanfona das declarações e os botões de página passam a ser clicados
      como o mouse faz (ponteiro e botão descem e sobem em cima do que está no meio do
      elemento, e então o clique). Se o item não abrir em 4 s, a extensão tenta pelo
      teclado (Enter no botão). Se ainda assim não abrir, o item fica pendente com um
      "detalhe técnico para o suporte": como o botão é feito (marcas, classes e atributos,
      nenhum texto da tela), para corrigir com certeza. Esse detalhe aparece só no painel.
    - A imitação ganhou portais que recusam o clique simples (`abremSoNoIcone`,
      `abremNoMousedown`, `abremSoNoTeclado`), com teste de unidade e no Chromium.

## Fim da nota do segmento (29/12/2026)

180. **A nota do segmento sai do site (decisão do dono do projeto em 29/12/2026).** Pedido:
    "quero eliminar a classificação por nota; se a busca achar uma palavra-chave relevante,
    o PE já deve aparecer". Substitui as decisões 156 a 158 e as do piso pela maioria dos
    itens; o refino da busca vem depois, só com autorização.
    - **Regra de entrada ("só segmento", prioridade 1):** um item com palavra-chave do
      segmento (marca do coletor em `compra_item_segmentos`), ou um item de um nome de
      produto da regra (`avaliarItem` + `itemConta`), ou o objeto com termo forte da regra
      (`objetoCitaOSegmento`) numa licitação com ao menos um item de material. Sem pontos,
      faixas ou corte; o edital não entra na decisão.
    - **Duas escolhas confirmadas pelo dono:** os nomes de produto da regra continuam
      valendo como palavra-chave; item de serviço continua fora nos segmentos com regra.
    - **Escolha da construção (avisada ao dono):** a entrada pelo objeto usa só os termos
      fortes (`objeto_forte`), não os médios ("OPME", "material médico hospitalar"), que são
      genéricos. Sem isso, um "OPME para urologia" com itens de nome desconhecido deixaria
      de aparecer, e hoje aparece.
    - **Motor:** `VERSAO_DA_TRIAGEM` 4 (as empresas são comparadas de novo);
      `ResultadoDaTriagem` não tem mais `nota`. A execução grava `nota`, `nota_faixa` e
      `nota_detalhes` vazios, o que apaga a nota antiga a cada nova comparação.
    - **Coletor:** `classificarPelasRegras` devolve `peloObjeto` no lugar de `pelaNota`;
      `VERSAO_DA_CLASSIFICACAO_PELA_NOTA` 2 (reclassificação leve). O passo dos editais não
      procura mais os termos das regras (`coletor/editais.ts` não passa `termos`). O workflow
      perdeu a segunda triagem depois dos editais, que só existia para a nota.
    - **Telas e e-mail:** saem o selo da nota no cartão, o quadro "Nota do segmento" do
      detalhe e a ordenação por nota (cartão, e-mail diário e e-mail de teste). Em Admin >
      Segmentos o campo passa a se chamar "Regra de produtos".
    - **Banco:** nenhuma migration. As colunas `nota`, `nota_faixa`, `nota_detalhes`, a
      coluna `nota_ordem` da view e os `termos` de `compra_editais` ficam sem uso até a
      limpeza, depois do refino da busca.
    - **O que fica só como bancada de medição:** `calcularNota` em `src/lib/nota/nota.ts` e
      os comandos `pnpm nota:teste`, `nota:amostra` e `nota:referencia`.
    - **Resultado em produção (29/12/2026, triagem refeita pelo coletor):** as oportunidades
      abertas da única empresa foram de 52 para 67 (15 novas, todas "só pelo segmento"). Das
      35 licitações abertas do segmento em SP, 34 são oportunidade; a que ficou de fora não
      tem item de material do segmento.
    - **Erro da estimativa dada antes da aprovação:** foi dito ao dono que entrariam 143
      (de 52 para cerca de 195). A conta ignorou que a empresa está configurada só para SP
      (Configurações > Estados): 130 das 165 licitações abertas do segmento são de outros
      estados e continuam fora pelo filtro de estado, não pela nota. Para medir impacto de
      triagem, aplicar sempre os estados da empresa.
181. **Regra de produtos em Laparoscopia, Cirurgia Geral e Histeroscopia (etapa 15, plano
    aprovado pelo dono do projeto em 29/12/2026).** Pedido: refinar a busca desses três
    segmentos como na Urologia. Estudo, números e limites em `docs/BUSCA-POR-SEGMENTO.md`.
    - **Regras:** `config/busca_laparoscopia.json`, `busca_cirurgia_geral.json` e
      `busca_histeroscopia.json`, carregadas em `segmentos.regra_nota` pela migration
      `regras_de_tres_segmentos`. O teste `src/lib/nota/regras-dos-segmentos.test.ts` confere
      as três com descrições reais de itens e garante que a migration leva exatamente os
      arquivos. Nenhuma mudança no motor de triagem nem nas telas: os três segmentos passam
      a usar o caminho que a Urologia já usava (item de serviço não conta).
    - **Decisões do dono:** Cirurgia Geral mantém fio de sutura e dreno e perde lâmina de
      bisturi e instrumental comum; alça de ressecção e elemento de trabalho contam também
      para Histeroscopia.
    - **`"buscar": false` no nome de produto (novo campo da regra):** o nome e os termos
      comerciais dele ficam fora da busca do PNCP (`termosDeDescoberta`). Motivo: a rodada do
      coletor tem tempo contado (em 29/12/2026, 341 termos, e 8 a 60 ficavam para a rodada
      seguinte), e nomes genéricos como "Capa uso médico" ou "Agulha uso médico" trariam
      centenas de licitações de outra área. As três regras somam menos de 45 termos de busca.
      Termo comercial com barra ("alça p/ ressecção") também não é buscado, como já era com
      os nomes-padrão.
    - **`pdm_sem_descritivo: 0` nas três regras:** nome que pede confirmação e vem sem
      descritivo não conta ("Clipe uso cirúrgico" sozinho não é laparoscopia). Nome sem
      `confirma` conta sempre.
    - **Exclusão por produto, não por segmento:** as exclusões do segmento ("veterinário",
      "odontológico") só valem no caminho da palavra-chave. No caminho da regra, cada nome de
      produto leva o próprio `exclui`.
    - **Termos da Cirurgia Geral** (mesma migration): saem "lâmina de bisturi", "pinça
      hemostática", "afastador cirúrgico", "instrumental cirúrgico", "marcador de
      instrumental" e "hemostático" sozinho; entram as exclusões "odontológico/odontológica".
    - **Coletor: reclassificação de quem a busca não acha mais.** A reclassificação só
      alcançava as licitações achadas pelos termos da rodada. Licitação que só aparecia por
      um termo retirado ("lâmina de bisturi") ficaria com a marca antiga até a disputa. Agora
      a conferência por número de controle (passo 3 da rodada) também classifica de novo,
      pelos itens guardados, a licitação da saúde que está com a regra anterior.
    - **Resultado em produção (30/12/2026):** licitações abertas com a marca do segmento:
      Histeroscopia de 4 para 9, Laparoscopia de 36 para 44, Cirurgia Geral de 353 para 312
      (a estimativa dada antes era "cerca de 280"; a diferença são os nomes federais que a
      regra passou a reconhecer). A busca foi de 341 para 369 termos. Detalhes em
      `docs/BUSCA-POR-SEGMENTO.md`.
    - **Fora desta etapa (avisado ao dono):** licitação de compra cujo portal marca todos os
      itens como "serviço" fica de fora nos segmentos com regra (5 abertas em 29/12/2026).

## Medição da nota por segmento (15/12/2026)

155. **Nota em 3 camadas, medida e ainda não ligada ao site.** A pedido do dono do projeto, a
    partir do relatório de palavras-chave de 14/12/2026: objeto da compra, nomes-padrão dos
    itens (PDM do CATMAT, com confirmação e exclusão pelo descritivo) e termos no texto do
    edital, com pesos e faixas em `config/busca_urologia.json`. Módulo puro em `src/lib/nota`
    e comandos `pnpm nota:teste`, `nota:amostra` e `nota:referencia` (só consultam o PNCP).
    Nos 20 pregões reais do relatório: 19 em alta ou revisar; a regra de hoje não reconhece
    nenhum item de urologia em 14 deles. Em 1.030 editais abertos: 6 alta, 5 revisar. O
    coletor, a triagem e as telas não mudaram; como ligar (onde mora a configuração, o que a
    nota substitui, serviços, ME/EPP) está em aberto, em `docs/BUSCA-POR-SEGMENTO.md`.

## Decisões tomadas na etapa 14 (nota ligada ao site)

156. **As seis propostas, aprovadas em 15/12/2026 ("ligar como proposto"):** (1) a regra mora
    no segmento (`segmentos.regra_nota`, editável em Admin > Segmentos; o arquivo de `config/`
    é a carga inicial e a bancada de medição); (2) a nota substitui só o nível "só segmento";
    (3) os nomes comerciais valem na descrição dos itens; (4) licitação só de serviço não
    recebe nota; (5) exclusiva ME/EPP rebaixa, mas não tira da lista; (6) dicionário produto →
    nome-padrão no casamento com o catálogo.
157. **Onde a nota é calculada:** na triagem por organização (TypeScript, `src/lib/triagem/motor.ts`),
    porque depende do porte da empresa (ME/EPP) e das exclusões dela. Fica em
    `oportunidades.nota`, `nota_faixa` e `nota_detalhes` (a explicação, em JSON). Com mais de
    um segmento com regra, vale a maior nota. Sem itens (licitação ainda não coletada, ou
    fora da área da saúde) não há nota.
158. **Prioridade 1 ("só segmento"):** itens com palavra-chave de segmento SEM regra, ou nota
    em "revisar" ou acima em algum segmento com regra. Nos segmentos com regra, a marcação
    por palavra-chave do coletor é ignorada pela triagem e pela tela de detalhe: item do
    segmento é o que pontua. `VERSAO_DA_TRIAGEM` passou a 3 (todas as organizações são
    triadas de novo).
159. **Coletor:** continua marcando por palavra-chave (a Busca usa) e, além disso, marca o item
    que pontua na regra e mantém a licitação cujo objeto e itens já dão "revisar". A
    assinatura da classificação passou a incluir as regras: mudar a regra reclassifica o que
    já foi coletado (até 1.500 licitações por rodada). A descoberta busca também os
    nomes-padrão sem barra e os nomes comerciais de duas palavras ou mais. Regra com defeito
    não derruba a rodada: é ignorada com aviso.
160. **Camada 3 sem guardar o texto do edital:** a leitura dos editais procura a união dos
    termos `edital_confirma` das regras e grava só os achados (`compra_editais.termos`), com
    a assinatura da lista procurada (`termos_assinatura`); se a lista muda, os editais já
    lidos voltam para a fila. `null` na assinatura = edital não lido para a nota: a tela diz
    "ainda não lido". O workflow ganhou uma segunda passada da triagem depois dos editais.
161. **Dicionário:** o nome do produto é lido pela regra como se fosse um item; se pontua, o
    produto pertence àquele nome-padrão. Só vale quando o item e o produto não têm o nome em
    comum (aí quem julga é o texto, como antes). Score 90 com medida confirmada
    ("compatível"); 74 sem medida para comparar e 68 ou 54 com medida diferente (no máximo
    "verificar"). `detalhe.nomePadrao` e `detalhe.soONome` explicam o casamento na tela.
162. **Gatilho:** mudar `regra_nota` atualiza `triagem_config_em` das organizações que têm o
    segmento (trigger `segmentos_mudou_regra`), o que refaz a triagem delas.
163. **Tamanho do lote da triagem (15/12/2026).** Na primeira rodada com a nota, a
    reclassificação mexeu em 842 licitações e o pedido de 200 licitações / 20 mil itens passou
    do limite de 8 segundos do banco (`statement timeout`); a triagem da rodada falhou. O
    coletor passou a pedir 100 licitações / 8 mil itens e, se o banco cortar o pedido por
    tempo, a triagem pede a metade (até 10 licitações / mil itens) e segue do tamanho que
    funcionou. Refeita assim, a triagem comparou 381 licitações em 4 lotes.
164. **Medição em produção (15/12/2026, MEDHCIR, SC e SP).** Oportunidades novas com disputa
    futura: antes 38 (2 com item compatível, 12 com item a verificar, 24 "só segmento");
    depois 15 (2, 13 e nenhuma pela nota). As 24 "só segmento" eram quase todas de material
    de enfermagem genérico. Ponto em aberto, levado ao dono da regra: licitação pequena com
    um único item de urologia (ex.: só um "Conjunto Nefrostomia Percutânea", peso 7) fica
    abaixo de 20 e sai da lista.
165. **Site lento durante a reclassificação (15/12/2026).** A regra nova e, em seguida, a
    mudança da "caneta" fizeram o coletor baixar e regravar os itens de todas as licitações
    abertas duas vezes (rodadas de 46 min com 842, 804 e 386 regravadas). Com 4 gravações
    em paralelo no banco do plano gratuito, as telas de Oportunidades passaram do limite de
    8 segundos (medido: uma conta simples levava 5,0 s com o coletor gravando e 0,7 s sem).
    O coletor passou a gravar 2 de cada vez (`COLETOR_PARALELAS` muda isso).
166. **Reclassificação leve (aprovada em 15/12/2026).** Quando só a regra muda, os itens no
    PNCP são os mesmos. Para a licitação da saúde, o coletor lê os itens guardados
    (`coletor_itens_guardados`), classifica de novo e grava só a diferença nas marcas de
    segmento, os segmentos da licitação e a versão da regra (`coletor_reclassificar_compra`).
    Não baixa do PNCP, não regrava `compra_itens` e só marca `conteudo_alterado_em` (triagem
    de novo) quando algo mudou. Continua baixando: licitação descartada (sem itens
    guardados), licitação que sairia da saúde (o caminho completo apaga os itens), itens
    apagados pela retenção, item com `material_ou_servico` vazio (preenche uma vez),
    retificação no PNCP e falha do banco no caminho leve. Medido em produção com 150
    licitações e 14.507 itens, sem gravar: 1,7 s para ler e 0,6 s para gravar no total
    (cerca de 15 ms por licitação), nenhuma marca regravada e nenhuma triagem refeita.
167. **Piso pela maioria dos itens (aprovado em 15/12/2026, "entrar como revisar").** Um
    pregão pequeno e todo do segmento soma poucos pontos (um item de "conjunto nefrostomia
    percutânea" dá 7) e ficava fora da lista. Agora, quando pelo menos a fração
    `pontuacao.maioria_dos_itens` (0,5 na Urologia) dos itens de material é do segmento, a
    nota sobe para a linha de "revisar"; nunca passa disso por esse motivo. É a última conta,
    depois dos rebaixamentos. Contam só os itens confirmados (não o que veio só com o nome,
    nem o de outra área) e de nome com peso a partir de `pontuacao.maioria_peso_minimo` (3
    na Urologia). O peso mínimo veio da medição na amostra de 1.030 licitações abertas: sem
    ele, o piso trazia 6 licitações, 4 delas vasculares (fio-guia 0,035" e introdutor
    percutâneo arterial, que o catálogo federal descreve do mesmo jeito para as duas áreas);
    com ele, só as 2 certas (kit de nefrostomia em SP e fibra de laser no ES). Na triagem, o
    total é o da licitação inteira: os itens que a empresa excluiu continuam na conta
    (`itensDeMaterial`), para uma licitação geral não virar "pequena". O campo `maioria` vai
    em `nota_detalhes` e a tela explica a linha ("O único item de material é do segmento").
    Os dois campos são opcionais: segmento sem eles não tem piso. Os 20 pregões do relatório
    não mudaram (17 alta, 2 revisar, 1 descartar).
    Em produção (15/12/2026, 21h UTC): ligar a regra foi a primeira reclassificação leve de
    verdade. A rodada reclassificou 1.118 licitações pelos itens guardados e baixou 355 (as
    que ainda não tinham `material_ou_servico` e as novas); a fase de itens levou 10 minutos
    (antes, a rodada inteira de 45 não bastava) e o site não registrou erro. A rodada
    seguinte baixou 8. Na MEDHCIR entraram pelo piso as duas licitações esperadas (kit de
    nefrostomia em SP e fibra de laser no ES), com nota 20.

## Identidade visual (09/12/2026)

109. **Paleta azul acinzentada,** escolhida pelo dono do projeto: `#3C5A73` (botões, item
    ativo, links), `#7FA7C8` (só detalhes, como o anel de foco: o contraste com o branco é de
    2,5:1 e não serve para texto), `#C1D9EE` (bordas e fundo do menu lateral) e `#E7F2FB`
    (fundos discretos), sobre branco. No menu lateral, o item ativo é branco e o texto discreto
    usa `#3C5A73` (5,0:1 sobre o fundo do menu; o tom normal daria 4,0:1): a classe
    `menu-lateral` troca essas variáveis só ali. O texto usa `#16242F` e o texto discreto,
    `#52687B` (5,8:1 sobre branco e 5,1:1 sobre o azul bem claro). Tudo fica nas variáveis de
    `src/app/globals.css`; os e-mails repetem os tons em `src/lib/email/layout.ts`. As cores
    com significado não mudaram: âmbar (atenção), verde, vermelho, as duas séries dos gráficos
    e as etiquetas de segmento. O azul-celeste das etiquetas foi para o fim da lista, por se
    confundir com os fundos do tema. O modo escuro tem a paleta derivada, mas ainda não há
    botão para ligá-lo.

## O que a API do PNCP mostrou (conferido em 22/11/2026)

- **Busca** (`/api/search/`): aceita `modalidades=6|8` e `ufs=PR|SC`; devolve
  `numero_controle_pncp`, `orgao_cnpj`, `ano`, `numero_sequencial`, `uf`, `situacao_id`,
  `data_fim_vigencia` (igual à `dataEncerramentoProposta`), `description` (objeto) e
  `valor_total_estimado`.
- **Consulta** (`/api/consulta/v1/contratacoes/proposta` e `/orgaos/{cnpj}/compras/{ano}/{seq}`):
  página de no máximo 50; campos `objetoCompra`, `dataEncerramentoProposta`,
  `situacaoCompraId`, `unidadeOrgao.ufSigla`.
- **Datas** vêm sem fuso, no horário de Brasília.
- **Instabilidade:** no dia do desenvolvimento a API principal (`/api/pncp/v1`, itens e
  arquivos) ficou horas devolvendo 503, e houve respostas vazias e timeouts esporádicos.

- **Itens** (`/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens`), conferidos em
  23/11/2026 na primeira rodada real (59 mil itens): `numeroItem`, `descricao`, `quantidade`,
  `unidadeMedida`, `valorUnitarioEstimado`, `valorTotal`, `tipoBeneficio` (1 = exclusivo
  ME/EPP, 3 = cota reservada, 4 = sem benefício, 5 = não se aplica) e
  `situacaoCompraItemNome`. O `numeroItem` nem sempre é 1, 2, 3: alguns sistemas mandam um
  identificador grande.
- **Lote/grupo não existe na API de itens.** Nenhum dos 59 mil itens trouxe esse campo. Para
  o alerta de "lote incompleto" (etapa 5) restam a descrição do item, que em poucos casos
  cita "LOTE 1", e o texto do edital (etapa 10).
- **Arquivos** (`.../arquivos`): `sequencialDocumento`, `titulo`, `tipoDocumentoNome`, `url`.
- **A busca derruba conexões ao acaso.** Nas rodadas reais de 22/11/2026, 73 e depois 91
  de 294 termos falharam. Um teste com a mesma consulta repetida mostrou cerca de 65% das
  conexões cortadas em menos de meio segundo (`UND_ERR_SOCKET`, também com `curl`), sem
  relação com o termo nem com o ritmo. Com 4 tentativas, a chance de um termo falhar era
  de uns 18%; com 10, cai para perto de 1%. Por isso o cliente conta as quedas de conexão
  à parte (até 10 tentativas, espera de 0,5 s a 4 s) das falhas lentas (tempo esgotado,
  429 e 5xx: até 4 tentativas, espera crescente), a busca usa 2 chamadas simultâneas e os
  termos que ainda falharem são repetidos no fim, um por vez.
- **Escala:** os 221 termos que responderam acharam 1.533 editais abertos com disputa em
  até 30 dias.
