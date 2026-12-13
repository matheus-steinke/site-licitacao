-- Testes da etapa 11.1: monitoramento do chat (Integra Compras).
-- Cria a própria empresa (dono ...f1, membro ...f2), outra empresa (dono ...f3) e quatro
-- licitações: A e D no Compras.gov com disputa ontem, B no Compras.gov com disputa em 5 dias e
-- C em outro portal, com disputa ontem.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

-- ---------------------------------------------------------------------------
-- Contas: chave da compra, mês de apuração e horário do robô
-- ---------------------------------------------------------------------------
select teste.espera(
  privado.chave_do_compras_gov('https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=03010005000192026') = '03010005000192026'
  and privado.chave_do_compras_gov('https://www.compras.gov.br/x?a=1&compra=15316305000992026&b=2') = '15316305000992026'
  and privado.chave_do_compras_gov('https://licitacoes-e2.bb.com.br/licitacao/1?compra=03010005000192026') is null
  and privado.chave_do_compras_gov('https://falsocompras.gov.br/x?compra=03010005000192026') is null
  and privado.chave_do_compras_gov('https://cnetmobile.estaleiro.serpro.gov.br/x?compra=123') is null
  and privado.chave_do_compras_gov('https://cnetmobile.estaleiro.serpro.gov.br/x?compra=030100050001920261') is null
  and privado.chave_do_compras_gov(null) is null,
  'a chave da compra sai só de link do Compras.gov com 17 dígitos');
select teste.espera(
  privado.serpro_periodo('2026-12-20 23:00-03') = '2026-11-21'
  and privado.serpro_periodo('2026-12-21 00:30-03') = '2026-12-21'
  and privado.serpro_periodo('2027-01-05 12:00-03') = '2026-12-21'
  and privado.serpro_periodo('2026-12-21 01:00+00') = '2026-11-21',
  'o mês de apuração do Serpro vai do dia 21 ao dia 20, no horário de Brasília');
select teste.espera(
  privado.monitoramento_e_hora('2026-12-11 10:00:20-03')
  and privado.monitoramento_e_hora('2026-12-11 07:30:00-03')
  and not privado.monitoramento_e_hora('2026-12-11 07:29:50-03')
  and not privado.monitoramento_e_hora('2026-12-11 20:02:10-03')
  and privado.monitoramento_e_hora('2026-12-11 20:05:05-03')
  and not privado.monitoramento_e_hora('2026-12-11 20:05:20-03')
  and not privado.monitoramento_e_hora('2026-12-12 10:00:20-03')
  and privado.monitoramento_e_hora('2026-12-12 10:10:03-03'),
  'o robô roda sempre em dia útil das 7h30 às 19h30 e, fora disso, uma vez a cada 5 minutos');

-- ---------------------------------------------------------------------------
-- Empresas, licitações e cartões
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000f1', 'dono-m@exemplo.test', now(), '{"nome":"Dona M"}'),
  ('00000000-0000-0000-0000-0000000000f2', 'membro-m@exemplo.test', now(), '{"nome":"Membro M"}'),
  ('00000000-0000-0000-0000-0000000000f3', 'dono-n@exemplo.test', now(), '{"nome":"Dono N"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select public.criar_organizacao('Monitora M Ltda', '66777888000105', 'demais') as org_m \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select public.criar_organizacao('Monitora N Ltda', '66777888000296', 'demais') as org_n \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_m', '00000000-0000-0000-0000-0000000000f2', 'membro', 'Membro M', 'membro-m@exemplo.test');

select teste.espera(
  (select limite_monitoramento from public.organizacoes where id = :'org_m') = 100,
  'empresa nova nasce com limite de 100 licitações monitoradas por mês');

set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-00002%s/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO CHAT","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":2%s,"numero_compra":"2%s","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres %s",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"],
    "link_sistema_origem":"%s"}$$,
    x.n, x.n, x.n, x.n, to_char(now() + x.dias * interval '1 day', 'YYYY-MM-DD"T"HH24:MI:SSOF'), :'seg_uro', x.link)::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb,
  '[]'::jsonb)
