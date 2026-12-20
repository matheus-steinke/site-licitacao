-- Envio ao Claude com contexto e com espera para juntar (20/12/2026, decisão do dono do projeto).
--
-- No PE 88/2026, quatro mensagens urgentes em cinco minutos viraram quatro sessões do Claude,
-- cada uma só com a sua mensagem: a que trazia a convocação e o prazo ficou numa sessão, e a
-- cobrança do pregoeiro, cinco minutos depois, em outra, sem o pedido original.
--
-- 1. Cada envio leva, além das mensagens novas, as mensagens urgentes da mesma licitação que já
--    tinham sido enviadas à tarefa nas últimas 24 horas (até 8). Continua não indo o chat.
-- 2. O site espera 45 segundos depois da primeira mensagem urgente antes de disparar, para as
--    mensagens em sequência irem na mesma sessão.

alter table public.claude_envios
  add column contexto bigint[] not null default '{}'
  check (coalesce(array_length(contexto, 1), 0) <= 8);
comment on column public.claude_envios.contexto is
  'Mensagens urgentes anteriores da mesma licitação, já enviadas antes, que foram junto como contexto.';

-- O agendador confere a cada 15 segundos se há alerta urgente esperando para virar envio.
create index chat_alertas_a_enviar_idx on public.chat_alertas (criado_em)
  where nivel = 'urgente' and envio_id is null and visto_em is null;

create or replace function privado.claude_espera_para_juntar()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '45 seconds' $$;
revoke all on function privado.claude_espera_para_juntar() from public, anon, authenticated;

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
  --    Espera para juntar: a licitação só vira envio quando o alerta mais antigo à espera já
  --    tem a idade de privado.claude_espera_para_juntar(); o que chegou nesse meio-tempo vai junto.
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
    having min(a.criado_em) <= now() - privado.claude_espera_para_juntar()
    order by min(a.id)
  loop
    select count(*) >= privado.claude_limite_por_hora() into v_cheio
    from public.claude_envios e
    where e.org_id = r.org_id and e.situacao <> 'limite' and e.criado_em > now() - interval '1 hour';

    insert into public.claude_envios (org_id, tipo, compra_id, mensagens, contexto, motivos, situacao, concluido_em, erro)
    values (
      r.org_id, 'alerta', r.compra_id, r.mensagens,
      -- Contexto: as mensagens urgentes desta licitação que já foram de fato enviadas à tarefa
      -- (em envio aceito), das últimas 24 horas, as 8 mais recentes. Nunca o resto do chat.
      coalesce((select array_agg(x.id order by x.id desc)
                from (select m3.id
                      from public.claude_envios e3
                      join public.chat_mensagens m3 on m3.id = any (e3.mensagens)
                      where e3.org_id = r.org_id and e3.compra_id = r.compra_id
                        and e3.tipo = 'alerta' and e3.situacao = 'enviado'
                        and m3.enviada_em > now() - interval '24 hours'
                        and m3.id <> all (r.mensagens)
                      group by m3.id
                      order by m3.id desc
                      limit 8) x), '{}'),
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
    returning e.id, e.org_id, e.tipo, e.compra_id, e.mensagens, e.contexto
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
    'contexto', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', cm.id, 'origem', cm.origem, 'enviada_em', cm.enviada_em, 'texto', cm.texto, 'item', cm.item,
        'tipo_remetente', cm.tipo_remetente, 'categoria', cm.categoria,
        'motivos', coalesce(a.motivos, '{}'), 'palavras', coalesce(a.palavras, '{}'),
        'prazo_tipo', a.prazo_tipo, 'prazo_em', a.prazo_em, 'prazo_trecho', a.prazo_trecho) order by cm.id)
      from public.chat_mensagens cm
      left join public.chat_alertas a on a.mensagem_id = cm.id and a.org_id = m.org_id
      where cm.id = any (m.contexto)), '[]'::jsonb),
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

revoke all on function public.claude_envios_pendentes(text, integer) from public, anon, authenticated;
grant execute on function public.claude_envios_pendentes(text, integer) to service_role;

-- O agendador também acorda o robô (só para os envios) enquanto há alerta urgente esperando.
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
  if not v_rodada
     and not exists (select 1 from public.claude_envios where situacao = 'pendente')
     -- Alerta urgente à espera de virar envio (a espera para juntar mensagens em sequência).
     and not exists (
       select 1
       from public.chat_alertas a
       join public.chat_mensagens m on m.id = a.mensagem_id
       join public.claude_tarefas t on t.org_id = a.org_id and t.ligado
       join privado.claude_chaves k on k.org_id = t.org_id
       where a.nivel = 'urgente' and a.envio_id is null and a.visto_em is null
         and a.criado_em > t.ligado_em
         and a.criado_em > now() - interval '30 minutes'
         and m.enviada_em > now() - interval '24 hours') then
    return;
  end if;
  perform privado.monitoramento_chamar_robo(not v_rodada);
end;
$$;
revoke all on function privado.monitoramento_tique(timestamptz) from public, anon, authenticated;
