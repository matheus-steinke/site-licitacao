-- Testes da etapa 11.3: o alerta urgente dispara a tarefa do Claude da empresa.
-- Cria a empresa R (dono ...b1, membro ...b2), a empresa S (dono ...b3) e uma licitação G no
-- Compras.gov que as duas acompanham. As mensagens e os alertas são postos direto nas tabelas.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000b1', 'dono-claude-r@exemplo.test', now(), '{"nome":"Dona R"}'),
  ('00000000-0000-0000-0000-0000000000b2', 'membro-claude-r@exemplo.test', now(), '{"nome":"Membro R"}'),
  ('00000000-0000-0000-0000-0000000000b3', 'dono-claude-s@exemplo.test', now(), '{"nome":"Dono S"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.criar_organizacao('Claude R Hospitalar Ltda', '66889977000110', 'demais') as org_r \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select public.criar_organizacao('Claude S Ltda', '66889977000209', 'demais') as org_s \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_r', '00000000-0000-0000-0000-0000000000b2', 'membro', 'Membro R', 'membro-claude-r@exemplo.test');

set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"33333333000191-1-000071/2026","orgao_cnpj":"33333333000191",
    "orgao_razao_social":"HOSPITAL DO CLAUDE","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":71,"numero_compra":"71","uf":"SC","municipio":"Blumenau",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"],
    "link_sistema_origem":"https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=99000205000712026"}$$,
    to_char(now() - interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SSOF'), :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]}]$$,
    :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra_g from public.compras where controle_pncp = '33333333000191-1-000071/2026' \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_r', :'compra_g', 1) returning id as op_rg \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_s', :'compra_g', 1) returning id as op_sg \gset
-- Aprovadas: o cartão entra no quadro, que é a regra para ler o chat e os alertas.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.decidir_oportunidade(:'op_rg', 'aprovada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select public.decidir_oportunidade(:'op_sg', 'aprovada');
reset role;

insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, item, destinatario, tem_destinatario, alertas_em)
values
  (:'compra_g', 'sessao', 'g-1', now() - interval '10 minutes', 'Senhor fornecedor, envie a proposta atualizada até as 16:00.', 8, 3, '1', '66889977000110', true, now()),
  (:'compra_g', 'sessao', 'g-2', now() - interval '9 minutes', 'Anexe também o catálogo do item 1.', 8, 3, '1', '66889977000110', true, now()),
  (:'compra_g', 'sessao', 'g-3', now() - interval '8 minutes', 'A sessão será suspensa.', 9, 3, null, null, false, now()),
  (:'compra_g', 'sessao', 'g-4', now() - interval '2 days', 'Mensagem antiga dirigida à empresa.', 8, 3, null, '66889977000110', true, now());
select id as msg_g1 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-1' \gset
select id as msg_g2 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-2' \gset
select id as msg_g3 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-3' \gset
select id as msg_g4 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-4' \gset
select passe as passe from privado.monitoramento_passe \gset
select count(*) as pedidos_antes from net.pedidos \gset

-- ---------------------------------------------------------------------------
-- Quem configura a tarefa
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.claude_tarefas', 'visitante não lê a tarefa do Claude');
select teste.bloqueia('select 1 from public.claude_envios', 'visitante não lê os envios ao Claude');
select teste.bloqueia($$select public.claude_tarefa_salvar('x', 'y')$$, 'visitante não configura a tarefa');
select teste.bloqueia('select public.claude_teste_pedir()', 'visitante não pede teste');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', 'chave-de-teste-com-mais-de-vinte-letras')$$,
  'Só o responsável', 'membro comum não configura a tarefa');
