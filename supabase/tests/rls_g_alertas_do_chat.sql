-- Testes da etapa 11.2: alertas do chat do pregão.
-- Cria a própria empresa P (dono ...a1, membro ...a2), outra empresa Q (dono ...a3) e duas
-- licitações no Compras.gov com disputa ontem: E (P e Q acompanham) e F (só P acompanha).

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000a1', 'dono-alerta-p@exemplo.test', now(), '{"nome":"Dona P"}'),
  ('00000000-0000-0000-0000-0000000000a2', 'membro-alerta-p@exemplo.test', now(), '{"nome":"Membro P"}'),
  ('00000000-0000-0000-0000-0000000000a3', 'dono-alerta-q@exemplo.test', now(), '{"nome":"Dono Q"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.criar_organizacao('Alerta P Hospitalar Ltda', '77888999000181', 'demais') as org_p \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select public.criar_organizacao('Alerta Q Ltda', '77888999000262', 'demais') as org_q \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_p', '00000000-0000-0000-0000-0000000000a2', 'membro', 'Membro P', 'membro-alerta-p@exemplo.test');

-- ---------------------------------------------------------------------------
-- Palavras-chave da empresa
-- ---------------------------------------------------------------------------
select teste.espera(
  (select alerta_palavras = '{}' from public.organizacoes where id = :'org_p'),
  'empresa nova nasce sem palavras-chave');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
update public.organizacoes set alerta_palavras = '{amostra}' where id = :'org_p';
select teste.espera(
  (select alerta_palavras = '{}' from public.organizacoes where id = :'org_p'),
  'membro comum não muda as palavras-chave');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
update public.organizacoes set alerta_palavras = '{amostra}' where id = :'org_p';
select teste.espera(
  (select count(*) from public.organizacoes where id = :'org_p') = 0,
  'dono de outra empresa nem vê esta');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
update public.organizacoes set alerta_palavras = '{amostra,"duplo j"}' where id = :'org_p';
select teste.espera(
  (select alerta_palavras = '{amostra,"duplo j"}' from public.organizacoes where id = :'org_p'),
  'o dono guarda as palavras-chave');
select teste.falha_com(
  format($$update public.organizacoes set alerta_palavras = (select array_agg('palavra' || n) from generate_series(1, 31) n) where id = %L$$, :'org_p'),
  'alerta_palavras', 'mais de 30 palavras-chave é recusado');
select teste.falha_com(
  format($$update public.organizacoes set alerta_palavras = array[repeat('x', 1201)] where id = %L$$, :'org_p'),
  'alerta_palavras', 'palavras-chave compridas demais são recusadas');
select teste.falha_com(
  format($$update public.organizacoes set alerta_palavras = array['a', null] where id = %L$$, :'org_p'),
  'alerta_palavras', 'palavra-chave vazia (nula) é recusada');
reset role;

-- ---------------------------------------------------------------------------
-- Licitações, cartões e item do catálogo
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-00005%s/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO CHAT","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":5%s,"numero_compra":"5%s","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres %s",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"],
    "link_sistema_origem":"https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=990001050005%s2026"}$$,
    x.n, x.n, x.n, x.n, to_char(now() - interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SSOF'), :'seg_uro', x.n)::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]},
            {"numero_item":2,"descricao":"FIO GUIA","quantidade":10,"unidade":"UN","valor_unitario_estimado":90,"valor_total":900,"segmento_ids":["%s"]},
            {"numero_item":3,"descricao":"SONDA URETRAL","quantidade":10,"unidade":"UN","valor_unitario_estimado":5,"valor_total":50,"segmento_ids":["%s"]}]$$,
    :'seg_uro', :'seg_uro', :'seg_uro')::jsonb,
  '[]'::jsonb)
from (values (1), (2)) as x(n);
reset role;
select id as compra_e from public.compras where controle_pncp = '22222222000191-1-000051/2026' \gset
select id as compra_f from public.compras where controle_pncp = '22222222000191-1-000052/2026' \gset

insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_p', :'compra_e', 1) returning id as op_pe \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_p', :'compra_f', 1) returning id as op_pf \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_q', :'compra_e', 1) returning id as op_qe \gset

