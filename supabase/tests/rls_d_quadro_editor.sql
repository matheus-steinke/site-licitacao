-- Testes da etapa 12, parte 3: editor do quadro (colunas e status).
-- Cria a própria empresa (dono ...e1, membro ...e2), outra empresa (dono ...e3) e duas
-- licitações com datas relativas a hoje: uma por disputar e outra já disputada.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000e1', 'dono-e@exemplo.test', now(), '{"nome":"Dona E"}'),
  ('00000000-0000-0000-0000-0000000000e2', 'membro-e@exemplo.test', now(), '{"nome":"Membro E"}'),
  ('00000000-0000-0000-0000-0000000000e3', 'dono-f@exemplo.test', now(), '{"nome":"Dono F"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.criar_organizacao('Editor E Ltda', '55666777000373', 'demais') as org_e \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select public.criar_organizacao('Editor F Ltda', '55666777000454', 'demais') as org_f \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_e', '00000000-0000-0000-0000-0000000000e2', 'membro', 'Membro E', 'membro-e@exemplo.test');

select id as et_disputar from public.quadro_etapas where org_id = :'org_e' and nome = 'A disputar' \gset
select id as et_selecao from public.quadro_etapas where org_id = :'org_e' and nome = 'Seleção' \gset
select id as et_amostra from public.quadro_etapas where org_id = :'org_e' and nome = 'Amostra' \gset
select id as et_recurso from public.quadro_etapas where org_id = :'org_e' and nome = 'Recurso' \gset
select id as et_encerrada from public.quadro_etapas where org_id = :'org_e' and nome = 'Encerrada' \gset
select id as et_amostra_f from public.quadro_etapas where org_id = :'org_f' and nome = 'Amostra' \gset
select id as st_agendada from public.quadro_status where org_id = :'org_e' and nome = 'Agendada' \gset
select id as st_enviada from public.quadro_status where org_id = :'org_e' and nome = 'Proposta Enviada' \gset
select id as st_julgamento from public.quadro_status where org_id = :'org_e' and nome = 'Aguardando Julgamento' \gset
select id as st_solicitada from public.quadro_status where org_id = :'org_e' and nome = 'Amostra Solicitada' \gset
select id as st_amostra_enviada from public.quadro_status where org_id = :'org_e' and nome = 'Amostra enviada' \gset
select id as st_homologada from public.quadro_status where org_id = :'org_e' and nome = 'Homologada' \gset
select id as st_perdido from public.quadro_status where org_id = :'org_e' and nome = 'Perdido' \gset
select id as st_elaborar from public.quadro_status where org_id = :'org_e' and nome = 'Elaborar Recurso' \gset
select id as st_agendada_f from public.quadro_status where org_id = :'org_f' and nome = 'Agendada' \gset

-- Duas licitações e os cartões delas: um por disputar (em "Agendada") e um já disputado
-- (em "Amostra Solicitada").
select to_char(date_trunc('hour', now() + interval '10 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_futura,
       to_char(date_trunc('hour', now() - interval '5 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_passada \gset
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-000031/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO QUADRO","orgao_esfera":"Municipal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":31,"numero_compra":"31","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_futura', :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-000032/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO QUADRO","orgao_esfera":"Municipal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":32,"numero_compra":"32","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de sondas",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_passada', :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"SONDA URETRAL 12FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":5,"valor_total":50,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra_futura from public.compras where controle_pncp = '22222222000191-1-000031/2026' \gset
select id as compra_passada from public.compras where controle_pncp = '22222222000191-1-000032/2026' \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_e', :'compra_futura', 1) returning id as op_futura \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_e', :'compra_passada', 1) returning id as op_passada \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_f', :'compra_passada', 1) returning id as op_f \gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select public.decidir_oportunidade(:'op_f', 'aprovada');
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.decidir_oportunidade(:'op_futura', 'aprovada');
select public.decidir_oportunidade(:'op_passada', 'aprovada');
select public.quadro_mover(:'op_passada', :'st_solicitada');
reset role;
select prazo_acao as prazo_da_passada from public.oportunidades where id = :'op_passada' \gset

-- ---------------------------------------------------------------------------
-- Quem pode editar
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia(
  format($$select public.quadro_salvar_etapa(%L, null, 'Do visitante')$$, :'org_e'), 'visitante não cria coluna');
select teste.bloqueia(
  format($$select public.quadro_excluir_status(%L)$$, :'st_elaborar'), 'visitante não apaga status');
select teste.bloqueia('select 1 from public.quadro_status_uso', 'visitante não lê o uso dos status');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2"}';
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, null, 'Do membro')$$, :'org_e'),
  'Só o responsável', 'membro que não é o responsável não cria coluna');
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, %L, 'Outro nome')$$, :'org_e', :'et_recurso'),
  'Só o responsável', 'nem renomeia coluna');
