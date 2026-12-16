// Formatos de tela: R$ 1.234,56, datas no fuso de Brasília e o código de ligação.

/** Limite dos campos de marca e de modelo na tela de proposta do portal. */
export const LIMITE_DE_TEXTO_NO_PORTAL = 50;

const SEM_AMBIGUIDADE = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * O código de ligação como a pessoa digita vira "XXXXX-XXXXX" (sem I, O, 0 e 1).
 * @param {string} texto
 */
export function formatarCodigo(texto) {
  const letras = [...String(texto ?? "").toUpperCase()].filter((c) => SEM_AMBIGUIDADE.includes(c)).slice(0, 10).join("");
  return letras.length > 5 ? `${letras.slice(0, 5)}-${letras.slice(5)}` : letras;
}

/** @param {string} texto */
export function codigoCompleto(texto) {
  return formatarCodigo(texto).length === 11;
}

/**
 * Valor em reais, com 2 a 4 casas (o portal aceita 4).
 * @param {number | string | null | undefined} valor
 */
export function formatarValor(valor) {
  const numero = Number(valor);
  if (valor === null || valor === undefined || valor === "" || !Number.isFinite(numero)) return "";
  return `R$ ${numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;
}

/**
 * O mesmo valor do jeito que se digita no campo do portal: vírgula decimal, sem ponto de milhar.
 * @param {number | string | null | undefined} valor
 */
export function valorParaDigitar(valor) {
  const numero = Number(valor);
  if (valor === null || valor === undefined || valor === "" || !Number.isFinite(numero)) return "";
  return numero.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 4, useGrouping: false });
}

/** @param {number | string | null | undefined} quantidade */
export function formatarQuantidade(quantidade) {
  const numero = Number(quantidade);
  if (quantidade === null || quantidade === undefined || quantidade === "" || !Number.isFinite(numero)) return "";
  return numero.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
}

/** @param {number | string | null | undefined} quantidade */
export function quantidadeParaDigitar(quantidade) {
  const numero = Number(quantidade);
  if (quantidade === null || quantidade === undefined || quantidade === "" || !Number.isFinite(numero)) return "";
  return numero.toLocaleString("pt-BR", { maximumFractionDigits: 4, useGrouping: false });
}

/**
 * Data e hora no fuso de Brasília.
 * @param {string | null | undefined} iso
 */
export function formatarDataHora(iso) {
  const data = iso ? new Date(iso) : null;
  if (!data || Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/**
 * Nome sugerido para este navegador, para a lista de Configurações do site.
 * @param {string} agente navigator.userAgent
 */
export function nomeDoNavegador(agente) {
  const texto = String(agente ?? "");
  const navegador = /Edg\//.test(texto) ? "Edge" : /Chrome\//.test(texto) ? "Chrome" : "Navegador";
  const sistema = /Windows/.test(texto) ? "Windows" : /Mac OS X|Macintosh/.test(texto) ? "Mac" : /CrOS/.test(texto) ? "ChromeOS" : /Linux/.test(texto) ? "Linux" : "";
  return sistema ? `${navegador} no ${sistema}` : navegador;
}

/**
 * Texto que passa do que cabe no campo do portal?
 * @param {string | null | undefined} texto
 */
export function passaDoLimite(texto) {
  return [...String(texto ?? "").trim()].length > LIMITE_DE_TEXTO_NO_PORTAL;
}
