-- Testes da etapa 13.1: proposta preparada no site.
-- Empresa P (dona ...91, membro ...92) e empresa S (dono ...93). Uma licitação com 4 itens:
-- dois casados pela triagem (um "compatível", um "verificar"), um exclusivo ME/EPP e um solto.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000091', 'dona-p@exemplo.test', now(), '{"nome":"Dona P"}'),
  ('00000000-0000-0000-0000-000000000092', 'membro-p@exemplo.test', now(), '{"nome":"Membro P"}'),
  ('00000000-0000-0000-0000-000000000093', 'dono-s@exemplo.test', now(), '{"nome":"Dono S"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000091"}';
select public.criar_organizacao('Proposta P Ltda', '88999000000198', 'demais') as org_p \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select public.criar_organizacao('Proposta S Ltda', '88999000000279', 'demais') as org_s \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_p', '00000000-0000-0000-0000-000000000092', 'membro', 'Membro P', 'membro-p@exemplo.test');

insert into public.produtos (org_id, codigo, referencia, nome, preco_proposta, lance_minimo, marca, fabricante)
values (:'org_p', 'P1', 'C100A', 'Cateter duplo J 6Fr x 26 cm', 150, 98, 'UROLLINE', 'WESEEMED') returning id as produto_1 \gset
insert into public.produtos (org_id, codigo, referencia, nome, preco_proposta, lance_minimo)
values (:'org_p', 'P2', 'RF13A', 'Fio guia hidrofílico', 80, 60) returning id as produto_2 \gset
insert into public.produtos (org_id, codigo, referencia, nome, preco_proposta, lance_minimo, marca)
values (:'org_s', 'S1', 'XS', 'Produto da outra empresa', 10, 5, 'OUTRA') returning id as produto_s \gset

select to_char(date_trunc('hour', now() + interval '10 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_futura \gset
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"55555555000191-1-000131/2026","orgao_cnpj":"55555555000191",
    "orgao_razao_social":"HOSPITAL DA PROPOSTA","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":131,"numero_compra":"131","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de materiais de urologia",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_futura', :'seg_uro')::jsonb,
  format($$[
    {"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":160,"valor_total":1600,"segmento_ids":["%1$s"]},
    {"numero_item":2,"descricao":"FIO GUIA HIDROFILICO","quantidade":20,"unidade":"UN","valor_unitario_estimado":70,"valor_total":1400,"segmento_ids":["%1$s"]},
    {"numero_item":3,"descricao":"CATETER DUPLO J 4,8FR","quantidade":5,"unidade":"UN","valor_unitario_estimado":160,"valor_total":800,"exclusivo_me_epp":true,"segmento_ids":["%1$s"]},
    {"numero_item":4,"descricao":"SERINGA 10 ML","quantidade":0,"unidade":"UN","segmento_ids":[]}
  ]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra from public.compras where controle_pncp = '55555555000191-1-000131/2026' \gset
select id as item_1 from public.compra_itens where compra_id = :'compra' and numero_item = 1 \gset
select id as item_2 from public.compra_itens where compra_id = :'compra' and numero_item = 2 \gset
select id as item_3 from public.compra_itens where compra_id = :'compra' and numero_item = 3 \gset

insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_p', :'compra', 3) returning id as op_p \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_s', :'compra', 1) returning id as op_s \gset
insert into public.oportunidade_itens (oportunidade_id, org_id, item_id, produto_id, nivel, score) values
  (:'op_p', :'org_p', :'item_1', :'produto_1', 'compativel', 95),
  (:'op_p', :'org_p', :'item_2', :'produto_2', 'verificar', 55),
  (:'op_p', :'org_p', :'item_3', :'produto_1', 'compativel', 90);

-- ---------------------------------------------------------------------------
-- Quem prepara
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.propostas', 'visitante não lê propostas');
select teste.bloqueia('select 1 from public.proposta_itens', 'visitante não lê itens de proposta');
select teste.bloqueia('select 1 from public.propostas_resumo', 'visitante não lê o resumo das propostas');
select teste.bloqueia(format($$select public.proposta_preparar(%L)$$, :'op_p'), 'visitante não prepara proposta');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select teste.falha_com(
  format($$select public.proposta_preparar(%L)$$, :'op_p'),
  'Só licitações aprovadas', 'licitação que não foi aprovada não tem proposta');
select public.decidir_oportunidade(:'op_p', 'aprovada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select teste.falha_com(
  format($$select public.proposta_preparar(%L)$$, :'op_p'),
  'não encontrada', 'usuário de outra empresa não prepara a proposta');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select public.proposta_preparar(:'op_p') as proposta \gset
select public.proposta_preparar(:'op_p') as de_novo \gset
select teste.espera(
  :'de_novo' = :'proposta' and (select count(*) from public.propostas) = 1,
  'preparar de novo devolve a mesma proposta, sem duplicar');
select teste.espera(
  (select situacao = 'rascunho' and criado_por = '00000000-0000-0000-0000-000000000092' and pronta_em is null
   from public.propostas where id = :'proposta'),
  'a proposta nasce como rascunho, com quem preparou');
select teste.espera(
  (select count(*) = 3 and bool_and(origem = 'triagem') from public.proposta_itens where proposta_id = :'proposta'),
  'entram os itens que a triagem casou com o catálogo (o item solto fica de fora)');
select teste.espera(
  (select entra and nivel = 'compativel' and marca_fabricante = 'UROLLINE / WESEEMED' and modelo = 'C100A'
          and valor_unitario = 150 and valor_final_minimo = 98 and quantidade_ofertada = 10
          and valor_estimado = 160 and catalogo_preco = 150 and catalogo_lance_minimo = 98
          and descricao = 'CATETER DUPLO J 6FR'
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1),
  'item compatível: entra, com marca / fabricante, modelo (referência), preço e piso do catálogo');
select teste.espera(
  (select not entra and nivel = 'verificar' and marca_fabricante is null and modelo = 'RF13A' and valor_unitario = 80
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 2),
  'item "verificar" vem preenchido, mas desmarcado; produto sem marca fica sem marca');
select teste.espera(
  (select not entra and exclusivo_me_epp from public.proposta_itens where proposta_id = :'proposta' and numero_item = 3),
  'item exclusivo ME/EPP fica fora por padrão em empresa que não é ME/EPP');
select teste.espera(
  (select itens = 3 and itens_que_entram = 1 and valor_total = 1500 and situacao = 'rascunho'
   from public.propostas_resumo where oportunidade_id = :'op_p'),
  'resumo: itens, itens que entram e valor total (quantidade × valor unitário)');

-- ---------------------------------------------------------------------------
-- Só as funções gravam
-- ---------------------------------------------------------------------------
select teste.bloqueia(
  format($$update public.proposta_itens set valor_unitario = 1 where proposta_id = %L$$, :'proposta'),
  'cliente não altera item direto na tabela');
select teste.bloqueia(
  format($$update public.propostas set situacao = 'pronta', pronta_em = now() where id = %L$$, :'proposta'),
  'cliente não marca como pronta direto na tabela');
select teste.bloqueia(format($$delete from public.propostas where id = %L$$, :'proposta'), 'cliente não apaga proposta direto na tabela');
select teste.bloqueia(
  format($$insert into public.propostas (org_id, oportunidade_id) values (%L, %L)$$, :'org_p', :'op_p'),
  'cliente não cria proposta direto na tabela');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select teste.espera(
  (select count(*) from public.propostas) = 0 and (select count(*) from public.proposta_itens) = 0
  and (select count(*) from public.propostas_resumo) = 0,
  'outra empresa não lê a proposta, os itens nem o resumo');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 1, '{"valor_unitario": 1}')$$, :'proposta'),
  'não encontrada', 'outra empresa não altera item');
