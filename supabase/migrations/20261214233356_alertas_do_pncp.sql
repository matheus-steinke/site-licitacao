-- Etapa 11.4b: os eventos do PNCP (11.4a) viram alerta no sino da empresa.
--
-- Decisões aprovadas: nível "importante" para mudança de data, mudança de situação, arquivo
-- publicado depois que a empresa aprovou a licitação e resultado em item que casou com o
-- catálogo (ou vencido pela própria empresa). O resto aparece só na linha do tempo. Evento do
-- PNCP nunca dispara a tarefa do Claude (só o alerta urgente do chat dispara).
--
-- O alerta mora na mesma tabela dos alertas do chat (chat_alertas): assim o sino, o selo do
-- cartão e o "marcar como visto" são os mesmos. Cada alerta vem de uma mensagem do chat OU de
-- um evento do PNCP.

alter table public.chat_alertas alter column mensagem_id drop not null;
alter table public.chat_alertas
  add column evento_id bigint references public.compra_eventos (id) on delete cascade,
  -- Resultado: quantos itens do catálogo o alerta cobre (um alerta por leitura, não um por item).
  add column quantidade smallint not null default 1 check (quantidade between 1 and 9999),
  add constraint chat_alertas_origem_check check ((mensagem_id is null) <> (evento_id is null)),
  add constraint chat_alertas_evento_unico unique (org_id, evento_id);
create index chat_alertas_evento_idx on public.chat_alertas (evento_id) where evento_id is not null;
comment on table public.chat_alertas is
  'Alertas da empresa: mensagens do chat do pregão e eventos do PNCP que merecem atenção, com nível e motivos.';

-- Marca do evento que já passou pela regra de alerta. O que existia antes desta etapa já estava
-- no PNCP na primeira leitura: não vira alerta.
alter table public.compra_eventos add column alertas_em timestamptz;
update public.compra_eventos set alertas_em = now() where alertas_em is null;
create index compra_eventos_sem_alerta_idx on public.compra_eventos (id) where alertas_em is null;

-- A lista da tela passa a trazer também os alertas de evento (colunas novas no fim).
create or replace view public.chat_alertas_lista
with (security_invoker = true)
as
select
  a.id, a.org_id, a.compra_id, a.mensagem_id, a.nivel, a.motivos, a.palavras,
  a.prazo_tipo, a.prazo_em, a.prazo_trecho, a.criado_em, a.visto_em,
  m.origem, coalesce(m.enviada_em, ev.ocorrido_em) as enviada_em, m.texto,
  coalesce(m.item, ev.item::text) as item, m.tipo_remetente, m.categoria,
  o.id as oportunidade_id,
  c.modalidade_nome, c.numero_compra, c.ano, c.uf, c.municipio,
  g.razao_social as orgao_razao_social,
  e.situacao as envio_situacao, coalesce(e.concluido_em, e.criado_em) as envio_em,
  e.sessao_url as envio_sessao_url, e.erro as envio_erro,
  a.evento_id, ev.tipo as evento_tipo, ev.detalhes as evento_detalhes, a.quantidade
from public.chat_alertas a
left join public.chat_mensagens m on m.id = a.mensagem_id
left join public.compra_eventos ev on ev.id = a.evento_id
join public.oportunidades o on o.org_id = a.org_id and o.compra_id = a.compra_id
join public.compras c on c.id = a.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj
left join public.claude_envios e on e.id = a.envio_id
-- Só aparece enquanto o cartão está no quadro: o alerta do chat depende da regra de leitura
-- das mensagens; o de evento, de o cartão ter status.
where (a.mensagem_id is not null and m.id is not null)
   or (a.evento_id is not null and o.quadro_status_id is not null);
comment on view public.chat_alertas_lista is
  'Alertas da empresa (chat do pregão e eventos do PNCP), com o texto da mensagem ou os dados do evento e a identificação da licitação.';

