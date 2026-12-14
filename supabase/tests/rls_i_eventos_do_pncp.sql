-- Testes da etapa 11.4a: eventos do PNCP das licitações que estão no quadro.
-- Usa a empresa S (dono ...b3) dos testes da 11.3 e cria duas licitações: H, que a empresa
-- aprova (entra no quadro), e J, que ninguém aprovou.

select id as seg_uro from public.segmentos where slug = 'urologia' \gset
select id as org_s from public.organizacoes where cnpj = '66889977000209' \gset

set local role service_role;
select public.coletor_gravar_compra(
  format($${"controle_pncp":"44444444000191-1-000081/2026","orgao_cnpj":"44444444000191",
    "orgao_razao_social":"HOSPITAL DOS EVENTOS","orgao_esfera":"Estadual","orgao_poder":"Executivo",
    "ano":2026,"sequencial":81,"numero_compra":"81","uf":"SC","municipio":"Joinville",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de cateteres",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$,
    to_char(now() - interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SSOF'), :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"CATETER DUPLO J 6FR","quantidade":10,"unidade":"UN","valor_unitario_estimado":150,"valor_total":1500,"segmento_ids":["%s"]}]$$,
    :'seg_uro')::jsonb,
  '[{"sequencial_documento":1,"titulo":"Edital","tipo_documento":"Edital","url":"https://pncp.gov.br/pncp-api/v1/x/arquivos/1","publicado_em":"2026-11-01T10:00:00Z"}]'::jsonb);
select public.coletor_gravar_compra(
  format($${"controle_pncp":"44444444000191-1-000082/2026","orgao_cnpj":"44444444000191",
    "orgao_razao_social":"HOSPITAL DOS EVENTOS","ano":2026,"sequencial":82,"numero_compra":"82","uf":"SC",
    "modalidade_id":6,"modalidade_nome":"Pregão - Eletrônico","objeto":"Aquisição de sondas",
    "situacao_id":1,"data_disputa":"%s","area_saude":true,"segmento_ids":["%s"]}$$,
    to_char(now() - interval '3 days', 'YYYY-MM-DD"T"HH24:MI:SSOF'), :'seg_uro')::jsonb,
  format($$[{"numero_item":1,"descricao":"SONDA URETRAL","quantidade":10,"unidade":"UN","valor_unitario_estimado":5,"valor_total":50,"segmento_ids":["%s"]}]$$,
    :'seg_uro')::jsonb,
  '[]'::jsonb);
reset role;
select id as compra_h, data_disputa as disputa_h from public.compras where controle_pncp = '44444444000191-1-000081/2026' \gset
select id as compra_j from public.compras where controle_pncp = '44444444000191-1-000082/2026' \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_s', :'compra_h', 1) returning id as op_h \gset
insert into public.oportunidades (org_id, compra_id, prioridade) values (:'org_s', :'compra_j', 1) returning id as op_j \gset
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select public.decidir_oportunidade(:'op_h', 'aprovada');
reset role;

-- ---------------------------------------------------------------------------
-- Quem pode
-- ---------------------------------------------------------------------------
set local role anon;
select teste.bloqueia($$select public.coletor_eventos_pendentes(10)$$, 'visitante não lê a fila dos eventos');
select teste.bloqueia($$select count(*) from public.compra_eventos$$, 'visitante não lê os eventos');
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.bloqueia($$select public.coletor_eventos_pendentes(10)$$, 'cliente não lê a fila dos eventos');
select teste.bloqueia(
  format($$select public.coletor_eventos_gravar(%L, '{}'::jsonb)$$, :'compra_h'), 'cliente não grava eventos');
select teste.bloqueia(
  format($$insert into public.compra_eventos (compra_id, tipo, chave, ocorrido_em) values (%L, 'arquivo', 'x', now())$$, :'compra_h'),
  'cliente não insere evento direto na tabela');
reset role;

-- ---------------------------------------------------------------------------
-- Fila: só o que está no quadro de alguma empresa
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'
          and (c ->> 'primeira')::boolean and (c ->> 'historico_total')::integer = 0
          and c ->> 'controle_pncp' = '44444444000191-1-000081/2026' and (c ->> 'situacao_id')::integer = 1),
  'licitação aprovada (no quadro) entra na fila, como primeira leitura');
select teste.espera(
  not exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_j'),
  'licitação que ninguém aprovou não entra na fila');
select teste.espera(
  (:'fila'::jsonb ->> 'total')::integer = jsonb_array_length(:'fila'::jsonb -> 'compras'),
  'a fila informa quantas licitações são acompanhadas');

