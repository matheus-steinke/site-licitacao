import { describe, expect, it } from "vitest";

import { lerPlanilha } from "../importacao/arquivo";
import type { Celula } from "../importacao/validacao";
import type { ItemDaProposta } from "./conferir";
import {
  conferirPlanilha,
  emFaixas,
  lerLinhasDaPlanilha,
  marcaDoProduto,
  montarLinhasParaBaixar,
  nomeDoArquivoDaPlanilha,
  type ContextoDaPlanilha,
  type LinhaDaPlanilha,
  type ProdutoDaPlanilha,
} from "./planilha";
import { gerarExcelDaProposta } from "./planilha-excel";

const duploJ: ProdutoDaPlanilha = {
  id: "p-1",
  codigo: "001",
  referencia: "DJ-0626",
  nome: "Cateter duplo J 6Fr x 26 cm",
  precoProposta: 150,
  lanceMinimo: 98.5,
  marca: "Marca X",
  fabricante: "Fábrica Y",
};
const fioGuia: ProdutoDaPlanilha = {
  id: "p-2",
  codigo: "FG-35",
  referencia: "FG-035150",
  nome: "Fio guia hidrofílico",
  precoProposta: 180,
  lanceMinimo: 120,
  marca: null,
  fabricante: null,
};

const contexto = (extra: Partial<ContextoDaPlanilha> = {}): ContextoDaPlanilha => ({
  edital: new Map([
    [1, { quantidade: 10 }],
    [2, { quantidade: 5 }],
    [3, { quantidade: null }],
    [4, { quantidade: 0 }],
  ]),
  produtos: [duploJ, fioGuia],
  proposta: [],
  ...extra,
});

const linha = (campos: Partial<LinhaDaPlanilha>): LinhaDaPlanilha => ({
  linha: 2,
  item: null,
  produto: null,
  marca: null,
  modelo: null,
  quantidade: null,
  valor: null,
  minimo: null,
  ...campos,
});

const daProposta = (campos: Partial<ItemDaProposta>): ItemDaProposta => ({
  numero: 1,
  descricao: "Cateter",
  quantidade: 10,
  unidade: "UN",
  valorEstimado: 200,
  exclusivoMeEpp: false,
  origem: "triagem",
  nivel: "compativel",
  produtoId: "p-1",
  catalogoPreco: 150,
  catalogoLanceMinimo: 98.5,
  entra: true,
  marcaFabricante: "Marca X / Fábrica Y",
  modelo: "DJ-0626",
  quantidadeOfertada: 10,
  valorUnitario: 150,
  valorFinalMinimo: 98.5,
  ...campos,
});

describe("lerLinhasDaPlanilha", () => {
  it("acha as colunas pelo cabeçalho, com acento, maiúsculas e apelidos", () => {
    const lido = lerLinhasDaPlanilha([
      ["Item", "Descrição no edital", "id do produto", "Preço", "Lance mínimo", "Observação"],
      [1, "Cateter", "001", "150,00", 98.5, "x"],
      [2, "Fio", null, null, null, "só observação"],
      [null, null, null, null, null, null],
      ["3", "Outro", " FG-35 ", null, null, null],
    ]);
    expect(lido).toEqual({
      linhas: [
        { linha: 2, item: 1, produto: "001", marca: null, modelo: null, quantidade: null, valor: "150,00", minimo: 98.5 },
        { linha: 5, item: "3", produto: "FG-35", marca: null, modelo: null, quantidade: null, valor: null, minimo: null },
      ],
      emBranco: 1,
      colunasIgnoradas: ["Observação"],
    });
  });

  it("bastam duas colunas: ITEM e ID DO PRODUTO", () => {
    const lido = lerLinhasDaPlanilha([
      ["ITEM", "ID DO PRODUTO"],
      [1, 1],
    ]);
    expect("linhas" in lido && lido.linhas).toEqual([linha({ item: 1, produto: 1 })]);
  });

  it("recusa a planilha vazia, sem a coluna ITEM, sem coluna da proposta ou sem nada preenchido", () => {
    expect(lerLinhasDaPlanilha([])).toEqual({ erro: "A planilha está vazia." });
    expect(lerLinhasDaPlanilha([["ID DO PRODUTO"], ["001"]])).toMatchObject({ erro: expect.stringContaining("coluna ITEM") });
    expect(lerLinhasDaPlanilha([["ITEM", "DESCRIÇÃO NO EDITAL"], [1, "x"]])).toMatchObject({
      erro: expect.stringContaining("nenhuma coluna da proposta"),
    });
    expect(lerLinhasDaPlanilha([["ITEM", "ID DO PRODUTO"], [1, null], [2, "  "]])).toMatchObject({
      erro: expect.stringContaining("nenhum item preenchido"),
    });
  });

  it("as colunas só informativas não contam como preenchimento", () => {
    const lido = lerLinhasDaPlanilha([
      ["ITEM", "QTD. NO EDITAL", "VALOR ESTIMADO", "SUGESTÃO DA TRIAGEM", "QUANTIDADE OFERTADA"],
      [1, 10, 200, "Compatível: 001", null],
      [2, 5, 100, null, 5],
    ]);
    expect(lido).toMatchObject({ linhas: [{ item: 2, quantidade: 5 }], emBranco: 1, colunasIgnoradas: [] });
  });
});