insert into public.produtos (org_id, codigo, referencia, nome, preco_proposta, lance_minimo)
values (:'org_p', 'AL1', 'DJ', 'Cateter duplo J 6Fr x 26 cm', 150, 98) returning id as produto_p \gset
insert into public.oportunidade_itens (oportunidade_id, org_id, item_id, produto_id, nivel, score)
select :'op_pe', :'org_p', i.id, :'produto_p', case i.numero_item when 1 then 'compativel' else 'verificar' end, 80
from public.compra_itens i where i.compra_id = :'compra_e' and i.numero_item in (1, 2);

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select public.decidir_oportunidade(:'op_pe', 'aprovada');
select public.decidir_oportunidade(:'op_pf', 'aprovada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select public.decidir_oportunidade(:'op_qe', 'aprovada');
reset role;

-- O robô admite as licitações e traz as mensagens.
select passe as passe from privado.monitoramento_passe \gset
update public.monitoramento_config set ligado = true, rodada_em = null;
select teste.espera(
  (select count(*) from public.chat_mensagens where alertas_em is null) = 0,
  'antes da rodada não há mensagem na fila dos alertas');

set local role service_role;
select public.monitoramento_rodada_iniciar(:'passe') as rodada \gset
select public.monitoramento_rodada_gravar(format($$[
  {"compra_id": "%s", "consultas": 1, "chat": {"ok": true, "mensagens": [
     {"chave": "e-1", "texto": "Senhor fornecedor, envie a proposta atualizada até as 16:00 de hoje.", "em": "2026-12-12T14:00:00-03:00",
      "categoria": 8, "remetente": 3, "item": "1", "destinatario": "77888999000181"},
     {"chave": "e-2", "texto": "Item 2 aberto para lances.", "em": "2026-12-12T14:01:00-03:00", "categoria": 2, "remetente": 0, "item": "2"},
     {"chave": "e-3", "texto": "A sessão será suspensa e retomada amanhã.", "em": "2026-12-12T14:02:00-03:00", "categoria": 9, "remetente": 3}]}},
  {"compra_id": "%s", "consultas": 1, "chat": {"ok": true, "mensagens": [
     {"chave": "f-1", "texto": "Sessão aberta.", "em": "2026-12-12T15:00:00-03:00", "categoria": 11, "remetente": 0}]}}
]$$, :'compra_e', :'compra_f')::jsonb);
reset role;
select id as msg_e1 from public.chat_mensagens where compra_id = :'compra_e' and chave_mensagem = 'e-1' \gset
select id as msg_e2 from public.chat_mensagens where compra_id = :'compra_e' and chave_mensagem = 'e-2' \gset
select id as msg_e3 from public.chat_mensagens where compra_id = :'compra_e' and chave_mensagem = 'e-3' \gset
select id as msg_f1 from public.chat_mensagens where compra_id = :'compra_f' and chave_mensagem = 'f-1' \gset

select teste.espera(
  (select count(*) from public.chat_mensagens where alertas_em is null) = 4,
  'mensagem nova entra na fila dos alertas');

-- ---------------------------------------------------------------------------
-- Só o robô pega a fila e grava alertas
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.chat_alertas', 'visitante não lê alertas');
select teste.bloqueia('select 1 from public.chat_alertas_lista', 'visitante não lê a lista de alertas');
select teste.bloqueia('select public.alertas_marcar_vistos()', 'visitante não marca alerta como visto');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select teste.bloqueia('select public.monitoramento_alertas_pendentes()', 'cliente não lê a fila dos alertas');
select teste.bloqueia($$select public.monitoramento_alertas_gravar('{}')$$, 'cliente não grava alerta pela função do robô');
select teste.bloqueia(
  format($$insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel) values (%L, %L, %s, 'urgente')$$,
    :'org_p', :'compra_e', :'msg_e1'),
  'cliente não inventa alerta');
reset role;

