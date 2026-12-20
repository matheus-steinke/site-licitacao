// Parte 13.3, entrega 3: o que a extensão avisa ao site sobre o cadastro no portal.
// Só o número do item, o selo que o site deu e um sinal. Nenhum valor lido do portal.
import { describe, expect, it } from "vitest";

import { assinaturaDoItem } from "../../../extensao/lib/cadastrar.js";
import { contarNoSite, marcaDoSinal, oQueRegistrar, salvoNoPortal, sinalDoItem } from "../../../extensao/lib/registro.js";

const SELO = "0123456789abcdef0123456789abcdef";
const OUTRO_SELO = "fedcba9876543210fedcba9876543210";
const item = { numero: 7, quantidade: 40, valor_unitario: 89.99, marca_fabricante: "Marca A / Fabricante A", modelo: "FG-035", selo: SELO };
const anotado = (mais: Record<string, unknown> = {}) => ({ assinatura: assinaturaDoItem(item), em: "2026-12-20T12:00:00.000Z", ...mais });

type Cartao = NonNullable<Parameters<typeof salvoNoPortal>[1]>;
const fechado = (meuValor: string | null, situacao: Cartao["situacao"] = meuValor ? "com_proposta" : "sem_proposta"): Cartao => ({
  numero: 7,
  situacao,
  meuValor,
  aberto: false,
  campos: null,
  valorTotal: null,
});
const aberto = (campos: { quantidade: string; valor: string; marca: string; modelo: string }, meuValor: string | null): Cartao => ({
  numero: 7,
  situacao: meuValor ? "com_proposta" : "sem_proposta",
  meuValor,
  aberto: true,
  campos,
  valorTotal: null,
});
const iguais = { quantidade: "40", valor: "89,9900", marca: "MARCA A / FABRICANTE A", modelo: "FG-035" };

describe("salvoNoPortal", () => {
  it("olha só o que o portal mostra como salvo", () => {
    expect(salvoNoPortal(item, undefined)).toBeNull();
    expect(salvoNoPortal(item, fechado("89,9900"))).toBe("igual");
    expect(salvoNoPortal(item, fechado("R$ 90,0000"))).toBe("mudou");
    expect(salvoNoPortal(item, fechado(null))).toBe("mudou");
    expect(salvoNoPortal(item, fechado(null, "desconhecida"))).toBeNull();
  });

  it("com o item aberto, o que foi digitado e não salvo não conta", () => {
    expect(salvoNoPortal(item, aberto({ ...iguais, valor: "70,0000" }, "89,9900"))).toBe("igual");
    expect(salvoNoPortal(item, aberto(iguais, "70,0000"))).toBe("mudou");
    expect(salvoNoPortal(item, aberto(iguais, null))).toBeNull();
  });
});

describe("sinalDoItem", () => {
  it("item gravado pela extensão: avisa 'gravado', com o número e o selo e mais nada", () => {
    const sinal = sinalDoItem(item, fechado("89,9900"), anotado({ substituiu: "70,0000" }));
    expect(sinal).toEqual({ numero: 7, selo: SELO, como: "gravado" });
    expect(Object.keys(sinal!).sort()).toEqual(["como", "numero", "selo"]);
    expect(JSON.stringify(sinal)).not.toMatch(/70,0000|89[.,]99|MARCA|FG-/i);
  });

  it("item que já estava igual no portal: avisa 'conferido'", () => {
    expect(sinalDoItem(item, fechado("89,9900"), anotado({ conferido: true }))).toEqual({ numero: 7, selo: SELO, como: "conferido" });
  });

  it("item em outra página também é avisado: o registro é do que a extensão fez", () => {
    expect(sinalDoItem(item, undefined, anotado())).toEqual({ numero: 7, selo: SELO, como: "gravado" });
  });

  it("não avisa o que a extensão não cadastrou, nem conteúdo que já não é o da proposta", () => {
    expect(sinalDoItem(item, fechado("89,9900"), undefined)).toBeNull();
    expect(sinalDoItem({ ...item, valor_unitario: 88 }, fechado("89,9900"), anotado())).toBeNull();
    expect(sinalDoItem({ ...item, modelo: "FG-038" }, fechado("89,9900"), anotado())).toBeNull();
  });

  it("sem selo (site antigo) ou com selo fora do formato, não avisa", () => {
    expect(sinalDoItem({ ...item, selo: undefined }, fechado("89,9900"), anotado())).toBeNull();
    expect(sinalDoItem({ ...item, selo: null }, fechado("89,9900"), anotado())).toBeNull();
    expect(sinalDoItem({ ...item, selo: "abc" }, fechado("89,9900"), anotado())).toBeNull();
  });

  it("o que o site já sabe não é avisado de novo", () => {
    expect(sinalDoItem(item, fechado("89,9900"), anotado({ noSite: `gravado:${SELO}` }))).toBeNull();
    expect(sinalDoItem(item, undefined, anotado({ noSite: `gravado:${SELO}` }))).toBeNull();
    expect(sinalDoItem(item, fechado("89,9900"), anotado({ conferido: true, noSite: `conferido:${SELO}` }))).toBeNull();
    // Gravado e depois visto igual: é a mesma informação.
    expect(sinalDoItem(item, fechado("89,9900"), anotado({ noSite: `conferido:${SELO}` }))).toBeNull();
  });

  it("aviso aceito para outro selo não vale para o conteúdo de agora", () => {
    expect(sinalDoItem(item, fechado("89,9900"), anotado({ noSite: `gravado:${OUTRO_SELO}` }))).toEqual({ numero: 7, selo: SELO, como: "gravado" });
  });

  it("valor salvo diferente depois do cadastro: avisa 'mudou', uma vez", () => {
    expect(sinalDoItem(item, fechado("90,0000"), anotado({ noSite: `gravado:${SELO}` }))).toEqual({ numero: 7, selo: SELO, como: "mudou" });
    expect(sinalDoItem(item, fechado("90,0000"), anotado())).toEqual({ numero: 7, selo: SELO, como: "mudou" });
    expect(sinalDoItem(item, fechado("90,0000"), anotado({ noSite: `mudou:${SELO}` }))).toBeNull();
  });

  it("proposta do item excluída no portal depois do cadastro: avisa 'mudou'", () => {
    expect(sinalDoItem(item, fechado(null), anotado({ noSite: `gravado:${SELO}` }))).toEqual({ numero: 7, selo: SELO, como: "mudou" });
  });

  it("campo digitado e não salvo não vira 'mudou'", () => {
    expect(sinalDoItem(item, aberto({ ...iguais, valor: "70,0000" }, "89,9900"), anotado({ noSite: `gravado:${SELO}` }))).toBeNull();
  });

  it("depois de 'mudou', só volta a conferir vendo o item igual de novo", () => {
    const registro = anotado({ noSite: `mudou:${SELO}` });
    expect(sinalDoItem(item, undefined, registro)).toBeNull();
    expect(sinalDoItem(item, fechado(null, "desconhecida"), registro)).toBeNull();
    expect(sinalDoItem(item, fechado("89,9900"), registro)).toEqual({ numero: 7, selo: SELO, como: "conferido" });
  });
});

