# Telas do Compras.gov.br para o fornecedor (mapa da validação 13.0)

Mapa lido em 16/12/2026 no navegador do dono do projeto, já logado, **só com leitura**: nada foi
salvo, enviado nem digitado. Não há aqui valores, CPF, senha, token nem cookie. Serve de base
para a extensão (partes 13.2 a 13.4 de [`PROPOSTA-E-DISPUTA.md`](PROPOSTA-E-DISPUTA.md)).

Pregões usados: um já fora da disputa (etapa "Seleção de fornecedores") e um ainda recebendo
propostas. O que só aparece com **item em disputa** não foi visto e está marcado assim.

O portal muda sem aviso. Antes de confiar em um seletor, confira de novo na tela.

## Geral

- Endereço: `https://cnetmobile.estaleiro.serpro.gov.br`, rotas em
  `/comprasnet-web/seguro/fornecedor/...`. Aplicação Angular com PrimeNG e o design system do
  gov.br.
- **Código da compra** (`compra=`), 17 dígitos: UASG (6) + modalidade (2; `05` = pregão) +
  número (5) + ano (4). Exemplo: UASG 926658, pregão 49/2026 → `92665805000492026`. Compra que
  não existe cai em `/comprasnet-web/compra-nao-encontrada`.
- **Entrada:** a pessoa entra pelo `www.comprasnet.gov.br` com o gov.br, e o menu Compras →
  "Licitação e Dispensa (novo)" abre **uma aba nova** em `/seguro/fornecedor/compras`.
- **A sessão vale só na aba aberta pelo portal.** Abrir o endereço direto em outra aba, ou
  recarregar (F5), leva a `/comprasnet-web/acesso-nao-autorizado` ("Sua sessão pode ter
  expirado ou suas permissões não permitem o acesso ao recurso solicitado", botão "Efetuar
  Login").
- Dentro da aba logada, trocar de rota sem recarregar funciona (`history.pushState` +
  `popstate`). Ir da mesma rota para a mesma rota com outro `compra=` não recarrega os dados:
  é preciso passar por outra rota antes.
- **Captcha:** nenhum desafio visível na área logada. As listagens levam `captcha=<token>` na
  chamada (hCaptcha invisível) e as telas têm dois iframes. Consequência: a extensão **lê a
  tela** e deixa a própria página fazer as chamadas; não chama a API por conta própria.
- **Cabeçalho da compra** (por `aria-label`): `Tela inicial`, `Recarregar página`,
  `Adicionar aos favoritos` / `Remover dos favoritos`, `Downloads relacionados a compra`,
  `Quadro Informativo`, `Informações adicionais da compra`, e um botão sem rótulo com o ícone
  `fa-envelope` (Mensagens). Texto: "Pregão Eletrônico N° x/aaaa (SRP) (Lei 14.133/2021)",
  "UASG nnnnnn - ÓRGÃO", "Critério julgamento:", "Modo disputa:", "Objeto:" e, na fase de
  propostas, "Data limite de entrega de propostas: dd/mm/aaaa hh:mm".
- **Etapas** (`role=tab`, com setas para as escondidas):

| Etapa | Rota | Título |
|---|---|---|
| Propostas | `/seguro/fornecedor/cadastro-propostas?compra=` | Cadastrar propostas |
| Disputa | `/seguro/fornecedor/disputa?compra=` | Enviar lance |
| Seleção de fornecedores | `/seguro/fornecedor/acompanhamento-compra?compra=` | Acompanhamento seleção de fornecedores |

- **Lista de compras** (`/seguro/fornecedor/compras`): abas "Minhas participações" e "Todas as
  compras"; 10 por página; paginação por `aria-label` ("Primeira Página", "Página Anterior",
  "Página n", "Próxima Página", "Última Página"). Cada cartão tem a etapa ("Disputa agendada",
  "Disputa", "Seleção de fornecedores") ou "COMPRA SUSPENSA/REVOGADA" e o botão
  `Participar/acompanhar compra`.

