// Nota de uma licitação para um segmento, em três camadas, sem IA:
//   1. objeto da compra;
//   2. nomes-padrão dos itens (PDM do CATMAT), com confirmação e exclusão pelo descritivo;
//   3. termos comerciais no texto do edital.
// Função pura: recebe a configuração (config/busca_<segmento>.json) e os dados públicos da
// licitação, e devolve a nota com a explicação de onde veio cada ponto.

import type { ConfiguracaoDaNota, RegraDoPdm } from "./configuracao";
import { contemInicioDePalavra, normalizarParaNota, semPrefixoDeLote, termosPresentes } from "./texto";

export type ItemParaNota = {
  numero: number;
  descricao: string;
  /** O nome do benefício do item no PNCP (ex.: "Participação exclusiva para ME/EPP"). */
  beneficio?: string | null;
};

export type LicitacaoParaNota = {
  objeto: string | null;
  itens: ItemParaNota[];
  /** Texto do edital e do termo de referência. null = ainda não lido (a camada 3 não soma). */
  textoDoEdital?: string | null;
};

export type OpcoesDaNota = {
  /** Empresa ME/EPP não é rebaixada por item exclusivo. Padrão: false. */
  empresaMeEpp?: boolean;
};

/**
 * Situação de um item diante do nome-padrão:
 * - confirmado: o descritivo traz um termo de confirmação (ou o nome não exige confirmação);
 * - sem_descritivo: veio só o nome, não dá para confirmar nem excluir;
 * - sem_confirmacao: tem descritivo, sem termo de confirmação nem de exclusão (não soma);
 * - excluido: o descritivo traz um termo de exclusão (não soma).
 */
export type SituacaoDoPdm = "confirmado" | "sem_descritivo" | "sem_confirmacao" | "excluido";

export type PdmNaNota = {
  nome: string;
  situacao: SituacaoDoPdm;
  pontos: number;
  /** Itens com esse nome, por situação. */
  itens: Record<SituacaoDoPdm, number[]>;
  /** Termos do descritivo que confirmaram ou excluíram. */
  termos: string[];
};

export type Faixa = "alta" | "revisar" | "descartar";

export type NotaDaLicitacao = {
  nota: number;
  faixa: Faixa;
  objeto: { fortes: string[]; medios: string[]; pontos: number };
  pdms: PdmNaNota[];
  /** Quantos nomes-padrão distintos somaram pontos. */
  pdmsQueContam: number;
  bonusDeVariedade: number;
  edital: { lido: boolean; termos: string[]; pontos: number };
  /** Itens que somaram e são exclusivos ME/EPP, sobre o total dos que somaram. */
  exclusivos: { itens: number; total: number; pontos: number };
  exclusao: { excluidos: number; confirmados: number; pontos: number };
};

const ORDEM: SituacaoDoPdm[] = ["confirmado", "sem_descritivo", "sem_confirmacao", "excluido"];

/** O nome-padrão com que a descrição começa, e o resto (o descritivo). */
function pdmDoItem(descricao: string, pdms: RegraDoPdm[]): { regra: RegraDoPdm; descritivo: string } | null {
  for (const regra of pdms) {
    if (!descricao.startsWith(regra.nome)) continue;
    const seguinte = descricao[regra.nome.length];
    if (seguinte !== undefined && /[a-z0-9]/.test(seguinte)) continue;
    return { regra, descritivo: descricao.slice(regra.nome.length).replace(/^[\s,;:.\-–()]+/, "") };
  }
  return null;
}

function situacaoDoItem(regra: RegraDoPdm, descritivo: string): { situacao: SituacaoDoPdm; termos: string[] } {
  const excluem = termosPresentes(descritivo, regra.exclui);
  if (excluem.length > 0) return { situacao: "excluido", termos: excluem };
  if (!regra.confirma) return { situacao: "confirmado", termos: [] };
  if (!/[a-z0-9]/.test(descritivo)) return { situacao: "sem_descritivo", termos: [] };
  const confirmam = termosPresentes(descritivo, regra.confirma);
  return confirmam.length > 0 ? { situacao: "confirmado", termos: confirmam } : { situacao: "sem_confirmacao", termos: [] };
}

export function faixaDaNota(nota: number, faixas: ConfiguracaoDaNota["faixas"]): Faixa {
  if (nota >= faixas.alta) return "alta";
  return nota >= faixas.revisar ? "revisar" : "descartar";
}

