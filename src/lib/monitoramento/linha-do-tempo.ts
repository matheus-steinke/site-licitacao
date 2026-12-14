// Linha do tempo do cartão (etapa 11.4b): os eventos do PNCP que o coletor guardou (11.4a),
// resumidos para a tela. Só contas e textos, sem rede.
//
// Regra aprovada: resultado = uma linha por dia, que abre com os itens (os do catálogo da
// empresa primeiro); data e situação = uma linha por mudança, com o antes e o depois; arquivo =
// uma linha por arquivo; resultado corrigido pelo órgão = uma linha com a justificativa.
// Retificação de item sem efeito visível não chega aqui (o coletor nem guarda).

import { formatarDataHora, formatarMoeda, formatarNumero } from "../formato";
import { SITUACOES } from "../licitacao";

export type TipoDoEvento = "data_disputa" | "situacao" | "arquivo" | "arquivo_removido" | "resultado" | "resultado_corrigido" | "item_situacao";

const TIPOS: TipoDoEvento[] = ["data_disputa", "situacao", "arquivo", "arquivo_removido", "resultado", "resultado_corrigido", "item_situacao"];

export type Detalhes = Record<string, unknown>;

export type EventoDoPncp = {
  id: number;
  tipo: TipoDoEvento;
  ocorridoEm: string;
  item: number | null;
  detalhes: Detalhes;
  /** Já estava no PNCP quando o acompanhamento começou. */
  inicial: boolean;
};

export const COLUNAS_DO_EVENTO = "id, tipo, ocorrido_em, item, detalhes, inicial";

export type LinhaDoEvento = { id: number; tipo: string; ocorrido_em: string; item: number | null; detalhes: unknown; inicial: boolean };

export function lerDetalhes(valor: unknown): Detalhes {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor) ? (valor as Detalhes) : {};
}

export function lerEvento(linha: LinhaDoEvento): EventoDoPncp | null {
  if (!(TIPOS as string[]).includes(linha.tipo)) return null;
  return { id: linha.id, tipo: linha.tipo as TipoDoEvento, ocorridoEm: linha.ocorrido_em, item: linha.item, detalhes: lerDetalhes(linha.detalhes), inicial: linha.inicial };
}

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : null;
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

/** O PNCP devolve alguns títulos com %20 no lugar do espaço. */
export function tituloDoArquivo(valor: unknown): string {
  const bruto = texto(valor);
  if (!bruto) return "Arquivo sem título";
  try {
    return decodeURIComponent(bruto);
  } catch {
    return bruto;
  }
}

export function nomeDaSituacao(id: unknown): string {
  return (typeof id === "number" && SITUACOES[id]) || "situação alterada";
}

const diaEmBrasilia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** "2026-12-14", no horário de Brasília. */
export function diaDoEvento(instante: string): string {
  return diaEmBrasilia.format(new Date(instante));
}

export type ItemDoResultado = {
  numero: number;
  descricao: string | null;
  fornecedor: string | null;
  quantidade: number | null;
  valorUnitario: number | null;
  valorTotal: number | null;
  /** O órgão cancelou este resultado. */
  cancelado: boolean;
  motivoDoCancelamento: string | null;
  /** O item casou com o catálogo da empresa. */
  doCatalogo: boolean;
  /** O vencedor é a própria empresa. */
  daEmpresa: boolean;
};

export type ItemSemVencedor = { numero: number; descricao: string | null; situacao: string; doCatalogo: boolean };

type Base = {
  /** Identifica a linha na tela. */
  chave: string;
  /** Instante do evento (no grupo, o mais novo). */
  quando: string;
  inicial: boolean;
};

export type LinhaDoTempo =
  | (Base & { tipo: "data"; de: string | null; para: string | null })
  | (Base & { tipo: "situacao"; de: string; para: string; paraId: number | null })
  | (Base & { tipo: "arquivo"; documento: string | null; titulo: string; url: string | null; retificado: boolean; removido: boolean; justificativa: string | null })
  | (Base & { tipo: "resultado"; itens: ItemDoResultado[]; doCatalogo: number; daEmpresa: number })
  | (Base & { tipo: "sem_vencedor"; itens: ItemSemVencedor[]; doCatalogo: number })
  | (Base & { tipo: "corrigido"; item: number | null; descricao: string | null; excluido: boolean; justificativa: string | null; doCatalogo: boolean });

