import "server-only";

import { linkDoPncp } from "@/lib/dados/compras";
import { listarSegmentosDeInteresse } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/tipos";
import { contemTermo, prepararTermos, prepararTexto } from "@/lib/texto/normalizar";
import { lerAlertasDoEdital, lerTrechosDoEdital } from "@/lib/edital/regras";
import { lerNotaGravada } from "@/lib/nota/explicar";
import { avaliarItem, itemConta, type Faixa } from "@/lib/nota/nota";
import { lerRegras } from "@/lib/nota/segmentos";
import { combinarAlertas, lerAlertas } from "@/lib/triagem/alertas";
import type { AlertaDeItem, DetalheDoCasamento, Nivel } from "@/lib/triagem/motor";

export type StatusOportunidade = Database["public"]["Enums"]["status_oportunidade"];

export const ABAS = ["novas", "agendadas", "disputadas", "descartadas"] as const;
export type AbaDeOportunidades = (typeof ABAS)[number];

export const LIMITE_DA_LISTA = 200;
/** Quantos itens sem casamento a página de detalhe mostra. */
export const LIMITE_DE_OUTROS_ITENS = 300;
/** Quantos itens dos segmentos da empresa a página de detalhe carrega (em geral são poucos). */
const LIMITE_DE_ITENS_DE_SEGMENTO = 2000;

export type OportunidadeResumo = Awaited<ReturnType<typeof listarOportunidades>>["oportunidades"][number];

type Linha = Database["public"]["Views"]["oportunidades_lista"]["Row"];

/** {"<id do segmento>": quantidade}, como a triagem grava. */
function lerContagem(valor: unknown): Record<string, number> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return {};
  return Object.fromEntries(
    Object.entries(valor).flatMap(([id, n]) => (typeof n === "number" && n > 0 ? [[id, n] as const] : [])),
  );
}

function resumir(linha: Linha, agora: number) {
  const disputa = linha.data_disputa ? new Date(linha.data_disputa).getTime() : null;
  return {
    id: linha.id ?? "",
    compraId: linha.compra_id as string,
    status: linha.status ?? ("nova" as StatusOportunidade),
    motivoDescarte: linha.motivo_descarte,
    decididoEm: linha.decidido_em,
    prioridade: linha.prioridade ?? 0,
    score: linha.score ?? 0,
    itensCompativeis: linha.itens_compativeis ?? 0,
    itensAVerificar: linha.itens_a_verificar ?? 0,
    itensDoSegmento: linha.itens_do_segmento ?? 0,
    segmentoIds: linha.segmento_ids ?? [],
    itensPorSegmento: lerContagem(linha.itens_por_segmento),
    valorEstimado: Number(linha.valor_estimado ?? 0),
    /** Nota da licitação no segmento da empresa que tem regra de nota (null = sem nota). */
    nota: linha.nota === null || linha.nota === undefined ? null : Number(linha.nota),
    notaFaixa: (linha.nota_faixa ?? null) as Faixa | null,
    alertas: combinarAlertas(lerAlertas(linha.alertas), lerAlertasDoEdital(linha.alertas_do_edital)),
    controlePncp: linha.controle_pncp ?? "",
    numeroCompra: linha.numero_compra,
    uf: linha.uf ?? "",
    municipio: linha.municipio,
    modalidade: linha.modalidade_nome ?? "",
    objeto: linha.objeto ?? "",
    situacaoId: linha.situacao_id ?? 1,
    dataDisputa: linha.data_disputa,
    valorTotalDoEdital: linha.valor_total_estimado,
    orgao: linha.orgao_nome ?? "Órgão não informado",
    totalItens: linha.total_itens ?? 0,
    exemplo: linha.exemplo ?? false,
    /** Link do portal da disputa informado ao PNCP (null = não informado). */
    linkDoPortal: linha.link_sistema_origem,
    /** Quem enviou a licitação ao PNCP; só é buscado quando não há link. */
    publicadoPor: linha.publicado_por,
    /** A disputa já aconteceu. */
    encerrada: disputa !== null && disputa < agora,
    linkPncp:
      linha.exemplo || !linha.orgao_cnpj || !linha.ano || !linha.sequencial
        ? null
        : linkDoPncp({ orgao_cnpj: linha.orgao_cnpj, ano: linha.ano, sequencial: linha.sequencial }),
  };
}

