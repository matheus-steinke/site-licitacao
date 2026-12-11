import "server-only";

import { carregarQuadro } from "@/lib/dados/quadro";
import { lerSituacao, periodoDoSerpro, type ConsumoDoMes, type SituacaoDoMonitoramento } from "@/lib/monitoramento/chat";
import { criarClienteServidor } from "@/lib/supabase/server";

const PAGINA = 1000;
const MAXIMO = 3000;

/** Uma licitação do quadro com a situação do monitoramento do chat. */
export type LicitacaoMonitorada = {
  /** Id da oportunidade (o cartão do quadro). */
  id: string;
  codigo: string;
  orgao: string;
  uf: string;
  municipio: string | null;
  objeto: string;
  statusNome: string;
  linkDoPortal: string | null;
  situacao: SituacaoDoMonitoramento;
};

export type DadosDoMonitoramento = { licitacoes: LicitacaoMonitorada[]; consumo: ConsumoDoMes };

/** As licitações aprovadas da empresa com a situação do monitoramento, e quanto do limite do mês já foi usado. */
export async function carregarMonitoramento(orgId: string, limite: number): Promise<DadosDoMonitoramento> {
  const supabase = await criarClienteServidor();
  const [quadro, usadas] = await Promise.all([
    carregarQuadro(orgId),
    supabase
      .from("monitoramento_consumo")
      .select("chave_compra", { count: "exact", head: true })
      .eq("org_id", orgId)
      .eq("periodo", periodoDoSerpro(new Date()).inicio),
  ]);
  if (usadas.error) throw new Error(`Falha ao carregar o consumo do monitoramento: ${usadas.error.message}`);

  const situacoes = new Map<string, SituacaoDoMonitoramento>();
  for (let inicio = 0; inicio < MAXIMO; inicio += PAGINA) {
    const { data, error } = await supabase
      .from("monitoramento_situacao")
      .select("*")
      .eq("org_id", orgId)
      .order("oportunidade_id")
      .range(inicio, inicio + PAGINA - 1);
    if (error) throw new Error(`Falha ao carregar o monitoramento: ${error.message}`);
    for (const linha of data) {
      const situacao = lerSituacao(linha);
      if (situacao) situacoes.set(situacao.oportunidadeId, situacao);
    }
    if (data.length < PAGINA) break;
  }

  const licitacoes = quadro.cartoes.flatMap((cartao) => {
    const situacao = situacoes.get(cartao.id);
    if (!situacao) return [];
    return [
      {
        id: cartao.id,
        codigo: cartao.codigo,
        orgao: cartao.orgao,
        uf: cartao.uf,
        municipio: cartao.municipio,
        objeto: cartao.objeto,
        statusNome: cartao.statusNome,
        linkDoPortal: cartao.linkDoPortal,
        situacao,
      },
    ];
  });
  return { licitacoes, consumo: { usadas: usadas.count ?? 0, limite } };
}
