-- Etapa 12, parte 2: o que a tela do quadro lê (view quadro_cartoes) e a edição dos campos
-- do cartão (próxima ação, prazo, responsável, valor ganho, datas da ata e observações).

-- Os cartões do quadro: a oportunidade aprovada com o status, a coluna, o responsável e os
-- dados da licitação. security_invoker: valem as políticas das tabelas de origem.
create view public.quadro_cartoes
with (security_invoker = true)
as
select
  o.id, o.org_id, o.compra_id, o.status as situacao,
  o.quadro_status_id as status_id, s.nome as status_nome, s.etapa_id, s.resultado,
  o.proxima_acao, o.prazo_acao, s.acao_padrao,
  o.responsavel_id, coalesce(m.nome, m.email) as responsavel_nome,
  o.valor_ganho, o.ata_assinatura, o.ata_renovacao, o.ata_vigencia, o.observacoes,
  o.itens_compativeis, o.itens_a_verificar,
  c.controle_pncp, c.orgao_cnpj, c.ano, c.sequencial, c.numero_compra, c.processo,
  c.unidade_codigo, c.unidade_nome, c.uf, c.municipio, c.modalidade_nome, c.objeto,
  c.situacao_id, c.data_disputa, c.link_sistema_origem, c.exemplo,
  g.razao_social as orgao_nome
from public.oportunidades o
join public.quadro_status s on s.id = o.quadro_status_id
join public.compras c on c.id = o.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj
left join public.membros m on m.org_id = o.org_id and m.user_id = o.responsavel_id;

comment on view public.quadro_cartoes is
  'Cartões do quadro: oportunidades aprovadas, ganhas ou perdidas, com status, coluna e licitação.';

revoke all on table public.quadro_cartoes from public, anon, authenticated;
grant select on table public.quadro_cartoes to authenticated, service_role;

-- Altera campos do cartão. Só mexe nas chaves presentes em p_campos; valor nulo ou vazio
-- limpa o campo. Qualquer membro da empresa pode.
--   {"proxima_acao": "...", "prazo_acao": "AAAA-MM-DD", "responsavel_id": "uuid",
--    "valor_ganho": 1234.56, "ata_assinatura": "...", "ata_renovacao": "...",
--    "ata_vigencia": "...", "observacoes": "..."}
create or replace function public.quadro_atualizar_cartao(p_oportunidade uuid, p_campos jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  op public.oportunidades%rowtype;
  s public.quadro_status%rowtype;
  v_chave text;
  v_responsavel uuid;
  v_disputa timestamptz;
begin
  select * into op from public.oportunidades where id = p_oportunidade for update;
  if not found or not privado.eh_membro(op.org_id) then
    raise exception 'Oportunidade não encontrada.' using errcode = 'P0002';
  end if;
  if op.quadro_status_id is null then
    raise exception 'Só licitações aprovadas ficam no quadro.';
  end if;
  if p_campos is null or jsonb_typeof(p_campos) <> 'object' then
    raise exception 'Dados inválidos.';
  end if;
  for v_chave in select jsonb_object_keys(p_campos) loop
    if v_chave not in ('proxima_acao', 'prazo_acao', 'responsavel_id', 'valor_ganho',
                       'ata_assinatura', 'ata_renovacao', 'ata_vigencia', 'observacoes') then
      raise exception 'Campo desconhecido: %.', v_chave;
    end if;
  end loop;

  if p_campos ? 'responsavel_id' then
    v_responsavel := nullif(p_campos ->> 'responsavel_id', '')::uuid;
    if v_responsavel is not null
       and not exists (select 1 from public.membros m where m.org_id = op.org_id and m.user_id = v_responsavel) then
      raise exception 'O responsável precisa ser uma pessoa da empresa.';
    end if;
    op.responsavel_id := v_responsavel;
  end if;
  if p_campos ? 'proxima_acao' then
    op.proxima_acao := nullif(left(btrim(coalesce(p_campos ->> 'proxima_acao', '')), 500), '');
  end if;
  if p_campos ? 'prazo_acao' then
    op.prazo_acao := nullif(p_campos ->> 'prazo_acao', '')::date;
  end if;
  if p_campos ? 'valor_ganho' then
    op.valor_ganho := nullif(p_campos ->> 'valor_ganho', '')::numeric(18, 2);
    if op.valor_ganho < 0 then
      raise exception 'O valor ganho não pode ser negativo.';
    end if;
  end if;
  if p_campos ? 'ata_assinatura' then
    op.ata_assinatura := nullif(p_campos ->> 'ata_assinatura', '')::date;
  end if;
  if p_campos ? 'ata_renovacao' then
    op.ata_renovacao := nullif(p_campos ->> 'ata_renovacao', '')::date;
  end if;
  if p_campos ? 'ata_vigencia' then
    op.ata_vigencia := nullif(p_campos ->> 'ata_vigencia', '')::date;
  end if;
  if p_campos ? 'observacoes' then
    op.observacoes := nullif(left(btrim(coalesce(p_campos ->> 'observacoes', '')), 4000), '');
  end if;

  -- Mudou a data da ata e o prazo do status é um ciclo a partir dela: o prazo acompanha,
  -- enquanto a ação for a padrão e ninguém estiver gravando outro prazo agora.
  if (p_campos ? 'ata_assinatura' or p_campos ? 'ata_renovacao') and not (p_campos ? 'prazo_acao') then
    select * into s from public.quadro_status where id = op.quadro_status_id;
    if s.prazo_tipo in ('ciclo_da_assinatura_da_ata', 'ciclo_da_renovacao_da_ata')
       and op.proxima_acao is not distinct from s.acao_padrao then
      select data_disputa into v_disputa from public.compras where id = op.compra_id;
      op.prazo_acao := privado.quadro_prazo(
        s.prazo_tipo, s.prazo_dias,
        (now() at time zone 'America/Sao_Paulo')::date,
        (v_disputa at time zone 'America/Sao_Paulo')::date,
        op.ata_assinatura, op.ata_renovacao);
    end if;
  end if;

  update public.oportunidades
  set proxima_acao = op.proxima_acao, prazo_acao = op.prazo_acao, responsavel_id = op.responsavel_id,
      valor_ganho = op.valor_ganho, ata_assinatura = op.ata_assinatura, ata_renovacao = op.ata_renovacao,
      ata_vigencia = op.ata_vigencia, observacoes = op.observacoes
  where id = p_oportunidade;

  return jsonb_build_object(
    'oportunidade_id', op.id, 'proxima_acao', op.proxima_acao, 'prazo_acao', op.prazo_acao,
    'responsavel_id', op.responsavel_id, 'valor_ganho', op.valor_ganho,
    'ata_assinatura', op.ata_assinatura, 'ata_renovacao', op.ata_renovacao,
    'ata_vigencia', op.ata_vigencia, 'observacoes', op.observacoes);
end;
$$;

revoke all on function public.quadro_atualizar_cartao(uuid, jsonb) from public, anon;
grant execute on function public.quadro_atualizar_cartao(uuid, jsonb) to authenticated;