set local role service_role;
select public.monitoramento_alertas_pendentes(100) as fila \gset
reset role;
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'mensagens') = 4
  and (:'fila'::jsonb -> 'mensagens' -> 0 ->> 'id')::bigint = :'msg_e1'
  and :'fila'::jsonb -> 'mensagens' -> 0 ->> 'destinatario' = '77888999000181'
  and (:'fila'::jsonb -> 'mensagens' -> 0 ->> 'tem_destinatario')::boolean
  and (:'fila'::jsonb -> 'mensagens' -> 0 ->> 'categoria')::int = 8
  and (:'fila'::jsonb -> 'mensagens' -> 0 ->> 'tipo_remetente')::int = 3
  and :'fila'::jsonb -> 'mensagens' -> 0 ->> 'item' = '1'
  and :'fila'::jsonb -> 'mensagens' -> 0 ->> 'compra_id' = :'compra_e',
  'a fila traz as mensagens na ordem, com o que as regras precisam');
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'empresas') = 3
  and (select count(*) from jsonb_array_elements(:'fila'::jsonb -> 'empresas') e
       where e ->> 'compra_id' = :'compra_e' and e ->> 'org_id' = :'org_p'
         and e ->> 'cnpj' = '77888999000181' and e ->> 'razao_social' = 'Alerta P Hospitalar Ltda'
         and e -> 'palavras' = '["amostra", "duplo j"]'::jsonb and e -> 'itens' = '["1"]'::jsonb) = 1
  and (select count(*) from jsonb_array_elements(:'fila'::jsonb -> 'empresas') e
       where e ->> 'compra_id' = :'compra_e' and e ->> 'org_id' = :'org_q'
         and e -> 'palavras' = '[]'::jsonb and e -> 'itens' = '[]'::jsonb) = 1
  and (select count(*) from jsonb_array_elements(:'fila'::jsonb -> 'empresas') e
       where e ->> 'compra_id' = :'compra_f' and e ->> 'org_id' = :'org_p' and e -> 'itens' = '[]'::jsonb) = 1,
  'e as empresas que acompanham cada licitação, com palavras-chave e só os itens compatíveis do catálogo');
set local role service_role;
select teste.espera(
  jsonb_array_length(public.monitoramento_alertas_pendentes(2) -> 'mensagens') = 2,
  'a fila respeita o máximo pedido');
select teste.falha_com($$select public.monitoramento_alertas_gravar('[]')$$, 'inválida', 'classificação fora do formato é recusada');

-- Empresa Q não acompanha a licitação F: o alerta dela para f-1 é ignorado. Nível estranho
-- também. Prazo sem trecho ou de tipo desconhecido é gravado sem prazo.
select public.monitoramento_alertas_gravar(format($${
  "mensagens": [%s, %s, %s],
  "alertas": [
    {"mensagem_id": %s, "org_id": "%s", "nivel": "urgente", "motivos": ["dirigida", "item_do_catalogo"], "palavras": [],
     "prazo_tipo": "prazo", "prazo_em": "2026-12-12T16:00:00-03:00", "prazo_trecho": "até as 16:00 de hoje", "regras": 1},
    {"mensagem_id": %s, "org_id": "%s", "nivel": "importante", "motivos": ["suspensao", "pregoeiro"], "palavras": [],
     "prazo_tipo": "qualquer", "prazo_em": "2026-12-13T09:00:00-03:00", "prazo_trecho": "amanhã", "regras": 1},
    {"mensagem_id": %s, "org_id": "%s", "nivel": "importante", "motivos": ["pregoeiro"], "palavras": [],
     "prazo_tipo": "retorno", "prazo_em": null, "prazo_trecho": "  ", "regras": 1},
    {"mensagem_id": %s, "org_id": "%s", "nivel": "importante", "motivos": ["sessao"]},
    {"mensagem_id": %s, "org_id": "%s", "nivel": "informativa", "motivos": []},
    {"mensagem_id": 999999999, "org_id": "%s", "nivel": "urgente", "motivos": ["dirigida"]}
  ]}$$,
  :'msg_e1', :'msg_e2', :'msg_e3',
  :'msg_e1', :'org_p',
  :'msg_e3', :'org_p',
  :'msg_e3', :'org_q',
  :'msg_f1', :'org_q',
  :'msg_e2', :'org_p',
  :'org_p')::jsonb) as gravado \gset