from (values
  (1, -1, 'https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=99000105000012026'),
  (2, 5, 'https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=99000105000022026'),
  (3, -1, 'https://licitacoes-e2.bb.com.br/aop-inter-estatico/licitacao/123456'),
  (4, -1, 'https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=99000105000042026')
) as x(n, dias, link);
reset role;
select id as compra_a from public.compras where controle_pncp = '22222222000191-1-000021/2026' \gset
select id as compra_b from public.compras where controle_pncp = '22222222000191-1-000022/2026' \gset
select id as compra_c from public.compras where controle_pncp = '22222222000191-1-000023/2026' \gset
select id as compra_d from public.compras where controle_pncp = '22222222000191-1-000024/2026' \gset

insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_m', :'compra_a', 1) returning id as op_a \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_m', :'compra_b', 1) returning id as op_b \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_m', :'compra_c', 1) returning id as op_c \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_m', :'compra_d', 1) returning id as op_d \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_n', :'compra_a', 1) returning id as op_n \gset

select teste.espera(
  (select quadro_status_em is null and monitorar = 'automatico' from public.oportunidades where id = :'op_a'),
  'oportunidade fora do quadro não tem data de status');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select public.decidir_oportunidade(:'op_a', 'aprovada');
select public.decidir_oportunidade(:'op_b', 'aprovada');
select public.decidir_oportunidade(:'op_c', 'aprovada');
reset role;

select teste.espera(
  (select quadro_status_em > now() - interval '1 minute' from public.oportunidades where id = :'op_a'),
  'ao entrar no quadro, o cartão guarda desde quando está no status');
select id as st_perdido from public.quadro_status where org_id = :'org_m' and nome = 'Perdido' \gset
select id as st_julgamento from public.quadro_status where org_id = :'org_m' and nome = 'Aguardando Julgamento' \gset
update public.oportunidades set quadro_status_em = now() - interval '3 days' where id = :'op_a';
update public.oportunidades set observacoes = 'nada muda' where id = :'op_a';
select teste.espera(
  (select quadro_status_em < now() - interval '2 days' from public.oportunidades where id = :'op_a'),
  'mexer em outro campo do cartão não muda a data do status');
update public.oportunidades set quadro_status_id = :'st_julgamento' where id = :'op_a';
select teste.espera(
  (select quadro_status_em > now() - interval '1 minute' from public.oportunidades where id = :'op_a'),
  'mudar de status renova a data');

-- ---------------------------------------------------------------------------
-- Situação de cada cartão
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select teste.espera(
  (select count(*) from public.monitoramento_situacao) = 3,
  'membro vê a situação dos cartões da própria empresa (só os aprovados)');
select teste.espera(
  (select ativo and chave_compra = '99000105000012026' and not no_periodo and conferido_em is null
   from public.monitoramento_situacao where oportunidade_id = :'op_a'),
  'Compras.gov, disputa já chegou, em andamento: é para monitorar');
select teste.espera(
  (select not ativo and chave_compra is not null from public.monitoramento_situacao where oportunidade_id = :'op_b'),
  'disputa ainda não chegou: espera o dia');
select teste.espera(
  (select not ativo and chave_compra is null from public.monitoramento_situacao where oportunidade_id = :'op_c'),
  'outro portal: sem chat para monitorar');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select teste.espera(
  (select count(*) from public.monitoramento_situacao) = 0,
  'a outra empresa não vê os cartões desta (e a dela ainda não foi aprovada)');
reset role;

-- ---------------------------------------------------------------------------
-- Ligar e desligar o monitoramento de um cartão
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia(
  format($$select public.monitoramento_definir(%L, 'ligado')$$, :'op_a'), 'visitante não mexe no monitoramento');
select teste.bloqueia('select 1 from public.monitoramento_situacao', 'visitante não lê a situação');
select teste.bloqueia('select 1 from public.chat_mensagens', 'visitante não lê o chat');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select teste.falha_com(
  format($$select public.monitoramento_definir(%L, 'desligado')$$, :'op_a'),
  'Oportunidade não encontrada', 'outra empresa não mexe no monitoramento deste cartão');
select teste.bloqueia(
  format($$update public.oportunidades set monitorar = 'desligado' where id = %L$$, :'op_a'),
  'nem direto na tabela');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select teste.bloqueia(
  format($$update public.oportunidades set monitorar = 'desligado' where id = %L$$, :'op_a'),
  'membro também não altera direto na tabela: só pela função');
