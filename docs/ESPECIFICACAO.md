# Projeto: MVP de SaaS de prospecção e triagem de licitações (área da saúde)

## Contexto
Sou distribuidor de produtos médicos e hoje uso agentes de IA para achar e triar licitações no PNCP.
Quero transformar isso num SaaS web para outros distribuidores da área da saúde.
Neste MVP a triagem é 100% SEM IA (regras, palavras-chave, medidas e similaridade de texto).
Público: distribuidores regionais da saúde (não atendem o Brasil inteiro).
Idioma da interface: português do Brasil. Fuso: America/Sao_Paulo. Moeda: R$ (formato 1.234,56).

## Como quero que você trabalhe
1. ANTES de escrever código, me apresente: arquitetura, modelo de dados (tabelas e relações), lista de telas e um plano em etapas (marcos). Espere minha aprovação.
2. Construa por etapas, com algo funcionando ao fim de cada uma. Ao fim de cada etapa, me diga o que testar.
3. Se uma decisão minha estiver ambígua ou for ruim tecnicamente, pergunte ou sugira alternativa, não chute.
4. Nunca coloque segredos no código nem no git: use .env e entregue um .env.example.
5. Entregue README com como rodar local, como fazer deploy e como configurar as integrações.

## Stack sugerida (pode propor outra, justificando)
- Front + API: Next.js (App Router) + TypeScript + Tailwind + shadcn/ui, deploy na Vercel.
- Banco, login e arquivos: Supabase (Postgres, Auth, Storage), com Row Level Security em TODAS as tabelas de cliente.
- Coletor do PNCP: worker agendado (Python ou Node, você escolhe e justifica) rodando a cada 2 horas, por cron (Supabase cron, Vercel Cron, GitHub Actions ou Railway).
- E-mail transacional: Resend (ou similar).
- Leitura de Excel/CSV no upload: SheetJS (xlsx) ou equivalente.

## Multiempresa (multi-tenant)
- Cada cliente é uma ORGANIZAÇÃO (empresa) com um ou mais usuários.
- Tudo que é do cliente (catálogo, preços, oportunidades, status, integrações, filtros) pertence à organização e é isolado por RLS.
- Os dados públicos do PNCP (licitações, itens, arquivos) são GLOBAIS: coletados uma vez e compartilhados entre todos os clientes. A triagem de cada cliente é uma camada por cima.

## Funcionalidades do MVP

### 1. Cadastro, login e onboarding
- Cadastro e login com e-mail/senha e com Google.
- Onboarding em passos:
  a) dados da empresa: razão social, CNPJ, porte (ME/EPP ou demais);
  b) ESTADOS atendidos: seleção múltipla de UFs, com botões "todos" e "limpar";
  c) SEGMENTOS de interesse (lista abaixo);
  d) subir a tabela de preços (pode pular e fazer depois).
- O cliente pode alterar tudo isso depois em "Configurações".

### 2. Segmentos (taxonomia da saúde)
- Tabela de segmentos, editável por um usuário ADMIN da plataforma (eu), com:
  nome, palavras-chave, sinônimos/abreviações e termos de exclusão.
- Seed inicial (monte as palavras-chave de cada um):
  Urologia/Endourologia, Cirurgia Geral, Laparoscopia, Histeroscopia, Endoscopia Digestiva,
  Ortopedia, Cardiologia/Hemodinâmica, Neurocirurgia, Oftalmologia, Otorrinolaringologia,
  Ginecologia/Obstetrícia, Anestesia, UTI/Terapia Intensiva, Curativos, Materiais de consumo hospitalar,
  Equipamentos médico-hospitalares, Laboratório/Diagnóstico.
- Exemplo de exclusão: "Urologia" não deve casar com "sonda de Foley" se o cliente marcar Foley como exclusão.
- Regra de produtos do segmento (opcional por segmento, editável pelo ADMIN em Admin > Segmentos, em JSON; nasceu em 15/12/2026 como "regra da nota"): termos fortes do objeto e nomes-padrão dos itens, com o que confirma, o que exclui e os nomes comerciais de cada um. **Não há mais nota nem linha de corte (decisão do dono do projeto em 29/12/2026):** os pesos, as faixas, os termos médios do objeto e os termos de edital do arquivo continuam aceitos, mas não são usados. Segmento sem regra continua valendo só pelas palavras-chave. A primeira regra é a de Urologia (carga inicial em `config/busca_urologia.json`). Em 29/12/2026 Laparoscopia, Cirurgia Geral e Histeroscopia ganharam regra (`config/busca_laparoscopia.json`, `busca_cirurgia_geral.json` e `busca_histeroscopia.json`), por pedido do dono do projeto, com duas decisões dele: Cirurgia Geral mantém fio de sutura e dreno e deixa de incluir lâmina de bisturi e instrumental comum (pinça, tesoura, afastador); alça de ressecção e elemento de trabalho contam também para Histeroscopia, mesmo sendo os mesmos itens da Urologia. Um nome de produto pode ficar fora da busca do PNCP (`"buscar": false`) quando é genérico demais; o item continua sendo reconhecido nas licitações achadas por outro termo.

