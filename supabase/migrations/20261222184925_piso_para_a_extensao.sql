-- Etapa 13.4: a extensão acompanha a sala de disputa do Compras.gov.br e mostra, ao lado do
-- melhor valor de cada item, o valor final mínimo (piso) que a empresa definiu no site
-- (decisão do dono do projeto em 22/12/2026). Para isso, o piso passa a ir para a extensão:
-- só com a proposta marcada como pronta, só nos itens que entram na proposta e têm piso.
-- Proposta em preparo continua indo sem piso.
--
-- Nada novo é guardado. A função continua liberada só para o serviço da extensão
-- (service_role), e a extensão não devolve ao site nada do que lê na sala.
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
    -- O padrão das declarações autorizado pelo responsável (nulo enquanto ninguém autorizou).
    'declaracoes', (
      select jsonb_build_object(
        'aceitar_termo', d.aceitar_termo,
        'termo_versao', d.termo_versao,
        'equidade', d.equidade,
        'integridade', d.integridade,
        'autorizado_nome', d.autorizado_nome,
        'autorizado_em', d.autorizado_em)
      from public.proposta_declaracoes d
      where d.org_id = v_ligacao.org_id),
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
            'selo', public.proposta_item_selo(i.quantidade_ofertada, i.valor_unitario, i.marca_fabricante, i.modelo))
            -- O piso só acompanha a proposta pronta, e só o item que tem piso.
            || case when v_proposta.situacao = 'pronta' and i.valor_final_minimo is not null
                 then jsonb_build_object('valor_final_minimo', i.valor_final_minimo)
                 else '{}'::jsonb end
            order by i.numero_item)
        from public.proposta_itens i
        where i.proposta_id = v_proposta.id and i.entra), '[]'::jsonb)));
end;
$$;
revoke all on function public.extensao_proposta(text, text, text) from public, anon, authenticated;
grant execute on function public.extensao_proposta(text, text, text) to service_role;
