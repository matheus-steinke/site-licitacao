-- Etapa 12: quadro (Kanban) das licitações aprovadas, para acompanhar o que vem depois da
-- decisão de participar: proposta, seleção, amostra, habilitação, ata, recurso.
--
-- Cada empresa tem as suas colunas ("etapas") e, dentro delas, os status. Toda oportunidade
-- aprovada (ou ganha, ou perdida) é um cartão e está sempre em um status, e todo status está
-- sempre em uma coluna: não existe cartão "sem etapa". A garantia é do banco:
--   - status sem coluna é recusado (NOT NULL + chave estrangeira);
--   - coluna com status e status com cartões não podem ser apagados;
--   - oportunidade aprovada sem status é recusada (CHECK), e um gatilho já a coloca no
--     status inicial antes disso.

-- ---------------------------------------------------------------------------
-- Colunas e status
-- ---------------------------------------------------------------------------
create table public.quadro_etapas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 40),
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, nome)
);
comment on table public.quadro_etapas is 'Colunas do quadro de licitações de cada empresa.';

create table public.quadro_status (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  etapa_id uuid not null,
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  ordem integer not null default 0,
  -- O que o status diz sobre o resultado: define a situação da oportunidade e o Dashboard.
  resultado text not null default 'andamento'
    check (resultado in ('andamento', 'ganha', 'perdida', 'sem_resultado')),
  -- Status em que a licitação entra quando é aprovada. Um por empresa.
  inicial boolean not null default false,
  acao_padrao text check (acao_padrao is null or char_length(btrim(acao_padrao)) between 1 and 200),
  prazo_tipo text check (prazo_tipo in (
    'dias', 'dias_uteis', 'uteis_antes_da_disputa', 'uteis_apos_a_disputa',
    'ciclo_da_assinatura_da_ata', 'ciclo_da_renovacao_da_ata')),
  prazo_dias integer check (prazo_dias between 1 and 365),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, org_id),
  unique (org_id, nome),
  -- A coluna tem de ser da mesma empresa. Sem "on delete": coluna com status não é apagada.
  foreign key (etapa_id, org_id) references public.quadro_etapas (id, org_id),
  constraint quadro_status_prazo_completo check ((prazo_tipo is null) = (prazo_dias is null)),
  constraint quadro_status_inicial_em_andamento check (not inicial or resultado = 'andamento')
);
comment on table public.quadro_status is
  'Status do quadro. Cada um pertence a uma coluna e pode ter uma próxima ação e um prazo padrão.';
comment on column public.quadro_status.resultado is
  'andamento, ganha, perdida ou sem_resultado (não participou, cancelada, só consulta): este último não entra no Dashboard.';
comment on column public.quadro_status.prazo_tipo is
  'dias e dias_uteis contam de hoje; uteis_antes/apos_da_disputa contam da data da disputa; ciclo_da_*_da_ata repete a cada N dias a partir da data da ata.';

create unique index quadro_status_um_inicial_por_empresa on public.quadro_status (org_id) where inicial;
create index quadro_status_etapa_idx on public.quadro_status (etapa_id);

create trigger quadro_etapas_atualizado_em
  before update on public.quadro_etapas
  for each row execute function privado.tocar_atualizado_em();
create trigger quadro_status_atualizado_em
  before update on public.quadro_status
  for each row execute function privado.tocar_atualizado_em();

alter table public.quadro_etapas enable row level security;
alter table public.quadro_status enable row level security;
create policy "membro lê as colunas do quadro" on public.quadro_etapas
  for select to authenticated using (privado.eh_membro(org_id));
create policy "membro lê os status do quadro" on public.quadro_status
  for select to authenticated using (privado.eh_membro(org_id));

-- O cliente só lê: mover é pela função quadro_mover; editar colunas vem na parte 3.
revoke all on table public.quadro_etapas, public.quadro_status from anon, authenticated;
grant select on table public.quadro_etapas, public.quadro_status to authenticated;
grant all on table public.quadro_etapas, public.quadro_status to service_role;

