-- Testes da etapa 14: regra da nota no segmento, material ou serviço por item, termos do
-- edital e nota gravada na oportunidade. Roda depois dos anteriores (organizações A e B).

select id as org_a from public.organizacoes where cnpj = '11222333000181' \gset
select id as org_b from public.organizacoes where cnpj <> '11222333000181' order by criado_em limit 1 \gset
select id as seg_uro from public.segmentos where slug = 'urologia' \gset
select id as seg_outro from public.segmentos where slug <> 'urologia' and regra_nota is null order by ordem limit 1 \gset

-- ---------------------------------------------------------------------------
-- A regra no segmento
-- ---------------------------------------------------------------------------
select teste.espera(
  (select regra_nota -> 'pdm' ? 'sistema extrator' and (regra_nota #>> '{faixas,revisar}')::numeric = 20
   from public.segmentos where id = :'seg_uro'),
  'a urologia nasce com a regra da nota (carga inicial)');
select teste.espera(
  (select count(*) from public.segmentos where regra_nota is not null) = 4,
  'só urologia, laparoscopia, cirurgia geral e histeroscopia têm regra; os outros segmentos ficam sem');
select teste.falha_com(
  format($$update public.segmentos set regra_nota = '[1]'::jsonb where id = %L$$, :'seg_uro'),
  'segmentos_regra_nota_check', 'a regra precisa ser um objeto');

-- Cliente lê a regra (a triagem dele precisa dela), mas não muda.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select teste.espera(
  (select regra_nota is not null from public.segmentos where id = :'seg_uro'), 'usuário logado lê a regra do segmento');
update public.segmentos set regra_nota = null where id = :'seg_uro';
reset role;
select teste.espera(
  (select regra_nota is not null from public.segmentos where id = :'seg_uro'), 'cliente não apaga a regra do segmento');

-- Mudou a regra: só as empresas que escolheram o segmento têm a triagem refeita.
delete from public.organizacao_segmentos where org_id = :'org_b' and segmento_id = :'seg_uro';
insert into public.organizacao_segmentos (org_id, segmento_id) values (:'org_a', :'seg_uro') on conflict do nothing;
select triagem_config_em as antes_a from public.organizacoes where id = :'org_a' \gset
select triagem_config_em as antes_b from public.organizacoes where id = :'org_b' \gset
update public.segmentos set regra_nota = jsonb_set(regra_nota, '{faixas,alta}', '41') where id = :'seg_uro';
select teste.espera(
  (select triagem_config_em > :'antes_a' from public.organizacoes where id = :'org_a'),
  'mudar a regra desatualiza a triagem de quem escolheu o segmento');
select teste.espera(
  (select triagem_config_em = :'antes_b' from public.organizacoes where id = :'org_b'),
  'e não mexe em quem não escolheu');
select triagem_config_em as antes_a from public.organizacoes where id = :'org_a' \gset
update public.segmentos set ordem = ordem where id = :'seg_uro';
select teste.espera(
  (select triagem_config_em = :'antes_a' from public.organizacoes where id = :'org_a'),
  'mudar outra coisa do segmento não refaz a triagem');
update public.segmentos set regra_nota = jsonb_set(regra_nota, '{faixas,alta}', '40') where id = :'seg_uro';

-- ---------------------------------------------------------------------------
-- Material ou serviço, por item
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"82951229000176-1-000950/2026","orgao_cnpj":"82951229000176",
    "orgao_razao_social":"ESTADO DE SANTA CATARINA","ano":2026,"sequencial":950,"numero_compra":"950","uf":"SC",
    "municipio":"Florianópolis","modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico",
    "objeto":"Materiais para urologia","situacao_id":1,"data_disputa":"%s",
    "area_saude":true,"segmento_ids":["%s"]}$$, (now() + interval '12 days')::text, :'seg_uro')::jsonb,
  format($$[
    {"numero_item":1,"descricao":"Sistema extrator","quantidade":10,"unidade":"UN","valor_unitario_estimado":900,"valor_total":9000,"material_ou_servico":"M","segmento_ids":["%s"]},
    {"numero_item":2,"descricao":"Manutenção de ureteroscópio","quantidade":1,"unidade":"UN","valor_unitario_estimado":500,"valor_total":500,"material_ou_servico":"S","segmento_ids":[]},
    {"numero_item":3,"descricao":"Seringa","quantidade":1,"unidade":"UN","valor_unitario_estimado":1,"valor_total":1,"material_ou_servico":"X","segmento_ids":[]},
    {"numero_item":4,"descricao":"Agulha","quantidade":1,"unidade":"UN","valor_unitario_estimado":1,"valor_total":1,"segmento_ids":[]}
  ]$$, :'seg_uro')::jsonb,
  $$[{"sequencial_documento":1,"titulo":"Edital","tipo_documento":"Edital","url":"https://pncp.gov.br/pncp-api/v1/orgaos/82951229000176/compras/2026/950/arquivos/1","publicado_em":"2026-12-01T10:00:00-03:00"}]$$::jsonb);