describe("oQueRegistrar", () => {
  const item8 = { ...item, numero: 8, selo: OUTRO_SELO };
  const cartao8 = (meuValor: string | null) => ({ ...fechado(meuValor), numero: 8 });

  it("junta os sinais dos itens que têm novidade", () => {
    const { enviar, mudancasVistas } = oQueRegistrar([
      { item, cartao: fechado("89,9900"), registro: anotado() },
      { item: item8, cartao: cartao8("89,9900"), registro: anotado({ conferido: true }) },
      { item: { ...item, numero: 9 }, cartao: undefined, registro: undefined },
      { item: { ...item, numero: 10 }, cartao: undefined, registro: anotado({ noSite: `gravado:${SELO}` }) },
    ]);
    expect(enviar).toEqual([
      { numero: 7, selo: SELO, como: "gravado" },
      { numero: 8, selo: OUTRO_SELO, como: "conferido" },
    ]);
    expect(mudancasVistas.size).toBe(0);
  });

  it("'mudou' só segue quando duas leituras seguidas viram a mudança", () => {
    const linhas = [{ item, cartao: fechado("90,0000"), registro: anotado({ noSite: `gravado:${SELO}` }) }];
    const primeira = oQueRegistrar(linhas);
    expect(primeira.enviar).toEqual([]);
    expect([...primeira.mudancasVistas]).toEqual([`7:${SELO}`]);
    const segunda = oQueRegistrar(linhas, primeira.mudancasVistas);
    expect(segunda.enviar).toEqual([{ numero: 7, selo: SELO, como: "mudou" }]);
    // Leitura do meio que viu o item igual desfaz a espera.
    const igual = oQueRegistrar([{ ...linhas[0], cartao: fechado("89,9900") }], primeira.mudancasVistas);
    expect(igual.enviar).toEqual([]);
    expect(oQueRegistrar(linhas, igual.mudancasVistas).enviar).toEqual([]);
  });

  it("marca do sinal aceito e contagem do que o site já sabe", () => {
    expect(marcaDoSinal({ numero: 7, selo: SELO, como: "gravado" })).toBe(`gravado:${SELO}`);
    expect(
      contarNoSite([
        { item, registro: anotado({ noSite: `gravado:${SELO}` }) },
        { item: item8, registro: anotado({ noSite: `mudou:${OUTRO_SELO}` }) },
        { item: { ...item, numero: 9 }, registro: anotado() },
        { item: { ...item, numero: 10 }, registro: anotado({ noSite: `gravado:${OUTRO_SELO}` }) },
        { item: { ...item, numero: 11 }, registro: undefined },
        { item: { ...item, numero: 12, valor_unitario: 1 }, registro: anotado({ noSite: `gravado:${SELO}` }) },
        { item: { ...item, numero: 13, selo: null }, registro: anotado() },
      ]),
    ).toEqual({ sabidos: 2, faltam: 2 });
  });
});