## Cadastro de proposta

Rota `/seguro/fornecedor/cadastro-propostas?compra=<código>`.

**Antes dos itens**

- Bloco "Endereço do fornecedor" (só leitura) com o botão `Sincronizar endereço`.
- "Termo de Aceitação": a caixa fica sempre travada e só é marcada pelo link, que abre o
  diálogo "Termo de aceitação das declarações" (9 declarações, `Marcar todas`, `Confirmar` =
  `data-test="btn-aceitar-declaracoes"`). Sem o aceite a tela avisa que não dá para começar o
  cadastro.
- Declarações de desempate (art. 60 da Lei 14.133), dois pares de Sim/Não:
  `btn-declarar-sim-equidade-genero` / `btn-declarar-nao-equidade-genero` e
  `btn-declarar-sim-programaintegridade` / `btn-declarar-nao-programaintegridade`. **O `value`
  é invertido** ("Não" tem `value="true"`): usar o `data-test`, nunca o `value`.
- **O que a extensão procura aqui (0.5.0, entrega 2 da 13.3):** o link de texto "Termo de
  Aceitação", o diálogo pelo título, as caixas de marcação dentro dele (têm de ser nove, com
  o texto igual ao autorizado), os botões `Marcar todas`, `Confirmar` e `Fechar`, o aviso de
  que falta o aceite, e os quatro `data-test` acima. **A estrutura do diálogo por dentro não
  foi vista** (só a descrição acima): se for diferente, a extensão não marca e diz por quê.
  Ao ver a tela real, conferir `extensao/lib/declaracoes-na-tela.js` e a imitação.

**Cartão do item**

- Fechado: número e nome, selo de ME/EPP, quantidade solicitada, quantidade mínima, unidade de
  fornecimento, valor estimado (pode ser "Sigiloso").
- Situação: `span[data-test="situacao-item"]` = "Proposta não cadastrada", ou o bloco "Meu
  valor (unitário)".
- Abrir e fechar: `button[data-test="btn-expandir-proposta"]`. **No portal real o
  `.click()` direto nesse botão não abriu o item** (23/12/2026); o clique da pessoa abria.
  A extensão 0.6.1 clica como o mouse (em cima do ícone) e, se não abrir, tenta Enter. O
  HTML do botão por dentro ainda não foi visto: se o item não abrir, o painel mostra um
  detalhe técnico com a estrutura dele.

**Campos do item aberto** (todos `input type=text`, sem `id`, `name` nem marca de obrigatório):

| Ordem | Rótulo | Seletor | Tamanho máx. | Observação |
|---|---|---|---|---|
| 1 | Quantidade ofertada | `input[data-test="input-quantidade-ofertada"]` | 12 | já vem com a quantidade solicitada; mostra "Mínimo: n" |
| 2 | Valor unitário (R$) | `input[data-test="input-valor-proposta"]` | 18 | vírgula decimal; ao sair do campo formata com **4 casas** |
| – | Valor total | texto | – | calculado pela tela |
| 3 | Marca/Fabricante | `input[data-test="input-marca-fabricante"]` | **50** | |
| 4 | Modelo/Versão | `input[data-test="input-modelo-versao"]` | **50** | |

- **Não há** campo de descrição livre, de anexo nem de **valor final mínimo** nesta tela.
- **Não há** importação por planilha nem por arquivo.
- Item de grupo: cartão "GRUPO n | x itens" com `Mostrar itens do grupo`; dentro, os mesmos
  campos por item; o grupo mostra "Meu valor (total)".

**Botões**

| Botão | Como achar | O que faz |
|---|---|---|
| `Salvar` | `button.br-button` com o texto "Salvar" | grava **aquele item**; a proposta salva já vale. Em caso de sucesso aparece "Operação realizada com sucesso!" e o portal abre o próximo item |
| `Desfazer alterações` | aparece depois de editar | descarta a edição |
| Lixeira | `button[data-test="botao-icone"]` com `i.fa-trash-alt` ("Exclusão da proposta") | exclui a proposta do item |
| Informação | `button[data-test="botao-icone"]` com `i.fa-info-circle` | mostra os detalhes do item |

