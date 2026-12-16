// Conferências da proposta preparada no site (etapa 13.1). Biblioteca pura, usada pela tela:
// diz o que impede a proposta de ficar pronta ("erro") e o que só merece atenção ("aviso").
// O banco repete os erros ao marcar como pronta (função proposta_marcar).

import { extrairLote } from "../triagem/lote";
import { LIMITE_DE_TEXTO_NO_PORTAL } from "./declaracoes";

export type OrigemDoItem = "triagem" | "manual" | "grupo" | "planilha";

export type ItemDaProposta = {
  numero: number;
  /** O que o edital dizia quando o item entrou na proposta. */
  descricao: string;
  quantidade: number | null;
  unidade: string | null;
  valorEstimado: number | null;
  exclusivoMeEpp: boolean;
  origem: OrigemDoItem;
  nivel: "compativel" | "verificar" | null;
  produtoId: string | null;
  /** O que o catálogo dizia quando o produto foi escolhido. */
  catalogoPreco: number | null;
  catalogoLanceMinimo: number | null;
  entra: boolean;
  marcaFabricante: string | null;
  modelo: string | null;
  quantidadeOfertada: number | null;
  valorUnitario: number | null;
  valorFinalMinimo: number | null;
};

/** O item como está hoje no edital guardado. */
export type ItemDoEdital = { descricao: string; quantidade: number | null; valorEstimado: number | null };
/** O produto como está hoje no catálogo. */
export type ProdutoDoCatalogo = { precoProposta: number; lanceMinimo: number };

export type ContextoDaProposta = {
  empresaMeEpp: boolean;
  /** Itens da proposta como estão hoje no edital, por número. null: os itens não estão mais guardados. */
  edital: ReadonlyMap<number, ItemDoEdital> | null;
  /** Produtos usados na proposta como estão hoje no catálogo, por id. */
  produtos: ReadonlyMap<string, ProdutoDoCatalogo>;
  /** Lote de cada item do edital que traz o lote na descrição (número do item → lote). */
  lotes: ReadonlyMap<number, string>;
};

export type TipoDeConferencia =
  | "sem_quantidade"
  | "sem_valor"
  | "sem_marca"
  | "sem_modelo"
  | "marca_longa"
  | "modelo_longo"
  | "piso_acima_do_valor"
  | "sem_piso"
  | "acima_do_estimado"
  | "piso_acima_do_estimado"
  | "quantidade_diferente"
  | "a_verificar"
  | "exclusivo_me_epp"
  | "sem_produto"
  | "edital_mudou"
  | "fora_do_edital"
  | "catalogo_mudou";

export type Conferencia = { tipo: TipoDeConferencia; gravidade: "erro" | "aviso"; texto: string };