select teste.falha_com('select public.claude_teste_pedir()', 'Só o responsável', 'membro comum não pede teste');
select teste.falha_com('select public.claude_tarefa_remover()', 'Só o responsável', 'membro comum não remove a tarefa');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://exemplo.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', 'chave-de-teste-com-mais-de-vinte-letras')$$,
  'Endereço inválido', 'endereço que não é do Claude é recusado');
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire?x=1', 'chave-de-teste-com-mais-de-vinte-letras')$$,
  'Endereço inválido', 'endereço com sobra no fim é recusado');
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire')$$,
  'Informe a chave', 'sem chave guardada, a chave é obrigatória');
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', 'curta')$$,
  'Chave inválida', 'chave curta demais é recusada');
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', 'chave com espaço no meio dela toda')$$,
  'Chave inválida', 'chave com espaço é recusada');
select teste.falha_com('select public.claude_teste_pedir()', 'antes de testar', 'sem tarefa guardada não há teste');
select public.claude_tarefa_salvar('  https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire ', ' chave-de-teste-com-mais-de-vinte-letras ');
select teste.espera(
  (select endereco = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire' and ligado
          and atualizado_por = '00000000-0000-0000-0000-0000000000b1'
   from public.claude_tarefas where org_id = :'org_r'),
  'o dono guarda a tarefa, e ela nasce ligada');
select teste.bloqueia('select 1 from privado.claude_chaves', 'nem o dono lê a chave guardada');
select teste.bloqueia(
  format($$update public.claude_tarefas set ligado = false where org_id = %L$$, :'org_r'),
  'a tarefa só muda pelas funções');
select teste.bloqueia(
  format($$insert into public.claude_envios (org_id, tipo) values (%L, 'teste')$$, :'org_r'),
  'cliente não inventa envio');
select teste.bloqueia(format($$select public.claude_envios_pendentes(%L)$$, :'passe'), 'cliente não chama a fila do robô');
select teste.bloqueia($$select public.claude_envios_gravar('[]')$$, 'cliente não grava resultado de envio');
select teste.bloqueia('select privado.monitoramento_chamar_robo(true)', 'cliente não chama o robô');

-- Salvar de novo sem a chave mantém a guardada; trocar o endereço exige a chave nova.
select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', null, false);
select teste.espera((select not ligado from public.claude_tarefas where org_id = :'org_r'), 'o dono desliga sem informar a chave de novo');
select teste.falha_com(
  $$select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_02OUTRATAREFA0000/fire')$$,
  'Informe a chave', 'trocar o endereço exige a chave da nova tarefa');
