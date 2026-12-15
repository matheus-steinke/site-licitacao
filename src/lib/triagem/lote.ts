// O lote (ou grupo) do item, quando o órgão escreve no começo da descrição. A API do PNCP não
// informa o grupo do item; por isso só dá para saber quando o texto traz.

/** "LOTE 1 - ...", "Lote 001: ...", "GRUPO 2 - ...", "(L3) ..." no começo da descrição. */
const LOTE =
  /^\s*(?:[[(]\s*(?:lote|grupo|l|g)\s*[-.:]?\s*0*(\d{1,4})\s*[\])]|(?:lote|grupo)\s*(?:n[°º.]?\s*)?[-.:]?\s*0*(\d{1,4})\s*[-–—:.)])/i;

export function extrairLote(descricao: string): string | null {
  const achado = LOTE.exec(descricao);
  return achado ? (achado[1] ?? achado[2]) : null;
}