const reais = (valor: number) =>
  `R$ ${valor.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
const numero = (valor: number) => valor.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
const erro = (tipo: TipoDeConferencia, texto: string): Conferencia => ({ tipo, gravidade: "erro", texto });
const aviso = (tipo: TipoDeConferencia, texto: string): Conferencia => ({ tipo, gravidade: "aviso", texto });
const vazio = (texto: string | null) => texto === null || texto.trim() === "";
const tamanho = (texto: string | null) => (texto === null ? 0 : texto.trim().length);

/** Quantidade × valor unitário (0 enquanto faltar um dos dois). */
export function totalDoItem(item: Pick<ItemDaProposta, "quantidadeOfertada" | "valorUnitario">): number {
  return (item.quantidadeOfertada ?? 0) * (item.valorUnitario ?? 0);
}

/** O que conferir num item. Os erros só valem para o item que entra na proposta. */
export function conferirItem(item: ItemDaProposta, contexto: ContextoDaProposta): Conferencia[] {
  const achados: Conferencia[] = [];

  if (item.entra) {
    if (item.quantidadeOfertada === null || item.quantidadeOfertada <= 0) {
      achados.push(erro("sem_quantidade", "Informe a quantidade ofertada."));
    }
    if (item.valorUnitario === null || item.valorUnitario <= 0) achados.push(erro("sem_valor", "Informe o valor unitário."));
    if (vazio(item.marcaFabricante)) {
      achados.push(erro("sem_marca", item.produtoId ? "Informe a marca/fabricante (o catálogo está sem)." : "Informe a marca/fabricante."));
    }
    if (vazio(item.modelo)) achados.push(erro("sem_modelo", "Informe o modelo/versão."));
    const marca = tamanho(item.marcaFabricante);
    if (marca > LIMITE_DE_TEXTO_NO_PORTAL) {
      achados.push(aviso("marca_longa", `Marca/fabricante com ${marca} caracteres: no Compras.gov.br cabem ${LIMITE_DE_TEXTO_NO_PORTAL}.`));
    }
    const modelo = tamanho(item.modelo);
    if (modelo > LIMITE_DE_TEXTO_NO_PORTAL) {
      achados.push(aviso("modelo_longo", `Modelo/versão com ${modelo} caracteres: no Compras.gov.br cabem ${LIMITE_DE_TEXTO_NO_PORTAL}.`));
    }
    if (item.valorFinalMinimo !== null && item.valorUnitario !== null && item.valorFinalMinimo > item.valorUnitario) {
      achados.push(erro("piso_acima_do_valor", "O valor final mínimo está acima do valor unitário."));
    }
    if (item.valorFinalMinimo === null) {
      achados.push(aviso("sem_piso", "Sem valor final mínimo: o item fica sem piso para a disputa."));
    }
    const estimado = item.valorEstimado !== null && item.valorEstimado > 0 ? item.valorEstimado : null;
    // No item que só completa o grupo o valor alto é de propósito: não avisa do estimado.
    if (estimado !== null && item.origem !== "grupo") {
      if (item.valorFinalMinimo !== null && item.valorFinalMinimo > estimado) {
        achados.push(aviso("piso_acima_do_estimado", `Mesmo o valor final mínimo fica acima do estimado (${reais(estimado)}).`));
      } else if (item.valorUnitario !== null && item.valorUnitario > estimado) {
        achados.push(aviso("acima_do_estimado", `Valor unitário acima do estimado (${reais(estimado)}).`));
      }
    }
    if (
      item.quantidadeOfertada !== null &&
      item.quantidade !== null &&
      item.quantidade > 0 &&
      item.quantidadeOfertada !== item.quantidade
    ) {
      achados.push(aviso("quantidade_diferente", `Quantidade diferente da pedida no edital (${numero(item.quantidade)}).`));
    }
    if (item.produtoId === null && item.origem !== "grupo") {
      achados.push(aviso("sem_produto", "Sem produto do catálogo: os dados foram preenchidos à mão."));
    }
  }

  // O que explica por que o item veio desmarcado vale mesmo com ele fora.
  if (item.nivel === "verificar") {
    achados.push(aviso("a_verificar", "A triagem não confirmou a medida deste item: confira no edital."));
  }
  if (item.exclusivoMeEpp && !contexto.empresaMeEpp) {
    achados.push(aviso("exclusivo_me_epp", "Item exclusivo para ME/EPP: sua empresa não pode disputar."));
  }

  if (contexto.edital) {
    const atual = contexto.edital.get(item.numero);
    if (!atual) {
      achados.push(aviso("fora_do_edital", "Este item não está mais no edital."));
    } else {
      const mudou: string[] = [];
      if (atual.descricao.trim() !== item.descricao.trim()) mudou.push("a descrição");
      if ((atual.quantidade ?? null) !== (item.quantidade ?? null)) {
        mudou.push(`a quantidade (agora ${atual.quantidade === null ? "não informada" : numero(atual.quantidade)})`);
      }
      if ((atual.valorEstimado ?? null) !== (item.valorEstimado ?? null)) {
        mudou.push(`o valor estimado (agora ${atual.valorEstimado === null ? "não informado" : reais(atual.valorEstimado)})`);
      }
      if (mudou.length > 0) {
        achados.push(aviso("edital_mudou", `O edital mudou depois que o item entrou na proposta: ${mudou.join(", ")}.`));
      }
    }
  }

  const produto = item.produtoId ? contexto.produtos.get(item.produtoId) : undefined;
  if (
    produto &&
    item.catalogoPreco !== null &&
    item.catalogoLanceMinimo !== null &&
    (produto.precoProposta !== item.catalogoPreco || produto.lanceMinimo !== item.catalogoLanceMinimo)
  ) {
    achados.push(
      aviso(
        "catalogo_mudou",
        `O catálogo mudou depois: preço ${reais(produto.precoProposta)}, lance mínimo ${reais(produto.lanceMinimo)}.`,
      ),
    );
  }

  return achados;
}

export type GrupoIncompleto = {
  lote: string;
  /** Itens do lote que não estão na proposta. */
  faltam: number[];
  /** Itens do lote que estão na proposta, mas desmarcados. */
  desmarcados: number[];
};

export type ConferenciaDaProposta = {
  porItem: Map<number, Conferencia[]>;
  /** Lotes em que a proposta entra com só uma parte dos itens. */
  grupos: GrupoIncompleto[];
  itensQueEntram: number;
  /** Itens que entram e têm pelo menos um erro. */
  itensComErro: number[];
  avisos: number;
  valorTotal: number;
  /** O total se todos os itens fossem ao valor final mínimo (itens sem piso contam pelo valor unitário). */
  valorMinimo: number;
  /** null quando pode; senão, o motivo. */
  impedimento: string | null;
};

/** A proposta inteira: as conferências de cada item, os grupos incompletos e os totais. */
export function conferirProposta(itens: ItemDaProposta[], contexto: ContextoDaProposta): ConferenciaDaProposta {
  const porItem = new Map<number, Conferencia[]>();
  const itensComErro: number[] = [];
  let avisos = 0;
  let itensQueEntram = 0;
  let valorTotal = 0;
  let valorMinimo = 0;
  for (const item of itens) {
    const achados = conferirItem(item, contexto);
    porItem.set(item.numero, achados);
    avisos += achados.filter((a) => a.gravidade === "aviso").length;
    if (!item.entra) continue;
    itensQueEntram++;
    valorTotal += totalDoItem(item);
    valorMinimo += (item.quantidadeOfertada ?? 0) * (item.valorFinalMinimo ?? item.valorUnitario ?? 0);
    if (achados.some((a) => a.gravidade === "erro")) itensComErro.push(item.numero);
  }
  itensComErro.sort((a, b) => a - b);

  // Grupo incompleto: o portal exige o grupo inteiro. O lote vem da descrição (quando vem).
  const daProposta = new Map(itens.map((item) => [item.numero, item]));
  const loteDe = (item: ItemDaProposta) => contexto.lotes.get(item.numero) ?? extrairLote(item.descricao);
  const lotesComItem = new Set<string>();
  for (const item of itens) {
    const lote = item.entra ? loteDe(item) : null;
    if (lote) lotesComItem.add(lote);
  }
  const grupos: GrupoIncompleto[] = [];
  for (const lote of lotesComItem) {
    const doLote = new Set<number>();
    for (const [n, l] of contexto.lotes) if (l === lote) doLote.add(n);
    for (const item of itens) if (loteDe(item) === lote) doLote.add(item.numero);
    const faltam: number[] = [];
    const desmarcados: number[] = [];
    for (const n of doLote) {
      const item = daProposta.get(n);
      if (!item) faltam.push(n);
      else if (!item.entra) desmarcados.push(n);
    }
    if (faltam.length > 0 || desmarcados.length > 0) {
      grupos.push({ lote, faltam: faltam.sort((a, b) => a - b), desmarcados: desmarcados.sort((a, b) => a - b) });
    }
  }
  grupos.sort((a, b) => Number(a.lote) - Number(b.lote) || a.lote.localeCompare(b.lote));

  const impedimento =
    itensQueEntram === 0
      ? "Marque pelo menos um item para entrar na proposta."
      : itensComErro.length > 0
        ? `Faltam dados ${itensComErro.length === 1 ? "no item" : "nos itens"} ${itensComErro.join(", ")}.`
        : null;

  return { porItem, grupos, itensQueEntram, itensComErro, avisos, valorTotal, valorMinimo, impedimento };
}

export type ValorLido = { valor: number | null } | { erro: string };

/**
 * Lê um valor em reais como a pessoa escreve: "1.234,56", "1234,5678", "R$ 500" ou "1234.56".
 * Até 4 casas, como no portal. Ponto é separador de milhar, a não ser no formato de calculadora
 * ("1234.56"). Em branco limpa o campo.
 */
export function lerValorDaProposta(texto: string): ValorLido {
  const limpo = texto.replace(/r\$/i, "").replace(/\s/g, "");
  if (limpo === "") return { valor: null };
  const falha = { erro: "Escreva o valor assim: 1.234,56" };
  let lido: number;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,4})?$/.test(limpo) || /^\d+(,\d{1,4})?$/.test(limpo)) {
    lido = Number(limpo.replace(/\./g, "").replace(",", "."));
  } else if (/^\d+\.\d{1,2}$/.test(limpo) || /^\d+\.\d{4}$/.test(limpo)) {
    lido = Number(limpo);
  } else {
    return falha;
  }
  if (!Number.isFinite(lido) || lido >= 1e10) return falha;
  return { valor: Math.round(lido * 10000) / 10000 };
}

/** Lê uma quantidade ("10", "1.500", "2,5"). Precisa ser maior que zero; em branco limpa. */
export function lerQuantidade(texto: string): ValorLido {
  const limpo = texto.replace(/\s/g, "");
  if (limpo === "") return { valor: null };
  const falha = { erro: "Escreva a quantidade assim: 1.500 ou 2,5" };
  if (!/^\d{1,3}(\.\d{3})+(,\d{1,4})?$/.test(limpo) && !/^\d+(,\d{1,4})?$/.test(limpo)) return falha;
  const lido = Number(limpo.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(lido) || lido <= 0 || lido >= 1e14) return falha;
  return { valor: lido };
}
