// A regra da nota de cada segmento (coluna segmentos.regra_nota) usada pelo coletor e pela
// triagem: lê as regras, diz a que segmentos os itens de uma licitação pertencem e junta os
// termos que o coletor procura no texto do edital.

import { lerConfiguracaoDaNota, termosDeDescoberta, type ConfiguracaoDaNota } from "./configuracao";
import { avaliarItem, calcularNota, itemConta, type ItemParaNota } from "./nota";
import { normalizarParaNota, termosPresentes } from "./texto";

export type RegraDeSegmento = { segmentoId: string; config: ConfiguracaoDaNota };

/**
 * As regras válidas entre os segmentos dados. Regra com erro não derruba a rodada: o segmento
 * fica sem nota (vale só a palavra-chave) e o problema é avisado.
 */
export function lerRegras(
  segmentos: { id: string; nome?: string; regra_nota?: unknown }[],
  avisar?: (mensagem: string) => void,
): RegraDeSegmento[] {
  const regras: RegraDeSegmento[] = [];
  for (const segmento of segmentos) {
    if (segmento.regra_nota === null || segmento.regra_nota === undefined) continue;
    try {
      regras.push({ segmentoId: segmento.id, config: lerConfiguracaoDaNota(segmento.regra_nota) });
    } catch (erro) {
      avisar?.(`Regra da nota do segmento ${segmento.nome ?? segmento.id} ignorada: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  }
  return regras;
}

export type ClassificacaoPelasRegras = {
  /** Segmentos a que cada item pertence pela regra (número do item → ids). */
  porItem: Map<number, string[]>;
  /** Segmentos em que a licitação fica em "revisar" ou acima só com o objeto e os itens. */
  pelaNota: string[];
};

/**
 * Classificação do coletor: o item entra no segmento quando soma pontos na regra (nome-padrão
 * confirmado ou termo comercial), e a licitação inteira entra quando o objeto e os itens já a
 * colocam em "revisar" (ex.: "OPME para urologia" com itens de nome desconhecido).
 */
export function classificarPelasRegras(
  regras: RegraDeSegmento[],
  objeto: string | null,
  itens: ItemParaNota[],
): ClassificacaoPelasRegras {
  const porItem = new Map<number, string[]>();
  const pelaNota: string[] = [];
  for (const { segmentoId, config } of regras) {
    for (const item of itens) {
      if (item.servico === true || !itemConta(config, avaliarItem(config, item.descricao))) continue;
      const lista = porItem.get(item.numero);
      if (lista) lista.push(segmentoId);
      else porItem.set(item.numero, [segmentoId]);
    }
    if (itens.length > 0 && calcularNota(config, { objeto, itens }).faixa !== "descartar") pelaNota.push(segmentoId);
  }
  return { porItem, pelaNota };
}

/** O que buscar no PNCP por causa das regras (além das palavras-chave dos segmentos). */
export function termosDeBuscaDasRegras(regras: RegraDeSegmento[]): string[] {
  return [...new Set(regras.flatMap(({ config }) => termosDeDescoberta(config).map((termo) => termo.toLowerCase())))];
}

/** Todos os termos "edital_confirma" das regras, sem repetição, em ordem: o que o coletor procura no edital. */
export function termosDoEditalDasRegras(regras: RegraDeSegmento[]): string[] {
  return [...new Set(regras.flatMap(({ config }) => config.editalConfirma))].sort();
}

/** Os termos presentes no texto do edital (o texto inteiro não é guardado). */
export function acharTermosNoEdital(textos: string[], termos: string[]): string[] {
  if (termos.length === 0) return [];
  const achados = new Set<string>();
  for (const texto of textos) for (const termo of termosPresentes(normalizarParaNota(texto), termos)) achados.add(termo);
  return termos.filter((termo) => achados.has(termo));
}
