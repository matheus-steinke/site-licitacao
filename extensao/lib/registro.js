// O que a extensão avisa ao Licita Saúde sobre o cadastro no portal (parte 13.3, entrega 3).
// Só contas: quem envia é o painel.
//
// Do que está na tela do portal, nada sai do navegador além de um sinal por item, sem nenhum
// valor: o número do item, o selo que o próprio site deu para o conteúdo da proposta e uma de
// três palavras:
//   - "gravado":   a extensão digitou e salvou o item;
//   - "conferido": o item já estava (ou voltou a estar) no portal igual à proposta;
//   - "mudou":     o que está SALVO no portal deixou de ser o da proposta depois do cadastro
//                  (valor salvo diferente, ou a proposta do item foi excluída no portal).
//                  O que alguém digitou e ainda não salvou não conta.
import { assinaturaDoItem } from "./cadastrar.js";
import { compararItem } from "./comparar.js";

/**
 * @typedef {import("./ler-tela.js").CartaoLido} CartaoLido
 * @typedef {import("./comparar.js").ItemDaProposta & { selo?: string | null }} ItemComSelo
 * @typedef {import("./cadastrar.js").Registro & { conferido?: boolean, noSite?: string }} RegistroLocal
 *   noSite guarda o último sinal que o site aceitou deste item ("gravado:<selo>", por exemplo)
 * @typedef {{ numero: number, selo: string, como: "gravado" | "conferido" | "mudou" }} Sinal
 */

const FORMATO_DO_SELO = /^[0-9a-f]{32}$/;

/** Quantos sinais vão em cada pedido (o serviço e o banco aceitam até 100). */
export const SINAIS_POR_PEDIDO = 100;

/** A marca que fica guardada depois que o site aceita o sinal. */
export const marcaDoSinal = (/** @type {Sinal} */ sinal) => `${sinal.como}:${sinal.selo}`;

/**
 * O que a tela mostra como salvo para o item: "igual" à proposta, "mudou", ou null quando não
 * dá para saber (item em outra página, tela não lida, item aberto sem valor salvo).
 * @param {ItemComSelo} item
 * @param {CartaoLido | undefined} cartao
 * @returns {"igual" | "mudou" | null}
 */
export function salvoNoPortal(item, cartao) {
  if (!cartao) return null;
  const comparado = compararItem(item, cartao);
  if (comparado.salvoConfere === true) return "igual";
  if (comparado.salvoConfere === false) return "mudou";
  // Item fechado e marcado como "não cadastrada": a proposta dele foi excluída no portal.
  if (!comparado.aberto && comparado.situacao === "sem_proposta") return "mudou";
  return null;
}

/**
 * O sinal a enviar de um item, ou null quando não há nada novo para o site saber.
 * @param {ItemComSelo} item o item da proposta, como veio do site
 * @param {CartaoLido | undefined} cartao o cartão do item na tela, se estiver na página
 * @param {RegistroLocal | undefined} registro o que a extensão anotou deste item
 * @returns {Sinal | null}
 */
export function sinalDoItem(item, cartao, registro) {
  // Site antigo, sem selo: não há como dizer a que conteúdo o sinal se refere.
  if (typeof item.selo !== "string" || !FORMATO_DO_SELO.test(item.selo)) return null;
  // Só fala de item que a extensão cadastrou, e com o conteúdo que a proposta tem agora.
  if (!registro || registro.assinatura !== assinaturaDoItem(item)) return null;

  const [ultimo, seloDoUltimo] = String(registro.noSite ?? "").split(":");
  const siteSabe = seloDoUltimo === item.selo ? ultimo : "";
  const salvo = salvoNoPortal(item, cartao);

  /** @type {Sinal["como"] | null} */
  let como = null;
  if (salvo === "mudou") como = "mudou";
  else if (siteSabe === "mudou") {
    // Já avisou que mudou: só desfaz o aviso vendo o item igual de novo.
    como = salvo === "igual" ? "conferido" : null;
  } else if (siteSabe === "gravado" || siteSabe === "conferido") como = null;
  else como = registro.conferido ? "conferido" : "gravado";

  if (!como || como === siteSabe) return null;
  return { numero: item.numero, selo: item.selo, como };
}

/**
 * Os sinais a enviar agora, pela última leitura da tela.
 *
 * "mudou" só segue quando a leitura anterior também viu a mudança: uma tela lida no meio de
 * uma atualização do portal não vira aviso.
 * @param {{ item: ItemComSelo, cartao: CartaoLido | undefined, registro: RegistroLocal | undefined }[]} linhas
 * @param {ReadonlySet<string>} mudancasVistasAntes as marcas "numero:selo" que a leitura anterior viu como "mudou"
 * @returns {{ enviar: Sinal[], mudancasVistas: Set<string> }}
 */
export function oQueRegistrar(linhas, mudancasVistasAntes = new Set()) {
  /** @type {Sinal[]} */
  const enviar = [];
  /** @type {Set<string>} */
  const mudancasVistas = new Set();
  for (const { item, cartao, registro } of linhas) {
    const sinal = sinalDoItem(item, cartao, registro);
    if (!sinal) continue;
    if (sinal.como === "mudou") {
      const marca = `${sinal.numero}:${sinal.selo}`;
      mudancasVistas.add(marca);
      if (!mudancasVistasAntes.has(marca)) continue;
    }
    enviar.push(sinal);
  }
  return { enviar, mudancasVistas };
}

/**
 * Quantos itens cadastrados pela extensão o site já sabe, e quantos faltam avisar.
 * @param {{ item: ItemComSelo, registro: RegistroLocal | undefined }[]} linhas
 */
export function contarNoSite(linhas) {
  let sabidos = 0;
  let faltam = 0;
  for (const { item, registro } of linhas) {
    if (!registro || registro.assinatura !== assinaturaDoItem(item)) continue;
    if (typeof item.selo !== "string" || !FORMATO_DO_SELO.test(item.selo)) continue;
    if (String(registro.noSite ?? "").endsWith(`:${item.selo}`)) sabidos += 1;
    else faltam += 1;
  }
  return { sabidos, faltam };
}
