// Texto do edital e do termo de referência de uma compra, direto do PNCP, para a camada 3 da
// nota. Usado pelos comandos de medição (nota:amostra e nota:referencia); não grava nada.

import { criarDownload, escolherArquivos } from "./edital-leitura";
import { extrairTexto } from "./edital-texto";
import type { ClientePncp } from "./pncp";

export type Baixar = ReturnType<typeof criarDownload>;

/** null quando não há arquivo legível. Arquivo que não baixa ou não abre é pulado. */
export async function textoDoEditalNoPncp(
  pncp: ClientePncp,
  baixar: Baixar,
  compra: { cnpj: string; ano: number; sequencial: number },
): Promise<string | null> {
  const arquivos = await pncp.arquivos(compra.cnpj, compra.ano, compra.sequencial);
  const escolhidos = escolherArquivos(
    arquivos
      .filter((a) => a.statusAtivo !== false && (a.url ?? a.uri))
      .map((a) => ({ sequencial: a.sequencialDocumento, titulo: a.titulo ?? null, tipo: a.tipoDocumentoNome ?? null, url: (a.url ?? a.uri)! })),
  );
  const partes: string[] = [];
  for (const arquivo of escolhidos) {
    try {
      partes.push((await extrairTexto(await baixar(arquivo.url))).texto);
    } catch {
      // Segue com os outros arquivos.
    }
  }
  return partes.join("\n").trim() || null;
}
