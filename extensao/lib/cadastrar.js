// Decide o que a extensão faz com cada item na tela "Cadastrar proposta" (parte 13.3) e
// confere o resultado. Só contas e comparações: quem lê a tela é lib/ler-tela.js e quem age é
// lib/agir-na-tela.js. Regras aprovadas em 16/12/2026 (docs/PROPOSTA-E-DISPUTA.md):
//
//   - a proposta do site é a oficial: na primeira passada, o que estiver diferente no portal é
//     substituído;
//   - item que a extensão já cadastrou não é regravado sozinho: se alguém mudou no portal
//     depois, ela mostra a diferença e espera;
//   - nunca se salva um item cujos campos na tela não estejam iguais aos da proposta.
import { compararItem, lerNumero } from "./comparar.js";
import { LIMITE_DE_TEXTO_NO_PORTAL } from "./formato.js";

/**
 * @typedef {import("./ler-tela.js").CartaoLido} CartaoLido
 * @typedef {import("./comparar.js").ItemDaProposta} ItemDaProposta
 * @typedef {{ assinatura: string, em: string, substituiu?: string | null }} Registro o que a extensão já cadastrou
 */

const limpo = (texto) => String(texto ?? "").replace(/\s+/g, " ").trim();

/**
 * O que identifica o conteúdo de um item da proposta. Mudou no site, muda a assinatura.
 * @param {ItemDaProposta} item
 */
export function assinaturaDoItem(item) {
  return [Number(item.quantidade), Number(item.valor_unitario), limpo(item.marca_fabricante).toLocaleUpperCase("pt-BR"), limpo(item.modelo).toLocaleUpperCase("pt-BR")].join("|");
}

/**
 * Os quatro campos do jeito que se digita no portal: vírgula decimal, sem ponto de milhar, e o
 * valor já com as 4 casas que a tela usa.
 * @param {ItemDaProposta} item
 */
export function valoresParaDigitar(item) {
  const numero = (valor, casas) => Number(valor).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: 4, useGrouping: false });
  return {
    quantidade: numero(item.quantidade, 0),
    valor: numero(item.valor_unitario, 4),
    marca: limpo(item.marca_fabricante),
    modelo: limpo(item.modelo),
  };
}

/**
 * O item pode ser cadastrado? Devolve o motivo quando não pode.
 * @param {ItemDaProposta} item
 * @returns {string | null}
 */
export function impedimentoDoItem(item) {
  const quantidade = Number(item.quantidade);
  const valor = Number(item.valor_unitario);
  if (!(item.quantidade !== null && item.quantidade !== undefined && Number.isFinite(quantidade) && quantidade > 0)) return "sem_quantidade";
  if (!(item.valor_unitario !== null && item.valor_unitario !== undefined && Number.isFinite(valor) && valor > 0)) return "sem_valor";
  if (limpo(item.marca_fabricante) === "") return "sem_marca";
  if (limpo(item.modelo) === "") return "sem_modelo";
  if ([...limpo(item.marca_fabricante)].length > LIMITE_DE_TEXTO_NO_PORTAL) return "marca_longa";
  if ([...limpo(item.modelo)].length > LIMITE_DE_TEXTO_NO_PORTAL) return "modelo_longo";
  return null;
}

/**
 * @typedef {{ fazer: "cadastrar", motivo: "novo" | "substituir" | "conferir" | "proposta_mudou" }
 *   | { fazer: "nada", estado: "cadastrado" | "alterado_no_portal" | "fora_da_pagina" | "nao_lido" | "impedido", motivo?: string }} Plano
 */

/**
 * @param {ItemDaProposta} item
 * @param {CartaoLido | undefined} cartao o cartão do item na tela, se estiver na página
 * @param {Registro | undefined} registro o que a extensão já cadastrou deste item
 * @returns {Plano}
 */
export function planejarItem(item, cartao, registro) {
  const impedimento = impedimentoDoItem(item);
  if (impedimento) return { fazer: "nada", estado: "impedido", motivo: impedimento };
  if (!cartao) return { fazer: "nada", estado: "fora_da_pagina" };

  const comparado = compararItem(item, cartao);
  const jaCadastrou = registro !== undefined && registro.assinatura === assinaturaDoItem(item);
  if (jaCadastrou) {
    // Já passou por aqui com estes mesmos dados: não regrava sozinha.
    if (comparado.situacao === "nao_lido") return { fazer: "nada", estado: "nao_lido" };
    const igual = comparado.situacao === "valor_confere" || comparado.situacao === "igual";
    return { fazer: "nada", estado: igual ? "cadastrado" : "alterado_no_portal" };
  }
  if (registro !== undefined) return { fazer: "cadastrar", motivo: "proposta_mudou" };

  switch (comparado.situacao) {
    case "sem_proposta":
      return { fazer: "cadastrar", motivo: "novo" };
    case "valor_diferente":
      return { fazer: "cadastrar", motivo: "substituir" };
    case "valor_confere":
      // Valor igual com o item fechado: abre para conferir quantidade, marca e modelo.
      return { fazer: "cadastrar", motivo: "conferir" };
    case "igual":
      return { fazer: "cadastrar", motivo: "conferir" };
    case "diferente":
      return { fazer: "cadastrar", motivo: cartao.meuValor ? "substituir" : "novo" };
    default:
      return { fazer: "nada", estado: "nao_lido" };
  }
}

