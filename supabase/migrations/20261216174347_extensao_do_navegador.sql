-- Etapa 13.2: extensão do navegador ligada à empresa por um código, e as declarações padrão da
-- proposta (docs/PROPOSTA-E-DISPUTA.md, seção "Extensão: ligar e mostrar (13.2)").
--
-- A extensão não tem sessão de usuário: ela guarda uma chave própria daquele navegador, obtida
-- em troca de um código que a pessoa gera no site (vale 10 minutos, uma vez só). A senha do
-- gov.br não entra nisso. Quem fala com a extensão é a Edge Function "extensao", com as funções
-- extensao_ligar e extensao_proposta, que só o service_role executa: o visitante (anon)
-- continua sem executar nenhuma função do banco.

-- ---------------------------------------------------------------------------
-- Achar a licitação pelo código que aparece no endereço do Compras.gov.br
-- ---------------------------------------------------------------------------
-- O código de 17 dígitos (UASG + modalidade + número + ano) vem no link do PNCP: "...compra=<código>".
create index compras_codigo_comprasgov_idx
  on public.compras ((substring(link_sistema_origem from 'compra=([0-9]{17})')))
  where link_sistema_origem like '%compra=%';

-- ---------------------------------------------------------------------------
-- Navegadores ligados
-- ---------------------------------------------------------------------------
create table public.extensao_ligacoes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  -- Quem ligou. A ligação vale enquanto a pessoa for da empresa.
  user_id uuid not null,
  -- Como a extensão se apresentou, para a pessoa reconhecer na lista ("Chrome no Windows").
  nome text not null check (char_length(btrim(nome)) between 1 and 60),
  versao text check (versao is null or versao ~ '^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$'),
  criado_em timestamptz not null default now(),
  ultimo_uso_em timestamptz,
  desligado_em timestamptz,
  desligado_por uuid references auth.users (id) on delete set null,
  foreign key (org_id, user_id) references public.membros (org_id, user_id) on delete cascade
);
comment on table public.extensao_ligacoes is
  'Navegadores com a extensão ligada à empresa. A chave de cada um fica em privado.extensao_chaves (só o resumo).';
create index extensao_ligacoes_org_idx on public.extensao_ligacoes (org_id, criado_em desc);
create index extensao_ligacoes_membro_idx on public.extensao_ligacoes (org_id, user_id);
create index extensao_ligacoes_desligado_por_idx on public.extensao_ligacoes (desligado_por) where desligado_por is not null;

alter table public.extensao_ligacoes enable row level security;
create policy "membro lê os navegadores ligados da empresa" on public.extensao_ligacoes
  for select to authenticated using (privado.eh_membro(org_id));
-- O cliente só lê; ligar e desligar passam pelas funções abaixo.
revoke all on table public.extensao_ligacoes from public, anon, authenticated;
grant select on table public.extensao_ligacoes to authenticated;
grant all on table public.extensao_ligacoes to service_role;

-- Só o resumo (sha256) da chave. A chave em si aparece uma vez, na resposta de extensao_ligar.
create table privado.extensao_chaves (
  ligacao_id uuid primary key references public.extensao_ligacoes (id) on delete cascade,
  chave_resumo text not null unique check (chave_resumo ~ '^[0-9a-f]{64}$')
);
alter table privado.extensao_chaves enable row level security;
revoke all on table privado.extensao_chaves from public, anon, authenticated, service_role;

-- Códigos de ligação ainda não usados. Também só o resumo.
create table privado.extensao_codigos (
  codigo_resumo text primary key check (codigo_resumo ~ '^[0-9a-f]{64}$'),
  org_id uuid not null,
  user_id uuid not null,
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null,
  foreign key (org_id, user_id) references public.membros (org_id, user_id) on delete cascade
);
create index extensao_codigos_membro_idx on privado.extensao_codigos (org_id, user_id);
alter table privado.extensao_codigos enable row level security;
revoke all on table privado.extensao_codigos from public, anon, authenticated, service_role;

create or replace function privado.resumo(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_texto, 'UTF8')), 'hex');
$$;
revoke all on function privado.resumo(text) from public, anon, authenticated;

