-- Testes da etapa 14.6: reclassificação leve (pelos itens guardados, sem regravar os itens).

select id as seg_uro from public.segmentos where slug = 'urologia' \gset
select id as seg_outro from public.segmentos where slug <> 'urologia' order by ordem limit 1 \gset

set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"82951229000176-1-000960/2026","orgao_cnpj":"82951229000176",
    "orgao_razao_social":"ESTADO DE SANTA CATARINA","ano":2026,"sequencial":960,"numero_compra":"960","uf":"SC",
    "municipio":"Florianópolis","modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico",
    "objeto":"Materiais hospitalares","situacao_id":1,"data_disputa":"%s",
    "area_saude":true,"segmento_ids":["%s"]}$$, (now() + interval '12 days')::text, :'seg_uro')::jsonb,
  format($$[
    {"numero_item":1,"descricao":"Cateter duplo J","quantidade":10,"unidade":"UN","valor_unitario_estimado":900,"valor_total":9000,"exclusivo_me_epp":true,"material_ou_servico":"M","segmento_ids":["%s"]},
    {"numero_item":2,"descricao":"Seringa","quantidade":1,"unidade":"UN","valor_unitario_estimado":1,"valor_total":1,"material_ou_servico":"M","segmento_ids":[]},
    {"numero_item":3,"descricao":"Manutenção","quantidade":1,"unidade":"UN","valor_unitario_estimado":1,"valor_total":1,"material_ou_servico":"S","segmento_ids":[]}
  ]$$, :'seg_uro')::jsonb);
reset role;
select id as compra from public.compras where controle_pncp = '82951229000176-1-000960/2026' \gset
update public.compras set classificacao_versao = 'v1' where id = :'compra';

-- Cliente não lê nem grava por aqui.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select teste.bloqueia($$select public.coletor_itens_guardados('82951229000176-1-000960/2026')$$, 'cliente não lê os itens guardados pelo coletor');
select teste.bloqueia(
  format($$select public.coletor_reclassificar_compra('82951229000176-1-000960/2026', array[%L::uuid], 'v2', '[]')$$, :'seg_uro'),
  'cliente não reclassifica licitação');
reset role;

set local role service_role;

-- Leitura dos itens guardados.
select public.coletor_itens_guardados('82951229000176-1-000960/2026') as guardados \gset
select teste.espera(jsonb_array_length(:'guardados'::jsonb) = 3, 'devolve os itens guardados');
select teste.espera(
  :'guardados'::jsonb -> 0 = '{"numero_item":1,"descricao":"Cateter duplo J","exclusivo_me_epp":true,"material_ou_servico":"M"}'::jsonb,
  'com número, descrição, ME/EPP e material ou serviço');
select teste.espera(
  public.coletor_itens_guardados('00000000000000-1-000001/2026') is null, 'licitação desconhecida: nada a usar');

