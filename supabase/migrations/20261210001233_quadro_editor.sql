-- Etapa 12, parte 3: editor do quadro. O responsável pela empresa renomeia, reordena, cria e
-- apaga colunas e status, e define a próxima ação e o prazo padrão de cada status.
--
-- As tabelas continuam fechadas para escrita direta: tudo passa pelas funções abaixo, que
-- mantêm o que o quadro precisa para nunca deixar um cartão "sem etapa":
--   - sempre existe um (e só um) status inicial, e ele é "em andamento";
--   - sempre existe pelo menos um status de ganha e um de perdida (os botões "ganhamos" e
--     "perdemos" da licitação dependem deles);
--   - status com licitações só é apagado dizendo para qual status elas vão;
--   - coluna com status só é apagada dizendo qual coluna os recebe.

-- Quantas licitações há em cada status, para a tela avisar antes de apagar.
create view public.quadro_status_uso
with (security_invoker = true)
as
select o.org_id, o.quadro_status_id as status_id, count(*)::integer as cartoes
from public.oportunidades o
where o.quadro_status_id is not null
group by o.org_id, o.quadro_status_id;

comment on view public.quadro_status_uso is 'Quantas licitações estão em cada status do quadro.';

revoke all on table public.quadro_status_uso from public, anon, authenticated;
grant select on table public.quadro_status_uso to authenticated, service_role;