### 3. Coletor do PNCP (global, sem IA)
- APIs públicas do PNCP (sem login):
  - Busca: https://pncp.gov.br/api/search/?q="<termo>"&tipos_documento=edital&ordenacao=-data&pagina=N&tam_pagina=100&status=recebendo_proposta
  - Plano B, quando a busca estiver fora do ar (acontece): https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao?dataInicial=AAAAMMDD&dataFinal=AAAAMMDD&codigoModalidadeContratacao=6&pagina=1&tamanhoPagina=50 (filtrável por uf, cnpj e codigoUnidadeAdministrativa)
  - Detalhes: https://pncp.gov.br/api/consulta/v1/orgaos/{cnpj}/compras/{ano}/{seq} (situacaoCompraId: 1 Divulgada, 2 Revogada, 3 Anulada, 4 Suspensa; dataAberturaProposta, dataEncerramentoProposta)
  - Itens: https://pncp.gov.br/api/pncp/v1/orgaos/{cnpj}/compras/{ano}/{seq}/itens?pagina=1&tamanhoPagina=500 (descrição, quantidade, unidade, valor unitário estimado, grupo/lote, benefício ME/EPP por item; confira os nomes reais dos campos na resposta)
  - Arquivos: .../compras/{ano}/{seq}/arquivos
  - Link público do edital: https://pncp.gov.br/app/editais/{cnpj}/{ano}/{seq}
  - Chave única: "Controle PNCP" = {cnpj}-1-{seq com 6 dígitos}/{ano}.
- Busca pelos termos de TODOS os segmentos, só para disputas de hoje até hoje + 30 dias.
- Grava compra, órgão, UF, município, modalidade, número, objeto, datas, situação e itens. Atualiza situação e datas a cada rodada (adiada, suspensa, revogada).
- Sem duplicar. Com retentativa, pausa entre chamadas e registro de erros (tabela de log das rodadas).
- Licitação que o PNCP informa ter sido excluída (resposta 410 no detalhe) fica no sistema marcada como "Excluída do PNCP" (situação 99, código nosso) e deixa de ser conferida. (Aprovado em 25/11/2026.)
- Filtro "área da saúde": manter só compras com pelo menos um item que case com algum segmento.
  - Nos segmentos com regra de produtos (15/12/2026, revisto em 29/12/2026): o item também casa com o segmento quando é de um nome de produto da regra (nome-padrão do catálogo federal confirmado pelo descritivo, ou nome comercial em qualquer ponto da descrição), mesmo sem palavra-chave; e a licitação é mantida quando o objeto cita um termo forte do segmento ("urologia", "litotripsia") e há ao menos um item de material. A busca no PNCP inclui os nomes-padrão e os nomes comerciais da regra. O coletor guarda se cada item é material ou serviço (informação do PNCP).
- Retenção (aprovada em 24/11/2026, para o banco caber no plano gratuito): os itens das licitações com disputa encerrada há mais de 30 dias que nenhuma organização aprovou são apagados. A licitação (objeto, datas, situação, arquivos), as oportunidades e as decisões ficam; as aprovadas guardam os itens. O prazo é configurável.
- Leitura do edital (aprovada em 26/11/2026, depois de uma medição com 60 editais): baixar o edital e o termo de referência, extrair o texto (pdftotext) e procurar frases sobre amostra, comodato e visita técnica, para os alertas do item 5. Guardar só os trechos encontrados, não o texto inteiro (não cabe no plano gratuito do banco). Desde 29/12/2026 a leitura não procura mais os termos de edital das regras dos segmentos (serviam à nota, que deixou de existir).

### 4. Catálogo e tabela de preços (por organização)
- Tela "Catálogo" com tabela editável (incluir, editar, excluir, buscar).
- Colunas obrigatórias: ID; REFERÊNCIA; PRODUTO; PREÇO PROPOSTA; LANCE MÍNIMO.
- Colunas opcionais: segmento, palavras-chave/sinônimos do produto, medidas, marca, fabricante, registro ANVISA.
- Importação de Excel (.xlsx) e CSV:
  - modelo para download;
  - pré-visualização com validação linha a linha (preço com vírgula ou ponto, campos vazios, IDs repetidos);
  - opção de "atualizar pelo ID" ou "substituir tudo";
  - relatório do que entrou, mudou e deu erro.
