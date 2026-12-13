-- Etapa 11.3: o alerta urgente dispara a tarefa agendada do Claude da empresa
-- (docs/MONITORAMENTO.md, seção "Disparo da tarefa do Claude").
--
-- Cada empresa guarda o endereço e a chave de disparo da própria tarefa. Quando o robô grava um
-- alerta urgente, ele chama esse endereço com a mensagem do chat, e o Claude começa a preparar a
-- resposta. Cada chamada fica registrada em claude_envios (hora, licitação, mensagens e motivo),
-- como pede a cláusula 3.1.5 do contrato do Integra Compras.

-- Endereço do site, para o texto enviado levar o link do chat.
alter table public.monitoramento_config
  add column url_do_site text check (url_do_site is null or url_do_site ~ '^https://[a-z0-9.-]+$');

-- ---------------------------------------------------------------------------
-- A tarefa da empresa
-- ---------------------------------------------------------------------------
create table public.claude_tarefas (
  org_id uuid primary key references public.organizacoes (id) on delete cascade,
  -- Só o endereço de disparo de uma tarefa agendada do Claude: o robô não chama outro lugar.
  endereco text not null
    check (endereco ~ '^https://api\.anthropic\.com/v1/claude_code/routines/[A-Za-z0-9_-]{8,100}/fire$'),
  ligado boolean not null default true,
  -- Só alerta criado depois de ligar é enviado.
  ligado_em timestamptz not null default now(),
  chave_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users (id) on delete set null
);
comment on table public.claude_tarefas is
  'Tarefa agendada do Claude de cada empresa, disparada pelos alertas urgentes do chat. A chave fica em privado.claude_chaves.';
create index claude_tarefas_atualizado_por_idx on public.claude_tarefas (atualizado_por) where atualizado_por is not null;

alter table public.claude_tarefas enable row level security;
create policy "membro lê a tarefa do Claude da empresa" on public.claude_tarefas
  for select to authenticated using (privado.eh_membro(org_id));
-- O cliente só lê; quem grava é o dono, pelas funções claude_tarefa_*.
revoke all on table public.claude_tarefas from public, anon, authenticated;
grant select on table public.claude_tarefas to authenticated;
grant all on table public.claude_tarefas to service_role;

-- A chave de disparo. Fica fora do schema exposto pela API: ninguém lê, nem o dono. Só as
-- funções deste arquivo entregam a chave, e só para o robô.
create table privado.claude_chaves (
  org_id uuid primary key references public.claude_tarefas (org_id) on delete cascade,
  chave text not null check (char_length(chave) between 20 and 500 and chave !~ '\s')
);
alter table privado.claude_chaves enable row level security;
revoke all on table privado.claude_chaves from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Registro dos envios
-- ---------------------------------------------------------------------------
create table public.claude_envios (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  -- 'alerta' = mensagem urgente do chat; 'teste' = botão "Enviar teste" (não leva mensagem).
  tipo text not null check (tipo in ('alerta', 'teste')),
  compra_id uuid references public.compras (id) on delete set null,
  -- O que foi enviado e por quê: as mensagens do chat e os motivos dos alertas.
  mensagens bigint[] not null default '{}' check (coalesce(array_length(mensagens, 1), 0) <= 5),
  motivos text[] not null default '{}' check (coalesce(array_length(motivos, 1), 0) <= 12),
  -- 'limite' = não enviado porque a empresa passou do máximo de disparos por hora.
  situacao text not null default 'pendente' check (situacao in ('pendente', 'enviado', 'falhou', 'limite')),
  tentativas smallint not null default 0,
  criado_em timestamptz not null default now(),
  tentado_em timestamptz,
  concluido_em timestamptz,
  -- Sessão que o Claude abriu para este envio.
  sessao_url text check (sessao_url is null or sessao_url ~ '^https://claude\.ai/[A-Za-z0-9/_-]{1,200}$'),
  erro text check (erro is null or char_length(erro) <= 300),
  pedido_por uuid references auth.users (id) on delete set null,
  -- O teste não leva licitação nem mensagem.
  check (tipo = 'alerta' or (compra_id is null and mensagens = '{}'))
);
comment on table public.claude_envios is
  'Registro de cada disparo da tarefa do Claude: quando, qual licitação, quais mensagens, por quê e o resultado.';