export type ContextoDaEmpresa = {
  /** Números dos itens da licitação que casaram com o catálogo. */
  itensDoCatalogo: ReadonlySet<number>;
  cnpj: string | null;
};

const SITUACAO_DO_ITEM: Record<number, string> = { 3: "Anulado, revogado ou cancelado", 4: "Deserto", 5: "Fracassado" };

function ordenarItens<T extends { numero: number; doCatalogo: boolean; daEmpresa?: boolean }>(itens: T[]): T[] {
  return itens.sort((a, b) => Number(b.daEmpresa ?? false) - Number(a.daEmpresa ?? false) || Number(b.doCatalogo) - Number(a.doCatalogo) || a.numero - b.numero);
}

/** Resume os eventos em linhas, da mais nova para a mais antiga. */
export function montarLinhaDoTempo(eventos: readonly EventoDoPncp[], empresa: ContextoDaEmpresa): LinhaDoTempo[] {
  const linhas: LinhaDoTempo[] = [];
  const resultados = new Map<string, Extract<LinhaDoTempo, { tipo: "resultado" }>>();
  const semVencedor = new Map<string, Extract<LinhaDoTempo, { tipo: "sem_vencedor" }>>();
  const cnpj = empresa.cnpj?.replace(/\W/g, "") || null;

  for (const e of eventos) {
    const d = e.detalhes;
    const base = { chave: `e${e.id}`, quando: e.ocorridoEm, inicial: e.inicial };
    if (e.tipo === "data_disputa") {
      linhas.push({ ...base, tipo: "data", de: texto(d.de), para: texto(d.para) });
    } else if (e.tipo === "situacao") {
      linhas.push({ ...base, tipo: "situacao", de: nomeDaSituacao(d.de), para: nomeDaSituacao(d.para), paraId: numero(d.para) });
    } else if (e.tipo === "arquivo" || e.tipo === "arquivo_removido") {
      linhas.push({
        ...base,
        tipo: "arquivo",
        documento: texto(d.tipo),
        titulo: tituloDoArquivo(d.titulo),
        url: e.tipo === "arquivo" ? texto(d.url) : null,
        retificado: d.retificado === true,
        removido: e.tipo === "arquivo_removido",
        justificativa: texto(d.justificativa),
      });
    } else if (e.tipo === "resultado_corrigido") {
      linhas.push({
        ...base,
        tipo: "corrigido",
        item: e.item,
        descricao: texto(d.descricao),
        excluido: d.acao === "excluido",
        justificativa: texto(d.justificativa),
        doCatalogo: e.item !== null && empresa.itensDoCatalogo.has(e.item),
      });
    } else if (e.item !== null) {
      // Resultado e item sem vencedor: uma linha por dia (e separando o que já estava no PNCP).
      const grupo = `${diaDoEvento(e.ocorridoEm)}:${e.inicial ? "i" : "n"}`;
      const doCatalogo = empresa.itensDoCatalogo.has(e.item);
      if (e.tipo === "resultado") {
        let linha = resultados.get(grupo);
        if (!linha) {
          linha = { ...base, chave: `r${grupo}`, tipo: "resultado", itens: [], doCatalogo: 0, daEmpresa: 0 };
          resultados.set(grupo, linha);
          linhas.push(linha);
        }
        if (e.ocorridoEm > linha.quando) linha.quando = e.ocorridoEm;
        const cancelado = d.cancelado === true;
        linha.itens.push({
          numero: e.item,
          descricao: texto(d.descricao),
          fornecedor: texto(d.fornecedor),
          quantidade: numero(d.quantidade),
          valorUnitario: numero(d.valor_unitario),
          valorTotal: numero(d.valor_total),
          cancelado,
          motivoDoCancelamento: texto(d.motivo_cancelamento),
          doCatalogo,
          daEmpresa: !cancelado && cnpj !== null && texto(d.cnpj) === cnpj,
        });
      } else {
        let linha = semVencedor.get(grupo);
        if (!linha) {
          linha = { ...base, chave: `s${grupo}`, tipo: "sem_vencedor", itens: [], doCatalogo: 0 };
          semVencedor.set(grupo, linha);
          linhas.push(linha);
        }
        if (e.ocorridoEm > linha.quando) linha.quando = e.ocorridoEm;
        linha.itens.push({ numero: e.item, descricao: texto(d.descricao), situacao: SITUACAO_DO_ITEM[numero(d.situacao_id) ?? 0] ?? texto(d.situacao) ?? "Sem vencedor", doCatalogo });
      }
    }
  }

  for (const linha of resultados.values()) {
    ordenarItens(linha.itens);
    linha.doCatalogo = new Set(linha.itens.filter((i) => i.doCatalogo).map((i) => i.numero)).size;
    linha.daEmpresa = new Set(linha.itens.filter((i) => i.daEmpresa).map((i) => i.numero)).size;
  }
  for (const linha of semVencedor.values()) {
    ordenarItens(linha.itens);
    linha.doCatalogo = linha.itens.filter((i) => i.doCatalogo).length;
  }
  return linhas.sort((a, b) => (a.quando < b.quando ? 1 : a.quando > b.quando ? -1 : 0));
}

