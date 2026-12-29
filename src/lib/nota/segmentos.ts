// A regra de produtos de cada segmento (coluna segmentos.regra_nota) usada pelo coletor e pela
// triagem: lê as regras e diz a que segmentos os itens e o objeto de uma licitação pertencem.
// Desde 29/12/2026 não há nota nem linha de corte no site: da regra valem os nomes de produto
// (com o que confirma e o que exclui) e os termos fortes do objeto.

import { lerConfiguracaoDaNota, termosDeDescoberta, type ConfiguracaoDaNota } from "./configuracao";
import { avaliarItem, itemConta, type ItemParaNota } from "./nota";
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
  /** Segmentos cujo termo forte aparece no objeto de uma licitação com item de material. */
  peloObjeto: string[];
};

/** O objeto da licitação cita um termo forte do segmento ("urologia", "litotripsia")? */
export function objetoCitaOSegmento(config: ConfiguracaoDaNota, objeto: string | null): boolean {
  return termosPresentes(normalizarParaNota(objeto ?? ""), config.objetoForte).length > 0;
}

/**
 * Classificação do coletor, sem nota nem linha de corte (decisão de 29/12/2026): o item entra
 * no segmento quando é de um nome de produto da regra (nome-padrão confirmado ou termo
 * comercial), e a licitação inteira entra quando o objeto cita um termo forte do segmento
 * (ex.: "OPME para urologia" com itens de nome desconhecido). Item de serviço não conta, e
 * licitação só de serviço não entra pelo objeto.
 */
export function classificarPelasRegras(
  regras: RegraDeSegmento[],
  objeto: string | null,
  itens: ItemParaNota[],
): ClassificacaoPelasRegras {
  const porItem = new Map<number, string[]>();
  const peloObjeto: string[] = [];
  const temMaterial = itens.some((item) => item.servico !== true);
  for (const { segmentoId, config } of regras) {
    for (const item of itens) {
      if (item.servico === true || !itemConta(config, avaliarItem(config, item.descricao))) continue;
      const lista = porItem.get(item.numero);
      if (lista) lista.push(segmentoId);
      else porItem.set(item.numero, [segmentoId]);
    }
    if (temMaterial && objetoCitaOSegmento(config, objeto)) peloObjeto.push(segmentoId);
  }
  return { porItem, peloObjeto };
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
