-- Testes da etapa 12: quadro (Kanban) das licitações aprovadas.
-- Cria a própria empresa (dono ...d1, membro ...d2), outra empresa (dono ...d3) e duas
-- licitações com datas relativas a hoje: uma por disputar e outra já disputada.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset

-- ---------------------------------------------------------------------------
-- Contas de prazo (datas fixas: 14/12/2026 é segunda-feira)
-- ---------------------------------------------------------------------------
select teste.espera(
  privado.quadro_dias_uteis('2026-12-14', -1) = '2026-12-11'
  and privado.quadro_dias_uteis('2026-12-11', 1) = '2026-12-14'
  and privado.quadro_dias_uteis('2026-12-10', 3) = '2026-12-15'
  and privado.quadro_dias_uteis('2026-12-12', 1) = '2026-12-14'
  and privado.quadro_dias_uteis('2026-12-14', 0) = '2026-12-14'
  and privado.quadro_dias_uteis(null, 1) is null,
  'dias úteis pulam sábado e domingo, para a frente e para trás');
select teste.espera(
  privado.quadro_prazo('dias', 10, '2026-12-09', null, null, null) = '2026-12-19'
  and privado.quadro_prazo('dias_uteis', 3, '2026-12-09', null, null, null) = '2026-12-14'
  and privado.quadro_prazo('uteis_antes_da_disputa', 1, '2026-12-09', '2026-12-14', null, null) = '2026-12-11'
  and privado.quadro_prazo('uteis_apos_a_disputa', 1, '2026-12-09', '2026-12-11', null, null) = '2026-12-14'
  and privado.quadro_prazo('uteis_antes_da_disputa', 1, '2026-12-09', null, null, null) is null
  and privado.quadro_prazo(null, null, '2026-12-09', '2026-12-14', null, null) is null,
  'prazo contado de hoje ou da data da disputa');
select teste.espera(
  privado.quadro_prazo('ciclo_da_assinatura_da_ata', 45, '2026-01-10', null, '2026-01-01', null) = '2026-02-15'
  and privado.quadro_prazo('ciclo_da_assinatura_da_ata', 45, '2026-02-15', null, '2026-01-01', null) = '2026-02-15'
  and privado.quadro_prazo('ciclo_da_assinatura_da_ata', 45, '2026-03-01', null, '2026-01-01', null) = '2026-04-01'
  and privado.quadro_prazo('ciclo_da_renovacao_da_ata', 45, '2026-03-01', null, '2026-01-01', '2026-02-20') = '2026-04-06'
  and privado.quadro_prazo('ciclo_da_assinatura_da_ata', 45, '2026-03-01', null, null, null) is null,
  'ciclo da ata: a próxima data de N em N dias que ainda não passou');

-- ---------------------------------------------------------------------------
-- Toda empresa tem o quadro padrão
-- ---------------------------------------------------------------------------
select teste.espera(
  (select count(*) from public.organizacoes) > 0
  and not exists (
    select 1 from public.organizacoes o
    where (select count(*) from public.quadro_etapas e where e.org_id = o.id) <> 8
       or (select count(*) from public.quadro_status s where s.org_id = o.id) <> 27
       or (select count(*) from public.quadro_status s where s.org_id = o.id and s.inicial) <> 1),
  'empresas que já existiam ganharam 8 colunas, 27 status e um status inicial');