function plural(n: number, um: string, varios: string): string {
  return n === 1 ? `1 ${um}` : `${n} ${varios}`;
}

/** O título de uma linha: "Resultado publicado em 20 itens (3 do seu catálogo)". */
export function tituloDaLinha(linha: LinhaDoTempo): string {
  switch (linha.tipo) {
    case "data":
      return linha.de && linha.para
        ? `Data da disputa mudou: de ${formatarDataHora(linha.de)} para ${formatarDataHora(linha.para)}`
        : linha.para
          ? `Data da disputa: ${formatarDataHora(linha.para)}`
          : "Data da disputa alterada";
    case "situacao":
      return `Situação mudou: de ${linha.de} para ${linha.para}`;
    case "arquivo": {
      const nome = linha.documento && linha.documento !== "Outros Documentos" ? `${linha.documento}: ${linha.titulo}` : linha.titulo;
      return linha.removido ? `Arquivo retirado: ${nome}` : linha.retificado ? `Arquivo substituído: ${nome}` : `Arquivo novo: ${nome}`;
    }
    case "resultado": {
      const itens = new Set(linha.itens.map((i) => i.numero)).size;
      const partes = [linha.daEmpresa > 0 ? `${linha.daEmpresa} com a sua empresa vencedora` : null, linha.doCatalogo > 0 ? `${linha.doCatalogo} do seu catálogo` : null].filter(Boolean);
      return `Resultado publicado em ${plural(itens, "item", "itens")}${partes.length > 0 ? ` (${partes.join(", ")})` : ""}`;
    }
    case "sem_vencedor":
      return `${plural(linha.itens.length, "item ficou", "itens ficaram")} sem vencedor${linha.doCatalogo > 0 ? ` (${linha.doCatalogo} do seu catálogo)` : ""}`;
    case "corrigido":
      return `Resultado ${linha.excluido ? "excluído" : "corrigido"} pelo órgão${linha.item !== null ? ` no item ${linha.item}` : ""}${linha.doCatalogo ? " (do seu catálogo)" : ""}`;
  }
}

/** "Item 5: FORNECEDOR LTDA, R$ 12,00 por unidade (total R$ 1.200,00)". */
export function textoDoItem(item: ItemDoResultado): string {
  const valores = [
    item.valorUnitario !== null ? `${formatarMoeda(item.valorUnitario)} por unidade` : null,
    item.quantidade !== null ? `${formatarNumero(item.quantidade)} un.` : null,
    item.valorTotal !== null ? `total ${formatarMoeda(item.valorTotal)}` : null,
  ].filter(Boolean);
  return `${item.fornecedor ?? "Vencedor não informado"}${valores.length > 0 ? ` · ${valores.join(" · ")}` : ""}`;
}

// ---------------------------------------------------------------------------
// Alerta de evento (sino)
// ---------------------------------------------------------------------------

export type MotivoDoPncp = "pncp_data" | "pncp_situacao" | "pncp_arquivo" | "pncp_resultado" | "pncp_resultado_corrigido" | "pncp_item" | "pncp_venceu";

export const TEXTO_DO_MOTIVO_DO_PNCP: Record<MotivoDoPncp, string> = {
  pncp_data: "a data da disputa mudou no PNCP",
  pncp_situacao: "a situação da licitação mudou no PNCP",
  pncp_arquivo: "arquivo publicado no PNCP depois que você aprovou",
  pncp_resultado: "resultado em item do seu catálogo",
  pncp_resultado_corrigido: "o órgão corrigiu um resultado",
  pncp_item: "item do seu catálogo ficou sem vencedor",
  pncp_venceu: "sua empresa aparece como vencedora",
};

