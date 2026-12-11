-- Etapa 11.1: monitoramento do chat das licitações aprovadas (Compras.gov.br, pela API oficial
-- Integra Compras, do Serpro). Plano e decisões em docs/MONITORAMENTO.md.
--
-- Como funciona:
--   - um agendador (pg_cron) chama o robô (Edge Function "monitorar") a cada 15 segundos em
--     horário de pregão e a cada 5 minutos fora dele;
--   - o robô pede ao banco a lista do que conferir, consulta o Serpro e devolve as mensagens;
--   - é monitorada toda licitação aprovada do Compras.gov, a partir do dia da disputa, enquanto
--     o cartão estiver em andamento e por mais 28 dias depois de ir para um status de ganha,
--     perdida ou sem resultado. A chave do cartão (ligado/desligado) vale sempre;
--   - cada empresa tem um limite de licitações monitoradas por mês de apuração do Serpro
--     (do dia 21 ao dia 20), porque o Serpro cobra por licitação consultada no mês;
--   - o robô nasce desligado: quem liga é o admin da plataforma.

-- ---------------------------------------------------------------------------
-- Ajudantes
-- ---------------------------------------------------------------------------
-- Chave da compra no Compras.gov.br (UASG + modalidade + número + ano, 17 dígitos), lida do link
-- que o PNCP guarda. Nulo para os outros portais. Mesma regra de src/lib/monitoramento/serpro.ts.
create or replace function privado.chave_do_compras_gov(p_link text)
returns text
language sql
immutable
set search_path = ''
as $$
  select (regexp_match(
    btrim(p_link),
    '^https?://([^/?#@]*\.)?(compras\.gov\.br|comprasnet\.gov\.br|estaleiro\.serpro\.gov\.br)(:\d+)?/[^#]*[?&]compra=(\d{17})(&|#|$)',
    'i'))[4];
$$;

-- Mês de apuração do Serpro: vai do dia 21 ao dia 20 (horário de Brasília). Devolve o dia 21
-- em que o período começou.
create or replace function privado.serpro_periodo(p_quando timestamptz)
returns date
language sql
stable
set search_path = ''
as $$
  select case
    when extract(day from d) >= 21 then (date_trunc('month', d) + interval '20 days')::date
    else (date_trunc('month', d) - interval '1 month' + interval '20 days')::date
  end
  from (select (p_quando at time zone 'America/Sao_Paulo')::date as d) x;
$$;

revoke all on function privado.chave_do_compras_gov(text) from public, anon;
revoke all on function privado.serpro_periodo(timestamptz) from public, anon;
grant execute on function privado.chave_do_compras_gov(text) to authenticated, service_role;
grant execute on function privado.serpro_periodo(timestamptz) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- O cartão: chave do monitoramento e desde quando está no status atual
-- ---------------------------------------------------------------------------
alter table public.oportunidades
  add column monitorar text not null default 'automatico'
    check (monitorar in ('automatico', 'ligado', 'desligado')),
  add column quadro_status_em timestamptz;
comment on column public.oportunidades.monitorar is
  'Monitoramento do chat: automatico (regra da plataforma), ligado ou desligado à mão.';
comment on column public.oportunidades.quadro_status_em is
  'Desde quando o cartão está no status atual do quadro.';

update public.oportunidades
set quadro_status_em = coalesce(decidido_em, atualizado_em)
where quadro_status_id is not null;

-- Roda depois de "oportunidades_no_quadro" (ordem alfabética), que pode trocar o status.
create or replace function privado.oportunidade_status_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.quadro_status_id is null then
    new.quadro_status_em := null;
  elsif tg_op = 'INSERT' or new.quadro_status_id is distinct from old.quadro_status_id then
    new.quadro_status_em := now();
  end if;
  return new;
end;
$$;
revoke all on function privado.oportunidade_status_em() from public, anon, authenticated;

create trigger oportunidades_quadro_status_em
  before insert or update on public.oportunidades
  for each row execute function privado.oportunidade_status_em();

alter table public.organizacoes
  add column limite_monitoramento integer not null default 100
    check (limite_monitoramento between 0 and 100000);