-- ---------------------------------------------------------------------------
-- O coletor transforma os eventos novos em alertas
-- ---------------------------------------------------------------------------
-- Roda no fim do passo de eventos. Olha os eventos que ainda não passaram pela regra; os da
-- primeira leitura ("inicial") só recebem a marca. Vale para as empresas que têm a licitação
-- no quadro (em andamento, ou encerrada há até 28 dias). Devolve quantos alertas criou.
create or replace function public.coletor_eventos_alertar()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_ids bigint[];
  v_n integer := 0;
  v_parte integer;
begin
  select coalesce(array_agg(e.id), '{}') into v_ids
  from (select id from public.compra_eventos where alertas_em is null order by id limit 5000 for update skip locked) e;
  if cardinality(v_ids) = 0 then
    return 0;
  end if;

  -- Data, situação e arquivo: um alerta por evento.
  insert into public.chat_alertas (org_id, compra_id, evento_id, nivel, motivos)
  select o.org_id, e.compra_id, e.id, 'importante',
         array[case e.tipo when 'data_disputa' then 'pncp_data' when 'situacao' then 'pncp_situacao' else 'pncp_arquivo' end]
  from public.compra_eventos e
  join public.oportunidades o on o.compra_id = e.compra_id
  join public.quadro_status s on s.id = o.quadro_status_id
  where e.id = any (v_ids) and not e.inicial
    and e.tipo in ('data_disputa', 'situacao', 'arquivo')
    and (s.resultado = 'andamento' or o.quadro_status_em > now() - interval '28 days')
    -- Arquivo: só o publicado depois que a empresa aprovou.
    and (e.tipo <> 'arquivo' or e.ocorrido_em > coalesce(o.decidido_em, o.criado_em))
  on conflict do nothing;
  get diagnostics v_parte = row_count;
  v_n := v_n + v_parte;

  -- Resultado (publicado, corrigido, ou item fracassado, deserto ou cancelado): só em item que
  -- casou com o catálogo da empresa, ou vencido por ela. Um alerta por licitação e por leitura,
  -- preso ao primeiro evento, com a quantidade de itens.
  insert into public.chat_alertas (org_id, compra_id, evento_id, nivel, motivos, quantidade)
  select x.org_id, x.compra_id, min(x.id), 'importante',
         array_remove(array[
           case when bool_or(x.tipo = 'resultado') then 'pncp_resultado' end,
           case when bool_or(x.tipo = 'resultado_corrigido') then 'pncp_resultado_corrigido' end,
           case when bool_or(x.tipo = 'item_situacao') then 'pncp_item' end,
           case when bool_or(x.venceu) then 'pncp_venceu' end
         ], null),
         least(count(distinct x.item), 9999)
  from (
    select o.org_id, e.compra_id, e.id, e.tipo, e.item,
           (e.tipo = 'resultado' and e.detalhes ->> 'cnpj' = g.cnpj and not coalesce((e.detalhes ->> 'cancelado')::boolean, false)) as venceu,
           exists (
             select 1
             from public.oportunidade_itens oi
             join public.compra_itens ci on ci.id = oi.item_id
             where oi.oportunidade_id = o.id and oi.nivel = 'compativel' and ci.numero_item = e.item
           ) as do_catalogo
    from public.compra_eventos e
    join public.oportunidades o on o.compra_id = e.compra_id
    join public.quadro_status s on s.id = o.quadro_status_id
    join public.organizacoes g on g.id = o.org_id
    where e.id = any (v_ids) and not e.inicial
      and e.tipo in ('resultado', 'resultado_corrigido', 'item_situacao')
      and (s.resultado = 'andamento' or o.quadro_status_em > now() - interval '28 days')
  ) x
  where x.do_catalogo or x.venceu
  group by x.org_id, x.compra_id
  on conflict do nothing;
  get diagnostics v_parte = row_count;
  v_n := v_n + v_parte;

  update public.compra_eventos set alertas_em = now() where id = any (v_ids);
  return v_n;
end;
$$;
revoke all on function public.coletor_eventos_alertar() from public, anon, authenticated;
grant execute on function public.coletor_eventos_alertar() to service_role;