-- ---------------------------------------------------------------------------
-- Primeira leitura: tudo entra como "inicial"
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', $${
  "situacao_id": 1, "historico_total": null, "historico_ate": "2026-11-20T10:00:00Z", "completo": false,
  "eventos": [
    {"tipo":"arquivo","chave":"arquivo:1","ocorrido_em":"2026-11-01T10:00:00Z","item":null,"detalhes":{"sequencial":1,"tipo":"Edital","titulo":"Edital"}},
    {"tipo":"resultado","chave":"resultado:1:1","ocorrido_em":"2026-11-20T10:00:00Z","item":1,"detalhes":{"fornecedor":"FORNECEDOR A LTDA","cnpj":"11222333000144","valor_unitario":120}}
  ]}$$::jsonb) as gravado_1 \gset
reset role;
select teste.espera(
  (:'gravado_1'::jsonb ->> 'novos')::integer = 2 and (:'gravado_1'::jsonb ->> 'alteracoes')::integer = 0,
  'o coletor grava os eventos e conta os novos');
select teste.espera(
  (select count(*) = 2 and bool_and(inicial) from public.compra_eventos where compra_id = :'compra_h'),
  'na primeira leitura os eventos entram como iniciais (sem alerta)');
select teste.espera(
  (select primeira_em is null and historico_total = 0 and historico_ate = '2026-11-20T10:00:00Z' and conferido_em is not null and erro is null
   from public.compra_acompanhamento where compra_id = :'compra_h'),
  'leitura pela metade: guarda até onde leu e não fecha a primeira leitura');

set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', $${
  "historico_total": 12, "historico_ate": "2026-11-21T10:00:00Z", "completo": true,
  "eventos": [
    {"tipo":"resultado","chave":"resultado:1:1","ocorrido_em":"2026-11-20T10:00:00Z","item":1,"detalhes":{"fornecedor":"FORNECEDOR A LTDA","cnpj":"11222333000144","valor_unitario":120}}
  ]}$$::jsonb) as gravado_2 \gset
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  (:'gravado_2'::jsonb ->> 'novos')::integer = 0
  and (select count(*) from public.compra_eventos where compra_id = :'compra_h') = 2,
  'evento repetido não é gravado de novo');
select teste.espera(
  (select primeira_em is not null and historico_total = 12 from public.compra_acompanhamento where compra_id = :'compra_h')
  and exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'
              and not (c ->> 'primeira')::boolean and (c ->> 'historico_total')::integer = 12),
  'leitura completa fecha a primeira leitura e a fila passa a dizer isso');

-- ---------------------------------------------------------------------------
-- Depois da primeira leitura: novidade de verdade
-- ---------------------------------------------------------------------------
select count(*) as alteracoes_antes from public.compra_alteracoes where compra_id = :'compra_h' \gset
set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', format($${
  "situacao_id": 4, "data_disputa": "%s", "historico_total": 15, "historico_ate": "2026-12-01T10:00:00Z", "completo": true,
  "arquivos": [
    {"sequencial_documento":1,"titulo":"Edital","tipo_documento":"Edital","url":"https://pncp.gov.br/pncp-api/v1/x/arquivos/1","publicado_em":"2026-11-01T10:00:00Z"},
    {"sequencial_documento":2,"titulo":"Errata 01","tipo_documento":"Outros","url":"https://pncp.gov.br/pncp-api/v1/x/arquivos/2","publicado_em":"2026-12-01T10:00:00Z"}
  ],
  "eventos": [
    {"tipo":"arquivo","chave":"arquivo:2","ocorrido_em":"2026-12-01T10:00:00Z","item":null,"detalhes":{"sequencial":2,"tipo":"Outros","titulo":"Errata 01"}},
    {"tipo":"resultado","chave":"resultado:1:1","ocorrido_em":"2026-11-20T10:00:00Z","item":1,"detalhes":{"fornecedor":"FORNECEDOR B LTDA","cnpj":"55666777000188","valor_unitario":110}},
    {"tipo":"resultado_corrigido","chave":"resultado_corrigido:1:1:1796119200","ocorrido_em":"2026-12-01T10:00:00Z","item":1,"detalhes":{"acao":"retificado","justificativa":"Empresa inabilitada."}},
    {"tipo":"tipo_que_nao_existe","chave":null,"ocorrido_em":null}
  ]}$$, to_char(:'disputa_h'::timestamptz + interval '10 days', 'YYYY-MM-DD"T"HH24:MI:SSOF'))::jsonb) as gravado_3 \gset
reset role;
select teste.espera(
  (:'gravado_3'::jsonb ->> 'novos')::integer = 4 and (:'gravado_3'::jsonb ->> 'alteracoes')::integer = 2,
  'novidade: dois eventos lidos e duas mudanças (situação e data); evento sem chave é ignorado');
select teste.espera(
  (select situacao_id = 4 and data_disputa = :'disputa_h'::timestamptz + interval '10 days' and verificado_em > now() - interval '1 minute'
   from public.compras where id = :'compra_h'),
  'a licitação passa a mostrar a situação e a data novas');
select teste.espera(
  (select count(*) from public.compra_alteracoes where compra_id = :'compra_h') = :alteracoes_antes + 2,
  'a mudança de situação e de data fica também no histórico de alterações');