create index claude_envios_org_idx on public.claude_envios (org_id, id desc);
create index claude_envios_pendentes_idx on public.claude_envios (id) where situacao = 'pendente';
create index claude_envios_compra_idx on public.claude_envios (compra_id) where compra_id is not null;
create index claude_envios_pedido_por_idx on public.claude_envios (pedido_por) where pedido_por is not null;

alter table public.claude_envios enable row level security;
create policy "membro lê os envios ao Claude da empresa" on public.claude_envios
  for select to authenticated using (privado.eh_membro(org_id));
revoke all on table public.claude_envios from public, anon, authenticated;
grant select on table public.claude_envios to authenticated;
grant all on table public.claude_envios to service_role;

-- O alerta aponta para o envio que o levou.
alter table public.chat_alertas
  add column envio_id bigint references public.claude_envios (id) on delete set null;
create index chat_alertas_envio_idx on public.chat_alertas (envio_id) where envio_id is not null;

-- A lista da tela ganha a situação do envio (as colunas novas vão no fim).
create or replace view public.chat_alertas_lista
with (security_invoker = true)
as
select
  a.id, a.org_id, a.compra_id, a.mensagem_id, a.nivel, a.motivos, a.palavras,
  a.prazo_tipo, a.prazo_em, a.prazo_trecho, a.criado_em, a.visto_em,
  m.origem, m.enviada_em, m.texto, m.item, m.tipo_remetente, m.categoria,
  o.id as oportunidade_id,
  c.modalidade_nome, c.numero_compra, c.ano, c.uf, c.municipio,
  g.razao_social as orgao_razao_social,
  e.situacao as envio_situacao, coalesce(e.concluido_em, e.criado_em) as envio_em,
  e.sessao_url as envio_sessao_url, e.erro as envio_erro
from public.chat_alertas a
join public.chat_mensagens m on m.id = a.mensagem_id
join public.oportunidades o on o.org_id = a.org_id and o.compra_id = a.compra_id
join public.compras c on c.id = a.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj
left join public.claude_envios e on e.id = a.envio_id;

-- ---------------------------------------------------------------------------
-- O dono configura a tarefa
-- ---------------------------------------------------------------------------
create or replace function privado.org_do_dono()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.org_id from public.membros m where m.user_id = (select auth.uid()) and m.papel = 'dono';
$$;
revoke all on function privado.org_do_dono() from public, anon;
grant execute on function privado.org_do_dono() to authenticated, service_role;

