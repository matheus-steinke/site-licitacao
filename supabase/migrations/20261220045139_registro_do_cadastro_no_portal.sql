-- Etapa 13.3, entrega 3: o site registra quem cadastrou a proposta no portal, quando e quais
-- itens, e mostra "x de y no portal". Plano em docs/PROPOSTA-E-DISPUTA.md.
--
-- Do que a extensão lê no portal, só chega ao site um sinal por item, sem nenhum valor:
-- "gravado" (a extensão digitou e salvou), "conferido" (já estava igual no portal) ou "mudou"
-- (o valor salvo no portal deixou de ser o da proposta). Para o site saber a qual conteúdo da
-- proposta o sinal se refere, cada item sai para a extensão com um selo (resumo do que vai para
-- o portal), e a extensão devolve o selo junto com o número do item.

-- ---------------------------------------------------------------------------
-- Selo do item: muda quando muda o que vai para o portal
-- ---------------------------------------------------------------------------
create or replace function public.proposta_item_selo(p_quantidade numeric, p_valor numeric, p_marca text, p_modelo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select md5(
    coalesce(trim_scale(p_quantidade)::text, '') || '|' ||
    coalesce(trim_scale(p_valor)::text, '') || '|' ||
    upper(regexp_replace(btrim(coalesce(p_marca, '')), '\s+', ' ', 'g')) || '|' ||
    upper(regexp_replace(btrim(coalesce(p_modelo, '')), '\s+', ' ', 'g')));
$$;
comment on function public.proposta_item_selo(numeric, numeric, text, text) is
  'Resumo do que um item da proposta leva ao portal (quantidade, valor, marca e modelo). Não dá para voltar do resumo aos valores.';
revoke all on function public.proposta_item_selo(numeric, numeric, text, text) from public, anon;
grant execute on function public.proposta_item_selo(numeric, numeric, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Registro: uma linha por sinal que a extensão mandou. Não é alterado nem apagado pelo cliente.
-- ---------------------------------------------------------------------------
create table public.proposta_portal_registros (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  proposta_id uuid not null,
  numero_item integer not null check (numero_item > 0),
  -- 'gravado' = a extensão digitou e salvou; 'conferido' = já estava igual no portal;
  -- 'mudou' = o valor salvo no portal deixou de ser o da proposta depois do cadastro.
  como text not null check (como in ('gravado', 'conferido', 'mudou')),
  -- O selo do item que a extensão tinha em mãos (public.proposta_item_selo).
  selo text not null check (selo ~ '^[0-9a-f]{32}$'),
  -- Quem: a pessoa que ligou o navegador. O nome fica copiado, para o registro sobreviver à saída dela.
  user_id uuid references auth.users (id) on delete set null,
  pessoa_nome text check (pessoa_nome is null or char_length(pessoa_nome) <= 200),
  ligacao_id uuid references public.extensao_ligacoes (id) on delete set null,
  criado_em timestamptz not null default now(),
  foreign key (proposta_id, org_id) references public.propostas (id, org_id) on delete cascade
);
comment on table public.proposta_portal_registros is
  'O que a extensão avisou ter feito no portal, item a item: quem, quando e como. Sem nenhum valor lido do portal.';
create index proposta_portal_registros_item_idx on public.proposta_portal_registros (proposta_id, numero_item, id desc);
create index proposta_portal_registros_org_idx on public.proposta_portal_registros (org_id);
create index proposta_portal_registros_user_idx on public.proposta_portal_registros (user_id) where user_id is not null;
create index proposta_portal_registros_ligacao_idx on public.proposta_portal_registros (ligacao_id) where ligacao_id is not null;

alter table public.proposta_portal_registros enable row level security;
create policy "membro lê o registro do cadastro no portal" on public.proposta_portal_registros
  for select to authenticated using (privado.eh_membro(org_id));
-- O cliente só lê; quem grava é a função abaixo, chamada pelo serviço da extensão.
revoke all on table public.proposta_portal_registros from public, anon, authenticated;
grant select on table public.proposta_portal_registros to authenticated;
grant all on table public.proposta_portal_registros to service_role;

-- ---------------------------------------------------------------------------
-- A situação de cada item no portal, pelo último sinal
-- ---------------------------------------------------------------------------
--   confere         = o último sinal é "gravado" ou "conferido" e a proposta não mudou depois;
--   proposta_mudou  = o item mudou no site depois do sinal: falta levar de novo ao portal;
--   mudou_no_portal = a extensão viu o valor salvo no portal diferente do da proposta;
--   fora            = o item deixou de entrar na proposta.
create view public.proposta_no_portal
with (security_invoker = true) as
select distinct on (r.proposta_id, r.numero_item)
  r.proposta_id,
  r.org_id,
  r.numero_item,
  r.como,
  r.criado_em,
  r.pessoa_nome,
  case
    when not i.entra then 'fora'
    when r.selo <> public.proposta_item_selo(i.quantidade_ofertada, i.valor_unitario, i.marca_fabricante, i.modelo) then 'proposta_mudou'
    when r.como = 'mudou' then 'mudou_no_portal'
    else 'confere'
  end as situacao
from public.proposta_portal_registros r
join public.proposta_itens i on i.proposta_id = r.proposta_id and i.numero_item = r.numero_item
order by r.proposta_id, r.numero_item, r.id desc;
comment on view public.proposta_no_portal is
  'Último sinal da extensão para cada item da proposta e se ele ainda vale para o que está na proposta.';
revoke all on table public.proposta_no_portal from public, anon, authenticated;
grant select on table public.proposta_no_portal to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- A extensão avisa o que fez. Só a Edge Function chama.
-- ---------------------------------------------------------------------------
-- p_itens: [{"numero": 3, "selo": "<32 hex>", "como": "gravado" | "conferido" | "mudou"}], até 100.
-- Resposta: {"ok":true,"situacao":"registrado","gravados":n,"repetidos":n,"ignorados":n}, ou a
-- mesma "situacao" de extensao_proposta quando não há onde registrar, ou {"ok":false,"motivo":...}.
create or replace function public.extensao_registrar(p_chave text, p_codigo_compra text, p_itens jsonb, p_versao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligacao public.extensao_ligacoes;
  v_compra uuid;
  v_oportunidade public.oportunidades;
  v_proposta uuid;
  v_nome text;
  v_item jsonb;
  v_numero integer;
  v_selo text;
  v_como text;
  v_ultimo public.proposta_portal_registros;
  v_gravados integer := 0;
  v_repetidos integer := 0;
  v_ignorados integer := 0;
begin
  if p_chave is null or p_chave !~ '^lsx_[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;
  select l.* into v_ligacao
  from privado.extensao_chaves k
  join public.extensao_ligacoes l on l.id = k.ligacao_id
  where k.chave_resumo = privado.resumo(p_chave) and l.desligado_em is null;
  if v_ligacao.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 100 then
    return jsonb_build_object('ok', false, 'motivo', 'pedido');
  end if;

  if p_codigo_compra is null or p_codigo_compra !~ '^[0-9]{17}$' then
    return jsonb_build_object('ok', true, 'situacao', 'sem_codigo');
  end if;
  select c.id into v_compra
  from public.compras c
  where c.link_sistema_origem like '%compra=%'
    and substring(c.link_sistema_origem from 'compra=([0-9]{17})') = p_codigo_compra
  order by c.atualizado_em desc
  limit 1;
  if v_compra is null then
    return jsonb_build_object('ok', true, 'situacao', 'licitacao_desconhecida');
  end if;
  select o.* into v_oportunidade
  from public.oportunidades o
  where o.org_id = v_ligacao.org_id and o.compra_id = v_compra;
  if v_oportunidade.id is null or v_oportunidade.status not in ('aprovada', 'ganha', 'perdida') then
    return jsonb_build_object('ok', true, 'situacao', 'fora_do_quadro');
  end if;
  select p.id into v_proposta from public.propostas p where p.oportunidade_id = v_oportunidade.id;
  if v_proposta is null then
    return jsonb_build_object('ok', true, 'situacao', 'sem_proposta');
  end if;

  -- Uma chamada de cada vez por proposta: duas ao mesmo tempo gravariam o mesmo sinal duas vezes.
  perform pg_advisory_xact_lock(hashtext('proposta_portal:' || v_proposta::text));
  -- Teto de segurança: o registro de uma proposta não cresce sem fim.
  if (select count(*) from public.proposta_portal_registros r where r.proposta_id = v_proposta) >= 5000 then
    return jsonb_build_object('ok', false, 'motivo', 'limite');
  end if;
  select m.nome into v_nome from public.membros m where m.org_id = v_ligacao.org_id and m.user_id = v_ligacao.user_id;

  for v_item in select e from jsonb_array_elements(p_itens) e loop
    if jsonb_typeof(v_item) <> 'object'
       or jsonb_typeof(v_item -> 'numero') <> 'number'
       or (v_item ->> 'numero') !~ '^[0-9]{1,6}$'
       or coalesce(v_item ->> 'selo', '') !~ '^[0-9a-f]{32}$'
       or coalesce(v_item ->> 'como', '') not in ('gravado', 'conferido', 'mudou') then
      v_ignorados := v_ignorados + 1;
      continue;
    end if;
    v_numero := (v_item ->> 'numero')::integer;
    v_selo := v_item ->> 'selo';
    v_como := v_item ->> 'como';
    -- Só item que entra na proposta: a extensão não mexe em mais nada no portal.
    if v_numero < 1 or not exists (
      select 1 from public.proposta_itens i where i.proposta_id = v_proposta and i.numero_item = v_numero and i.entra) then
      v_ignorados := v_ignorados + 1;
      continue;
    end if;
    select r.* into v_ultimo
    from public.proposta_portal_registros r
    where r.proposta_id = v_proposta and r.numero_item = v_numero
    order by r.id desc
    limit 1;
    -- O mesmo sinal, do mesmo conteúdo, pela mesma pessoa: já está registrado.
    if v_ultimo.id is not null and v_ultimo.como = v_como and v_ultimo.selo = v_selo
       and v_ultimo.user_id is not distinct from v_ligacao.user_id then
      v_repetidos := v_repetidos + 1;
      continue;
    end if;
    insert into public.proposta_portal_registros (org_id, proposta_id, numero_item, como, selo, user_id, pessoa_nome, ligacao_id)
    values (v_ligacao.org_id, v_proposta, v_numero, v_como, v_selo, v_ligacao.user_id, v_nome, v_ligacao.id);
    v_gravados := v_gravados + 1;
  end loop;

  update public.extensao_ligacoes l
  set ultimo_uso_em = now(),
      versao = case when p_versao ~ '^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$' then p_versao else l.versao end
  where l.id = v_ligacao.id and (l.ultimo_uso_em is null or l.ultimo_uso_em < now() - interval '1 minute');

  return jsonb_build_object('ok', true, 'situacao', 'registrado', 'gravados', v_gravados, 'repetidos', v_repetidos, 'ignorados', v_ignorados);
end;
$$;
revoke all on function public.extensao_registrar(text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.extensao_registrar(text, text, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- A proposta que vai para a extensão passa a levar o selo de cada item
-- ---------------------------------------------------------------------------
create or replace function public.extensao_proposta(p_chave text, p_codigo_compra text, p_versao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligacao public.extensao_ligacoes;
  v_compra public.compras;
  v_oportunidade public.oportunidades;
  v_proposta public.propostas;
  v_licitacao jsonb;
begin
  if p_chave is null or p_chave !~ '^lsx_[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;
  select l.* into v_ligacao
  from privado.extensao_chaves k
  join public.extensao_ligacoes l on l.id = k.ligacao_id
  where k.chave_resumo = privado.resumo(p_chave) and l.desligado_em is null;
  if v_ligacao.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;

  -- O último uso aparece em Configurações; não precisa gravar a cada chamada.
  update public.extensao_ligacoes l
  set ultimo_uso_em = now(),
      versao = case when p_versao ~ '^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$' then p_versao else l.versao end
  where l.id = v_ligacao.id and (l.ultimo_uso_em is null or l.ultimo_uso_em < now() - interval '1 minute');

  if p_codigo_compra is null or p_codigo_compra !~ '^[0-9]{17}$' then
    return jsonb_build_object('ok', true, 'situacao', 'sem_codigo');
  end if;
  select c.* into v_compra
  from public.compras c
  where c.link_sistema_origem like '%compra=%'
    and substring(c.link_sistema_origem from 'compra=([0-9]{17})') = p_codigo_compra
  order by c.atualizado_em desc
  limit 1;
  if v_compra.id is null then
    return jsonb_build_object('ok', true, 'situacao', 'licitacao_desconhecida');
  end if;

  v_licitacao := jsonb_build_object(
    'modalidade', v_compra.modalidade_nome,
    'numero', v_compra.numero_compra,
    'ano', v_compra.ano,
    'unidade', v_compra.unidade_nome,
    'orgao', (select g.razao_social from public.orgaos g where g.cnpj = v_compra.orgao_cnpj));

  select o.* into v_oportunidade
  from public.oportunidades o
  where o.org_id = v_ligacao.org_id and o.compra_id = v_compra.id;
  if v_oportunidade.id is null or v_oportunidade.status not in ('aprovada', 'ganha', 'perdida') then
    return jsonb_build_object('ok', true, 'situacao', 'fora_do_quadro', 'licitacao', v_licitacao);
  end if;
  v_licitacao := v_licitacao || jsonb_build_object('oportunidade', v_oportunidade.id);

  select p.* into v_proposta from public.propostas p where p.oportunidade_id = v_oportunidade.id;
  if v_proposta.id is null then
    return jsonb_build_object('ok', true, 'situacao', 'sem_proposta', 'licitacao', v_licitacao);
  end if;

  return jsonb_build_object(
    'ok', true,
    'situacao', case when v_proposta.situacao = 'pronta' then 'pronta' else 'em_preparo' end,
    'licitacao', v_licitacao,
    'proposta', jsonb_build_object(
      'pronta_em', v_proposta.pronta_em,
      'atualizado_em', v_proposta.atualizado_em,
      'itens', coalesce((
        select jsonb_agg(jsonb_build_object(
            'numero', i.numero_item,
            'descricao', left(i.descricao, 300),
            'quantidade', i.quantidade_ofertada,
            'valor_unitario', i.valor_unitario,
            'marca_fabricante', i.marca_fabricante,
            'modelo', i.modelo,
            'selo', public.proposta_item_selo(i.quantidade_ofertada, i.valor_unitario, i.marca_fabricante, i.modelo)) order by i.numero_item)
        from public.proposta_itens i
        where i.proposta_id = v_proposta.id and i.entra), '[]'::jsonb)));
end;
$$;
revoke all on function public.extensao_proposta(text, text, text) from public, anon, authenticated;
grant execute on function public.extensao_proposta(text, text, text) to service_role;