select teste.falha_com(
  format($$select public.monitoramento_definir(%L, 'talvez')$$, :'op_a'),
  'Escolha automático', 'modo desconhecido é recusado');
select teste.falha_com(
  format($$select public.monitoramento_definir(%L, 'ligado')$$, :'op_c'),
  'não é do Compras.gov', 'não dá para ligar o chat de outro portal');
select teste.falha_com(
  format($$select public.monitoramento_definir(%L, 'ligado')$$, :'op_d'),
  'Só licitações aprovadas', 'cartão que não foi aprovado não é monitorado');
select public.monitoramento_definir(:'op_b', 'ligado');
select teste.espera(
  (select ativo and monitorar = 'ligado' from public.monitoramento_situacao where oportunidade_id = :'op_b'),
  'membro liga à mão: monitora mesmo antes do dia da disputa');
select public.monitoramento_definir(:'op_a', 'desligado');
select teste.espera(
  (select not ativo from public.monitoramento_situacao where oportunidade_id = :'op_a'),
  'membro desliga: deixa de monitorar');
select public.monitoramento_definir(:'op_a', 'automatico');
select public.monitoramento_definir(:'op_b', 'automatico');
reset role;

-- ---------------------------------------------------------------------------
-- O robô: quem chama, passe, liga e desliga
-- ---------------------------------------------------------------------------
select passe as passe from privado.monitoramento_passe \gset
select teste.espera(length(:'passe') >= 60, 'o passe do agendador nasce sozinho, comprido');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select teste.bloqueia(
  format($$select public.monitoramento_rodada_iniciar(%L)$$, :'passe'), 'cliente não começa rodada do robô');
select teste.bloqueia($$select public.monitoramento_rodada_gravar('[]')$$, 'cliente não grava resultado do robô');
select teste.bloqueia($$select 1 from privado.monitoramento_passe$$, 'cliente não lê o passe');
select teste.bloqueia($$select privado.monitoramento_tique()$$, 'cliente não dispara o agendador');
select teste.bloqueia($$select privado.monitoramento_limpar()$$, 'cliente não dispara a limpeza');
select teste.espera((select count(*) from public.monitoramento_config) = 0, 'cliente não vê a configuração do robô');
select teste.falha_com(
  $$select public.admin_monitoramento_ligar(true)$$, 'Só o admin', 'cliente não liga o robô');
select teste.falha_com(
  format($$select public.admin_monitoramento_limite(%L, 5000)$$, :'org_m'), 'Só o admin', 'cliente não muda o próprio limite');
select teste.bloqueia(
  format($$update public.organizacoes set limite_monitoramento = 5000 where id = %L$$, :'org_m'),
  'nem direto na tabela');
reset role;

set local role service_role;
select teste.bloqueia($$select 1 from privado.monitoramento_passe$$, 'nem a chave de serviço lê o passe direto');
select teste.espera(
  public.monitoramento_rodada_iniciar('passe-errado') = '{"rodar": false, "motivo": "passe"}'::jsonb
  and public.monitoramento_rodada_iniciar(null) = '{"rodar": false, "motivo": "passe"}'::jsonb,
  'passe errado: o robô não roda');
select teste.espera(
  public.monitoramento_rodada_iniciar(:'passe') = '{"rodar": false, "motivo": "desligado"}'::jsonb,
  'o robô nasce desligado');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select public.admin_monitoramento_ligar(true);
select teste.espera((select ligado from public.monitoramento_config), 'admin liga o robô e vê a configuração');
select public.admin_monitoramento_limite(:'org_m', 1);
select teste.falha_com(
  format($$select public.admin_monitoramento_limite(%L, -1)$$, :'org_m'), 'entre 0 e 100000', 'limite negativo é recusado');
reset role;

-- ---------------------------------------------------------------------------
-- Rodada: limite por empresa e lista do que conferir
-- ---------------------------------------------------------------------------
-- A e D estão ativas na empresa M (D aprovada agora), com limite de 1 no mês.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f1"}';
select public.decidir_oportunidade(:'op_d', 'aprovada');
reset role;