select teste.falha_com(
  format($$select public.proposta_adicionar_itens(%L, array[4])$$, :'proposta'),
  'não encontrada', 'nem inclui item');
select teste.falha_com(
  format($$select public.proposta_remover_item(%L, 1)$$, :'proposta'), 'não encontrada', 'nem tira item');
select teste.falha_com(
  format($$select public.proposta_marcar(%L, true)$$, :'proposta'), 'não encontrada', 'nem marca como pronta');

-- ---------------------------------------------------------------------------
-- Alterar um item
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select public.proposta_salvar_item(:'proposta', 2,
  '{"entra": true, "marca_fabricante": "  ENDOSURG / ENDOSURG  ", "valor_unitario": 75.5, "valor_final_minimo": 61}') as salvo \gset
select teste.espera(
  (:'salvo'::jsonb ->> 'entra')::boolean and :'salvo'::jsonb ->> 'marca_fabricante' = 'ENDOSURG / ENDOSURG'
  and (:'salvo'::jsonb ->> 'valor_unitario')::numeric = 75.5 and (:'salvo'::jsonb ->> 'valor_final_minimo')::numeric = 61
  and :'salvo'::jsonb ->> 'modelo' = 'RF13A',
  'membro altera só os campos enviados; o resto fica como estava');
select teste.espera(
  (select catalogo_preco = 80 and catalogo_lance_minimo = 60 from public.proposta_itens where proposta_id = :'proposta' and numero_item = 2),
  'o que o catálogo dizia continua guardado, para a tela avisar a diferença');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 2, '{"valor_unitario": -1}')$$, :'proposta'),
  'negativo', 'valor negativo é recusado');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 2, '{"quantidade_ofertada": 0}')$$, :'proposta'),
  'maior que zero', 'quantidade zero é recusada');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 2, '{"org_id": "x"}')$$, :'proposta'),
  'Campo desconhecido', 'campo que não é da proposta é recusado');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 9, '{"entra": true}')$$, :'proposta'),
  'não encontrado', 'item que não está na proposta não é alterado');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 2, '{"produto_id": "%s"}')$$, :'proposta', :'produto_s'),
  'não encontrado', 'produto de outra empresa não entra na proposta');