export function calcularNota(
  config: ConfiguracaoDaNota,
  licitacao: LicitacaoParaNota,
  opcoes: OpcoesDaNota = {},
): NotaDaLicitacao {
  const p = config.pontuacao;

  // Camada 1: objeto.
  const objeto = normalizarParaNota(licitacao.objeto ?? "");
  const fortes = termosPresentes(objeto, config.objetoForte);
  const medios = termosPresentes(objeto, config.objetoMedio);
  const pontosDoObjeto = (fortes.length > 0 ? p.objeto_forte : 0) + (medios.length > 0 ? p.objeto_medio : 0);

  // Camada 2: nomes-padrão dos itens.
  const porNome = new Map<string, { regra: RegraDoPdm; itens: Record<SituacaoDoPdm, number[]>; termos: Set<string> }>();
  const itensQueSomam: ItemParaNota[] = [];
  for (const item of licitacao.itens) {
    const achado = pdmDoItem(semPrefixoDeLote(normalizarParaNota(item.descricao)), config.pdms);
    if (!achado) continue;
    const { situacao, termos } = situacaoDoItem(achado.regra, achado.descritivo);
    let registro = porNome.get(achado.regra.nome);
    if (!registro) {
      registro = {
        regra: achado.regra,
        itens: { confirmado: [], sem_descritivo: [], sem_confirmacao: [], excluido: [] },
        termos: new Set(),
      };
      porNome.set(achado.regra.nome, registro);
    }
    registro.itens[situacao].push(item.numero);
    if (situacao === "confirmado" || situacao === "excluido") for (const termo of termos) registro.termos.add(termo);
    if (situacao === "confirmado" || (situacao === "sem_descritivo" && p.pdm_sem_descritivo > 0)) itensQueSomam.push(item);
  }

  const pdms: PdmNaNota[] = [];
  let excluidos = 0;
  let confirmados = 0;
  for (const { regra, itens, termos } of porNome.values()) {
    const situacao = ORDEM.find((s) => itens[s].length > 0) ?? "sem_confirmacao";
    const pontos = situacao === "confirmado" ? regra.peso : situacao === "sem_descritivo" ? regra.peso * p.pdm_sem_descritivo : 0;
    pdms.push({ nome: regra.nome, situacao, pontos, itens, termos: [...termos] });
    excluidos += itens.excluido.length;
    confirmados += itens.confirmado.length + itens.sem_descritivo.length;
  }
  pdms.sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome));
  const pdmsQueContam = pdms.filter((pdm) => pdm.pontos > 0).length;
  const bonusDeVariedade = pdmsQueContam >= p.pdms_distintos_minimo ? p.pdms_distintos_bonus : 0;

  // Camada 3: texto do edital.
  const lido = typeof licitacao.textoDoEdital === "string" && licitacao.textoDoEdital.trim() !== "";
  const termosDoEdital = lido ? termosPresentes(normalizarParaNota(licitacao.textoDoEdital!), config.editalConfirma) : [];
  const pontosDoEdital = Math.min(termosDoEdital.length, p.edital_maximo_de_termos) * p.edital_por_termo;

  // Rebaixamentos.
  // "Item principal exclusivo ME/EPP": mais da metade dos itens que somaram é exclusiva.
  const exclusivosItens = itensQueSomam.filter((item) =>
    contemInicioDePalavra(normalizarParaNota(item.beneficio ?? ""), config.beneficioQueRebaixa),
  ).length;
  const rebaixaPorExclusivo = !opcoes.empresaMeEpp && itensQueSomam.length > 0 && exclusivosItens * 2 > itensQueSomam.length;
  const pontosDosExclusivos = rebaixaPorExclusivo ? config.pesoDoRebaixamento : 0;
  // "Exclusão dominante": há mais itens excluídos (biliar, vascular...) do que confirmados.
  const pontosDaExclusao = excluidos > 0 && excluidos > confirmados ? p.exclusao_dominante : 0;

  const nota =
    pontosDoObjeto +
    pdms.reduce((soma, pdm) => soma + pdm.pontos, 0) +
    bonusDeVariedade +
    pontosDoEdital +
    pontosDosExclusivos +
    pontosDaExclusao;

  return {
    nota: Math.round(nota * 10) / 10,
    faixa: faixaDaNota(nota, config.faixas),
    objeto: { fortes, medios, pontos: pontosDoObjeto },
    pdms,
    pdmsQueContam,
    bonusDeVariedade,
    edital: { lido, termos: termosDoEdital, pontos: pontosDoEdital },
    exclusivos: { itens: exclusivosItens, total: itensQueSomam.length, pontos: pontosDosExclusivos },
    exclusao: { excluidos, confirmados, pontos: pontosDaExclusao },
  };
}
