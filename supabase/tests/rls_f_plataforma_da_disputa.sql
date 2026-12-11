-- Testes do ajuste "plataforma da disputa": a lista de oportunidades e a busca devolvem o link
-- do sistema de origem da licitação. Roda depois dos anteriores e usa o que o rls_e deixou:
-- a empresa M (dono ...f1), a empresa N (dono ...f3) e as licitações B e C do "HOSPITAL DO CHAT".

select id as org_m from public.organizacoes where cnpj = '66777888000105' \gset
select id as compra_b from public.compras where controle_pncp = '22222222000191-1-000022/2026' \gset
select id as compra_c from public.compras where controle_pncp = '22222222000191-1-000023/2026' \gset

update public.compras set link_sistema_origem = 'https://licitanet.com.br/sessao/208313' where id = :'compra_b';
update public.compras set link_sistema_origem = null where id = :'compra_c';
insert into public.oportunidades (org_id, compra_id, prioridade, score)
values (:'org_m', :'compra_b', 1, 10), (:'org_m', :'compra_c', 1, 10)
on conflict (org_id, compra_id) do update set prioridade = 1;

-- Quem não está logado continua sem ler a lista e sem buscar.
set local role anon;
select teste.bloqueia('select link_sistema_origem from public.oportunidades_lista', 'visitante não lê a plataforma pela lista de oportunidades');
select teste.bloqueia(format($$select public.buscar_licitacoes(%L, 'cateteres')$$, :'org_m'), 'visitante continua sem buscar licitações');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';

select teste.espera(
  (select link_sistema_origem = 'https://licitanet.com.br/sessao/208313' from public.oportunidades_lista where compra_id = :'compra_b'),
  'a lista de oportunidades traz o link do portal da disputa');
select teste.espera(
  (select link_sistema_origem is null from public.oportunidades_lista where compra_id = :'compra_c'),
  'e traz vazio quando o órgão não informou o link');

select public.buscar_licitacoes(:'org_m', 'cateteres', p_limite => 100) as r \gset
select teste.espera(
  (select l ->> 'link_sistema_origem' = 'https://licitanet.com.br/sessao/208313'
   from jsonb_array_elements(:'r'::jsonb -> 'linhas') l where l ->> 'id' = :'compra_b'),
  'a busca traz o link do portal da disputa em cada linha');
select teste.espera(
  (select l ? 'link_sistema_origem' and l ->> 'link_sistema_origem' is null
   from jsonb_array_elements(:'r'::jsonb -> 'linhas') l where l ->> 'id' = :'compra_c'),
  'e a chave vem vazia quando não há link');

-- Outra empresa não vê as oportunidades da M pela lista (a view segue a RLS de quem consulta).
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select teste.espera(
  (select count(*) from public.oportunidades_lista where org_id = :'org_m') = 0,
  'outra empresa não lê a plataforma das oportunidades da M');
reset role;

-- ---------------------------------------------------------------------------
-- Quem publicou no PNCP (para as licitações sem link)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select teste.bloqueia('select public.coletor_publicadores_pendentes(10)', 'cliente não lê a fila de quem publicou');
select teste.bloqueia(format('select public.coletor_gravar_publicador(%L, %L)', :'compra_c', 'Invasor'), 'cliente não grava quem publicou');
select teste.bloqueia(format('update public.compras set publicado_por = %L where id = %L', 'Invasor', :'compra_c'), 'cliente não altera a licitação');
reset role;
set local role anon;
select teste.bloqueia('select public.coletor_publicadores_pendentes(10)', 'visitante não lê a fila de quem publicou');
reset role;

set local role service_role;
select public.coletor_publicadores_pendentes(1000) as fila \gset
select teste.espera(
  exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') l where l ->> 'compra_id' = :'compra_c')
  and not exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') l where l ->> 'compra_id' = :'compra_b')
  and (:'fila'::jsonb ->> 'restantes')::int >= 1,
  'a fila traz a licitação sem link e deixa de fora a que tem link');
select teste.espera(
  (select l ->> 'orgao_cnpj' = '22222222000191' and (l ->> 'ano')::int = 2026 and (l ->> 'sequencial')::int = 23
   from jsonb_array_elements(:'fila'::jsonb -> 'compras') l where l ->> 'compra_id' = :'compra_c'),
  'cada linha da fila traz o que a consulta ao PNCP precisa (CNPJ, ano e sequencial)');
select teste.espera(
  exists (
    select 1 from public.oportunidades o
    where o.compra_id = (:'fila'::jsonb #>> '{compras,0,compra_id}')::uuid and o.prioridade > 0),
  'licitação que já é oportunidade de alguma empresa vem primeiro na fila');
select public.coletor_gravar_publicador(:'compra_c', '   Secretaria de   Estado da Saúde ');
select teste.espera(
  (select publicado_por = 'Secretaria de Estado da Saúde' and publicado_por_em is not null from public.compras where id = :'compra_c'),
  'grava quem publicou, sem espaços sobrando, e a hora da consulta');
select teste.espera(
  not exists (select 1 from jsonb_array_elements(public.coletor_publicadores_pendentes(1000) -> 'compras') l where l ->> 'compra_id' = :'compra_c'),
  'depois de consultada, a licitação sai da fila');
reset role;

-- Consultada sem nome: fica vazio e não volta para a fila.
update public.compras set publicado_por = null, publicado_por_em = null where id = :'compra_c';
set local role service_role;
select public.coletor_gravar_publicador(:'compra_c', '  ');
select teste.espera(
  (select publicado_por is null and publicado_por_em is not null from public.compras where id = :'compra_c')
  and not exists (select 1 from jsonb_array_elements(public.coletor_publicadores_pendentes(1000) -> 'compras') l where l ->> 'compra_id' = :'compra_c'),
  'PNCP sem o nome de quem publicou: fica vazio e não entra de novo na fila');
select public.coletor_gravar_publicador(:'compra_c', 'IPM Sistemas');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select teste.espera(
  (select publicado_por = 'IPM Sistemas' and link_sistema_origem is null from public.oportunidades_lista where compra_id = :'compra_c'),
  'a lista de oportunidades traz quem publicou');
select teste.espera(
  (select l ->> 'publicado_por' = 'IPM Sistemas'
   from jsonb_array_elements(public.buscar_licitacoes(:'org_m', 'cateteres', p_limite => 100) -> 'linhas') l where l ->> 'id' = :'compra_c'),
  'a busca traz quem publicou em cada linha');
reset role;