-- Mesma classificação, só a versão da regra muda: nada é regravado e ninguém tria de novo.
select conteudo_alterado_em as marca from public.compras where id = :'compra' \gset
select string_agg(i.ctid::text, ',' order by i.numero_item) as versoes_dos_itens from public.compra_itens i where i.compra_id = :'compra' \gset
select string_agg(s.ctid::text, ',') as versoes_das_marcas
from public.compra_item_segmentos s join public.compra_itens i on i.id = s.item_id where i.compra_id = :'compra' \gset
select public.coletor_reclassificar_compra(
  '82951229000176-1-000960/2026', array[:'seg_uro'::uuid], 'v2',
  format($$[{"numero_item":1,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb) as r \gset
select teste.espera(:'r'::jsonb = '{"feito":true,"mudou":false}'::jsonb, 'mesma classificação: feito, sem mudança');
select teste.espera(
  (select classificacao_versao = 'v2' and conteudo_alterado_em = :'marca' from public.compras where id = :'compra'),
  'a versão da regra é marcada e a licitação não é mandada para a triagem');
select teste.espera(
  (select string_agg(i.ctid::text, ',' order by i.numero_item) = :'versoes_dos_itens' from public.compra_itens i where i.compra_id = :'compra'),
  'os itens não são regravados');
select teste.espera(
  (select string_agg(s.ctid::text, ',') = :'versoes_das_marcas'
   from public.compra_item_segmentos s join public.compra_itens i on i.id = s.item_id where i.compra_id = :'compra'),
  'as marcas de segmento que continuam iguais não são regravadas');

-- A classificação mudou: grava só a diferença e manda triar de novo.
select public.coletor_reclassificar_compra(
  '82951229000176-1-000960/2026', array[:'seg_outro'::uuid, :'seg_uro'::uuid, :'seg_uro'::uuid], 'v3',
  format($$[{"numero_item":1,"segmento_ids":["%s"]},{"numero_item":2,"segmento_ids":["%s","%s"]},{"numero_item":99,"segmento_ids":["%s"]}]$$,
    :'seg_uro', :'seg_outro', '00000000-0000-0000-0000-00000000dead', :'seg_uro')::jsonb) as r \gset
select teste.espera(:'r'::jsonb = '{"feito":true,"mudou":true}'::jsonb, 'classificação diferente: mudou');
select teste.espera(
  (select count(*) = 2 from public.compra_item_segmentos s join public.compra_itens i on i.id = s.item_id where i.compra_id = :'compra'),
  'item inexistente e segmento inexistente são ignorados');
select teste.espera(
  exists (select 1 from public.compra_item_segmentos s join public.compra_itens i on i.id = s.item_id
          where i.compra_id = :'compra' and i.numero_item = 2 and s.segmento_id = :'seg_outro'),
  'a marca nova entra');
select teste.espera(
  (select classificacao_versao = 'v3' and conteudo_alterado_em > :'marca'
     and segmento_ids @> array[:'seg_uro'::uuid, :'seg_outro'::uuid] and cardinality(segmento_ids) = 2
   from public.compras where id = :'compra'),
  'os segmentos da licitação mudam (sem repetir) e ela é marcada para triar de novo');

-- Item que perde o segmento.
select conteudo_alterado_em as marca from public.compras where id = :'compra' \gset
select public.coletor_reclassificar_compra(
  '82951229000176-1-000960/2026', array[:'seg_uro'::uuid], 'v4',
  format($$[{"numero_item":1,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb);
select teste.espera(
  (select count(*) = 1 from public.compra_item_segmentos s join public.compra_itens i on i.id = s.item_id where i.compra_id = :'compra'),
  'a marca que deixou de valer sai');
select teste.espera(
  (select segmento_ids = array[:'seg_uro'::uuid] and conteudo_alterado_em > :'marca' from public.compras where id = :'compra'),
  'e a licitação volta a ter só um segmento');

-- Sem nenhum segmento, a decisão (sair da saúde) fica com o caminho completo do coletor.
select teste.espera(
  public.coletor_reclassificar_compra('82951229000176-1-000960/2026', '{}', 'v5', '[]') = '{"feito":false,"mudou":false}'::jsonb,
  'sem segmento nenhum: não decide aqui');
select teste.espera(
  (select classificacao_versao = 'v4' and area_saude from public.compras where id = :'compra'), 'e nada muda');
select teste.espera(
  public.coletor_reclassificar_compra('00000000000000-1-000001/2026', array[:'seg_uro'::uuid], 'v5', '[]') = '{"feito":false,"mudou":false}'::jsonb,
  'licitação desconhecida: não faz nada');

-- Itens apagados pela retenção: não há o que usar.
reset role;
update public.compras set itens_removidos_em = now() where id = :'compra';
set local role service_role;
select teste.espera(
  public.coletor_itens_guardados('82951229000176-1-000960/2026') is null, 'itens apagados pela retenção: nada a usar');
select teste.espera(
  public.coletor_reclassificar_compra('82951229000176-1-000960/2026', array[:'seg_uro'::uuid], 'v5', '[]') ->> 'feito' = 'false',
  'e a reclassificação leve não se aplica');
reset role;

-- Fora da saúde: os itens não ficam guardados.
update public.compras set itens_removidos_em = null, area_saude = false where id = :'compra';
set local role service_role;
select teste.espera(
  public.coletor_itens_guardados('82951229000176-1-000960/2026') is null, 'licitação fora da saúde: nada a usar');
reset role;

delete from public.compras where id = :'compra';
