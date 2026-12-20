// Conversa com o serviço da extensão (Edge Function "extensao"). A chave do navegador vai no
// cabeçalho Authorization. Do portal, vão só o código da compra, que está no endereço, e, em
// "registrar", o número de cada item cadastrado com um sinal (lib/registro.js). Nenhum valor.
import { SERVICO } from "../config.js";

/**
 * @typedef {{ ok: true } & Record<string, any>} RespostaBoa
 * @typedef {{ ok: false, motivo: "codigo" | "chave" | "versao" | "indisponivel" | "sem_conexao" | "pedido", minima?: string }} RespostaRuim
 */

/**
 * @param {"ligar" | "proposta" | "registrar" | "desligar"} acao
 * @param {Record<string, unknown>} dados
 * @param {{ chave?: string | null, versao: string, buscar?: typeof fetch }} opcoes
 * @returns {Promise<RespostaBoa | RespostaRuim>}
 */
export async function chamarServico(acao, dados, opcoes) {
  const buscar = opcoes.buscar ?? fetch;
  let resposta;
  try {
    resposta = await buscar(SERVICO, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(opcoes.chave ? { Authorization: `Bearer ${opcoes.chave}` } : {}) },
      body: JSON.stringify({ ...dados, acao, versao: opcoes.versao }),
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, motivo: "sem_conexao" };
  }
  if (resposta.status === 401) return { ok: false, motivo: "chave" };
  let corpo = null;
  try {
    corpo = await resposta.json();
  } catch {
    corpo = null;
  }
  if (resposta.status >= 500 || !corpo || typeof corpo !== "object") return { ok: false, motivo: "indisponivel" };
  if (resposta.status >= 400) return { ok: false, motivo: "pedido" };
  if (corpo.ok === true) return corpo;
  const motivo = ["codigo", "chave", "versao", "indisponivel"].includes(corpo.motivo) ? corpo.motivo : "indisponivel";
  return { ok: false, motivo, minima: typeof corpo.minima === "string" ? corpo.minima : undefined };
}