-- Trocar o produto traz os dados do catálogo de novo.
select public.proposta_salvar_item(:'proposta', 2, format('{"produto_id": "%s"}', :'produto_1')::jsonb) as trocado \gset
select teste.espera(
  :'trocado'::jsonb ->> 'produto_id' = :'produto_1' and :'trocado'::jsonb ->> 'modelo' = 'C100A'
  and :'trocado'::jsonb ->> 'marca_fabricante' = 'UROLLINE / WESEEMED'
  and (:'trocado'::jsonb ->> 'valor_unitario')::numeric = 150 and (:'trocado'::jsonb ->> 'valor_final_minimo')::numeric = 98
  and (:'trocado'::jsonb ->> 'entra')::boolean,
  'trocar o produto traz marca, modelo, preço e piso do catálogo, e não mexe no "entra"');

-- ---------------------------------------------------------------------------
-- Incluir e tirar itens; padrão para completar o grupo
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$select public.proposta_adicionar_itens(%L, array[4], null, true)$$, :'proposta'),
  'Defina em Configurações', 'completar o grupo exige o padrão da empresa');
select teste.bloqueia(
  format($$update public.organizacoes set proposta_grupo_valor = 1000000 where id = %L$$, :'org_p'),
  'membro que não é responsável não define o padrão do grupo');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000091"}';
update public.organizacoes set proposta_grupo_valor = 1000000, proposta_grupo_marca = 'UROLLINE' where id = :'org_p';
select teste.espera(
  (select proposta_grupo_valor = 1000000 and proposta_grupo_modelo is null from public.organizacoes where id = :'org_p'),
  'a responsável define o valor e a marca padrão do grupo');
select teste.falha_com(
  format($$update public.organizacoes set proposta_grupo_valor = 0 where id = %L$$, :'org_p'),
  'organizacoes_proposta_grupo_valor', 'valor padrão zero é recusado');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select public.proposta_adicionar_itens(:'proposta', array[4, 1], null, true) as incluidos \gset
select teste.espera(:'incluidos' = '1', 'inclui só o item que ainda não estava na proposta');
select teste.espera(
  (select origem = 'grupo' and entra and produto_id is null and marca_fabricante = 'UROLLINE' and modelo = 'UROLLINE'
          and valor_unitario = 1000000 and valor_final_minimo = 1000000 and quantidade_ofertada is null
          and descricao = 'SERINGA 10 ML'
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 4),
  'item do grupo: valor e marca padrão, piso igual ao valor; quantidade zero no edital fica em branco');
select teste.falha_com(
  format($$select public.proposta_adicionar_itens(%L, array[99])$$, :'proposta'),
  'não encontrado no edital', 'item que não existe no edital não entra');
select teste.falha_com(
  format($$select public.proposta_adicionar_itens(%L, '{}')$$, :'proposta'), 'pelo menos um item', 'lista vazia é recusada');

-- Escolher um produto num item do grupo: ele deixa de ser "do grupo".
select public.proposta_salvar_item(:'proposta', 4, format('{"produto_id": "%s", "quantidade_ofertada": 3}', :'produto_2')::jsonb) as do_grupo \gset
select teste.espera(
  :'do_grupo'::jsonb ->> 'origem' = 'manual' and (:'do_grupo'::jsonb ->> 'valor_unitario')::numeric = 80
  and (:'do_grupo'::jsonb ->> 'quantidade_ofertada')::numeric = 3,
  'com produto escolhido, o item do grupo passa a ser um item comum');