-- Guarda o endereço e, se vier, a chave. Sem chave nova, vale a que já está guardada; mas ao
-- trocar o endereço a chave tem de vir junto, porque cada tarefa tem a sua.
create or replace function public.claude_tarefa_salvar(p_endereco text, p_chave text default null, p_ligado boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := privado.org_do_dono();
  v_endereco text := btrim(coalesce(p_endereco, ''));
  v_chave text := nullif(btrim(coalesce(p_chave, '')), '');
  v_atual text;
begin
  if v_org is null then
    raise exception 'Só o responsável pela empresa configura a tarefa do Claude.' using errcode = '42501';
  end if;
  if v_endereco !~ '^https://api\.anthropic\.com/v1/claude_code/routines/[A-Za-z0-9_-]{8,100}/fire$' then
    raise exception 'Endereço inválido: copie o endereço de disparo que aparece na tela da tarefa no Claude.';
  end if;
  if v_chave is not null and (char_length(v_chave) not between 20 and 500 or v_chave ~ '\s') then
    raise exception 'Chave inválida: copie a chave inteira, sem espaços.';
  end if;
  select t.endereco into v_atual from public.claude_tarefas t where t.org_id = v_org;
  if v_chave is null and (v_atual is null or v_atual <> v_endereco
      or not exists (select 1 from privado.claude_chaves k where k.org_id = v_org)) then
    raise exception 'Informe a chave de disparo desta tarefa.';
  end if;

  insert into public.claude_tarefas as t (org_id, endereco, ligado, atualizado_por)
  values (v_org, v_endereco, coalesce(p_ligado, true), (select auth.uid()))
  on conflict (org_id) do update
  set endereco = excluded.endereco,
      ligado = excluded.ligado,
      ligado_em = case when excluded.ligado and not t.ligado then now() else t.ligado_em end,
      atualizado_em = now(),
      atualizado_por = excluded.atualizado_por;

  if v_chave is not null then
    insert into privado.claude_chaves as k (org_id, chave) values (v_org, v_chave)
    on conflict (org_id) do update set chave = excluded.chave;
    update public.claude_tarefas set chave_em = now() where org_id = v_org;
  end if;
end;
$$;

-- Apaga a tarefa e a chave. O registro dos envios fica.
create or replace function public.claude_tarefa_remover()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := privado.org_do_dono();
begin
  if v_org is null then
    raise exception 'Só o responsável pela empresa configura a tarefa do Claude.' using errcode = '42501';
  end if;
  delete from public.claude_tarefas where org_id = v_org;
end;
$$;

-- Chama a Edge Function do robô. p_so_envios: só cuidar dos envios ao Claude, sem consultar o
-- chat de nenhuma licitação.
create or replace function privado.monitoramento_chamar_robo(p_so_envios boolean default false)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_passe text;
begin
  select url_do_robo into v_url from public.monitoramento_config where id;
  if v_url is null then
    return false;
  end if;
  select passe into v_passe from privado.monitoramento_passe where id;
  perform net.http_post(
    url := v_url,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-passe', v_passe)
      || case when p_so_envios then jsonb_build_object('x-so', 'envios') else '{}'::jsonb end,
    timeout_milliseconds := 25000);
  return true;
end;
$$;
revoke all on function privado.monitoramento_chamar_robo(boolean) from public, anon, authenticated;

-- Máximo de disparos por empresa em uma hora (o Claude aceita 30 por tarefa).
create or replace function privado.claude_limite_por_hora()
returns integer
language sql
immutable
set search_path = ''
as $$ select 20 $$;
revoke all on function privado.claude_limite_por_hora() from public, anon, authenticated;

-- O dono pede um disparo de teste: não leva mensagem de nenhum pregão. Devolve o número do envio.
create or replace function public.claude_teste_pedir()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := privado.org_do_dono();
  v_id bigint;
begin
  if v_org is null then
    raise exception 'Só o responsável pela empresa envia o teste.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.claude_tarefas t join privado.claude_chaves k on k.org_id = t.org_id where t.org_id = v_org) then
    raise exception 'Salve o endereço e a chave da tarefa antes de testar.';
  end if;
  if exists (select 1 from public.claude_envios e
             where e.org_id = v_org and e.tipo = 'teste' and e.criado_em > now() - interval '30 seconds') then
    raise exception 'Aguarde meio minuto entre um teste e outro.';
  end if;
  if (select count(*) from public.claude_envios e
      where e.org_id = v_org and e.situacao <> 'limite' and e.criado_em > now() - interval '1 hour')
     >= privado.claude_limite_por_hora() then
    raise exception 'Limite de disparos por hora atingido. Tente de novo mais tarde.';
  end if;
  insert into public.claude_envios (org_id, tipo, pedido_por)
  values (v_org, 'teste', (select auth.uid()))
  returning id into v_id;
  -- Não espera o agendador: chama o robô agora.
  perform privado.monitoramento_chamar_robo(true);
  return v_id;
end;
$$;

revoke all on function public.claude_tarefa_salvar(text, text, boolean) from public, anon;
revoke all on function public.claude_tarefa_remover() from public, anon;
revoke all on function public.claude_teste_pedir() from public, anon;
grant execute on function public.claude_tarefa_salvar(text, text, boolean) to authenticated;
grant execute on function public.claude_tarefa_remover() to authenticated;
grant execute on function public.claude_teste_pedir() to authenticated;

-- ---------------------------------------------------------------------------
-- O robô: o que enviar e o resultado
-- ---------------------------------------------------------------------------
-- Transforma os alertas urgentes novos em envios (um por empresa e licitação), encerra o que não
-- dá mais para enviar e devolve o que disparar agora, com o endereço e a chave de cada tarefa.
-- Confere o passe do agendador, porque a Edge Function pode ser chamada de fora.
--   {"ok": true, "site": "...", "envios": [{"id", "tipo", "endereco", "chave", "empresa",
--     "oportunidade_id", "licitacao": {...}, "mensagens": [...], "outras": 0}]}
--   {"ok": false, "motivo": "passe"}
create or replace function public.claude_envios_pendentes(p_passe text, p_maximo integer default 10)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  v_id bigint;
  v_cheio boolean;
  v_lista jsonb;
begin
  if p_passe is null or not exists (select 1 from privado.monitoramento_passe where passe = p_passe) then
    return jsonb_build_object('ok', false, 'motivo', 'passe');
  end if;
  -- Uma chamada de cada vez: duas ao mesmo tempo criariam o mesmo envio.
  perform pg_advisory_xact_lock(hashtext('claude_envios'));

  -- 1. Alertas urgentes novos. Só o que a empresa ainda não viu, criado depois de ligar o envio,
  --    de mensagem das últimas 24 horas (a primeira leitura de um chat antigo não dispara nada).
  for r in
    select a.org_id, a.compra_id,
           array_agg(a.id) as alertas,
           (array_agg(a.mensagem_id order by a.mensagem_id desc))[1:5] as mensagens
    from public.chat_alertas a
    join public.chat_mensagens m on m.id = a.mensagem_id
    join public.claude_tarefas t on t.org_id = a.org_id and t.ligado
    join privado.claude_chaves k on k.org_id = t.org_id
    where a.nivel = 'urgente' and a.envio_id is null and a.visto_em is null
      and a.criado_em > t.ligado_em
      and a.criado_em > now() - interval '30 minutes'
      and m.enviada_em > now() - interval '24 hours'
    group by a.org_id, a.compra_id
    order by min(a.id)
  loop
    select count(*) >= privado.claude_limite_por_hora() into v_cheio
    from public.claude_envios e
    where e.org_id = r.org_id and e.situacao <> 'limite' and e.criado_em > now() - interval '1 hour';

    insert into public.claude_envios (org_id, tipo, compra_id, mensagens, motivos, situacao, concluido_em, erro)
    values (
      r.org_id, 'alerta', r.compra_id, r.mensagens,
      coalesce((select (array_agg(distinct x.motivo))[1:12]
                from public.chat_alertas a2 cross join lateral unnest(a2.motivos) as x(motivo)
                where a2.org_id = r.org_id and a2.mensagem_id = any (r.mensagens)), '{}'),
      case when v_cheio then 'limite' else 'pendente' end,
      case when v_cheio then now() end,
      case when v_cheio then format('Limite de %s disparos por hora.', privado.claude_limite_por_hora()) end)
    returning id into v_id;
    update public.chat_alertas set envio_id = v_id where id = any (r.alertas);
  end loop;

  -- 2. O que não dá mais para enviar.
  update public.claude_envios e
  set situacao = 'falhou', concluido_em = now(), erro = 'A tarefa do Claude não está mais configurada.'
  where e.situacao = 'pendente'
    and not exists (select 1 from public.claude_tarefas t join privado.claude_chaves k on k.org_id = t.org_id
                    where t.org_id = e.org_id);
  update public.claude_envios e
  set situacao = 'falhou', concluido_em = now(), erro = 'O envio ao Claude foi desligado.'
  where e.situacao = 'pendente' and e.tipo = 'alerta'
    and exists (select 1 from public.claude_tarefas t where t.org_id = e.org_id and not t.ligado);
  update public.claude_envios e
  set situacao = 'falhou', concluido_em = now(),
      erro = coalesce(e.erro, 'Não foi possível enviar.')
  where e.situacao = 'pendente'
    and (e.criado_em < now() - interval '30 minutes'
         or (e.tentativas >= 3 and e.tentado_em < now() - interval '45 seconds'));

  -- 3. O que disparar agora. Quem foi escolhido há menos de 45 segundos está em andamento.
  with escolhidos as (
    select e.id
    from public.claude_envios e
    where e.situacao = 'pendente' and e.tentativas < 3
      and (e.tentado_em is null or e.tentado_em < now() - interval '45 seconds')
    order by e.id
    limit least(greatest(coalesce(p_maximo, 10), 1), 30)
    for update skip locked
  ), marcados as (
    update public.claude_envios e
    set tentativas = e.tentativas + 1, tentado_em = now()
    from escolhidos x
    where e.id = x.id
    returning e.id, e.org_id, e.tipo, e.compra_id, e.mensagens
  )
  select jsonb_agg(jsonb_build_object(
    'id', m.id,
    'tipo', m.tipo,
    'endereco', t.endereco,
    'chave', k.chave,
    'empresa', g.razao_social,
    'oportunidade_id', (select o.id from public.oportunidades o where o.org_id = m.org_id and o.compra_id = m.compra_id),
    'licitacao', (
      select jsonb_build_object(
        'modalidade_nome', c.modalidade_nome, 'numero_compra', c.numero_compra, 'ano', c.ano,
        'orgao', og.razao_social, 'unidade_codigo', c.unidade_codigo, 'unidade_nome', c.unidade_nome,
        'municipio', c.municipio, 'uf', c.uf, 'link', c.link_sistema_origem)
      from public.compras c
      left join public.orgaos og on og.cnpj = c.orgao_cnpj
      where c.id = m.compra_id),
    'mensagens', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cm.id, 'origem', cm.origem, 'enviada_em', cm.enviada_em, 'texto', cm.texto, 'item', cm.item,
        'tipo_remetente', cm.tipo_remetente, 'categoria', cm.categoria,
        'motivos', coalesce(a.motivos, '{}'), 'palavras', coalesce(a.palavras, '{}'),
        'prazo_tipo', a.prazo_tipo, 'prazo_em', a.prazo_em, 'prazo_trecho', a.prazo_trecho) order by cm.id)
      from public.chat_mensagens cm
      left join public.chat_alertas a on a.mensagem_id = cm.id and a.org_id = m.org_id
      where cm.id = any (m.mensagens)), '[]'::jsonb),
    'outras', greatest((select count(*) from public.chat_alertas a where a.envio_id = m.id) - cardinality(m.mensagens), 0)
  ) order by m.id)
  into v_lista
  from marcados m
  join public.claude_tarefas t on t.org_id = m.org_id
  join privado.claude_chaves k on k.org_id = m.org_id
  join public.organizacoes g on g.id = m.org_id;

  return jsonb_build_object(
    'ok', true,
    'site', (select url_do_site from public.monitoramento_config where id),
    'envios', coalesce(v_lista, '[]'::jsonb));