set local role service_role;
select public.monitoramento_rodada_iniciar(:'passe') as rodada \gset
select teste.espera(
  :'rodada'::jsonb ->> 'rodar' = 'true'
  and jsonb_array_length(:'rodada'::jsonb -> 'compras') = 1
  and :'rodada'::jsonb -> 'compras' -> 0 ->> 'chave' = '99000105000012026'
  and :'rodada'::jsonb -> 'compras' -> 0 ->> 'compra_id' = :'compra_a'
  and :'rodada'::jsonb -> 'compras' -> 0 -> 'desde' = 'null'::jsonb
  and (:'rodada'::jsonb -> 'compras' -> 0 ->> 'diligencias')::boolean,
  'com limite de 1, só a licitação de chave menor (mesma data) entra; começa do zero e pede as diligências');
select teste.espera(
  public.monitoramento_rodada_iniciar(:'passe') = '{"rodar": false, "motivo": "cedo"}'::jsonb,
  'duas rodadas em menos de 8 segundos: a segunda não roda');
reset role;

select teste.espera(
  (select count(*) from public.monitoramento_consumo where org_id = :'org_m') = 1
  and (select periodo = privado.serpro_periodo(now()) and chave_compra = '99000105000012026'
       from public.monitoramento_consumo where org_id = :'org_m'),
  'a licitação admitida conta no limite do mês de apuração');
select teste.espera(
  (select ativo and no_periodo from public.monitoramento_situacao where oportunidade_id = :'op_a')
  and (select ativo and not no_periodo from public.monitoramento_situacao where oportunidade_id = :'op_d'),
  'a que ficou de fora aparece como ativa, mas fora do limite');

-- Limite maior e a outra empresa aprova a mesma licitação A: D entra, e A é conferida uma vez só.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select public.admin_monitoramento_limite(:'org_m', 2);
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select public.decidir_oportunidade(:'op_n', 'aprovada');
reset role;
update public.monitoramento_config set rodada_em = now() - interval '1 minute';