- Upload de arquivos por produto (catálogo técnico em PDF, registro ANVISA) no Supabase Storage, com download.
- Lista de EXCLUSÕES da empresa (termos que ela não fornece), usada na triagem.

### 5. Triagem básica sem IA (por organização)
Para cada licitação nova nas UFs do cliente, comparar CADA item com o catálogo dele:
- Normalizar textos: minúsculas, sem acento, abreviações comuns (fr/french, cm, mm, µm/micra, ml, un/unid).
- Extrair medidas com regex (ex.: 6Fr, 26 cm, 270 µm, 0,035") e comparar com as do produto.
- Pontuar a semelhança: palavras-chave e sinônimos do produto, similaridade de texto (pg_trgm no Postgres, ou equivalente) e medidas compatíveis.
- Aplicar exclusões do cliente e do segmento.
- Lote/grupo: indicar "lote completo" ou "lote incompleto (faltam itens X, Y)".
- Exclusivo ME/EPP: marcar o item. Se a empresa NÃO é ME/EPP, NÃO descartar: mostrar o alerta "exclusivo ME/EPP – repassar a parceiro".
- Alertas por palavra no objeto/edital (quando houver o texto): amostra, comodato, visita técnica, exclusiva ME/EPP.
- Alertas do texto do edital (aprovado em 26/11/2026): dois níveis, sempre com o trecho. "Exige amostra" quando há frase clara de exigência; "Cita amostra, conferir" nos demais casos em que a palavra aparece. O sistema NUNCA afirma que o edital não exige amostra (ou qualquer outra coisa): na dúvida, mostra o trecho para a pessoa conferir. O mesmo vale para comodato ("Prevê comodato" / "Cita comodato, conferir") e visita técnica (sempre "Cita visita técnica, conferir"). Exclusiva ME/EPP continua vindo do PNCP, item a item.
- Resultado da oportunidade: score, itens compatíveis (item, descrição, qtd, unidade, valor de referência, produto sugerido, preço proposta, lance mínimo), alertas e valor estimado.
- Valor de referência abaixo do LANCE MÍNIMO do cliente: alerta "referência abaixo do seu mínimo".
- Os limites do score devem ficar fáceis de ajustar (configuração).
- Entrada pelo segmento, sem nota (decisão do dono do projeto em 29/12/2026: "se a busca achar uma palavra-chave relevante, o pregão já deve aparecer"; substitui a nota do segmento aprovada em 15/12/2026; continua sem IA). A licitação sem item do catálogo é oportunidade ("só pelo segmento") quando:
  - um item cita uma palavra-chave de um segmento da empresa (sonda de Foley numa licitação geral volta a contar), ou
  - um item é de um nome de produto da regra do segmento (nome-padrão confirmado pelo descritivo, ou nome comercial), ou
  - o objeto cita um termo forte da regra do segmento e a licitação tem ao menos um item de material.
  - Não há pontos, faixas ("alta", "revisar") nem linha de corte, e o texto do edital não entra nessa decisão. O refino da busca fica para uma etapa seguinte, que depende de autorização do dono do projeto.
  - Item de serviço não conta nos segmentos com regra de produtos (consulta, teleconsulta, sobreaviso), e a licitação só de serviço não entra pelo objeto. Nos segmentos sem regra, nada muda.
  - Exclusiva ME/EPP: nunca tira a licitação da lista; entra com o alerta do item 5.
  - O que a empresa excluiu (Catálogo > Exclusões) continua não contando. O casamento item a item com o catálogo continua igual.
  - Dicionário produto → nome-padrão (15/12/2026, mantido): o produto do catálogo cujo nome traz um nome comercial da regra ("Cateter duplo J") casa com o item que o edital chama pelo nome-padrão ("Endoprótese luminal"). Só é "compatível" com medida confirmada; sem medida para comparar ou com medida diferente fica "verificar"; item só com o nome, sem descritivo, leva o aviso "confira no edital".
  - As colunas da nota no banco ficam vazias (não foram apagadas); a limpeza fica para depois do refino da busca.

### 6. Busca
- Barra de pesquisa por PALAVRA-CHAVE (busca no objeto e na descrição dos itens).
- Filtro por SEGMENTO (um ou vários).
- Filtro por UFs (seleção múltipla; padrão = UFs do cliente), período da disputa, modalidade, situação e "só com itens do meu catálogo".
- Salvar filtros como "buscas salvas".
- Cada resultado mostra a plataforma da disputa, como nos cards de Oportunidades (item 7).

### 7. Oportunidades (tela principal após o login)
- Lista em formato caixa de entrada: card com data/hora da disputa, órgão, UF, nº, objeto resumido, nº de itens compatíveis, valor estimado e alertas.
- Plataforma da disputa no canto superior direito do card, aqui e na Busca (pedido pelo dono do projeto em 11/12/2026): o nome do portal em que o pregão acontece (Compras.gov.br, BLL Compras, Licitanet etc.), tirado do link que o órgão informa ao PNCP. Quando o órgão não informa o link, o sistema busca no PNCP quem enviou a licitação e mostra uma de três coisas: (a) a plataforma deduzida por uma regra aprovada, sempre seguida do aviso "confira no edital" (primeira regra, aprovada pelo dono do projeto em 11/12/2026: licitações do Estado de Santa Catarina, como as da Secretaria de Estado da Saúde, aparecem como "Portal de Compras SC (e-LIC)"); (b) "Publicada por X", quando não há regra, porque quem publica muitas vezes é só o sistema de gestão da prefeitura e não o portal da disputa; (c) "Plataforma não informada", quando nem isso se sabe. O sistema não chuta: toda dedução vem marcada.
- Status por organização: Nova → Aprovada (agendada) / Descartada; depois da data: Disputada; opcional Ganha/Perdida.
- Ordem das novas: com item do catálogo primeiro; dentro de cada nível, a data da disputa mais próxima. Não há selo de nota no card (29/12/2026).
- Ações: Aprovar, Descartar (com motivo), abrir o detalhe.
- Página de detalhe: dados do edital, tabela de itens compatíveis e não compatíveis, alertas, link do PNCP e lista de arquivos com download. Nessa ordem na tela: os alertas (com os trechos do edital) ficam depois dos outros itens do edital e antes dos arquivos (pedido pelo dono do projeto em 11/12/2026).
  - Na página de detalhe, os itens dos segmentos de interesse da empresa ficam destacados ("pintados"), com uma cor por segmento, para o distribuidor identificar rápido quais itens são de cada segmento. (Pedido em 24/11/2026.)
  - No cartão da lista, cada segmento de interesse presente na licitação aparece com a mesma cor e a quantidade de itens. (Pedido em 24/11/2026.)

### 8. Dashboard (botão "Dashboard" no menu)
- Cartões:
  - Licitações DISPUTADAS: aprovadas com data de disputa já passada (ou status Disputada).
  - Licitações AGENDADAS: aprovadas com disputa futura.
  - VALOR ESTIMADO EM DISPUTA: soma, nas licitações AGENDADAS, de (quantidade do item × LANCE MÍNIMO do produto vinculado), com base na tabela de preços do cliente.
- Filtro por período. Um gráfico simples por mês e por UF. Uma lista das próximas disputas.
- Deixar claro na tela que o valor usa o LANCE MÍNIMO da tabela do cliente.

### 9. Integrações (área "Integrações", com arquitetura que permita adicionar outras)
- Google Agenda e Google Drive por OAuth do Google, com o menor escopo possível (calendar.events e drive.file).
- Ao APROVAR uma oportunidade (ou por um botão):
  - Agenda: criar o evento na agenda escolhida pelo cliente, com título "PE <nº>/<ano> - <Órgão>", início na hora da disputa, duração de 1 hora e descrição com os itens compatíveis, quantidades, alertas e o link do PNCP. Não duplicar; atualizar o evento se a data mudar.
  - Drive: criar, numa pasta-raiz escolhida pelo cliente, a pasta "<Mês AAAA>/PE <nº>.<ano> - <Órgão> DD.MM", com as subpastas "0. Planejamento", "1. Edital e Anexos", "2. Habilitação", "3. Proposta atualizada" e "4. Resultados". Salvar os arquivos do PNCP em "1. Edital e Anexos".
- Me explique no README o que é preciso para o Google aprovar o app (tela de consentimento, verificação dos escopos).
- Deixe preparada (sem implementar) a estrutura para futuras integrações: Outlook/Microsoft, WhatsApp e webhook.

### 10. Notificações
- E-mail diário (horário configurável) com as oportunidades novas das UFs e segmentos do cliente.
- Opção de desligar.

### 11. Monitoramento das licitações (incluído pelo dono do projeto em 26/11/2026)
- Acompanhar as licitações que a empresa aprovou, depois da decisão de participar: mensagens do pregoeiro no chat, convocações com prazo, diligências, suspensão ou remarcação e resultado.
- Portais iniciais: Compras.gov.br e Licitações-e (Banco do Brasil).
- O aviso precisa ser quase instantâneo: uma espera de minutos não atende. Meta de até 30 segundos no Compras.gov, a confirmar na validação.
- Alertas sem IA: mensagem dirigida ao CNPJ da empresa, categoria da mensagem, palavras-chave e prazo lido do texto.
  - Dois níveis (construído em 13/12/2026). **Urgente:** a mensagem é com a empresa (dirigida ao CNPJ, ou cita o CNPJ ou a razão social) e foi escrita pelo pregoeiro ou pelo sistema. **Importante:** aviso do pregoeiro a todos, abertura ou mudança da sessão, fase recursal, suspensão ou retomada, movimento em item que casou com o catálogo, ou palavra-chave da empresa. As demais mensagens ficam só no chat.
  - As palavras-chave são da empresa (até 30), cadastradas pelo responsável em Configurações.
  - O prazo só aparece quando está escrito na mensagem, sempre com o trecho de onde saiu e o aviso "confira na mensagem". O sistema não calcula prazo em dias (úteis ou corridos).
  - "Visto" vale para a empresa toda. O som e a notificação do navegador são escolhidos por navegador (tudo, só urgentes, nada).
- Avisos no sistema (som e notificação) e, para os alertas urgentes, disparo de uma tarefa agendada na conta do Claude da empresa (decisão do dono do projeto em 13/12/2026, no lugar do aviso no celular e por e-mail; construído em 13/12/2026).
  - O site é o gatilho: quando chega um alerta urgente, ele dispara a tarefa, que abre uma sessão no Claude da empresa e começa a preparar a resposta. Os alertas importantes ficam só no sino.
  - Cada empresa configura a sua tarefa em Configurações (endereço e chave de disparo). A chave fica guardada no banco, fora do alcance das telas, e não volta a aparecer.
  - Vai só a mensagem do alerta, nunca o chat inteiro, e nunca CPF. Cada envio fica registrado (hora, licitação, motivo e resultado). Cada alerta é enviado uma vez, com até 20 disparos por hora por empresa.
  - Junto com a mensagem nova vão, como contexto, as mensagens urgentes do mesmo pregão que já tinham sido enviadas à tarefa nas últimas 24 horas (até 8), para a sessão ter o pedido original e os prazos. O site espera 45 segundos depois da primeira mensagem urgente antes de disparar, para as mensagens em sequência irem na mesma sessão (decisão do dono do projeto em 20/12/2026).
  - A tarefa só prepara: nada é enviado ao portal sem a autorização da pessoa. A classificação dos alertas continua sem IA; a IA fica na conta do Claude da empresa, fora do site.
- Eventos do PNCP na linha do tempo do cartão, para todos os portais (construído em 14/12/2026). Depois da disputa, o coletor continua conferindo no PNCP, a cada 2 horas, as licitações que estão no Quadro de alguma empresa (em andamento, ou encerradas há até 28 dias).
  - A linha do tempo é resumida: resultado = uma linha por dia, que abre com os itens, o vencedor e o valor (dados públicos), com os itens do catálogo e as vitórias da própria empresa em destaque; mudança de data e de situação = uma linha por mudança, com o antes e o depois; arquivo = uma linha por arquivo; resultado corrigido pelo órgão = uma linha com a justificativa. Retificação de item sem efeito visível não aparece.
  - Viram alerta no sino, no nível "importante": mudança de data, mudança de situação, arquivo publicado depois que a empresa aprovou a licitação e resultado em item que casou com o catálogo (ou vencido pela empresa). O resto aparece só na linha do tempo. Evento do PNCP não dispara a tarefa do Claude.
  - A tela mostra sempre quando o PNCP foi conferido pela última vez. O site não move o cartão sozinho. CPF de vencedor pessoa física não é guardado.
- Compras.gov.br pela API oficial (Integra Compras, do Serpro), contratada em 10/12/2026. É monitorada toda licitação aprovada, a partir do dia da disputa, enquanto o cartão estiver em andamento e por mais 28 dias depois de ir para ganha, perdida ou sem resultado; cada cartão tem uma chave para ligar ou desligar à mão. Limite de 100 licitações por empresa a cada mês de apuração do Serpro, que o admin da plataforma pode mudar. O chat fica guardado até 90 dias depois de o cartão ser encerrado.
- A tela mostra sempre a hora da última conferência; nunca afirma que não há novidades.
- O chat pode ser filtrado (pedido pelo dono do projeto em 11/12/2026, para pregões com muitos itens): só as mensagens dirigidas à empresa; por item ou grupo, com sugestão dos itens que casaram com o catálogo; sem as mensagens de fornecedores; e por texto. No filtro por item continuam aparecendo as mensagens gerais e as dirigidas à empresa.
- O caminho técnico, os custos, o plano em partes (11.1 a 11.5) e o que ainda precisa ser validado estão em [`MONITORAMENTO.md`](MONITORAMENTO.md). Em 10/12/2026 o dono do projeto aprovou começar a construção antes da medição do atraso numa sessão real; o robô só é ligado depois dessa medição. A medição foi feita em 11/12/2026: atraso mediano de 8,7 segundos e máximo de 14,8, com consultas a cada 15 segundos.
- Continua fora: responder no chat, enviar documentos e dar lances.

### 12. Quadro das licitações aprovadas (Kanban; incluído pelo dono do projeto em 09/12/2026)
- Acompanhar, num quadro de colunas, o que acontece com cada licitação aprovada depois da decisão de participar: proposta, seleção, amostra, habilitação, ata, recurso, encerramento.
- Referência: o Kanban que o dono do projeto já usa (um artefato ligado a uma planilha). O site reproduz o desenho e as regras, não os dados: só entram no quadro as licitações aprovadas no próprio site. Importar a planilha é um segundo passo, a decidir.
- Cada empresa tem as suas colunas e, dentro delas, os status. Começa com 8 colunas e 27 status padrão e pode renomear, reordenar, criar e apagar.
- **Não pode existir cartão "sem etapa":** toda licitação aprovada está sempre em um status, e todo status está sempre em uma coluna. O status é escolhido de uma lista, nunca digitado. O status "A verificar" do artefato não existe no site.
- Aprovar uma oportunidade cria o cartão no status inicial. Desfazer a aprovação ou descartar tira o cartão do quadro.
- Mover: arrastar para a coluna (escolhendo o status quando a coluna tem mais de um), com "Desfazer". No celular, pelo painel do cartão.
- Cada status pode ter uma próxima ação e um prazo padrão (dias corridos ou úteis a partir de hoje, dias úteis antes ou depois da disputa, ou um ciclo a partir da data da ata). Ao mover, a ação e o prazo do cartão são atualizados.
- Cada status diz o que significa para o resultado: em andamento, ganha, perdida ou sem resultado (não participou, cancelada, só consulta). Mover para um status de ganha ou de perdida vale como marcar a licitação, e só depois da data da disputa. As "sem resultado" não entram nos números do Dashboard.
- Cartão: código, data da disputa, órgão, status, próxima ação, prazo da ação, responsável (um usuário da empresa) e valor ganho. Painel do cartão: status, responsável, prazo, dados da ata (assinatura, renovação, vigência), observações e links.
- Filtros: busca, responsável e "ações vencidas ou de hoje".
- Fora deste item: sincronização com planilhas externas, resumo da próxima ação por IA e histórico de quem moveu cada cartão.

### 13. Proposta e disputa no Compras.gov.br (incluído pelo dono do projeto em 15/12/2026)
Plano e decisões em [`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md). Só o Compras.gov.br; o Licitações-e fica de fora por enquanto.
- **Proposta:** a empresa prepara a proposta no site (por item compatível: produto, marca, modelo, preço unitário e valor final mínimo, vindos do catálogo) e uma extensão do navegador (Chrome e Edge) leva esses dados para a tela de cadastro do Compras.gov.br. O portal não tem um envio final único: cada item é gravado pelo botão Salvar dele. O plano de 15/12/2026 deixava esse clique com a pessoa; em 16/12/2026 o dono do projeto decidiu que a extensão também salva (a proposta pode ser corrigida no portal até a abertura da sessão), nas condições da parte 13.3, abaixo.
- **Proposta no site (parte 13.1, aprovada em 15/12/2026):** a página da proposta abre do cartão do Quadro e vale para qualquer licitação aprovada (preparar não depende do portal). "Preparar" copia os itens que a triagem casou com o catálogo: compatível entra marcado; a verificar e exclusivo ME/EPP (para empresa que não é ME/EPP) entram desmarcados. Modelo/Versão é a referência do produto; Marca/Fabricante é "MARCA / FABRICANTE" do catálogo; valor unitário é o preço de proposta; valor final mínimo é o lance mínimo. A pessoa altera, inclui e tira itens, troca o produto e marca a proposta como pronta. Item que entra sem quantidade, valor, marca ou modelo, ou com o mínimo acima do valor, impede marcar como pronta; o resto (acima do estimado, edital ou catálogo que mudou depois, item a verificar) é aviso. A proposta é uma cópia: mudar o catálogo, refazer a triagem ou o edital ser retificado não a altera; a tela avisa e a pessoa decide atualizar.
- **Proposta por planilha (aprovada em 16/12/2026):** mais um caminho para o mesmo resultado, com os mesmos campos. "Baixar planilha" traz todos os itens do edital (com a proposta de hoje ou, sem proposta, o ID do produto que a triagem confirmou); "Importar planilha" lê Excel (.xlsx) ou CSV. **A planilha manda:** ao importar, ela passa a ser a proposta, e o item que estava na proposta e não está preenchido nela sai. Em cada linha, a célula preenchida vale por cima de tudo; a célula em branco vem do catálogo quando a linha traz o ID do produto (bastam o número do item e o ID) e fica em branco quando não traz; a quantidade em branco é a do edital. Linha sem nada preenchido é item que fica de fora. Antes de gravar, o site mostra a conferência (o que entra, muda e sai, as linhas com erro e o que vai faltar) e a pessoa confirma; linha com erro (item que não existe no edital, ID que não está no catálogo, número ilegível) não entra. Com a proposta marcada como pronta, é preciso reabrir antes de importar. Nada vai ao portal.
- **Grupo (lote):** o PNCP não informa o grupo do item; o site só o reconhece quando a descrição começa pelo lote e avisa para conferir no edital. Para o grupo em que a empresa não fornece todos os itens, "Completar o grupo" inclui os que faltam com o valor, a marca e o modelo padrão definidos pelo responsável em Configurações, com o valor final mínimo igual ao valor.
- **Extensão: ligar e mostrar (parte 13.2, aprovada em 16/12/2026):** a extensão para Chrome e Edge (instalação privada, sem loja) se liga à empresa por um código de uso único gerado em Configurações, válido por 10 minutos; qualquer pessoa da empresa liga o próprio navegador e o responsável pode desligar o de qualquer um. Nesta parte a extensão só lê e mostra: reconhece o pregão aberto no Compras.gov.br, mostra ao lado a proposta preparada no site e compara item a item com a tela do portal, dentro do navegador (nada lido no portal vai para o site; o valor final mínimo não vai para a extensão). Ela não digita, não clica e não salva nada no portal, não chama a API do portal e não toca nas páginas de login do gov.br. O site avisa quando marca/fabricante ou modelo/versão passam dos 50 caracteres que cabem no portal (aviso, não impede marcar como pronta).
- **Declarações da proposta (decisão de 16/12/2026):** o responsável pela empresa guarda em Configurações a resposta padrão para o Termo de Aceitação e para cada declaração de desempate ("sim", "não" ou "a extensão não marca"), marcando que leu e autoriza em nome da empresa; o site registra quem autorizou e quando, e o registro não é apagado. A extensão marca seguindo esse padrão (13.3, entrega 2, abaixo) e, se o texto do termo no portal for diferente do que foi autorizado, não marca e avisa.
- **Extensão: cadastrar no portal (parte 13.3, aprovada em 16/12/2026):** com o painel aberto na tela "Cadastrar proposta" de um pregão cuja proposta está **marcada como pronta** no site, a extensão começa sozinha, depois de uma contagem de 5 segundos que a pessoa pode cancelar (e com um botão de pausar): abre cada item, digita quantidade, valor, marca/fabricante e modelo/versão e clica em Salvar. Ela só salva o item cujos campos, relidos na tela, estão iguais aos da proposta; o item que o portal não aceitar é pulado e listado como pendente, e a extensão segue para os outros. Depois de salvar, confere o valor que o portal mostra; se ele for diferente do enviado, para tudo e avisa. A proposta do site é a oficial: na primeira passada, valor que já estava no portal é substituído e a troca é mostrada. Item que a extensão já cadastrou não é regravado sozinho: se mudar no portal depois, ela mostra a diferença e espera; se a proposta for reaberta e marcada como pronta de novo no site, atualiza os itens que mudaram. A extensão nunca exclui proposta, não mexe em item fora da proposta do site e não dá lances. As declarações são marcadas pelo padrão de Configurações (sem padrão, ou com o texto do termo diferente, não marca). O site registra quem cadastrou, quando e quais itens, e passa a saber quais itens já conferem no portal (só "item n confere", sem valores). **Como ficou (entrega 3, 20/12/2026):** a extensão avisa ao site, por item que ela cadastrou, o número do item e um de três sinais, "gravado" (ela digitou e salvou), "conferido" (já estava igual) ou "mudou" (o que está salvo no portal deixou de ser o da proposta depois do cadastro); nenhum valor, quantidade, marca ou modelo lido do portal sai do navegador. A página da proposta mostra "x de y itens gravados ou conferidos no portal", quem e quando foi o último registro e, em cada item, a situação; o cartão do Quadro mostra a mesma contagem. O site diz o que a extensão viu na hora em que a tela do portal estava aberta, não o estado do portal agora: item alterado no site depois do cadastro aparece como "falta levar de novo ao portal". **Como ficou (entrega 2, 21/12/2026):** antes dos itens, a extensão aceita o Termo de Aceitação (abre o termo, marca as nove declarações e confirma) e marca as duas declarações de desempate, sempre pelo padrão de Configurações. Só aceita o termo se o texto na tela for o mesmo que o responsável autorizou; se for diferente, fecha sem marcar e mostra o trecho que não reconheceu. Nunca troca resposta de desempate que já esteja marcada no portal: se for diferente do padrão, avisa. Enquanto o portal estiver esperando o termo ou as declarações e a extensão não puder marcar, ela não tenta os itens e diz o que falta marcar à mão. Ela também passa as páginas da lista de itens sozinha (o portal mostra 10 por página), só pelos botões de página, e avisa quando um item da proposta não aparece em página nenhuma. O que ela marcou fica anotado só no navegador; nada sobre o termo ou as declarações é enviado ao site.
- **Disputa:** o plano partia do robô oficial do Compras.gov.br (lances automáticos até o valor final mínimo, previstos na IN 73/2022). A validação mostrou que o portal não tem essa função: não há campo de valor final mínimo nem lance automático (conferido pelo dono do projeto em 16/12/2026). Os lances são dados pela pessoa na sala de disputa. O valor final mínimo da proposta fica como o piso da empresa para cada item. **Acompanhar a disputa (parte 13.4, aprovada em 22/12/2026):** com o painel aberto na sala de disputa de um pregão com proposta no site, a extensão só lê a aba que está à vista no portal e mostra, por item da proposta, a situação (etapa aberta, período aleatório, etapa fechada, encerrado), o melhor valor, o valor da empresa, se está ganhando ou perdendo (a sala não mostra número de posição; na etapa fechada o painel diz "sem posição"), o tempo restante quando a tela mostra (aproximado) e o piso ao lado, com a distância até o melhor valor e destaque quando o melhor valor chega ao piso ou passa dele. Um aviso sonoro opcional toca quando a empresa passa a perder um item ou quando o melhor valor chega ao piso. Para isso o piso passa a ir do site para a extensão, só com a proposta marcada como pronta. A extensão não dá lance, não clica em nada na sala e não envia ao site nada do que leu: por decisão do dono do projeto, a disputa fica só no painel da extensão (sem painel no site nem sino), por enquanto. Lance automático só por robô próprio (parte 13.5), que depende de plano e aprovação próprios.
- A senha do gov.br nunca passa pelo site: a extensão trabalha na sessão que a pessoa abriu e se liga à empresa por um código.
- Antes de construir há uma validação com um pregão real (sem enviar nada), que inclui ler os termos de uso do portal.
- Robô de lances próprio só com plano e aprovação próprios, se o acompanhamento da disputa mostrar necessidade.
- Continuam fora: anexar documentos, responder no chat e negociação.

## Fora do MVP (não fazer agora; deixe pontos de extensão)
IA/LLM, proposta e disputa em outros portais que não o Compras.gov.br (item 13), robô de lances próprio sem aprovação específica (item 13), gestão de atas e empenhos (saldo, consumo, pedidos), cobrança/assinatura (só deixe o campo "plano" na organização). O acompanhamento do pós-disputa pelo quadro (item 12) e pelo monitoramento (item 11) deixou de estar fora. O preparo da proposta e o cadastro no Compras.gov.br por extensão do navegador (item 13) deixaram de estar fora em 15/12/2026. Aviso do chat por Telegram e por e-mail fica fora (13/12/2026): o aviso fora do site é o disparo da tarefa do Claude, que não põe IA dentro do site.

## Requisitos gerais
- Interface responsiva (funcionar bem no celular), simples e rápida.
- LGPD: páginas de Termos de Uso e Política de Privacidade (texto provisório) e opção de excluir a conta.
- Testes: pelo menos da importação do Excel, da triagem (casos com medida certa e errada, exclusão, lote incompleto, ME/EPP) e das regras de RLS.
- Dados de exemplo (seed) para eu testar sem esperar o coletor.
- Painel ADMIN simples para mim: segmentos, rodadas do coletor (sucesso/erro) e organizações cadastradas.