describe("conferirPlanilha", () => {
  it("só com o ID: o resto vem do catálogo e a quantidade do edital", () => {
    const c = conferirPlanilha([linha({ item: 1, produto: "001" })], contexto());
    expect(c.itens).toEqual([
      {
        numero: 1,
        produtoId: "p-1",
        marcaFabricante: "Marca X / Fábrica Y",
        modelo: "DJ-0626",
        quantidadeOfertada: 10,
        valorUnitario: 150,
        valorFinalMinimo: 98.5,
      },
    ]);
    expect(c.linhas).toEqual([{ linha: 2, numero: 1, erros: [], produto: "001 · Cateter duplo J 6Fr x 26 cm" }]);
    expect(c.novos).toEqual([1]);
    expect(c.faltando).toEqual([]);
    expect(c.precoDiferenteDoCatalogo).toEqual([]);
    expect(c.valorTotal).toBe(1500);
  });

  it("a célula preenchida vale por cima do catálogo", () => {
    const c = conferirPlanilha(
      [linha({ item: 1, produto: "001", marca: "Outra", modelo: "M2", quantidade: 4, valor: "1.234,56", minimo: 1000 })],
      contexto(),
    );
    expect(c.itens[0]).toEqual({
      numero: 1,
      produtoId: "p-1",
      marcaFabricante: "Outra",
      modelo: "M2",
      quantidadeOfertada: 4,
      valorUnitario: 1234.56,
      valorFinalMinimo: 1000,
    });
    expect(c.precoDiferenteDoCatalogo).toEqual([1]);
  });

  it("sem ID, o que fica em branco fica em branco (menos a quantidade, que é a do edital)", () => {
    const c = conferirPlanilha([linha({ item: 2, valor: 80 })], contexto());
    expect(c.itens[0]).toEqual({
      numero: 2,
      produtoId: null,
      marcaFabricante: null,
      modelo: null,
      quantidadeOfertada: 5,
      valorUnitario: 80,
      valorFinalMinimo: null,
    });
    expect(c.faltando).toEqual([
      ["marca", [2]],
      ["modelo", [2]],
    ]);
  });

  it("produto sem marca no catálogo: entra, e a conferência diz o que falta", () => {
    const c = conferirPlanilha([linha({ item: 3, produto: "FG-35" })], contexto());
    expect(c.itens[0]).toMatchObject({ marcaFabricante: null, modelo: "FG-035150", quantidadeOfertada: null });
    expect(c.faltando).toEqual([
      ["quantidade", [3]],
      ["marca", [3]],
    ]);
  });

  it("edital com quantidade zero não vira quantidade ofertada", () => {
    expect(conferirPlanilha([linha({ item: 4, produto: "001" })], contexto()).itens[0].quantidadeOfertada).toBeNull();
  });

  it("acha o ID que o Excel transformou em número (001 virou 1)", () => {
    expect(conferirPlanilha([linha({ item: 1, produto: 1 })], contexto()).itens[0].produtoId).toBe("p-1");
    expect(conferirPlanilha([linha({ item: 1, produto: "fg-35" })], contexto()).itens[0].produtoId).toBe("p-2");
  });

  it("ID que serve para mais de um produto pede o ID exato; o exato passa", () => {
    const produtos = [duploJ, { ...fioGuia, id: "p-3", codigo: "01" }];
    const ambiguo = conferirPlanilha([linha({ item: 1, produto: 1 })], contexto({ produtos }));
    expect(ambiguo.itens).toEqual([]);
    expect(ambiguo.linhas[0].erros[0]).toContain("mais de um produto do catálogo (001, 01)");
    expect(conferirPlanilha([linha({ item: 1, produto: "01" })], contexto({ produtos })).itens[0].produtoId).toBe("p-3");
  });

  it("erros por linha: item fora do edital, ID fora do catálogo, número que não dá para ler", () => {
    const c = conferirPlanilha(
      [
        linha({ linha: 2, item: 9, produto: "001" }),
        linha({ linha: 3, item: 1, produto: "999" }),
        linha({ linha: 4, item: 2, valor: "abc", quantidade: 0, minimo: -1 }),
        linha({ linha: 5, item: "1a", produto: "001" }),
        linha({ linha: 6, item: null, produto: "001" }),
        linha({ linha: 7, item: 3, marca: "x".repeat(201) }),
        linha({ linha: 8, item: 4, valor: "1,234.56" }),
      ],
      contexto(),
    );
    expect(c.itens).toEqual([]);
    expect(c.linhasComErro).toBe(7);
    expect(c.linhas.map((l) => l.erros)).toEqual([
      ["O item 9 não existe no edital"],
      ['ID DO PRODUTO "999" não está no catálogo'],
      ["QUANTIDADE OFERTADA precisa ser maior que zero", 'VALOR UNITÁRIO: não entendi "abc" (escreva assim: 1.234,56)', "VALOR FINAL MÍNIMO não pode ser negativo"],
      ['ITEM: "1a" não é um número de item'],
      ["ITEM em branco"],
      ["MARCA/FABRICANTE com mais de 200 caracteres"],
      ['VALOR UNITÁRIO: não entendi "1,234.56" (escreva assim: 1.234,56)'],
    ]);
  });

  it("item repetido: nenhuma das linhas entra", () => {
    const c = conferirPlanilha(
      [linha({ linha: 2, item: 1, produto: "001" }), linha({ linha: 3, item: "1", valor: 10 }), linha({ linha: 4, item: 2, produto: "001" })],
      contexto(),
    );
    expect(c.itens.map((i) => i.numero)).toEqual([2]);
    expect(c.linhas[0].erros).toEqual(["ITEM repetido (também na linha 3)"]);
    expect(c.linhas[1].erros).toEqual(["ITEM repetido (também na linha 2)"]);
  });

  it("compara com a proposta de hoje: novos, alterados, iguais e os que saem", () => {
    const proposta = [
      daProposta({ numero: 1 }),
      daProposta({ numero: 2, valorUnitario: 170 }),
      daProposta({ numero: 3, entra: false }),
      daProposta({ numero: 4 }),
      daProposta({ numero: 7, entra: false }),
    ];
    const c = conferirPlanilha(
      [
        linha({ item: 1, produto: "001" }),
        linha({ linha: 3, item: 2, produto: "001", quantidade: 10 }),
        linha({ linha: 4, item: 3, produto: "001", quantidade: 10 }),
      ],
      contexto({ proposta }),
    );
    expect(c.iguais).toEqual([1]);
    expect(c.alterados).toEqual([2]);
    expect(c.novos).toEqual([3]);
    expect(c.saem).toEqual([4]);
    expect(c.desmarcadosQueSaem).toEqual([7]);
  });

  it("linha com erro não segura as outras; o item dela sai se estava na proposta", () => {
    const c = conferirPlanilha(
      [linha({ item: 1, produto: "999" }), linha({ linha: 3, item: 2, produto: "001" })],
      contexto({ proposta: [daProposta({ numero: 1 })] }),
    );
    expect(c.itens.map((i) => i.numero)).toEqual([2]);
    expect(c.linhasComErro).toBe(1);
    expect(c.saem).toEqual([1]);
  });

  it("avisa do valor final mínimo acima do valor unitário", () => {
    const c = conferirPlanilha([linha({ item: 1, produto: "001", valor: 50 })], contexto());
    expect(c.faltando).toEqual([["piso_acima_do_valor", [1]]]);
  });
});

