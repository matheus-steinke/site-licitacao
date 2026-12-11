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
on conflict (org_id, compra_id) do nothing;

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