select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', '', true);

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
select teste.espera((select count(*) from public.claude_tarefas) = 1, 'membro da empresa vê que a tarefa está configurada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.espera((select count(*) from public.claude_tarefas) = 0, 'outra empresa não vê a tarefa');
reset role;
set local role service_role;
select teste.bloqueia('select 1 from privado.claude_chaves', 'a chave de serviço não lê a tabela das chaves');
reset role;
select teste.espera(
  (select chave = 'chave-de-teste-com-mais-de-vinte-letras' from privado.claude_chaves where org_id = :'org_r'),
  'a chave fica guardada sem os espaços das pontas');

-- ---------------------------------------------------------------------------
-- Teste pedido pelo dono
-- ---------------------------------------------------------------------------
update public.monitoramento_config set url_do_robo = 'https://abcdefgh.supabase.co/functions/v1/monitorar', url_do_site = 'https://licita.exemplo.test', ligado = false;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.claude_teste_pedir() as envio_teste \gset
select teste.falha_com('select public.claude_teste_pedir()', 'meio minuto', 'dois testes seguidos são recusados');
select teste.espera(
  (select tipo = 'teste' and situacao = 'pendente' and compra_id is null and mensagens = '{}'
          and pedido_por = '00000000-0000-0000-0000-0000000000b1'
   from public.claude_envios where id = :'envio_teste'),
  'o teste entra no registro, sem licitação nem mensagem');
reset role;
select teste.espera(
  (select count(*) from net.pedidos) = :pedidos_antes + 1
  and (select headers ->> 'x-so' = 'envios' and headers ->> 'x-passe' = :'passe' from net.pedidos order by id desc limit 1),
  'o teste chama o robô na hora, só para os envios');

set local role service_role;
select teste.espera(
  public.claude_envios_pendentes('passe-errado') = '{"ok": false, "motivo": "passe"}'::jsonb,
  'com o passe errado o robô não recebe nada');
select public.claude_envios_pendentes(:'passe') as fila \gset
select teste.espera(
  jsonb_array_length(public.claude_envios_pendentes(:'passe') -> 'envios') = 0,
  'envio escolhido há pouco não é entregue de novo');
reset role;
select teste.espera(
  :'fila'::jsonb ->> 'site' = 'https://licita.exemplo.test'
  and jsonb_array_length(:'fila'::jsonb -> 'envios') = 1
  and (:'fila'::jsonb -> 'envios' -> 0 ->> 'id')::bigint = :envio_teste
  and :'fila'::jsonb -> 'envios' -> 0 ->> 'tipo' = 'teste'
  and :'fila'::jsonb -> 'envios' -> 0 ->> 'endereco' = 'https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire'
  and :'fila'::jsonb -> 'envios' -> 0 ->> 'chave' = 'chave-de-teste-com-mais-de-vinte-letras'
  and :'fila'::jsonb -> 'envios' -> 0 ->> 'empresa' = 'Claude R Hospitalar Ltda'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'licitacao' = 'null'::jsonb
  and :'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' = '[]'::jsonb,
  'o robô recebe o teste com o endereço e a chave da tarefa');
select teste.espera(
  (select tentativas = 1 and tentado_em is not null from public.claude_envios where id = :'envio_teste'),
  'a entrega conta como tentativa');

set local role service_role;
select teste.falha_com($$select public.claude_envios_gravar('{}')$$, 'inválido', 'resultado fora do formato é recusado');
select public.claude_envios_gravar(format($$[{"id": %s, "ok": true, "sessao_url": "https://claude.ai/code/session_01TESTE"}]$$, :'envio_teste')::jsonb);
reset role;
select teste.espera(
  (select situacao = 'enviado' and sessao_url = 'https://claude.ai/code/session_01TESTE' and concluido_em is not null and erro is null
   from public.claude_envios where id = :'envio_teste'),
  'envio aceito guarda o endereço da sessão do Claude');

-- ---------------------------------------------------------------------------
-- Alertas urgentes viram envios
-- ---------------------------------------------------------------------------
-- R: duas mensagens urgentes e uma importante na mesma licitação, mais uma urgente antiga.
-- S: uma urgente, mas S não tem tarefa.
update public.claude_tarefas set ligado_em = now() - interval '1 hour' where org_id = :'org_r';
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos, prazo_tipo, prazo_em, prazo_trecho) values
  (:'org_r', :'compra_g', :'msg_g1', 'urgente', '{dirigida,item_do_catalogo}', 'prazo', now() + interval '1 hour', 'até as 16:00'),
  (:'org_r', :'compra_g', :'msg_g2', 'urgente', '{dirigida,palavra_chave}', null, null, null),
  (:'org_r', :'compra_g', :'msg_g3', 'importante', '{suspensao}', null, null, null),
  (:'org_r', :'compra_g', :'msg_g4', 'urgente', '{dirigida}', null, null, null),
  (:'org_s', :'compra_g', :'msg_g1', 'urgente', '{cita_nome}', null, null, null);

-- Espera para juntar: o alerta recém-criado ainda não dispara; o agendador segue chamando o robô.
set local role service_role;
select teste.espera(
  jsonb_array_length(public.claude_envios_pendentes(:'passe') -> 'envios') = 0
  and (select count(*) from public.claude_envios where tipo = 'alerta') = 0,
  'alerta urgente com menos de 45 segundos ainda não vira envio');