select public.proposta_remover_item(:'proposta', 4);
select teste.espera(
  (select count(*) from public.proposta_itens where proposta_id = :'proposta') = 3, 'membro tira um item da proposta');
select public.proposta_adicionar_itens(:'proposta', array[4], :'produto_2');
select teste.espera(
  (select origem = 'manual' and produto_id = :'produto_2' and modelo = 'RF13A' and marca_fabricante is null
          and valor_unitario = 80 and valor_final_minimo = 60
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 4),
  'e inclui de novo, agora com um produto do catálogo');

-- ---------------------------------------------------------------------------
-- Marcar como pronta e reabrir
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$select public.proposta_marcar(%L, true)$$, :'proposta'),
  'Confira os itens: 4.', 'pronta exige quantidade, valor, marca e modelo nos itens que entram');
select public.proposta_salvar_item(:'proposta', 4, '{"quantidade_ofertada": 2, "marca_fabricante": "ENDOSURG", "valor_final_minimo": 90}');
select teste.falha_com(
  format($$select public.proposta_marcar(%L, true)$$, :'proposta'),
  'Confira os itens: 4.', 'e o valor final mínimo não pode ficar acima do valor unitário');
select public.proposta_salvar_item(:'proposta', 4, '{"entra": false}');
select public.proposta_marcar(:'proposta', true) as marcada \gset
select teste.espera(
  :'marcada'::jsonb ->> 'situacao' = 'pronta'
  and (select pronta_por = '00000000-0000-0000-0000-000000000092' and pronta_em is not null from public.propostas where id = :'proposta'),
  'item que não entra não impede: a proposta fica pronta, com quem conferiu e quando');
select teste.falha_com(
  format($$select public.proposta_salvar_item(%L, 1, '{"valor_unitario": 1}')$$, :'proposta'),
  'Reabra a proposta', 'proposta pronta não é alterada');
select teste.falha_com(
  format($$select public.proposta_adicionar_itens(%L, array[4])$$, :'proposta'), 'Reabra a proposta', 'nem recebe itens');
select teste.falha_com(
  format($$select public.proposta_remover_item(%L, 1)$$, :'proposta'), 'Reabra a proposta', 'nem perde itens');
select public.proposta_marcar(:'proposta', false);
select teste.espera(
  (select situacao = 'rascunho' and pronta_em is null and pronta_por is null from public.propostas where id = :'proposta'),
  'reabrir volta para rascunho');

-- Sem nenhum item marcado, não fica pronta.
select public.proposta_salvar_item(:'proposta', 1, '{"entra": false}');
select public.proposta_salvar_item(:'proposta', 2, '{"entra": false}');
select teste.falha_com(
  format($$select public.proposta_marcar(%L, true)$$, :'proposta'),
  'pelo menos um item', 'proposta sem item que entra não fica pronta');
select public.proposta_salvar_item(:'proposta', 1, '{"entra": true}');
reset role;

-- ---------------------------------------------------------------------------
-- Proposta por planilha: a planilha manda e substitui a proposta
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia(
  format($$select public.proposta_importar(%L, '[{"numero":1}]')$$, :'op_s'), 'visitante não importa planilha');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1}]')$$, :'op_s'),
  'Só licitações aprovadas', 'planilha só em licitação aprovada');
select public.decidir_oportunidade(:'op_s', 'aprovada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1}]')$$, :'op_s'),
  'não encontrada', 'usuário de outra empresa não importa planilha');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[]')$$, :'op_s'), 'nenhum item', 'planilha vazia não vira proposta');
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1},{"numero":1}]')$$, :'op_s'), 'repetido', 'item repetido na planilha é recusado');
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":99}]')$$, :'op_s'), 'não encontrado no edital', 'item que não existe no edital é recusado');
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1,"produto_id":"%s"}]')$$, :'op_s', :'produto_2'),
  'não encontrado no catálogo', 'produto de outra empresa é recusado na planilha');
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1,"quantidade_ofertada":0}]')$$, :'op_s'), 'maior que zero', 'quantidade zero é recusada');
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":1,"valor_unitario":-1}]')$$, :'op_s'), 'negativo', 'valor negativo é recusado');
select teste.espera(
  (select count(*) from public.propostas where oportunidade_id = :'op_s') = 0,
  'planilha recusada não deixa proposta pela metade');

