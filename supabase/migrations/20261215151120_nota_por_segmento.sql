-- Etapa 14: nota por segmento (objeto, nomes-padrão dos itens e edital), ligada ao site.
-- A regra mora no segmento; o coletor guarda se o item é material ou serviço e os termos da
-- regra achados no edital; a triagem de cada empresa calcula a nota e a grava na oportunidade.
-- Ver docs/BUSCA-POR-SEGMENTO.md.

-- ---------------------------------------------------------------------------
-- 1. A regra da nota no segmento
-- ---------------------------------------------------------------------------
alter table public.segmentos
  add column regra_nota jsonb check (regra_nota is null or jsonb_typeof(regra_nota) = 'object');
comment on column public.segmentos.regra_nota is
  'Regra da nota do segmento (mesmo formato de config/busca_urologia.json). null = segmento sem nota: vale só o casamento por palavra-chave.';

-- Mudou a regra: a triagem das empresas que escolheram o segmento é refeita.
create or replace function privado.segmento_mudou_regra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.regra_nota is distinct from old.regra_nota then
    update public.organizacoes
    set triagem_config_em = clock_timestamp()
    where id in (select os.org_id from public.organizacao_segmentos os where os.segmento_id = new.id);
  end if;
  return null;
end;
$$;
revoke all on function privado.segmento_mudou_regra() from public;

create trigger segmentos_mudou_regra
  after update on public.segmentos
  for each row execute function privado.segmento_mudou_regra();

-- Carga inicial da urologia (config/busca_urologia.json em 15/12/2026). Depois disso a regra é
-- editada em Admin > Segmentos.
update public.segmentos
set regra_nota = $regra$
{
  "segmento": "urologia",
  "objeto_forte": ["urolog", "urolit", "endourolog", "litotri", "ureteroscop", "nefrolito", "calculo renal", "calculos urinarios"],
  "objeto_forte_busca": ["urologia", "urológico", "urolitíase", "endourologia", "litotripsia", "ureteroscopia", "nefrolitotripsia", "cálculo renal", "cálculos urinários"],
  "objeto_medio": ["opme", "orteses, proteses", "materiais especiais", "consignacao", "comodato", "material medico hospitalar", "clinicas especializadas", "bloco cirurgico", "endoscopia", "especialidades"],
  "pdm": {
    "introdutor ureteral": {"peso": 10, "comerciais": ["bainha de acesso ureteral", "bainha ureteral"]},
    "ureterorrenoscopio": {"peso": 10, "comerciais": ["ureteroscopio flexivel", "ureterorrenoscopio flexivel", "ureteroscopio descartavel", "ureteroscopio de imagem"]},
    "evacuador de ellik": {"peso": 8, "comerciais": ["ellik"]},
    "endoprotese luminal": {"peso": 8, "confirma": ["ureteral", "duplo j"], "exclui": ["biliar", "esofag", "coronar", "traque", "vascular"], "comerciais": ["duplo j", "duplo jota", "duplo-j"]},
    "sistema extrator": {"peso": 8, "confirma": ["ureter", "renal", "nitinol", "dormia"], "exclui": ["biliar", "triplo lumen", "coledoco", "cpre", "colangio"], "comerciais": ["dormia", "cesta de nitinol", "extrator de calculo", "cesta extratora"]},
    "conjunto nefrostomia percutanea": {"peso": 7, "exclui": ["exame", "radiologia"], "comerciais": ["nefrostomia"]},
    "cateter vias urinarias": {"peso": 6, "confirma": ["ureteral", "urograf", "pielograf"], "exclui": ["foley", "vesical", "coletor"], "comerciais": ["cateter ureteral"]},
    "fibra optica - uso medico": {"peso": 6, "confirma": ["laser", "micra", "holmium"], "exclui": ["iluminacao", "cabo de luz", "oftalm"], "comerciais": ["fibra laser", "fibra de laser", "fibra holmium"]},
    "caneta uso medico": {"peso": 5, "confirma": ["lasercirurgia", "fibra"]},
    "dilatador": {"peso": 4, "confirma": ["nefrostomia", "amplatz", "renal", "ureter", "uretra"], "exclui": ["esofag", "vascular", "hemodinam", "coronar"], "comerciais": ["dilatador ureteral", "dilatador uretral", "dilatador renal", "dilatadores ureterais"]},
    "probe p/ litotripsia": {"peso": 4, "comerciais": ["probe de litotripsia", "sonda de litotripsia"]},
    "balao dilatacao": {"peso": 3, "confirma": ["ureter", "nefrostomia"], "exclui": ["angioplastia", "coronar", "esofag"], "comerciais": ["balao de dilatacao ureteral", "balao dilatador ureteral"]},
    "cateter balao": {"peso": 3, "confirma": ["ureter", "nefrostomia"], "exclui": ["angioplastia", "coronar"]},
    "fio guia": {"peso": 2, "confirma": ["nitinol", "hidrofil"], "exclui": ["coronar", "0,014", "ortoped"]},
    "introdutor percutaneo": {"peso": 2},
    "eletrodo bisturi eletrico": {"peso": 2, "confirma": ["elemento de trabalho", "alca", "ressect"], "exclui": ["tgi", "polipectomia", "espessura total", "digestiva"], "comerciais": ["alca de resseccao", "alca turp"]},
    "agulha biopsia": {"peso": 1, "confirma": ["prostat"]}
  },
  "edital_confirma": ["duplo j", "pigtail", "rabo de porco", "pielograf", "basket", "cesta de nitinol", "dormia", "bainha de acesso", "amplatz", "nefrostom", "fibra laser", "holmium", "holmio", "ureteroscopio flexivel", "litotri"],
  "catmat_semente": ["455944", "455945", "455946", "466137", "364712", "364716", "457157", "428378", "455949", "455955", "458289", "428377", "428379", "428889", "428901", "428904", "428906", "428916", "454502", "454504", "454507", "457287", "676405", "448117", "452064", "452111", "604601", "428318", "397667", "438265", "462502", "462503", "462504", "395254", "436199", "603299", "603300", "355485"],
  "ncm_semente": ["90183999", "90183929", "90189099", "90181910", "90011019", "90132000", "90182010", "90189039", "90183219"],
  "rebaixar": {"tipoBeneficioNome_contem": "exclusiva", "peso": -8},
  "pontuacao": {"objeto_forte": 30, "objeto_medio": 10, "pdm_sem_descritivo": 1, "pdms_distintos_minimo": 3, "pdms_distintos_bonus": 5, "edital_por_termo": 2, "edital_maximo_de_termos": 10, "exclusao_dominante": -10},
  "faixas": {"alta": 40, "revisar": 20}
}
$regra$::jsonb
where slug = 'urologia';

