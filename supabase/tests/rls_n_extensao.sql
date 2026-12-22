-- Testes da etapa 13.2: extensão do navegador ligada por código e declarações padrão da proposta.
-- Empresa X (dona ...171, membro ...172) e empresa Y (dono ...173). Uma licitação do
-- Compras.gov.br (código 92665805001322026 no link) com proposta da empresa X.

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000171', 'dona-x@exemplo.test', now(), '{"nome":"Dona X"}'),
  ('00000000-0000-0000-0000-000000000172', 'membro-x@exemplo.test', now(), '{"nome":"Membro X"}'),
  ('00000000-0000-0000-0000-000000000173', 'dono-y@exemplo.test', now(), '{"nome":"Dono Y"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select public.criar_organizacao('Extensao X Ltda', '88999000000350', 'demais') as org_x \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000173"}';
select public.criar_organizacao('Extensao Y Ltda', '88999000000430', 'demais') as org_y \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_x', '00000000-0000-0000-0000-000000000172', 'membro', 'Membro X', 'membro-x@exemplo.test');

select id as seg_uro from public.segmentos where slug = 'urologia' \gset
select to_char(date_trunc('hour', now() + interval '10 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_futura \gset
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"66666666000191-1-000132/2026","orgao_cnpj":"66666666000191",
    "orgao_razao_social":"HOSPITAL DA EXTENSAO","orgao_esfera":"Federal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":132,"numero_compra":"132","unidade_codigo":"926658","unidade_nome":"UNIDADE DA EXTENSAO",
    "uf":"MG","municipio":"Belo Horizonte",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de materiais",
    "link_sistema_origem":"https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=92665805001322026",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_futura', :'seg_uro')::jsonb,
  format($$[
    {"numero_item":1,"descricao":"FIO GUIA","quantidade":10,"unidade":"UN","valor_unitario_estimado":160,"valor_total":1600,"segmento_ids":["%1$s"]},
    {"numero_item":2,"descricao":"CATETER","quantidade":20,"unidade":"UN","valor_unitario_estimado":70,"valor_total":1400,"segmento_ids":["%1$s"]}
  ]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra from public.compras where controle_pncp = '66666666000191-1-000132/2026' \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_x', :'compra', 3) returning id as op_x \gset

-- ---------------------------------------------------------------------------
-- Quem gera o código e quem liga
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.extensao_ligacoes', 'visitante não lê os navegadores ligados');
select teste.bloqueia('select public.extensao_gerar_codigo()', 'visitante não gera código');
select teste.bloqueia($$select public.extensao_ligar('ABCDE-FGHJK', 'Chrome')$$, 'visitante não liga a extensão direto no banco');
select teste.bloqueia($$select public.extensao_proposta('lsx_x', '92665805001322026')$$, 'visitante não pede proposta direto no banco');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select teste.bloqueia($$select public.extensao_ligar('ABCDE-FGHJK', 'Chrome')$$, 'usuário logado não liga a extensão direto no banco');
select teste.bloqueia($$select public.extensao_proposta('lsx_x', '92665805001322026')$$, 'usuário logado não pede proposta pela chave');
select teste.bloqueia('select 1 from privado.extensao_chaves', 'usuário logado não lê as chaves');
select teste.bloqueia('select 1 from privado.extensao_codigos', 'usuário logado não lê os códigos');
select public.extensao_gerar_codigo() as codigo_velho \gset
select public.extensao_gerar_codigo() as codigo \gset
select teste.espera(:'codigo' ~ '^[A-HJ-NP-Z2-9]{5}-[A-HJ-NP-Z2-9]{5}$', 'o código tem 10 símbolos, sem I, O, 0 e 1');
select teste.espera(:'codigo' <> :'codigo_velho', 'cada código é diferente');
reset role;
select teste.espera(
  (select count(*) = 1 and bool_and(expira_em between now() + interval '9 minutes' and now() + interval '11 minutes')
   from privado.extensao_codigos where user_id = '00000000-0000-0000-0000-000000000172'),
  'gerar outro código cancela o anterior, e ele vale 10 minutos');
select teste.espera(
  not exists (select 1 from privado.extensao_codigos where codigo_resumo = :'codigo' or codigo_resumo like '%' || replace(:'codigo', '-', '') || '%'),
  'o banco guarda só o resumo do código');

set local role service_role;
select teste.espera(
  public.extensao_ligar(:'codigo_velho', 'Chrome') = '{"ok":false,"motivo":"codigo"}'::jsonb,
  'código cancelado não liga');
select teste.espera(
  public.extensao_ligar('ZZZZZ-ZZZZZ', 'Chrome') = '{"ok":false,"motivo":"codigo"}'::jsonb
  and public.extensao_ligar('curto', 'Chrome') = '{"ok":false,"motivo":"codigo"}'::jsonb
  and public.extensao_ligar(null, 'Chrome') = '{"ok":false,"motivo":"codigo"}'::jsonb,
  'código errado, curto ou vazio não liga');
-- A pessoa digita em minúsculas e sem traço: vale do mesmo jeito.
select public.extensao_ligar(lower(replace(:'codigo', '-', ' ')), '  Chrome no Windows  ', '1.0.0') as ligou \gset
select teste.espera(
  (:'ligou'::jsonb ->> 'ok')::boolean and :'ligou'::jsonb ->> 'chave' ~ '^lsx_[0-9a-f]{64}$'
  and :'ligou'::jsonb ->> 'empresa' = 'Extensao X Ltda' and :'ligou'::jsonb ->> 'pessoa' = 'Membro X',
  'código certo liga e devolve a chave, a empresa e a pessoa');
select :'ligou'::jsonb ->> 'chave' as chave \gset
select teste.espera(
  public.extensao_ligar(:'codigo', 'Chrome') = '{"ok":false,"motivo":"codigo"}'::jsonb,
  'o código vale uma vez só');
reset role;
select teste.espera(
  (select count(*) = 1 and bool_and(nome = 'Chrome no Windows' and versao = '1.0.0' and desligado_em is null
      and user_id = '00000000-0000-0000-0000-000000000172' and org_id = :'org_x')
   from public.extensao_ligacoes),
  'a ligação fica com o nome do navegador, a versão e quem ligou');
select teste.espera(
  (select count(*) = 1 and bool_and(chave_resumo ~ '^[0-9a-f]{64}$' and chave_resumo <> :'chave'
      and position(substr(:'chave', 5) in chave_resumo) = 0)
   from privado.extensao_chaves),
  'o banco guarda só o resumo da chave');

-- Código vencido.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select public.extensao_gerar_codigo() as codigo_vencido \gset
reset role;
update privado.extensao_codigos set expira_em = now() - interval '1 second'
where user_id = '00000000-0000-0000-0000-000000000171';
set local role service_role;
select teste.espera(
  public.extensao_ligar(:'codigo_vencido', 'Edge') = '{"ok":false,"motivo":"codigo"}'::jsonb,
  'código vencido não liga');
reset role;

-- ---------------------------------------------------------------------------
-- A proposta pela chave
-- ---------------------------------------------------------------------------
set local role service_role;
select teste.espera(
  public.extensao_proposta('lsx_' || repeat('0', 64), '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb
  and public.extensao_proposta('qualquer', '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb
  and public.extensao_proposta(null, '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'chave errada, mal formada ou vazia não recebe nada');
select teste.espera(
  public.extensao_proposta(:'chave', 'abc') ->> 'situacao' = 'sem_codigo'
  and public.extensao_proposta(:'chave', '11111105000012026') ->> 'situacao' = 'licitacao_desconhecida',
  'código de compra mal formado ou que o site não tem');
select public.extensao_proposta(:'chave', '92665805001322026') as r \gset
select teste.espera(
  :'r'::jsonb ->> 'situacao' = 'fora_do_quadro' and :'r'::jsonb -> 'licitacao' ->> 'numero' = '132'
  and :'r'::jsonb -> 'licitacao' ->> 'orgao' = 'HOSPITAL DA EXTENSAO' and :'r'::jsonb -> 'licitacao' ->> 'unidade' = 'UNIDADE DA EXTENSAO'
  and not (:'r'::jsonb ? 'proposta') and not (:'r'::jsonb -> 'licitacao' ? 'oportunidade'),
  'licitação que a empresa não aprovou: só os dados públicos da licitação');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select public.decidir_oportunidade(:'op_x', 'aprovada');
reset role;
set local role service_role;
select teste.espera(
  public.extensao_proposta(:'chave', '92665805001322026') ->> 'situacao' = 'sem_proposta',
  'licitação aprovada, ainda sem proposta');
reset role;

insert into public.propostas (org_id, oportunidade_id, criado_por)
values (:'org_x', :'op_x', '00000000-0000-0000-0000-000000000172') returning id as proposta \gset
insert into public.proposta_itens
  (proposta_id, org_id, numero_item, descricao, quantidade, origem, entra, marca_fabricante, modelo,
   quantidade_ofertada, valor_unitario, valor_final_minimo)
values
  (:'proposta', :'org_x', 1, 'FIO GUIA', 10, 'manual', true, 'MARCA A / FAB A', 'RF13A', 10, 150.1234, 98),
  (:'proposta', :'org_x', 2, 'CATETER', 20, 'manual', false, 'MARCA B', 'C100', 20, 80, 60);

set local role service_role;
select public.extensao_proposta(:'chave', '92665805001322026', '1.2.0') as r \gset
select teste.espera(
  :'r'::jsonb ->> 'situacao' = 'em_preparo' and :'r'::jsonb -> 'licitacao' ->> 'oportunidade' = :'op_x'
  and jsonb_array_length(:'r'::jsonb -> 'proposta' -> 'itens') = 1,
  'proposta em preparo: vem com a situação e só com os itens que entram');
select teste.espera(
  (:'r'::jsonb -> 'proposta' -> 'itens' -> 0) - 'selo' = '{"numero":1,"descricao":"FIO GUIA","quantidade":10,"valor_unitario":150.1234,"marca_fabricante":"MARCA A / FAB A","modelo":"RF13A"}'::jsonb
  and :'r'::jsonb -> 'proposta' -> 'itens' -> 0 ->> 'selo' ~ '^[0-9a-f]{32}$',
  'o item leva número, descrição, quantidade, valor, marca, modelo e o selo (sem mais nada)');
select teste.espera(
  position('minimo' in :'r') = 0
  and not exists (select 1 from jsonb_array_elements(:'r'::jsonb -> 'proposta' -> 'itens') e where e::text like '%98%'),
  'com a proposta em preparo, o valor final mínimo (piso) não vai para a extensão');
select teste.espera(
  :'r'::jsonb ? 'declaracoes' and :'r'::jsonb -> 'declaracoes' = 'null'::jsonb,
  'sem padrão autorizado, as declarações vão vazias para a extensão');
reset role;
select teste.espera(
  (select ultimo_uso_em is not null and versao = '1.0.0' from public.extensao_ligacoes where org_id = :'org_x'),
  'o último uso fica registrado (no máximo uma gravação por minuto)');

update public.propostas set situacao = 'pronta', pronta_em = now() where id = :'proposta';
set local role service_role;
select teste.espera(
  public.extensao_proposta(:'chave', '92665805001322026') ->> 'situacao' = 'pronta',
  'proposta marcada como pronta');
-- Etapa 13.4: com a proposta pronta, o piso acompanha o item, para a extensão mostrar na disputa.
select public.extensao_proposta(:'chave', '92665805001322026') as r \gset
select teste.espera(
  (:'r'::jsonb -> 'proposta' -> 'itens' -> 0 ->> 'valor_final_minimo')::numeric = 98
  and jsonb_array_length(:'r'::jsonb -> 'proposta' -> 'itens') = 1
  and position('60' in (:'r'::jsonb -> 'proposta' -> 'itens')::text) = 0,
  'com a proposta pronta, o piso vai junto do item (e nada do item que não entra)');
reset role;
update public.proposta_itens set valor_final_minimo = null where proposta_id = :'proposta' and numero_item = 1;
set local role service_role;
select teste.espera(
  not ((public.extensao_proposta(:'chave', '92665805001322026') -> 'proposta' -> 'itens' -> 0) ? 'valor_final_minimo'),
  'item sem piso vai sem o campo do piso');
reset role;
update public.proposta_itens set valor_final_minimo = 98 where proposta_id = :'proposta' and numero_item = 1;

-- ---------------------------------------------------------------------------
-- Quem vê e quem desliga
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000173"}';
select teste.espera((select count(*) from public.extensao_ligacoes) = 0, 'outra empresa não vê os navegadores ligados');
reset role;
select id as ligacao from public.extensao_ligacoes where org_id = :'org_x' \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000173"}';
select teste.falha_com(format($$select public.extensao_desligar(%L)$$, :'ligacao'), 'não encontrado', 'outra empresa não desliga');
select teste.bloqueia(format($$update public.extensao_ligacoes set desligado_em = now() where id = %L$$, :'ligacao'), 'ninguém altera a ligação direto na tabela');
select teste.bloqueia(format($$delete from public.extensao_ligacoes where id = %L$$, :'ligacao'), 'ninguém apaga a ligação direto na tabela');

-- A dona liga o navegador dela; o membro não desliga o da dona, a dona desliga o do membro.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select teste.espera((select count(*) from public.extensao_ligacoes) = 1, 'a dona vê o navegador que o membro ligou');
select public.extensao_gerar_codigo() as codigo_dona \gset
reset role;
set local role service_role;
select public.extensao_ligar(:'codigo_dona', 'Edge') ->> 'chave' as chave_dona \gset
reset role;
select id as ligacao_dona from public.extensao_ligacoes where user_id = '00000000-0000-0000-0000-000000000171' \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select teste.falha_com(format($$select public.extensao_desligar(%L)$$, :'ligacao_dona'), 'Só quem ligou', 'o membro não desliga o navegador de outra pessoa');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select public.extensao_desligar(:'ligacao');
reset role;
select teste.espera(
  (select desligado_em is not null and desligado_por = '00000000-0000-0000-0000-000000000171' from public.extensao_ligacoes where id = :'ligacao')
  and not exists (select 1 from privado.extensao_chaves where ligacao_id = :'ligacao'),
  'a dona desliga o navegador do membro: fica o registro e a chave some');
set local role service_role;
select teste.espera(
  public.extensao_proposta(:'chave', '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'navegador desligado não recebe mais nada');
select teste.espera(
  public.extensao_proposta(:'chave_dona', '92665805001322026') ->> 'situacao' = 'pronta',
  'o outro navegador continua ligado');
reset role;

-- A própria extensão desliga o navegador (botão "Desligar este navegador").
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select teste.bloqueia($$select public.extensao_desligar_pela_chave('lsx_' || repeat('a', 64))$$, 'quem está logado não desliga pela chave');
reset role;
set local role anon;
select teste.bloqueia($$select public.extensao_desligar_pela_chave('lsx_' || repeat('a', 64))$$, 'visitante não desliga pela chave');
reset role;
set local role service_role;
select teste.espera(
  public.extensao_desligar_pela_chave('lsx_' || repeat('a', 64)) = '{"ok":false,"motivo":"chave"}'::jsonb
  and public.extensao_desligar_pela_chave('qualquer coisa') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'chave que não existe não desliga nada');
select teste.espera(public.extensao_desligar_pela_chave(:'chave_dona') = '{"ok":true}'::jsonb, 'a extensão desliga o próprio navegador');
select teste.espera(
  public.extensao_proposta(:'chave_dona', '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'depois de desligar pela extensão, a chave não vale mais');
select teste.espera(
  public.extensao_desligar_pela_chave(:'chave_dona') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'desligar duas vezes não dá erro: a chave já não existe');
reset role;
select teste.espera(
  (select desligado_em is not null and desligado_por = '00000000-0000-0000-0000-000000000171' from public.extensao_ligacoes where id = :'ligacao_dona')
  and not exists (select 1 from privado.extensao_chaves where ligacao_id = :'ligacao_dona'),
  'fica o registro de quem desligou e a chave some do banco');

-- Quem sai da empresa perde a ligação.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select public.extensao_gerar_codigo() as codigo_membro \gset
reset role;
set local role service_role;
select public.extensao_ligar(:'codigo_membro', 'Chrome') ->> 'chave' as chave_membro \gset
select teste.espera(public.extensao_proposta(:'chave_membro', '92665805001322026') ->> 'situacao' = 'pronta', 'o membro liga de novo');
reset role;
delete from public.membros where user_id = '00000000-0000-0000-0000-000000000172';
set local role service_role;
select teste.espera(
  public.extensao_proposta(:'chave_membro', '92665805001322026') = '{"ok":false,"motivo":"chave"}'::jsonb,
  'quem sai da empresa perde a ligação');
reset role;
select teste.espera(
  not exists (select 1 from public.extensao_ligacoes where user_id = '00000000-0000-0000-0000-000000000172'),
  'as ligações de quem saiu são apagadas');

-- ---------------------------------------------------------------------------
-- Declarações padrão da proposta
-- ---------------------------------------------------------------------------
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_x', '00000000-0000-0000-0000-000000000172', 'membro', 'Membro X', 'membro-x@exemplo.test');

set local role anon;
select teste.bloqueia('select 1 from public.proposta_declaracoes', 'visitante não lê as declarações');
select teste.bloqueia('select 1 from public.proposta_declaracoes_historico', 'visitante não lê o registro das declarações');
select teste.bloqueia($$select public.proposta_declaracoes_salvar(true, false, false, '2026-12-16')$$, 'visitante não autoriza declarações');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select teste.falha_com(
  $$select public.proposta_declaracoes_salvar(true, false, false, '2026-12-16')$$,
  'Só o responsável', 'membro comum não autoriza as declarações');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000171"}';
select teste.falha_com(
  $$select public.proposta_declaracoes_salvar(null, false, false, '2026-12-16')$$,
  'Termo de Aceitação', 'o termo precisa de resposta');
select teste.falha_com(
  $$select public.proposta_declaracoes_salvar(true, false, false, 'ontem')$$,
  'Versão do termo', 'a versão do termo tem formato de data');
select public.proposta_declaracoes_salvar(true, null, false, '2026-12-16');
select teste.espera(
  (select aceitar_termo and equidade is null and integridade = false and termo_versao = '2026-12-16'
      and autorizado_por = '00000000-0000-0000-0000-000000000171' and autorizado_nome = 'Dona X'
      and autorizado_em > now() - interval '1 minute'
   from public.proposta_declaracoes),
  'a dona autoriza: fica o padrão, quem autorizou e quando');
select public.proposta_declaracoes_salvar(false, true, true, '2026-12-16');
select teste.espera(
  (select not aceitar_termo and equidade and integridade from public.proposta_declaracoes),
  'salvar de novo troca o padrão');
select teste.espera(
  (select count(*) = 2 and bool_and(autorizado_nome = 'Dona X') from public.proposta_declaracoes_historico),
  'cada autorização fica no registro');
select teste.bloqueia($$update public.proposta_declaracoes set aceitar_termo = true$$, 'ninguém altera as declarações direto na tabela');
select teste.bloqueia($$delete from public.proposta_declaracoes_historico$$, 'ninguém apaga o registro das declarações');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select teste.espera(
  (select count(*) from public.proposta_declaracoes) = 1 and (select count(*) from public.proposta_declaracoes_historico) = 2,
  'o membro lê o padrão e o registro da empresa');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000173"}';
select teste.espera(
  (select count(*) from public.proposta_declaracoes) = 0 and (select count(*) from public.proposta_declaracoes_historico) = 0,
  'outra empresa não lê as declarações');
reset role;

-- A extensão recebe o padrão que está valendo, com quem autorizou e quando.
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-000000000172"}';
select public.extensao_gerar_codigo() as codigo_decl \gset
reset role;
set local role service_role;
select public.extensao_ligar(:'codigo_decl', 'Chrome') ->> 'chave' as chave_decl \gset
select public.extensao_proposta(:'chave_decl', '92665805001322026') as r \gset
reset role;
select teste.espera(
  (:'r'::jsonb -> 'declaracoes') - 'autorizado_em'
    = '{"aceitar_termo":false,"termo_versao":"2026-12-16","equidade":true,"integridade":true,"autorizado_nome":"Dona X"}'::jsonb
  and (:'r'::jsonb -> 'declaracoes' ->> 'autorizado_em')::timestamptz > now() - interval '1 minute',
  'a extensão recebe o padrão das declarações, quem autorizou e quando (sem mais nada)');
select teste.espera(
  :'r'::jsonb ->> 'situacao' = 'pronta' and jsonb_array_length(:'r'::jsonb -> 'proposta' -> 'itens') >= 1,
  'a proposta continua vindo junto com as declarações');