reset role;
select teste.espera(
  :'gravado'::jsonb = '{"mensagens": 3, "alertas": 3}'::jsonb,
  'grava só os alertas válidos e tira as mensagens conferidas da fila');
select teste.espera(
  (select nivel = 'urgente' and motivos = '{dirigida,item_do_catalogo}' and prazo_tipo = 'prazo'
          and prazo_em = '2026-12-12T16:00:00-03:00' and prazo_trecho = 'até as 16:00 de hoje'
          and visto_em is null and compra_id = :'compra_e'
   from public.chat_alertas where org_id = :'org_p' and mensagem_id = :'msg_e1'),
  'o alerta guarda nível, motivos e o prazo com o trecho de onde saiu');
select teste.espera(
  (select prazo_tipo is null and prazo_em is null and prazo_trecho is null
   from public.chat_alertas where org_id = :'org_p' and mensagem_id = :'msg_e3')
  and (select prazo_tipo is null and prazo_em is null and prazo_trecho is null
       from public.chat_alertas where org_id = :'org_q' and mensagem_id = :'msg_e3'),
  'prazo de tipo desconhecido ou sem trecho não é guardado');
select teste.espera(
  not exists (select 1 from public.chat_alertas where mensagem_id = :'msg_f1')
  and not exists (select 1 from public.chat_alertas where mensagem_id = :'msg_e2'),
  'empresa que não acompanha a licitação não recebe alerta; nível desconhecido é ignorado');
select teste.espera(
  (select count(*) from public.chat_mensagens where alertas_em is null) = 1
  and (select alertas_em is null from public.chat_mensagens where id = :'msg_f1'),
  'a mensagem que não foi conferida continua na fila');

-- Repetir a mesma gravação não duplica nem muda o que já existe.
set local role service_role;
select teste.espera(
  public.monitoramento_alertas_gravar(format($${"mensagens": [%s, %s],
    "alertas": [{"mensagem_id": %s, "org_id": "%s", "nivel": "importante", "motivos": ["pregoeiro"]},
                {"mensagem_id": %s, "org_id": "%s", "nivel": "importante", "motivos": ["sessao"]}]}$$,
    :'msg_e1', :'msg_f1', :'msg_e1', :'org_p', :'msg_f1', :'org_p')::jsonb) = '{"mensagens": 1, "alertas": 1}'::jsonb,
  'repetir a gravação não duplica alerta');
select teste.espera(
  jsonb_array_length(public.monitoramento_alertas_pendentes() -> 'mensagens') = 0
  and jsonb_array_length(public.monitoramento_alertas_pendentes() -> 'empresas') = 0,
  'fila vazia depois de tudo conferido');
reset role;
select teste.espera(
  (select nivel = 'urgente' from public.chat_alertas where org_id = :'org_p' and mensagem_id = :'msg_e1')
  and (select count(*) from public.chat_alertas) = 4,
  'o alerta que já existia fica como estava');

-- ---------------------------------------------------------------------------
-- Quem lê os alertas
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select teste.espera(
  (select count(*) from public.chat_alertas) = 3
  and (select count(*) from public.chat_alertas where org_id <> :'org_p') = 0,
  'membro lê os alertas da própria empresa, e só eles');
select teste.espera(
  (select count(*) from public.chat_alertas_lista) = 3
  and (select texto like 'Senhor fornecedor%' and oportunidade_id = :'op_pe' and numero_compra = '51' and ano = 2026
              and modalidade_nome = 'Pregão - Eletrônico' and orgao_razao_social = 'HOSPITAL DO CHAT'
              and item = '1' and tipo_remetente = 3 and origem = 'sessao' and nivel = 'urgente'
       from public.chat_alertas_lista where mensagem_id = :'msg_e1'),
  'a lista traz o texto da mensagem e a identificação da licitação');