select teste.falha_com(
  format($$select public.quadro_ordenar_etapas(%L, array[%L]::uuid[])$$, :'org_e', :'et_recurso'),
  'Só o responsável', 'nem reordena colunas');
select teste.falha_com(
  format($$select public.quadro_excluir_etapa(%L, %L)$$, :'et_recurso', :'et_selecao'),
  'Só o responsável', 'nem apaga coluna');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Do membro', 'andamento', false, null, null, null)$$, :'org_e', :'et_recurso'),
  'Só o responsável', 'nem cria status');
select teste.falha_com(
  format($$select public.quadro_ordenar_status(%L, array[%L]::uuid[])$$, :'et_recurso', :'st_elaborar'),
  'Só o responsável', 'nem reordena status');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L)$$, :'st_elaborar'),
  'Só o responsável', 'nem apaga status');
select teste.espera(
  (select count(*) = 2 and sum(cartoes) = 2 from public.quadro_status_uso),
  'membro vê quantas licitações há em cada status, só da própria empresa');

-- O responsável de outra empresa não alcança este quadro.
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3"}';
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, null, 'De fora')$$, :'org_e'),
  'Só o responsável', 'responsável de outra empresa não cria coluna aqui');
select teste.falha_com(
  format($$select public.quadro_excluir_etapa(%L)$$, :'et_recurso'),
  'Coluna não encontrada', 'não apaga coluna daqui');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L)$$, :'st_elaborar'),
  'Status não encontrado', 'não apaga status daqui');
select teste.falha_com(
  format($$select public.quadro_ordenar_status(%L, array[%L]::uuid[])$$, :'et_recurso', :'st_elaborar'),
  'Coluna não encontrada', 'não reordena status daqui');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, %L, %L, 'Invadido', 'andamento', false, null, null, null)$$,
    :'org_f', :'st_elaborar', :'et_amostra_f'),
  'Status não encontrado', 'não altera status daqui passando a própria empresa');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Em coluna alheia', 'andamento', false, null, null, null)$$,
    :'org_f', :'et_recurso'),
  'Coluna não encontrada', 'não cria status em coluna daqui');

-- ---------------------------------------------------------------------------
-- Colunas: criar, renomear, reordenar
-- ---------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.quadro_salvar_etapa(:'org_e', null, '  Pós   venda ') as et_nova \gset
select teste.espera(
  (select nome = 'Pós venda' and ordem = 9 from public.quadro_etapas where id = :'et_nova'),
  'o responsável cria uma coluna: entra no fim, com o nome sem espaços sobrando');
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, null, 'pós VENDA')$$, :'org_e'),
  'Já existe uma coluna', 'nome de coluna repetido é recusado, sem diferenciar maiúsculas');
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, null, '   ')$$, :'org_e'),
  'de 1 a 40', 'coluna sem nome é recusada');
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, %L, 'Roubada')$$, :'org_e', :'et_amostra_f'),
  'Coluna não encontrada', 'não renomeia coluna de outra empresa');
select public.quadro_salvar_etapa(:'org_e', :'et_nova', 'Pós-venda');
select public.quadro_salvar_etapa(:'org_e', :'et_nova', 'PÓS-VENDA');
select teste.espera(
  (select nome = 'PÓS-VENDA' from public.quadro_etapas where id = :'et_nova'),
  'renomeia a coluna, inclusive só trocando maiúsculas');

