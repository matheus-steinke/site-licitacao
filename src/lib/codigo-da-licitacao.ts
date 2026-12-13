// O código curto de uma licitação ("PE 780/2026"), usado nos cartões, na agenda e nos alertas.
// Arquivo sem dependências, para servir no navegador, no servidor e no coletor.

/** "PE" para pregão (como na especificação); as outras modalidades vão pelo nome. */
export function siglaDaModalidade(modalidade: string): string {
  if (/preg[aã]o/i.test(modalidade)) return "PE";
  if (/dispensa/i.test(modalidade)) return "Dispensa";
  return modalidade.trim() || "Licitação";
}

/**
 * "780" + 2026 vira "780/2026". Quando o número do PNCP já traz o ano ("0975/26",
 * "90001/2026"), fica como está. O separador muda para "." nos nomes de pasta.
 */
export function numeroComAno(numeroCompra: string | null, ano: number, separador: "/" | "."): string {
  const limpo = (numeroCompra ?? "").trim();
  if (!limpo) return `s/nº${separador}${ano}`;
  const jaTemAno = /[/.\-](\d{2}|\d{4})$/.test(limpo);
  const comAno = jaTemAno ? limpo : `${limpo}/${ano}`;
  return separador === "/" ? comAno : comAno.replace(/\//g, ".");
}

/** "PE 780/2026". */
export function codigoDaLicitacao(modalidade: string | null, numeroCompra: string | null, ano: number | null): string {
  return `${siglaDaModalidade(modalidade ?? "")} ${numeroComAno(numeroCompra, ano ?? new Date().getFullYear(), "/")}`;
}