end;
$$;

-- Recebe [{"id", "ok": true, "sessao_url"} | {"id", "ok": false, "erro", "definitivo"}].
-- Falha que não é definitiva volta para a fila até a terceira tentativa.
create or replace function public.claude_envios_gravar(p_resultados jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer := 0;
begin
  if p_resultados is null or jsonb_typeof(p_resultados) <> 'array' then
    raise exception 'Resultado inválido.';
  end if;
  update public.claude_envios e
  set situacao = case
        when r.ok is true then 'enviado'
        when r.definitivo is true or e.tentativas >= 3 then 'falhou'
        else 'pendente' end,
      concluido_em = case when r.ok is true or r.definitivo is true or e.tentativas >= 3 then now() end,
      sessao_url = case when r.ok is true and r.sessao_url ~ '^https://claude\.ai/[A-Za-z0-9/_-]{1,200}$' then r.sessao_url end,
      erro = case when r.ok is true then null else left(coalesce(nullif(btrim(r.erro), ''), 'Não foi possível enviar.'), 300) end
  from jsonb_to_recordset(p_resultados) as r(id bigint, ok boolean, sessao_url text, erro text, definitivo boolean)
  where e.id = r.id and e.situacao = 'pendente';
  get diagnostics v_n = row_count;
  return jsonb_build_object('gravados', v_n);
end;
$$;

revoke all on function public.claude_envios_pendentes(text, integer) from public, anon, authenticated;
revoke all on function public.claude_envios_gravar(jsonb) from public, anon, authenticated;
grant execute on function public.claude_envios_pendentes(text, integer) to service_role;
grant execute on function public.claude_envios_gravar(jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- O agendador também acorda o robô quando há envio esperando
-- ---------------------------------------------------------------------------
-- Com rodada a fazer (robô ligado, na hora, licitação a conferir), chama o robô inteiro, que
-- cuida também dos envios. Sem rodada, mas com envio esperando (um teste, ou um alerta que
-- falhou na primeira tentativa), chama só para os envios: nenhuma licitação é consultada.
create or replace function privado.monitoramento_tique(p_agora timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligado boolean;
  v_url text;
  v_rodada boolean;
begin
  select ligado, url_do_robo into v_ligado, v_url from public.monitoramento_config where id;
  if v_url is null then
    return;
  end if;
  v_rodada := coalesce(v_ligado, false)
    and privado.monitoramento_e_hora(p_agora)
    and exists (select 1 from public.monitoramento_situacao where ativo);
  if not v_rodada and not exists (select 1 from public.claude_envios where situacao = 'pendente') then
    return;
  end if;
  perform privado.monitoramento_chamar_robo(not v_rodada);
end;
$$;
revoke all on function privado.monitoramento_tique(timestamptz) from public, anon, authenticated;
