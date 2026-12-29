-- Testes da etapa 15: carga da regra de produtos de Laparoscopia, Cirurgia Geral e
-- Histeroscopia e limpeza dos termos da Cirurgia Geral.

select id as seg_lap from public.segmentos where slug = 'laparoscopia' \gset
select id as seg_cg from public.segmentos where slug = 'cirurgia-geral' \gset
select id as seg_hist from public.segmentos where slug = 'histeroscopia' \gset

-- ---------------------------------------------------------------------------
-- As três regras
-- ---------------------------------------------------------------------------
select teste.espera(
  (select regra_nota ->> 'segmento' = 'laparoscopia'
     and regra_nota -> 'pdm' ? 'trocarte'
     and regra_nota -> 'pdm' ? 'grampeador cirurgico linear endoscopico'
     and regra_nota -> 'objeto_forte' ? 'videocirurg'
   from public.segmentos where id = :'seg_lap'),
  'a laparoscopia ganha a regra de produtos');
select teste.espera(
  (select regra_nota ->> 'segmento' = 'cirurgia-geral'
     and regra_nota -> 'pdm' ? 'grampeador cirurgico'
     and regra_nota -> 'pdm' ? 'fio de sutura'
     and regra_nota -> 'pdm' ? 'dreno cirurgico'
     and not regra_nota -> 'pdm' ? 'lamina bisturi'
     and regra_nota -> 'objeto_forte' ? 'sutura mecanica'
   from public.segmentos where id = :'seg_cg'),
  'a cirurgia geral ganha a regra: fio de sutura e dreno ficam, lâmina de bisturi não entra');
select teste.espera(
  (select regra_nota ->> 'segmento' = 'histeroscopia'
     and regra_nota -> 'pdm' ? 'elemento de trabalho'
     and regra_nota #> '{pdm,eletrodo bisturi eletrico,confirma}' ? 'elemento de trabalho'
     and regra_nota -> 'objeto_forte' ? 'histeroscop'
   from public.segmentos where id = :'seg_hist'),
  'a histeroscopia ganha a regra: alça de ressecção e elemento de trabalho contam');

-- Nome genérico fica fora da busca do PNCP.
select teste.espera(
  (select (regra_nota #>> '{pdm,capa uso medico,buscar}')::boolean = false
     and regra_nota #> '{pdm,trocarte}' -> 'buscar' is null
   from public.segmentos where id = :'seg_lap'),
  'nome genérico vem marcado para não ser buscado no PNCP');

-- Sem nota: nome sem descritivo só conta quando a regra não pede confirmação.
select teste.espera(
  (select bool_and((regra_nota #>> '{pontuacao,pdm_sem_descritivo}')::numeric = 0)
   from public.segmentos where id in (:'seg_lap', :'seg_cg', :'seg_hist')),
  'nome que pede confirmação não conta quando vem sem descritivo');

-- ---------------------------------------------------------------------------
-- Termos da Cirurgia Geral
-- ---------------------------------------------------------------------------
select teste.espera(
  (select not palavras_chave && array['lâmina de bisturi', 'pinça hemostática', 'afastador cirúrgico']
     and palavras_chave @> array['fio de sutura', 'dreno de penrose', 'grampeador cirúrgico', 'hemostático absorvível']
   from public.segmentos where id = :'seg_cg'),
  'cirurgia geral: sai o material básico, ficam fio de sutura, dreno e o núcleo');
select teste.espera(
  (select not sinonimos && array['hemostático', 'instrumental cirúrgico', 'marcador de instrumental']
     and sinonimos @> array['sutura mecânica', 'poliglactina']
   from public.segmentos where id = :'seg_cg'),
  'cirurgia geral: sai "hemostático" sozinho e o instrumental comum');
select teste.espera(
  (select exclusoes @> array['veterinário', 'veterinária', 'odontológico', 'odontológica']
     and cardinality(exclusoes) = (select count(distinct x) from unnest(exclusoes) x)
   from public.segmentos where id = :'seg_cg'),
  'cirurgia geral: item odontológico deixa de contar, sem termo repetido');

-- Os outros dois segmentos mantêm as palavras-chave.
select teste.espera(
  (select palavras_chave @> array['trocarte', 'videolaparoscopia'] from public.segmentos where id = :'seg_lap')
  and (select palavras_chave @> array['histeroscópio', 'histeroscopia'] from public.segmentos where id = :'seg_hist'),
  'laparoscopia e histeroscopia mantêm as palavras-chave');

-- ---------------------------------------------------------------------------
-- Cliente lê as regras, mas não muda
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c3"}';
select teste.espera(
  (select count(*) from public.segmentos where id in (:'seg_lap', :'seg_cg', :'seg_hist') and regra_nota is not null) = 3,
  'usuário logado lê as três regras');
update public.segmentos set regra_nota = null, palavras_chave = '{}' where id = :'seg_hist';
reset role;
select teste.espera(
  (select regra_nota is not null and cardinality(palavras_chave) > 0 from public.segmentos where id = :'seg_hist'),
  'cliente não muda a regra nem as palavras-chave');
set local role anon;
select teste.bloqueia(
  $$select regra_nota from public.segmentos limit 1$$, 'visitante sem login não lê os segmentos');
reset role;