reset role;
select count(*) as pedidos_antes from net.pedidos \gset
select privado.monitoramento_tique('2026-12-11 20:02:10-03');
select teste.espera(
  (select count(*) from net.pedidos) = :pedidos_antes + 1
  and (select headers ->> 'x-so' = 'envios' from net.pedidos order by id desc limit 1),
  'com alerta urgente esperando para virar envio, o agendador chama o robô só para os envios');
-- A primeira mensagem completa 45 segundos; a segunda, que acabou de chegar, vai junto.
update public.chat_alertas set criado_em = now() - interval '50 seconds' where org_id = :'org_r' and mensagem_id = :'msg_g1';

set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select id as envio_g from public.claude_envios where org_id = :'org_r' and tipo = 'alerta' \gset
select teste.espera(
  (select count(*) from public.claude_envios where tipo = 'alerta') = 1,
  'as urgentes da mesma licitação viram um envio só; empresa sem tarefa não tem envio');
select teste.espera(
  (select compra_id = :'compra_g' and mensagens = array[:msg_g2, :msg_g1]::bigint[]
          and motivos = '{dirigida,item_do_catalogo,palavra_chave}' and situacao = 'pendente' and tentativas = 1
          and contexto = '{}'
   from public.claude_envios where id = :'envio_g'),
  'o registro guarda a licitação, as mensagens enviadas e os motivos; sem envio anterior, sem contexto');
select teste.espera(
  (select count(*) from public.chat_alertas where envio_id = :'envio_g') = 2
  and (select envio_id is null from public.chat_alertas where org_id = :'org_r' and mensagem_id = :'msg_g3')
  and (select envio_id is null from public.chat_alertas where org_id = :'org_r' and mensagem_id = :'msg_g4')
  and (select envio_id is null from public.chat_alertas where org_id = :'org_s' and mensagem_id = :'msg_g1'),
  'só as urgentes recentes apontam para o envio: importante e mensagem antiga ficam de fora');
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios') = 1
  and (:'fila'::jsonb -> 'envios' -> 0 ->> 'id')::bigint = :envio_g
  and :'fila'::jsonb -> 'envios' -> 0 ->> 'oportunidade_id' = :'op_rg'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'licitacao' ->> 'orgao' = 'HOSPITAL DO CLAUDE'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'licitacao' ->> 'numero_compra' = '71'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'licitacao' ->> 'link' like '%compra=99000205000712026'
  and jsonb_array_length(:'fila'::jsonb -> 'envios' -> 0 -> 'mensagens') = 2
  and (:'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' -> 0 ->> 'id')::bigint = :msg_g1
  and :'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' -> 0 ->> 'texto' like 'Senhor fornecedor%'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' -> 0 ->> 'prazo_trecho' = 'até as 16:00'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' -> 0 -> 'motivos' = '["dirigida", "item_do_catalogo"]'::jsonb
  and (:'fila'::jsonb -> 'envios' -> 0 ->> 'outras')::int = 0
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' = '[]'::jsonb
  and :'fila'::jsonb::text not like '%destinatario%',
  'o robô recebe a licitação e as mensagens na ordem, com motivos e prazo, sem o destinatário');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
select teste.espera(
  (select envio_situacao = 'pendente' from public.chat_alertas_lista where mensagem_id = :'msg_g1')
  and (select envio_situacao is null from public.chat_alertas_lista where mensagem_id = :'msg_g3')
  and (select count(*) from public.claude_envios) = 2,
  'membro da empresa vê a situação do envio no alerta e o registro dos envios');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.espera(
  (select count(*) from public.claude_envios) = 0
  and (select envio_situacao is null from public.chat_alertas_lista where mensagem_id = :'msg_g1'),
  'outra empresa não vê os envios nem a situação');
reset role;

