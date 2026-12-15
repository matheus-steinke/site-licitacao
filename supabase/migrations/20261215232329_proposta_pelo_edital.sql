-- Etapa 13.1: aceitar no item da proposta o que o edital diz hoje.
-- A proposta guarda uma cópia do item do edital. Quando o órgão retifica (descrição,
-- quantidade, valor estimado), a tela avisa; esta função traz a versão nova para o item,
-- sem mexer em marca, modelo e valores. A quantidade ofertada acompanha a do edital só
-- quando era igual à antiga (quem ofertou outra quantidade de propósito continua com ela).

create or replace function public.proposta_atualizar_pelo_edital(p_proposta uuid, p_numero integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.propostas%rowtype;
  i public.proposta_itens%rowtype;
  ci public.compra_itens%rowtype;
begin
  v := privado.proposta_para_alterar(p_proposta, true);
  select * into i from public.proposta_itens where proposta_id = p_proposta and numero_item = p_numero for update;
  if not found then
    raise exception 'Item não encontrado na proposta.' using errcode = 'P0002';
  end if;
  select c.* into ci
  from public.compra_itens c
  join public.oportunidades o on o.compra_id = c.compra_id
  where o.id = v.oportunidade_id and c.numero_item = p_numero;
  if not found then
    raise exception 'Item não encontrado no edital.' using errcode = 'P0002';
  end if;

  update public.proposta_itens
  set descricao = ci.descricao,
      quantidade = ci.quantidade,
      unidade = ci.unidade,
      valor_estimado = ci.valor_unitario_estimado,
      exclusivo_me_epp = ci.exclusivo_me_epp,
      quantidade_ofertada = case
        when i.quantidade_ofertada is not distinct from nullif(i.quantidade, 0) then nullif(ci.quantidade, 0)
        else i.quantidade_ofertada
      end
  where proposta_id = p_proposta and numero_item = p_numero;
  update public.propostas set atualizado_em = now() where id = p_proposta;
end;
$$;

revoke all on function public.proposta_atualizar_pelo_edital(uuid, integer) from public, anon;
grant execute on function public.proposta_atualizar_pelo_edital(uuid, integer) to authenticated;