select teste.bloqueia($$update public.chat_alertas set visto_em = now()$$, 'cliente não altera alerta direto na tabela');
select teste.bloqueia($$delete from public.chat_alertas$$, 'cliente não apaga alerta');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select teste.espera(
  (select count(*) from public.chat_alertas) = 1
  and (select count(*) from public.chat_alertas_lista) = 1
  and (select nivel = 'importante' and mensagem_id = :'msg_e3' from public.chat_alertas_lista),
  'a outra empresa lê só o próprio alerta');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select teste.espera(
  (select count(*) from public.chat_alertas where org_id in (:'org_p', :'org_q')) = 0
  and (select count(*) from public.chat_alertas_lista where org_id in (:'org_p', :'org_q')) = 0,
  'quem é de outra empresa não lê nenhum destes alertas');
reset role;

-- ---------------------------------------------------------------------------
-- Marcar como visto
-- ---------------------------------------------------------------------------
select id as alerta_p1 from public.chat_alertas where org_id = :'org_p' and mensagem_id = :'msg_e1' \gset
select id as alerta_q from public.chat_alertas where org_id = :'org_q' \gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a2"}';
select teste.espera(
  public.alertas_marcar_vistos(array[:'alerta_p1', :'alerta_q']::bigint[]) = 1,
  'membro marca como visto só o alerta da própria empresa, mesmo pedindo o de outra');
select teste.espera(
  (select visto_em is not null and visto_por = '00000000-0000-0000-0000-0000000000a2' from public.chat_alertas where id = :'alerta_p1')
  and (select count(*) from public.chat_alertas where visto_em is null) = 2,
  'o visto guarda quando e quem');
select teste.espera(
  public.alertas_marcar_vistos(array[:'alerta_p1']::bigint[]) = 0,
  'marcar de novo não muda nada');
select teste.falha_com(
  $$select public.alertas_marcar_vistos((select array_agg(n) from generate_series(1, 501) n)::bigint[])$$,
  'demais', 'mais de 500 de uma vez é recusado');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1"}';
select teste.espera(
  public.alertas_marcar_vistos() = 2,
  'sem lista, marca todos os alertas abertos da empresa');
select teste.espera(
  (select count(*) from public.chat_alertas where visto_em is null) = 0,
  'o visto vale para todos os colegas');
reset role;
select teste.espera(
  (select visto_em is null from public.chat_alertas where id = :'alerta_q'),
  'o alerta da outra empresa continua aberto');

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('00000000-0000-0000-0000-0000000000a4', 'sem-empresa@exemplo.test', now(), '{"nome":"Sem Empresa"}');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a4"}';
select teste.falha_com('select public.alertas_marcar_vistos()', 'não faz parte', 'quem não tem empresa não marca nada');
reset role;

-- ---------------------------------------------------------------------------
-- O que some junto
-- ---------------------------------------------------------------------------
-- Excluído quem marcou, o alerta fica (sem o nome).
delete from public.membros where user_id = '00000000-0000-0000-0000-0000000000a2';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000a2';
select teste.espera(
  (select visto_em is not null and visto_por is null from public.chat_alertas where id = :'alerta_p1'),
  'excluída a pessoa que marcou, o alerta continua visto');

-- O cartão sai do quadro: o alerta deixa de aparecer na lista (regra de leitura do chat).
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a3"}';
select public.decidir_oportunidade(:'op_qe', 'descartada', 'fora da linha');
select teste.espera(
  (select count(*) from public.chat_alertas_lista) = 0,
  'cartão fora do quadro: o alerta não aparece mais na lista');
reset role;

-- A oportunidade deixa de existir: os alertas dela vão junto.
delete from public.oportunidades where id = :'op_pf';
select teste.espera(
  not exists (select 1 from public.chat_alertas where org_id = :'org_p' and compra_id = :'compra_f')
  and (select count(*) from public.chat_alertas where org_id = :'org_p') = 2,
  'apagada a oportunidade, os alertas dela vão junto');

-- A mensagem é apagada (limpeza do chat): o alerta vai junto.
delete from public.chat_mensagens where id = :'msg_e3';
select teste.espera(
  not exists (select 1 from public.chat_alertas where mensagem_id = :'msg_e3')
  and (select count(*) from public.chat_alertas) = 1,
  'apagada a mensagem, os alertas dela vão junto');

-- Deixa o robô desligado para os testes seguintes.
update public.monitoramento_config set ligado = false, url_do_robo = null;