comment on column public.organizacoes.limite_monitoramento is
  'Máximo de licitações monitoradas por mês de apuração do Serpro. Só o admin da plataforma muda.';

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
-- Configuração e saúde do robô (uma linha só).
create table public.monitoramento_config (
  id boolean primary key default true check (id),
  ligado boolean not null default false,
  -- Endereço da Edge Function "monitorar" do próprio projeto.
  url_do_robo text check (url_do_robo is null or url_do_robo ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/[a-z0-9_-]+$'),
  rodada_em timestamptz,
  rodada_ok_em timestamptz,
  rodada_resumo jsonb,
  atualizado_em timestamptz not null default now()
);
comment on table public.monitoramento_config is
  'Liga e desliga o robô do monitoramento e guarda a hora e o resumo da última rodada.';
insert into public.monitoramento_config default values;

create trigger monitoramento_config_atualizado_em
  before update of ligado, url_do_robo on public.monitoramento_config
  for each row execute function privado.tocar_atualizado_em();

-- Passe que o agendador manda ao robô, para o robô saber que foi o banco que chamou.
-- Fica fora do schema exposto pela API e ninguém além do dono do banco lê.
create table privado.monitoramento_passe (
  id boolean primary key default true check (id),
  passe text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
insert into privado.monitoramento_passe default values;
alter table privado.monitoramento_passe enable row level security;
revoke all on table privado.monitoramento_passe from public, anon, authenticated, service_role;

-- Uma linha por licitação que o robô confere: de onde continuar e como foi a última consulta.
create table public.monitoramento_compras (
  compra_id uuid primary key references public.compras (id) on delete cascade,
  chave_compra text not null check (chave_compra ~ '^\d{17}$'),
  -- Hora da última mensagem recebida, no formato que a API pede no parâmetro "desde".
  desde_chat text,
  desde_diligencias text,
  conferido_em timestamptz,
  diligencias_em timestamptz,
  tentado_em timestamptz,
  erro text,
  erros_seguidos integer not null default 0,
  mensagens integer not null default 0,
  ultima_mensagem_em timestamptz,
  ativo_em timestamptz not null default now(),
  criado_em timestamptz not null default now()
);
comment on table public.monitoramento_compras is
  'Licitações que o robô do monitoramento confere no Compras.gov, com a hora da última conferência.';
comment on column public.monitoramento_compras.conferido_em is
  'Última consulta ao chat que deu certo. É a "última conferência" mostrada ao cliente.';

-- Mensagens do chat da sessão pública e do chat de diligências. São públicas no portal, mas
-- vêm de um serviço contratado: só quem acompanha a licitação lê, e elas são apagadas 90 dias
-- depois de o cartão ser encerrado (privado.monitoramento_limpar).
create table public.chat_mensagens (
  id bigint generated always as identity primary key,
  compra_id uuid not null references public.compras (id) on delete cascade,
  origem text not null check (origem in ('sessao', 'diligencia')),
  chave_mensagem text not null check (char_length(chave_mensagem) between 1 and 80),
  enviada_em timestamptz not null,
  texto text not null check (char_length(texto) <= 4000),
  -- Categoria do portal: 8 = solicitação ao participante, 12 = fase recursal etc.
  categoria smallint,
  -- 0 = sistema, 1 = fornecedor, 3 = governo.
  tipo_remetente smallint,
  item text check (item is null or char_length(item) <= 255),
  -- Só CNPJ. Quando o destinatário é uma pessoa física (CPF), fica nulo e tem_destinatario diz
  -- que a mensagem era dirigida a alguém.
  destinatario text check (destinatario is null or destinatario ~ '^[0-9A-Z]{14}$'),
  tem_destinatario boolean not null default false,
  recebida_em timestamptz not null default now(),
  unique (compra_id, origem, chave_mensagem)
);
comment on table public.chat_mensagens is
  'Mensagens do chat do pregão (sessão e diligências) recebidas do Integra Compras.';
create index chat_mensagens_compra_idx on public.chat_mensagens (compra_id, enviada_em, id);

-- Licitações que contaram no limite mensal de cada empresa.
create table public.monitoramento_consumo (
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  periodo date not null,
  chave_compra text not null check (chave_compra ~ '^\d{17}$'),
  compra_id uuid references public.compras (id) on delete set null,
  primeira_em timestamptz not null default now(),
  primary key (org_id, periodo, chave_compra)
);
comment on table public.monitoramento_consumo is
  'Licitações monitoradas por empresa em cada mês de apuração do Serpro (dia 21 a dia 20).';

-- O que foi consultado no Serpro, para conferir com a fatura e cumprir o contrato, que pede
-- registro das consultas.
create table public.serpro_consumo (
  periodo date not null,
  chave_compra text not null check (chave_compra ~ '^\d{17}$'),
  consultas integer not null default 0,
  primeira_em timestamptz not null default now(),
  ultima_em timestamptz not null default now(),
  primary key (periodo, chave_compra)
);
comment on table public.serpro_consumo is
  'Consultas feitas ao Integra Compras, por licitação e mês de apuração (dia 21 a dia 20).';

-- ---------------------------------------------------------------------------
-- Quem lê
-- ---------------------------------------------------------------------------
-- A pessoa é de uma empresa que tem essa licitação no quadro?
create or replace function privado.acompanha_compra(p_compra uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.oportunidades o
    join public.membros m on m.org_id = o.org_id
    where o.compra_id = p_compra
      and o.quadro_status_id is not null
      and m.user_id = (select auth.uid())
  );
$$;
revoke all on function privado.acompanha_compra(uuid) from public, anon;
grant execute on function privado.acompanha_compra(uuid) to authenticated, service_role;

alter table public.monitoramento_config enable row level security;
alter table public.monitoramento_compras enable row level security;
alter table public.chat_mensagens enable row level security;
alter table public.monitoramento_consumo enable row level security;
alter table public.serpro_consumo enable row level security;

create policy "admin lê a configuração do monitoramento" on public.monitoramento_config
  for select to authenticated using (privado.eh_admin_plataforma());
create policy "quem acompanha a licitação lê a conferência" on public.monitoramento_compras
  for select to authenticated using (privado.acompanha_compra(compra_id) or privado.eh_admin_plataforma());
create policy "quem acompanha a licitação lê o chat" on public.chat_mensagens
  for select to authenticated using (privado.acompanha_compra(compra_id) or privado.eh_admin_plataforma());
create policy "membro lê o consumo da empresa" on public.monitoramento_consumo
  for select to authenticated using (privado.eh_membro(org_id) or privado.eh_admin_plataforma());
create policy "admin lê o consumo do Serpro" on public.serpro_consumo
  for select to authenticated using (privado.eh_admin_plataforma());

revoke all on table public.monitoramento_config, public.monitoramento_compras, public.chat_mensagens,
  public.monitoramento_consumo, public.serpro_consumo from anon, authenticated;
grant select on table public.monitoramento_config, public.monitoramento_compras, public.chat_mensagens,
  public.monitoramento_consumo, public.serpro_consumo to authenticated;
grant all on table public.monitoramento_config, public.monitoramento_compras, public.chat_mensagens,
  public.monitoramento_consumo, public.serpro_consumo to service_role;

-- ---------------------------------------------------------------------------
-- Situação do monitoramento de cada cartão
-- ---------------------------------------------------------------------------
-- ativo: a licitação deve ser conferida agora (pela regra ou porque foi ligada à mão).
-- no_periodo: já conta no limite deste mês, ou seja, o robô está conferindo.
create view public.monitoramento_situacao
with (security_invoker = true)
as
select
  o.id as oportunidade_id, o.org_id, o.compra_id, o.monitorar,
  k.chave as chave_compra,
  c.data_disputa, s.resultado, o.quadro_status_em,
  (
    k.chave is not null
    and not c.exemplo
    and o.monitorar <> 'desligado'
    and (
      o.monitorar = 'ligado'
      or (
        c.data_disputa is not null
        and (now() at time zone 'America/Sao_Paulo')::date >= (c.data_disputa at time zone 'America/Sao_Paulo')::date
        and (s.resultado = 'andamento' or o.quadro_status_em > now() - interval '28 days')
      )
    )
  ) as ativo,
  (u.chave_compra is not null) as no_periodo,
  mc.conferido_em, mc.tentado_em, mc.erro, mc.erros_seguidos, mc.mensagens, mc.ultima_mensagem_em
from public.oportunidades o
join public.compras c on c.id = o.compra_id
join public.quadro_status s on s.id = o.quadro_status_id
cross join lateral (select privado.chave_do_compras_gov(c.link_sistema_origem) as chave) k
left join public.monitoramento_compras mc on mc.compra_id = o.compra_id
left join public.monitoramento_consumo u
  on u.org_id = o.org_id and u.chave_compra = k.chave and u.periodo = privado.serpro_periodo(now());

comment on view public.monitoramento_situacao is
  'Cada cartão do quadro com a situação do monitoramento do chat e a hora da última conferência.';
revoke all on table public.monitoramento_situacao from public, anon, authenticated;
grant select on table public.monitoramento_situacao to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- O cliente liga e desliga o monitoramento de um cartão (qualquer membro da empresa)
-- ---------------------------------------------------------------------------
create or replace function public.monitoramento_definir(p_oportunidade uuid, p_modo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.oportunidades%rowtype;
  v_link text;
begin
  select * into op from public.oportunidades where id = p_oportunidade for update;
  if not found or not privado.eh_membro(op.org_id) then
    raise exception 'Oportunidade não encontrada.' using errcode = 'P0002';
  end if;
  if op.quadro_status_id is null then
    raise exception 'Só licitações aprovadas são monitoradas.';
  end if;
  if p_modo is null or p_modo not in ('automatico', 'ligado', 'desligado') then
    raise exception 'Escolha automático, ligado ou desligado.';
  end if;
  if p_modo = 'ligado' then
    select link_sistema_origem into v_link from public.compras where id = op.compra_id;
    if privado.chave_do_compras_gov(v_link) is null then
      raise exception 'Esta licitação não é do Compras.gov.br: o chat dela ainda não pode ser monitorado.';
    end if;
  end if;
  update public.oportunidades set monitorar = p_modo where id = p_oportunidade;
  return jsonb_build_object('oportunidade_id', p_oportunidade, 'monitorar', p_modo);
end;
$$;
revoke all on function public.monitoramento_definir(uuid, text) from public, anon;
grant execute on function public.monitoramento_definir(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Admin da plataforma: liga o robô e muda o limite de uma empresa
-- ---------------------------------------------------------------------------
create or replace function public.admin_monitoramento_ligar(p_ligado boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.eh_admin_plataforma() then
    raise exception 'Só o admin da plataforma liga ou desliga o monitoramento.' using errcode = '42501';
  end if;
  update public.monitoramento_config set ligado = coalesce(p_ligado, false) where id;
  return jsonb_build_object('ligado', coalesce(p_ligado, false));
end;
$$;

create or replace function public.admin_monitoramento_limite(p_org uuid, p_limite integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not privado.eh_admin_plataforma() then
    raise exception 'Só o admin da plataforma muda o limite.' using errcode = '42501';
  end if;
  if p_limite is null or p_limite < 0 or p_limite > 100000 then
    raise exception 'O limite precisa estar entre 0 e 100000.';
  end if;
  update public.organizacoes set limite_monitoramento = p_limite where id = p_org;
  if not found then
    raise exception 'Empresa não encontrada.' using errcode = 'P0002';
  end if;
  return jsonb_build_object('org_id', p_org, 'limite', p_limite);
end;
$$;
revoke all on function public.admin_monitoramento_ligar(boolean) from public, anon;
revoke all on function public.admin_monitoramento_limite(uuid, integer) from public, anon;
grant execute on function public.admin_monitoramento_ligar(boolean) to authenticated;
grant execute on function public.admin_monitoramento_limite(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- O robô (só a chave de serviço chama)
-- ---------------------------------------------------------------------------
-- Começa uma rodada: confere o passe, admite licitações novas dentro do limite de cada empresa
-- e devolve a lista do que consultar, começando pelas que esperam há mais tempo.
--   {"rodar": true, "compras": [{"compra_id", "chave", "desde", "diligencias", "desde_diligencias"}]}
--   {"rodar": false, "motivo": "passe" | "desligado" | "cedo"}
create or replace function public.monitoramento_rodada_iniciar(p_passe text, p_maximo integer default 40)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligado boolean;
  v_rodada_em timestamptz;
  v_periodo date := privado.serpro_periodo(now());
  v_ids uuid[];
  v_lista jsonb;
begin
  if p_passe is null or not exists (select 1 from privado.monitoramento_passe where passe = p_passe) then
    return jsonb_build_object('rodar', false, 'motivo', 'passe');
  end if;
  -- A trava na linha da configuração deixa uma rodada começar de cada vez.
  select ligado, rodada_em into v_ligado, v_rodada_em from public.monitoramento_config where id for update;
  if not v_ligado then
    return jsonb_build_object('rodar', false, 'motivo', 'desligado');
  end if;
  if v_rodada_em is not null and v_rodada_em > now() - interval '8 seconds' then
    return jsonb_build_object('rodar', false, 'motivo', 'cedo');
  end if;
  update public.monitoramento_config set rodada_em = now() where id;

  -- Licitações novas no mês: entram até o limite da empresa, as de disputa mais antiga primeiro.
  insert into public.monitoramento_consumo (org_id, periodo, chave_compra, compra_id)
  select n.org_id, v_periodo, n.chave_compra, n.compra_id
  from (
    select a.org_id, a.chave_compra, a.compra_id,
           row_number() over (partition by a.org_id order by a.data_disputa nulls last, a.chave_compra) as ordem,
           g.limite_monitoramento as limite,
           (select count(*) from public.monitoramento_consumo x
            where x.org_id = a.org_id and x.periodo = v_periodo) as usados
    from (
      select distinct on (s.org_id, s.chave_compra) s.org_id, s.chave_compra, s.compra_id, s.data_disputa
      from public.monitoramento_situacao s
      where s.ativo and not s.no_periodo
      order by s.org_id, s.chave_compra, s.data_disputa
    ) a
    join public.organizacoes g on g.id = a.org_id
  ) n
  where n.usados + n.ordem <= n.limite
  on conflict do nothing;

  with ativas as (
    insert into public.monitoramento_compras (compra_id, chave_compra)
    select distinct s.compra_id, s.chave_compra
    from public.monitoramento_situacao s
    where s.ativo and s.no_periodo
    on conflict (compra_id) do update set ativo_em = now(), chave_compra = excluded.chave_compra
    returning compra_id
  )
  select array_agg(compra_id) into v_ids from ativas;

  select coalesce(jsonb_agg(x.item order by x.ordem), '[]'::jsonb) into v_lista
  from (
    select jsonb_build_object(
             'compra_id', mc.compra_id, 'chave', mc.chave_compra, 'desde', mc.desde_chat,
             'diligencias', (mc.diligencias_em is null or mc.diligencias_em < now() - interval '55 seconds'),
             'desde_diligencias', mc.desde_diligencias) as item,
           row_number() over (order by mc.tentado_em nulls first, mc.compra_id) as ordem
    from public.monitoramento_compras mc
    where mc.compra_id = any (coalesce(v_ids, '{}'::uuid[]))
      -- Depois de 5 erros seguidos, tenta só de 5 em 5 minutos.
      and (mc.erros_seguidos < 5 or mc.tentado_em is null or mc.tentado_em < now() - interval '5 minutes')
    order by mc.tentado_em nulls first, mc.compra_id
    limit greatest(least(coalesce(p_maximo, 40), 200), 1)
  ) x;

  return jsonb_build_object('rodar', true, 'compras', v_lista);
end;
$$;

-- Grava o resultado de uma rodada. Para cada licitação consultada:
--   {"compra_id": "...", "consultas": 2,
--    "chat":        {"ok": true, "desde": "2026-12-10T18:10:21.312", "mensagens": [...]},
--    "diligencias": {"ok": false, "erro": "O Serpro respondeu com erro (502)."}}
-- "diligencias" pode faltar (não foi consultado nesta rodada). Cada mensagem:
--   {"chave", "texto", "em" (data e hora com fuso), "categoria", "remetente", "item", "destinatario"}
create or replace function public.monitoramento_rodada_gravar(p_resultados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r jsonb;
  parte jsonb;
  v_origem text;
  mc public.monitoramento_compras%rowtype;
  v_periodo date := privado.serpro_periodo(now());
  v_consultas integer;
  v_n integer;
  v_ultima timestamptz;
  v_compras integer := 0;
  v_novas integer := 0;
  v_erros integer := 0;
begin
  if p_resultados is null or jsonb_typeof(p_resultados) <> 'array' then
    raise exception 'Resultado inválido.';
  end if;
  for r in select * from jsonb_array_elements(p_resultados) loop
    select * into mc from public.monitoramento_compras where compra_id = (r ->> 'compra_id')::uuid for update;
    if not found then
      continue;
    end if;
    v_compras := v_compras + 1;

    v_consultas := greatest(coalesce((r ->> 'consultas')::integer, 0), 0);
    if v_consultas > 0 then
      insert into public.serpro_consumo (periodo, chave_compra, consultas)
      values (v_periodo, mc.chave_compra, v_consultas)
      on conflict (periodo, chave_compra)
      do update set consultas = public.serpro_consumo.consultas + excluded.consultas, ultima_em = now();
    end if;

    mc.tentado_em := now();
    foreach v_origem in array array['sessao', 'diligencia'] loop
      parte := case v_origem when 'sessao' then r -> 'chat' else r -> 'diligencias' end;
      if parte is null or jsonb_typeof(parte) <> 'object' then
        continue;
      end if;
      if coalesce((parte ->> 'ok')::boolean, false) then
        insert into public.chat_mensagens
          (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, item, destinatario, tem_destinatario)
        select mc.compra_id, v_origem, left(m.chave, 80), m.em, left(coalesce(m.texto, ''), 4000),
               m.categoria, m.remetente, nullif(left(btrim(coalesce(m.item, '')), 255), ''),
               case when m.destinatario ~ '^[0-9A-Za-z]{14}$' then upper(m.destinatario) end,
               nullif(btrim(coalesce(m.destinatario, '')), '') is not null
        from jsonb_to_recordset(coalesce(parte -> 'mensagens', '[]'::jsonb))
          as m(chave text, texto text, em timestamptz, categoria smallint, remetente smallint, item text, destinatario text)
        where nullif(btrim(coalesce(m.chave, '')), '') is not null and m.em is not null
        on conflict (compra_id, origem, chave_mensagem) do nothing;
        get diagnostics v_n = row_count;
        v_novas := v_novas + v_n;
        mc.mensagens := mc.mensagens + v_n;
        select max(m.em) into v_ultima
        from jsonb_to_recordset(coalesce(parte -> 'mensagens', '[]'::jsonb)) as m(em timestamptz);
        if v_ultima is not null and (mc.ultima_mensagem_em is null or v_ultima > mc.ultima_mensagem_em) then
          mc.ultima_mensagem_em := v_ultima;
        end if;
        if v_origem = 'sessao' then
          mc.conferido_em := now();
          mc.erro := null;
          mc.erros_seguidos := 0;
          mc.desde_chat := coalesce(nullif(parte ->> 'desde', ''), mc.desde_chat);
        else
          mc.diligencias_em := now();
          mc.desde_diligencias := coalesce(nullif(parte ->> 'desde', ''), mc.desde_diligencias);
        end if;
      else
        v_erros := v_erros + 1;
        if v_origem = 'sessao' then
          mc.erro := left(coalesce(parte ->> 'erro', 'Erro na consulta.'), 500);
          mc.erros_seguidos := mc.erros_seguidos + 1;
        end if;
      end if;
    end loop;

    update public.monitoramento_compras
    set tentado_em = mc.tentado_em, conferido_em = mc.conferido_em, diligencias_em = mc.diligencias_em,
        erro = mc.erro, erros_seguidos = mc.erros_seguidos, desde_chat = mc.desde_chat,
        desde_diligencias = mc.desde_diligencias, mensagens = mc.mensagens,
        ultima_mensagem_em = mc.ultima_mensagem_em
    where compra_id = mc.compra_id;
  end loop;

  update public.monitoramento_config
  set rodada_ok_em = now(),
      rodada_resumo = jsonb_build_object('compras', v_compras, 'novas', v_novas, 'erros', v_erros)
  where id;
  return jsonb_build_object('compras', v_compras, 'novas', v_novas, 'erros', v_erros);
end;
$$;

revoke all on function public.monitoramento_rodada_iniciar(text, integer) from public, anon, authenticated;
revoke all on function public.monitoramento_rodada_gravar(jsonb) from public, anon, authenticated;
grant execute on function public.monitoramento_rodada_iniciar(text, integer) to service_role;
grant execute on function public.monitoramento_rodada_gravar(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- O agendador
-- ---------------------------------------------------------------------------
-- É hora de conferir? Em dia útil, das 7h30 às 19h30 (Brasília), sempre. Fora disso, só no
-- primeiro quarto de minuto de cada 5 minutos.
create or replace function privado.monitoramento_e_hora(p_agora timestamptz)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (extract(isodow from l) between 1 and 5 and l::time >= time '07:30' and l::time < time '19:30')
      or (extract(minute from l)::integer % 5 = 0 and extract(second from l) < 15)
  from (select p_agora at time zone 'America/Sao_Paulo' as l) x;
$$;

-- Chamado pelo pg_cron a cada 15 segundos. Só chama o robô se ele estiver ligado, for hora e
-- houver alguma licitação a conferir. p_agora existe para o teste escolher a hora.
create or replace function privado.monitoramento_tique(p_agora timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligado boolean;
  v_url text;
  v_passe text;
begin
  select ligado, url_do_robo into v_ligado, v_url from public.monitoramento_config where id;
  if not coalesce(v_ligado, false) or v_url is null then
    return;
  end if;
  if not privado.monitoramento_e_hora(p_agora) then
    return;
  end if;
  if not exists (select 1 from public.monitoramento_situacao where ativo) then
    return;
  end if;
  select passe into v_passe from privado.monitoramento_passe where id;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-passe', v_passe),
    timeout_milliseconds := 25000);
end;
$$;

-- Uma vez por dia: apaga o chat das licitações que ninguém mais acompanha (cartão encerrado há
-- mais de 90 dias, ou licitação que saiu do quadro) e o histórico do agendador.
create or replace function privado.monitoramento_limpar()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_apagadas integer;
begin
  with sem_uso as (
    select x.compra_id
    from (select compra_id from public.monitoramento_compras
          union select distinct compra_id from public.chat_mensagens) x
    where not exists (
      select 1
      from public.oportunidades o
      join public.quadro_status s on s.id = o.quadro_status_id
      where o.compra_id = x.compra_id
        and (s.resultado = 'andamento' or o.monitorar = 'ligado' or o.quadro_status_em > now() - interval '90 days')
    )
  ), chat as (
    delete from public.chat_mensagens m using sem_uso u where m.compra_id = u.compra_id returning 1
  ), conferencia as (
    delete from public.monitoramento_compras mc using sem_uso u where mc.compra_id = u.compra_id returning 1
  )
  select (select count(*) from chat) into v_apagadas;

  if to_regclass('cron.job_run_details') is not null then
    execute $sql$delete from cron.job_run_details where end_time < now() - interval '1 day'$sql$;
  end if;
  return v_apagadas;
end;
$$;

revoke all on function privado.monitoramento_e_hora(timestamptz) from public, anon, authenticated;
revoke all on function privado.monitoramento_tique(timestamptz) from public, anon, authenticated;
revoke all on function privado.monitoramento_limpar() from public, anon, authenticated;

-- No Supabase, agenda o tique e a limpeza. Num Postgres comum (testes locais) as extensões não
-- existem e este bloco não faz nada.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron with schema pg_catalog;
    create extension if not exists pg_net with schema extensions;
    perform cron.schedule('monitoramento-tique', '15 seconds', 'select privado.monitoramento_tique()');
    perform cron.schedule('monitoramento-limpeza', '17 6 * * *', 'select privado.monitoramento_limpar()');
  end if;
end
$$;
