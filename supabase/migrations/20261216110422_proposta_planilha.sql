-- Etapa 13.1: proposta por planilha (Excel/CSV), aprovada em 16/12/2026.
-- A planilha manda: quando a pessoa importa, a proposta passa a ser exatamente o que a
-- planilha diz. Item que não está nela sai da proposta. O site lê o arquivo, resolve o
-- produto pelo ID do catálogo e manda para cá os itens já conferidos; esta função grava
-- tudo de uma vez (ou nada).

alter table public.proposta_itens drop constraint proposta_itens_origem_check;
alter table public.proposta_itens
  add constraint proposta_itens_origem_check check (origem in ('triagem', 'manual', 'grupo', 'planilha'));

alter table public.propostas
  add column planilha_em timestamptz,
  add column planilha_por uuid references auth.users (id) on delete set null,
  add column planilha_arquivo text
    constraint propostas_planilha_arquivo check (char_length(planilha_arquivo) <= 200);
comment on column public.propostas.planilha_em is 'Quando a proposta foi substituída por uma planilha pela última vez.';

-- p_itens: [{"numero": 1, "produto_id": "uuid" | null, "marca_fabricante": "...", "modelo": "...",
--            "quantidade_ofertada": 10, "valor_unitario": 150.5, "valor_final_minimo": 120}, ...]
-- Devolve {"proposta": uuid, "itens": n, "novos": n, "sairam": n}.
create or replace function public.proposta_importar(p_oportunidade uuid, p_itens jsonb, p_arquivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.oportunidades%rowtype;
  v public.propostas%rowtype;
  v_total integer;
  v_distintos integer;
  v_novos integer;
  v_sairam integer;
  v_itens jsonb;
begin
  select * into op from public.oportunidades where id = p_oportunidade for update;
  if not found or not privado.eh_membro(op.org_id) then
    raise exception 'Oportunidade não encontrada.' using errcode = 'P0002';
  end if;
  if op.quadro_status_id is null then
    raise exception 'Só licitações aprovadas têm proposta.';
  end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) = 0 then
    raise exception 'A planilha não tem nenhum item para a proposta.';
  end if;
  if jsonb_array_length(p_itens) > 5000 then
    raise exception 'Itens demais de uma vez.';
  end if;

  -- Normaliza uma vez; as consultas abaixo leem v_itens como tabela.
  select jsonb_agg(jsonb_build_object(
    'numero', (x ->> 'numero')::integer,
    'produto_id', nullif(x ->> 'produto_id', ''),
    'marca_fabricante', nullif(left(btrim(coalesce(x ->> 'marca_fabricante', '')), 200), ''),
    'modelo', nullif(left(btrim(coalesce(x ->> 'modelo', '')), 200), ''),
    'quantidade_ofertada', nullif(x ->> 'quantidade_ofertada', '')::numeric,
    'valor_unitario', nullif(x ->> 'valor_unitario', '')::numeric,
    'valor_final_minimo', nullif(x ->> 'valor_final_minimo', '')::numeric))
  into v_itens
  from jsonb_array_elements(p_itens) as x;

  select count(*), count(distinct numero) into v_total, v_distintos from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric);
  if v_total <> v_distintos or exists (select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric) where numero is null or numero < 1) then
    raise exception 'A planilha tem item repetido ou sem número.';
  end if;
  if exists (select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric) where quantidade_ofertada <= 0) then
    raise exception 'A quantidade precisa ser maior que zero.';
  end if;
  if exists (select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric) where valor_unitario < 0 or valor_final_minimo < 0) then
    raise exception 'O valor não pode ser negativo.';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric)
    where not exists (select 1 from public.compra_itens ci where ci.compra_id = op.compra_id and ci.numero_item = t.numero)) then
    raise exception 'Item não encontrado no edital.' using errcode = 'P0002';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric)
    where t.produto_id is not null
      and not exists (select 1 from public.produtos p where p.id = t.produto_id and p.org_id = op.org_id)) then
    raise exception 'Produto não encontrado no catálogo.' using errcode = 'P0002';
  end if;

  select * into v from public.propostas where oportunidade_id = p_oportunidade for update;
  if not found then
    insert into public.propostas (org_id, oportunidade_id, criado_por)
    values (op.org_id, p_oportunidade, auth.uid())
    returning * into v;
  elsif v.situacao = 'pronta' then
    raise exception 'A proposta está marcada como pronta. Reabra a proposta para alterar.';
  end if;

  delete from public.proposta_itens i
  where i.proposta_id = v.id and not exists (select 1 from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric) where t.numero = i.numero_item);
  get diagnostics v_sairam = row_count;

  select count(*) into v_novos
  from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric)
  where not exists (select 1 from public.proposta_itens i where i.proposta_id = v.id and i.numero_item = t.numero);

  insert into public.proposta_itens as i (
    proposta_id, org_id, numero_item, descricao, quantidade, unidade, valor_estimado, exclusivo_me_epp,
    origem, produto_id, catalogo_preco, catalogo_lance_minimo,
    entra, marca_fabricante, modelo, quantidade_ofertada, valor_unitario, valor_final_minimo)
  select
    v.id, op.org_id, ci.numero_item, ci.descricao, ci.quantidade, ci.unidade, ci.valor_unitario_estimado, ci.exclusivo_me_epp,
    'planilha', p.id, p.preco_proposta, p.lance_minimo,
    true, t.marca_fabricante, t.modelo, t.quantidade_ofertada, t.valor_unitario, t.valor_final_minimo
  from jsonb_to_recordset(v_itens) as t(numero integer, produto_id uuid, marca_fabricante text, modelo text, quantidade_ofertada numeric, valor_unitario numeric, valor_final_minimo numeric)
  join public.compra_itens ci on ci.compra_id = op.compra_id and ci.numero_item = t.numero
  left join public.produtos p on p.id = t.produto_id and p.org_id = op.org_id
  on conflict (proposta_id, numero_item) do update
  set descricao = excluded.descricao,
      quantidade = excluded.quantidade,
      unidade = excluded.unidade,
      valor_estimado = excluded.valor_estimado,
      exclusivo_me_epp = excluded.exclusivo_me_epp,
      -- O item que já estava guarda de onde veio (a triagem, o grupo); só deixa de ser
      -- "completa o grupo" quando a planilha lhe dá um produto.
      origem = case when i.origem = 'grupo' and excluded.produto_id is not null then 'planilha' else i.origem end,
      produto_id = excluded.produto_id,
      catalogo_preco = excluded.catalogo_preco,
      catalogo_lance_minimo = excluded.catalogo_lance_minimo,
      entra = true,
      marca_fabricante = excluded.marca_fabricante,
      modelo = excluded.modelo,
      quantidade_ofertada = excluded.quantidade_ofertada,
      valor_unitario = excluded.valor_unitario,
      valor_final_minimo = excluded.valor_final_minimo;

  update public.propostas
  set planilha_em = now(), planilha_por = auth.uid(),
      planilha_arquivo = nullif(left(btrim(coalesce(p_arquivo, '')), 200), '')
  where id = v.id;

  return jsonb_build_object('proposta', v.id, 'itens', v_total, 'novos', v_novos, 'sairam', v_sairam);
end;
$$;

revoke all on function public.proposta_importar(uuid, jsonb, text) from public, anon;
grant execute on function public.proposta_importar(uuid, jsonb, text) to authenticated;