select teste.falha_com(
  format($$select public.quadro_ordenar_etapas(%L, array[%L, %L]::uuid[])$$, :'org_e', :'et_nova', :'et_disputar'),
  'As colunas mudaram', 'reordenar com a lista incompleta é recusado');
select teste.falha_com(
  format($$select public.quadro_ordenar_etapas(%L, (select array_agg(id) from (
      select id from public.quadro_etapas where org_id = %L and id <> %L
      union all select %L::uuid) t))$$, :'org_e', :'org_e', :'et_nova', :'et_amostra_f'),
  'As colunas mudaram', 'reordenar com coluna de outra empresa é recusado');
select public.quadro_ordenar_etapas(:'org_e',
  (select array_agg(id order by (id = :'et_nova') desc, ordem) from public.quadro_etapas where org_id = :'org_e'));
select teste.espera(
  (select string_agg(nome, ' | ' order by ordem) from public.quadro_etapas where org_id = :'org_e')
    = 'PÓS-VENDA | A disputar | Seleção | Amostra | Recurso | Ganha, sem ATA | Com ATA | Encerrada | Suspenso/Revogado',
  'reordena as colunas: a nova foi para a frente');

-- ---------------------------------------------------------------------------
-- Status: criar e validar
-- ---------------------------------------------------------------------------
select public.quadro_salvar_status(:'org_e', null, :'et_nova', ' Entrega  agendada ', 'ganha', false, ' Confirmar entrega ', 'dias_uteis', 2) as st_novo \gset
select teste.espera(
  (select nome = 'Entrega agendada' and etapa_id = :'et_nova' and ordem = 1 and resultado = 'ganha' and not inicial
          and acao_padrao = 'Confirmar entrega' and prazo_tipo = 'dias_uteis' and prazo_dias = 2
   from public.quadro_status where id = :'st_novo'),
  'o responsável cria um status, com resultado, ação e prazo padrão');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'ENTREGA agendada', 'ganha', false, null, null, null)$$, :'org_e', :'et_selecao'),
  'Já existe um status', 'nome de status repetido é recusado, mesmo em outra coluna');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, '', 'andamento', false, null, null, null)$$, :'org_e', :'et_nova'),
  'de 1 a 60', 'status sem nome é recusado');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Estranho', 'talvez', false, null, null, null)$$, :'org_e', :'et_nova'),
  'Resultado inválido', 'resultado fora da lista é recusado');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Sem dias', 'andamento', false, null, 'dias', null)$$, :'org_e', :'et_nova'),
  'de 1 a 365', 'prazo sem a quantidade de dias é recusado');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Dias demais', 'andamento', false, null, 'dias', 400)$$, :'org_e', :'et_nova'),
  'de 1 a 365', 'prazo acima de 365 dias é recusado');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Tipo torto', 'andamento', false, null, 'semanas', 2)$$, :'org_e', :'et_nova'),
  'de 1 a 365', 'tipo de prazo fora da lista é recusado');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Coluna alheia', 'andamento', false, null, null, null)$$, :'org_e', :'et_amostra_f'),
  'Coluna não encontrada', 'status não entra em coluna de outra empresa');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, null, %L, 'Inicial ganho', 'ganha', true, null, null, null)$$, :'org_e', :'et_nova'),
  'em andamento', 'status inicial não pode ser de resultado');
select public.quadro_salvar_status(:'org_e', null, :'et_nova', 'Sem prazo', 'andamento', false, '  ', '', 30) as st_sem_prazo \gset
select teste.espera(
  (select acao_padrao is null and prazo_tipo is null and prazo_dias is null and ordem = 2
   from public.quadro_status where id = :'st_sem_prazo'),
  'sem tipo de prazo, os dias são ignorados; ação em branco fica vazia; o novo entra no fim da coluna');