-- Falha passageira volta para a fila; na terceira tentativa, ou com falha definitiva, encerra.
set local role service_role;
select public.claude_envios_gravar(format($$[{"id": %s, "ok": false, "erro": "O Claude respondeu com erro (503)."}]$$, :'envio_g')::jsonb);
reset role;
select teste.espera(
  (select situacao = 'pendente' and erro = 'O Claude respondeu com erro (503).' and concluido_em is null
   from public.claude_envios where id = :'envio_g'),
  'falha passageira deixa o envio na fila, com o erro anotado');
update public.claude_envios set tentado_em = now() - interval '1 minute' where id = :'envio_g';
set local role service_role;
select teste.espera(
  jsonb_array_length(public.claude_envios_pendentes(:'passe') -> 'envios') = 1,
  'depois da espera, o envio é entregue de novo');
select public.claude_envios_gravar(format($$[{"id": %s, "ok": false, "erro": "A chave foi recusada.", "definitivo": true}]$$, :'envio_g')::jsonb);
reset role;
select teste.espera(
  (select situacao = 'falhou' and tentativas = 2 and erro = 'A chave foi recusada.' and concluido_em is not null
   from public.claude_envios where id = :'envio_g'),
  'falha definitiva encerra o envio sem insistir');
set local role service_role;
select public.claude_envios_gravar(format($$[{"id": %s, "ok": true, "sessao_url": "https://claude.ai/code/session_01TARDE"}]$$, :'envio_g')::jsonb);
reset role;
select teste.espera(
  (select situacao = 'falhou' from public.claude_envios where id = :'envio_g'),
  'envio encerrado não muda mais');

-- Alerta já visto, ou criado antes de ligar, não dispara.
insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, destinatario, tem_destinatario, alertas_em)
values (:'compra_g', 'sessao', 'g-5', now() - interval '1 minute', 'Fornecedor, confirme o recebimento.', 8, 3, '66889977000110', true, now()),
       (:'compra_g', 'sessao', 'g-6', now() - interval '1 minute', 'Fornecedor, envie a planilha.', 8, 3, '66889977000110', true, now());
select id as msg_g5 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-5' \gset
select id as msg_g6 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'g-6' \gset
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos, visto_em)
values (:'org_r', :'compra_g', :'msg_g5', 'urgente', '{dirigida}', now());
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos, criado_em)
values (:'org_r', :'compra_g', :'msg_g6', 'urgente', '{dirigida}', now() - interval '1 minute');
update public.claude_tarefas set ligado_em = now() where org_id = :'org_r';
set local role service_role;
select teste.espera(
  jsonb_array_length(public.claude_envios_pendentes(:'passe') -> 'envios') = 0
  and (select count(*) from public.claude_envios where tipo = 'alerta') = 1,
  'alerta já visto, ou criado antes de ligar o envio, não dispara');
reset role;

-- Limite por hora: o envio é registrado como não enviado.
update public.claude_tarefas set ligado_em = now() - interval '1 hour' where org_id = :'org_r';
insert into public.claude_envios (org_id, tipo, situacao, concluido_em, criado_em)
select :'org_r', 'teste', 'enviado', now(), now() - interval '10 minutes' from generate_series(1, 18);
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios') = 0
  and (select situacao = 'limite' and erro like 'Limite de 20%' and concluido_em is not null
       from public.claude_envios e join public.chat_alertas a on a.envio_id = e.id
       where a.org_id = :'org_r' and a.mensagem_id = :'msg_g6'),
  'acima do limite por hora o alerta fica registrado como não enviado');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select teste.falha_com('select public.claude_teste_pedir()', 'meio minuto', 'teste recente ainda segura o próximo');
reset role;
update public.claude_envios set criado_em = now() - interval '5 minutes' where id = :'envio_teste';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select teste.falha_com('select public.claude_teste_pedir()', 'Limite de disparos', 'no limite por hora o teste também é recusado');
reset role;
delete from public.claude_envios where org_id = :'org_r' and tipo = 'teste' and id <> :'envio_teste';

