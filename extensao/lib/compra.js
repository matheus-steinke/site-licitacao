// Reconhece o pregão pelo endereço da tela do Compras.gov.br. Só lê o endereço: não olha a
// página nem chama o portal. Telas mapeadas em docs/COMPRASGOV-TELAS.md.

/** Só neste endereço a extensão procura um pregão. */
export const PORTAL = "https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/";

const TELAS = [
  { parte: "/cadastro-propostas", tela: "proposta" },
  { parte: "/disputa", tela: "disputa" },
];

/**
 * O que o endereço diz: está no portal? De que compra? Em que tela?
 * @param {string | undefined | null} endereco
 * @returns {{ noPortal: boolean, compra: string | null, tela: "proposta" | "disputa" | "outra" }}
 */
export function lerEndereco(endereco) {
  const fora = { noPortal: false, compra: null, tela: /** @type {const} */ ("outra") };
  if (typeof endereco !== "string" || !endereco.startsWith(PORTAL)) return fora;
  let url;
  try {
    url = new URL(endereco);
  } catch {
    return fora;
  }
  const codigo = url.searchParams.get("compra") ?? "";
  const tela = TELAS.find((t) => url.pathname.includes(t.parte))?.tela ?? "outra";
  return { noPortal: true, compra: /^[0-9]{17}$/.test(codigo) ? codigo : null, tela };
}

// Só o código do pregão foi conferido na validação 13.0; os outros aparecem como "Compra".
const MODALIDADES = { "05": "Pregão" };

/**
 * O código de 17 dígitos: UASG (6), modalidade (2), número (5) e ano (4).
 * @param {string} codigo
 * @returns {{ uasg: string, modalidade: string, numero: number, ano: number, rotulo: string } | null}
 */
export function decomporCompra(codigo) {
  if (typeof codigo !== "string" || !/^[0-9]{17}$/.test(codigo)) return null;
  const uasg = codigo.slice(0, 6);
  const modalidade = MODALIDADES[codigo.slice(6, 8)] ?? "Compra";
  const numero = Number(codigo.slice(8, 13));
  const ano = Number(codigo.slice(13));
  return { uasg, modalidade, numero, ano, rotulo: `${modalidade} ${numero}/${ano}, UASG ${uasg}` };
}