-- A primeira planilha cria a proposta.
select public.proposta_importar(:'op_s', format(
  '[{"numero":1,"produto_id":"%s","marca_fabricante":" OUTRA ","modelo":"XS","quantidade_ofertada":10,"valor_unitario":10,"valor_final_minimo":5},
    {"numero":2,"marca_fabricante":"M","modelo":"X","quantidade_ofertada":20,"valor_unitario":33.3333}]', :'produto_s')::jsonb,
  'cotacao.xlsx') as importada \gset
select id as proposta_s from public.propostas where oportunidade_id = :'op_s' \gset
select teste.espera(
  (:'importada'::jsonb ->> 'itens')::int = 2 and (:'importada'::jsonb ->> 'novos')::int = 2
  and (:'importada'::jsonb ->> 'sairam')::int = 0 and (:'importada'::jsonb ->> 'proposta') = :'proposta_s',
  'a primeira planilha cria a proposta e conta os itens');
select teste.espera(
  (select situacao = 'rascunho' and planilha_arquivo = 'cotacao.xlsx' and planilha_em is not null
     and planilha_por = '00000000-0000-0000-0000-000000000093'
   from public.propostas where id = :'proposta_s'),
  'a proposta guarda quem importou, quando e o nome do arquivo');
select teste.espera(
  (select origem = 'planilha' and produto_id = :'produto_s' and catalogo_preco = 10 and catalogo_lance_minimo = 5 and entra
     and marca_fabricante = 'OUTRA' and modelo = 'XS' and valor_unitario = 10 and valor_final_minimo = 5
     and descricao = 'CATETER DUPLO J 6FR' and quantidade = 10 and valor_estimado = 160 and nivel is null
   from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 1),
  'item da planilha com produto: copia o edital e guarda o que o catálogo dizia');
select teste.espera(
  (select origem = 'planilha' and produto_id is null and catalogo_preco is null and entra
     and valor_unitario = 33.3333 and valor_final_minimo is null
   from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 2),
  'item da planilha sem produto: fica com o que a planilha trouxe (valor com 4 casas, sem mínimo)');

-- A segunda substitui: o item 1 sai, o 2 muda, o 3 é novo e vem em branco.
select public.proposta_importar(:'op_s',
  '[{"numero":2,"marca_fabricante":"N","modelo":"Y","quantidade_ofertada":20,"valor_unitario":40,"valor_final_minimo":30},
    {"numero":3,"quantidade_ofertada":5}]'::jsonb) as de_novo \gset
select teste.espera(
  (:'de_novo'::jsonb ->> 'itens')::int = 2 and (:'de_novo'::jsonb ->> 'novos')::int = 1 and (:'de_novo'::jsonb ->> 'sairam')::int = 1,
  'a segunda planilha conta o que entrou de novo e o que saiu');
select teste.espera(
  (select count(*) = 2 and count(*) filter (where numero_item = 1) = 0 from public.proposta_itens where proposta_id = :'proposta_s'),
  'item que não está na planilha sai da proposta');
select teste.espera(
  (select marca_fabricante = 'N' and modelo = 'Y' and valor_unitario = 40 and valor_final_minimo = 30
   from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 2),
  'item que já estava fica com os dados da planilha nova');
select teste.espera(
  (select marca_fabricante is null and modelo is null and valor_unitario is null and valor_final_minimo is null
     and quantidade_ofertada = 5 and entra and exclusivo_me_epp
   from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 3),
  'célula em branco na planilha deixa o campo em branco na proposta');
select teste.espera(
  (select planilha_arquivo is null and planilha_em is not null from public.propostas where id = :'proposta_s'),
  'planilha sem nome de arquivo apaga o nome anterior');

-- O item que já estava guarda de onde veio.
select public.proposta_adicionar_itens(:'proposta_s', array[1]);
select public.proposta_importar(:'op_s', '[{"numero":1,"quantidade_ofertada":10},{"numero":2,"quantidade_ofertada":20}]'::jsonb);
select teste.espera(
  (select origem = 'manual' from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 1)
  and (select origem = 'planilha' and marca_fabricante is null from public.proposta_itens where proposta_id = :'proposta_s' and numero_item = 2),
  'item que já estava na proposta guarda a origem; os campos seguem a planilha');