- 10 itens por página. **Não existe "enviar tudo"**: a gravação é item a item, e a proposta
  pode ser editada até o prazo.
- Depois do prazo a mesma tela mostra a proposta com tudo travado.
- Não visto: a chamada que o `Salvar` faz (nada foi salvo) e como a máscara do campo de valor
  reage a um preenchimento feito por programa.

## Disputa

Rota `/seguro/fornecedor/disputa?compra=<código>`.

- Abas `Aguardando disputa`, `Em disputa`, `Encerrados (n)`. Lista vazia: "Nenhum item ou
  grupo a ser apresentado".
- Filtro: `Todos os Itens`, `Itens em que estou perdendo`, `Itens em encerramento aleatório`,
  `Itens em que estou convocado`.
- **Só aparecem os itens em que a empresa tem proposta.**
- Cartão do item encerrado: número e nome, selo de ME/EPP, `Melhor valor (unitário)`,
  `Meu valor (unitário)`, botão `Mostrar detalhes do item`.
- Detalhe do item: descrição, quantidade, unidade, critério de julgamento, valor estimado
  ("Não informado" ou "Sigiloso"), **"Intervalo mínimo entre Lances"** (visto em percentual),
  tratamento diferenciado.
- 10 por página.
- **Valor final mínimo e lance automático: não existem** na disputa. Conferido no portal pelo
  dono do projeto e informado em 16/12/2026.
- **Não visto (não havia item em disputa na leitura):** posição (ganhando ou perdendo),
  cronômetro, campo e botão de lance, mensagem de erro de intervalo e como a lista se
  atualiza durante a disputa. Faz falta para as partes 13.4 e 13.5.

### Acompanhamento público (lido em 22/12/2026, Pregão 206/2026 da UASG 986713, modo Aberto)

Rota `/public/compras/acompanhamento-compra?compra=<código>`, sem login. Lida ao vivo durante
a sessão, pelo Claude no Chrome, só olhando.

- **Não mostra a disputa.** Com o item em "Etapa aberta" não há melhor lance, cronômetro,
  posição nem lista de lances; só a situação do item e as propostas iniciais ("Proposta 1",
  "Proposta 2", sem o nome da empresa).
- **Não se atualiza sozinha.** Em 7,5 minutos com itens encerrando, nenhuma chamada nova e
  nenhuma mudança na lista; só muda ao recarregar (e a lista volta para a página 1). O
  contador de mensagens ficou em 0 com mensagens novas.
- Consequência: **não serve para a 13.4.** A extensão tem de ler a sala do fornecedor.
- O que vale também para a sala, a confirmar lá: Angular com PrimeNG; cartão `app-card-item`
  (`div[data-test="item"]`); número em `app-identificacao-item span:first-child`; situação em
  `[data-test="situacao-item"]`; abrir detalhes por `button[data-test="btn-expandir"]`;
  `data-test="botao-icone"` se repete e não serve sozinho; paginador `p-paginator` com os
  mesmos `aria-label` da tela de proposta, **botão apagado pela classe `p-disabled`** (o
  atributo `disabled` não é confiável) e página atual por `aria-current="page"`; o painel de
  mensagens e a tabela de propostas têm paginador próprio com os mesmos rótulos.
- Situações vistas (comparar pelo texto; todas têm a mesma cor): `Etapa aberta`,
  `Aguardando Decisão sobre Reinício`, `Disputa Encerrada`, `Anulado`. Item que muda de
  situação não muda de lugar.