select teste.espera(
  (select count(*) = 4 and bool_and(not inicial) from public.compra_eventos
   where compra_id = :'compra_h' and tipo in ('arquivo', 'resultado_corrigido', 'situacao', 'data_disputa') and chave <> 'arquivo:1'),
  'eventos depois da primeira leitura não são iniciais (valem alerta)');
select teste.espera(
  (select detalhes = '{"de":1,"para":4}'::jsonb from public.compra_eventos where compra_id = :'compra_h' and tipo = 'situacao')
  and (select (detalhes ->> 'de')::timestamptz = :'disputa_h'::timestamptz and (detalhes ->> 'para')::timestamptz = :'disputa_h'::timestamptz + interval '10 days'
       from public.compra_eventos where compra_id = :'compra_h' and tipo = 'data_disputa'),
  'os eventos de situação e de data guardam o antes e o depois');
select teste.espera(
  (select detalhes ->> 'fornecedor' = 'FORNECEDOR B LTDA' and inicial from public.compra_eventos where compra_id = :'compra_h' and chave = 'resultado:1:1'),
  'resultado corrigido pelo órgão: o evento do resultado fica com os valores atuais');
select teste.espera(
  (select count(*) from public.compra_arquivos where compra_id = :'compra_h') = 2,
  'a lista de arquivos da licitação é atualizada');

-- Mesma situação e mesma data de novo: nada muda.
set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', format($${"situacao_id": 4, "data_disputa": "%s", "completo": true, "eventos": []}$$,
  to_char(:'disputa_h'::timestamptz + interval '10 days', 'YYYY-MM-DD"T"HH24:MI:SSOF'))::jsonb) as gravado_4 \gset
reset role;
select teste.espera(
  (:'gravado_4'::jsonb ->> 'novos')::integer = 0 and (:'gravado_4'::jsonb ->> 'alteracoes')::integer = 0
  and (select historico_total = 15 from public.compra_acompanhamento where compra_id = :'compra_h'),
  'conferência sem novidade não cria evento nem perde o ponto de leitura');

-- ---------------------------------------------------------------------------
-- Erro, leitura pelo cliente e saída da fila
-- ---------------------------------------------------------------------------
set local role service_role;
select public.coletor_eventos_gravar(:'compra_h', '{"erro":"HTTP 500"}'::jsonb);
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  (select erro = 'HTTP 500' and erros_seguidos = 1 and historico_total = 15 from public.compra_acompanhamento where compra_id = :'compra_h')
  and not exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'),
  'falha fica registrada e a licitação espera antes de ser tentada de novo');
update public.compra_acompanhamento set tentado_em = now() - interval '2 hours' where compra_id = :'compra_h';
set local role service_role;
select public.coletor_eventos_pendentes(1000) as fila \gset
select teste.falha_com(
  $$select public.coletor_eventos_gravar('00000000-0000-0000-0000-00000000dead', '{}'::jsonb)$$,
  'Licitação não encontrada', 'gravar em licitação desconhecida falha');
reset role;
select teste.espera(
  exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'),
  'passado o tempo de espera, a licitação volta à fila');

set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b3"}';
select teste.espera(
  (select count(*) from public.compra_eventos where compra_id = :'compra_h') = 6
  and (select count(*) from public.compra_acompanhamento where compra_id = :'compra_h') = 1,
  'cliente lê os eventos e a hora da última conferência');
select teste.bloqueia(
  format($$delete from public.compra_eventos where compra_id = %L$$, :'compra_h'), 'cliente não apaga eventos');
select teste.bloqueia(
  format($$update public.compra_acompanhamento set historico_total = 0 where compra_id = %L$$, :'compra_h'),
  'cliente não mexe no controle da leitura');
reset role;

-- Encerrada há mais de 28 dias, ou excluída do PNCP: sai da fila.
update public.oportunidades set
  quadro_status_id = (select s.id from public.quadro_status s where s.org_id = :'org_s' and s.resultado = 'perdida' order by s.ordem limit 1)
where id = :'op_h';
update public.oportunidades set quadro_status_em = now() - interval '29 days' where id = :'op_h';
set local role service_role;
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  not exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'),
  'cartão encerrado há mais de 28 dias deixa de ser acompanhado');
update public.oportunidades set quadro_status_em = now() - interval '5 days' where id = :'op_h';
set local role service_role;
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'),
  'cartão encerrado há menos de 28 dias continua acompanhado');
update public.compras set situacao_id = 99 where id = :'compra_h';
set local role service_role;
select public.coletor_eventos_pendentes(1000) as fila \gset
reset role;
select teste.espera(
  not exists (select 1 from jsonb_array_elements(:'fila'::jsonb -> 'compras') c where c ->> 'compra_id' = :'compra_h'),
  'licitação excluída do PNCP não é mais conferida');
update public.compras set situacao_id = 4 where id = :'compra_h';
