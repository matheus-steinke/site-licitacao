// Refaz o arquivo de referência do teste da nota (src/lib/nota/fixtures/pregoes-do-relatorio.json):
// baixa de novo, do PNCP, o objeto, os itens e o edital dos pregões listados nele.
//   pnpm nota:referencia
// Rode depois de acrescentar termos em "edital_confirma": o arquivo guarda só os trechos do
// edital em volta dos termos conhecidos, não o texto inteiro.

import { readFileSync, writeFileSync } from "node:fs";

import { normalizarParaNota, trechosEmVolta } from "../src/lib/nota/texto";
import { criarDownload } from "./edital-leitura";
import { textoDoEditalNoPncp } from "./nota-edital";
import { criarClientePncp } from "./pncp";

const ARQUIVO = "src/lib/nota/fixtures/pregoes-do-relatorio.json";
const CONFIG = "config/busca_urologia.json";

/** Termos da tabela do relatório (seção 3), além dos que estiverem na configuração. */
export const VOCABULARIO_DO_RELATORIO = [
  "urolog", "urolit", "calculo", "ureteroscop", "ureterorrenoscop", "litotri", "laser", "holmium", "holmio",
  "tulio", "thulium", "fibra", "duplo j", "pigtail", "endoprotese", "pielograf", "urograf", "basket", "cesta",
  "dormia", "extrator", "introdutor ureteral", "bainha", "nefrostom", "amplatz", "fio guia", "nitinol",
  "hidrofil", "dilatador", "balao", "ellik", "ressectoscop", "opme", "comodato",
];

export type PregaoDeReferencia = {
  /** UASG-número/ano, como na Central de Licitações e no CSV do relatório. */
  pregao: string;
  controle: string;
  unidade: string | null;
  uf: string | null;
  objeto: string | null;
  itens: { numero: number; descricao: string; beneficio: string | null }[];
  /** Trechos do edital (minúsculas, sem acento) em volta dos termos procurados. */
  trechosDoEdital: string[];
};

/** O vocabulário guardado: os termos da configuração mais os do relatório. */
export function vocabulario(): string[] {
  const config = JSON.parse(readFileSync(CONFIG, "utf8")) as { edital_confirma: string[] };
  return [...new Set([...config.edital_confirma, ...VOCABULARIO_DO_RELATORIO].map(normalizarParaNota))];
}

async function principal() {
  const pregoes = JSON.parse(readFileSync(ARQUIVO, "utf8")) as PregaoDeReferencia[];
  const termos = vocabulario();
  const pncp = criarClientePncp({ pausaMs: 300 });
  const baixar = criarDownload({});
  for (const pregao of pregoes) {
    const partes = /^(\d{14})-1-(\d+)\/(\d{4})$/.exec(pregao.controle);
    if (!partes) throw new Error(`Controle do PNCP inválido: ${pregao.controle}`);
    const compra = { cnpj: partes[1], ano: Number(partes[3]), sequencial: Number(partes[2]) };
    const achada = (await pncp.buscarPorControles([pregao.controle])).get(pregao.controle);
    if (achada?.description) pregao.objeto = achada.description;
    const itens = await pncp.itens(compra.cnpj, compra.ano, compra.sequencial);
    if (itens.length > 0) {
      pregao.itens = itens.map((i) => ({ numero: i.numeroItem, descricao: i.descricao ?? "", beneficio: i.tipoBeneficioNome ?? null }));
    }
    const texto = await textoDoEditalNoPncp(pncp, baixar, compra);
    if (texto) pregao.trechosDoEdital = trechosEmVolta(normalizarParaNota(texto), termos);
    console.log(`${pregao.pregao}: ${pregao.itens.length} itens, ${pregao.trechosDoEdital.length} trechos do edital`);
  }
  writeFileSync(ARQUIVO, `${JSON.stringify(pregoes, null, 1)}\n`);
}

// Só roda quando chamado direto (pnpm nota:referencia), não quando importado.
if (process.argv[1]?.endsWith("nota-referencia.ts")) {
  principal().catch((erro) => {
    console.error(erro);
    process.exitCode = 1;
  });
}
