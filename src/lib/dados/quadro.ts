import "server-only";

import { linkDoPncp } from "@/lib/dados/compras";
import { resumosDasPropostas } from "@/lib/dados/proposta";
import { numeroComAno, siglaDaModalidade } from "@/lib/integracoes/conteudo";
import type { CartaoDoQuadro, EtapaDoQuadro, PessoaDaEmpresa, ResultadoDoStatus } from "@/lib/quadro/cartoes";
import { ehTipoDePrazo, type EtapaConfigurada } from "@/lib/quadro/configuracao";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Teto de segurança: muito além do que uma empresa mantém em andamento. */
const MAXIMO_DE_CARTOES = 3000;
const PAGINA = 1000;

export type DadosDoQuadro = { etapas: EtapaDoQuadro[]; cartoes: CartaoDoQuadro[]; pessoas: PessoaDaEmpresa[] };

/** Colunas, status, cartões e pessoas da empresa. O RLS garante que só vêm os da própria empresa. */
export async function carregarQuadro(orgId: string): Promise<DadosDoQuadro> {
  const supabase = await criarClienteServidor();
  const [etapas, status, membros, pastas, propostas] = await Promise.all([
    supabase.from("quadro_etapas").select("id, nome, ordem").eq("org_id", orgId).order("ordem").order("nome"),
    supabase.from("quadro_status").select("id, etapa_id, nome, ordem, resultado, acao_padrao").eq("org_id", orgId).order("ordem").order("nome"),
    supabase.from("membros").select("user_id, nome, email").eq("org_id", orgId).order("criado_em"),
    // Pasta do Drive de cada licitação, quando a integração com o Google criou.
    supabase.from("integracao_vinculos").select("oportunidade_id, link").eq("org_id", orgId).eq("tipo", "pasta").not("link", "is", null),
    resumosDasPropostas(orgId),
  ]);
  const erro = etapas.error ?? status.error ?? membros.error ?? pastas.error;
  if (erro) throw new Error(`Falha ao carregar o quadro: ${erro.message}`);

  const linhas = [];
  for (let inicio = 0; inicio < MAXIMO_DE_CARTOES; inicio += PAGINA) {
    const { data, error } = await supabase
      .from("quadro_cartoes")
      .select("*")
      .eq("org_id", orgId)
      .order("id")
      .range(inicio, inicio + PAGINA - 1);
    if (error) throw new Error(`Falha ao carregar os cartões do quadro: ${error.message}`);
    linhas.push(...data);
    if (data.length < PAGINA) break;
  }

  const pastaDe = new Map((pastas.data ?? []).map((p) => [p.oportunidade_id, p.link]));
  const cartoes: CartaoDoQuadro[] = linhas.flatMap((l) => {
    if (!l.id || !l.status_id || !l.etapa_id) return [];
    const modalidade = l.modalidade_nome ?? "";
    return [
      {
        id: l.id,
        statusId: l.status_id,
        statusNome: l.status_nome ?? "",
        etapaId: l.etapa_id,
        resultado: (l.resultado ?? "andamento") as ResultadoDoStatus,
        proximaAcao: l.proxima_acao,
        prazoAcao: l.prazo_acao,
        responsavelId: l.responsavel_id,
        responsavelNome: l.responsavel_nome,
        valorGanho: l.valor_ganho === null ? null : Number(l.valor_ganho),
        ataAssinatura: l.ata_assinatura,
        ataRenovacao: l.ata_renovacao,
        ataVigencia: l.ata_vigencia,
        observacoes: l.observacoes,
        codigo: `${siglaDaModalidade(modalidade)} ${numeroComAno(l.numero_compra, l.ano ?? new Date().getFullYear(), "/")}`,
        orgao: l.orgao_nome ?? "Órgão não informado",
        modalidade,
        numeroCompra: l.numero_compra,
        uf: l.uf ?? "",
        municipio: l.municipio,
        objeto: l.objeto ?? "",
        dataDisputa: l.data_disputa,
        situacaoId: l.situacao_id ?? 1,
        controlePncp: l.controle_pncp ?? "",
        itensCompativeis: l.itens_compativeis ?? 0,
        linkPncp:
          l.exemplo || !l.orgao_cnpj || !l.ano || !l.sequencial
            ? null
            : linkDoPncp({ orgao_cnpj: l.orgao_cnpj, ano: l.ano, sequencial: l.sequencial }),
        linkDoPortal: l.link_sistema_origem,
        linkDaPasta: pastaDe.get(l.id) ?? null,
        proposta: propostas.get(l.id) ?? null,
      },
    ];
  });

  return {
    etapas: (etapas.data ?? []).map((etapa) => ({
      id: etapa.id,
      nome: etapa.nome,
      status: (status.data ?? [])
        .filter((s) => s.etapa_id === etapa.id)
        .map((s) => ({ id: s.id, nome: s.nome, resultado: s.resultado as ResultadoDoStatus, acaoPadrao: s.acao_padrao })),
    })),
    cartoes,
    pessoas: (membros.data ?? []).map((m) => ({ id: m.user_id, nome: m.nome ?? m.email })),
  };
}

/** Colunas e status da empresa com tudo o que o editor do quadro mostra, e quantas licitações há em cada status. */
export async function carregarConfiguracaoDoQuadro(orgId: string): Promise<EtapaConfigurada[]> {
  const supabase = await criarClienteServidor();
  const [etapas, status, uso] = await Promise.all([
    supabase.from("quadro_etapas").select("id, nome, ordem").eq("org_id", orgId).order("ordem").order("nome"),
    supabase
      .from("quadro_status")
      .select("id, etapa_id, nome, ordem, resultado, inicial, acao_padrao, prazo_tipo, prazo_dias")
      .eq("org_id", orgId)
      .order("ordem")
      .order("nome"),
    supabase.from("quadro_status_uso").select("status_id, cartoes").eq("org_id", orgId),
  ]);
  const erro = etapas.error ?? status.error ?? uso.error;
  if (erro) throw new Error(`Falha ao carregar a configuração do quadro: ${erro.message}`);

  const cartoesDe = new Map((uso.data ?? []).map((linha) => [linha.status_id, linha.cartoes ?? 0]));
  return (etapas.data ?? []).map((etapa) => ({
    id: etapa.id,
    nome: etapa.nome,
    status: (status.data ?? [])
      .filter((s) => s.etapa_id === etapa.id)
      .map((s) => ({
        id: s.id,
        nome: s.nome,
        resultado: s.resultado as ResultadoDoStatus,
        inicial: s.inicial,
        acaoPadrao: s.acao_padrao,
        prazoTipo: ehTipoDePrazo(s.prazo_tipo) ? s.prazo_tipo : null,
        prazoDias: s.prazo_dias,
        cartoes: cartoesDe.get(s.id) ?? 0,
      })),
  }));
}