-- ---------------------------------------------------------------------------
-- Status inicial: sempre um, e só um
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, %L, %L, 'Agendada', 'andamento', false, 'Subir proposta na plataforma', 'uteis_antes_da_disputa', 1)$$,
    :'org_e', :'st_agendada', :'et_disputar'),
  'Para trocar, marque outro', 'o status inicial não deixa de ser inicial sem outro no lugar');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L, %L)$$, :'st_agendada', :'st_enviada'),
  'status inicial', 'o status inicial não é apagado');
select public.quadro_salvar_status(:'org_e', :'st_sem_prazo', :'et_nova', 'Triagem interna', 'andamento', true, 'Conferir edital', 'dias', 2);
select teste.espera(
  (select count(*) = 1 and bool_and(id = :'st_sem_prazo') from public.quadro_status where org_id = :'org_e' and inicial)
  and (select nome = 'Triagem interna' and acao_padrao = 'Conferir edital' from public.quadro_status where id = :'st_sem_prazo'),
  'marcar outro status como inicial tira a marca do anterior: continua um só');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, %L, %L, 'Triagem interna', 'sem_resultado', true, null, null, null)$$,
    :'org_e', :'st_sem_prazo', :'et_nova'),
  'em andamento', 'o status inicial não vira status de resultado');
-- Volta o inicial para "Agendada", para o resto do arquivo.
select public.quadro_salvar_status(:'org_e', :'st_agendada', :'et_disputar', 'Agendada', 'andamento', true, 'Subir proposta na plataforma', 'uteis_antes_da_disputa', 1);
select teste.espera(
  (select count(*) = 1 and bool_and(id = :'st_agendada') from public.quadro_status where org_id = :'org_e' and inicial),
  'e o inicial volta para "Agendada"');

-- ---------------------------------------------------------------------------
-- Mudar o resultado de um status com licitações
-- ---------------------------------------------------------------------------
select public.quadro_mover(:'op_futura', :'st_enviada');
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, %L, %L, 'Proposta Enviada', 'ganha', false, 'Registrar o resultado da disputa', 'uteis_apos_a_disputa', 1)$$,
    :'org_e', :'st_enviada', :'et_disputar'),
  'ainda não foram disputadas', 'status com licitação por disputar não vira status de ganha');
select public.quadro_mover(:'op_futura', :'st_agendada');

select public.quadro_salvar_status(:'org_e', :'st_solicitada', :'et_amostra', 'Amostra Solicitada', 'ganha', false, 'Enviar amostras', 'dias_uteis', 1);
reset role;
select teste.espera(
  (select status = 'ganha' and quadro_status_id = :'st_solicitada' and proxima_acao = 'Enviar amostras'
          and prazo_acao = :'prazo_da_passada'
   from public.oportunidades where id = :'op_passada'),
  'status vira "ganha": a licitação já disputada que estava nele passa a ganha, sem mexer na ação nem no prazo');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.quadro_salvar_status(:'org_e', :'st_solicitada', :'et_amostra', 'Amostra Solicitada', 'sem_resultado', false, 'Enviar amostras', 'dias_uteis', 1);
reset role;
select teste.espera(
  (select status = 'aprovada' from public.oportunidades where id = :'op_passada')
  and (select resultado_no_quadro = 'sem_resultado' from public.oportunidades_aprovadas where id = :'op_passada'),
  'status vira "sem resultado": a licitação volta a aprovada e sai dos números do Dashboard');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.quadro_salvar_status(:'org_e', :'st_solicitada', :'et_amostra', 'Amostra Solicitada', 'andamento', false, 'Enviar amostras', 'dias_uteis', 1);

-- Sempre sobra um status de ganha e um de perdida.
select teste.falha_com(
  format($$select public.quadro_salvar_status(%L, %L, %L, 'Perdido', 'sem_resultado', false, null, null, null)$$,
    :'org_e', :'st_perdido', :'et_encerrada'),
  'pelo menos um status de licitação perdida', 'o único status de perdida não muda de resultado');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L)$$, :'st_perdido'),
  'pelo menos um status de licitação perdida', 'nem é apagado');