-- O código como a pessoa digita: maiúsculas, sem traço nem espaço.
create or replace function privado.extensao_limpar_codigo(p_codigo text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(upper(coalesce(p_codigo, '')), '[^A-Z0-9]', '', 'g');
$$;
revoke all on function privado.extensao_limpar_codigo(text) from public, anon, authenticated;

-- A pessoa gera o código no site. Vale 10 minutos e uma vez só; gerar outro cancela o anterior.
create or replace function public.extensao_gerar_codigo()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_org uuid;
  -- 32 símbolos, sem I, O, 0 e 1, para não confundir na digitação.
  v_alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_codigo text := '';
  v_posicao integer;
begin
  select m.org_id into v_org from public.membros m where m.user_id = v_user;
  if v_org is null then
    raise exception 'Entre em uma empresa para ligar a extensão.' using errcode = '42501';
  end if;
  if (select count(*) from public.extensao_ligacoes l
      where l.org_id = v_org and l.user_id = v_user and l.desligado_em is null) >= 10 then
    raise exception 'Você já tem 10 navegadores ligados. Desligue um deles antes de ligar outro.';
  end if;

  delete from privado.extensao_codigos c
  where (c.org_id = v_org and c.user_id = v_user) or c.expira_em < now();

  -- 10 símbolos de 5 bits. Os bytes 6 a 9 do uuid têm bits fixos e ficam de fora.
  foreach v_posicao in array array[0, 1, 2, 3, 4, 10, 11, 12, 13, 14] loop
    v_codigo := v_codigo || substr(v_alfabeto, (get_byte(v_bytes, v_posicao) % 32) + 1, 1);
  end loop;

  insert into privado.extensao_codigos (codigo_resumo, org_id, user_id, expira_em)
  values (privado.resumo(v_codigo), v_org, v_user, now() + interval '10 minutes');

  return substr(v_codigo, 1, 5) || '-' || substr(v_codigo, 6, 5);
end;
$$;

-- Quem ligou desliga o próprio navegador; o responsável desliga o de qualquer pessoa.
create or replace function public.extensao_desligar(p_ligacao uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_ligacao public.extensao_ligacoes;
begin
  select * into v_ligacao from public.extensao_ligacoes l where l.id = p_ligacao;
  if v_ligacao.id is null or not privado.eh_membro(v_ligacao.org_id) then
    raise exception 'Navegador não encontrado.' using errcode = '42501';
  end if;
  if v_ligacao.user_id <> v_user and not privado.eh_dono(v_ligacao.org_id) then
    raise exception 'Só quem ligou ou o responsável pela empresa desliga este navegador.' using errcode = '42501';
  end if;
  delete from privado.extensao_chaves k where k.ligacao_id = p_ligacao;
  update public.extensao_ligacoes l
  set desligado_em = coalesce(l.desligado_em, now()), desligado_por = coalesce(l.desligado_por, v_user)
  where l.id = p_ligacao;
end;
$$;

-- A extensão troca o código pela chave. Só a Edge Function chama.
-- Resposta: {"ok":true,"chave":...,"empresa":...,"pessoa":...} ou {"ok":false,"motivo":"codigo"}.
create or replace function public.extensao_ligar(p_codigo text, p_nome text, p_versao text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text := privado.extensao_limpar_codigo(p_codigo);
  v_nome text := left(btrim(regexp_replace(coalesce(p_nome, ''), '[[:cntrl:]]', '', 'g')), 60);
  v_versao text := case when p_versao ~ '^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$' then p_versao end;
  v_linha privado.extensao_codigos;
  v_chave text;
  v_ligacao uuid;
begin
  if char_length(v_codigo) <> 10 then
    return jsonb_build_object('ok', false, 'motivo', 'codigo');
  end if;
  -- O código sai da tabela ao ser usado: vale uma vez.
  delete from privado.extensao_codigos c
  where c.codigo_resumo = privado.resumo(v_codigo)
  returning * into v_linha;
  if v_linha.codigo_resumo is null or v_linha.expira_em < now() then
    return jsonb_build_object('ok', false, 'motivo', 'codigo');
  end if;
  if v_nome = '' then
    v_nome := 'Navegador';
  end if;

  v_chave := 'lsx_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.extensao_ligacoes (org_id, user_id, nome, versao)
  values (v_linha.org_id, v_linha.user_id, v_nome, v_versao)
  returning id into v_ligacao;
  insert into privado.extensao_chaves (ligacao_id, chave_resumo) values (v_ligacao, privado.resumo(v_chave));

  return jsonb_build_object(
    'ok', true,
    'chave', v_chave,
    'empresa', (select o.razao_social from public.organizacoes o where o.id = v_linha.org_id),
    'pessoa', (select m.nome from public.membros m where m.org_id = v_linha.org_id and m.user_id = v_linha.user_id));
end;
$$;

-- A proposta da empresa para a licitação que está aberta no portal. Só a Edge Function chama.
-- O valor final mínimo (piso) não sai daqui: o portal não tem campo para ele na proposta.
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
            'modelo', i.modelo) order by i.numero_item)
        from public.proposta_itens i
        where i.proposta_id = v_proposta.id and i.entra), '[]'::jsonb)));
end;
$$;