- O cabeçalho existe duas vezes no DOM (uma cópia em `div.invisivel`).
- Mensagens do sistema vistas no chat: "O item N foi aberto. Solicitamos o envio de
  lances.", "Algumas propostas do item N estão empatadas. Solicitamos o envio de lances.",
  "O item N está encerrado.", "O item N está aguardando decisão de reinício ou encerramento
  da etapa aberta pelo comprador."

### Sala do fornecedor em disputa (lida em 22/12/2026, Pregão 74/2026 da UASG 985703, modo Aberto/Fechado)

Lida ao vivo pelo Claude no Chrome, das 15:00 às 15:31, só olhando (nada digitado nem
enviado): um item do início ao encerramento e outro aguardando abertura. É a tela que a
13.4 lê (`extensao/lib/ler-disputa.js`; a imitação usada nos testes está em
`src/lib/extensao/imitacao-da-sala.ts`). **Os seletores não são os da página pública:** aqui não existem `app-card-item`
nem `[data-test="item"]`.

**A página**

- Hierarquia: `app-disputa-fornecedor` > `p-tabs` > `p-tabpanel` >
  `app-disputa-fornecedor-itens` (um por aba) > `p-dataview` > `div.cp-itens-disputa`.
- Abas `p-tab[role="tab"]` ("Aguardando disputa", "Em disputa", "Encerrados"; o contador
  some quando é zero; ids gerados, identificar pelo começo do texto). Ativa:
  `aria-selected="true"`. **Os três painéis ficam no DOM ao mesmo tempo**: ler só
  `p-tabpanel.p-tabpanel-active`.
- Conexão: `app-situacao-conexao-sistema img.w-9`; conectado quando o `src` termina em
  `separator-verde.svg`. Como fica quando cai, não visto.
- "Nenhum item ou grupo a ser apresentado" também aparece enquanto a lista carrega.

**O cartão do item** (a partir de `.p-tabpanel-active .cp-itens-disputa`)

| Dado | Seletor | Quando existe |
|---|---|---|
| Número | `app-identificacao-item span:first-child` | sempre |
| Situação | `[data-test="situacao-item"]` | só na aba "Em disputa" (nas outras, a situação é a aba) |
| Tempo restante | `[data-test="tempo-restante"]`, `MM:SS` | só com contagem |
| Melhor valor | `[data-test="valor-geral"]` (4 casas) | sempre |
| Meu valor | `[data-test="valor-fornec"]` | sempre |
| Posição | `i.fa-thumbs-up[title="Ganhando"]` / `i.fa-thumbs-down[title="Perdendo"]` | não existe na etapa fechada |
| Campo de lance | `input[data-test="lance"]` (o `id` é o número do item) | até encerrar |
| Enviar | `button[data-test="btn-enviar-lance"]`; **Enter também envia** | até encerrar |
| Excluir lance | `[data-test="btn-excluir-lance"] button` | só na etapa aberta |
| Propostas e lances | `[data-test="btn-prop-lances"] button` | sempre |
| Detalhes | `button[data-test="btn-expandir"]` | sempre |

**Situações e o que muda em cada uma** (comparar pelo texto)

| | `Etapa aberta` | `Etapa aberta (aleatório)` | `Etapa fechada` | `Disputa Encerrada` |
|---|---|---|---|---|
| Relógio | sim | **não existe** | sim, a partir de `05:00` | não existe |
| Rótulo do melhor | Melhor valor | Melhor valor | Melhor valor da etapa aberta | Melhor valor |
| Polegar | sim | sim | **não existe** | sim |
| Campo de lance | sim | sim | sim ("Enviar lance único") | não existe |

Vistas na página pública e ainda não nesta: `Aguardando Decisão sobre Reinício`, `Anulado`.

- **Decidir pela situação, nunca pelo relógio:** no período aleatório ele some com a disputa
  aberta. Na etapa fechada a tela não diz quem está ganhando.
- **Não há número de posição** durante a disputa, só o polegar e a cor de "Meu valor".
- Item encerrado continua na aba "Em disputa" como "Disputa Encerrada" até ser retirado, e
  já conta em "Encerrados": contar pela situação, não pela aba.
