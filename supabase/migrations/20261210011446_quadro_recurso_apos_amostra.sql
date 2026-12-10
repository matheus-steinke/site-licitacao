-- Quadro padrão: a coluna "Recurso" passa a vir logo depois de "Amostra" (pedido do dono do
-- projeto em 10/12/2026). Vale para as empresas novas e para as que ainda estão com as
-- colunas na ordem padrão antiga; quem já reordenou as suas fica como está.

create or replace function privado.quadro_criar_padrao(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.quadro_etapas where org_id = p_org) then
    return;
  end if;

  insert into public.quadro_etapas (org_id, nome, ordem)
  select p_org, e.nome, e.ordem
  from (values
    ('A disputar', 1), ('Seleção', 2), ('Amostra', 3), ('Recurso', 4),
    ('Ganha, sem ATA', 5), ('Com ATA', 6), ('Encerrada', 7), ('Suspenso/Revogado', 8)
  ) as e(nome, ordem);

  insert into public.quadro_status (org_id, etapa_id, nome, ordem, resultado, inicial, acao_padrao, prazo_tipo, prazo_dias)
  select p_org, e.id, s.nome, s.ordem, s.resultado, s.inicial, s.acao, s.prazo_tipo, s.prazo_dias
  from (values
    ('A disputar', 'Agendada', 1, 'andamento', true, 'Subir proposta na plataforma', 'uteis_antes_da_disputa', 1),
    ('A disputar', 'Proposta Enviada', 2, 'andamento', false, 'Registrar o resultado da disputa', 'uteis_apos_a_disputa', 1),
    ('A disputar', 'Pedido de Esclarecimento', 3, 'andamento', false, 'Acompanhar resposta', 'dias_uteis', 3),
    ('A disputar', 'Pedido de impugnação', 4, 'andamento', false, 'Acompanhar resposta', 'dias_uteis', 3),
    ('Seleção', 'Seleção de Fornecedores', 1, 'andamento', false, 'Acompanhar', null, null),
    ('Seleção', 'Aguardando Julgamento', 2, 'andamento', false, 'Acompanhar', 'dias', 10),
    ('Seleção', '2º, 3º, 4º... lugar na disputa', 3, 'andamento', false, 'Acompanhar', 'dias', 20),
    ('Seleção', 'Em diligência', 4, 'andamento', false, 'Diligência respondida', 'dias_uteis', 3),
    ('Amostra', 'Amostra Solicitada', 1, 'andamento', false, 'Enviar amostras', 'dias_uteis', 1),
    ('Amostra', 'Amostra enviada', 2, 'andamento', false, 'Enviar amostras', 'dias_uteis', 1),
    ('Ganha, sem ATA', 'Habilitação', 1, 'andamento', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Aceita e Habilitada', 2, 'ganha', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Homologada', 3, 'ganha', false, 'Aguardar', 'dias', 10),
    ('Ganha, sem ATA', 'Adjudicada', 4, 'ganha', false, 'Cobrar ATA', 'dias', 10),
    ('Com ATA', 'ATA vigente', 1, 'ganha', false, 'Analisar consumo da ATA', 'ciclo_da_assinatura_da_ata', 45),
    ('Com ATA', 'Renovando ATA', 2, 'ganha', false, 'Acompanhar e-mail', 'dias', 15),
    ('Com ATA', 'ATA Renovada', 3, 'ganha', false, 'Analisar consumo da ATA', 'ciclo_da_renovacao_da_ata', 45),
    ('Encerrada', 'Perdido', 1, 'perdida', false, null, null, null),
    ('Encerrada', 'Não participado', 2, 'sem_resultado', false, null, null, null),
    ('Encerrada', 'Apenas consulta', 3, 'sem_resultado', false, null, null, null),
    ('Encerrada', 'ATA vencida', 4, 'ganha', false, null, null, null),
    ('Encerrada', 'Via Distribuidor', 5, 'sem_resultado', false, null, null, null),
    ('Suspenso/Revogado', 'Suspenso', 1, 'andamento', false, null, null, null),
    ('Suspenso/Revogado', 'Revogado após disputa', 2, 'sem_resultado', false, null, null, null),
    ('Suspenso/Revogado', 'Cancelado', 3, 'sem_resultado', false, null, null, null),
    ('Recurso', 'Elaborar Recurso', 1, 'andamento', false, null, null, null),
    ('Recurso', 'Aguardando Decisão', 2, 'andamento', false, 'Ver decisão do pregoeiro', 'dias', 10)
  ) as s(etapa, nome, ordem, resultado, inicial, acao, prazo_tipo, prazo_dias)
  join public.quadro_etapas e on e.org_id = p_org and e.nome = s.etapa;
end;
$$;

update public.quadro_etapas e
set ordem = n.ordem
from (
  select e2.org_id
  from public.quadro_etapas e2
  group by e2.org_id
  having string_agg(e2.nome, ' | ' order by e2.ordem, e2.nome)
    = 'A disputar | Seleção | Amostra | Ganha, sem ATA | Com ATA | Encerrada | Suspenso/Revogado | Recurso'
) padrao,
(values
  ('A disputar', 1), ('Seleção', 2), ('Amostra', 3), ('Recurso', 4),
  ('Ganha, sem ATA', 5), ('Com ATA', 6), ('Encerrada', 7), ('Suspenso/Revogado', 8)
) as n(nome, ordem)
where e.org_id = padrao.org_id and e.nome = n.nome and e.ordem <> n.ordem;