reset role;
select id as compra from public.compras where controle_pncp = '82951229000176-1-000950/2026' \gset
select teste.espera(
  (select array_agg(material_ou_servico order by numero_item) = array['M', 'S', null, null]
   from public.compra_itens where compra_id = :'compra'),
  'o coletor grava material ou serviço por item; valor desconhecido ou ausente fica vazio');

-- ---------------------------------------------------------------------------
-- Termos da regra achados no edital
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select teste.bloqueia($$select public.coletor_editais_pendentes(1, 10, 'x')$$, 'cliente não lista editais pendentes (com termos)');
select teste.bloqueia(
  format($$select public.coletor_gravar_edital(%L, 'lido', '[]', '[]', 'x', 1, 1, 1, null, '{duplo j}', 't1')$$, :'compra'),
  'cliente não grava termos do edital');
reset role;

set local role service_role;
select c ->> 'assinatura' as assinatura
from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't1') -> 'compras') c where c ->> 'compra_id' = :'compra' \gset
select teste.espera(length(:'assinatura') = 32, 'a licitação nova está na fila de leitura');

-- Leitura do jeito antigo (sem termos): não conta como lida para a nota.
select conteudo_alterado_em as marca from public.compras where id = :'compra' \gset
select public.coletor_gravar_edital(:'compra', 'lido', '[]', '[]', :'assinatura', 1, 1, 1);
select teste.espera(
  (select termos = '{}' and termos_assinatura is null from public.compra_editais where compra_id = :'compra'),
  'gravação sem termos fica sem assinatura de termos');
select teste.espera(
  (select conteudo_alterado_em = :'marca' from public.compras where id = :'compra'),
  'e não manda triar de novo');
select teste.espera(
  not exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500) -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'sem informar os termos, o edital lido não volta para a fila');
select teste.espera(
  exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't1') -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'informando os termos, o edital de segmento com regra volta para a fila');

select public.coletor_gravar_edital(:'compra', 'lido', '[]', '[]', :'assinatura', 1, 1, 1, null, array['duplo j', 'holmium'], 't1');
select teste.espera(
  (select termos = array['duplo j', 'holmium'] and termos_assinatura = 't1' from public.compra_editais where compra_id = :'compra'),
  'os termos achados são gravados');
select teste.espera(
  (select conteudo_alterado_em > :'marca' from public.compras where id = :'compra'),
  'termos novos: a licitação é marcada para triar de novo');
select teste.espera(
  not exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't1') -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'com os termos em dia, sai da fila');
select teste.espera(
  exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't2') -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'mudou a lista de termos: volta para a fila');

select conteudo_alterado_em as marca from public.compras where id = :'compra' \gset
select public.coletor_gravar_edital(:'compra', 'lido', '[]', '[]', :'assinatura', 1, 1, 1, null, array['duplo j', 'holmium'], 't2');
select teste.espera(
  (select conteudo_alterado_em = :'marca' from public.compras where id = :'compra'),
  'mesmos termos: não tria de novo');
select public.coletor_gravar_edital(:'compra', 'erro', '[]', '[]', :'assinatura', 1, 0, 1, 'O PNCP respondeu HTTP 503.', '{}', 't3');
select teste.espera(
  (select termos = array['duplo j', 'holmium'] and termos_assinatura = 't2' and tentativas = 1
   from public.compra_editais where compra_id = :'compra'),
  'falha depois de uma leitura boa: os termos ficam');
select teste.espera(
  not exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't3') -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'depois de uma falha, a troca de termos espera a nova tentativa (3 horas)');
update public.compra_editais set erro = null, tentativas = 0 where compra_id = :'compra';

-- Licitação de segmento sem regra não é relida só porque os termos mudaram.
update public.compras set segmento_ids = array[:'seg_outro'::uuid] where id = :'compra';
select teste.espera(
  not exists (select 1 from jsonb_array_elements(public.coletor_editais_pendentes(1, 500, 't9') -> 'compras') c where c ->> 'compra_id' = :'compra'),
  'segmento sem regra: a troca de termos não manda reler o edital');