select public.quadro_salvar_status(:'org_e', null, :'et_encerrada', 'Desclassificado', 'perdida', false, null, null, null) as st_desclassificado \gset
select public.quadro_excluir_status(:'st_perdido');
select teste.espera(
  not exists (select 1 from public.quadro_status where id = :'st_perdido'),
  'com outro status de perdida no quadro, o primeiro pode ser apagado');

-- ---------------------------------------------------------------------------
-- Mudar a ação padrão
-- ---------------------------------------------------------------------------
select public.quadro_atualizar_cartao(:'op_futura', '{"proxima_acao": "Ligar para o pregoeiro"}'::jsonb);
select public.quadro_salvar_status(:'org_e', :'st_solicitada', :'et_amostra', 'Amostra Solicitada', 'andamento', false, 'Separar e enviar as amostras', 'dias_uteis', 5);
select public.quadro_salvar_status(:'org_e', :'st_agendada', :'et_disputar', 'Agendada', 'andamento', true, 'Cadastrar a proposta', 'uteis_antes_da_disputa', 2);
reset role;
select teste.espera(
  (select proxima_acao = 'Separar e enviar as amostras' and prazo_acao = :'prazo_da_passada'
   from public.oportunidades where id = :'op_passada'),
  'ação padrão nova: a licitação que estava com a ação antiga recebe a nova, e o prazo dela não muda');
select teste.espera(
  (select proxima_acao = 'Ligar para o pregoeiro' from public.oportunidades where id = :'op_futura'),
  'a licitação com uma ação escrita à mão fica como está');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';

-- ---------------------------------------------------------------------------
-- Trocar o status de coluna e reordenar
-- ---------------------------------------------------------------------------
select public.quadro_salvar_status(:'org_e', :'st_elaborar', :'et_selecao', 'Elaborar Recurso', 'andamento', false, null, null, null);
select teste.espera(
  (select etapa_id = :'et_selecao' and ordem = 5 from public.quadro_status where id = :'st_elaborar'),
  'status muda de coluna e entra no fim dela');
select teste.falha_com(
  format($$select public.quadro_ordenar_status(%L, array[%L, %L]::uuid[])$$, :'et_selecao', :'st_elaborar', :'st_julgamento'),
  'Os status desta coluna mudaram', 'reordenar status com a lista incompleta é recusado');
select teste.falha_com(
  format($$select public.quadro_ordenar_status(%L, (select array_agg(id) from (
      select id from public.quadro_status where etapa_id = %L and id <> %L
      union all select %L::uuid) t))$$, :'et_selecao', :'et_selecao', :'st_elaborar', :'st_agendada'),
  'Os status desta coluna mudaram', 'reordenar com status de outra coluna é recusado');
select public.quadro_ordenar_status(:'et_selecao',
  (select array_agg(id order by (id = :'st_elaborar') desc, ordem) from public.quadro_status where etapa_id = :'et_selecao'));
select teste.espera(
  (select string_agg(nome, ' | ' order by ordem) from public.quadro_status where etapa_id = :'et_selecao')
    = 'Elaborar Recurso | Seleção de Fornecedores | Aguardando Julgamento | 2º, 3º, 4º... lugar na disputa | Em diligência',
  'reordena os status dentro da coluna');

-- ---------------------------------------------------------------------------
-- Apagar status com licitações
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L)$$, :'st_solicitada'),
  'escolha o status que vai recebê-las', 'status com licitações não é apagado sem destino');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L, %L)$$, :'st_solicitada', :'st_solicitada'),
  'escolha o status que vai recebê-las', 'o destino não pode ser o próprio status');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L, %L)$$, :'st_solicitada', :'st_agendada_f'),
  'escolha o status que vai recebê-las', 'o destino não pode ser de outra empresa');
select public.quadro_mover(:'op_futura', :'st_enviada');
select teste.falha_com(
  format($$select public.quadro_excluir_status(%L, %L)$$, :'st_enviada', :'st_homologada'),
  'ainda não foram disputadas', 'licitação por disputar não vai para um status de ganha ao apagar o status dela');
