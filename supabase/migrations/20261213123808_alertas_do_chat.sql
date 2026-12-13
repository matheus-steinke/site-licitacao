-- Etapa 11.2: alertas do chat do pregão, sem IA (docs/MONITORAMENTO.md, seção "Alertas").
--
-- Cada mensagem nova do chat é classificada pelo robô para cada empresa que acompanha a
-- licitação (as regras ficam em src/lib/monitoramento/alertas.ts). O que merece atenção vira uma
-- linha em chat_alertas: nível (urgente ou importante), motivos e, quando está escrito na
-- mensagem, o prazo. A tela toca o sino e mostra o selo no cartão a partir daqui.

-- ---------------------------------------------------------------------------
-- Palavras-chave da empresa
-- ---------------------------------------------------------------------------
alter table public.organizacoes
  add column alerta_palavras text[] not null default '{}'
    check (
      coalesce(array_length(alerta_palavras, 1), 0) <= 30
      and char_length(array_to_string(alerta_palavras, '')) <= 1200
      and array_position(alerta_palavras, null) is null
    );
comment on column public.organizacoes.alerta_palavras is
  'Palavras ou expressões que, quando aparecem numa mensagem do chat, geram um alerta para a empresa.';
-- Quem altera é o dono (política "dono altera a organização").
grant update (alerta_palavras) on table public.organizacoes to authenticated;

-- ---------------------------------------------------------------------------
-- Fila: mensagens que ainda não passaram pelas regras
-- ---------------------------------------------------------------------------
alter table public.chat_mensagens add column alertas_em timestamptz;
comment on column public.chat_mensagens.alertas_em is
  'Quando a mensagem passou pelas regras de alerta. Nulo = ainda na fila.';
-- O que já estava guardado não vira alerta: os alertas valem para as mensagens que chegam
-- depois desta etapa.
update public.chat_mensagens set alertas_em = now() where alertas_em is null;
create index chat_mensagens_sem_alerta_idx on public.chat_mensagens (id) where alertas_em is null;

-- ---------------------------------------------------------------------------
-- Alertas
-- ---------------------------------------------------------------------------
create table public.chat_alertas (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  compra_id uuid not null references public.compras (id) on delete cascade,
  mensagem_id bigint not null references public.chat_mensagens (id) on delete cascade,
  nivel text not null check (nivel in ('urgente', 'importante')),
  -- Por que virou alerta: 'dirigida', 'cita_cnpj', 'cita_nome', 'pregoeiro', 'sessao',
  -- 'recurso', 'suspensao', 'item_do_catalogo', 'palavra_chave'.
  motivos text[] not null default '{}' check (coalesce(array_length(motivos, 1), 0) <= 12),
  -- As palavras-chave da empresa que apareceram na mensagem.
  palavras text[] not null default '{}' check (coalesce(array_length(palavras, 1), 0) <= 30),
  -- Prazo lido do texto. O sistema não chuta: sem prazo escrito, os três ficam nulos; com prazo
  -- que não dá para calcular ("3 dias úteis"), só o trecho.
  prazo_tipo text check (prazo_tipo in ('prazo', 'retorno', 'data')),
  prazo_em timestamptz,
  prazo_trecho text check (prazo_trecho is null or char_length(prazo_trecho) <= 300),
  -- Versão das regras que gerou o alerta.
  regras smallint not null default 1,
  criado_em timestamptz not null default now(),
  -- "Visto" vale para a empresa: quando uma pessoa marca, some o aviso para todos.
  visto_em timestamptz,
  visto_por uuid references auth.users (id) on delete set null,
  unique (org_id, mensagem_id),
  -- O alerta é do cartão: se a oportunidade deixa de existir, o alerta vai junto.
  foreign key (org_id, compra_id) references public.oportunidades (org_id, compra_id) on delete cascade,
  check ((prazo_tipo is null) = (prazo_trecho is null)),
  check (prazo_em is null or prazo_tipo is not null)
);
comment on table public.chat_alertas is
  'Mensagens do chat do pregão que merecem a atenção de uma empresa, com nível, motivos e prazo lido do texto.';