update public.compras set segmento_ids = array[:'seg_uro'::uuid] where id = :'compra';
reset role;

-- ---------------------------------------------------------------------------
-- A triagem recebe o que a nota precisa e grava a nota (aqui como o coletor, que tria por todas)
-- ---------------------------------------------------------------------------
-- A triagem deixa para depois o que mudou nos últimos 10 segundos.
update public.compras set conteudo_alterado_em = now() - interval '1 minute' where id = :'compra';
set local role service_role;
select public.triagem_lote(:'org_a', 77, 500, 50000) as lote \gset
select c as minha from jsonb_array_elements(:'lote'::jsonb -> 'compras') c where c ->> 'id' = :'compra' \gset
select teste.espera(
  :'minha'::jsonb -> 'edital' = '["duplo j", "holmium"]'::jsonb, 'o lote traz os termos achados no edital');
select teste.espera(
  (select array_agg((i ->> 'servico')::boolean order by (i ->> 'numero')::int) = array[false, true, false, false]
   from jsonb_array_elements(:'minha'::jsonb -> 'itens') i),
  'cada item diz se é serviço');
select teste.espera(
  (select bool_and(c -> 'edital' = 'null'::jsonb)
   from jsonb_array_elements(:'lote'::jsonb -> 'compras') c where c ->> 'id' <> :'compra'),
  'licitação sem leitura de termos vem com edital nulo');

select public.triagem_gravar(
  :'org_a', (:'lote'::jsonb ->> 'config_em')::timestamptz, (:'lote'::jsonb ->> 'marca_ate')::timestamptz,
  format($$[{"compra_id":"%s","prioridade":1,"score":0,"itens_compativeis":0,"itens_a_verificar":0,"itens_do_segmento":1,
    "segmento_ids":["%s"],"itens_por_segmento":{"%s":1},"valor_estimado":0,"alertas":[],
    "nota":42.5,"nota_faixa":"alta","nota_detalhes":{"objeto":{"pontos":30}},"itens":[]}]$$,
    :'compra', :'seg_uro', :'seg_uro')::jsonb) as gravou \gset
select teste.espera((:'gravou'::jsonb ->> 'ok')::boolean, 'a triagem grava o resultado com a nota');
select teste.espera(
  (select nota = 42.5 and nota_faixa = 'alta' and nota_ordem = 2 and prioridade = 1
   from public.oportunidades_lista where org_id = :'org_a' and compra_id = :'compra'),
  'a lista mostra a nota, a faixa e a ordem');
select teste.espera(
  (select nota_detalhes #>> '{objeto,pontos}' = '30' from public.oportunidades where org_id = :'org_a' and compra_id = :'compra'),
  'os detalhes da nota ficam na oportunidade');
reset role;

-- Resultado sem nota (empresa sem segmento com regra): os campos ficam vazios.
update public.organizacoes set triagem_marca = null where id = :'org_a';
set local role service_role;
select public.triagem_lote(:'org_a', 77, 500, 50000) as lote \gset
select public.triagem_gravar(
  :'org_a', (:'lote'::jsonb ->> 'config_em')::timestamptz, (:'lote'::jsonb ->> 'marca_ate')::timestamptz,
  format($$[{"compra_id":"%s","prioridade":1,"score":0,"itens_compativeis":0,"itens_a_verificar":0,"itens_do_segmento":1,
    "segmento_ids":["%s"],"valor_estimado":0,"alertas":[],"nota_faixa":"alta","itens":[]}]$$, :'compra', :'seg_uro')::jsonb);
select teste.espera(
  (select nota is null and nota_faixa is null and nota_ordem = 0
   from public.oportunidades_lista where org_id = :'org_a' and compra_id = :'compra'),
  'sem nota, a faixa também fica vazia');
select teste.falha_com(
  format($$select public.triagem_gravar(%L, %L, %L, '[{"compra_id":"%s","prioridade":1,"score":0,"itens_compativeis":0,"itens_a_verificar":0,"itens_do_segmento":0,"nota":10,"nota_faixa":"talvez","itens":[]}]')$$,
    :'org_a', :'lote'::jsonb ->> 'config_em', :'lote'::jsonb ->> 'marca_ate', :'compra'),
  'oportunidades_nota_faixa_check', 'faixa desconhecida é recusada');
reset role;

-- Limpeza: a licitação de teste sai, e o motor volta a ser o dos outros testes.
delete from public.compras where id = :'compra';
