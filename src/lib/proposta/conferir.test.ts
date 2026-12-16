import { describe, expect, it } from "vitest";

import {
  conferirItem,
  conferirProposta,
  lerQuantidade,
  lerValorDaProposta,
  totalDoItem,
  type ContextoDaProposta,
  type ItemDaProposta,
} from "./conferir";

const item = (extras: Partial<ItemDaProposta> = {}): ItemDaProposta => ({
  numero: 1,
  descricao: "CATETER DUPLO J 6FR",
  quantidade: 10,
  unidade: "UN",
  valorEstimado: 160,
  exclusivoMeEpp: false,
  origem: "triagem",
  nivel: "compativel",
  produtoId: "p1",
  catalogoPreco: 150,
  catalogoLanceMinimo: 98,
  entra: true,
  marcaFabricante: "UROLLINE / WESEEMED",
  modelo: "C100A",
  quantidadeOfertada: 10,
  valorUnitario: 150,
  valorFinalMinimo: 98,
  ...extras,
});

const contexto = (extras: Partial<ContextoDaProposta> = {}): ContextoDaProposta => ({
  empresaMeEpp: false,
  edital: null,
  produtos: new Map(),
  lotes: new Map(),
  ...extras,
});

const tipos = (i: ItemDaProposta, c = contexto()) => conferirItem(i, c).map((a) => `${a.gravidade}:${a.tipo}`);

