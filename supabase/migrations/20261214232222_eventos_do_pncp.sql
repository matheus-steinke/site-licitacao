-- Etapa 11.4a: eventos do PNCP das licitações que estão no quadro de alguma empresa.
--
-- O coletor para de conferir a licitação no dia da disputa. Este passo (pnpm eventos) continua
-- depois: pergunta ao PNCP se o histórico da contratação cresceu e guarda, já resumido, o que
-- importa para quem participa: mudança de data e de situação, arquivo novo ou retirado,
-- resultado de item (vencedor e valor), resultado corrigido e item fracassado, deserto ou
-- cancelado. São dados públicos do PNCP, globais como `compras`: uma linha serve a todas as
-- empresas. Vale para todos os portais, não só o Compras.gov.

create table public.compra_eventos (
  id bigint generated always as identity primary key,
  compra_id uuid not null references public.compras (id) on delete cascade,
  tipo text not null check (tipo in (
    'data_disputa', 'situacao', 'arquivo', 'arquivo_removido',
    'resultado', 'resultado_corrigido', 'item_situacao'
  )),
  -- Identifica o evento dentro da licitação, para a mesma leitura não gravar duas vezes.
  chave text not null check (char_length(chave) between 1 and 200),
  -- Quando aconteceu, pelo relógio do PNCP (para data e situação, quando o coletor percebeu).
  ocorrido_em timestamptz not null,
  item integer,
  detalhes jsonb not null default '{}'::jsonb,
  -- true = já estava no PNCP quando a licitação começou a ser acompanhada. Aparece na linha do
  -- tempo, mas não é novidade: não gera alerta.
  inicial boolean not null default false,
  criado_em timestamptz not null default now(),
  unique (compra_id, chave)
);
comment on table public.compra_eventos is
  'Eventos do PNCP de uma licitação acompanhada (data, situação, arquivos, resultado dos itens), já resumidos pelo coletor.';
create index compra_eventos_compra_idx on public.compra_eventos (compra_id, ocorrido_em desc);
create index compra_eventos_novos_idx on public.compra_eventos (id) where not inicial;

-- Onde o coletor parou em cada licitação.
create table public.compra_acompanhamento (
  compra_id uuid primary key references public.compras (id) on delete cascade,
  -- Quantos registros o histórico do PNCP tinha quando foi lido por inteiro.
  historico_total integer not null default 0 check (historico_total >= 0),
  -- Data do registro mais novo já lido (os registros do histórico não vêm em ordem).
  historico_ate timestamptz,
  -- Fim da primeira leitura completa. Até lá, os eventos entram como "inicial".
  primeira_em timestamptz,
  conferido_em timestamptz,
  tentado_em timestamptz,
  erro text check (erro is null or char_length(erro) <= 300),
  erros_seguidos integer not null default 0 check (erros_seguidos >= 0),
  criado_em timestamptz not null default now()
);
comment on table public.compra_acompanhamento is
  'Controle do passo de eventos do PNCP: até onde o histórico de cada licitação foi lido e quando foi conferido.';

alter table public.compra_eventos enable row level security;
alter table public.compra_acompanhamento enable row level security;

-- Dados públicos do PNCP: qualquer usuário logado lê; só o coletor (chave de serviço) grava.
create policy compra_eventos_leitura on public.compra_eventos for select to authenticated using (true);
create policy compra_acompanhamento_leitura on public.compra_acompanhamento for select to authenticated using (true);

revoke all on table public.compra_eventos, public.compra_acompanhamento from public, anon, authenticated;
grant select on table public.compra_eventos, public.compra_acompanhamento to authenticated;
grant select, insert, update, delete on table public.compra_eventos, public.compra_acompanhamento to service_role;