-- ---------------------------------------------------------------------------
-- 2. Material ou serviço, por item
-- ---------------------------------------------------------------------------
alter table public.compra_itens
  add column material_ou_servico text check (material_ou_servico in ('M', 'S'));
comment on column public.compra_itens.material_ou_servico is
  'Como o PNCP marca o item: M = material, S = serviço. null = coletado antes de o campo existir.';

create or replace function public.coletor_gravar_compra(
  p_compra jsonb,
  p_itens jsonb default null,
  p_arquivos jsonb default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  c record;
  v_antiga public.compras%rowtype;
  v_id uuid;
  v_resultado text;
  v_alteracoes integer := 0;
  v_mudou boolean := false;
begin
  select * into c from jsonb_to_record(p_compra) as x (
    controle_pncp text, orgao_cnpj text, orgao_razao_social text, orgao_esfera text,
    orgao_poder text, ano integer, sequencial integer, numero_compra text, processo text,
    unidade_codigo text, unidade_nome text, uf text, municipio text, codigo_ibge text,
    modalidade_id integer, modalidade_nome text, modo_disputa text, objeto text,
    situacao_id integer, data_publicacao timestamptz, data_abertura_proposta timestamptz,
    data_disputa timestamptz, valor_total_estimado numeric, srp boolean,
    link_sistema_origem text, pncp_atualizado_em timestamptz,
    area_saude boolean, segmento_ids uuid[], falha_itens boolean
  );

  insert into public.orgaos (cnpj, razao_social, esfera, poder)
  values (c.orgao_cnpj, c.orgao_razao_social, c.orgao_esfera, c.orgao_poder)
  on conflict (cnpj) do update set
    razao_social = excluded.razao_social,
    esfera = coalesce(excluded.esfera, public.orgaos.esfera),
    poder = coalesce(excluded.poder, public.orgaos.poder)
  where (public.orgaos.razao_social, public.orgaos.esfera, public.orgaos.poder)
    is distinct from
    (excluded.razao_social, coalesce(excluded.esfera, public.orgaos.esfera),
     coalesce(excluded.poder, public.orgaos.poder));

  select * into v_antiga from public.compras where controle_pncp = c.controle_pncp for update;

  if not found then
    insert into public.compras (
      controle_pncp, orgao_cnpj, ano, sequencial, numero_compra, processo, unidade_codigo,
      unidade_nome, uf, municipio, codigo_ibge, modalidade_id, modalidade_nome, modo_disputa,
      objeto, situacao_id, data_publicacao, data_abertura_proposta, data_disputa,
      valor_total_estimado, srp, link_sistema_origem, pncp_atualizado_em,
      area_saude, segmento_ids, itens_coletados_em, tentativas_itens, verificado_em
    ) values (
      c.controle_pncp, c.orgao_cnpj, c.ano, c.sequencial, c.numero_compra, c.processo,
      c.unidade_codigo, c.unidade_nome, c.uf, c.municipio, c.codigo_ibge, c.modalidade_id,
      c.modalidade_nome, c.modo_disputa, c.objeto, coalesce(c.situacao_id, 1),
      c.data_publicacao, c.data_abertura_proposta, c.data_disputa, c.valor_total_estimado,
      c.srp, c.link_sistema_origem, c.pncp_atualizado_em,
      case when p_itens is null then null else c.area_saude end,
      case when p_itens is null then '{}' else coalesce(c.segmento_ids, '{}') end,
      case when p_itens is null then null else now() end,
      case when coalesce(c.falha_itens, false) then 1 else 0 end,
      now()
    )
    returning id into v_id;
    v_resultado := 'nova';
  else
    v_id := v_antiga.id;

    if c.situacao_id is not null and c.situacao_id is distinct from v_antiga.situacao_id then
      insert into public.compra_alteracoes (compra_id, campo, valor_anterior, valor_novo)
      values (v_id, 'situacao_id', v_antiga.situacao_id::text, c.situacao_id::text);
      v_alteracoes := v_alteracoes + 1;
    end if;
    if c.data_disputa is not null and c.data_disputa is distinct from v_antiga.data_disputa then
      insert into public.compra_alteracoes (compra_id, campo, valor_anterior, valor_novo)
      values (v_id, 'data_disputa', v_antiga.data_disputa::text, c.data_disputa::text);
      v_alteracoes := v_alteracoes + 1;
    end if;

    v_mudou := v_alteracoes > 0
      or p_itens is not null
      or (coalesce(c.objeto, v_antiga.objeto), coalesce(c.valor_total_estimado, v_antiga.valor_total_estimado),
          coalesce(c.numero_compra, v_antiga.numero_compra), coalesce(c.modo_disputa, v_antiga.modo_disputa))
         is distinct from
         (v_antiga.objeto, v_antiga.valor_total_estimado, v_antiga.numero_compra, v_antiga.modo_disputa);

    -- Campos ausentes no JSON (null) não apagam o que já existe.
    update public.compras set
      numero_compra = coalesce(c.numero_compra, numero_compra),
      processo = coalesce(c.processo, processo),
      unidade_codigo = coalesce(c.unidade_codigo, unidade_codigo),
      unidade_nome = coalesce(c.unidade_nome, unidade_nome),
      uf = coalesce(c.uf, uf),
      municipio = coalesce(c.municipio, municipio),
      codigo_ibge = coalesce(c.codigo_ibge, codigo_ibge),
      modalidade_id = coalesce(c.modalidade_id, modalidade_id),
      modalidade_nome = coalesce(c.modalidade_nome, modalidade_nome),
      modo_disputa = coalesce(c.modo_disputa, modo_disputa),
      objeto = coalesce(c.objeto, objeto),
      situacao_id = coalesce(c.situacao_id, situacao_id),
      data_publicacao = coalesce(c.data_publicacao, data_publicacao),
      data_abertura_proposta = coalesce(c.data_abertura_proposta, data_abertura_proposta),
      data_disputa = coalesce(c.data_disputa, data_disputa),
      valor_total_estimado = coalesce(c.valor_total_estimado, valor_total_estimado),
      srp = coalesce(c.srp, srp),
      link_sistema_origem = coalesce(c.link_sistema_origem, link_sistema_origem),
      pncp_atualizado_em = coalesce(c.pncp_atualizado_em, pncp_atualizado_em),
      area_saude = case when p_itens is null then area_saude else c.area_saude end,
      segmento_ids = case when p_itens is null then segmento_ids else coalesce(c.segmento_ids, '{}') end,
      itens_coletados_em = case when p_itens is null then itens_coletados_em else now() end,
      tentativas_itens = tentativas_itens + case when coalesce(c.falha_itens, false) then 1 else 0 end,
      verificado_em = now()
    where id = v_id;

    v_resultado := case when v_mudou then 'atualizada' else 'igual' end;
  end if;

  if p_itens is not null then
    -- Itens que sumiram do PNCP saem; os demais são atualizados no lugar (o id não muda).
    delete from public.compra_itens i
    where i.compra_id = v_id
      and not exists (
        select 1 from jsonb_array_elements(p_itens) e
        where (e ->> 'numero_item')::integer = i.numero_item
      );

    insert into public.compra_itens (
      compra_id, numero_item, descricao, quantidade, unidade, valor_unitario_estimado,
      valor_total, grupo, tipo_beneficio_id, exclusivo_me_epp, situacao_item, material_ou_servico
    )
    select
      v_id, i.numero_item, i.descricao, i.quantidade, i.unidade, i.valor_unitario_estimado,
      i.valor_total, i.grupo, i.tipo_beneficio_id, coalesce(i.exclusivo_me_epp, false),
      i.situacao_item, case when i.material_ou_servico in ('M', 'S') then i.material_ou_servico end
    from jsonb_to_recordset(p_itens) as i (
      numero_item integer, descricao text, quantidade numeric, unidade text,
      valor_unitario_estimado numeric, valor_total numeric, grupo text,
      tipo_beneficio_id integer, exclusivo_me_epp boolean, situacao_item text,
      material_ou_servico text
    )
    on conflict (compra_id, numero_item) do update set
      descricao = excluded.descricao,
      quantidade = excluded.quantidade,
      unidade = excluded.unidade,
      valor_unitario_estimado = excluded.valor_unitario_estimado,
      valor_total = excluded.valor_total,
      grupo = excluded.grupo,
      tipo_beneficio_id = excluded.tipo_beneficio_id,
      exclusivo_me_epp = excluded.exclusivo_me_epp,
      situacao_item = excluded.situacao_item,
      material_ou_servico = excluded.material_ou_servico;

    delete from public.compra_item_segmentos s
    using public.compra_itens i
    where s.item_id = i.id and i.compra_id = v_id;

    insert into public.compra_item_segmentos (item_id, segmento_id)
    select i.id, seg.id
    from jsonb_array_elements(p_itens) e
    join public.compra_itens i
      on i.compra_id = v_id and i.numero_item = (e ->> 'numero_item')::integer
    cross join lateral jsonb_array_elements_text(coalesce(e -> 'segmento_ids', '[]'::jsonb)) s (segmento_id)
    join public.segmentos seg on seg.id = s.segmento_id::uuid
    on conflict do nothing;
  end if;

  if p_arquivos is not null then
    delete from public.compra_arquivos a
    where a.compra_id = v_id
      and not exists (
        select 1 from jsonb_array_elements(p_arquivos) e
        where (e ->> 'sequencial_documento')::integer = a.sequencial_documento
      );

    insert into public.compra_arquivos (
      compra_id, sequencial_documento, titulo, tipo_documento, url, publicado_em
    )
    select v_id, a.sequencial_documento, a.titulo, a.tipo_documento, a.url, a.publicado_em
    from jsonb_to_recordset(p_arquivos) as a (
      sequencial_documento integer, titulo text, tipo_documento text, url text,
      publicado_em timestamptz
    )
    on conflict (compra_id, sequencial_documento) do update set
      titulo = excluded.titulo,
      tipo_documento = excluded.tipo_documento,
      url = excluded.url,
      publicado_em = excluded.publicado_em;
  end if;

  return jsonb_build_object('id', v_id, 'resultado', v_resultado, 'alteracoes', v_alteracoes);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Termos da regra achados no edital
-- ---------------------------------------------------------------------------
alter table public.compra_editais
  add column termos text[] not null default '{}',
  add column termos_assinatura text;
comment on column public.compra_editais.termos is
  'Termos das regras de nota (edital_confirma de todos os segmentos) achados no texto do edital, sem acento.';
comment on column public.compra_editais.termos_assinatura is
  'Assinatura da lista de termos procurada. null = o edital ainda não foi lido para a nota.';

-- A fila ganha um motivo: a lista de termos mudou (só para licitações de segmento com regra).
drop function public.coletor_editais_pendentes(integer, integer);
create function public.coletor_editais_pendentes(
  p_versao integer,
  p_limite integer default 100,
  p_termos_assinatura text default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with pendentes as (
    select
      c.id as compra_id, c.controle_pncp, a.assinatura, a.arquivos, c.data_disputa,
      exists (select 1 from public.oportunidades o where o.compra_id = c.id and o.prioridade > 0) as oportunidade
    from public.compras c
    cross join lateral (
      select
        md5(string_agg(
          f.sequencial_documento || '|' || f.url || '|' || coalesce(extract(epoch from f.publicado_em)::bigint::text, ''),
          ',' order by f.sequencial_documento)) as assinatura,
        jsonb_agg(
          jsonb_build_object('sequencial', f.sequencial_documento, 'titulo', f.titulo, 'tipo', f.tipo_documento, 'url', f.url)
          order by f.sequencial_documento) as arquivos
      from public.compra_arquivos f
      where f.compra_id = c.id
    ) a
    left join public.compra_editais e on e.compra_id = c.id
    where c.situacao_id = 1
      and c.data_disputa > now()
      and not c.exemplo
      and cardinality(c.segmento_ids) > 0
      and a.assinatura is not null
      and (
        e.compra_id is null
        or e.versao < p_versao
        or e.assinatura <> a.assinatura
        or (e.erro is not null and e.tentativas < 5 and e.lido_em < now() - interval '3 hours')
        or (
          p_termos_assinatura is not null
          and e.termos_assinatura is distinct from p_termos_assinatura
          and e.erro is null
          and exists (select 1 from public.segmentos s where s.id = any (c.segmento_ids) and s.regra_nota is not null)
        )
      )
  )
  select jsonb_build_object(
    'restantes', (select count(*) from pendentes),
    'compras', coalesce((
      select jsonb_agg(
        jsonb_build_object('compra_id', p.compra_id, 'controle_pncp', p.controle_pncp, 'assinatura', p.assinatura, 'arquivos', p.arquivos)
        order by p.oportunidade desc, p.data_disputa, p.compra_id)
      from (
        select * from pendentes
        order by oportunidade desc, data_disputa, compra_id
        limit least(greatest(coalesce(p_limite, 100), 1), 500)
      ) p
    ), '[]'::jsonb)
  );
$$;

-- A gravação guarda os termos e, quando eles mudam, marca a licitação para ser triada de novo
-- (a nota de cada empresa depende deles).
drop function public.coletor_gravar_edital(uuid, text, jsonb, jsonb, text, integer, integer, integer, text);
create function public.coletor_gravar_edital(
  p_compra uuid,
  p_status text,
  p_alertas jsonb,
  p_trechos jsonb,
  p_assinatura text,
  p_versao integer,
  p_arquivos_lidos integer,
  p_arquivos_total integer,
  p_erro text default null,
  p_termos text[] default null,
  p_termos_assinatura text default null
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_antes text[];
  v_antes_assinatura text;
  v_depois text[];
  v_depois_assinatura text;
begin
  select e.termos, e.termos_assinatura into v_antes, v_antes_assinatura
  from public.compra_editais e where e.compra_id = p_compra;

  insert into public.compra_editais as e (
    compra_id, status, alertas, trechos, assinatura, versao, arquivos_lidos, arquivos_total, erro, tentativas, lido_em,
    termos, termos_assinatura
  )
  values (
    p_compra, p_status, coalesce(p_alertas, '[]'::jsonb), coalesce(p_trechos, '[]'::jsonb), p_assinatura, p_versao,
    coalesce(p_arquivos_lidos, 0), coalesce(p_arquivos_total, 0), nullif(left(p_erro, 500), ''),
    case when nullif(p_erro, '') is null then 0 else 1 end, now(),
    coalesce(p_termos, '{}'), p_termos_assinatura
  )
  on conflict (compra_id) do update set
    status = case when excluded.status = 'erro' and e.status = 'lido' then e.status else excluded.status end,
    alertas = case when excluded.status = 'erro' and e.status = 'lido' then e.alertas else excluded.alertas end,
    trechos = case when excluded.status = 'erro' and e.status = 'lido' then e.trechos else excluded.trechos end,
    arquivos_lidos = case when excluded.status = 'erro' and e.status = 'lido' then e.arquivos_lidos else excluded.arquivos_lidos end,
    termos = case when excluded.status = 'erro' and e.status = 'lido' then e.termos else excluded.termos end,
    termos_assinatura =
      case when excluded.status = 'erro' and e.status = 'lido' then e.termos_assinatura else excluded.termos_assinatura end,
    arquivos_total = excluded.arquivos_total,
    assinatura = excluded.assinatura,
    versao = excluded.versao,
    erro = excluded.erro,
    tentativas = case when excluded.erro is null then 0 else e.tentativas + 1 end,
    lido_em = now()
  returning e.termos, e.termos_assinatura into v_depois, v_depois_assinatura;

  if (coalesce(v_antes, '{}'), v_antes_assinatura is null) is distinct from (v_depois, v_depois_assinatura is null) then
    update public.compras set conteudo_alterado_em = clock_timestamp() where id = p_compra;
  end if;
end;
$$;

revoke all on function public.coletor_editais_pendentes(integer, integer, text) from public, anon, authenticated;
revoke all on function public.coletor_gravar_edital(uuid, text, jsonb, jsonb, text, integer, integer, integer, text, text[], text)
  from public, anon, authenticated;
grant execute on function public.coletor_editais_pendentes(integer, integer, text) to service_role;
grant execute on function public.coletor_gravar_edital(uuid, text, jsonb, jsonb, text, integer, integer, integer, text, text[], text)
  to service_role;

-- ---------------------------------------------------------------------------
-- 4. A triagem recebe o que a nota precisa e grava a nota na oportunidade
-- ---------------------------------------------------------------------------
alter table public.oportunidades
  add column nota numeric(6, 1),
  add column nota_faixa text check (nota_faixa in ('alta', 'revisar', 'descartar')),
  add column nota_detalhes jsonb;
comment on column public.oportunidades.nota is
  'Nota da licitação para a empresa (a maior entre os segmentos dela que têm regra). null = nenhum segmento com regra.';
comment on column public.oportunidades.nota_detalhes is
  'De onde veio cada ponto da nota (objeto, nomes-padrão, edital, rebaixamentos), para a tela.';

create or replace function privado.triagem_lote(
  p_org uuid,
  p_motor integer,
  p_max_compras integer,
  p_max_itens integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.organizacoes%rowtype;
  v_marca_ate timestamptz;
  v_compras jsonb;
  v_restantes bigint;
begin
  select * into o from public.organizacoes where id = p_org for update;
  if not found then
    raise exception 'Organização não encontrada.';
  end if;

  if o.triagem_feita_config_em is distinct from o.triagem_config_em or o.triagem_motor is distinct from p_motor then
    update public.organizacoes
    set triagem_feita_config_em = triagem_config_em, triagem_motor = p_motor, triagem_marca = null
    where id = p_org;
    -- Oportunidades ainda não decididas de estados que a organização deixou de atender.
    delete from public.oportunidades op
    using public.compras c
    where op.org_id = p_org and c.id = op.compra_id and op.status = 'nova' and not (c.uf = any (o.ufs));
  end if;

  -- Até p_max_compras compras e cerca de p_max_itens itens, sempre pelo menos uma compra.
  select max(l.conteudo_alterado_em) into v_marca_ate
  from (
    select p.conteudo_alterado_em,
           row_number() over ordem as posicao,
           sum((select count(*) from public.compra_itens i where i.compra_id = p.id)) over ordem as itens_ate_aqui
    from privado.compras_a_triar(p_org) p
    window ordem as (order by p.conteudo_alterado_em, p.id)
    order by p.conteudo_alterado_em, p.id
    limit greatest(p_max_compras, 1)
  ) l
  where l.posicao = 1 or l.itens_ate_aqui <= p_max_itens;

  if v_marca_ate is null then
    update public.organizacoes set triada_em = now() where id = p_org;
    return jsonb_build_object('config_em', o.triagem_config_em, 'marca_ate', null, 'restantes', 0, 'compras', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', c.id,
           'objeto', c.objeto,
           -- Termos da regra da nota achados no edital; null = edital ainda não lido para isso.
           'edital', (
             select to_jsonb(e.termos) from public.compra_editais e
             where e.compra_id = c.id and e.status = 'lido' and e.termos_assinatura is not null
           ),
           'itens', case when c.area_saude is true then coalesce((
             select jsonb_agg(jsonb_build_object(
                      'id', i.id,
                      'numero', i.numero_item,
                      'descricao', left(i.descricao, 2000),
                      'quantidade', i.quantidade,
                      'valor', i.valor_unitario_estimado,
                      'me_epp', i.exclusivo_me_epp,
                      'servico', coalesce(i.material_ou_servico = 'S', false),
                      'segmentos', coalesce((
                        select jsonb_agg(s.segmento_id) from public.compra_item_segmentos s where s.item_id = i.id
                      ), '[]'::jsonb)
                    ) order by i.numero_item)
             from public.compra_itens i where i.compra_id = c.id
           ), '[]'::jsonb) else '[]'::jsonb end
         )) filter (where c.id is not null), '[]'::jsonb),
         count(*) filter (where p.conteudo_alterado_em > v_marca_ate)
  into v_compras, v_restantes
  from privado.compras_a_triar(p_org) p
  left join public.compras c on c.id = p.id and p.conteudo_alterado_em <= v_marca_ate;

  return jsonb_build_object(
    'config_em', o.triagem_config_em,
    'marca_ate', v_marca_ate,
    'restantes', v_restantes,
    'compras', coalesce(v_compras, '[]'::jsonb)
  );
end;
$$;

create or replace function privado.triagem_gravar(
  p_org uuid,
  p_config_em timestamptz,
  p_marca_ate timestamptz,
  p_resultados jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.organizacoes%rowtype;
  v_validos jsonb;
  v_gravadas integer := 0;
  v_removidas integer := 0;
begin
  select * into o from public.organizacoes where id = p_org for update;
  if not found then
    raise exception 'Organização não encontrada.';
  end if;
  if o.triagem_config_em is distinct from p_config_em or o.triagem_feita_config_em is distinct from p_config_em then
    return jsonb_build_object('ok', false, 'motivo', 'config_mudou');
  end if;

  -- Só compras dos estados da organização.
  select coalesce(jsonb_agg(r.linha), '[]'::jsonb) into v_validos
  from jsonb_array_elements(coalesce(p_resultados, '[]'::jsonb)) as r(linha)
  join public.compras c on c.id = (r.linha ->> 'compra_id')::uuid and c.uf = any (o.ufs);

  -- Deixou de casar: a que ainda não foi decidida some; a decidida fica, sem itens.
  with apagadas as (
    delete from public.oportunidades op
    using jsonb_to_recordset(v_validos) as r(compra_id uuid, prioridade smallint)
    where op.org_id = p_org and op.compra_id = r.compra_id and r.prioridade = 0 and op.status = 'nova'
    returning 1
  )
  select count(*) into v_removidas from apagadas;

  update public.oportunidades op
  set prioridade = 0, score = 0, itens_compativeis = 0, itens_a_verificar = 0, itens_do_segmento = 0,
      segmento_ids = '{}', itens_por_segmento = '{}'::jsonb, valor_estimado = 0, alertas = '[]'::jsonb,
      nota = null, nota_faixa = null, nota_detalhes = null,
      triada_em = now()
  from jsonb_to_recordset(v_validos) as r(compra_id uuid, prioridade smallint)
  where op.org_id = p_org and op.compra_id = r.compra_id and r.prioridade = 0;

  with gravadas as (
    insert into public.oportunidades as op (
      org_id, compra_id, prioridade, score, itens_compativeis, itens_a_verificar, itens_do_segmento,
      segmento_ids, itens_por_segmento, valor_estimado, alertas, nota, nota_faixa, nota_detalhes, triada_em
    )
    select p_org, r.compra_id, r.prioridade, r.score, r.itens_compativeis, r.itens_a_verificar,
           r.itens_do_segmento, coalesce(r.segmento_ids, '{}'), coalesce(r.itens_por_segmento, '{}'::jsonb),
           coalesce(r.valor_estimado, 0), coalesce(r.alertas, '[]'::jsonb),
           r.nota, case when r.nota is null then null else r.nota_faixa end,
           case when r.nota is null then null else r.nota_detalhes end, now()
    from jsonb_to_recordset(v_validos) as r(
      compra_id uuid, prioridade smallint, score smallint, itens_compativeis integer, itens_a_verificar integer,
      itens_do_segmento integer, segmento_ids uuid[], itens_por_segmento jsonb, valor_estimado numeric, alertas jsonb,
      nota numeric, nota_faixa text, nota_detalhes jsonb
    )
    where r.prioridade > 0
    on conflict (org_id, compra_id) do update
    set prioridade = excluded.prioridade, score = excluded.score,
        itens_compativeis = excluded.itens_compativeis, itens_a_verificar = excluded.itens_a_verificar,
        itens_do_segmento = excluded.itens_do_segmento, segmento_ids = excluded.segmento_ids,
        itens_por_segmento = excluded.itens_por_segmento,
        valor_estimado = excluded.valor_estimado, alertas = excluded.alertas,
        nota = excluded.nota, nota_faixa = excluded.nota_faixa, nota_detalhes = excluded.nota_detalhes,
        triada_em = excluded.triada_em
    returning 1
  )
  select count(*) into v_gravadas from gravadas;

  -- Os itens são sempre refeitos.
  delete from public.oportunidade_itens oi
  using public.oportunidades op, jsonb_to_recordset(v_validos) as r(compra_id uuid)
  where oi.oportunidade_id = op.id and op.org_id = p_org and op.compra_id = r.compra_id;

  insert into public.oportunidade_itens (oportunidade_id, org_id, item_id, produto_id, nivel, score, detalhe, alertas, lote)
  select op.id, p_org, ci.id, pr.id, i.nivel, i.score, coalesce(i.detalhe, '{}'::jsonb), coalesce(i.alertas, '{}'), i.lote
  from jsonb_to_recordset(v_validos) as r(compra_id uuid, prioridade smallint, itens jsonb)
  join public.oportunidades op on op.org_id = p_org and op.compra_id = r.compra_id
  cross join lateral jsonb_to_recordset(coalesce(r.itens, '[]'::jsonb)) as i(
    item_id uuid, produto_id uuid, nivel text, score smallint, detalhe jsonb, alertas text[], lote text
  )
  -- O item tem de ser da compra e o produto, da organização.
  join public.compra_itens ci on ci.id = i.item_id and ci.compra_id = r.compra_id
  join public.produtos pr on pr.id = i.produto_id and pr.org_id = p_org
  where r.prioridade > 0;

  update public.organizacoes
  set triagem_marca = greatest(coalesce(triagem_marca, p_marca_ate), p_marca_ate), triada_em = now()
  where id = p_org and p_marca_ate is not null;

  return jsonb_build_object('ok', true, 'gravadas', v_gravadas, 'removidas', v_removidas);
end;
$$;

-- A lista ganha a nota (no fim, como o Postgres exige ao recriar uma view).
create or replace view public.oportunidades_lista
with (security_invoker = true)
as
select
  o.id, o.org_id, o.compra_id, o.status, o.motivo_descarte, o.decidido_em,
  o.prioridade, o.score, o.itens_compativeis, o.itens_a_verificar, o.itens_do_segmento,
  o.segmento_ids, o.valor_estimado, o.alertas, o.triada_em, o.criado_em,
  c.controle_pncp, c.orgao_cnpj, c.ano, c.sequencial, c.numero_compra, c.uf, c.municipio,
  c.modalidade_nome, c.objeto, c.situacao_id, c.data_disputa, c.valor_total_estimado, c.exemplo,
  g.razao_social as orgao_nome,
  (select count(*) from public.compra_itens i where i.compra_id = c.id)::integer as total_itens,
  o.itens_por_segmento,
  e.alertas as alertas_do_edital,
  c.link_sistema_origem,
  c.publicado_por,
  o.nota,
  o.nota_faixa,
  -- Para ordenar: alta primeiro, depois revisar, depois o resto.
  (case o.nota_faixa when 'alta' then 2 when 'revisar' then 1 else 0 end)::smallint as nota_ordem
from public.oportunidades o
join public.compras c on c.id = o.compra_id
left join public.orgaos g on g.cnpj = c.orgao_cnpj
left join public.compra_editais e on e.compra_id = c.id;