- Quantos itens ficam em disputa ao mesmo tempo varia por pregão (vem na primeira mensagem
  da sessão): não fixar número.

**Como se atualiza**

- **Sozinha, sem recarregar e sem chamada HTTP visível** na hora da mudança (sugere conexão
  aberta; não confirmado). Nenhuma chamada se repetiu por tempo em 30 minutos.
- Muda em partes: o texto da situação troca no mesmo elemento; relógio, polegar, campo e
  botão entram e saem. O relógio muda só o texto, a cada segundo. Trocar de aba recria os
  cartões: buscar de novo pelo número do item.
- **O relógio lido pode estar atrasado** (uma leitura veio uns 47 s atrasada, provavelmente
  com a aba em segundo plano). A mensagem de início da etapa fechada traz o prazo com
  segundos e é a referência mais precisa.
- Mensagens do sistema vistas aqui: sessão aberta ("Até N itens poderão estar em disputa
  simultaneamente..."), início da etapa fechada (com o prazo `HH:MM:SS` e a faixa dos
  lances dos convocados), fim da etapa fechada (com os lances registrados, ou "Nenhum
  fornecedor convocado registrou lance"). O início do período aleatório não gera mensagem.
  O painel de mensagens só existe no DOM quando aberto.

**Chamadas que a sala faz** (só observadas; a extensão lê o DOM e não as repete):
`/comprasnet-disputa/api/v1/compras/{c}/itens/qtdes`, `.../itens/em-disputa`,
`.../itens/disputa-encerrada`, `.../itens/{n}/lances` e `.../lances/por-participante`;
`/comprasnet-fase-externa/api/v1/compras/{c}/itens/aguardando-disputa` e `.../participacao`;
`/comprasnet-usuario/api/v2/sessao/fornecedor/retoken` (parece renovar a sessão).

**Ainda não visto**

- **Lance de concorrente chegando**: o item acompanhado não teve nenhum, então a troca de
  "Melhor valor" e de "Ganhando" para "Perdendo" ao vivo não foi vista. É o que mais falta.
- Modo **Aberto** nesta tela, com a prorrogação automática.
- Item passando de "Aguardando disputa" para "Em disputa"; vários itens em disputa com
  paginação; itens em lote/grupo.
- O formato aceito no campo de lance, as mensagens de erro, se há confirmação antes do
  envio e o que a lixeira faz (só interessam à 13.5).

## Mensagens

- Abre pelo botão do envelope, em um painel lateral (`div.p-drawer.p-drawer-right`, título
  "Mensagens").
- Cada mensagem: `div.mensagem-card` com `div.mensagens-remetente` (ex.: "Mensagem do
  Pregoeiro"), `div.mensagens-item` (ex.: "Item 9"), `div.mensagens-texto` e
  `div.mensagens-data` (só hora e minuto).
- 10 por página; filtro por item.

## Chamadas que as telas fazem (só método e caminho)

Todas `GET`; as listagens levam `captcha=`. Servem para entender a tela, não para a extensão
chamar.

- `/comprasnet-fase-externa/api/v1/compras/{código}/participacao`
- `/comprasnet-fase-externa/api/v1/compras/{código}/itens/aguardando-abertura-sessao-publica`
- `/comprasnet-fase-externa/api/v1/compras/{código}/itens/aguardando-disputa`
- `/comprasnet-fase-externa/api/v1/compras/{código}/itens/{n}/detalhamento`
- `/comprasnet-disputa/api/v1/compras/{código}/itens/qtdes`
- `/comprasnet-disputa/api/v1/compras/{código}/itens/disputa-encerrada`
- `/comprasnet-disputa/api/v1/datahorabrasilia`
- `/comprasnet-mensagem/api/v2/chat/{código}`
- `/comprasnet-mensagem/api/v1/mensagens/quantidade-nao-lidas` (repetida de tempos em tempos)