-- ---------------------------------------------------------------------------
-- Fila do passo
-- ---------------------------------------------------------------------------
-- Entram as licitações reais que estão no quadro de alguma empresa: em andamento, ou encerradas
-- (ganha, perdida, sem resultado) há até 28 dias, a mesma regra do chat. As conferidas há mais
-- tempo vêm primeiro. Licitação com erros seguidos espera mais (até 12 horas).
create or replace function public.coletor_eventos_pendentes(p_limite integer default 200)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with acompanhadas as (
    select
      c.id, c.controle_pncp, c.orgao_cnpj, c.ano, c.sequencial, c.situacao_id, c.data_disputa,
      coalesce(a.historico_total, 0) as historico_total, a.historico_ate,
      (a.primeira_em is null) as primeira, a.tentado_em, coalesce(a.erros_seguidos, 0) as erros_seguidos
    from public.compras c
    left join public.compra_acompanhamento a on a.compra_id = c.id
    where not c.exemplo
      and c.situacao_id is distinct from 99
      and exists (
        select 1
        from public.oportunidades o
        join public.quadro_status s on s.id = o.quadro_status_id
        where o.compra_id = c.id
          and (s.resultado = 'andamento' or o.quadro_status_em > now() - interval '28 days')
      )
  )
  select jsonb_build_object(
    'total', (select count(*) from acompanhadas),
    'compras', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'compra_id', p.id, 'controle_pncp', p.controle_pncp, 'orgao_cnpj', p.orgao_cnpj,
          'ano', p.ano, 'sequencial', p.sequencial, 'situacao_id', p.situacao_id,
          'data_disputa', p.data_disputa, 'historico_total', p.historico_total,
          'historico_ate', p.historico_ate, 'primeira', p.primeira)
        order by p.tentado_em nulls first, p.id)
      from (
        select x.*
        from acompanhadas x
        where x.tentado_em is null
           or x.erros_seguidos = 0
           or x.tentado_em < now() - least(x.erros_seguidos, 12) * interval '1 hour'
        order by x.tentado_em nulls first, x.id
        limit least(greatest(coalesce(p_limite, 200), 1), 1000)
      ) p
    ), '[]'::jsonb)
  );
$$;

