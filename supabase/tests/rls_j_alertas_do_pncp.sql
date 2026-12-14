-- Testes da etapa 11.4b: os eventos do PNCP viram alerta no sino da empresa.
-- Continua do teste da 11.4a: a licitação H está no quadro da empresa S (dono ...b3), com os
-- eventos lidos lá ainda sem passar pela regra de alerta.

select id as org_s from public.organizacoes where cnpj = '66889977000209' \gset
select id as compra_h from public.compras where controle_pncp = '44444444000191-1-000081/2026' \gset
select id as op_h from public.oportunidades where org_id = :'org_s' and compra_id = :'compra_h' \gset
select id as item_h1 from public.compra_itens where compra_id = :'compra_h' and numero_item = 1 \gset
select count(*) as alertas_do_chat from public.chat_alertas where org_id = :'org_s' \gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.bloqueia($$select public.coletor_eventos_alertar()$$, 'cliente não roda a regra de alerta dos eventos');
reset role;

-- ---------------------------------------------------------------------------
-- Primeira passada: data e situação alertam; arquivo anterior à aprovação e resultado de item
-- fora do catálogo não.
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_eventos_alertar() as criados_1 \gset
select public.coletor_eventos_alertar() as criados_2 \gset
reset role;
select teste.espera(:criados_1 = 2 and :criados_2 = 0, 'mudança de data e de situação viram alerta, uma vez só');
select teste.espera(
  (select count(*) = 2 and bool_and(a.nivel = 'importante') and bool_and(a.mensagem_id is null) and bool_and(a.envio_id is null)
          and array_agg(a.motivos[1] order by a.motivos[1]) = '{pncp_data,pncp_situacao}'
   from public.chat_alertas a where a.org_id = :'org_s' and a.evento_id is not null),
  'os alertas de evento são importantes, sem mensagem de chat e sem envio ao Claude');
select teste.espera(
  not exists (select 1 from public.compra_eventos where alertas_em is null),
  'todos os eventos ficam marcados como já avaliados');
select teste.espera(
  not exists (select 1 from public.chat_alertas a join public.compra_eventos e on e.id = a.evento_id where e.inicial),
  'evento da primeira leitura não vira alerta');

-- ---------------------------------------------------------------------------
-- Segunda passada: arquivo novo, resultado em item do catálogo e item vencido pela empresa
-- ---------------------------------------------------------------------------
insert into public.produtos (org_id, codigo, referencia, nome, preco_proposta, lance_minimo)
values (:'org_s', 'EV1', 'DJ', 'Cateter duplo J 6Fr', 150, 98) returning id as produto_s \gset
insert into public.oportunidade_itens (oportunidade_id, org_id, item_id, produto_id, nivel, score)
values (:'op_h', :'org_s', :'item_h1', :'produto_s', 'compativel', 90);

set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', format($${
  "completo": true, "historico_total": 20,
  "eventos": [
    {"tipo":"arquivo","chave":"arquivo:3","ocorrido_em":"%1$s","item":null,"detalhes":{"sequencial":3,"tipo":"Ata","titulo":"Ata da sessão"}},
    {"tipo":"arquivo_removido","chave":"arquivo_removido:2:1","ocorrido_em":"%1$s","item":null,"detalhes":{"sequencial":2}},
    {"tipo":"resultado","chave":"resultado:1:2","ocorrido_em":"%1$s","item":1,"detalhes":{"fornecedor":"FORNECEDOR C LTDA","cnpj":"99888777000166","valor_unitario":100}},
    {"tipo":"item_situacao","chave":"item_situacao:1:5","ocorrido_em":"%1$s","item":1,"detalhes":{"situacao_id":5}},
    {"tipo":"resultado","chave":"resultado:9:1","ocorrido_em":"%1$s","item":9,"detalhes":{"fornecedor":"CLAUDE S LTDA","cnpj":"66889977000209","valor_unitario":10}},
    {"tipo":"resultado","chave":"resultado:8:1","ocorrido_em":"%1$s","item":8,"detalhes":{"fornecedor":"OUTRA LTDA","cnpj":"11222333000144","valor_unitario":10}}
  ]}$$, to_char(now() + interval '1 minute', 'YYYY-MM-DD"T"HH24:MI:SSOF'))::jsonb);