set local role service_role;
select public.monitoramento_rodada_iniciar(:'passe') as rodada \gset
select teste.espera(
  jsonb_array_length(:'rodada'::jsonb -> 'compras') = 2
  and (select count(*) from jsonb_array_elements(:'rodada'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_a') = 1
  and (select count(*) from jsonb_array_elements(:'rodada'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_d') = 1,
  'limite maior: a segunda licitação entra; licitação de duas empresas é conferida uma vez só');
reset role;
select teste.espera(
  (select count(*) from public.monitoramento_consumo where org_id = :'org_m') = 2
  and (select count(*) from public.monitoramento_consumo where org_id = :'org_n') = 1,
  'cada empresa tem a própria conta do mês');

-- ---------------------------------------------------------------------------
-- Gravar o que o robô trouxe
-- ---------------------------------------------------------------------------
set local role service_role;
select public.monitoramento_rodada_gravar(format($$[
  {"compra_id": "%s", "consultas": 2,
   "chat": {"ok": true, "desde": "2026-12-10T14:30:03.278", "mensagens": [
     {"chave": "m-1", "texto": "A sessão pública está aberta.", "em": "2026-12-10T14:30:01.880-03:00", "categoria": 11, "remetente": 0},
     {"chave": "m-2", "texto": "Senhor fornecedor, envie a proposta atualizada em 2 horas.", "em": "2026-12-10T14:30:03.278-03:00",
      "categoria": 8, "remetente": 3, "item": "3", "destinatario": "66777888000105"},
     {"chave": "m-3", "texto": "Para pessoa física.", "em": "2026-12-10T14:30:02.000-03:00", "categoria": 8, "remetente": 3, "destinatario": "12345678901"},
     {"chave": "", "texto": "sem identificador", "em": "2026-12-10T14:30:02.000-03:00"}]},
   "diligencias": {"ok": false, "erro": "O Serpro respondeu com erro (502)."}},
  {"compra_id": "%s", "consultas": 1, "chat": {"ok": false, "erro": "O Serpro respondeu com erro (502)."}},
  {"compra_id": "00000000-0000-0000-0000-000000000000", "consultas": 9, "chat": {"ok": true, "mensagens": []}}
]$$, :'compra_a', :'compra_d')::jsonb) as gravado \gset
reset role;
select teste.espera(
  :'gravado'::jsonb = '{"compras": 2, "novas": 3, "erros": 2}'::jsonb,
  'o resumo conta as licitações conhecidas, as mensagens novas e os erros');
select teste.espera(
  (select count(*) from public.chat_mensagens where compra_id = :'compra_a') = 3
  and (select destinatario = '66777888000105' and tem_destinatario and item = '3' and categoria = 8 and tipo_remetente = 3
              and enviada_em = '2026-12-10 17:30:03.278+00' and origem = 'sessao'
       from public.chat_mensagens where compra_id = :'compra_a' and chave_mensagem = 'm-2')
  and (select destinatario is null and tem_destinatario from public.chat_mensagens where compra_id = :'compra_a' and chave_mensagem = 'm-3')
  and (select destinatario is null and not tem_destinatario from public.chat_mensagens where compra_id = :'compra_a' and chave_mensagem = 'm-1'),
  'as mensagens são gravadas; CPF de destinatário não é guardado, só o fato de haver destinatário');
select teste.espera(
  (select conferido_em is not null and erro is null and erros_seguidos = 0 and mensagens = 3
          and desde_chat = '2026-12-10T14:30:03.278' and diligencias_em is null
          and ultima_mensagem_em = '2026-12-10 17:30:03.278+00'
   from public.monitoramento_compras where compra_id = :'compra_a'),
  'a conferência guarda a hora, de onde continuar e a última mensagem; diligência com erro não conta como conferida');
select teste.espera(
  (select conferido_em is null and erros_seguidos = 1 and erro like '%502%' and tentado_em is not null
   from public.monitoramento_compras where compra_id = :'compra_d'),
  'consulta com erro: fica sem conferência e conta o erro');
select teste.espera(
  (select consultas from public.serpro_consumo where chave_compra = '99000105000012026') = 2
  and (select consultas from public.serpro_consumo where chave_compra = '99000105000042026') = 1
  and (select count(*) from public.serpro_consumo) = 2,
  'as consultas ao Serpro são contadas por licitação');
select teste.espera(
  (select rodada_ok_em is not null and rodada_resumo ->> 'novas' = '3' from public.monitoramento_config),
  'a configuração guarda a hora e o resumo da última rodada');

-- A mesma resposta de novo (o "desde" inclui a última mensagem): nada duplica.
set local role service_role;
select public.monitoramento_rodada_gravar(format($$[
  {"compra_id": "%s", "consultas": 1,
   "chat": {"ok": true, "desde": "2026-12-10T14:30:03.278", "mensagens": [
     {"chave": "m-2", "texto": "Senhor fornecedor, envie a proposta atualizada em 2 horas.", "em": "2026-12-10T14:30:03.278-03:00", "categoria": 8, "remetente": 3}]},
   "diligencias": {"ok": true, "desde": "2026-12-10T15:00:00.000", "mensagens": [
     {"chave": "m-2", "texto": "Diligência: envie o catálogo.", "em": "2026-12-10T15:00:00.000-03:00", "remetente": 3}]}}
]$$, :'compra_a')::jsonb) as gravado \gset
reset role;
select teste.espera(
  :'gravado'::jsonb ->> 'novas' = '1'
  and (select count(*) from public.chat_mensagens where compra_id = :'compra_a') = 4
  and (select count(*) from public.chat_mensagens where compra_id = :'compra_a' and origem = 'diligencia') = 1
  and (select mensagens = 4 and diligencias_em is not null and desde_diligencias = '2026-12-10T15:00:00.000'
       from public.monitoramento_compras where compra_id = :'compra_a')
  and (select consultas from public.serpro_consumo where chave_compra = '99000105000012026') = 3,
  'mensagem repetida não duplica; a diligência entra com a própria origem; as consultas somam');

update public.monitoramento_config set rodada_em = now() - interval '1 minute';
-- No teste tudo acontece no mesmo instante: D fica como a que espera há mais tempo.
update public.monitoramento_compras set tentado_em = now() - interval '30 seconds' where compra_id = :'compra_d';
set local role service_role;
select public.monitoramento_rodada_iniciar(:'passe') as rodada \gset
select teste.espera(
  :'rodada'::jsonb -> 'compras' -> 0 ->> 'compra_id' = :'compra_d'
  and (select c ->> 'desde' = '2026-12-10T14:30:03.278' and not (c ->> 'diligencias')::boolean
              and c ->> 'desde_diligencias' = '2026-12-10T15:00:00.000'
       from jsonb_array_elements(:'rodada'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_a'),
  'a rodada seguinte começa por quem espera há mais tempo, continua de onde parou e não repete as diligências antes de 1 minuto');
reset role;

-- Cinco erros seguidos: tenta só de 5 em 5 minutos.
update public.monitoramento_compras set erros_seguidos = 5, tentado_em = now() where compra_id = :'compra_d';
update public.monitoramento_config set rodada_em = now() - interval '1 minute';
set local role service_role;
select teste.espera(
  (select count(*) from jsonb_array_elements(public.monitoramento_rodada_iniciar(:'passe') -> 'compras') c
   where c ->> 'compra_id' = :'compra_d') = 0,
  'depois de 5 erros seguidos, a licitação espera 5 minutos');
reset role;
update public.monitoramento_compras set tentado_em = now() - interval '6 minutes' where compra_id = :'compra_d';
update public.monitoramento_config set rodada_em = now() - interval '1 minute';
set local role service_role;
select teste.espera(
  (select count(*) from jsonb_array_elements(public.monitoramento_rodada_iniciar(:'passe') -> 'compras') c
   where c ->> 'compra_id' = :'compra_d') = 1,
  'passados os 5 minutos, tenta de novo');
reset role;

-- ---------------------------------------------------------------------------
-- Quem lê o chat
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f2"}';
select teste.espera(
  (select count(*) from public.chat_mensagens) = 4
  and (select count(*) from public.monitoramento_compras) = 2
  and (select conferido_em is not null and mensagens = 4 from public.monitoramento_situacao where oportunidade_id = :'op_a')
  and (select count(*) from public.monitoramento_consumo) = 2
  and (select count(*) from public.serpro_consumo) = 0,
  'membro lê o chat, a conferência e o consumo da empresa; o consumo do Serpro é só do admin');
select teste.bloqueia(
  format($$insert into public.chat_mensagens (compra_id, origem, chave_mensagem, enviada_em, texto) values (%L, 'sessao', 'falsa', now(), 'x')$$, :'compra_a'),
  'cliente não inventa mensagem');
select teste.bloqueia($$update public.chat_mensagens set texto = 'x'$$, 'cliente não altera mensagem');
select teste.bloqueia($$delete from public.chat_mensagens$$, 'cliente não apaga mensagem');
select teste.bloqueia($$update public.monitoramento_compras set conferido_em = now()$$, 'cliente não altera a conferência');
select teste.bloqueia($$delete from public.monitoramento_consumo$$, 'cliente não apaga o consumo');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000f3"}';
select teste.espera(
  (select count(*) from public.chat_mensagens) = 4
  and (select count(*) from public.chat_mensagens where compra_id = :'compra_d') = 0
  and (select count(*) from public.monitoramento_compras) = 1
  and (select count(*) from public.monitoramento_consumo) = 1,
  'a outra empresa lê só o chat da licitação que ela também acompanha, e só o próprio consumo');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b"}';
select teste.espera(
  (select count(*) from public.chat_mensagens) = 0 and (select count(*) from public.monitoramento_compras) = 0,
  'quem não acompanha a licitação não lê o chat');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a"}';
select teste.espera(
  (select count(*) from public.chat_mensagens) = 4 and (select count(*) from public.serpro_consumo) = 2
  and (select count(*) from public.monitoramento_consumo) = 3,
  'admin da plataforma lê tudo, para acompanhar o robô e o custo');
reset role;

-- ---------------------------------------------------------------------------
-- 28 dias depois de encerrar, e a chave manual
-- ---------------------------------------------------------------------------
update public.oportunidades set quadro_status_id = :'st_perdido' where id = :'op_a';
select teste.espera(
  (select ativo and resultado = 'perdida' from public.monitoramento_situacao where oportunidade_id = :'op_a'),
  'cartão encerrado hoje continua monitorado');
update public.oportunidades set quadro_status_em = now() - interval '29 days' where id = :'op_a';
select teste.espera(
  (select not ativo from public.monitoramento_situacao where oportunidade_id = :'op_a'),
  'encerrado há mais de 28 dias: para de monitorar');
update public.oportunidades set monitorar = 'ligado' where id = :'op_a';
select teste.espera(
  (select ativo from public.monitoramento_situacao where oportunidade_id = :'op_a'),
  'a chave ligada à mão vale mesmo depois dos 28 dias');
update public.oportunidades set monitorar = 'automatico' where id = :'op_a';

-- ---------------------------------------------------------------------------
-- O agendador
-- ---------------------------------------------------------------------------
select teste.falha_com(
  $$update public.monitoramento_config set url_do_robo = 'https://exemplo.com/roubo'$$,
  'monitoramento_config_url_do_robo_check', 'o endereço do robô só pode ser uma função do Supabase');
select privado.monitoramento_tique('2026-12-11 10:00:20-03');
select teste.espera((select count(*) from net.pedidos) = 0, 'sem endereço do robô, o agendador não chama nada');
update public.monitoramento_config set url_do_robo = 'https://abcdefgh.supabase.co/functions/v1/monitorar';
select privado.monitoramento_tique('2026-12-11 20:02:10-03');
select teste.espera((select count(*) from net.pedidos) = 0, 'fora de hora, o agendador não chama o robô');
select privado.monitoramento_tique('2026-12-11 10:00:20-03');
select teste.espera(
  (select count(*) from net.pedidos) = 1
  and (select url = 'https://abcdefgh.supabase.co/functions/v1/monitorar' and headers ->> 'x-passe' = :'passe' from net.pedidos),
  'na hora, com o robô ligado e licitação a conferir, o agendador chama o robô com o passe');
update public.monitoramento_config set ligado = false;
select privado.monitoramento_tique('2026-12-11 10:00:20-03');
select teste.espera((select count(*) from net.pedidos) = 1, 'robô desligado: o agendador não chama');
update public.monitoramento_config set ligado = true;
update public.oportunidades set monitorar = 'desligado' where org_id in (:'org_m', :'org_n');
select privado.monitoramento_tique('2026-12-11 10:00:20-03');
select teste.espera((select count(*) from net.pedidos) = 1, 'sem nada a conferir, o agendador não chama');
update public.oportunidades set monitorar = 'automatico' where org_id in (:'org_m', :'org_n');

-- ---------------------------------------------------------------------------
-- Limpeza: 90 dias depois de encerrar
-- ---------------------------------------------------------------------------
-- A está encerrada há 29 dias na empresa M e em andamento na empresa N; D está em andamento.
select privado.monitoramento_limpar();
select teste.espera(
  (select count(*) from public.chat_mensagens where compra_id = :'compra_a') = 4,
  'chat de licitação que alguém ainda acompanha fica');
update public.oportunidades set quadro_status_em = now() - interval '91 days' where id = :'op_a';
update public.oportunidades set status = 'descartada' where id = :'op_n';
select privado.monitoramento_limpar() as apagadas \gset
select teste.espera(
  :'apagadas' = '4'
  and (select count(*) from public.chat_mensagens where compra_id = :'compra_a') = 0
  and not exists (select 1 from public.monitoramento_compras where compra_id = :'compra_a')
  and exists (select 1 from public.monitoramento_compras where compra_id = :'compra_d'),
  'encerrada há mais de 90 dias e sem outra empresa acompanhando: o chat e a conferência são apagados');
select teste.espera(
  (select count(*) from public.serpro_consumo) = 2 and (select count(*) from public.monitoramento_consumo) = 3,
  'o registro do consumo fica, para conferir com a fatura');

-- A licitação some: o chat e a conferência vão junto; o consumo fica, sem o vínculo.
set local role service_role;
select public.monitoramento_rodada_gravar(format($$[
  {"compra_id": "%s", "consultas": 1, "chat": {"ok": true, "mensagens": [
     {"chave": "d-1", "texto": "Item 1 aberto.", "em": "2026-12-10T09:00:00-03:00", "categoria": 2, "remetente": 0}]}}
]$$, :'compra_d')::jsonb);
reset role;
delete from public.compras where id = :'compra_d';
select teste.espera(
  not exists (select 1 from public.chat_mensagens where compra_id = :'compra_d')
  and not exists (select 1 from public.monitoramento_compras where compra_id = :'compra_d')
  and (select compra_id is null from public.monitoramento_consumo where org_id = :'org_m' and chave_compra = '99000105000042026'),
  'apagada a licitação, o chat vai junto e o consumo do mês continua contado');

-- Deixa o robô desligado para os testes seguintes.
update public.monitoramento_config set ligado = false, url_do_robo = null;