describe("marcaDoProduto", () => {
  it("junta marca e fabricante como a proposta faz", () => {
    expect(marcaDoProduto({ marca: "A", fabricante: "B" })).toBe("A / B");
    expect(marcaDoProduto({ marca: " ", fabricante: "B" })).toBe("B");
    expect(marcaDoProduto({ marca: null, fabricante: null })).toBeNull();
  });
});

describe("montarLinhasParaBaixar", () => {
  const edital = [
    { numero: 2, descricao: "Fio guia", unidade: "UN", quantidade: 5, valorEstimado: 100, exclusivoMeEpp: false },
    { numero: 1, descricao: "Cateter duplo J", unidade: "UN", quantidade: 10, valorEstimado: 200, exclusivoMeEpp: false },
    { numero: 3, descricao: "Sonda", unidade: "CX", quantidade: 3, valorEstimado: null, exclusivoMeEpp: true },
    { numero: 4, descricao: "Luva", unidade: null, quantidade: null, valorEstimado: null, exclusivoMeEpp: false },
  ];
  const sugestoes = [
    { numero: 1, nivel: "compativel" as const, produtoId: "p-1" },
    { numero: 2, nivel: "verificar" as const, produtoId: "p-2" },
    { numero: 3, nivel: "compativel" as const, produtoId: "p-1" },
  ];

  it("sem proposta: só o ID nos itens que a triagem confirmou e a empresa pode disputar", () => {
    const linhas = montarLinhasParaBaixar({ edital, sugestoes, proposta: null, produtos: [duploJ, fioGuia], empresaMeEpp: false });
    expect(linhas.map((l) => [l.numero, l.produto, l.sugestao])).toEqual([
      [1, "001", "Compatível: 001 · Cateter duplo J 6Fr x 26 cm"],
      [2, null, "A verificar: FG-35 · Fio guia hidrofílico"],
      [3, null, "Compatível: 001 · Cateter duplo J 6Fr x 26 cm — Item exclusivo ME/EPP"],
      [4, null, null],
    ]);
    expect(linhas[0]).toMatchObject({ marcaFabricante: null, modelo: null, quantidadeOfertada: null, valorUnitario: null, valorFinalMinimo: null });
  });

  it("empresa ME/EPP recebe o ID também no item exclusivo", () => {
    const linhas = montarLinhasParaBaixar({ edital, sugestoes, proposta: null, produtos: [duploJ, fioGuia], empresaMeEpp: true });
    expect(linhas[2]).toMatchObject({ produto: "001", sugestao: "Compatível: 001 · Cateter duplo J 6Fr x 26 cm" });
  });

  it("com proposta: os itens que entram vêm como estão; os desmarcados vêm em branco", () => {
    const proposta = [
      daProposta({ numero: 1, valorUnitario: 140 }),
      daProposta({ numero: 2, entra: false, produtoId: "p-2" }),
      daProposta({ numero: 4, origem: "grupo", produtoId: null, marcaFabricante: "Padrão", modelo: null, quantidadeOfertada: 1, valorUnitario: 9999, valorFinalMinimo: null }),
    ];
    const linhas = montarLinhasParaBaixar({ edital, sugestoes, proposta, produtos: [duploJ, fioGuia], empresaMeEpp: false });
    expect(linhas[0]).toMatchObject({
      produto: "001",
      marcaFabricante: "Marca X / Fábrica Y",
      modelo: "DJ-0626",
      quantidadeOfertada: 10,
      valorUnitario: 140,
      valorFinalMinimo: 98.5,
    });
    expect(linhas[1]).toMatchObject({ produto: null, valorUnitario: null });
    // Com proposta, a sugestão da triagem não preenche nada sozinha.
    expect(linhas[2]).toMatchObject({ produto: null });
    expect(linhas[3]).toMatchObject({ produto: null, marcaFabricante: "Padrão", valorUnitario: 9999 });
  });
});