select public.coletor_eventos_alertar() as criados_3 \gset
reset role;
select teste.espera(:criados_3 = 2, 'arquivo novo vira um alerta e os resultados da leitura viram um só');
select teste.espera(
  (select count(*) = 1 from public.chat_alertas a join public.compra_eventos e on e.id = a.evento_id
   where a.org_id = :'org_s' and e.chave = 'arquivo:3' and a.motivos = '{pncp_arquivo}' and a.quantidade = 1),
  'arquivo publicado depois da aprovação vira alerta');
select teste.espera(
  not exists (select 1 from public.chat_alertas a join public.compra_eventos e on e.id = a.evento_id
              where e.tipo = 'arquivo_removido' or e.chave in ('arquivo:2', 'resultado:8:1')),
  'arquivo retirado, arquivo anterior à aprovação e resultado de item fora do catálogo ficam só na linha do tempo');
select teste.espera(
  (select count(*) = 1 and min(a.quantidade) = 2
          and min(a.motivos::text) = '{pncp_resultado,pncp_item,pncp_venceu}'
   from public.chat_alertas a join public.compra_eventos e on e.id = a.evento_id
   where a.org_id = :'org_s' and e.tipo in ('resultado', 'item_situacao')),
  'resultado: um alerta com a quantidade de itens (do catálogo ou vencidos pela empresa) e os motivos');

-- ---------------------------------------------------------------------------
-- Tela: a lista traz os alertas de evento junto com os do chat
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.espera(
  (select count(*) = 4 and bool_and(l.enviada_em is not null) and bool_and(l.evento_tipo is not null)
          and bool_and(l.oportunidade_id = :'op_h') and bool_and(l.texto is null) and bool_and(l.visto_em is null)
   from public.chat_alertas_lista l where l.evento_id is not null),
  'a empresa vê os alertas de evento na lista, com o tipo e a hora do evento');
select teste.espera(
  (select l.evento_detalhes ->> 'titulo' = 'Ata da sessão' from public.chat_alertas_lista l where l.evento_tipo = 'arquivo'),
  'o alerta de arquivo traz o título do arquivo');
select teste.espera(
  (select count(*) from public.chat_alertas_lista l where l.mensagem_id is not null) = :alertas_do_chat,
  'os alertas do chat continuam na lista');
select teste.bloqueia(
  format($$insert into public.chat_alertas (org_id, compra_id, evento_id, nivel) select %L, %L, id, 'importante' from public.compra_eventos limit 1$$, :'org_s', :'compra_h'),
  'cliente não cria alerta');
select public.alertas_marcar_vistos(null);
select teste.espera(
  (select count(*) from public.chat_alertas_lista l where l.evento_id is not null and l.visto_em is null) = 0,
  'marcar como visto vale também para os alertas de evento');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1"}';
select teste.espera(
  (select count(*) from public.chat_alertas_lista l where l.evento_id is not null) = 0,
  'outra empresa não vê os alertas de evento desta');
reset role;

-- ---------------------------------------------------------------------------
-- Regras da tabela
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$insert into public.chat_alertas (org_id, compra_id, nivel) values (%L, %L, 'importante')$$, :'org_s', :'compra_h'),
  'chat_alertas_origem_check', 'alerta sem mensagem e sem evento é recusado');
select teste.espera(
  (select count(*) from public.chat_alertas a where a.compra_id <> :'compra_h' and a.evento_id is not null) = 0
  and (select count(*) from public.chat_alertas a where a.org_id <> :'org_s' and a.evento_id is not null) = 0,
  'só a empresa que tem a licitação no quadro recebe o alerta');

-- Cartão encerrado há mais de 28 dias: evento novo não alerta mais.
update public.oportunidades set quadro_status_em = now() - interval '29 days' where id = :'op_h';
set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', $${"situacao_id": 2, "completo": true, "eventos": []}$$::jsonb);
select public.coletor_eventos_alertar() as criados_4 \gset
reset role;
select teste.espera(:criados_4 = 0, 'cartão encerrado há mais de 28 dias não recebe alerta de evento');
update public.oportunidades set quadro_status_em = now() - interval '5 days' where id = :'op_h';

-- Evento apagado leva o alerta junto.
delete from public.compra_eventos where compra_id = :'compra_h' and chave = 'arquivo:3';
select teste.espera(
  (select count(*) from public.chat_alertas a where a.org_id = :'org_s' and a.evento_id is not null) = 3,
  'apagar o evento apaga o alerta dele');
