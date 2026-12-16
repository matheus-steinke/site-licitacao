// Gera o Excel da proposta para baixar (funciona no navegador e no Node).

import writeExcelFile, { type Cell } from "write-excel-file/universal";

import { COLUNAS_DA_PLANILHA, type LinhaParaBaixar } from "./planilha";

const COMO_PREENCHER = [
  "Como preencher",
  "",
  "1. Cada linha é um item do edital. Preencha só as linhas dos itens que entram na proposta: linha sem nada nas colunas coloridas fica de fora.",
  "2. O jeito mais rápido: escreva só o ID DO PRODUTO (o ID do seu catálogo no site). Marca/fabricante, modelo, valor unitário e valor final mínimo vêm do catálogo; a quantidade vem do edital.",
  "3. Quer um valor diferente do catálogo? Escreva na célula. A célula preenchida vale por cima de tudo.",
  "4. Sem ID DO PRODUTO, vale só o que estiver escrito na linha: o que ficar em branco fica em branco na proposta.",
  "5. Ao importar, a planilha passa a ser a proposta: item que estava na proposta e não está preenchido aqui sai dela.",
  "6. Não mude o número da coluna ITEM nem o nome das colunas. As colunas cinza (descrição, quantidade do edital, estimado, sugestão) são só para consulta.",
  "7. Valores com vírgula (1.234,56). Nada é enviado ao portal: a proposta fica guardada no site para conferência.",
];

/** O Excel da proposta: uma linha por item do edital, as colunas da proposta em destaque. */
export async function gerarExcelDaProposta(linhas: readonly LinhaParaBaixar[]): Promise<Blob> {
  const cabecalho: Cell[] = COLUNAS_DA_PLANILHA.map((coluna) => ({
    value: coluna.titulo,
    fontWeight: "bold",
    backgroundColor: coluna.campo === null ? "#E7E6E6" : coluna.campo === "item" ? "#FFFFFF" : "#FFF2CC",
    wrap: true,
    alignVertical: "top",
  }));
  const texto = (valor: string | null): Cell => (valor === null || valor === "" ? null : { value: valor, type: String, alignVertical: "top" });
  const longo = (valor: string | null): Cell =>
    valor === null || valor === "" ? null : { value: valor, type: String, wrap: true, alignVertical: "top" };
  const numero = (valor: number | null, format: string): Cell =>
    valor === null ? null : { value: valor, type: Number, format, alignVertical: "top" };

  const dados: Cell[][] = linhas.map((l) => [
    { value: l.numero, type: Number, alignVertical: "top" },
    longo(l.descricao),
    texto(l.unidade),
    numero(l.quantidade, "#,##0.####"),
    numero(l.valorEstimado, "#,##0.00##"),
    longo(l.sugestao),
    // O ID é texto ("001" não pode virar 1).
    l.produto === null ? null : { value: l.produto, type: String, format: "@", alignVertical: "top" },
    texto(l.marcaFabricante),
    texto(l.modelo),
    numero(l.quantidadeOfertada, "#,##0.####"),
    numero(l.valorUnitario, "#,##0.00##"),
    numero(l.valorFinalMinimo, "#,##0.00##"),
  ]);

  return writeExcelFile([
    {
      data: [cabecalho, ...dados],
      sheet: "Proposta",
      columns: COLUNAS_DA_PLANILHA.map((coluna) => ({ width: coluna.largura })),
      stickyRowsCount: 1,
    },
    {
      data: COMO_PREENCHER.map((linha, i): Cell[] => [i === 0 ? { value: linha, fontWeight: "bold" } : linha]),
      sheet: "Como preencher",
      columns: [{ width: 150 }],
    },
  ]).toBlob();
}