-- ---------------------------------------------------------------------------
-- Contexto: as mensagens urgentes já enviadas vão junto com a nova
-- ---------------------------------------------------------------------------
-- Até aqui nada desta licitação foi de fato enviado: um envio falhou (g-1 e g-2) e o outro parou
-- no limite (g-6). A convocação (g-7) é a primeira que chega à tarefa.
insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, item, destinatario, tem_destinatario, alertas_em)
values (:'compra_g', 'sessao', 'g-7', now() - interval '6 minutes', 'Sr. Fornecedor, você foi convocado para enviar anexos para o item 1. Prazo para encerrar o envio: 15:05:00.', 8, 0, '1', '66889977000110', true, now())
returning id as msg_g7 \gset
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos, prazo_tipo, prazo_em, prazo_trecho, criado_em)
values (:'org_r', :'compra_g', :'msg_g7', 'urgente', '{dirigida}', 'prazo', now() + interval '4 hours', 'Prazo para encerrar o envio: 15:05:00', now() - interval '6 minutes');
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select id as envio_7 from public.claude_envios where org_id = :'org_r' and mensagens = array[:msg_g7]::bigint[] \gset
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios') = 1
  and (select contexto = '{}' from public.claude_envios where id = :'envio_7')
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' = '[]'::jsonb,
  'mensagem de envio que falhou ou parou no limite não entra como contexto');
set local role service_role;
select public.claude_envios_gravar(format($$[{"id": %s, "ok": true, "sessao_url": "https://claude.ai/code/session_01CONVOCACAO"}]$$, :'envio_7')::jsonb);
reset role;

-- O que não pode entrar: envio de outra empresa na mesma licitação e mensagem de mais de 24 horas.
insert into public.claude_envios (org_id, tipo, compra_id, mensagens, situacao, concluido_em)
values (:'org_s', 'alerta', :'compra_g', array[:msg_g3]::bigint[], 'enviado', now()),
       (:'org_r', 'alerta', :'compra_g', array[:msg_g4]::bigint[], 'enviado', now());

-- Cinco minutos depois, a cobrança do pregoeiro (g-8): ainda dentro da espera, não sai.
insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, item, destinatario, tem_destinatario, alertas_em)
values (:'compra_g', 'sessao', 'g-8', now() - interval '1 minute', 'Fico no aguardo o mais breve possível.', 8, 3, '1', '66889977000110', true, now())
returning id as msg_g8 \gset
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos)
values (:'org_r', :'compra_g', :'msg_g8', 'urgente', '{dirigida}');
set local role service_role;
select teste.espera(
  jsonb_array_length(public.claude_envios_pendentes(:'passe') -> 'envios') = 0
  and (select envio_id is null from public.chat_alertas where org_id = :'org_r' and mensagem_id = :'msg_g8'),
  'a mensagem seguinte também espera os 45 segundos');