create index chat_alertas_abertos_idx on public.chat_alertas (org_id, id desc) where visto_em is null;
create index chat_alertas_compra_idx on public.chat_alertas (org_id, compra_id, id desc);
create index chat_alertas_mensagem_idx on public.chat_alertas (mensagem_id);
create index chat_alertas_compra_fk_idx on public.chat_alertas (compra_id);
create index chat_alertas_visto_por_idx on public.chat_alertas (visto_por) where visto_por is not null;

alter table public.chat_alertas enable row level security;
create policy "membro lê os alertas da empresa" on public.chat_alertas
  for select to authenticated using (privado.eh_membro(org_id));
-- O cliente só lê; quem grava é o robô, e o "visto" passa por alertas_marcar_vistos.
revoke all on table public.chat_alertas from public, anon, authenticated;
grant select on table public.chat_alertas to authenticated;
grant all on table public.chat_alertas to service_role;

-- Lista para a tela: o alerta com a mensagem e os dados do cartão. Só aparece enquanto o cartão
-- está no quadro (é a regra de leitura do chat).
create view public.chat_alertas_lista
with (security_invoker = true)
as
select
  a.id, a.org_id, a.compra_id, a.mensagem_id, a.nivel, a.motivos, a.palavras,
  a.prazo_tipo, a.prazo_em, a.prazo_trecho, a.criado_em, a.visto_em,
  m.origem, m.enviada_em, m.texto, m.item, m.tipo_remetente, m.categoria,
  o.id as oportunidade_id,
  c.modalidade_nome, c.numero_compra, c.ano, c.uf, c.municipio,
  g.razao_social as orgao_razao_social
from public.chat_alertas a
join public.chat_mensagens m on m.id = a.mensagem_id
join public.oportunidades o on o.org_id = a.org_id and o.compra_id = a.compra_id
join public.compras c on c.id = a.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj;
comment on view public.chat_alertas_lista is
  'Alertas do chat da empresa, com o texto da mensagem e a identificação da licitação.';
