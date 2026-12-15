-- Etapa 13.1: a proposta preparada no site, item a item, a partir da triagem e do catálogo.
-- Nada vai ao portal nesta parte: a extensão (13.2 e 13.3) lê o que fica guardado aqui.
--
-- A proposta é uma cópia: o item guarda o que o edital dizia e o que o catálogo tinha quando
-- entrou. Refazer a triagem, mudar o catálogo ou o PNCP regravar os itens não mexe nela (a
-- tela compara e avisa). Por isso a chave do item é o número dele no edital, sem ligação
-- direta com compra_itens.

-- ---------------------------------------------------------------------------
-- Padrão da empresa para completar um grupo com itens que ela não fornece
-- ---------------------------------------------------------------------------
alter table public.organizacoes
  add column proposta_grupo_valor numeric(14, 4)
    constraint organizacoes_proposta_grupo_valor check (proposta_grupo_valor > 0),
  add column proposta_grupo_marca text
    constraint organizacoes_proposta_grupo_marca check (char_length(btrim(proposta_grupo_marca)) between 1 and 200),
  add column proposta_grupo_modelo text
    constraint organizacoes_proposta_grupo_modelo check (char_length(btrim(proposta_grupo_modelo)) between 1 and 200);
comment on column public.organizacoes.proposta_grupo_valor is
  'Valor unitário usado para cotar o item de um grupo que a empresa não fornece (o portal exige o grupo inteiro).';
comment on column public.organizacoes.proposta_grupo_marca is 'Marca/fabricante usada nesses itens.';
comment on column public.organizacoes.proposta_grupo_modelo is 'Modelo/versão usado nesses itens (vazio: repete a marca).';