reset role;
update public.chat_alertas set criado_em = now() - interval '45 seconds' where org_id = :'org_r' and mensagem_id = :'msg_g8';
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select id as envio_8 from public.claude_envios where org_id = :'org_r' and mensagens = array[:msg_g8]::bigint[] \gset
select teste.espera(
  (select contexto = array[:msg_g7]::bigint[] and situacao = 'pendente' from public.claude_envios where id = :'envio_8'),
  'o registro guarda como contexto só a mensagem já enviada desta empresa, das últimas 24 horas');
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios') = 1
  and jsonb_array_length(:'fila'::jsonb -> 'envios' -> 0 -> 'mensagens') = 1
  and (:'fila'::jsonb -> 'envios' -> 0 -> 'mensagens' -> 0 ->> 'id')::bigint = :msg_g8
  and jsonb_array_length(:'fila'::jsonb -> 'envios' -> 0 -> 'contexto') = 1
  and (:'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 0 ->> 'id')::bigint = :msg_g7
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 0 ->> 'texto' like '%você foi convocado%'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 0 ->> 'prazo_trecho' = 'Prazo para encerrar o envio: 15:05:00'
  and (:'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 0 ->> 'tipo_remetente')::int = 0
  and :'fila'::jsonb::text not like '%destinatario%'
  and :'fila'::jsonb::text not like '%A sessão será suspensa%'
  and :'fila'::jsonb::text not like '%Mensagem antiga%',
  'o robô recebe a cobrança como mensagem nova e a convocação, com o prazo, como contexto');
set local role service_role;
select public.claude_envios_gravar(format($$[{"id": %s, "ok": true, "sessao_url": "https://claude.ai/code/session_01COBRANCA"}]$$, :'envio_8')::jsonb);
reset role;

-- No máximo 8 de contexto, as mais recentes; a mensagem nova nunca se repete no contexto.
insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto, categoria, tipo_remetente, destinatario, tem_destinatario, alertas_em)
select :'compra_g', 'sessao', 'c-' || n, now() - interval '30 seconds', 'Mensagem urgente de número ' || n, 8, 3, '66889977000110', true, now()
from generate_series(1, 10) n;
insert into public.claude_envios (org_id, tipo, compra_id, mensagens, situacao, concluido_em)
select :'org_r', 'alerta', :'compra_g', array_agg(id order by id), 'enviado', now()
from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem in ('c-1', 'c-2', 'c-3', 'c-4', 'c-5');
insert into public.claude_envios (org_id, tipo, compra_id, mensagens, situacao, concluido_em)
select :'org_r', 'alerta', :'compra_g', array_agg(id order by id), 'enviado', now()
from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem in ('c-6', 'c-7', 'c-8', 'c-9');
select id as msg_c10 from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem = 'c-10' \gset
-- A c-10 chega de novo como alerta junto com a c-9, que já tinha ido: a c-9 vai como nova, não como contexto.
insert into public.chat_alertas (org_id, compra_id, mensagem_id, nivel, motivos, criado_em)
select :'org_r', :'compra_g', id, 'urgente', '{dirigida}', now() - interval '1 minute'
from public.chat_mensagens where compra_id = :'compra_g' and chave_mensagem in ('c-9', 'c-10');
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select id as envio_c from public.claude_envios where org_id = :'org_r' and situacao = 'pendente' \gset
select teste.espera(
  (select cardinality(e.contexto) = 8
          and e.mensagens = array[:msg_c10, :msg_c10 - 1]::bigint[]
          and not e.contexto && e.mensagens
          and not e.contexto && array[:msg_g7, :msg_g8, :msg_g3, :msg_g4]::bigint[]
          and e.contexto = (select array_agg(m.id order by m.id desc) from public.chat_mensagens m
                            where m.compra_id = :'compra_g' and m.chave_mensagem in ('c-1', 'c-2', 'c-3', 'c-4', 'c-5', 'c-6', 'c-7', 'c-8'))
   from public.claude_envios e where e.id = :'envio_c'),
  'o contexto fica nas 8 mensagens enviadas mais recentes e não repete a mensagem nova');
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios' -> 0 -> 'contexto') = 8
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 0 ->> 'texto' = 'Mensagem urgente de número 1'
  and :'fila'::jsonb -> 'envios' -> 0 -> 'contexto' -> 7 ->> 'texto' = 'Mensagem urgente de número 8',
  'o contexto chega ao robô da mensagem mais antiga para a mais recente');
select teste.falha_com(
  format($$update public.claude_envios set contexto = array[1,2,3,4,5,6,7,8,9]::bigint[] where id = %s$$, :'envio_c'),
  'violates check', 'o banco não aceita mais de 8 mensagens de contexto');
