-- Etapa 14.6: reclassificação leve.
-- Quando só a regra de classificação muda (palavras-chave ou regra da nota de um segmento),
-- os itens no PNCP continuam os mesmos. O coletor passa a reclassificar com os itens que já
-- estão guardados: lê as descrições, decide de novo os segmentos e grava só o que mudou nas
-- marcas de segmento. Não baixa nada do PNCP e não regrava os itens.
--
-- Antes (15/12/2026), cada mudança de regra fazia o coletor baixar e regravar os itens de
-- todas as licitações abertas, o que ocupou o banco e deixou o site lento.

-- ---------------------------------------------------------------------------
-- 1. Os itens guardados de uma licitação, para classificar de novo
-- ---------------------------------------------------------------------------
create function public.coletor_itens_guardados(p_controle text)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  -- null = não dá para reclassificar pelo que está guardado (licitação desconhecida, fora da
  -- saúde, itens apagados pela retenção ou nenhum item): o coletor baixa do PNCP, como antes.
  select case
    when c.area_saude is not true or c.itens_removidos_em is not null then null
    else (
      select jsonb_agg(jsonb_build_object(
               'numero_item', i.numero_item,
               'descricao', i.descricao,
               'exclusivo_me_epp', i.exclusivo_me_epp,
               'material_ou_servico', i.material_ou_servico
             ) order by i.numero_item)
      from public.compra_itens i
      where i.compra_id = c.id
    )
  end
  from public.compras c
  where c.controle_pncp = p_controle;
$$;

comment on function public.coletor_itens_guardados(text) is
  'Itens guardados de uma licitação da saúde (número, descrição, ME/EPP, material ou serviço), para o coletor reclassificar sem baixar do PNCP. null = não há o que usar.';

-- ---------------------------------------------------------------------------
-- 2. Gravar a nova classificação: só as marcas de segmento que mudaram
-- ---------------------------------------------------------------------------
create function public.coletor_reclassificar_compra(
  p_controle text,
  p_segmento_ids uuid[],
  p_versao text,
  p_itens jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compra public.compras%rowtype;
  v_segmentos uuid[];
  v_tirados integer;
  v_postos integer;
  v_mudou boolean;
begin
  select * into v_compra from public.compras where controle_pncp = p_controle for update;

  -- Só segmentos que existem, sem repetir e em ordem fixa.
  select coalesce(array_agg(s.id order by s.id), '{}') into v_segmentos
  from public.segmentos s
  where s.id = any (coalesce(p_segmento_ids, '{}'));

  -- Licitação que sairia da saúde (nenhum segmento) não é decidida aqui: o caminho completo
  -- do coletor cuida disso, porque também apaga os itens.
  if v_compra.id is null
     or v_compra.area_saude is not true
     or v_compra.itens_removidos_em is not null
     or cardinality(v_segmentos) = 0
  then
    return jsonb_build_object('feito', false, 'mudou', false);
  end if;

  -- p_itens: [{"numero_item": 1, "segmento_ids": ["..."]}]. Item ausente = sem segmento.
  with novos as (
    select distinct i.id as item_id, seg.id as segmento_id
    from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) e
    join public.compra_itens i
      on i.compra_id = v_compra.id and i.numero_item = (e ->> 'numero_item')::integer
    cross join lateral jsonb_array_elements_text(coalesce(e -> 'segmento_ids', '[]'::jsonb)) s (segmento_id)
    join public.segmentos seg on seg.id = s.segmento_id::uuid
  ),
  tirados as (
    delete from public.compra_item_segmentos s
    using public.compra_itens i
    where s.item_id = i.id
      and i.compra_id = v_compra.id
      and not exists (select 1 from novos n where n.item_id = s.item_id and n.segmento_id = s.segmento_id)
    returning 1
  ),
  postos as (
    insert into public.compra_item_segmentos (item_id, segmento_id)
    select n.item_id, n.segmento_id from novos n
    on conflict do nothing
    returning 1
  )
  select (select count(*) from tirados), (select count(*) from postos) into v_tirados, v_postos;

  v_mudou := v_tirados + v_postos > 0
    or not (v_compra.segmento_ids @> v_segmentos and v_compra.segmento_ids <@ v_segmentos);

  -- Só manda triar de novo quando algo mudou de verdade.
  update public.compras set
    segmento_ids = case when segmento_ids @> v_segmentos and segmento_ids <@ v_segmentos then segmento_ids else v_segmentos end,
    classificacao_versao = p_versao,
    conteudo_alterado_em = case when v_mudou then clock_timestamp() else conteudo_alterado_em end
  where id = v_compra.id;

  return jsonb_build_object('feito', true, 'mudou', v_mudou);
end;
$$;

comment on function public.coletor_reclassificar_compra(text, uuid[], text, jsonb) is
  'Grava a classificação refeita com os itens guardados: marcas de segmento por item (só a diferença), segmentos da licitação e a versão da regra. Não mexe nos itens.';

revoke all on function public.coletor_itens_guardados(text) from public, anon, authenticated;
revoke all on function public.coletor_reclassificar_compra(text, uuid[], text, jsonb) from public, anon, authenticated;
grant execute on function public.coletor_itens_guardados(text) to service_role;
grant execute on function public.coletor_reclassificar_compra(text, uuid[], text, jsonb) to service_role;
