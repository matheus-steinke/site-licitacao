// Compara a proposta do site com o que a tela de proposta do portal mostra (lido por
// ler-tela.js). Roda no painel da extensão: nenhum valor que veio do portal sai do navegador
// (ao site vai só o sinal de lib/registro.js: número do item e "gravado", "conferido" ou "mudou").

/**
 * Número escrito à brasileira ("1.234,5000", "R$ 89,99", "120") vira número.
 * @param {string | null | undefined} texto
 * @returns {number | null}
 */
export function lerNumero(texto) {
  const limpo = String(texto ?? "").replace(/R\$/i, "").replace(/\s+/g, "");
  if (!/^[0-9]{1,3}(\.[0-9]{3})*(,[0-9]+)?$|^[0-9]+(,[0-9]+)?$/.test(limpo)) return null;
  const numero = Number(limpo.replace(/\./g, "").replace(",", "."));
  return Number.isFinite(numero) ? numero : null;
}

const mesmoNumero = (a, b) => a !== null && b !== null && Math.abs(a - b) < 0.00005;

/** Maiúsculas e espaços a mais não contam como diferença. */
const arrumar = (texto) => String(texto ?? "").replace(/\s+/g, " ").trim().toLocaleUpperCase("pt-BR");

/**
 * @typedef {import("./ler-tela.js").CartaoLido} CartaoLido
 * @typedef {{ numero: number, quantidade?: number | null, valor_unitario?: number | null, marca_fabricante?: string | null, modelo?: string | null }} ItemDaProposta
 * @typedef {{ campo: "quantidade" | "valor" | "marca" | "modelo", rotulo: string, noPortal: string, igual: boolean }} CampoComparado
 * @typedef {{
 *   numero: number,
 *   situacao: "fora_da_pagina" | "sem_proposta" | "igual" | "diferente" | "valor_confere" | "valor_diferente" | "nao_lido",
 *   aberto: boolean,
 *   meuValor: string | null,
 *   salvoConfere: boolean | null,
 *   campos: CampoComparado[],
 * }} ItemComparado
 *
 * meuValor é o valor que o portal mostra como salvo; salvoConfere diz se ele é igual ao da
 * proposta (null quando a tela não mostra valor salvo). Com o item aberto, "igual" pede os
 * quatro campos iguais e o valor salvo, quando aparece, também igual.
 */

/**
 * @param {ItemDaProposta} item
 * @param {CartaoLido | undefined} cartao
 * @returns {ItemComparado}
 */
export function compararItem(item, cartao) {
  const base = { numero: item.numero, aberto: false, meuValor: null, salvoConfere: null, campos: [] };
  if (!cartao) return { ...base, situacao: "fora_da_pagina" };

  if (cartao.campos) {
    // Item aberto: compara o que está nos campos da tela (pode ainda não estar salvo).
    const marcaDoSite = String(item.marca_fabricante ?? "");
    const modeloDoSite = String(item.modelo ?? "");
    /** @type {CampoComparado[]} */
    const campos = [
      { campo: "quantidade", rotulo: "Quantidade", noPortal: cartao.campos.quantidade, igual: mesmoNumero(lerNumero(cartao.campos.quantidade), item.quantidade ?? null) },
      { campo: "valor", rotulo: "Valor unitário", noPortal: cartao.campos.valor, igual: mesmoNumero(lerNumero(cartao.campos.valor), item.valor_unitario ?? null) },
      { campo: "marca", rotulo: "Marca/fabricante", noPortal: cartao.campos.marca, igual: arrumar(cartao.campos.marca) === arrumar(marcaDoSite) && arrumar(marcaDoSite) !== "" },
      { campo: "modelo", rotulo: "Modelo/versão", noPortal: cartao.campos.modelo, igual: arrumar(cartao.campos.modelo) === arrumar(modeloDoSite) && arrumar(modeloDoSite) !== "" },
    ];
    const salvoConfere = cartao.meuValor ? mesmoNumero(lerNumero(cartao.meuValor), item.valor_unitario ?? null) : null;
    const igual = campos.every((c) => c.igual) && salvoConfere !== false;
    return { numero: item.numero, aberto: true, meuValor: cartao.meuValor, salvoConfere, campos, situacao: igual ? "igual" : "diferente" };
  }

  if (cartao.situacao === "sem_proposta") return { ...base, situacao: "sem_proposta" };
  if (cartao.situacao === "com_proposta" && cartao.meuValor) {
    const confere = mesmoNumero(lerNumero(cartao.meuValor), item.valor_unitario ?? null);
    return { ...base, meuValor: cartao.meuValor, salvoConfere: confere, situacao: confere ? "valor_confere" : "valor_diferente" };
  }
  return { ...base, situacao: "nao_lido" };
}

/**
 * @param {ItemDaProposta[]} itens os itens da proposta do site
 * @param {{ cartoes: CartaoLido[], naoReconhecidos: number, botoes: number }} tela o que ler-tela.js devolveu
 */
export function compararProposta(itens, tela) {
  const porNumero = new Map(tela.cartoes.map((cartao) => [cartao.numero, cartao]));
  const comparados = itens.map((item) => compararItem(item, porNumero.get(item.numero)));
  const daProposta = new Set(itens.map((item) => item.numero));
  /** Itens com proposta no portal (nesta página) que não estão na proposta do site. */
  const soNoPortal = tela.cartoes.filter((cartao) => !daProposta.has(cartao.numero) && (cartao.situacao === "com_proposta" || cartao.aberto)).map((cartao) => cartao.numero);
  const conta = (/** @type {ItemComparado["situacao"][]} */ ...situacoes) => comparados.filter((c) => situacoes.includes(c.situacao)).length;
  return {
    itens: comparados,
    soNoPortal,
    resumo: {
      naPagina: comparados.length - conta("fora_da_pagina"),
      foraDaPagina: conta("fora_da_pagina"),
      conferem: conta("igual", "valor_confere"),
      diferentes: conta("diferente", "valor_diferente"),
      semProposta: conta("sem_proposta"),
      naoLidos: conta("nao_lido"),
    },
    /** A tela tem cartões de item, mas algum não foi reconhecido: comparar com cuidado. */
    naoReconhecidos: tela.naoReconhecidos,
    /** Nenhum cartão de item encontrado na tela. */
    telaVazia: tela.botoes === 0,
  };
}
