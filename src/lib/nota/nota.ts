// Nota de uma licitação para um segmento, em três camadas, sem IA:
//   1. objeto da compra;
//   2. nomes-padrão dos itens (PDM do CATMAT), com confirmação e exclusão pelo descritivo;
//   3. termos comerciais no texto do edital.
// Além do nome-padrão, o item de texto livre (órgãos estaduais e municipais) conta quando cita
// um termo comercial do produto ("duplo j"). Licitação só de serviço não recebe nota, e item
// exclusivo ME/EPP rebaixa sem nunca tirar a licitação da lista.
// Função pura: recebe a configuração (config/busca_<segmento>.json) e os dados públicos da
// licitação, e devolve a nota com a explicação de onde veio cada ponto.

import type { ConfiguracaoDaNota, RegraDoPdm } from "./configuracao";
import { contemInicioDePalavra, normalizarParaNota, semPrefixoDeLote, termosPresentes } from "./texto";

export type ItemParaNota = {
  numero: number;
  descricao: string;
  /** O nome do benefício do item no PNCP (ex.: "Participação exclusiva para ME/EPP"). */
  beneficio?: string | null;
  /** O mesmo dado quando só se guardou o sim/não (como no banco do site). */
  exclusivoMeEpp?: boolean;
  /** O PNCP marca o item como serviço (materialOuServico = "S"). Item de serviço não soma. */
  servico?: boolean;
};

export type LicitacaoParaNota = {
  objeto: string | null;
  itens: ItemParaNota[];
  /** Texto do edital e do termo de referência. null = ainda não lido (a camada 3 não soma). */
  textoDoEdital?: string | null;
  /**
   * Os termos que o coletor já achou no edital (o site não guarda o texto inteiro). Só contam
   * os que estão em "edital_confirma". null = edital ainda não lido. Usado quando não há texto.
   */
  termosDoEdital?: string[] | null;
  /**
   * Quantos itens de material a licitação inteira tem, quando `itens` já veio sem alguns (a
   * triagem tira o que a empresa excluiu). É o total usado no piso pela maioria dos itens;
   * sem o campo, vale a contagem de `itens`.
   */
  itensDeMaterial?: number;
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
  /**
   * Piso pela maioria dos itens: itens de material confirmados no segmento (de nome com o
   * peso mínimo da regra), sobre o total de itens de material. `pontos` é quanto a nota subiu para chegar à linha de "revisar".
   */
  maioria: { itens: number; total: number; pontos: number };
  /** Números dos itens que somaram pontos (os que contam como "do segmento"). */
  itensQueContam: number[];
  /** Todos os itens são serviço: a licitação não recebe nota (fica em 0). */
  soServico: boolean;
};

/** Um item diante da regra do segmento: o nome-padrão a que pertence e a situação. */
export type ItemNaRegra = {
  regra: RegraDoPdm;
  situacao: SituacaoDoPdm;
  termos: string[];
  /** Achado por um termo comercial no texto livre, e não pelo nome-padrão no começo. */
  porTermoComercial: boolean;
  /** A descrição é só o nome-padrão, sem descritivo (itens do Compras.gov.br). */
  soONome: boolean;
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
  const confirmam = termosPresentes(descritivo, [...regra.confirma, ...regra.comerciais]);
  return confirmam.length > 0 ? { situacao: "confirmado", termos: confirmam } : { situacao: "sem_confirmacao", termos: [] };
}

/** Item de texto livre: o nome-padrão de maior peso que tem um termo comercial na descrição. */
function peloTermoComercial(descricao: string, pdms: RegraDoPdm[]): ItemNaRegra | null {
  let melhor: { regra: RegraDoPdm; termos: string[] } | null = null;
  for (const regra of pdms) {
    if (regra.comerciais.length === 0 || (melhor && regra.peso <= melhor.regra.peso)) continue;
    const termos = termosPresentes(descricao, regra.comerciais);
    if (termos.length > 0) melhor = { regra, termos };
  }
  if (!melhor) return null;
  const excluem = termosPresentes(descricao, melhor.regra.exclui);
  return excluem.length > 0
    ? { regra: melhor.regra, situacao: "excluido", termos: excluem, porTermoComercial: true, soONome: false }
    : { regra: melhor.regra, situacao: "confirmado", termos: melhor.termos, porTermoComercial: true, soONome: false };
}

/**
 * A que nome-padrão da regra o item pertence, e em que situação. Primeiro pelo nome-padrão no
 * começo da descrição (itens do Compras.gov.br); se não houver, ou se o descritivo não
 * confirmar, por um termo comercial em qualquer ponto ("CATETER URETERAL DUPLO J 6FR").
 */
export function avaliarItem(config: ConfiguracaoDaNota, descricao: string): ItemNaRegra | null {
  const texto = semPrefixoDeLote(normalizarParaNota(descricao));
  const achado = pdmDoItem(texto, config.pdms);
  const peloNome: ItemNaRegra | null = achado
    ? {
        regra: achado.regra,
        ...situacaoDoItem(achado.regra, achado.descritivo),
        porTermoComercial: false,
        soONome: !/[a-z0-9]/.test(achado.descritivo),
      }
    : null;
  if (peloNome && peloNome.situacao !== "sem_confirmacao") return peloNome;
  const comercial = peloTermoComercial(texto, config.pdms);
  return comercial && (comercial.situacao === "confirmado" || !peloNome) ? comercial : peloNome;
}