describe("ida e volta pelo Excel", () => {
  it("baixar e importar de volta, sem mexer, deixa a proposta como está", async () => {
    const edital = [
      { numero: 1, descricao: "Cateter duplo J", unidade: "UN", quantidade: 10, valorEstimado: 200, exclusivoMeEpp: false },
      { numero: 2, descricao: "Fio guia", unidade: "UN", quantidade: 5, valorEstimado: 100.1234, exclusivoMeEpp: false },
      { numero: 3, descricao: "Sonda", unidade: "CX", quantidade: 3, valorEstimado: null, exclusivoMeEpp: false },
    ];
    const proposta = [
      daProposta({ numero: 1, valorUnitario: 140.1234, valorFinalMinimo: 98.5 }),
      daProposta({ numero: 2, produtoId: null, origem: "manual", marcaFabricante: "Marca Z", modelo: "007", quantidadeOfertada: 2.5, valorUnitario: 80, valorFinalMinimo: null }),
      daProposta({ numero: 3, entra: false }),
    ];
    const baixadas = montarLinhasParaBaixar({ edital, sugestoes: [], proposta, produtos: [duploJ, fioGuia], empresaMeEpp: false });
    const arquivo = await gerarExcelDaProposta(baixadas);
    const planilha: Celula[][] = await lerPlanilha("proposta.xlsx", await arquivo.arrayBuffer());

    expect(planilha[0].map(String)).toEqual([
      "ITEM",
      "DESCRIÇÃO NO EDITAL",
      "UNIDADE",
      "QTD. NO EDITAL",
      "VALOR ESTIMADO",
      "SUGESTÃO DA TRIAGEM",
      "ID DO PRODUTO",
      "MARCA/FABRICANTE",
      "MODELO/VERSÃO",
      "QUANTIDADE OFERTADA",
      "VALOR UNITÁRIO",
      "VALOR FINAL MÍNIMO",
    ]);
    // O ID vai como texto: "001" não vira 1.
    expect(planilha[1][6]).toBe("001");

    const lido = lerLinhasDaPlanilha(planilha);
    if ("erro" in lido) throw new Error(lido.erro);
    expect(lido.emBranco).toBe(1);
    expect(lido.colunasIgnoradas).toEqual([]);

    const c = conferirPlanilha(lido.linhas, {
      edital: new Map(edital.map((i) => [i.numero, { quantidade: i.quantidade }])),
      produtos: [duploJ, fioGuia],
      proposta,
    });
    expect(c.linhasComErro).toBe(0);
    expect(c.iguais).toEqual([1, 2]);
    expect(c.alterados).toEqual([]);
    expect(c.novos).toEqual([]);
    expect(c.saem).toEqual([]);
    expect(c.desmarcadosQueSaem).toEqual([3]);
    // O modelo "007" é texto e não perde os zeros.
    expect(c.itens[1].modelo).toBe("007");
  });
});

describe("nomeDoArquivoDaPlanilha", () => {
  it("usa o código da licitação", () => {
    expect(nomeDoArquivoDaPlanilha("PE 90012/2026")).toBe("proposta-PE-90012-2026.xlsx");
    expect(nomeDoArquivoDaPlanilha("")).toBe("proposta-licitacao.xlsx");
  });
});

describe("emFaixas", () => {
  it("junta os números seguidos", () => {
    expect(emFaixas([9, 1, 2, 3, 5, 8, 3])).toBe("1–3, 5, 8, 9");
    expect(emFaixas([4, 5])).toBe("4, 5");
    expect(emFaixas([])).toBe("");
  });
});