describe("conferências de um item", () => {
  it("item completo, dentro do estimado, não tem nada a conferir", () => {
    expect(tipos(item())).toEqual([]);
  });

  it("erros: o que o portal exige em cada item que entra", () => {
    expect(tipos(item({ quantidadeOfertada: null }))).toContain("erro:sem_quantidade");
    expect(tipos(item({ valorUnitario: null, valorFinalMinimo: null }))).toContain("erro:sem_valor");
    expect(tipos(item({ valorUnitario: 0 }))).toContain("erro:sem_valor");
    expect(tipos(item({ marcaFabricante: null }))).toContain("erro:sem_marca");
    expect(tipos(item({ marcaFabricante: "   " }))).toContain("erro:sem_marca");
    expect(tipos(item({ modelo: null }))).toContain("erro:sem_modelo");
    expect(tipos(item({ valorUnitario: 90, valorFinalMinimo: 98 }))).toContain("erro:piso_acima_do_valor");
    // Piso igual ao valor pode: é o item cotado só para completar o grupo.
    expect(tipos(item({ valorUnitario: 98, valorFinalMinimo: 98 }))).toEqual([]);
  });

  it("item que não entra não tem erro: só o aviso que explica por que ficou de fora", () => {
    const fora = item({ entra: false, marcaFabricante: null, valorUnitario: null, nivel: "verificar" });
    expect(tipos(fora)).toEqual(["aviso:a_verificar"]);
    expect(tipos(item({ entra: false, exclusivoMeEpp: true }))).toEqual(["aviso:exclusivo_me_epp"]);
    // Empresa ME/EPP pode disputar o item exclusivo.
    expect(tipos(item({ exclusivoMeEpp: true }), contexto({ empresaMeEpp: true }))).toEqual([]);
  });

  it("avisos de valor: acima do estimado, piso acima do estimado e sem piso", () => {
    expect(tipos(item({ valorUnitario: 200 }))).toEqual(["aviso:acima_do_estimado"]);
    const pisoAlto = conferirItem(item({ valorUnitario: 200, valorFinalMinimo: 170 }), contexto());
    expect(pisoAlto.map((a) => a.tipo)).toEqual(["piso_acima_do_estimado"]);
    expect(pisoAlto[0].texto).toContain("R$ 160,00");
    expect(tipos(item({ valorFinalMinimo: null }))).toEqual(["aviso:sem_piso"]);
    // Sem estimado no edital (sigiloso ou não informado), não há o que comparar.
    expect(tipos(item({ valorUnitario: 900, valorEstimado: null }))).toEqual([]);
    expect(tipos(item({ valorUnitario: 900, valorEstimado: 0 }))).toEqual([]);
  });

  it("avisa quando marca ou modelo passam dos 50 caracteres do Compras.gov.br", () => {
    expect(tipos(item({ marcaFabricante: "A".repeat(50), modelo: "B".repeat(50) }))).toEqual([]);
    const longos = conferirItem(item({ marcaFabricante: `${"A".repeat(51)}  `, modelo: "B".repeat(60) }), contexto());
    expect(longos.map((a) => `${a.gravidade}:${a.tipo}`)).toEqual(["aviso:marca_longa", "aviso:modelo_longo"]);
    expect(longos[0].texto).toContain("51 caracteres");
    expect(longos[1].texto).toContain("cabem 50");
    // Item que não entra não vai para o portal: sem aviso.
    expect(tipos(item({ entra: false, marcaFabricante: "A".repeat(80) }))).toEqual([]);
  });

  it("avisa quantidade diferente da pedida e item preenchido à mão", () => {
    expect(tipos(item({ quantidadeOfertada: 8 }))).toEqual(["aviso:quantidade_diferente"]);
    expect(tipos(item({ quantidade: null, quantidadeOfertada: 8 }))).toEqual([]);
    expect(tipos(item({ produtoId: null, origem: "manual" }))).toEqual(["aviso:sem_produto"]);
    expect(tipos(item({ produtoId: null, origem: "grupo" }))).toEqual([]);
  });

  it("item que só completa o grupo: o valor alto é de propósito e não gera aviso do estimado", () => {
    const doGrupo = { produtoId: null, origem: "grupo" as const, valorUnitario: 1_000_000, valorFinalMinimo: 1_000_000, valorEstimado: 500 };
    expect(tipos(item(doGrupo))).toEqual([]);
    expect(tipos(item({ ...doGrupo, origem: "manual" }))).toEqual(["aviso:piso_acima_do_estimado", "aviso:sem_produto"]);
  });

  it("a marca que falta: o texto diz se o catálogo está sem ou se o item não tem produto", () => {
    const textos = (parcial: Parameters<typeof item>[0]) => conferirItem(item(parcial), contexto()).map((c) => c.texto);
    expect(textos({ marcaFabricante: null })).toContain("Informe a marca/fabricante (o catálogo está sem).");
    expect(textos({ marcaFabricante: " ", produtoId: null, origem: "manual" })).toContain("Informe a marca/fabricante.");
  });

  it("o edital mudou depois: descrição, quantidade, valor estimado ou o item saiu", () => {
    const igual = contexto({ edital: new Map([[1, { descricao: "CATETER DUPLO J 6FR ", quantidade: 10, valorEstimado: 160 }]]) });
    expect(tipos(item(), igual)).toEqual([]);
    const mudou = contexto({ edital: new Map([[1, { descricao: "CATETER DUPLO J 6FR X 26CM", quantidade: 50, valorEstimado: null }]]) });
    const achados = conferirItem(item(), mudou);
    expect(achados.map((a) => a.tipo)).toEqual(["edital_mudou"]);
    expect(achados[0].texto).toBe(
      "O edital mudou depois que o item entrou na proposta: a descrição, a quantidade (agora 50), o valor estimado (agora não informado).",
    );
    expect(tipos(item(), contexto({ edital: new Map() }))).toEqual(["aviso:fora_do_edital"]);
    // Itens não guardados mais (retenção): não dá para comparar, e não se afirma nada.
    expect(tipos(item(), contexto({ edital: null }))).toEqual([]);
  });

  it("o catálogo mudou depois que o produto foi escolhido", () => {
    const mesmo = contexto({ produtos: new Map([["p1", { precoProposta: 150, lanceMinimo: 98 }]]) });
    expect(tipos(item(), mesmo)).toEqual([]);
    const outro = contexto({ produtos: new Map([["p1", { precoProposta: 165.5, lanceMinimo: 98 }]]) });
    const achados = conferirItem(item(), outro);
    expect(achados.map((a) => a.tipo)).toEqual(["catalogo_mudou"]);
    expect(achados[0].texto).toBe("O catálogo mudou depois: preço R$ 165,50, lance mínimo R$ 98,00.");
    // Valor mudado à mão na proposta não é "catálogo mudou".
    expect(tipos(item({ valorUnitario: 140 }), mesmo)).toEqual([]);
  });
});

