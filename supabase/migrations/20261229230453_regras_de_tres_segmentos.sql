-- Etapa 15: regra de produtos em Laparoscopia, Cirurgia Geral e Histeroscopia (29/12/2026).
-- Pedido do dono do projeto: refinar a busca desses três segmentos como foi feito na Urologia.
-- Carga inicial a partir de config/busca_laparoscopia.json, busca_cirurgia_geral.json e
-- busca_histeroscopia.json; depois disso a regra é editada em Admin > Segmentos.
-- Com a regra, item de serviço deixa de contar nesses segmentos (manutenção, exame,
-- esterilização), e o coletor passa a reconhecer os nomes-padrão federais dos itens.

update public.segmentos
set regra_nota = $regra$
{
  "segmento": "laparoscopia",
  "objeto_forte": ["laparoscop", "videolaparoscop", "videocirurg", "endogrampeador"],
  "objeto_forte_busca": ["laparoscopia", "videocirurgia", "laparoscópica", "laparoscópico"],
  "objeto_medio": [],
  "pdm": {
    "trocarte": {"peso": 10, "exclui": ["dreno", "toracic", "vertebr", "osse", "biopsia", "artroscop"]},
    "pinca p/ videocirurgia": {"peso": 10},
    "tesoura p/ videocirurgia": {"peso": 10},
    "porta-agulha p/ videocirurgia": {"peso": 8},
    "grampeador cirurgico linear endoscopico": {"peso": 8, "comerciais": ["grampeador endoscopico", "grampeador laparoscopico", "grampeador linear endoscopico"]},
    "grampo - carga para grampeador cirurgico": {"peso": 8, "confirma": ["endoscopic", "laparoscop", "videocirurg"], "buscar": false},
    "instrumento p/ corte e coagulacao de vaso / tecido": {"peso": 8, "exclui": ["veterinar"], "comerciais": ["seladora de vasos", "selador de vasos", "pinca seladora"]},
    "redutor uso medico": {"peso": 8, "confirma": ["trocarte", "trocater"]},
    "bolsa p/ acondicionamento orgaos e especimes": {"peso": 8, "confirma": ["videocirurg", "introdutor", "laparoscop", "trocarte", "trocater"]},
    "clipador uso medico": {"peso": 7, "confirma": ["videocirurg", "laparoscop", "videolaparoscop"], "exclui": ["endoscopia", "tgi"], "buscar": false},
    "clipe uso cirurgico": {"peso": 6, "confirma": ["polimero", "titanio"], "exclui": ["raney", "aneurisma"], "buscar": false},
    "insuflador uso medico": {"peso": 6, "confirma": ["pneumoperitonio", "co2"], "exclui": ["balao"], "buscar": false},
    "manipulador uterino": {"peso": 5},
    "canula instrumental": {"peso": 5, "confirma": ["videocirurg", "laparoscop", "videolaparoscop"], "buscar": false},
    "endoscopio rigido": {"peso": 5, "confirma": ["laparoscop", "cerca de 10 x"], "buscar": false},
    "instrumental cirurgico": {"peso": 4, "confirma": ["morcelador"], "buscar": false},
    "agulha uso medico": {"peso": 4, "confirma": ["veress", "pneumoperitonio"], "buscar": false},
    "eletrodo bisturi eletrico": {"peso": 3, "confirma": ["videocirurg", "laparoscop", "videolaparoscop"], "buscar": false},
    "capa uso medico": {"peso": 3, "confirma": ["videocirurg", "microcamera"], "buscar": false}
  },
  "edital_confirma": [],
  "catmat_semente": [],
  "ncm_semente": [],
  "rebaixar": {"tipoBeneficioNome_contem": "exclusiva", "peso": -8},
  "pontuacao": {
    "objeto_forte": 30,
    "objeto_medio": 10,
    "pdm_sem_descritivo": 0,
    "pdms_distintos_minimo": 3,
    "pdms_distintos_bonus": 5,
    "edital_por_termo": 2,
    "edital_maximo_de_termos": 10,
    "exclusao_dominante": -10
  },
  "faixas": {"alta": 40, "revisar": 20}
}
$regra$::jsonb
where slug = 'laparoscopia';