/**
 * Oportunidades da organização numa das abas da caixa de entrada, com a contagem de cada aba.
 * "Disputada" não é um status gravado: é a aprovada cuja data de disputa já passou.
 */
export async function listarOportunidades(orgId: string, aba: AbaDeOportunidades, soCatalogo: boolean) {
  const supabase = await criarClienteServidor();
  const agoraMs = Date.now();
  const agora = new Date(agoraMs).toISOString();

  const filtrar = (qual: AbaDeOportunidades, contar: boolean) => {
    const base = contar
      ? supabase.from("oportunidades_lista").select("id", { count: "exact", head: true })
      : supabase.from("oportunidades_lista").select("*");
    const consulta = base.eq("org_id", orgId);
    switch (qual) {
      case "novas":
        return consulta.eq("status", "nova").gte("prioridade", soCatalogo ? 2 : 1).gte("data_disputa", agora);
      case "agendadas":
        return consulta.eq("status", "aprovada").gte("data_disputa", agora);
      case "disputadas":
        return consulta.in("status", ["aprovada", "ganha", "perdida"]).lt("data_disputa", agora);
      case "descartadas":
        return consulta.eq("status", "descartada");
    }
  };

  let lista = filtrar(aba, false);
  // Novas: primeiro as que têm item do catálogo; dentro de cada nível, nota alta antes de revisar.
  if (aba === "novas") {
    lista = lista
      .order("prioridade", { ascending: false })
      .order("nota_ordem", { ascending: false })
      .order("data_disputa", { ascending: true });
  }
  else if (aba === "agendadas") lista = lista.order("data_disputa", { ascending: true });
  else if (aba === "disputadas") lista = lista.order("data_disputa", { ascending: false });
  else lista = lista.order("decidido_em", { ascending: false });

  const [linhas, ...contagens] = await Promise.all([lista.limit(LIMITE_DA_LISTA), ...ABAS.map((a) => filtrar(a, true))]);
  const erro = linhas.error ?? contagens.find((c) => c.error)?.error;
  if (erro) throw new Error(`Falha ao carregar as oportunidades: ${erro.message}`);

  const total = Object.fromEntries(ABAS.map((a, i) => [a, contagens[i].count ?? 0])) as Record<AbaDeOportunidades, number>;
  return {
    oportunidades: (linhas.data ?? []).map((linha) => resumir(linha as Linha, agoraMs)),
    total,
    cortada: (linhas.data ?? []).length === LIMITE_DA_LISTA,
  };
}

export type ItemCompativel = {
  itemId: string;
  numero: number;
  descricao: string;
  quantidade: number | null;
  unidade: string | null;
  valorReferencia: number | null;
  nivel: Nivel;
  score: number;
  detalhe: Partial<DetalheDoCasamento>;
  alertas: AlertaDeItem[];
  lote: string | null;
  /** Segmentos de interesse da empresa com que o item casa. */
  segmentoIds: string[];
  produto: { id: string; codigo: string; referencia: string; nome: string; precoProposta: number; lanceMinimo: number };
};

export type OutroItem = {
  id: string;
  numero: number;
  descricao: string;
  quantidade: number | null;
  unidade: string | null;
  valorReferencia: number | null;
  /** Segmentos de interesse da empresa com que o item casa. */
  segmentoIds: string[];
};

/** Um segmento de interesse da empresa, com a posição que define a cor dele na tela. */
export type SegmentoDaEmpresa = { id: string; nome: string; posicao: number; itens: number };

/** Uma oportunidade com tudo o que a página de detalhe mostra (ou null se não existe para a organização). */
export async function obterOportunidade(orgId: string, id: string) {
  const supabase = await criarClienteServidor();
  const { data: linha, error } = await supabase
    .from("oportunidades_lista")
    .select("*")
    .eq("org_id", orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`Falha ao carregar a oportunidade: ${error.message}`);
  if (!linha?.compra_id) return null;
  return carregarDetalhe(supabase, orgId, linha as Linha, id);
}