describe("a proposta inteira", () => {
  it("soma só os itens que entram e diz o total pelo valor final mínimo", () => {
    const r = conferirProposta(
      [
        item({ numero: 1 }),
        item({ numero: 2, quantidade: 2, quantidadeOfertada: 2, valorUnitario: 80, valorFinalMinimo: null, valorEstimado: null }),
        item({ numero: 3, entra: false, valorUnitario: 9999 }),
      ],
      contexto(),
    );
    expect(r.itensQueEntram).toBe(2);
    expect(r.valorTotal).toBe(10 * 150 + 2 * 80);
    expect(r.valorMinimo).toBe(10 * 98 + 2 * 80);
    expect(r.avisos).toBe(1);
    expect(r.impedimento).toBeNull();
    expect(totalDoItem(item({ quantidadeOfertada: null }))).toBe(0);
  });

  it("não pode ficar pronta sem item ou com item incompleto", () => {
    expect(conferirProposta([item({ entra: false })], contexto()).impedimento).toBe("Marque pelo menos um item para entrar na proposta.");
    expect(conferirProposta([], contexto()).impedimento).toBe("Marque pelo menos um item para entrar na proposta.");
    const r = conferirProposta([item({ numero: 7, modelo: null }), item({ numero: 3, marcaFabricante: null }), item({ numero: 5 })], contexto());
    expect(r.itensComErro).toEqual([3, 7]);
    expect(r.impedimento).toBe("Faltam dados nos itens 3, 7.");
    expect(conferirProposta([item({ numero: 4, modelo: null })], contexto()).impedimento).toBe("Faltam dados no item 4.");
  });

  it("grupo incompleto: itens do mesmo lote fora da proposta ou desmarcados", () => {
    const lotes = new Map([
      [1, "1"],
      [2, "1"],
      [3, "1"],
      [4, "2"],
      [5, "2"],
    ]);
    const r = conferirProposta(
      [item({ numero: 1 }), item({ numero: 2, entra: false }), item({ numero: 4, entra: false })],
      contexto({ lotes }),
    );
    // Lote 1: a proposta entra com o item 1; o 2 está desmarcado e o 3 nem está na proposta.
    // Lote 2: nenhum item entra, então não é grupo incompleto.
    expect(r.grupos).toEqual([{ lote: "1", faltam: [3], desmarcados: [2] }]);

    const completo = conferirProposta([item({ numero: 4 }), item({ numero: 5 })], contexto({ lotes }));
    expect(completo.grupos).toEqual([]);
  });

  it("o lote também é lido da descrição guardada no item (edital não está mais guardado)", () => {
    const r = conferirProposta(
      [item({ numero: 1, descricao: "LOTE 3 - CATETER DUPLO J" }), item({ numero: 2, descricao: "LOTE 3 - FIO GUIA", entra: false })],
      contexto(),
    );
    expect(r.grupos).toEqual([{ lote: "3", faltam: [], desmarcados: [2] }]);
    // Item sem lote na descrição nunca gera aviso de grupo.
    expect(conferirProposta([item()], contexto()).grupos).toEqual([]);
  });
});

describe("leitura de valores digitados", () => {
  it("aceita o formato brasileiro, com até 4 casas, e o de calculadora", () => {
    expect(lerValorDaProposta("1.234,56")).toEqual({ valor: 1234.56 });
    expect(lerValorDaProposta("R$ 500")).toEqual({ valor: 500 });
    expect(lerValorDaProposta("500,0000")).toEqual({ valor: 500 });
    expect(lerValorDaProposta("0,1234")).toEqual({ valor: 0.1234 });
    expect(lerValorDaProposta("1000000,00")).toEqual({ valor: 1_000_000 });
    expect(lerValorDaProposta("1.000.000,00")).toEqual({ valor: 1_000_000 });
    expect(lerValorDaProposta("1234.56")).toEqual({ valor: 1234.56 });
    expect(lerValorDaProposta("48.250")).toEqual({ valor: 48250 });
    expect(lerValorDaProposta("  ")).toEqual({ valor: null });
  });

  it("recusa o que não é valor", () => {
    for (const texto of ["abc", "-5", "1,2,3", "1,23456", "99999999999"]) {
      expect(lerValorDaProposta(texto)).toHaveProperty("erro");
    }
  });

  it("quantidade: inteira ou com vírgula, maior que zero", () => {
    expect(lerQuantidade("10")).toEqual({ valor: 10 });
    expect(lerQuantidade("1.500")).toEqual({ valor: 1500 });
    expect(lerQuantidade("2,5")).toEqual({ valor: 2.5 });
    expect(lerQuantidade("")).toEqual({ valor: null });
    for (const texto of ["0", "-1", "dez", "1.5"]) expect(lerQuantidade(texto)).toHaveProperty("erro");
  });
});