-- A outra empresa não vê; proposta pronta não aceita planilha.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select teste.espera(
  (select count(*) from public.proposta_itens where proposta_id = :'proposta_s') = 0,
  'a outra empresa não lê os itens importados');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select public.proposta_salvar_item(:'proposta_s', 2, '{"marca_fabricante": "N", "modelo": "Y", "valor_unitario": 40}');
select public.proposta_salvar_item(:'proposta_s', 1, '{"entra": false}');
select public.proposta_marcar(:'proposta_s', true);
select teste.falha_com(
  format($$select public.proposta_importar(%L, '[{"numero":2}]')$$, :'op_s'),
  'Reabra a proposta', 'proposta pronta não é substituída por planilha');
select public.proposta_marcar(:'proposta_s', false);
reset role;

-- ---------------------------------------------------------------------------
-- A proposta é uma cópia: o edital e o catálogo mudam, ela fica
-- ---------------------------------------------------------------------------
update public.produtos set preco_proposta = 999 where id = :'produto_1';
delete from public.oportunidade_itens where oportunidade_id = :'op_p';
update public.compra_itens set descricao = 'CATETER DUPLO J 6FR X 26CM', quantidade = 50 where id = :'item_1';
select teste.espera(
  (select valor_unitario = 150 and catalogo_preco = 150 and descricao = 'CATETER DUPLO J 6FR' and quantidade = 10
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1),
  'mudar o catálogo, refazer a triagem ou o edital ser retificado não mexe na proposta');

-- Aceitar o que o edital diz hoje: só a cópia do edital muda (e a quantidade que seguia a dele).
set local role anon;
select teste.bloqueia(
  format($$select public.proposta_atualizar_pelo_edital(%L, 1)$$, :'proposta'), 'visitante não atualiza item pelo edital');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000093"}';
select teste.falha_com(
  format($$select public.proposta_atualizar_pelo_edital(%L, 1)$$, :'proposta'),
  'não encontrada', 'usuário de outra empresa não atualiza item pelo edital');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select quantidade_ofertada = 10 as seguia_o_edital from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1 \gset
select public.proposta_atualizar_pelo_edital(:'proposta', 1);
select teste.espera(
  (select descricao = 'CATETER DUPLO J 6FR X 26CM' and quantidade = 50 and valor_unitario = 150 and catalogo_preco = 150
     and modelo = 'C100A' and (quantidade_ofertada = 50) = :'seguia_o_edital'::boolean
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1),
  'atualizar pelo edital traz descrição e quantidade novas, sem mexer em valores, marca e modelo');
select public.proposta_salvar_item(:'proposta', 1, '{"quantidade_ofertada": 7}');
reset role;
update public.compra_itens set quantidade = 60 where id = :'item_1';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select public.proposta_atualizar_pelo_edital(:'proposta', 1);
select teste.espera(
  (select quantidade = 60 and quantidade_ofertada = 7 from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1),
  'quantidade ofertada diferente de propósito não é trocada pela do edital');
select teste.falha_com(
  format($$select public.proposta_atualizar_pelo_edital(%L, 99)$$, :'proposta'),
  'não encontrado na proposta', 'item que não está na proposta não atualiza');
select public.proposta_marcar(:'proposta', true);
select teste.falha_com(
  format($$select public.proposta_atualizar_pelo_edital(%L, 1)$$, :'proposta'),
  'Reabra a proposta', 'proposta pronta não atualiza pelo edital');
select public.proposta_marcar(:'proposta', false);
reset role;
delete from public.compra_itens where id = :'item_1';
select teste.espera(
  (select count(*) from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1) = 1,
  'nem o item sumir do edital apaga o item da proposta');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000092"}';
select teste.falha_com(
  format($$select public.proposta_atualizar_pelo_edital(%L, 1)$$, :'proposta'),
  'não encontrado no edital', 'item que saiu do edital não tem o que atualizar');
reset role;
delete from public.produtos where id = :'produto_1';
select teste.espera(
  (select produto_id is null and modelo = 'C100A' and valor_unitario = 150
   from public.proposta_itens where proposta_id = :'proposta' and numero_item = 1),
  'produto apagado do catálogo: o item fica, com o que já estava preenchido');

-- Apagar a oportunidade leva a proposta junto; a empresa também.
delete from public.oportunidades where id = :'op_p';
select teste.espera(
  (select count(*) from public.propostas where id = :'proposta') = 0
  and (select count(*) from public.proposta_itens where proposta_id = :'proposta') = 0,
  'apagar a oportunidade apaga a proposta e os itens');

delete from public.compras where id = :'compra';