-- Confere que quem chama é o responsável pela empresa e segura a empresa até o fim da
-- transação, para duas edições do quadro não se atropelarem.
create or replace function privado.quadro_travar(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_org is null or not privado.eh_dono(p_org) then
    raise exception 'Só o responsável pela empresa pode alterar o quadro.' using errcode = '42501';
  end if;
  perform 1 from public.organizacoes where id = p_org for update;
end;
$$;

-- Nome sem espaços sobrando.
create or replace function privado.quadro_nome(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
$$;

-- ---------------------------------------------------------------------------
-- Colunas
-- ---------------------------------------------------------------------------
-- Cria (p_id nulo) ou renomeia uma coluna. A nova entra no fim.
create or replace function public.quadro_salvar_etapa(p_org uuid, p_id uuid, p_nome text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := privado.quadro_nome(p_nome);
  v_id uuid;
begin
  perform privado.quadro_travar(p_org);
  if char_length(v_nome) not between 1 and 40 then
    raise exception 'O nome da coluna precisa ter de 1 a 40 letras.';
  end if;
  if exists (
    select 1 from public.quadro_etapas e
    where e.org_id = p_org and lower(e.nome) = lower(v_nome) and e.id is distinct from p_id
  ) then
    raise exception 'Já existe uma coluna com esse nome.';
  end if;

  if p_id is null then
    if (select count(*) from public.quadro_etapas e where e.org_id = p_org) >= 20 then
      raise exception 'O quadro aceita até 20 colunas.';
    end if;
    insert into public.quadro_etapas (org_id, nome, ordem)
    values (p_org, v_nome, (select coalesce(max(e.ordem), 0) + 1 from public.quadro_etapas e where e.org_id = p_org))
    returning id into v_id;
    return v_id;
  end if;

  update public.quadro_etapas set nome = v_nome where id = p_id and org_id = p_org;
  if not found then
    raise exception 'Coluna não encontrada.' using errcode = 'P0002';
  end if;
  return p_id;
end;
$$;

-- Reordena as colunas: p_ids traz todas as colunas da empresa, na ordem nova.
create or replace function public.quadro_ordenar_etapas(p_org uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.quadro_travar(p_org);
  if coalesce(cardinality(p_ids), 0) <> (select count(*) from public.quadro_etapas e where e.org_id = p_org)
     or (select count(distinct x) from unnest(p_ids) as t(x)) <> cardinality(p_ids)
     or exists (
       select 1 from unnest(p_ids) as t(x)
       where not exists (select 1 from public.quadro_etapas e where e.id = t.x and e.org_id = p_org)
     ) then
    raise exception 'As colunas mudaram. Recarregue a página e tente de novo.';
  end if;
  update public.quadro_etapas e
  set ordem = t.posicao
  from unnest(p_ids) with ordinality as t(id, posicao)
  where e.id = t.id and e.org_id = p_org and e.ordem is distinct from t.posicao;
end;
$$;

-- Apaga uma coluna. Se ela tem status, eles vão para o fim da coluna p_destino.
create or replace function public.quadro_excluir_etapa(p_etapa uuid, p_destino uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
  v_base integer;
begin
  select e.org_id into v_org from public.quadro_etapas e where e.id = p_etapa;
  if not found or not privado.eh_membro(v_org) then
    raise exception 'Coluna não encontrada.' using errcode = 'P0002';
  end if;
  perform privado.quadro_travar(v_org);

  if exists (select 1 from public.quadro_status s where s.etapa_id = p_etapa) then
    if p_destino is null or p_destino = p_etapa
       or not exists (select 1 from public.quadro_etapas e where e.id = p_destino and e.org_id = v_org) then
      raise exception 'Esta coluna tem status: escolha a coluna que vai recebê-los.';
    end if;
    select coalesce(max(s.ordem), 0) into v_base from public.quadro_status s where s.etapa_id = p_destino;
    update public.quadro_status s
    set etapa_id = p_destino, ordem = v_base + t.posicao
    from (
      select s2.id, row_number() over (order by s2.ordem, s2.nome) as posicao
      from public.quadro_status s2 where s2.etapa_id = p_etapa
    ) t
    where s.id = t.id;
  end if;

  delete from public.quadro_etapas where id = p_etapa;
end;
$$;

-- ---------------------------------------------------------------------------
-- Status
-- ---------------------------------------------------------------------------
-- Cria (p_id nulo) ou altera um status: nome, coluna, resultado, se é o inicial, e a próxima
-- ação e o prazo padrão. Efeito sobre as licitações que já estão no status:
--   - mudou o resultado: a situação delas (aprovada, ganha, perdida) acompanha;
--   - mudou a ação padrão: as que ainda estavam com a ação padrão antiga recebem a nova;
--   - o prazo delas não muda (a regra nova vale para as próximas que entrarem).
create or replace function public.quadro_salvar_status(
  p_org uuid,
  p_id uuid,
  p_etapa uuid,
  p_nome text,
  p_resultado text,
  p_inicial boolean,
  p_acao_padrao text,
  p_prazo_tipo text,
  p_prazo_dias integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nome text := privado.quadro_nome(p_nome);
  v_acao text := nullif(privado.quadro_nome(p_acao_padrao), '');
  v_tipo text := nullif(btrim(coalesce(p_prazo_tipo, '')), '');
  v_dias integer := p_prazo_dias;
  v_inicial boolean := coalesce(p_inicial, false);
  v_situacao public.status_oportunidade;
  antigo public.quadro_status%rowtype;
  v_ordem integer;
  v_id uuid;
begin
  perform privado.quadro_travar(p_org);

  if not exists (select 1 from public.quadro_etapas e where e.id = p_etapa and e.org_id = p_org) then
    raise exception 'Coluna não encontrada.' using errcode = 'P0002';
  end if;
  if char_length(v_nome) not between 1 and 60 then
    raise exception 'O nome do status precisa ter de 1 a 60 letras.';
  end if;
  if exists (
    select 1 from public.quadro_status s
    where s.org_id = p_org and lower(s.nome) = lower(v_nome) and s.id is distinct from p_id
  ) then
    raise exception 'Já existe um status com esse nome.';
  end if;
  if p_resultado is null or p_resultado not in ('andamento', 'ganha', 'perdida', 'sem_resultado') then
    raise exception 'Resultado inválido.';
  end if;
  if v_inicial and p_resultado <> 'andamento' then
    raise exception 'O status inicial precisa ser "em andamento".';
  end if;
  if char_length(v_acao) > 200 then
    raise exception 'A próxima ação padrão aceita até 200 letras.';
  end if;
  if v_tipo is null then
    v_dias := null;
  elsif v_tipo not in ('dias', 'dias_uteis', 'uteis_antes_da_disputa', 'uteis_apos_a_disputa',
                       'ciclo_da_assinatura_da_ata', 'ciclo_da_renovacao_da_ata')
        or v_dias is null or v_dias not between 1 and 365 then
    raise exception 'Informe o prazo padrão em dias, de 1 a 365.';
  end if;

  if p_id is null then
    if (select count(*) from public.quadro_status s where s.org_id = p_org) >= 100 then
      raise exception 'O quadro aceita até 100 status.';
    end if;
    if v_inicial then
      update public.quadro_status set inicial = false where org_id = p_org and inicial;
    end if;
    insert into public.quadro_status (org_id, etapa_id, nome, ordem, resultado, inicial, acao_padrao, prazo_tipo, prazo_dias)
    values (
      p_org, p_etapa, v_nome,
      (select coalesce(max(s.ordem), 0) + 1 from public.quadro_status s where s.etapa_id = p_etapa),
      p_resultado, v_inicial, v_acao, v_tipo, v_dias)
    returning id into v_id;
    return v_id;
  end if;

  select * into antigo from public.quadro_status s where s.id = p_id and s.org_id = p_org for update;
  if not found then
    raise exception 'Status não encontrado.' using errcode = 'P0002';
  end if;
  if antigo.inicial and not v_inicial then
    raise exception 'Este é o status inicial, onde a licitação aprovada entra. Para trocar, marque outro status como inicial.';
  end if;
  if antigo.resultado in ('ganha', 'perdida') and p_resultado <> antigo.resultado
     and not exists (
       select 1 from public.quadro_status s
       where s.org_id = p_org and s.resultado = antigo.resultado and s.id <> p_id
     ) then
    raise exception 'O quadro precisa de pelo menos um status de licitação %.', antigo.resultado;
  end if;
  if p_resultado in ('ganha', 'perdida') and p_resultado <> antigo.resultado
     and exists (
       select 1 from public.oportunidades o
       join public.compras c on c.id = o.compra_id
       where o.quadro_status_id = p_id and (c.data_disputa is null or c.data_disputa > now())
     ) then
    raise exception 'Há licitações neste status que ainda não foram disputadas: elas não podem contar como % agora.', p_resultado;
  end if;

  if v_inicial and not antigo.inicial then
    update public.quadro_status set inicial = false where org_id = p_org and inicial;
  end if;
  if p_etapa <> antigo.etapa_id then
    select coalesce(max(s.ordem), 0) + 1 into v_ordem from public.quadro_status s where s.etapa_id = p_etapa;
  else
    v_ordem := antigo.ordem;
  end if;

  update public.quadro_status
  set etapa_id = p_etapa, nome = v_nome, ordem = v_ordem, resultado = p_resultado, inicial = v_inicial,
      acao_padrao = v_acao, prazo_tipo = v_tipo, prazo_dias = v_dias
  where id = p_id;

  if p_resultado <> antigo.resultado then
    v_situacao := (case p_resultado when 'ganha' then 'ganha' when 'perdida' then 'perdida' else 'aprovada' end)
      ::public.status_oportunidade;
    update public.oportunidades set status = v_situacao where quadro_status_id = p_id and status <> v_situacao;
  end if;
  if v_acao is distinct from antigo.acao_padrao then
    update public.oportunidades
    set proxima_acao = v_acao
    where quadro_status_id = p_id and proxima_acao is not distinct from antigo.acao_padrao;
  end if;
  return p_id;
end;
$$;

-- Reordena os status de uma coluna: p_ids traz todos os status dela, na ordem nova.
create or replace function public.quadro_ordenar_status(p_etapa uuid, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid;
begin
  select e.org_id into v_org from public.quadro_etapas e where e.id = p_etapa;
  if not found or not privado.eh_membro(v_org) then
    raise exception 'Coluna não encontrada.' using errcode = 'P0002';
  end if;
  perform privado.quadro_travar(v_org);
  if coalesce(cardinality(p_ids), 0) <> (select count(*) from public.quadro_status s where s.etapa_id = p_etapa)
     or (select count(distinct x) from unnest(p_ids) as t(x)) <> cardinality(p_ids)
     or exists (
       select 1 from unnest(p_ids) as t(x)
       where not exists (select 1 from public.quadro_status s where s.id = t.x and s.etapa_id = p_etapa)
     ) then
    raise exception 'Os status desta coluna mudaram. Recarregue a página e tente de novo.';
  end if;
  update public.quadro_status s
  set ordem = t.posicao
  from unnest(p_ids) with ordinality as t(id, posicao)
  where s.id = t.id and s.ordem is distinct from t.posicao;
end;
$$;

-- Apaga um status. Se há licitações nele, elas vão para p_destino, como se tivessem sido
-- movidas (recebem a ação e o prazo padrão do destino).
create or replace function public.quadro_excluir_status(p_status uuid, p_destino uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.quadro_status%rowtype;
  d public.quadro_status%rowtype;
begin
  select * into s from public.quadro_status qs where qs.id = p_status;
  if not found or not privado.eh_membro(s.org_id) then
    raise exception 'Status não encontrado.' using errcode = 'P0002';
  end if;
  perform privado.quadro_travar(s.org_id);

  if s.inicial then
    raise exception 'Este é o status inicial, onde a licitação aprovada entra. Marque outro status como inicial antes de apagar.';
  end if;
  if s.resultado in ('ganha', 'perdida')
     and not exists (
       select 1 from public.quadro_status qs
       where qs.org_id = s.org_id and qs.resultado = s.resultado and qs.id <> p_status
     ) then
    raise exception 'O quadro precisa de pelo menos um status de licitação %.', s.resultado;
  end if;

  if exists (select 1 from public.oportunidades o where o.quadro_status_id = p_status) then
    if p_destino is not null and p_destino <> p_status then
      select * into d from public.quadro_status qs where qs.id = p_destino and qs.org_id = s.org_id;
    end if;
    if d.id is null then
      raise exception 'Este status tem licitações: escolha o status que vai recebê-las.';
    end if;
    if d.resultado in ('ganha', 'perdida')
       and exists (
         select 1 from public.oportunidades o
         join public.compras c on c.id = o.compra_id
         where o.quadro_status_id = p_status and (c.data_disputa is null or c.data_disputa > now())
       ) then
      raise exception 'Há licitações neste status que ainda não foram disputadas: escolha um destino que não seja de licitação %.', d.resultado;
    end if;
    update public.oportunidades set quadro_status_id = p_destino where quadro_status_id = p_status;
  end if;

  delete from public.quadro_status where id = p_status;
end;
$$;

revoke all on function privado.quadro_travar(uuid) from public, anon, authenticated;
revoke all on function privado.quadro_nome(text) from public, anon, authenticated;
revoke all on function public.quadro_salvar_etapa(uuid, uuid, text) from public, anon;
revoke all on function public.quadro_ordenar_etapas(uuid, uuid[]) from public, anon;
revoke all on function public.quadro_excluir_etapa(uuid, uuid) from public, anon;
revoke all on function public.quadro_salvar_status(uuid, uuid, uuid, text, text, boolean, text, text, integer) from public, anon;
revoke all on function public.quadro_ordenar_status(uuid, uuid[]) from public, anon;
revoke all on function public.quadro_excluir_status(uuid, uuid) from public, anon;
grant execute on function public.quadro_salvar_etapa(uuid, uuid, text) to authenticated;
grant execute on function public.quadro_ordenar_etapas(uuid, uuid[]) to authenticated;
grant execute on function public.quadro_excluir_etapa(uuid, uuid) to authenticated;
grant execute on function public.quadro_salvar_status(uuid, uuid, uuid, text, text, boolean, text, text, integer) to authenticated;
grant execute on function public.quadro_ordenar_status(uuid, uuid[]) to authenticated;
grant execute on function public.quadro_excluir_status(uuid, uuid) to authenticated;
