-- Testes da etapa 13.3, entrega 3: o site registra o que a extensão avisou ter feito no portal.
-- Empresa P (dona ...181, membro ...182) e empresa Q (dono ...183). Uma licitação do
-- Compras.gov.br (código 92665805001412026 no link) com proposta da empresa P: itens 1 e 2
-- entram, o item 3 não entra.

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000181', 'dona-portal-p@exemplo.test', now(), '{"nome":"Dona P"}'),
  ('00000000-0000-0000-0000-000000000182', 'membro-portal-p@exemplo.test', now(), '{"nome":"Membro P"}'),
  ('00000000-0000-0000-0000-000000000183', 'dono-portal-q@exemplo.test', now(), '{"nome":"Dono Q"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000181"}';
select public.criar_organizacao('Portal P Ltda', '88999000000511', 'demais') as org_p \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000183"}';
select public.criar_organizacao('Portal Q Ltda', '88999000000600', 'demais') as org_q \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_p', '00000000-0000-0000-0000-000000000182', 'membro', 'Membro P', 'membro-portal-p@exemplo.test');

select id as seg_uro from public.segmentos where slug = 'urologia' \gset
select to_char(date_trunc('hour', now() + interval '10 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_futura \gset
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"66666666000191-1-000141/2026","orgao_cnpj":"66666666000191",
    "orgao_razao_social":"HOSPITAL DA EXTENSAO","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":141,"numero_compra":"141","unidade_codigo":"926658","unidade_nome":"UNIDADE DA EXTENSAO",
    "uf":"MG","municipio":"Belo Horizonte",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de materiais",
    "link_sistema_origem":"https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=92665805001412026",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_futura', :'seg_uro')::jsonb,
  format($$[
    {"numero_item":1,"descricao":"FIO GUIA","quantidade":10,"unidade":"UN","valor_unitario_estimado":160,"valor_total":1600,"segmento_ids":["%1$s"]},
    {"numero_item":2,"descricao":"CATETER","quantidade":20,"unidade":"UN","valor_unitario_estimado":70,"valor_total":1400,"segmento_ids":["%1$s"]},
    {"numero_item":3,"descricao":"SONDA","quantidade":30,"unidade":"UN","valor_unitario_estimado":9,"valor_total":270,"segmento_ids":["%1$s"]}
  ]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra from public.compras where controle_pncp = '66666666000191-1-000141/2026' \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_p', :'compra', 3) returning id as op_p \gset

-- O membro liga o navegador dele; a dona liga o dela.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000182"}';
select public.extensao_gerar_codigo() as codigo_membro \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000181"}';
select public.extensao_gerar_codigo() as codigo_dona \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000183"}';
select public.extensao_gerar_codigo() as codigo_q \gset
reset role;
set local role service_role;
select public.extensao_ligar(:'codigo_membro', 'Chrome do membro', '0.4.0') ->> 'chave' as chave \gset
select public.extensao_ligar(:'codigo_dona', 'Chrome da dona', '0.4.0') ->> 'chave' as chave_dona \gset
select public.extensao_ligar(:'codigo_q', 'Chrome da Q', '0.4.0') ->> 'chave' as chave_q \gset
reset role;

-- ---------------------------------------------------------------------------
-- O selo do item
-- ---------------------------------------------------------------------------
select teste.espera(
  public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') ~ '^[0-9a-f]{32}$'
  and public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') = public.proposta_item_selo(10.000, 150.123400, '  marca   a ', 'rf13a')
  and public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') <> public.proposta_item_selo(10, 150.1235, 'MARCA A', 'RF13A')
  and public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') <> public.proposta_item_selo(11, 150.1234, 'MARCA A', 'RF13A')
  and public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') <> public.proposta_item_selo(10, 150.1234, 'MARCA B', 'RF13A')
  and public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13A') <> public.proposta_item_selo(10, 150.1234, 'MARCA A', 'RF13B')
  and public.proposta_item_selo(null, null, null, null) ~ '^[0-9a-f]{32}$',
  'o selo muda com quantidade, valor, marca ou modelo, e não com zeros à direita, espaços ou maiúsculas');

-- ---------------------------------------------------------------------------
-- Quem pode avisar
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.proposta_portal_registros', 'visitante não lê o registro do portal');
select teste.bloqueia('select 1 from public.proposta_no_portal', 'visitante não lê a situação no portal');
select teste.bloqueia($$select public.extensao_registrar('lsx_x', '92665805001412026', '[]'::jsonb)$$, 'visitante não registra direto no banco');
select teste.bloqueia($$select public.proposta_item_selo(1, 1, 'a', 'b')$$, 'visitante não calcula selo');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000182"}';
select teste.bloqueia(
  format($$select public.extensao_registrar(%L, '92665805001412026', '[{"numero":1,"selo":"%s","como":"gravado"}]'::jsonb)$$, :'chave', repeat('a', 32)),
  'usuário logado não registra direto no banco, nem com a chave na mão');
reset role;

set local role service_role;
select teste.espera(
  public.extensao_registrar('lsx_' || repeat('0', 64), '92665805001412026', '[{"numero":1}]'::jsonb) = '{"ok":false,"motivo":"chave"}'::jsonb
  and public.extensao_registrar('qualquer', '92665805001412026', '[{"numero":1}]'::jsonb) = '{"ok":false,"motivo":"chave"}'::jsonb
  and public.extensao_registrar(null, '92665805001412026', '[{"numero":1}]'::jsonb) = '{"ok":false,"motivo":"chave"}'::jsonb,
  'chave errada, mal formada ou vazia não registra nada');
select teste.espera(
  public.extensao_registrar(:'chave', '92665805001412026', null) = '{"ok":false,"motivo":"pedido"}'::jsonb
  and public.extensao_registrar(:'chave', '92665805001412026', '[]'::jsonb) = '{"ok":false,"motivo":"pedido"}'::jsonb
  and public.extensao_registrar(:'chave', '92665805001412026', '{"numero":1}'::jsonb) = '{"ok":false,"motivo":"pedido"}'::jsonb
  and public.extensao_registrar(:'chave', '92665805001412026',
        (select jsonb_agg(jsonb_build_object('numero', n, 'selo', repeat('a', 32), 'como', 'gravado')) from generate_series(1, 101) n))
      = '{"ok":false,"motivo":"pedido"}'::jsonb,
  'pedido sem itens, que não é lista ou com mais de 100 itens é recusado');
select teste.espera(
  public.extensao_registrar(:'chave', 'abc', '[{"numero":1}]'::jsonb) ->> 'situacao' = 'sem_codigo'
  and public.extensao_registrar(:'chave', '11111105000012026', '[{"numero":1}]'::jsonb) ->> 'situacao' = 'licitacao_desconhecida'
  and public.extensao_registrar(:'chave', '92665805001412026', '[{"numero":1}]'::jsonb) ->> 'situacao' = 'fora_do_quadro',
  'sem código, licitação desconhecida ou fora do quadro: nada a registrar');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000182"}';
select public.decidir_oportunidade(:'op_p', 'aprovada');
reset role;
set local role service_role;
select teste.espera(
  public.extensao_registrar(:'chave', '92665805001412026', '[{"numero":1}]'::jsonb) ->> 'situacao' = 'sem_proposta',
  'licitação aprovada sem proposta: nada a registrar');
reset role;

insert into public.propostas (org_id, oportunidade_id, criado_por)
values (:'org_p', :'op_p', '00000000-0000-0000-0000-000000000182') returning id as proposta \gset
insert into public.proposta_itens
  (proposta_id, org_id, numero_item, descricao, quantidade, origem, entra, marca_fabricante, modelo,
   quantidade_ofertada, valor_unitario, valor_final_minimo)
values
  (:'proposta', :'org_p', 1, 'FIO GUIA', 10, 'manual', true, 'MARCA A / FAB A', 'RF13A', 10, 150.1234, 98),
  (:'proposta', :'org_p', 2, 'CATETER', 20, 'manual', true, 'MARCA B', 'C100', 20, 80, 60),
  (:'proposta', :'org_p', 3, 'SONDA', 30, 'manual', false, 'MARCA C', 'S1', 30, 8, 6);

-- ---------------------------------------------------------------------------
-- A proposta sai com o selo de cada item
-- ---------------------------------------------------------------------------
set local role service_role;
select public.extensao_proposta(:'chave', '92665805001412026', '0.4.0') as r \gset
reset role;
select :'r'::jsonb -> 'proposta' -> 'itens' -> 0 ->> 'selo' as selo_1 \gset
select :'r'::jsonb -> 'proposta' -> 'itens' -> 1 ->> 'selo' as selo_2 \gset
select teste.espera(
  jsonb_array_length(:'r'::jsonb -> 'proposta' -> 'itens') = 2
  and :'selo_1' = public.proposta_item_selo(10, 150.1234, 'MARCA A / FAB A', 'RF13A')
  and :'selo_2' = public.proposta_item_selo(20, 80, 'MARCA B', 'C100')
  and :'selo_1' <> :'selo_2',
  'cada item da proposta leva o selo do que vai para o portal');
select teste.espera(
  position('minimo' in :'r') = 0,
  'o piso continua fora do que vai para a extensão');

-- ---------------------------------------------------------------------------
-- O registro
-- ---------------------------------------------------------------------------
set local role service_role;
select public.extensao_registrar(:'chave', '92665805001412026', format($$[
  {"numero":1,"selo":"%1$s","como":"gravado"},
  {"numero":2,"selo":"%2$s","como":"conferido"},
  {"numero":3,"selo":"%1$s","como":"gravado"},
  {"numero":9,"selo":"%1$s","como":"gravado"},
  {"numero":"1","selo":"%1$s","como":"gravado"},
  {"numero":1,"selo":"XYZ","como":"gravado"},
  {"numero":1,"selo":"%1$s","como":"apagado"},
  {"numero":1.5,"selo":"%1$s","como":"gravado"},
  {"numero":-1,"selo":"%1$s","como":"gravado"},
  "texto solto"
]$$, :'selo_1', :'selo_2')::jsonb, '0.4.0') as r \gset
select teste.espera(
  :'r'::jsonb = '{"ok":true,"situacao":"registrado","gravados":2,"repetidos":0,"ignorados":8}'::jsonb,
  'grava os itens que entram na proposta; item que não entra, fora da proposta ou mal formado é ignorado');
select teste.espera(
  public.extensao_registrar(:'chave', '92665805001412026',
    format($$[{"numero":1,"selo":"%s","como":"gravado"}]$$, :'selo_1')::jsonb)
    = '{"ok":true,"situacao":"registrado","gravados":0,"repetidos":1,"ignorados":0}'::jsonb,
  'o mesmo aviso de novo não grava outra linha');
select teste.espera(
  public.extensao_registrar(:'chave_q', '92665805001412026',
    format($$[{"numero":1,"selo":"%s","como":"gravado"}]$$, :'selo_1')::jsonb) ->> 'situacao' = 'fora_do_quadro',
  'a chave de outra empresa não registra na proposta desta');
reset role;
select teste.espera(
  (select count(*) = 2
      and bool_and(org_id = :'org_p' and user_id = '00000000-0000-0000-0000-000000000182' and pessoa_nome = 'Membro P'
        and ligacao_id is not null and criado_em > now() - interval '1 minute')
      and count(*) filter (where numero_item = 1 and como = 'gravado' and selo = :'selo_1') = 1
      and count(*) filter (where numero_item = 2 and como = 'conferido' and selo = :'selo_2') = 1
   from public.proposta_portal_registros where proposta_id = :'proposta'),
  'o registro guarda quem (a pessoa que ligou o navegador), quando, qual item e como');
select teste.espera(
  not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'proposta_portal_registros'
      and column_name ~ 'valor|preco|quantidade|marca|modelo'),
  'o registro não tem coluna para valor, quantidade, marca ou modelo lidos do portal');

-- ---------------------------------------------------------------------------
-- Quem lê
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000181"}';
select teste.espera(
  (select count(*) from public.proposta_portal_registros) = 2
  and (select count(*) = 2 and bool_and(situacao = 'confere' and pessoa_nome = 'Membro P') from public.proposta_no_portal),
  'quem é da empresa lê o registro e vê os dois itens conferindo');
select teste.bloqueia(
  format($$insert into public.proposta_portal_registros (org_id, proposta_id, numero_item, como, selo) values (%L, %L, 1, 'gravado', %L)$$,
    :'org_p', :'proposta', repeat('a', 32)),
  'ninguém grava no registro direto na tabela');
select teste.bloqueia($$update public.proposta_portal_registros set como = 'conferido'$$, 'ninguém altera o registro');
select teste.bloqueia($$delete from public.proposta_portal_registros$$, 'ninguém apaga o registro');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000183"}';
select teste.espera(
  (select count(*) from public.proposta_portal_registros) = 0 and (select count(*) from public.proposta_no_portal) = 0,
  'outra empresa não vê o registro nem a situação no portal');
reset role;

-- ---------------------------------------------------------------------------
-- A situação de cada item acompanha a proposta e os avisos
-- ---------------------------------------------------------------------------
-- A proposta muda depois do cadastro: o aviso antigo deixa de valer.
update public.proposta_itens set valor_unitario = 149 where proposta_id = :'proposta' and numero_item = 1;
select teste.espera(
  (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 1) = 'proposta_mudou'
  and (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 2) = 'confere',
  'item alterado no site depois do cadastro: a proposta mudou, falta levar de novo ao portal');
-- Um aviso atrasado, com o selo antigo, não faz o item voltar a conferir.
set local role service_role;
select public.extensao_registrar(:'chave_dona', '92665805001412026',
  format($$[{"numero":1,"selo":"%s","como":"conferido"}]$$, :'selo_1')::jsonb) as r \gset
reset role;
select teste.espera(
  (:'r'::jsonb ->> 'gravados')::int = 1
  and (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 1) = 'proposta_mudou',
  'aviso com o selo antigo fica no registro, mas o item continua como proposta mudou');
-- A dona grava de novo, já com o conteúdo novo.
select public.proposta_item_selo(10, 149, 'MARCA A / FAB A', 'RF13A') as selo_1b \gset
set local role service_role;
select public.extensao_registrar(:'chave_dona', '92665805001412026',
  format($$[{"numero":1,"selo":"%s","como":"gravado"}]$$, :'selo_1b')::jsonb) as r \gset
reset role;
select teste.espera(
  (select situacao = 'confere' and como = 'gravado' and pessoa_nome = 'Dona P'
   from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 1),
  'gravado de novo com o conteúdo atual: volta a conferir, com o nome de quem gravou por último');
-- Voltar a proposta ao valor de antes não ressuscita o aviso antigo: vale o último aviso.
update public.proposta_itens set valor_unitario = 150.1234 where proposta_id = :'proposta' and numero_item = 1;
select teste.espera(
  (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 1) = 'proposta_mudou',
  'vale o último aviso, não um aviso antigo com o mesmo selo');
update public.proposta_itens set valor_unitario = 149 where proposta_id = :'proposta' and numero_item = 1;

-- A extensão vê que o valor salvo no portal deixou de ser o da proposta.
set local role service_role;
select public.extensao_registrar(:'chave', '92665805001412026',
  format($$[{"numero":2,"selo":"%s","como":"mudou"}]$$, :'selo_2')::jsonb) as r \gset
reset role;
select teste.espera(
  (select situacao = 'mudou_no_portal' and como = 'mudou'
   from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 2),
  'valor mudado no portal depois do cadastro: o item aparece como mudou no portal');
set local role service_role;
select public.extensao_registrar(:'chave', '92665805001412026',
  format($$[{"numero":2,"selo":"%s","como":"conferido"}]$$, :'selo_2')::jsonb) as r \gset
reset role;
select teste.espera(
  (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 2) = 'confere',
  'conferido de novo depois: volta a conferir');

-- O item sai da proposta.
update public.proposta_itens set entra = false where proposta_id = :'proposta' and numero_item = 2;
select teste.espera(
  (select situacao from public.proposta_no_portal where proposta_id = :'proposta' and numero_item = 2) = 'fora',
  'item que deixou de entrar na proposta aparece como fora');
set local role service_role;
select teste.espera(
  (public.extensao_registrar(:'chave', '92665805001412026',
    format($$[{"numero":2,"selo":"%s","como":"gravado"}]$$, :'selo_2')::jsonb) ->> 'ignorados')::int = 1,
  'aviso de item que não entra mais é ignorado');
reset role;
update public.proposta_itens set entra = true where proposta_id = :'proposta' and numero_item = 2;

-- A contagem "x de y no portal" que a tela faz.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000182"}';
select teste.espera(
  (select count(*) filter (where situacao = 'confere') from public.proposta_no_portal where proposta_id = :'proposta') = 2
  and (select count(*) from public.proposta_itens where proposta_id = :'proposta' and entra) = 2
  and (select count(*) from public.proposta_portal_registros where proposta_id = :'proposta') = 6,
  'x de y no portal: 2 de 2, com 6 avisos no registro');
reset role;

-- ---------------------------------------------------------------------------
-- O registro sobrevive a quem sai e some com a proposta
-- ---------------------------------------------------------------------------
select teste.espera(
  (select count(*) from public.extensao_ligacoes where org_id = :'org_p' and ultimo_uso_em is not null) = 2,
  'registrar conta como uso do navegador');
delete from public.membros where user_id = '00000000-0000-0000-0000-000000000182';
set local role service_role;
select teste.espera(
  public.extensao_registrar(:'chave', '92665805001412026',
    format($$[{"numero":2,"selo":"%s","como":"gravado"}]$$, :'selo_2')::jsonb) = '{"ok":false,"motivo":"chave"}'::jsonb,
  'quem saiu da empresa não registra mais');
reset role;
select teste.espera(
  (select count(*) = 4 and bool_and(pessoa_nome = 'Membro P' and ligacao_id is null)
   from public.proposta_portal_registros
   where proposta_id = :'proposta' and user_id = '00000000-0000-0000-0000-000000000182'),
  'o que a pessoa registrou continua lá, com o nome dela, depois que ela sai');
delete from public.propostas where id = :'proposta';
select teste.espera(
  not exists (select 1 from public.proposta_portal_registros where org_id = :'org_p'),
  'apagar a proposta apaga o registro dela');