-- ---------------------------------------------------------------------------
-- O cartão: campos novos na oportunidade
-- ---------------------------------------------------------------------------
alter table public.oportunidades
  add column quadro_status_id uuid,
  add column proxima_acao text check (proxima_acao is null or char_length(proxima_acao) <= 500),
  add column prazo_acao date,
  add column responsavel_id uuid,
  add column valor_ganho numeric(18, 2) check (valor_ganho is null or valor_ganho >= 0),
  add column ata_assinatura date,
  add column ata_renovacao date,
  add column ata_vigencia date,
  add column observacoes text check (observacoes is null or char_length(observacoes) <= 4000),
  -- Sem "on delete": status com cartões não é apagado.
  add constraint oportunidades_quadro_status_fkey
    foreign key (quadro_status_id, org_id) references public.quadro_status (id, org_id),
  -- Quem sai da empresa deixa os cartões sem responsável.
  add constraint oportunidades_responsavel_fkey
    foreign key (org_id, responsavel_id) references public.membros (org_id, user_id)
    on delete set null (responsavel_id);
comment on column public.oportunidades.quadro_status_id is
  'Status no quadro. Obrigatório para aprovada, ganha e perdida; nulo para nova e descartada.';
comment on column public.oportunidades.prazo_acao is 'Prazo da próxima ação (dia, no horário de Brasília).';

create index oportunidades_quadro_status_idx on public.oportunidades (quadro_status_id)
  where quadro_status_id is not null;
create index oportunidades_responsavel_idx on public.oportunidades (org_id, responsavel_id)
  where responsavel_id is not null;

-- ---------------------------------------------------------------------------
-- Prazo padrão
-- ---------------------------------------------------------------------------
-- Soma (ou subtrai) dias úteis: pula sábado e domingo. Feriados não entram.
create or replace function privado.quadro_dias_uteis(p_base date, p_dias integer)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_dia date := p_base;
  v_passo integer := sign(p_dias);
  v_falta integer := abs(p_dias);
begin
  if p_base is null or p_dias is null then
    return null;
  end if;
  while v_falta > 0 loop
    v_dia := v_dia + v_passo;
    if extract(isodow from v_dia) < 6 then
      v_falta := v_falta - 1;
    end if;
  end loop;
  return v_dia;
end;
$$;