select public.quadro_excluir_status(:'st_solicitada', :'st_amostra_enviada');
reset role;
select teste.espera(
  not exists (select 1 from public.quadro_status where id = :'st_solicitada')
  and (select quadro_status_id = :'st_amostra_enviada' and status = 'aprovada' and proxima_acao = 'Enviar amostras'
       from public.oportunidades where id = :'op_passada'),
  'apagar o status com destino: a licitação vai para o destino, com a ação padrão dele');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.quadro_excluir_status(:'st_novo');
select teste.espera(
  not exists (select 1 from public.quadro_status where id = :'st_novo'),
  'status sem licitações é apagado direto');

-- ---------------------------------------------------------------------------
-- Apagar colunas
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$select public.quadro_excluir_etapa(%L)$$, :'et_amostra'),
  'escolha a coluna que vai recebê-los', 'coluna com status não é apagada sem destino');
select teste.falha_com(
  format($$select public.quadro_excluir_etapa(%L, %L)$$, :'et_amostra', :'et_amostra'),
  'escolha a coluna que vai recebê-los', 'o destino não pode ser a própria coluna');
select teste.falha_com(
  format($$select public.quadro_excluir_etapa(%L, %L)$$, :'et_amostra', :'et_amostra_f'),
  'escolha a coluna que vai recebê-los', 'o destino não pode ser coluna de outra empresa');
select public.quadro_excluir_etapa(:'et_amostra', :'et_selecao');
reset role;
select teste.espera(
  not exists (select 1 from public.quadro_etapas where id = :'et_amostra')
  and (select etapa_id = :'et_selecao' and ordem = 6 from public.quadro_status where id = :'st_amostra_enviada')
  and (select quadro_status_id = :'st_amostra_enviada' from public.oportunidades where id = :'op_passada')
  and (select etapa_id = :'et_selecao' from public.quadro_cartoes where id = :'op_passada'),
  'apagar a coluna com destino: os status vão para o fim da outra coluna e a licitação segue no quadro');
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1"}';
select public.quadro_excluir_etapa(:'et_recurso', :'et_selecao');
select public.quadro_salvar_etapa(:'org_e', null, 'Vazia') as et_vazia \gset
select public.quadro_excluir_etapa(:'et_vazia');
select teste.espera(
  not exists (select 1 from public.quadro_etapas where id in (:'et_vazia', :'et_recurso')),
  'coluna vazia é apagada direto');

-- Limite de colunas.
select public.quadro_salvar_etapa(:'org_e', null, 'Extra ' || n)
from generate_series(1, 20 - (select count(*)::integer from public.quadro_etapas where org_id = :'org_e')) n;
select teste.falha_com(
  format($$select public.quadro_salvar_etapa(%L, null, 'A vigésima primeira')$$, :'org_e'),
  'até 20 colunas', 'o quadro aceita no máximo 20 colunas');
reset role;

-- ---------------------------------------------------------------------------
-- Depois de tudo: ninguém ficou sem etapa, e a outra empresa não foi tocada
-- ---------------------------------------------------------------------------
select teste.espera(
  not exists (
    select 1 from public.oportunidades o
    left join public.quadro_status s on s.id = o.quadro_status_id and s.org_id = o.org_id
    left join public.quadro_etapas e on e.id = s.etapa_id and e.org_id = s.org_id
    where o.status in ('aprovada', 'ganha', 'perdida') and e.id is null)
  and not exists (
    select 1 from public.organizacoes g
    where (select count(*) from public.quadro_status s where s.org_id = g.id and s.inicial) <> 1
       or not exists (select 1 from public.quadro_status s where s.org_id = g.id and s.resultado = 'ganha')
       or not exists (select 1 from public.quadro_status s where s.org_id = g.id and s.resultado = 'perdida')),
  'toda licitação aprovada continua em um status com coluna, e toda empresa tem um inicial, um de ganha e um de perdida');
select teste.espera(
  (select count(*) from public.quadro_etapas where org_id = :'org_f') = 8
  and (select count(*) from public.quadro_status where org_id = :'org_f') = 27
  and (select quadro_status_id = :'st_agendada_f' from public.oportunidades where id = :'op_f'),
  'o quadro da outra empresa ficou como estava');