update public.segmentos
set regra_nota = $regra$
{
  "segmento": "cirurgia-geral",
  "objeto_forte": ["grampeador cirurgic", "grampeadores cirurgic", "grampeador linear", "grampeadores lineares", "grampeador circular", "grampeadores circulares", "sutura mecanica", "tela cirurgic", "telas cirurgic", "eletrocirurg", "bisturi ultrassonic", "seladora de vasos", "seladores de vasos", "selador de vasos"],
  "objeto_forte_busca": ["sutura mecânica", "eletrocirurgia", "grampeadores cirúrgicos", "telas cirúrgicas"],
  "objeto_medio": [],
  "pdm": {
    "grampeador cirurgico": {"peso": 10},
    "grampo - carga para grampeador cirurgico": {"peso": 10},
    "tela cirurgica": {"peso": 10, "exclui": ["sling", "incontinencia", "veterinar"]},
    "instrumento p/ corte e coagulacao de vaso / tecido": {"peso": 8, "exclui": ["veterinar"], "comerciais": ["seladora de vasos", "selador de vasos", "pinca seladora"]},
    "hemostatico absorvivel": {"peso": 8, "exclui": ["odontolog", "veterinar"]},
    "selante cirurgico": {"peso": 7, "exclui": ["odontolog"]},
    "adesivo cirurgico": {"peso": 6, "exclui": ["odontolog", "veterinar"]},
    "fio de sutura": {"peso": 6, "exclui": ["odontolog", "veterinar"]},
    "placa eletrocirurgica": {"peso": 6},
    "caneta uso medico": {"peso": 6, "confirma": ["bisturi eletrico", "monopolar", "bipolar", "cauteriza", "argonio"], "exclui": ["laser"], "buscar": false},
    "eletrodo bisturi eletrico": {"peso": 6, "confirma": ["caneta"], "exclui": ["elemento de trabalho", "ressect", "ablacao", "videocirurg"], "buscar": false},
    "pinca para bisturi eletrico": {"peso": 5},
    "bisturi eletrico": {"peso": 5, "exclui": ["veterinar", "odontolog"]},
    "clipe uso cirurgico": {"peso": 5, "exclui": ["raney", "aneurisma"]},
    "dreno cirurgico": {"peso": 5, "exclui": ["veterinar"]},
    "cera para osso": {"peso": 4, "exclui": ["odontolog"]},
    "fita adesiva p/ sutura": {"peso": 3}
  },
  "edital_confirma": [],
  "catmat_semente": [],
  "ncm_semente": [],
  "rebaixar": {"tipoBeneficioNome_contem": "exclusiva", "peso": -8},
  "pontuacao": {
    "objeto_forte": 30,
    "objeto_medio": 10,
    "pdm_sem_descritivo": 0,
    "pdms_distintos_minimo": 3,
    "pdms_distintos_bonus": 5,
    "edital_por_termo": 2,
    "edital_maximo_de_termos": 10,
    "exclusao_dominante": -10
  },
  "faixas": {"alta": 40, "revisar": 20}
}
$regra$::jsonb
where slug = 'cirurgia-geral';

update public.segmentos
set regra_nota = $regra$
{
  "segmento": "histeroscopia",
  "objeto_forte": ["histeroscop"],
  "objeto_forte_busca": ["histeroscópica", "histeroscópico"],
  "objeto_medio": [],
  "pdm": {
    "elemento de trabalho": {"peso": 8, "comerciais": ["ressectoscopio"]},
    "eletrodo bisturi eletrico": {"peso": 8, "confirma": ["elemento de trabalho", "ressect", "histeroscop"], "exclui": ["tgi", "polipectomia", "espessura total", "digestiva"], "comerciais": ["alca de resseccao", "alca p/ resseccao", "alca p/resseccao", "alca histeroscopica"], "buscar": false},
    "camisa endoscopica": {"peso": 6, "confirma": ["histeroscop", "ginecolog", "uterin"], "buscar": false},
    "endoscopio rigido": {"peso": 6, "confirma": ["histeroscop", "cerca de 3 x 300"], "buscar": false},
    "instrumental cirurgico": {"peso": 5, "confirma": ["morcelador uterino", "histeroscop"], "buscar": false}
  },
  "edital_confirma": [],
  "catmat_semente": [],
  "ncm_semente": [],
  "rebaixar": {"tipoBeneficioNome_contem": "exclusiva", "peso": -8},
  "pontuacao": {
    "objeto_forte": 30,
    "objeto_medio": 10,
    "pdm_sem_descritivo": 0,
    "pdms_distintos_minimo": 3,
    "pdms_distintos_bonus": 5,
    "edital_por_termo": 2,
    "edital_maximo_de_termos": 10,
    "exclusao_dominante": -10
  },
  "faixas": {"alta": 40, "revisar": 20}
}
$regra$::jsonb
where slug = 'histeroscopia';

-- Cirurgia Geral: saem os termos de material básico e os que trazem outra área.
-- - "lâmina de bisturi", "pinça hemostática", "afastador cirúrgico" e "instrumental cirúrgico":
--   material de consumo geral e instrumental comum (decisão do dono do projeto, 29/12/2026).
--   Fio de sutura e dreno continuam.
-- - "hemostático" sozinho trazia hemostático tópico de odontologia; fica "hemostático absorvível".
-- - "marcador de instrumental" não é produto do segmento.
-- Item odontológico deixa de contar (o veterinário já não contava).
update public.segmentos
set
  palavras_chave = (
    select coalesce(array_agg(t.termo order by t.ordem), '{}')
    from unnest(palavras_chave) with ordinality as t(termo, ordem)
    where t.termo not in ('lâmina de bisturi', 'pinça hemostática', 'afastador cirúrgico')
  ),
  sinonimos = (
    select coalesce(array_agg(t.termo order by t.ordem), '{}')
    from unnest(sinonimos) with ordinality as t(termo, ordem)
    where t.termo not in ('hemostático', 'instrumental cirúrgico', 'marcador de instrumental')
  ),
  exclusoes = (
    select array_agg(t.termo order by t.ordem)
    from (
      select termo, min(ordem) as ordem
      from unnest(exclusoes || array['odontológico', 'odontológica']) with ordinality as u(termo, ordem)
      group by termo
    ) t
  )
where slug = 'cirurgia-geral';