create or replace function privado.quadro_prazo(
  p_tipo text,
  p_dias integer,
  p_hoje date,
  p_disputa date,
  p_ata_assinatura date,
  p_ata_renovacao date
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_base date;
begin
  if p_tipo is null or p_dias is null then
    return null;
  end if;
  case p_tipo
    when 'dias' then return p_hoje + p_dias;
    when 'dias_uteis' then return privado.quadro_dias_uteis(p_hoje, p_dias);
    when 'uteis_antes_da_disputa' then return privado.quadro_dias_uteis(p_disputa, -p_dias);
    when 'uteis_apos_a_disputa' then return privado.quadro_dias_uteis(p_disputa, p_dias);
    when 'ciclo_da_assinatura_da_ata', 'ciclo_da_renovacao_da_ata' then
      v_base := case p_tipo when 'ciclo_da_assinatura_da_ata' then p_ata_assinatura else p_ata_renovacao end;
      if v_base is null then
        return null;
      end if;
      -- Primeira data do ciclo (base + N, base + 2N, ...) que não ficou para trás.
      return v_base + p_dias * greatest(1, ceil((p_hoje - v_base)::numeric / p_dias)::integer);
    else return null;
  end case;
end;
$$;

-- ---------------------------------------------------------------------------
-- Quadro padrão de cada empresa
-- ---------------------------------------------------------------------------
create or replace function privado.quadro_criar_padrao(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.quadro_etapas where org_id = p_org) then
    return;
  end if;

  insert into public.quadro_etapas (org_id, nome, ordem)
  select p_org, e.nome, e.ordem
  from (values
    ('A disputar', 1), ('Seleção', 2), ('Amostra', 3), ('Ganha, sem ATA', 4),
    ('Com ATA', 5), ('Encerrada', 6), ('Suspenso/Revogado', 7), ('Recurso', 8)
  ) as e(nome, ordem);

  insert into public.quadro_status (org_id, etapa_id, nome, ordem, resultado, inicial, acao_padrao, prazo_tipo, prazo_dias)
  select p_org, e.id, s.nome, s.ordem, s.resultado, s.inicial, s.acao, s.prazo_tipo, s.prazo_dias
  from (values
    ('A disputar', 'Agendada', 1, 'andamento', true, 'Subir proposta na plataforma', 'uteis_antes_da_disputa', 1),
    ('A disputar', 'Proposta Enviada', 2, 'andamento', false, 'Registrar o resultado da disputa', 'uteis_apos_a_disputa', 1),
    ('A disputar', 'Pedido de Esclarecimento', 3, 'andamento', false, 'Acompanhar resposta', 'dias_uteis', 3),
    ('A disputar', 'Pedido de impugnação', 4, 'andamento', false, 'Acompanhar resposta', 'dias_uteis', 3),
    ('Seleção', 'Seleção de Fornecedores', 1, 'andamento', false, 'Acompanhar', null, null),
    ('Seleção', 'Aguardando Julgamento', 2, 'andamento', false, 'Acompanhar', 'dias', 10),
    ('Seleção', '2º, 3º, 4º... lugar na disputa', 3, 'andamento', false, 'Acompanhar', 'dias', 20),
    ('Seleção', 'Em diligência', 4, 'andamento', false, 'Diligência respondida', 'dias_uteis', 3),
    ('Amostra', 'Amostra Solicitada', 1, 'andamento', false, 'Enviar amostras', 'dias_uteis', 1),
    ('Amostra', 'Amostra enviada', 2, 'andamento', false, 'Enviar amostras', 'dias_uteis', 1),
    ('Ganha, sem ATA', 'Habilitação', 1, 'andamento', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Aceita e Habilitada', 2, 'ganha', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Homologada', 3, 'ganha', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Adjudicada', 4, 'ganha', false, 'Cobrar ATA', 'dias', 10),
    ('Com ATA', 'ATA vigente', 1, 'ganha', false, 'Analisar consumo da ATA', 'ciclo_da_assinatura_da_ata', 45),
    ('Com ATA', 'Renovando ATA', 2, 'ganha', false, 'Acompanhar e-mail', 'dias', 15),
    ('Com ATA', 'ATA Renovada', 3, 'ganha', false, 'Analisar consumo da ATA', 'ciclo_da_renovacao_da_ata', 45),
    ('Encerrada', 'Perdido', 1, 'perdida', false, null, null, null),
    ('Encerrada', 'Não participado', 2, 'sem_resultado', false, null, null, null),
    ('Encerrada', 'Apenas consulta', 3, 'sem_resultado', false, null, null, null),
    ('Encerrada', 'ATA vencida', 4, 'ganha', false, null, null, null),
    ('Encerrada', 'Via Distribuidor', 5, 'sem_resultado', false, null, null, null),
    ('Suspenso/Revogado', 'Suspenso', 1, 'andamento', false, null, null, null),
    ('Suspenso/Revogado', 'Revogado após disputa', 2, 'sem_resultado', false, null, null, null),
    ('Suspenso/Revogado', 'Cancelado', 3, 'sem_resultado', false, null, null, null),
    ('Recurso', 'Elaborar Recurso', 1, 'andamento', false, null, null, null),
    ('Recurso', 'Aguardando Decisão', 2, 'andamento', false, 'Ver decisão do pregoeiro', 'dias', 10)
  ) as s(etapa, nome, ordem, resultado, inicial, acao, prazo_tipo, prazo_dias)
  join public.quadro_etapas e on e.org_id = p_org and e.nome = s.etapa;
end;
$$;

create or replace function privado.organizacao_ganha_quadro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.quadro_criar_padrao(new.id);
  return null;
end;
$$;

create trigger organizacoes_quadro_padrao
  after insert on public.organizacoes
  for each row execute function privado.organizacao_ganha_quadro();

-- ---------------------------------------------------------------------------
-- Situação e status sempre coerentes
-- ---------------------------------------------------------------------------
-- A situação da oportunidade (aprovada, ganha, perdida) e o status do quadro andam juntos:
--   - mudou o status do quadro: a situação acompanha o "resultado" do status;
--   - mudou a situação (aprovar, marcar como ganha ou perdida): o cartão vai para o status
--     inicial, ou para o primeiro status de ganha ou de perdida;
--   - voltou para nova ou foi descartada: sai do quadro.
-- Ao trocar de status, a próxima ação e o prazo padrão são aplicados, a não ser que o mesmo
-- comando já esteja gravando esses campos.
create or replace function privado.oportunidade_no_quadro()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.quadro_status%rowtype;
  v_disputa timestamptz;
begin
  if new.status in ('nova', 'descartada') then
    new.quadro_status_id := null;
    new.proxima_acao := null;
    new.prazo_acao := null;
    return new;
  end if;

  if new.quadro_status_id is not null
     and (tg_op = 'INSERT' or new.quadro_status_id is distinct from old.quadro_status_id) then
    select * into s from public.quadro_status where id = new.quadro_status_id and org_id = new.org_id;
    if not found then
      raise exception 'Status do quadro não encontrado.' using errcode = 'P0002';
    end if;
    new.status := (case s.resultado when 'ganha' then 'ganha' when 'perdida' then 'perdida' else 'aprovada' end)
      ::public.status_oportunidade;
  else
    if new.quadro_status_id is not null then
      select * into s from public.quadro_status where id = new.quadro_status_id;
      if found
         and (case s.resultado when 'ganha' then 'ganha' when 'perdida' then 'perdida' else 'aprovada' end) = new.status::text then
        return new;
      end if;
    end if;
    select qs.* into s
    from public.quadro_status qs
    join public.quadro_etapas e on e.id = qs.etapa_id
    where qs.org_id = new.org_id
      and case new.status::text
            when 'ganha' then qs.resultado = 'ganha'
            when 'perdida' then qs.resultado = 'perdida'
            else qs.inicial
          end
    order by e.ordem, qs.ordem, qs.nome
    limit 1;
    if not found then
      raise exception 'O quadro da empresa não tem um status para licitação %.', new.status::text;
    end if;
    new.quadro_status_id := s.id;
  end if;

  -- Quem já está gravando a ação ou o prazo (desfazer, importação) fica com o que mandou.
  if tg_op = 'INSERT' and (new.proxima_acao is not null or new.prazo_acao is not null) then
    return new;
  end if;
  if tg_op = 'UPDATE'
     and (new.proxima_acao is distinct from old.proxima_acao or new.prazo_acao is distinct from old.prazo_acao) then
    return new;
  end if;
  select data_disputa into v_disputa from public.compras where id = new.compra_id;
  new.proxima_acao := s.acao_padrao;
  new.prazo_acao := privado.quadro_prazo(
    s.prazo_tipo, s.prazo_dias,
    (now() at time zone 'America/Sao_Paulo')::date,
    (v_disputa at time zone 'America/Sao_Paulo')::date,
    new.ata_assinatura, new.ata_renovacao);
  return new;
end;
$$;

create trigger oportunidades_no_quadro
  before insert or update of status, quadro_status_id on public.oportunidades
  for each row execute function privado.oportunidade_no_quadro();

-- Empresas e oportunidades que já existem: quadro padrão, e as aprovadas entram no status
-- inicial (as ganhas e perdidas, no primeiro status de ganha ou de perdida).
select privado.quadro_criar_padrao(id) from public.organizacoes;
update public.oportunidades set status = status where status in ('aprovada', 'ganha', 'perdida');

alter table public.oportunidades
  add constraint oportunidades_aprovada_esta_no_quadro
  check ((status in ('aprovada', 'ganha', 'perdida')) = (quadro_status_id is not null));

-- A data da disputa mudou no PNCP: os prazos contados a partir dela acompanham, enquanto a
-- próxima ação for a padrão do status (quem escreveu outra ação cuida do próprio prazo).
create or replace function privado.quadro_disputa_mudou()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.oportunidades o
  set prazo_acao = privado.quadro_prazo(
        s.prazo_tipo, s.prazo_dias,
        (now() at time zone 'America/Sao_Paulo')::date,
        (new.data_disputa at time zone 'America/Sao_Paulo')::date,
        o.ata_assinatura, o.ata_renovacao)
  from public.quadro_status s
  where o.compra_id = new.id
    and s.id = o.quadro_status_id
    and s.prazo_tipo in ('uteis_antes_da_disputa', 'uteis_apos_a_disputa')
    and o.proxima_acao is not distinct from s.acao_padrao;
  return null;
end;
$$;

create trigger compras_quadro_disputa
  after update of data_disputa on public.compras
  for each row
  when (old.data_disputa is distinct from new.data_disputa)
  execute function privado.quadro_disputa_mudou();

-- ---------------------------------------------------------------------------
-- Mover um cartão (qualquer membro da empresa)
-- ---------------------------------------------------------------------------
-- p_restaurar: {"proxima_acao": "...", "prazo_acao": "AAAA-MM-DD"} para o "Desfazer" devolver
-- a ação e o prazo que o cartão tinha, em vez dos padrões do status.
create or replace function public.quadro_mover(
  p_oportunidade uuid,
  p_status uuid,
  p_restaurar jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.oportunidades%rowtype;
  s public.quadro_status%rowtype;
  v_disputa timestamptz;
begin
  select * into op from public.oportunidades where id = p_oportunidade for update;
  if not found or not privado.eh_membro(op.org_id) then
    raise exception 'Oportunidade não encontrada.' using errcode = 'P0002';
  end if;
  if op.quadro_status_id is null then
    raise exception 'Só licitações aprovadas ficam no quadro.';
  end if;
  select * into s from public.quadro_status where id = p_status and org_id = op.org_id;
  if not found then
    raise exception 'Status do quadro não encontrado.' using errcode = 'P0002';
  end if;
  if s.resultado in ('ganha', 'perdida') then
    select data_disputa into v_disputa from public.compras where id = op.compra_id;
    if v_disputa is null or v_disputa > now() then
      raise exception 'A disputa ainda não aconteceu.';
    end if;
  end if;

  if op.quadro_status_id is distinct from p_status then
    update public.oportunidades set quadro_status_id = p_status where id = p_oportunidade;
  end if;
  if p_restaurar is not null then
    update public.oportunidades
    set proxima_acao = nullif(left(btrim(coalesce(p_restaurar ->> 'proxima_acao', '')), 500), ''),
        prazo_acao = nullif(p_restaurar ->> 'prazo_acao', '')::date
    where id = p_oportunidade;
  end if;

  select * into op from public.oportunidades where id = p_oportunidade;
  return jsonb_build_object(
    'oportunidade_id', op.id, 'situacao', op.status, 'status_id', op.quadro_status_id,
    'etapa_id', s.etapa_id, 'proxima_acao', op.proxima_acao, 'prazo_acao', op.prazo_acao);
end;
$$;

revoke all on function privado.quadro_dias_uteis(date, integer) from public, anon, authenticated;
revoke all on function privado.quadro_prazo(text, integer, date, date, date, date) from public, anon, authenticated;
revoke all on function privado.quadro_criar_padrao(uuid) from public, anon, authenticated;
revoke all on function privado.organizacao_ganha_quadro() from public, anon, authenticated;
revoke all on function privado.oportunidade_no_quadro() from public, anon, authenticated;
revoke all on function privado.quadro_disputa_mudou() from public, anon, authenticated;
revoke all on function public.quadro_mover(uuid, uuid, jsonb) from public, anon;
grant execute on function public.quadro_mover(uuid, uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Dashboard: o resultado do status (as "sem resultado" ficam de fora dos números)
-- ---------------------------------------------------------------------------
create or replace view public.oportunidades_aprovadas
with (security_invoker = true)
as
select
  o.id, o.org_id, o.compra_id, o.status, o.decidido_em, o.itens_compativeis, o.itens_a_verificar,
  c.numero_compra, c.uf, c.municipio, c.modalidade_nome, c.objeto, c.situacao_id, c.data_disputa,
  c.exemplo,
  g.razao_social as orgao_nome,
  coalesce((
    select sum(i.quantidade * p.lance_minimo)
    from public.oportunidade_itens oi
    join public.compra_itens i on i.id = oi.item_id
    join public.produtos p on p.id = oi.produto_id and p.org_id = oi.org_id
    where oi.oportunidade_id = o.id and oi.nivel = 'compativel'
  ), 0)::numeric(18, 2) as valor_lance_minimo,
  qs.resultado as resultado_no_quadro
from public.oportunidades o
join public.compras c on c.id = o.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj
left join public.quadro_status qs on qs.id = o.quadro_status_id
where o.status in ('aprovada', 'ganha', 'perdida');