/**
 * Uma licitação aberta pela Busca. Se ela é uma oportunidade da organização, devolve só o id
 * da oportunidade (a página de oportunidade mostra mais). Senão, devolve o detalhe sem os
 * itens do catálogo. null se a licitação não existe ou não é da área da saúde.
 */
export async function obterLicitacao(orgId: string, compraId: string) {
  const supabase = await criarClienteServidor();
  const [oportunidade, compra] = await Promise.all([
    supabase.from("oportunidades").select("id").eq("org_id", orgId).eq("compra_id", compraId).maybeSingle(),
    supabase
      .from("compras")
      .select(
        `id, controle_pncp, orgao_cnpj, ano, sequencial, numero_compra, uf, municipio, modalidade_nome, objeto,
         situacao_id, data_disputa, valor_total_estimado, exemplo, segmento_ids, link_sistema_origem, publicado_por,
         orgao:orgaos (razao_social), itens:compra_itens (count), edital:compra_editais (alertas)`,
      )
      .eq("id", compraId)
      .eq("area_saude", true)
      .maybeSingle(),
  ]);
  const erro = oportunidade.error ?? compra.error;
  if (erro) throw new Error(`Falha ao carregar a licitação: ${erro.message}`);
  if (oportunidade.data) return { oportunidadeId: oportunidade.data.id } as const;
  if (!compra.data) return null;

  const c = compra.data;
  const linha: Linha = {
    id: null,
    org_id: orgId,
    compra_id: c.id,
    status: null,
    motivo_descarte: null,
    decidido_em: null,
    prioridade: 0,
    score: 0,
    itens_compativeis: 0,
    itens_a_verificar: 0,
    itens_do_segmento: 0,
    itens_por_segmento: {},
    segmento_ids: [],
    valor_estimado: 0,
    alertas: [],
    alertas_do_edital: c.edital?.alertas ?? null,
    triada_em: null,
    criado_em: null,
    controle_pncp: c.controle_pncp,
    orgao_cnpj: c.orgao_cnpj,
    ano: c.ano,
    sequencial: c.sequencial,
    numero_compra: c.numero_compra,
    uf: c.uf,
    municipio: c.municipio,
    modalidade_nome: c.modalidade_nome,
    objeto: c.objeto,
    situacao_id: c.situacao_id,
    data_disputa: c.data_disputa,
    valor_total_estimado: c.valor_total_estimado,
    exemplo: c.exemplo,
    orgao_nome: c.orgao?.razao_social ?? null,
    total_itens: c.itens[0]?.count ?? 0,
    link_sistema_origem: c.link_sistema_origem,
    publicado_por: c.publicado_por,
    nota: null,
    nota_faixa: null,
    nota_ordem: 0,
  };
  return { detalhe: await carregarDetalhe(supabase, orgId, linha, null) } as const;
}

type Cliente = Awaited<ReturnType<typeof criarClienteServidor>>;