set local role service_role;
select public.claude_envios_gravar(format($$[{"id": %s, "ok": true, "sessao_url": "https://claude.ai/code/session_01OITO"}]$$, :'envio_c')::jsonb);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b2"}';
select teste.espera(
  (select contexto = array[:msg_g7]::bigint[] from public.claude_envios where id = :'envio_8'),
  'membro da empresa vê no registro o que foi como contexto');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.espera(
  (select count(*) from public.claude_envios where org_id = :'org_r') = 0,
  'outra empresa continua sem ver os envios, com ou sem contexto');
reset role;

-- ---------------------------------------------------------------------------
-- O agendador acorda o robô quando há envio esperando
-- ---------------------------------------------------------------------------
select count(*) as pedidos_antes from net.pedidos \gset
select privado.monitoramento_tique('2026-12-11 20:02:10-03');
select teste.espera((select count(*) from net.pedidos) = :pedidos_antes, 'sem envio esperando e sem rodada, o agendador não chama');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.claude_teste_pedir() as envio_teste_2 \gset
reset role;
select privado.monitoramento_tique('2026-12-11 20:02:10-03');
select teste.espera(
  (select count(*) from net.pedidos) = :pedidos_antes + 2
  and (select headers ->> 'x-so' = 'envios' from net.pedidos order by id desc limit 1),
  'com envio esperando, o agendador chama o robô só para os envios, mesmo desligado e fora de hora');
update public.monitoramento_config set ligado = true;
update public.oportunidades set monitorar = 'ligado' where id = :'op_rg';
select privado.monitoramento_tique('2026-12-11 10:00:20-03');
select teste.espera(
  (select count(*) from net.pedidos) = :pedidos_antes + 3
  and (select not headers ? 'x-so' from net.pedidos order by id desc limit 1),
  'quando há rodada a fazer, a chamada é a normal (a rodada cuida dos envios)');
update public.oportunidades set monitorar = 'automatico' where id = :'op_rg';
update public.monitoramento_config set ligado = false;

-- ---------------------------------------------------------------------------
-- Desligar e remover
-- ---------------------------------------------------------------------------
-- Desligado: alerta que estava na fila é encerrado, mas o teste ainda sai.
insert into public.claude_envios (org_id, tipo, compra_id, mensagens) values (:'org_r', 'alerta', :'compra_g', array[:msg_g1]::bigint[]) returning id as envio_fila \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.claude_tarefa_salvar('https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire', null, false);
reset role;
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select teste.espera(
  (select situacao = 'falhou' and erro like '%desligado%' from public.claude_envios where id = :'envio_fila')
  and jsonb_array_length(:'fila'::jsonb -> 'envios') = 1
  and (:'fila'::jsonb -> 'envios' -> 0 ->> 'id')::bigint = :envio_teste_2,
  'com o envio desligado, o alerta da fila é encerrado e o teste ainda sai');

update public.claude_envios set tentado_em = now() - interval '1 minute' where id = :'envio_teste_2';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1"}';
select public.claude_tarefa_remover();
select teste.espera((select count(*) from public.claude_tarefas) = 0, 'o dono remove a tarefa');
reset role;
select teste.espera(
  not exists (select 1 from privado.claude_chaves where org_id = :'org_r'),
  'a chave é apagada junto com a tarefa');
set local role service_role;
select public.claude_envios_pendentes(:'passe') as fila \gset
reset role;
select teste.espera(
  jsonb_array_length(:'fila'::jsonb -> 'envios') = 0
  and (select situacao = 'falhou' and erro like '%não está mais configurada%' from public.claude_envios where id = :'envio_teste_2'),
  'sem tarefa, o envio que esperava é encerrado');

-- O registro sobrevive ao cartão: o alerta vai embora, o envio fica.
delete from public.oportunidades where id = :'op_rg';
select teste.espera(
  not exists (select 1 from public.chat_alertas where org_id = :'org_r')
  and (select count(*) from public.claude_envios where org_id = :'org_r' and tipo = 'alerta') = 9,
  'apagar o cartão leva os alertas, mas o registro dos envios fica');