/** O texto do alerta no sino, a partir do evento que o gerou. */
export function textoDoAlertaDeEvento(tipo: string | null, detalhesBrutos: unknown, item: string | null, quantidade: number, motivos: readonly string[]): string {
  const d = lerDetalhes(detalhesBrutos);
  const venceu = motivos.includes("pncp_venceu");
  switch (tipo) {
    case "data_disputa":
      return texto(d.de) && texto(d.para)
        ? `A data da disputa mudou no PNCP: de ${formatarDataHora(texto(d.de))} para ${formatarDataHora(texto(d.para))}.`
        : `A data da disputa mudou no PNCP${texto(d.para) ? `: ${formatarDataHora(texto(d.para))}` : ""}.`;
    case "situacao":
      return `A situação no PNCP mudou de ${nomeDaSituacao(d.de)} para ${nomeDaSituacao(d.para)}.`;
    case "arquivo": {
      const documento = texto(d.tipo);
      return `${d.retificado === true ? "Arquivo substituído" : "Arquivo novo"} no PNCP: ${documento && documento !== "Outros Documentos" ? `${documento}: ` : ""}${tituloDoArquivo(d.titulo)}.`;
    }
    case "resultado":
    case "resultado_corrigido":
    case "item_situacao": {
      if (quantidade > 1) {
        return `Resultado publicado no PNCP em ${quantidade} itens que interessam à sua empresa${venceu ? ", com a sua empresa entre os vencedores" : ""}. Veja os vencedores e os valores na linha do tempo.`;
      }
      const rotulo = item ? `item ${item}` : "um item";
      if (tipo === "resultado_corrigido") return `O órgão ${d.acao === "excluido" ? "excluiu" : "corrigiu"} o resultado do ${rotulo}${texto(d.justificativa) ? `: ${texto(d.justificativa)}` : "."}`;
      if (tipo === "item_situacao") return `O ${rotulo} ficou sem vencedor no PNCP (${(SITUACAO_DO_ITEM[numero(d.situacao_id) ?? 0] ?? texto(d.situacao) ?? "sem vencedor").toLocaleLowerCase("pt-BR")}).`;
      const valor = numero(d.valor_unitario);
      return venceu
        ? `Sua empresa aparece como vencedora do ${rotulo} no PNCP${valor !== null ? `, a ${formatarMoeda(valor)} por unidade` : ""}.`
        : `Resultado do ${rotulo} no PNCP: ${texto(d.fornecedor) ?? "vencedor não informado"}${valor !== null ? `, ${formatarMoeda(valor)} por unidade` : ""}.`;
    }
    default:
      return "Novidade da licitação no PNCP.";
  }
}

// ---------------------------------------------------------------------------
// Última conferência
// ---------------------------------------------------------------------------

export type Acompanhamento = { conferidoEm: string | null; tentadoEm: string | null; erro: string | null; primeiraEm: string | null };

/**
 * A frase que fica sempre visível: quando o PNCP foi conferido pela última vez. Nunca diz "sem
 * novidades": diz a hora, e a pessoa julga.
 */
export function textoDaConferencia(a: Acompanhamento | null, eventos: number, hora: (instante: string) => string): { texto: string; tom: "ok" | "aviso" } {
  if (!a || (!a.conferidoEm && !a.tentadoEm)) {
    return { texto: "O PNCP ainda não foi conferido para esta licitação. A conferência roda a cada 2 horas, junto com a coleta.", tom: "aviso" };
  }
  const falhou = a.erro !== null && a.tentadoEm !== null && (a.conferidoEm === null || a.tentadoEm > a.conferidoEm);
  if (falhou) {
    return {
      texto: `A última tentativa de conferir o PNCP falhou (${hora(a.tentadoEm!)}). ${a.conferidoEm ? `A última que deu certo foi em ${hora(a.conferidoEm)}.` : "Ainda não houve conferência que deu certo."}`,
      tom: "aviso",
    };
  }
  const base = `PNCP conferido pela última vez em ${hora(a.conferidoEm!)}.`;
  return { texto: eventos === 0 ? `${base} Até essa conferência, nenhum evento registrado.` : base, tom: "ok" };
}