/** Itens (do catálogo, dos segmentos e os demais), arquivos e dados do edital de uma compra. */
async function carregarDetalhe(supabase: Cliente, orgId: string, linha: Linha, oportunidadeId: string | null) {
  const compraId = linha.compra_id as string;
  const deInteresse = await listarSegmentosDeInteresse(orgId);
  const idsDaEmpresa = deInteresse.map((s) => s.id);
  const [casados, itens, arquivos, compra, doSegmento, exclusoes, edital, notaGravada, comRegra] = await Promise.all([
    oportunidadeId === null
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("oportunidade_itens")
          .select(
            `nivel, score, detalhe, alertas, lote,
             item:compra_itens (id, numero_item, descricao, quantidade, unidade, valor_unitario_estimado),
             produto:produtos (id, codigo, referencia, nome, preco_proposta, lance_minimo)`,
          )
          .eq("oportunidade_id", oportunidadeId),
    supabase
      .from("compra_itens")
      .select("id, numero_item, descricao, quantidade, unidade, valor_unitario_estimado")
      .eq("compra_id", compraId)
      .order("numero_item")
      .limit(LIMITE_DE_OUTROS_ITENS + 200),
    supabase
      .from("compra_arquivos")
      .select("id, titulo, tipo_documento, url, publicado_em")
      .eq("compra_id", compraId)
      .order("sequencial_documento"),
    supabase
      .from("compras")
      .select(
        "processo, unidade_nome, modo_disputa, srp, data_publicacao, data_abertura_proposta, link_sistema_origem, itens_removidos_em",
      )
      .eq("id", compraId)
      .maybeSingle(),
    // Itens desta licitação que casaram, na coleta, com algum segmento de interesse da empresa.
    idsDaEmpresa.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase
          .from("compra_item_segmentos")
          .select(
            `segmento_id,
             item:compra_itens!inner (id, compra_id, numero_item, descricao, quantidade, unidade, valor_unitario_estimado, material_ou_servico)`,
          )
          .eq("item.compra_id", compraId)
          .in("segmento_id", idsDaEmpresa)
          .limit(LIMITE_DE_ITENS_DE_SEGMENTO),
    supabase.from("organizacao_exclusoes").select("termo").eq("org_id", orgId),
    // Leitura automática do edital (dado global, feito pelo coletor): trechos dos alertas.
    supabase.from("compra_editais").select("status, trechos, lido_em, arquivos_lidos, arquivos_total").eq("compra_id", compraId).maybeSingle(),
    // De onde veio cada ponto da nota (gravado pela triagem).
    oportunidadeId === null
      ? Promise.resolve({ data: null, error: null })
      : supabase.from("oportunidades").select("nota_detalhes").eq("id", oportunidadeId).maybeSingle(),
    // Segmentos da empresa com regra de nota: neles, o item é do segmento quando pontua na regra.
    idsDaEmpresa.length === 0
      ? Promise.resolve({ data: [], error: null })
      : supabase.from("segmentos").select("id, nome, regra_nota").in("id", idsDaEmpresa).not("regra_nota", "is", null),
  ]);
  const falha =
    casados.error ??
    itens.error ??
    arquivos.error ??
    compra.error ??
    doSegmento.error ??
    exclusoes.error ??
    edital.error ??
    notaGravada.error ??
    comRegra.error;
  if (falha) throw new Error(`Falha ao carregar os itens da oportunidade: ${falha.message}`);

  // Segmentos por item. O que a empresa excluiu não conta, como na triagem.
  const termosExcluidos = prepararTermos((exclusoes.data ?? []).map((e) => e.termo));
  const segmentosDoItem = new Map<string, string[]>();
  const itensDeSegmento = new Map<string, OutroItem>();
  const regras = new Map(lerRegras(comRegra.data ?? []).map((regra) => [regra.segmentoId, regra.config]));
  for (const linhaDoSegmento of doSegmento.data ?? []) {
    const item = linhaDoSegmento.item;
    if (!item) continue;
    // Como na triagem: no segmento com regra de nota, a palavra-chave sozinha (sonda de Foley
    // numa licitação geral) não faz o item ser do segmento.
    const regra = regras.get(linhaDoSegmento.segmento_id);
    if (regra && (item.material_ou_servico === "S" || !itemConta(regra, avaliarItem(regra, item.descricao)))) continue;
    if (!segmentosDoItem.has(item.id)) {
      const texto = prepararTexto(item.descricao);
      if (termosExcluidos.some((termo) => contemTermo(texto, termo, { proximas: false }))) continue;
      segmentosDoItem.set(item.id, []);
      itensDeSegmento.set(item.id, {
        id: item.id,
        numero: item.numero_item,
        descricao: item.descricao,
        quantidade: item.quantidade,
        unidade: item.unidade,
        valorReferencia: item.valor_unitario_estimado,
        segmentoIds: [],
      });
    }
    segmentosDoItem.get(item.id)?.push(linhaDoSegmento.segmento_id);
  }
  // A ordem dos segmentos (e a cor de cada um) é a da lista de segmentos, não a da licitação.
  const posicao = new Map(deInteresse.map((s) => [s.id, s.posicao]));
  for (const lista of segmentosDoItem.values()) lista.sort((a, b) => (posicao.get(a) ?? 0) - (posicao.get(b) ?? 0));
  for (const item of itensDeSegmento.values()) item.segmentoIds = segmentosDoItem.get(item.id) ?? [];
  const segmentosDaEmpresa: SegmentoDaEmpresa[] = deInteresse.map((segmento) => ({
    ...segmento,
    itens: [...segmentosDoItem.values()].filter((lista) => lista.includes(segmento.id)).length,
  }));

  const compativeis: ItemCompativel[] = (casados.data ?? [])
    .flatMap((c) => {
      if (!c.item || !c.produto) return [];
      return [
        {
          itemId: c.item.id,
          numero: c.item.numero_item,
          descricao: c.item.descricao,
          quantidade: c.item.quantidade,
          unidade: c.item.unidade,
          valorReferencia: c.item.valor_unitario_estimado,
          nivel: c.nivel as Nivel,
          score: c.score,
          detalhe: (c.detalhe ?? {}) as Partial<DetalheDoCasamento>,
          alertas: c.alertas as AlertaDeItem[],
          lote: c.lote,
          segmentoIds: segmentosDoItem.get(c.item.id) ?? [],
          produto: {
            id: c.produto.id,
            codigo: c.produto.codigo,
            referencia: c.produto.referencia,
            nome: c.produto.nome,
            precoProposta: Number(c.produto.preco_proposta),
            lanceMinimo: Number(c.produto.lance_minimo),
          },
        },
      ];
    })
    .sort((a, b) => a.numero - b.numero);

  const casou = new Set(compativeis.map((c) => c.itemId));
  const outros: OutroItem[] = (itens.data ?? [])
    .filter((item) => !casou.has(item.id))
    .slice(0, LIMITE_DE_OUTROS_ITENS)
    .map((item) => ({
      id: item.id,
      numero: item.numero_item,
      descricao: item.descricao,
      quantidade: item.quantidade,
      unidade: item.unidade,
      valorReferencia: item.valor_unitario_estimado,
      segmentoIds: segmentosDoItem.get(item.id) ?? [],
    }));
  // Todos os itens dos segmentos da empresa que não casaram com o catálogo, mesmo os que
  // ficam além do limite da lista geral (licitações com milhares de itens).
  const outrosDosSegmentos = [...itensDeSegmento.values()]
    .filter((item) => !casou.has(item.id))
    .sort((a, b) => a.numero - b.numero);

  const resumo = resumir(linha, Date.now());
  return {
    ...resumo,
    /** false: licitação aberta pela Busca que não é oportunidade da organização. */
    ehOportunidade: oportunidadeId !== null,
    compra: compra.data,
    /** A retenção apagou os itens (disputa encerrada há muito tempo e ninguém aprovou). */
    itensRemovidos: !!compra.data?.itens_removidos_em && (itens.data ?? []).length === 0,
    compativeis,
    outros,
    outrosDosSegmentos,
    segmentosDaEmpresa,
    totalDeOutros: Math.max(0, resumo.totalItens - compativeis.length),
    arquivos: arquivos.data ?? [],
    /** A nota com a explicação de cada ponto (null: sem nota, ou gravada num formato antigo). */
    notaDetalhes: lerNotaGravada(notaGravada.data?.nota_detalhes),
    /** null: o coletor ainda não leu o edital desta licitação. */
    edital: edital.data
      ? {
          status: edital.data.status as "lido" | "sem_texto" | "erro",
          lidoEm: edital.data.lido_em,
          /** Documentos escolhidos (edital, termo de referência) que não tinham texto ou não foram baixados. */
          naoLidos: Math.max(0, edital.data.arquivos_total - edital.data.arquivos_lidos),
          trechos: lerTrechosDoEdital(edital.data.trechos),
        }
      : null,
  };
}

export type DetalheDaCompra = Awaited<ReturnType<typeof carregarDetalhe>>;