/**
 * Com o item aberto: quais campos precisam ser digitados (os que estão diferentes na tela).
 * @param {ItemDaProposta} item
 * @param {CartaoLido} cartao com os campos abertos
 * @returns {Partial<ReturnType<typeof valoresParaDigitar>>}
 */
export function camposADigitar(item, cartao) {
  const valores = valoresParaDigitar(item);
  const comparado = compararItem(item, cartao);
  /** @type {Record<string, string>} */
  const faltam = {};
  for (const campo of comparado.campos) if (!campo.igual) faltam[campo.campo] = valores[campo.campo];
  return faltam;
}

/**
 * Os campos abertos na tela estão iguais aos da proposta? Devolve os que não estão.
 * @param {ItemDaProposta} item
 * @param {CartaoLido} cartao
 * @returns {import("./comparar.js").CampoComparado[]}
 */
export function camposDiferentes(item, cartao) {
  if (!cartao.campos) return [{ campo: "quantidade", rotulo: "Item", noPortal: "", igual: false }];
  return compararItem(item, cartao).campos.filter((campo) => !campo.igual);
}

/**
 * O "Valor total" que a tela calculou bate com quantidade x valor? É o sinal de que a tela
 * entendeu o que foi digitado (e não só mostrou). null quando a tela não mostra o total.
 * @param {ItemDaProposta} item
 * @param {CartaoLido} cartao
 * @returns {boolean | null}
 */
export function totalConfere(item, cartao) {
  const lido = lerNumero(cartao.valorTotal);
  if (lido === null) return null;
  const esperado = Number(item.quantidade) * Number(item.valor_unitario);
  // A tela pode arredondar o total para 2 casas.
  return Math.abs(lido - esperado) <= 0.0051;
}

/**
 * Depois do clique em Salvar: o que a tela mostra como salvo.
 *   confirmado: o valor salvo é o enviado (e há sinal de que a gravação aconteceu);
 *   aguardando: ainda não mudou;
 *   divergente: o portal mostra como salvo um valor que não é o enviado nem o que estava antes.
 * @param {ItemDaProposta} item
 * @param {CartaoLido | undefined} cartao
 * @param {{ valorAntes: string | null, viuSucesso: boolean }} contexto
 * @returns {"confirmado" | "aguardando" | "divergente"}
 */
export function depoisDeSalvar(item, cartao, { valorAntes, viuSucesso }) {
  if (!cartao || !cartao.meuValor) return "aguardando";
  const salvo = lerNumero(cartao.meuValor);
  const enviado = Number(item.valor_unitario);
  const antes = lerNumero(valorAntes);
  const igual = (a, b) => a !== null && b !== null && Math.abs(a - b) < 0.00005;
  if (igual(salvo, enviado)) {
    // Se o valor já era este antes do clique, só o aviso de sucesso prova que gravou.
    return !igual(antes, enviado) || viuSucesso ? "confirmado" : "aguardando";
  }
  if (igual(salvo, antes)) return "aguardando";
  return "divergente";
}

/** Texto do motivo de um item ficar pendente, para o painel. */
export const MOTIVOS = {
  item_nao_encontrado: "não achei o item na tela",
  item_repetido: "há mais de um cartão com este número na tela",
  formulario_incompleto: "o formulário do item apareceu incompleto",
  nao_abriu: "o item não abriu no portal (confira se o Termo de Aceitação já foi aceito lá)",
  campo_travado: "o portal não deixou digitar no campo",
  nao_cabe: "o texto não cabe no campo do portal",
  nao_aceitou: "o portal mudou o que foi digitado",
  total_diferente: "o valor total que a tela calculou não bate com quantidade x valor",
  sem_botao_salvar: "não achei o botão Salvar do item",
  salvar_apagado: "o botão Salvar do item estava apagado",
  nao_confirmou: "o portal não confirmou a gravação: confira o item no portal",
  gravou_diferente: "o portal gravou um valor diferente do enviado: confira o item no portal",
  sem_quantidade: "falta a quantidade na proposta",
  sem_valor: "falta o valor na proposta",
  sem_marca: "falta a marca/fabricante na proposta",
  sem_modelo: "falta o modelo/versão na proposta",
  marca_longa: "a marca/fabricante passa dos 50 caracteres do portal: encurte no site",
  modelo_longo: "o modelo/versão passa dos 50 caracteres do portal: encurte no site",
  tela_mudou: "a tela do portal mudou no meio do cadastro",
  erro: "a extensão não conseguiu agir na tela",
};