-- Só o responsável altera a organização (política já existente).
grant update (proposta_grupo_valor, proposta_grupo_marca, proposta_grupo_modelo)
  on table public.organizacoes to authenticated;

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------
create table public.propostas (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  oportunidade_id uuid not null unique,
  situacao text not null default 'rascunho' check (situacao in ('rascunho', 'pronta')),
  pronta_em timestamptz,
  pronta_por uuid references auth.users (id) on delete set null,
  criado_por uuid references auth.users (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (id, org_id),
  foreign key (oportunidade_id, org_id) references public.oportunidades (id, org_id) on delete cascade,
  constraint propostas_pronta_tem_data check ((situacao = 'pronta') = (pronta_em is not null))
);
comment on table public.propostas is
  'Proposta preparada no site para uma licitação do quadro. "pronta" = conferida por uma pessoa da empresa.';

create index propostas_org_idx on public.propostas (org_id);

create trigger propostas_atualizado_em
  before update on public.propostas
  for each row execute function privado.tocar_atualizado_em();

create table public.proposta_itens (
  proposta_id uuid not null,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  numero_item integer not null,
  -- O que o edital dizia quando o item entrou na proposta.
  descricao text not null,
  quantidade numeric(18, 4),
  unidade text,
  valor_estimado numeric(18, 4),
  exclusivo_me_epp boolean not null default false,
  -- Como o item chegou: sugerido pela triagem, incluído à mão ou para completar um grupo.
  origem text not null check (origem in ('triagem', 'manual', 'grupo')),
  nivel text check (nivel in ('compativel', 'verificar')),
  produto_id uuid,
  -- O que o catálogo dizia quando o produto foi escolhido (para avisar se mudar depois).
  catalogo_preco numeric(14, 4),
  catalogo_lance_minimo numeric(14, 4),
  -- O que vai para o portal.
  entra boolean not null default true,
  marca_fabricante text check (char_length(marca_fabricante) <= 200),
  modelo text check (char_length(modelo) <= 200),
  quantidade_ofertada numeric(18, 4) check (quantidade_ofertada > 0),
  valor_unitario numeric(14, 4) check (valor_unitario >= 0),
  valor_final_minimo numeric(14, 4) check (valor_final_minimo >= 0),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (proposta_id, numero_item),
  foreign key (proposta_id, org_id) references public.propostas (id, org_id) on delete cascade,
  -- Produto apagado do catálogo: o item fica, com o que já estava preenchido.
  foreign key (produto_id, org_id) references public.produtos (id, org_id) on delete set null (produto_id)
);
comment on table public.proposta_itens is
  'Itens da proposta: cópia do item do edital, o produto escolhido e o que vai para o portal.';
comment on column public.proposta_itens.valor_final_minimo is
  'Piso do item: até onde o robô oficial do portal pode baixar o lance.';

create index proposta_itens_org_idx on public.proposta_itens (org_id);
create index proposta_itens_produto_idx on public.proposta_itens (produto_id, org_id);

create trigger proposta_itens_atualizado_em
  before update on public.proposta_itens
  for each row execute function privado.tocar_atualizado_em();

alter table public.propostas enable row level security;
alter table public.proposta_itens enable row level security;

create policy "membro lê as propostas" on public.propostas
  for select to authenticated using (privado.eh_membro(org_id));
create policy "membro lê os itens das propostas" on public.proposta_itens
  for select to authenticated using (privado.eh_membro(org_id));

-- O cliente só lê. Tudo o que grava passa pelas funções abaixo.
revoke all on table public.propostas, public.proposta_itens from public, anon, authenticated;
grant select on table public.propostas, public.proposta_itens to authenticated;
grant all on table public.propostas, public.proposta_itens to service_role;

-- Resumo para o cartão do quadro.
create view public.propostas_resumo
with (security_invoker = true)
as
select
  p.id, p.org_id, p.oportunidade_id, p.situacao, p.pronta_em, p.atualizado_em,
  count(i.numero_item) as itens,
  count(i.numero_item) filter (where i.entra) as itens_que_entram,
  coalesce(sum(i.quantidade_ofertada * i.valor_unitario) filter (where i.entra), 0) as valor_total
from public.propostas p
left join public.proposta_itens i on i.proposta_id = p.id
group by p.id;

comment on view public.propostas_resumo is 'Uma linha por proposta: situação, itens que entram e valor total.';

revoke all on table public.propostas_resumo from public, anon, authenticated;
grant select on table public.propostas_resumo to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------

-- A proposta, travada para alteração, depois de conferir que quem pede é da empresa.
create or replace function privado.proposta_para_alterar(p_proposta uuid, p_exige_rascunho boolean)
returns public.propostas
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.propostas%rowtype;
begin
  select * into v from public.propostas where id = p_proposta for update;
  if not found or not privado.eh_membro(v.org_id) then
    raise exception 'Proposta não encontrada.' using errcode = 'P0002';
  end if;
  if p_exige_rascunho and v.situacao = 'pronta' then
    raise exception 'A proposta está marcada como pronta. Reabra a proposta para alterar.';
  end if;
  return v;
end;
$$;

-- Só as funções da proposta (que rodam como dono) chamam esta.
revoke all on function privado.proposta_para_alterar(uuid, boolean) from public, anon, authenticated;
grant execute on function privado.proposta_para_alterar(uuid, boolean) to service_role;

-- "MARCA / FABRICANTE", como o portal pede num campo só.
create or replace function privado.proposta_marca_do_produto(p_marca text, p_fabricante text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(concat_ws(' / ', nullif(btrim(p_marca), ''), nullif(btrim(p_fabricante), '')), '');
$$;

revoke all on function privado.proposta_marca_do_produto(text, text) from public, anon, authenticated;
grant execute on function privado.proposta_marca_do_produto(text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Preparar: cria a proposta com os itens que a triagem casou com o catálogo
-- ---------------------------------------------------------------------------
create or replace function public.proposta_preparar(p_oportunidade uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.oportunidades%rowtype;
  v_id uuid;
  v_nao_me_epp boolean;
begin
  select * into op from public.oportunidades where id = p_oportunidade for update;
  if not found or not privado.eh_membro(op.org_id) then
    raise exception 'Oportunidade não encontrada.' using errcode = 'P0002';
  end if;
  if op.quadro_status_id is null then
    raise exception 'Só licitações aprovadas têm proposta.';
  end if;
  select id into v_id from public.propostas where oportunidade_id = p_oportunidade;
  if found then
    return v_id;
  end if;

  select porte = 'demais' into v_nao_me_epp from public.organizacoes where id = op.org_id;
  insert into public.propostas (org_id, oportunidade_id, criado_por)
  values (op.org_id, p_oportunidade, auth.uid())
  returning id into v_id;

  insert into public.proposta_itens (
    proposta_id, org_id, numero_item, descricao, quantidade, unidade, valor_estimado, exclusivo_me_epp,
    origem, nivel, produto_id, catalogo_preco, catalogo_lance_minimo,
    entra, marca_fabricante, modelo, quantidade_ofertada, valor_unitario, valor_final_minimo)
  select
    v_id, op.org_id, ci.numero_item, ci.descricao, ci.quantidade, ci.unidade, ci.valor_unitario_estimado, ci.exclusivo_me_epp,
    'triagem', oi.nivel, p.id, p.preco_proposta, p.lance_minimo,
    -- Entra sozinho só o que a triagem confirmou e a empresa pode disputar.
    oi.nivel = 'compativel' and not (ci.exclusivo_me_epp and v_nao_me_epp),
    privado.proposta_marca_do_produto(p.marca, p.fabricante), p.referencia,
    nullif(ci.quantidade, 0), p.preco_proposta, p.lance_minimo
  from public.oportunidade_itens oi
  join public.compra_itens ci on ci.id = oi.item_id
  join public.produtos p on p.id = oi.produto_id and p.org_id = oi.org_id
  where oi.oportunidade_id = p_oportunidade and ci.compra_id = op.compra_id;

  return v_id;
end;
$$;

revoke all on function public.proposta_preparar(uuid) from public, anon;
grant execute on function public.proposta_preparar(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Alterar um item. Só mexe nas chaves presentes em p_campos:
--   {"produto_id": "uuid" | null, "entra": true, "marca_fabricante": "...", "modelo": "...",
--    "quantidade_ofertada": 10, "valor_unitario": 150.5, "valor_final_minimo": 120}
-- Trocar o produto (ou mandar o mesmo de novo) traz marca, modelo, preço e piso do catálogo;
-- as outras chaves do mesmo pedido valem por cima.
-- ---------------------------------------------------------------------------
create or replace function public.proposta_salvar_item(p_proposta uuid, p_numero integer, p_campos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.propostas%rowtype;
  i public.proposta_itens%rowtype;
  p public.produtos%rowtype;
  v_chave text;
  v_produto uuid;
begin
  v := privado.proposta_para_alterar(p_proposta, true);
  select * into i from public.proposta_itens where proposta_id = p_proposta and numero_item = p_numero for update;
  if not found then
    raise exception 'Item não encontrado na proposta.' using errcode = 'P0002';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Dados inválidos.';
  end if;
  for v_chave in select jsonb_object_keys(p_campos) loop
    if v_chave not in ('produto_id', 'entra', 'marca_fabricante', 'modelo',
                       'quantidade_ofertada', 'valor_unitario', 'valor_final_minimo') then
      raise exception 'Campo desconhecido: %.', v_chave;
    end if;
  end loop;

  if p_campos ? 'produto_id' then
    v_produto := nullif(p_campos ->> 'produto_id', '')::uuid;
    if v_produto is null then
      i.produto_id := null;
      i.catalogo_preco := null;
      i.catalogo_lance_minimo := null;
    else
      select * into p from public.produtos where id = v_produto and org_id = v.org_id;
      if not found then
        raise exception 'Produto não encontrado no catálogo.' using errcode = 'P0002';
      end if;
      i.produto_id := p.id;
      i.catalogo_preco := p.preco_proposta;
      i.catalogo_lance_minimo := p.lance_minimo;
      i.marca_fabricante := privado.proposta_marca_do_produto(p.marca, p.fabricante);
      i.modelo := p.referencia;
      i.valor_unitario := p.preco_proposta;
      i.valor_final_minimo := p.lance_minimo;
      if i.origem = 'grupo' then
        i.origem := 'manual';
      end if;
    end if;
  end if;
  if p_campos ? 'entra' then
    i.entra := coalesce((p_campos ->> 'entra')::boolean, false);
  end if;
  if p_campos ? 'marca_fabricante' then
    i.marca_fabricante := nullif(left(btrim(coalesce(p_campos ->> 'marca_fabricante', '')), 200), '');
  end if;
  if p_campos ? 'modelo' then
    i.modelo := nullif(left(btrim(coalesce(p_campos ->> 'modelo', '')), 200), '');
  end if;
  if p_campos ? 'quantidade_ofertada' then
    i.quantidade_ofertada := nullif(p_campos ->> 'quantidade_ofertada', '')::numeric(18, 4);
    if i.quantidade_ofertada <= 0 then
      raise exception 'A quantidade precisa ser maior que zero.';
    end if;
  end if;
  if p_campos ? 'valor_unitario' then
    i.valor_unitario := nullif(p_campos ->> 'valor_unitario', '')::numeric(14, 4);
  end if;
  if p_campos ? 'valor_final_minimo' then
    i.valor_final_minimo := nullif(p_campos ->> 'valor_final_minimo', '')::numeric(14, 4);
  end if;
  if i.valor_unitario < 0 or i.valor_final_minimo < 0 then
    raise exception 'O valor não pode ser negativo.';
  end if;

  update public.proposta_itens
  set produto_id = i.produto_id, origem = i.origem, catalogo_preco = i.catalogo_preco,
      catalogo_lance_minimo = i.catalogo_lance_minimo, entra = i.entra,
      marca_fabricante = i.marca_fabricante, modelo = i.modelo,
      quantidade_ofertada = i.quantidade_ofertada, valor_unitario = i.valor_unitario,
      valor_final_minimo = i.valor_final_minimo
  where proposta_id = p_proposta and numero_item = p_numero;
  update public.propostas set atualizado_em = now() where id = p_proposta;

  return to_jsonb(i);
end;
$$;

revoke all on function public.proposta_salvar_item(uuid, integer, jsonb) from public, anon;
grant execute on function public.proposta_salvar_item(uuid, integer, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Incluir itens do edital que a triagem não sugeriu.
--   p_produto: produto do catálogo que será ofertado (ou nulo, para preencher à mão);
--   p_padrao_do_grupo: item que a empresa não fornece, cotado com o padrão da empresa
--   (o portal exige o grupo inteiro).
-- Devolve quantos itens entraram; os que já estavam na proposta são pulados.
-- ---------------------------------------------------------------------------
create or replace function public.proposta_adicionar_itens(
  p_proposta uuid, p_numeros integer[], p_produto uuid default null, p_padrao_do_grupo boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.propostas%rowtype;
  o public.organizacoes%rowtype;
  p public.produtos%rowtype;
  v_compra uuid;
  v_total integer;
begin
  v := privado.proposta_para_alterar(p_proposta, true);
  if p_numeros is null or coalesce(array_length(p_numeros, 1), 0) = 0 then
    raise exception 'Escolha pelo menos um item.';
  end if;
  if array_length(p_numeros, 1) > 500 then
    raise exception 'Itens demais de uma vez.';
  end if;
  select compra_id into v_compra from public.oportunidades where id = v.oportunidade_id;

  if p_padrao_do_grupo then
    select * into o from public.organizacoes where id = v.org_id;
    if o.proposta_grupo_valor is null or o.proposta_grupo_marca is null then
      raise exception 'Defina em Configurações o valor e a marca padrão para completar o grupo.';
    end if;
  elsif p_produto is not null then
    select * into p from public.produtos where id = p_produto and org_id = v.org_id;
    if not found then
      raise exception 'Produto não encontrado no catálogo.' using errcode = 'P0002';
    end if;
  end if;

  insert into public.proposta_itens (
    proposta_id, org_id, numero_item, descricao, quantidade, unidade, valor_estimado, exclusivo_me_epp,
    origem, produto_id, catalogo_preco, catalogo_lance_minimo,
    entra, marca_fabricante, modelo, quantidade_ofertada, valor_unitario, valor_final_minimo)
  select
    p_proposta, v.org_id, ci.numero_item, ci.descricao, ci.quantidade, ci.unidade, ci.valor_unitario_estimado, ci.exclusivo_me_epp,
    case when p_padrao_do_grupo then 'grupo' else 'manual' end,
    p.id, p.preco_proposta, p.lance_minimo,
    true,
    case when p_padrao_do_grupo then btrim(o.proposta_grupo_marca)
         else privado.proposta_marca_do_produto(p.marca, p.fabricante) end,
    case when p_padrao_do_grupo then btrim(coalesce(o.proposta_grupo_modelo, o.proposta_grupo_marca))
         else p.referencia end,
    nullif(ci.quantidade, 0),
    -- No item do grupo que a empresa não fornece, o piso é o próprio valor: o robô não baixa.
    case when p_padrao_do_grupo then o.proposta_grupo_valor else p.preco_proposta end,
    case when p_padrao_do_grupo then o.proposta_grupo_valor else p.lance_minimo end
  from public.compra_itens ci
  where ci.compra_id = v_compra and ci.numero_item = any (p_numeros)
  on conflict (proposta_id, numero_item) do nothing;
  get diagnostics v_total = row_count;

  if v_total = 0 and not exists (
    select 1 from public.compra_itens ci where ci.compra_id = v_compra and ci.numero_item = any (p_numeros)) then
    raise exception 'Item não encontrado no edital.' using errcode = 'P0002';
  end if;
  update public.propostas set atualizado_em = now() where id = p_proposta;
  return v_total;
end;
$$;

revoke all on function public.proposta_adicionar_itens(uuid, integer[], uuid, boolean) from public, anon;
grant execute on function public.proposta_adicionar_itens(uuid, integer[], uuid, boolean) to authenticated;

-- Tira um item da proposta (ele pode ser incluído de novo depois).
create or replace function public.proposta_remover_item(p_proposta uuid, p_numero integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.proposta_para_alterar(p_proposta, true);
  delete from public.proposta_itens where proposta_id = p_proposta and numero_item = p_numero;
  if not found then
    raise exception 'Item não encontrado na proposta.' using errcode = 'P0002';
  end if;
  update public.propostas set atualizado_em = now() where id = p_proposta;
end;
$$;

revoke all on function public.proposta_remover_item(uuid, integer) from public, anon;
grant execute on function public.proposta_remover_item(uuid, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Marcar como pronta (conferida) ou reabrir. Pronta exige o mínimo que o portal pede em
-- cada item que entra: quantidade, valor, marca e modelo, e o piso não acima do valor.
-- ---------------------------------------------------------------------------
create or replace function public.proposta_marcar(p_proposta uuid, p_pronta boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.propostas%rowtype;
  v_incompletos text;
begin
  v := privado.proposta_para_alterar(p_proposta, false);
  if p_pronta is null then
    raise exception 'Dados inválidos.';
  end if;

  if p_pronta then
    if not exists (select 1 from public.proposta_itens where proposta_id = p_proposta and entra) then
      raise exception 'Marque pelo menos um item para entrar na proposta.';
    end if;
    select string_agg(numero_item::text, ', ' order by numero_item) into v_incompletos
    from public.proposta_itens
    where proposta_id = p_proposta and entra
      and (quantidade_ofertada is null
           or valor_unitario is null or valor_unitario <= 0
           or marca_fabricante is null or modelo is null
           or valor_final_minimo > valor_unitario);
    if v_incompletos is not null then
      raise exception 'Faltam dados para marcar como pronta. Confira os itens: %.', v_incompletos;
    end if;
    if v.situacao <> 'pronta' then
      update public.propostas set situacao = 'pronta', pronta_em = now(), pronta_por = auth.uid()
      where id = p_proposta returning * into v;
    end if;
  elsif v.situacao = 'pronta' then
    update public.propostas set situacao = 'rascunho', pronta_em = null, pronta_por = null
    where id = p_proposta returning * into v;
  end if;

  return jsonb_build_object('proposta_id', v.id, 'situacao', v.situacao, 'pronta_em', v.pronta_em);
end;
$$;

revoke all on function public.proposta_marcar(uuid, boolean) from public, anon;
grant execute on function public.proposta_marcar(uuid, boolean) to authenticated;