revoke all on function public.extensao_gerar_codigo() from public, anon;
revoke all on function public.extensao_desligar(uuid) from public, anon;
grant execute on function public.extensao_gerar_codigo() to authenticated;
grant execute on function public.extensao_desligar(uuid) to authenticated;
revoke all on function public.extensao_ligar(text, text, text) from public, anon, authenticated;
revoke all on function public.extensao_proposta(text, text, text) from public, anon, authenticated;
grant execute on function public.extensao_ligar(text, text, text) to service_role;
grant execute on function public.extensao_proposta(text, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- Declarações padrão da proposta
-- ---------------------------------------------------------------------------
-- Decisão do dono do projeto (16/12/2026): a empresa guarda a resposta padrão de cada declaração
-- da tela de proposta do portal, a extensão marca seguindo esse padrão (parte 13.3) e o site
-- registra quem autorizou e quando.
create table public.proposta_declaracoes (
  org_id uuid primary key references public.organizacoes (id) on delete cascade,
  -- Termo de Aceitação (as nove declarações da tela de proposta): a extensão pode marcar todas?
  aceitar_termo boolean not null default false,
  -- Texto do termo que a pessoa leu ao autorizar. Se a tela do portal mostrar outro, não marca.
  termo_versao text not null check (termo_versao ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  -- Desempate (art. 60 da Lei 14.133): true = Sim, false = Não, nulo = a extensão não marca.
  equidade boolean,
  integridade boolean,
  autorizado_por uuid references auth.users (id) on delete set null,
  autorizado_nome text,
  autorizado_em timestamptz not null default now()
);
comment on table public.proposta_declaracoes is
  'Resposta padrão da empresa às declarações da tela de proposta do Compras.gov.br, autorizada pelo responsável.';
create index proposta_declaracoes_autorizado_por_idx on public.proposta_declaracoes (autorizado_por) where autorizado_por is not null;

-- Cada vez que o padrão muda fica uma linha: quem, quando e o quê.
create table public.proposta_declaracoes_historico (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizacoes (id) on delete cascade,
  aceitar_termo boolean not null,
  termo_versao text not null,
  equidade boolean,
  integridade boolean,
  autorizado_por uuid references auth.users (id) on delete set null,
  autorizado_nome text,
  autorizado_em timestamptz not null default now()
);
comment on table public.proposta_declaracoes_historico is
  'Registro de cada autorização das declarações padrão: quem autorizou, quando e o que ficou valendo.';
create index proposta_declaracoes_historico_org_idx on public.proposta_declaracoes_historico (org_id, id desc);
create index proposta_declaracoes_historico_autorizado_por_idx on public.proposta_declaracoes_historico (autorizado_por) where autorizado_por is not null;

alter table public.proposta_declaracoes enable row level security;
alter table public.proposta_declaracoes_historico enable row level security;
create policy "membro lê as declarações padrão da empresa" on public.proposta_declaracoes
  for select to authenticated using (privado.eh_membro(org_id));
create policy "membro lê o registro das declarações da empresa" on public.proposta_declaracoes_historico
  for select to authenticated using (privado.eh_membro(org_id));
revoke all on table public.proposta_declaracoes, public.proposta_declaracoes_historico from public, anon, authenticated;
grant select on table public.proposta_declaracoes, public.proposta_declaracoes_historico to authenticated;
grant all on table public.proposta_declaracoes, public.proposta_declaracoes_historico to service_role;

-- Só o responsável pela empresa autoriza: são declarações legais da empresa.
create or replace function public.proposta_declaracoes_salvar(
  p_aceitar_termo boolean, p_equidade boolean, p_integridade boolean, p_termo_versao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_org uuid := privado.org_do_dono();
  v_user uuid := (select auth.uid());
  v_nome text;
begin
  if v_org is null then
    raise exception 'Só o responsável pela empresa autoriza as declarações.' using errcode = '42501';
  end if;
  if p_aceitar_termo is null then
    raise exception 'Diga se a extensão pode marcar o Termo de Aceitação.';
  end if;
  if p_termo_versao is null or p_termo_versao !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Versão do termo inválida.';
  end if;
  select m.nome into v_nome from public.membros m where m.org_id = v_org and m.user_id = v_user;

  insert into public.proposta_declaracoes as d
    (org_id, aceitar_termo, termo_versao, equidade, integridade, autorizado_por, autorizado_nome, autorizado_em)
  values (v_org, p_aceitar_termo, p_termo_versao, p_equidade, p_integridade, v_user, v_nome, now())
  on conflict (org_id) do update
  set aceitar_termo = excluded.aceitar_termo,
      termo_versao = excluded.termo_versao,
      equidade = excluded.equidade,
      integridade = excluded.integridade,
      autorizado_por = excluded.autorizado_por,
      autorizado_nome = excluded.autorizado_nome,
      autorizado_em = excluded.autorizado_em;

  insert into public.proposta_declaracoes_historico
    (org_id, aceitar_termo, termo_versao, equidade, integridade, autorizado_por, autorizado_nome)
  values (v_org, p_aceitar_termo, p_termo_versao, p_equidade, p_integridade, v_user, v_nome);
end;
$$;
revoke all on function public.proposta_declaracoes_salvar(boolean, boolean, boolean, text) from public, anon;
grant execute on function public.proposta_declaracoes_salvar(boolean, boolean, boolean, text) to authenticated;
