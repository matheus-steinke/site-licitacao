import { describe, expect, it } from "vitest";

import { ehDoComprasGov, listarItens, registroDaLinha, resumirNoPortal, type RegistroNoPortal } from "./portal";

const registro = (situacao: RegistroNoPortal["situacao"], em: string, pessoa: string | null = "Maria", como: RegistroNoPortal["como"] = "gravado"): RegistroNoPortal => ({
  situacao,
  como,
  em,
  pessoa,
});

describe("registroDaLinha", () => {
  const linha = { numero_item: 3, situacao: "confere", como: "gravado", criado_em: "2026-12-20T15:00:00Z", pessoa_nome: "Maria" };

  it("lê a linha da visão", () => {
    expect(registroDaLinha(linha)).toEqual([3, { situacao: "confere", como: "gravado", em: "2026-12-20T15:00:00Z", pessoa: "Maria" }]);
    expect(registroDaLinha({ ...linha, situacao: "mudou_no_portal", como: "mudou", pessoa_nome: null })?.[1]).toMatchObject({ situacao: "mudou_no_portal", pessoa: null });
  });

  it("item fora da proposta e linha estranha não viram registro", () => {
    expect(registroDaLinha({ ...linha, situacao: "fora" })).toBeNull();
    expect(registroDaLinha({ ...linha, situacao: null })).toBeNull();
    expect(registroDaLinha({ ...linha, como: "apagado" })).toBeNull();
    expect(registroDaLinha({ ...linha, numero_item: null })).toBeNull();
    expect(registroDaLinha({ ...linha, criado_em: null })).toBeNull();
  });
});

describe("resumirNoPortal", () => {
  const itens = [
    { numero: 5, entra: true },
    { numero: 1, entra: true },
    { numero: 2, entra: true },
    { numero: 3, entra: false },
    { numero: 4, entra: true },
    { numero: 6, entra: true },
  ];

  it("conta x de y só entre os itens que entram, e separa o que pede atenção", () => {
    const resumo = resumirNoPortal(
      itens,
      new Map([
        [1, registro("confere", "2026-12-20T15:00:00Z")],
        [2, registro("proposta_mudou", "2026-12-20T15:01:00Z")],
        [3, registro("confere", "2026-12-20T18:00:00Z", "João")],
        [4, registro("mudou_no_portal", "2026-12-20T16:30:00Z", "João", "mudou")],
        [5, registro("confere", "2026-12-20T15:02:00Z", null, "conferido")],
        [9, registro("confere", "2026-12-20T19:00:00Z")],
      ]),
    );
    expect(resumo).toEqual({
      entram: 5,
      conferem: 2,
      propostaMudou: [2],
      mudouNoPortal: [4],
      semRegistro: [6],
      // O item 3 não entra e o 9 não está na proposta: não contam para o último registro.
      ultimo: { em: "2026-12-20T16:30:00Z", pessoa: "João" },
    });
  });

  it("sem nenhum aviso: zero de y e nenhum último registro", () => {
    expect(resumirNoPortal(itens, new Map())).toEqual({ entram: 5, conferem: 0, propostaMudou: [], mudouNoPortal: [], semRegistro: [1, 2, 4, 5, 6], ultimo: null });
    expect(resumirNoPortal([], new Map())).toMatchObject({ entram: 0, conferem: 0, ultimo: null });
  });
});

describe("listarItens e ehDoComprasGov", () => {
  it("escreve a lista de itens", () => {
    expect(listarItens([])).toBe("");
    expect(listarItens([7])).toBe("7");
    expect(listarItens([3, 4])).toBe("3 e 4");
    expect(listarItens([3, 4, 7])).toBe("3, 4 e 7");
    expect(listarItens([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe("1, 2, 3, 4, 5, 6, 7, 8 e mais 2");
  });

  it("reconhece o link do Compras.gov.br", () => {
    expect(ehDoComprasGov("https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=92665805001322026")).toBe(true);
    expect(ehDoComprasGov("https://www.gov.br/compras/pt-br")).toBe(false);
    expect(ehDoComprasGov("https://www.licitacoes-e.com.br/aop/index.jsp")).toBe(false);
    expect(ehDoComprasGov(null)).toBe(false);
  });
});
