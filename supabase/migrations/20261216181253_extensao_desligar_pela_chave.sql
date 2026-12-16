-- Etapa 13.2 (entrega 2): a própria extensão desliga o navegador ("Desligar este navegador").
-- A chave some do banco na hora; a linha fica em extensao_ligacoes com quem e quando.
-- Só a Edge Function "extensao" chama (service_role), como extensao_ligar e extensao_proposta.
create or replace function public.extensao_desligar_pela_chave(p_chave text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ligacao public.extensao_ligacoes;
begin
  if p_chave is null or p_chave !~ '^lsx_[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;
  select l.* into v_ligacao
  from privado.extensao_chaves k
  join public.extensao_ligacoes l on l.id = k.ligacao_id
  where k.chave_resumo = privado.resumo(p_chave);
  if v_ligacao.id is null then
    return jsonb_build_object('ok', false, 'motivo', 'chave');
  end if;
  delete from privado.extensao_chaves k where k.ligacao_id = v_ligacao.id;
  -- Quem desliga pela extensão é quem ligou: a chave só existe naquele navegador.
  update public.extensao_ligacoes l
  set desligado_em = coalesce(l.desligado_em, now()), desligado_por = coalesce(l.desligado_por, v_ligacao.user_id)
  where l.id = v_ligacao.id;
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.extensao_desligar_pela_chave(text) from public, anon, authenticated;
grant execute on function public.extensao_desligar_pela_chave(text) to service_role;