select teste.espera(
  not exists (
    select 1 from public.quadro_etapas e
    group by e.org_id
    having string_agg(e.nome, ' | ' order by e.ordem, e.nome)
      <> 'A disputar | Seleção | Amostra | Recurso | Ganha, sem ATA | Com ATA | Encerrada | Suspenso/Revogado'),
  'e, nas que estavam com a ordem padrão antiga, "Recurso" foi para logo depois de "Amostra"');

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
  ('00000000-0000-0000-0000-0000000000d1', 'dono-q@exemplo.test', now(), '{"nome":"Dona Q"}'),
  ('00000000-0000-0000-0000-0000000000d2', 'membro-q@exemplo.test', now(), '{"nome":"Membro Q"}'),
  ('00000000-0000-0000-0000-0000000000d3', 'dono-r@exemplo.test', now(), '{"nome":"Dono R"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select public.criar_organizacao('Quadro Q Ltda', '55666777000101', 'demais') as org_q \gset
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select public.criar_organizacao('Quadro R Ltda', '55666777000292', 'demais') as org_r \gset
reset role;
insert into public.membros (org_id, user_id, papel, nome, email)
values (:'org_q', '00000000-0000-0000-0000-0000000000d2', 'membro', 'Membro Q', 'membro-q@exemplo.test');

select teste.espera(
  (select string_agg(nome, ' | ' order by ordem) from public.quadro_etapas where org_id = :'org_q')
    = 'A disputar | Seleção | Amostra | Recurso | Ganha, sem ATA | Com ATA | Encerrada | Suspenso/Revogado',
  'empresa nova nasce com as 8 colunas, na ordem: "Recurso" logo depois de "Amostra"');
select teste.espera(
  (select count(*) from public.quadro_status where org_id = :'org_q') = 27
  and not exists (select 1 from public.quadro_status where nome = 'A verificar')
  and (select nome from public.quadro_status where org_id = :'org_q' and inicial) = 'Agendada',
  'e com os 27 status: "A verificar" não existe e "Agendada" é o inicial');
select teste.espera(
  not exists (
    select 1 from public.quadro_status s
    left join public.quadro_etapas e on e.id = s.etapa_id and e.org_id = s.org_id
    where e.id is null),
  'todo status pertence a uma coluna da própria empresa');

select id as st_agendada from public.quadro_status where org_id = :'org_q' and nome = 'Agendada' \gset
select id as st_enviada from public.quadro_status where org_id = :'org_q' and nome = 'Proposta Enviada' \gset
select id as st_julgamento from public.quadro_status where org_id = :'org_q' and nome = 'Aguardando Julgamento' \gset
select id as st_habilitada from public.quadro_status where org_id = :'org_q' and nome = 'Aceita e Habilitada' \gset
select id as st_homologada from public.quadro_status where org_id = :'org_q' and nome = 'Homologada' \gset
select id as st_perdido from public.quadro_status where org_id = :'org_q' and nome = 'Perdido' \gset
select id as st_nao_participado from public.quadro_status where org_id = :'org_q' and nome = 'Não participado' \gset
select id as st_agendada_r from public.quadro_status where org_id = :'org_r' and nome = 'Agendada' \gset
select id as etapa_amostra from public.quadro_etapas where org_id = :'org_q' and nome = 'Amostra' \gset
select id as etapa_amostra_r from public.quadro_etapas where org_id = :'org_r' and nome = 'Amostra' \gset

-- ---------------------------------------------------------------------------
-- Quem lê e quem escreve
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia('select 1 from public.quadro_etapas', 'visitante não lê as colunas do quadro');
select teste.bloqueia('select 1 from public.quadro_status', 'visitante não lê os status do quadro');
select teste.bloqueia(
  format($$select public.quadro_mover(gen_random_uuid(), %L)$$, :'st_agendada'), 'visitante não move cartão');
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select teste.espera(
  (select count(*) from public.quadro_etapas) = 8 and (select count(*) from public.quadro_status) = 27,
  'membro lê só o quadro da própria empresa');
select teste.bloqueia(
  format($$insert into public.quadro_etapas (org_id, nome) values (%L, 'Minha coluna')$$, :'org_q'),
  'cliente não cria coluna direto na tabela');
select teste.bloqueia($$update public.quadro_status set nome = 'Outro nome'$$, 'cliente não altera status direto na tabela');
select teste.bloqueia($$delete from public.quadro_status$$, 'cliente não apaga status direto na tabela');
select teste.bloqueia($$delete from public.quadro_etapas$$, 'cliente não apaga coluna direto na tabela');
reset role;

-- ---------------------------------------------------------------------------
-- Sem etapa é impossível: regras da estrutura
-- ---------------------------------------------------------------------------
select teste.falha_com(
  format($$insert into public.quadro_status (org_id, nome) values (%L, 'Solto')$$, :'org_q'),
  'etapa_id', 'status sem coluna é recusado');
select teste.falha_com(
  format($$insert into public.quadro_status (org_id, etapa_id, nome) values (%L, %L, 'De outra empresa')$$, :'org_q', :'etapa_amostra_r'),
  'foreign key', 'status não entra em coluna de outra empresa');
select teste.falha_com(
  format($$delete from public.quadro_etapas where id = %L$$, :'etapa_amostra'),
  'foreign key', 'coluna com status não pode ser apagada');
select teste.falha_com(
  format($$insert into public.quadro_status (org_id, etapa_id, nome, inicial) values (%L, %L, 'Outro inicial', true)$$, :'org_q', :'etapa_amostra'),
  'quadro_status_um_inicial_por_empresa', 'só existe um status inicial por empresa');
select teste.falha_com(
  format($$update public.quadro_status set resultado = 'ganha' where id = %L$$, :'st_agendada'),
  'quadro_status_inicial_em_andamento', 'o status inicial não pode ser de resultado');
select teste.falha_com(
  format($$update public.quadro_status set prazo_tipo = 'dias', prazo_dias = null where id = %L$$, :'st_julgamento'),
  'quadro_status_prazo_completo', 'regra de prazo pela metade é recusada');

-- ---------------------------------------------------------------------------
-- Duas licitações: uma por disputar (daqui a 10 dias) e uma já disputada (há 5 dias)
-- ---------------------------------------------------------------------------
select to_char(date_trunc('hour', now() + interval '10 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_futura,
       to_char(date_trunc('hour', now() - interval '5 days'), 'YYYY-MM-DD"T"HH24:MI:SSOF') as data_passada \gset
set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-000021/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO QUADRO","orgao_esfera":"Municipal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":21,"numero_compra":"21","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_futura', :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
select public.coletor_gravar_compra(
  format($${"controle_pncp":"22222222000191-1-000022/2026","orgao_cnpj":"22222222000191",
    "orgao_razao_social":"HOSPITAL DO QUADRO","orgao_esfera":"Municipal","orgao_poder":"Executivo",
    "ano":2026,"sequencial":22,"numero_compra":"22","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de sondas",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$, :'data_passada', :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"SONDA URETRAL 12FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":5,"valor_total":50,"segmento_ids":["%s"]}]$$, :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra_futura from public.compras where controle_pncp = '22222222000191-1-000021/2026' \gset
select id as compra_passada from public.compras where controle_pncp = '22222222000191-1-000022/2026' \gset
select (now() at time zone 'America/Sao_Paulo')::date as hoje,
       (data_disputa at time zone 'America/Sao_Paulo')::date as dia_futuro
from public.compras where id = :'compra_futura' \gset
select (data_disputa at time zone 'America/Sao_Paulo')::date as dia_passado from public.compras where id = :'compra_passada' \gset
-- Prazos esperados, calculados aqui porque o cliente não chama as funções do schema privado.
select privado.quadro_dias_uteis(:'dia_futuro', -1) as util_antes, privado.quadro_dias_uteis(:'dia_futuro', 1) as util_depois,
       privado.quadro_dias_uteis(:'dia_futuro'::date + 7, -1) as util_antes_adiada \gset

insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_q', :'compra_futura', 1) returning id as op_futura \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_q', :'compra_passada', 1) returning id as op_passada \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_r', :'compra_futura', 1) returning id as op_r \gset
select teste.espera(
  (select bool_and(quadro_status_id is null and proxima_acao is null) from public.oportunidades where id in (:'op_futura', :'op_passada')),
  'oportunidade nova ainda não está no quadro');

-- ---------------------------------------------------------------------------
-- Aprovar põe no quadro, com a ação e o prazo padrão
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select teste.falha_com(
  format($$select public.quadro_mover(%L, %L)$$, :'op_futura', :'st_enviada'),
  'Só licitações aprovadas', 'oportunidade que não foi aprovada não é movida no quadro');
select public.decidir_oportunidade(:'op_futura', 'aprovada');
select public.decidir_oportunidade(:'op_passada', 'aprovada');
reset role;
select teste.espera(
  (select quadro_status_id = :'st_agendada' and status = 'aprovada'
          and proxima_acao = 'Subir proposta na plataforma'
          and prazo_acao = :'util_antes'
   from public.oportunidades where id = :'op_futura'),
  'aprovar cria o cartão em "Agendada", com a ação padrão e o prazo de 1 dia útil antes da disputa');

-- Nem mexendo direto na tabela o cartão fica sem status.
update public.oportunidades set quadro_status_id = null where id = :'op_futura';
select teste.espera(
  (select quadro_status_id = :'st_agendada' from public.oportunidades where id = :'op_futura'),
  'tirar o status de uma aprovada: o gatilho devolve o cartão ao status inicial');
alter table public.oportunidades disable trigger oportunidades_no_quadro;
select teste.falha_com(
  format($$update public.oportunidades set quadro_status_id = null where id = %L$$, :'op_futura'),
  'oportunidades_aprovada_esta_no_quadro', 'mesmo sem o gatilho, aprovada sem status é recusada pelo banco');
select teste.falha_com(
  format($$update public.oportunidades set quadro_status_id = %L where id = %L$$, :'st_agendada', :'op_r'),
  'oportunidades_', 'e oportunidade nova (ou de outra empresa) não recebe status do quadro');
alter table public.oportunidades enable trigger oportunidades_no_quadro;
select teste.falha_com(
  format($$update public.oportunidades set quadro_status_id = %L where id = %L$$, :'st_agendada_r', :'op_futura'),
  'não encontrado', 'cartão não recebe status de outra empresa');
select teste.falha_com(
  format($$delete from public.quadro_status where id = %L$$, :'st_agendada'),
  'foreign key', 'status com cartões não pode ser apagado');

-- ---------------------------------------------------------------------------
-- Mover
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select teste.falha_com(
  format($$select public.quadro_mover(%L, %L)$$, :'op_futura', :'st_enviada'),
  'não encontrada', 'usuário de outra empresa não move o cartão');
select teste.espera(
  (select count(*) from public.quadro_status where org_id = :'org_q') = 0, 'nem lê o quadro dela');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select public.quadro_mover(:'op_futura', :'st_enviada') as movido \gset
select teste.espera(
  :'movido'::jsonb ->> 'status_id' = :'st_enviada' and :'movido'::jsonb ->> 'situacao' = 'aprovada'
  and :'movido'::jsonb ->> 'proxima_acao' = 'Registrar o resultado da disputa'
  and (:'movido'::jsonb ->> 'prazo_acao') = :'util_depois',
  'membro move o cartão: status, ação e prazo (1 dia útil após a disputa) mudam juntos');
select teste.falha_com(
  format($$select public.quadro_mover(%L, %L)$$, :'op_futura', :'st_agendada_r'),
  'não encontrado', 'não dá para mover para um status de outra empresa');
select teste.falha_com(
  format($$select public.quadro_mover(%L, %L)$$, :'op_futura', :'st_homologada'),
  'ainda não aconteceu', 'antes da disputa não dá para mover para um status de ganha');
select teste.falha_com(
  format($$select public.quadro_mover(%L, %L)$$, :'op_futura', :'st_perdido'),
  'ainda não aconteceu', 'nem para um status de perdida');

-- Status sem resultado vale a qualquer momento e não conta como ganha nem perdida.
select public.quadro_mover(:'op_futura', :'st_nao_participado');
select teste.espera(
  (select status = 'aprovada' and proxima_acao is null and prazo_acao is null from public.oportunidades where id = :'op_futura')
  and (select resultado_no_quadro = 'sem_resultado' from public.oportunidades_aprovadas where id = :'op_futura'),
  '"Não participado": continua aprovada, sem ação pendente, e o Dashboard sabe que é sem resultado');

-- Desfazer: volta ao status anterior com a ação e o prazo que tinha.
select public.quadro_mover(:'op_futura', :'st_julgamento',
  '{"proxima_acao":"Ligar para o pregoeiro","prazo_acao":"2027-01-15"}') as desfeito \gset
select teste.espera(
  :'desfeito'::jsonb ->> 'proxima_acao' = 'Ligar para o pregoeiro' and :'desfeito'::jsonb ->> 'prazo_acao' = '2027-01-15',
  'mover com restauração grava a ação e o prazo informados, não os padrões');
select public.quadro_mover(:'op_futura', :'st_julgamento');
select teste.espera(
  (select proxima_acao = 'Ligar para o pregoeiro' from public.oportunidades where id = :'op_futura'),
  'soltar o cartão no status em que ele já está não muda nada');

-- Na licitação já disputada, os status de resultado valem e mudam a situação.
select public.quadro_mover(:'op_passada', :'st_homologada');
select teste.espera(
  (select status = 'ganha' and proxima_acao = 'Aguardar' and prazo_acao = :'hoje'::date + 10 from public.oportunidades where id = :'op_passada')
  and (select resultado_no_quadro = 'ganha' and status = 'ganha' from public.oportunidades_aprovadas where id = :'op_passada'),
  'mover para "Homologada" marca a licitação como ganha, com prazo de 10 dias');
select public.quadro_mover(:'op_passada', :'st_perdido');
select teste.espera(
  (select status = 'perdida' and proxima_acao is null from public.oportunidades where id = :'op_passada'),
  'mover para "Perdido" marca como perdida');
select public.quadro_mover(:'op_passada', :'st_julgamento');
select teste.espera(
  (select status = 'aprovada' from public.oportunidades where id = :'op_passada'),
  'voltar para um status em andamento desfaz o resultado');

-- Os botões antigos (ganha, perdida, desfazer) levam o cartão junto.
select public.decidir_oportunidade(:'op_passada', 'ganha');
select teste.espera(
  (select quadro_status_id = :'st_habilitada' and status = 'ganha' from public.oportunidades where id = :'op_passada'),
  'marcar como ganha leva o cartão ao primeiro status de ganha');
select public.decidir_oportunidade(:'op_passada', 'perdida');
select teste.espera(
  (select quadro_status_id = :'st_perdido' from public.oportunidades where id = :'op_passada'),
  'marcar como perdida leva ao status de perdida');
select public.decidir_oportunidade(:'op_passada', 'aprovada');
select teste.espera(
  (select quadro_status_id = :'st_agendada' and status = 'aprovada' from public.oportunidades where id = :'op_passada'),
  'desfazer o resultado devolve o cartão ao status inicial');
reset role;

-- ---------------------------------------------------------------------------
-- A data da disputa muda no PNCP
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select public.quadro_mover(:'op_futura', :'st_agendada');
reset role;
insert into public.oportunidades (org_id, compra_id, prioridade, status, proxima_acao, prazo_acao)
values (:'org_r', :'compra_passada', 1, 'aprovada', 'Ação escrita à mão', '2027-02-01') returning id as op_r_manual \gset
select teste.espera(
  (select quadro_status_id = :'st_agendada_r' and proxima_acao = 'Ação escrita à mão' and prazo_acao = '2027-02-01'
   from public.oportunidades where id = :'op_r_manual'),
  'inserir uma aprovada direto na tabela: entra no status inicial e mantém a ação informada');
update public.oportunidades set status = 'aprovada' where id = :'op_r';
update public.compras set data_disputa = data_disputa + interval '7 days' where id in (:'compra_futura', :'compra_passada');
select teste.espera(
  (select prazo_acao = :'util_antes_adiada' from public.oportunidades where id = :'op_futura')
  and (select prazo_acao = :'util_antes_adiada' from public.oportunidades where id = :'op_r'),
  'disputa adiada: o prazo contado a partir dela acompanha, em todas as empresas');
select teste.espera(
  (select prazo_acao = '2027-02-01' from public.oportunidades where id = :'op_r_manual'),
  'cartão com ação escrita à mão não tem o prazo mexido');

-- ---------------------------------------------------------------------------
-- A view da tela e a edição do cartão
-- ---------------------------------------------------------------------------
select id as st_ata_vigente from public.quadro_status where org_id = :'org_q' and nome = 'ATA vigente' \gset
set local role anon;
select teste.bloqueia('select 1 from public.quadro_cartoes', 'visitante não lê os cartões');
select teste.bloqueia(
  format($$select public.quadro_atualizar_cartao(%L, '{}')$$, :'op_futura'), 'visitante não edita cartão');
reset role;
insert into public.oportunidades (org_id, compra_id, prioridade)
select :'org_q', id, 1 from public.compras where exemplo order by id limit 1 returning id as op_nova \gset

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d3"}';
select teste.espera(
  (select count(*) from public.quadro_cartoes where org_id = :'org_q') = 0
  and (select count(*) from public.quadro_cartoes) = 2,
  'cada empresa lê só os próprios cartões (a R tem dois)');
select teste.falha_com(
  format($$select public.quadro_atualizar_cartao(%L, '{"observacoes":"espião"}')$$, :'op_futura'),
  'não encontrada', 'usuário de outra empresa não edita o cartão');

set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select teste.espera(
  (select status_nome = 'Agendada' and situacao = 'aprovada' and resultado = 'andamento' and orgao_nome = 'HOSPITAL DO QUADRO'
          and numero_compra = '21' and uf = 'SC' and proxima_acao = acao_padrao and responsavel_nome is null
   from public.quadro_cartoes where id = :'op_futura')
  and (select count(*) from public.quadro_cartoes) = 2,
  'a view traz o cartão com status, coluna, ação e dados da licitação; a oportunidade nova fica de fora');

select public.quadro_atualizar_cartao(:'op_futura',
  '{"responsavel_id":"00000000-0000-0000-0000-0000000000d2","proxima_acao":"  Ligar para o órgão  ","prazo_acao":"2027-03-10","observacoes":"Pediu catálogo"}');
select teste.espera(
  (select responsavel_nome = 'Membro Q' and proxima_acao = 'Ligar para o órgão' and prazo_acao = '2027-03-10'
          and observacoes = 'Pediu catálogo' and status_nome = 'Agendada'
   from public.quadro_cartoes where id = :'op_futura'),
  'membro edita responsável, próxima ação, prazo e observações, sem mudar o status');
select public.quadro_atualizar_cartao(:'op_futura', '{"valor_ganho":12345.678}');
select teste.espera(
  (select valor_ganho = 12345.68 and proxima_acao = 'Ligar para o órgão' and observacoes = 'Pediu catálogo'
   from public.quadro_cartoes where id = :'op_futura'),
  'só os campos enviados mudam');
select public.quadro_atualizar_cartao(:'op_futura', '{"responsavel_id":null,"prazo_acao":"","observacoes":null}');
select teste.espera(
  (select responsavel_id is null and prazo_acao is null and observacoes is null and valor_ganho = 12345.68
   from public.quadro_cartoes where id = :'op_futura'),
  'nulo ou vazio limpa o campo');
select teste.falha_com(
  format($$select public.quadro_atualizar_cartao(%L, '{"responsavel_id":"00000000-0000-0000-0000-0000000000d3"}')$$, :'op_futura'),
  'pessoa da empresa', 'responsável de outra empresa é recusado');
select teste.falha_com(
  format($$select public.quadro_atualizar_cartao(%L, '{"status":"ganha"}')$$, :'op_futura'),
  'Campo desconhecido', 'a edição não aceita campos fora da lista (status só muda por quadro_mover)');
select teste.falha_com(
  format($$select public.quadro_atualizar_cartao(%L, '{"valor_ganho":-1}')$$, :'op_futura'),
  'negativo', 'valor ganho negativo é recusado');
select teste.falha_com(
  format($$select public.quadro_atualizar_cartao(%L, '{"observacoes":"x"}')$$, :'op_nova'),
  'Só licitações aprovadas', 'oportunidade fora do quadro não é editada');
reset role;

-- Ciclo da ata: ao informar a data da assinatura, o prazo aparece sozinho.
update public.compras set data_disputa = now() - interval '2 days' where id = :'compra_futura';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d2"}';
select public.quadro_mover(:'op_futura', :'st_ata_vigente');
select teste.espera(
  (select situacao = 'ganha' and proxima_acao = 'Analisar consumo da ATA' and prazo_acao is null
   from public.quadro_cartoes where id = :'op_futura'),
  '"ATA vigente" sem data de assinatura: ação padrão, ainda sem prazo');
select public.quadro_atualizar_cartao(:'op_futura', format('{"ata_assinatura":"%s"}', (:'hoje'::date - 10))::jsonb);
select teste.espera(
  (select prazo_acao = :'hoje'::date + 35 and ata_assinatura = :'hoje'::date - 10 from public.quadro_cartoes where id = :'op_futura'),
  'informada a assinatura da ata, o prazo vira 45 dias depois dela');
select public.quadro_atualizar_cartao(:'op_futura', '{"proxima_acao":"Pedir empenho"}');
select public.quadro_atualizar_cartao(:'op_futura', format('{"ata_assinatura":"%s"}', (:'hoje'::date - 20))::jsonb);
select teste.espera(
  (select prazo_acao = :'hoje'::date + 35 from public.quadro_cartoes where id = :'op_futura'),
  'com a ação escrita à mão, mudar a data da ata não mexe no prazo');
select public.quadro_mover(:'op_futura', :'st_agendada');
reset role;

-- ---------------------------------------------------------------------------
-- Desaprovar tira do quadro; responsável; apagar a empresa
-- ---------------------------------------------------------------------------
update public.oportunidades set responsavel_id = '00000000-0000-0000-0000-0000000000d2' where id = :'op_futura';
select teste.falha_com(
  format($$update public.oportunidades set responsavel_id = '00000000-0000-0000-0000-0000000000d3' where id = %L$$, :'op_futura'),
  'oportunidades_responsavel_fkey', 'o responsável tem de ser da própria empresa');
delete from public.membros where user_id = '00000000-0000-0000-0000-0000000000d2';
select teste.espera(
  (select responsavel_id is null and quadro_status_id = :'st_agendada' from public.oportunidades where id = :'op_futura'),
  'quem sai da empresa deixa o cartão sem responsável, no mesmo status');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1"}';
select public.decidir_oportunidade(:'op_passada', 'nova');
select public.decidir_oportunidade(:'op_passada', 'descartada', 'Fora do nosso catálogo');
reset role;
select teste.espera(
  (select quadro_status_id is null and proxima_acao is null and prazo_acao is null and status = 'descartada'
   from public.oportunidades where id = :'op_passada'),
  'desfazer a aprovação ou descartar tira o cartão do quadro');

-- Uma empresa sem status inicial não consegue aprovar (o editor da parte 3 não deixa chegar aqui).
update public.quadro_status set inicial = false where org_id = :'org_r';
select teste.falha_com(
  format($$insert into public.oportunidades (org_id, compra_id, prioridade, status)
           select %L, id, 1, 'aprovada' from public.compras where exemplo limit 1$$, :'org_r'),
  'não tem um status', 'sem status inicial, a aprovação é recusada em vez de criar cartão solto');

delete from public.organizacoes where id in (:'org_q', :'org_r');
select teste.espera(
  not exists (select 1 from public.quadro_etapas where org_id in (:'org_q', :'org_r'))
  and not exists (select 1 from public.quadro_status where org_id in (:'org_q', :'org_r'))
  and not exists (select 1 from public.oportunidades where org_id in (:'org_q', :'org_r')),
  'apagar a empresa leva o quadro e os cartões junto');
delete from public.compras where id in (:'compra_futura', :'compra_passada');