/** O item soma pontos na nota? (confirmado, ou só o nome quando a regra aceita.) */
export function itemConta(config: ConfiguracaoDaNota, item: ItemNaRegra | null): boolean {
  if (!item) return false;
  return item.situacao === "confirmado" || (item.situacao === "sem_descritivo" && config.pontuacao.pdm_sem_descritivo > 0);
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
  let materiais = 0;
  let itensConfirmados = 0;
  // Só serviço (consulta médica, manutenção): não é venda de material, não recebe nota.
  const soServico = licitacao.itens.length > 0 && licitacao.itens.every((item) => item.servico === true);
  for (const item of licitacao.itens) {
    if (item.servico === true) continue;
    materiais++;
    const achado = avaliarItem(config, item.descricao);
    if (!achado) continue;
    const { situacao, termos } = achado;
    if (situacao === "confirmado" && achado.regra.peso >= (p.maioria_peso_minimo ?? 0)) itensConfirmados++;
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
    if (itemConta(config, achado)) itensQueSomam.push(item);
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
  const comTexto = typeof licitacao.textoDoEdital === "string" && licitacao.textoDoEdital.trim() !== "";
  const jaAchados = licitacao.termosDoEdital ? new Set(licitacao.termosDoEdital.map(normalizarParaNota)) : null;
  const lido = comTexto || jaAchados !== null;
  const termosDoEdital = comTexto
    ? termosPresentes(normalizarParaNota(licitacao.textoDoEdital!), config.editalConfirma)
    : jaAchados
      ? config.editalConfirma.filter((termo) => jaAchados.has(termo))
      : [];
  const pontosDoEdital = Math.min(termosDoEdital.length, p.edital_maximo_de_termos) * p.edital_por_termo;

  // Rebaixamentos.
  // "Item principal exclusivo ME/EPP": mais da metade dos itens que somaram é exclusiva.
  const exclusivosItens = itensQueSomam.filter(
    (item) =>
      item.exclusivoMeEpp === true ||
      contemInicioDePalavra(normalizarParaNota(item.beneficio ?? ""), config.beneficioQueRebaixa),
  ).length;
  const rebaixaPorExclusivo = !opcoes.empresaMeEpp && itensQueSomam.length > 0 && exclusivosItens * 2 > itensQueSomam.length;
  // "Exclusão dominante": há mais itens excluídos (biliar, vascular...) do que confirmados.
  const pontosDaExclusao = excluidos > 0 && excluidos > confirmados ? p.exclusao_dominante : 0;

  const semRebaixar =
    pontosDoObjeto + pdms.reduce((soma, pdm) => soma + pdm.pontos, 0) + bonusDeVariedade + pontosDoEdital + pontosDaExclusao;
  // O exclusivo ME/EPP rebaixa, mas nunca tira da lista (a empresa pode repassar a um parceiro):
  // quem estaria em "revisar" ou acima fica, no mínimo, na linha de "revisar".
  const piso = semRebaixar >= config.faixas.revisar ? config.faixas.revisar : -Infinity;
  const pontosDosExclusivos = rebaixaPorExclusivo
    ? Math.min(0, Math.max(semRebaixar + config.pesoDoRebaixamento, piso) - semRebaixar)
    : 0;
  const antesDaMaioria = soServico ? 0 : semRebaixar + pontosDosExclusivos;
  // Licitação pequena e quase toda do segmento (um pregão só de kit de nefrostomia): poucos
  // itens somam poucos pontos, mas o pregão é do segmento. Fica, no mínimo, em "revisar".
  // Só contam os itens confirmados (o que veio só com o nome não dá essa certeza) e de nome
  // característico do segmento (peso mínimo da regra): fio-guia sozinho também é pregão vascular.
  const itensDeMaterial = Math.max(materiais, licitacao.itensDeMaterial ?? 0);
  const fracao = p.maioria_dos_itens ?? 0;
  const temMaioria = !soServico && fracao > 0 && itensConfirmados > 0 && itensConfirmados >= itensDeMaterial * fracao;
  const pontosDaMaioria = temMaioria ? Math.max(0, config.faixas.revisar - antesDaMaioria) : 0;
  const nota = antesDaMaioria + pontosDaMaioria;

  return {
    nota: Math.round(nota * 10) / 10,
    faixa: faixaDaNota(nota, config.faixas),
    itensQueContam: itensQueSomam.map((item) => item.numero),
    soServico,
    objeto: { fortes, medios, pontos: pontosDoObjeto },
    pdms,
    pdmsQueContam,
    bonusDeVariedade,
    edital: { lido, termos: termosDoEdital, pontos: pontosDoEdital },
    exclusivos: { itens: exclusivosItens, total: itensQueSomam.length, pontos: pontosDosExclusivos },
    exclusao: { excluidos, confirmados, pontos: pontosDaExclusao },
    maioria: { itens: itensConfirmados, total: itensDeMaterial, pontos: Math.round(pontosDaMaioria * 10) / 10 },
  };
}