-- ---------------------------------------------------------------------------
-- Gravação do que o coletor leu de uma licitação
-- ---------------------------------------------------------------------------
-- p_dados:
--   erro           texto: a conferência falhou; só registra a tentativa.
--   situacao_id    situação que o PNCP mostra agora (null = não conferida nesta rodada).
--   data_disputa   data da disputa que o PNCP mostra agora (null = não conferida).
--   eventos        [{tipo, chave, ocorrido_em, item, detalhes}]
--   arquivos       null = não mexe; lista = substitui a lista de arquivos da licitação.
--   historico_total, historico_ate   até onde o histórico foi lido.
--   completo       true = o histórico foi lido até o fim (fecha a primeira leitura).
-- Devolve {novos: n, alteracoes: n}.
create or replace function public.coletor_eventos_gravar(p_compra uuid, p_dados jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_compra public.compras%rowtype;
  v_inicial boolean;
  v_erro text := nullif(left(btrim(coalesce(p_dados ->> 'erro', '')), 300), '');
  v_situacao integer := (p_dados ->> 'situacao_id')::integer;
  v_data timestamptz := (p_dados ->> 'data_disputa')::timestamptz;
  v_completo boolean := coalesce((p_dados ->> 'completo')::boolean, false);
  v_novos integer := 0;
  v_alteracoes integer := 0;
  v_agora timestamptz := clock_timestamp();
begin
  select * into v_compra from public.compras where id = p_compra for update;
  if not found then
    raise exception 'Licitação não encontrada.' using errcode = 'P0002';
  end if;

  insert into public.compra_acompanhamento (compra_id) values (p_compra) on conflict do nothing;
  select (primeira_em is null) into v_inicial from public.compra_acompanhamento where compra_id = p_compra;

  if v_erro is not null then
    update public.compra_acompanhamento
    set tentado_em = v_agora, erro = v_erro, erros_seguidos = erros_seguidos + 1
    where compra_id = p_compra;
    return jsonb_build_object('novos', 0, 'alteracoes', 0);
  end if;

  -- Situação e data: o coletor comparou com o PNCP; aqui fica o antes e o depois.
  if v_situacao is not null and v_situacao is distinct from v_compra.situacao_id then
    insert into public.compra_alteracoes (compra_id, campo, valor_anterior, valor_novo)
    values (p_compra, 'situacao_id', v_compra.situacao_id::text, v_situacao::text);
    insert into public.compra_eventos (compra_id, tipo, chave, ocorrido_em, detalhes, inicial)
    values (p_compra, 'situacao', 'situacao:' || v_situacao || ':' || floor(extract(epoch from v_agora))::bigint,
            v_agora, jsonb_build_object('de', v_compra.situacao_id, 'para', v_situacao), v_inicial)
    on conflict do nothing;
    v_alteracoes := v_alteracoes + 1;
    v_novos := v_novos + 1;
  end if;
  if v_data is not null and v_data is distinct from v_compra.data_disputa then
    insert into public.compra_alteracoes (compra_id, campo, valor_anterior, valor_novo)
    values (p_compra, 'data_disputa', v_compra.data_disputa::text, v_data::text);
    insert into public.compra_eventos (compra_id, tipo, chave, ocorrido_em, detalhes, inicial)
    values (p_compra, 'data_disputa', 'data_disputa:' || floor(extract(epoch from v_agora))::bigint,
            v_agora, jsonb_build_object('de', v_compra.data_disputa, 'para', v_data), v_inicial)
    on conflict do nothing;
    v_alteracoes := v_alteracoes + 1;
    v_novos := v_novos + 1;
  end if;
  if v_alteracoes > 0 then
    update public.compras
    set situacao_id = coalesce(v_situacao, situacao_id),
        data_disputa = coalesce(v_data, data_disputa),
        verificado_em = v_agora
    where id = p_compra;
  end if;

  -- Eventos lidos do histórico. O resultado de um item pode ser corrigido pelo órgão: o evento
  -- fica com os valores atuais; os demais nunca mudam depois de gravados.
  with lidos as (
    select e.tipo, left(e.chave, 200) as chave, e.ocorrido_em, e.item, coalesce(e.detalhes, '{}'::jsonb) as detalhes
    from jsonb_to_recordset(coalesce(p_dados -> 'eventos', '[]'::jsonb)) as e (
      tipo text, chave text, ocorrido_em timestamptz, item integer, detalhes jsonb
    )
    where e.tipo is not null and e.chave is not null and e.ocorrido_em is not null
  ),
  gravados as (
    insert into public.compra_eventos (compra_id, tipo, chave, ocorrido_em, item, detalhes, inicial)
    select p_compra, l.tipo, l.chave, l.ocorrido_em, l.item, l.detalhes, v_inicial
    from lidos l
    on conflict (compra_id, chave) do update
      set detalhes = excluded.detalhes
      where public.compra_eventos.tipo = 'resultado'
        and public.compra_eventos.detalhes is distinct from excluded.detalhes
    returning (xmax = 0) as novo
  )
  select v_novos + count(*) filter (where novo) into v_novos from gravados;

  if p_dados -> 'arquivos' is not null and jsonb_typeof(p_dados -> 'arquivos') = 'array' then
    delete from public.compra_arquivos a
    where a.compra_id = p_compra
      and not exists (
        select 1 from jsonb_array_elements(p_dados -> 'arquivos') e
        where (e ->> 'sequencial_documento')::integer = a.sequencial_documento
      );
    insert into public.compra_arquivos (compra_id, sequencial_documento, titulo, tipo_documento, url, publicado_em)
    select p_compra, a.sequencial_documento, a.titulo, a.tipo_documento, a.url, a.publicado_em
    from jsonb_to_recordset(p_dados -> 'arquivos') as a (
      sequencial_documento integer, titulo text, tipo_documento text, url text, publicado_em timestamptz
    )
    on conflict (compra_id, sequencial_documento) do update set
      titulo = excluded.titulo,
      tipo_documento = excluded.tipo_documento,
      url = excluded.url,
      publicado_em = excluded.publicado_em;
  end if;

  update public.compra_acompanhamento
  set historico_total = coalesce((p_dados ->> 'historico_total')::integer, historico_total),
      historico_ate = coalesce((p_dados ->> 'historico_ate')::timestamptz, historico_ate),
      primeira_em = case when v_completo then coalesce(primeira_em, v_agora) else primeira_em end,
      conferido_em = v_agora,
      tentado_em = v_agora,
      erro = null,
      erros_seguidos = 0
  where compra_id = p_compra;

  return jsonb_build_object('novos', v_novos, 'alteracoes', v_alteracoes);
end;
$$;

revoke all on function public.coletor_eventos_pendentes(integer) from public, anon, authenticated;
revoke all on function public.coletor_eventos_gravar(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.coletor_eventos_pendentes(integer) to service_role;
grant execute on function public.coletor_eventos_gravar(uuid, jsonb) to service_role;