revoke all on table public.chat_alertas_lista from public, anon, authenticated;
grant select on table public.chat_alertas_lista to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- O cliente marca como visto (qualquer membro da empresa)
-- ---------------------------------------------------------------------------
-- p_ids nulo = todos os alertas abertos da empresa.
create or replace function public.alertas_marcar_vistos(p_ids bigint[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_n integer;
begin
  select m.org_id into v_org from public.membros m where m.user_id = (select auth.uid());
  if v_org is null then
    raise exception 'Você não faz parte de uma empresa.' using errcode = '42501';
  end if;
  if p_ids is not null and coalesce(array_length(p_ids, 1), 0) > 500 then
    raise exception 'Alertas demais de uma vez.';
  end if;
  update public.chat_alertas a
  set visto_em = now(), visto_por = (select auth.uid())
  where a.org_id = v_org
    and a.visto_em is null
    and (p_ids is null or a.id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.alertas_marcar_vistos(bigint[]) from public, anon;
grant execute on function public.alertas_marcar_vistos(bigint[]) to authenticated;

-- ---------------------------------------------------------------------------
-- O robô: pega a fila e devolve os alertas
-- ---------------------------------------------------------------------------
-- Devolve as mensagens que ainda não passaram pelas regras e, para cada licitação delas, as
-- empresas que o robô está atendendo (monitoramento ativo e contando no limite do mês), com o
-- que as regras precisam: CNPJ, razão social, palavras-chave e os itens da licitação que
-- casaram com o catálogo.
create or replace function public.monitoramento_alertas_pendentes(p_maximo integer default 200)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with pendentes as (
    select m.id, m.compra_id, m.texto, m.enviada_em, m.categoria, m.tipo_remetente, m.item,
           m.destinatario, m.tem_destinatario
    from public.chat_mensagens m
    where m.alertas_em is null
    order by m.id
    limit least(greatest(coalesce(p_maximo, 200), 1), 1000)
  ), empresas as (
    select s.compra_id, s.org_id, g.cnpj, g.razao_social, g.alerta_palavras as palavras,
           coalesce((
             select array_agg(distinct ci.numero_item::text)
             from public.oportunidade_itens oi
             join public.compra_itens ci on ci.id = oi.item_id
             where oi.oportunidade_id = s.oportunidade_id and oi.nivel = 'compativel'
           ), '{}') as itens
    from public.monitoramento_situacao s
    join public.organizacoes g on g.id = s.org_id
    where s.ativo and s.no_periodo
      and s.compra_id in (select p.compra_id from pendentes p)
  )
  select jsonb_build_object(
    'mensagens', coalesce((select jsonb_agg(to_jsonb(p) order by p.id) from pendentes p), '[]'::jsonb),
    'empresas', coalesce((select jsonb_agg(to_jsonb(e)) from empresas e), '[]'::jsonb)
  );
$$;

-- Recebe {"mensagens": [ids conferidos], "alertas": [{mensagem_id, org_id, nivel, motivos,
-- palavras, prazo_tipo, prazo_em, prazo_trecho, regras}]}. Grava os alertas (uma vez por
-- empresa e mensagem, e só se o cartão ainda existe) e tira as mensagens da fila.
create or replace function public.monitoramento_alertas_gravar(p_classificadas jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alertas integer := 0;
  v_mensagens integer := 0;
begin
  if p_classificadas is null or jsonb_typeof(p_classificadas) <> 'object' then
    raise exception 'Classificação inválida.';
  end if;

  if jsonb_typeof(p_classificadas -> 'alertas') = 'array' then
    insert into public.chat_alertas
      (org_id, compra_id, mensagem_id, nivel, motivos, palavras, prazo_tipo, prazo_em, prazo_trecho, regras)
    select o.org_id, m.compra_id, m.id, a.nivel,
           coalesce(a.motivos, '{}'), coalesce(a.palavras, '{}'),
           t.tipo, case when t.tipo is not null then a.prazo_em end,
           case when t.tipo is not null then t.trecho end,
           coalesce(a.regras, 1)
    from jsonb_to_recordset(p_classificadas -> 'alertas')
      as a(mensagem_id bigint, org_id uuid, nivel text, motivos text[], palavras text[],
           prazo_tipo text, prazo_em timestamptz, prazo_trecho text, regras smallint)
    join public.chat_mensagens m on m.id = a.mensagem_id
    join public.oportunidades o on o.org_id = a.org_id and o.compra_id = m.compra_id
    cross join lateral (select nullif(left(btrim(coalesce(a.prazo_trecho, '')), 300), '') as trecho) x
    -- Prazo só com o tipo conhecido e o trecho de onde saiu.
    cross join lateral (
      select x.trecho,
             case when x.trecho is not null and a.prazo_tipo in ('prazo', 'retorno', 'data') then a.prazo_tipo end as tipo
    ) t
    where a.nivel in ('urgente', 'importante')
    on conflict (org_id, mensagem_id) do nothing;
    get diagnostics v_alertas = row_count;
  end if;

  if jsonb_typeof(p_classificadas -> 'mensagens') = 'array' then
    update public.chat_mensagens m
    set alertas_em = now()
    where m.alertas_em is null
      and m.id in (select x::bigint from jsonb_array_elements_text(p_classificadas -> 'mensagens') x);
    get diagnostics v_mensagens = row_count;
  end if;

  return jsonb_build_object('mensagens', v_mensagens, 'alertas', v_alertas);
end;
$$;

revoke all on function public.monitoramento_alertas_pendentes(integer) from public, anon, authenticated;
revoke all on function public.monitoramento_alertas_gravar(jsonb) from public, anon, authenticated;
grant execute on function public.monitoramento_alertas_pendentes(integer) to service_role;
grant execute on function public.monitoramento_alertas_gravar(jsonb) to service_role;
