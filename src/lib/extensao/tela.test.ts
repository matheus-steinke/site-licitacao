// @vitest-environment happy-dom
// Leitura da tela de proposta do portal (em cima de uma imitação) e comparação com a proposta.
import { beforeEach, describe, expect, it } from "vitest";

import { compararItem, compararProposta, lerNumero } from "../../../extensao/lib/comparar.js";
import { lerTelaDeProposta } from "../../../extensao/lib/ler-tela.js";
import { cartaoDaImitacao, telaDaImitacao } from "./imitacao-do-portal";

function montar(html: string) {
  document.body.innerHTML = html;
}

describe("leitura da tela de proposta", () => {
  beforeEach(() => montar(""));

  it("lê número, situação e valor de cada cartão", () => {
    montar(
      telaDaImitacao([
        { numero: 1, nome: "TELA CIRÚRGICA" },
        { numero: 3, nome: "CATETER DUPLO J", meuValor: "1.234,5000" },
        { numero: 7, nome: "FIO GUIA", meuValor: "89,9900", aberto: { quantidade: "40", valor: "89,9900", marca: "MARCA A", modelo: "FG-035" } },
      ]),
    );
    expect(lerTelaDeProposta()).toEqual({
      botoes: 3,
      naoReconhecidos: 0,
      sucesso: false,
      paginas: { proxima: "sem", anterior: "sem" },
      cartoes: [
        { numero: 1, situacao: "sem_proposta", meuValor: null, aberto: false, campos: null, valorTotal: null },
        { numero: 3, situacao: "com_proposta", meuValor: "1.234,5000", aberto: false, campos: null, valorTotal: null },
        {
          numero: 7,
          situacao: "com_proposta",
          meuValor: "89,9900",
          aberto: true,
          campos: { quantidade: "40", valor: "89,9900", marca: "MARCA A", modelo: "FG-035" },
          valorTotal: "0,00",
        },
      ],
    });
  });

  it("lê o que a pessoa digitou no campo, não o que veio na página", () => {
    montar(telaDaImitacao([{ numero: 2, nome: "SONDA", aberto: { quantidade: "10", valor: "", marca: "", modelo: "" } }]));
    (document.querySelector('input[data-test="input-valor-proposta"]') as HTMLInputElement).value = "55,5000";
    expect(lerTelaDeProposta().cartoes[0].campos).toEqual({ quantidade: "10", valor: "55,5000", marca: "", modelo: "" });
  });

  it("um item só na página: não confunde com números de fora do cartão", () => {
    montar(telaDaImitacao([{ numero: 12, nome: "AGULHA", meuValor: "10,0000" }]));
    expect(lerTelaDeProposta().cartoes).toEqual([{ numero: 12, situacao: "com_proposta", meuValor: "10,0000", aberto: false, campos: null, valorTotal: null }]);
  });

  it("tela sem itens (outra tela do portal)", () => {
    montar("<main><h1>Compras</h1><p>Quantidade solicitada 3</p></main>");
    expect(lerTelaDeProposta()).toEqual({ cartoes: [], naoReconhecidos: 0, botoes: 0, sucesso: false, paginas: { proxima: "sem", anterior: "sem" } });
  });

  it("na dúvida, não reconhece", () => {
    // Cartão sem número; dois cartões com o mesmo número; formulário pela metade.
    const semNumero = cartaoDaImitacao({ numero: 5, nome: "X" }).replace("<span>5</span>", "");
    const repetido = cartaoDaImitacao({ numero: 8, nome: "REPETIDO" });
    const pelaMetade = cartaoDaImitacao({ numero: 9, nome: "METADE", aberto: { quantidade: "1", valor: "1,00", marca: "M", modelo: "N" } }).replace(
      /<label>Modelo\/Versão.*?<\/label>/,
      "",
    );
    montar(`<main><div class="itens">${semNumero}${repetido}${repetido}${pelaMetade}${cartaoDaImitacao({ numero: 4, nome: "BOM" })}</div></main>`);
    const lido = lerTelaDeProposta();
    expect(lido.cartoes.map((c) => c.numero)).toEqual([4]);
    expect(lido.naoReconhecidos).toBe(4);
    expect(lido.botoes).toBe(5);
  });

  it("cartão que a tela mostra de um jeito novo fica como 'desconhecida', sem valor", () => {
    const novo = cartaoDaImitacao({ numero: 6, nome: "NOVO" }).replace("Proposta não cadastrada", "Em análise");
    montar(`<main><div class="itens">${novo}${cartaoDaImitacao({ numero: 7, nome: "OUTRO" })}</div></main>`);
    expect(lerTelaDeProposta().cartoes[0]).toMatchObject({ numero: 6, situacao: "desconhecida", meuValor: null });
  });

  it("não mexe na página", () => {
    montar(telaDaImitacao([{ numero: 1, nome: "A" }, { numero: 2, nome: "B", aberto: { quantidade: "1", valor: "2,00", marca: "M", modelo: "N" } }]));
    const antes = document.body.innerHTML;
    lerTelaDeProposta();
    expect(document.body.innerHTML).toBe(antes);
  });
});

describe("números à brasileira", () => {
  it("lê valores e quantidades", () => {
    expect(lerNumero("1.234,5000")).toBe(1234.5);
    expect(lerNumero("R$ 89,99")).toBe(89.99);
    expect(lerNumero("120")).toBe(120);
    expect(lerNumero("12000")).toBe(12000);
    expect(lerNumero("12.000")).toBe(12000);
    expect(lerNumero("0,5")).toBe(0.5);
  });

  it("o que não é número claro não vira número", () => {
    for (const texto of ["", null, undefined, "abc", "1,2,3", "1.23", "12.34.567", "-5", "1e3"]) expect(lerNumero(texto)).toBeNull();
  });
});

describe("comparação com a proposta do site", () => {
  const item = { numero: 7, quantidade: 40, valor_unitario: 89.99, marca_fabricante: "Marca A / Fabricante A", modelo: "FG-035" };

  it("item que não está na página do portal", () => {
    expect(compararItem(item, undefined)).toMatchObject({ situacao: "fora_da_pagina", campos: [] });
  });

  it("item ainda sem proposta no portal", () => {
    expect(compararItem(item, { numero: 7, situacao: "sem_proposta", meuValor: null, aberto: false, campos: null }).situacao).toBe("sem_proposta");
  });

  it("item fechado: só dá para conferir o valor", () => {
    const fechado = { numero: 7, situacao: "com_proposta" as const, aberto: false, campos: null };
    expect(compararItem(item, { ...fechado, meuValor: "89,9900" })).toMatchObject({ situacao: "valor_confere", meuValor: "89,9900" });
    expect(compararItem(item, { ...fechado, meuValor: "98,9900" })).toMatchObject({ situacao: "valor_diferente", meuValor: "98,9900" });
  });

  it("item aberto: compara campo a campo, sem ligar para maiúsculas e espaços", () => {
    const aberto = { numero: 7, situacao: "com_proposta" as const, meuValor: "89,9900", aberto: true };
    const igual = compararItem(item, { ...aberto, campos: { quantidade: "40", valor: "89,9900", marca: " MARCA A /  FABRICANTE A ", modelo: "fg-035" } });
    expect(igual.situacao).toBe("igual");
    expect(igual.campos.map((c) => c.igual)).toEqual([true, true, true, true]);

    const diferente = compararItem(item, { ...aberto, campos: { quantidade: "4", valor: "89,9900", marca: "MARCA B", modelo: "FG-035" } });
    expect(diferente.situacao).toBe("diferente");
    expect(diferente.campos.filter((c) => !c.igual).map((c) => c.campo)).toEqual(["quantidade", "marca"]);
    expect(diferente.campos[0]).toMatchObject({ rotulo: "Quantidade", noPortal: "4" });
  });

  it("item aberto com os campos iguais mas outro valor salvo no portal: falta salvar", () => {
    const campos = { quantidade: "40", valor: "89,9900", marca: "MARCA A / FABRICANTE A", modelo: "FG-035" };
    const faltaSalvar = compararItem(item, { numero: 7, situacao: "com_proposta", meuValor: "95,0000", aberto: true, campos });
    expect(faltaSalvar).toMatchObject({ situacao: "diferente", salvoConfere: false, meuValor: "95,0000" });
    expect(faltaSalvar.campos.every((c) => c.igual)).toBe(true);
    expect(compararItem(item, { numero: 7, situacao: "com_proposta", meuValor: "89,9900", aberto: true, campos })).toMatchObject({ situacao: "igual", salvoConfere: true });
    expect(compararItem(item, { numero: 7, situacao: "sem_proposta", meuValor: null, aberto: true, campos })).toMatchObject({ situacao: "igual", salvoConfere: null });
  });

  it("campo em branco nunca conta como igual", () => {
    const vazio = compararItem(
      { numero: 7, quantidade: null, valor_unitario: null, marca_fabricante: "", modelo: null },
      { numero: 7, situacao: "sem_proposta", meuValor: null, aberto: true, campos: { quantidade: "", valor: "", marca: "", modelo: "" } },
    );
    expect(vazio.situacao).toBe("diferente");
    expect(vazio.campos.every((c) => !c.igual)).toBe(true);
  });

  it("situação que a tela não deixou ler não vira 'confere'", () => {
    expect(compararItem(item, { numero: 7, situacao: "desconhecida", meuValor: null, aberto: false, campos: null }).situacao).toBe("nao_lido");
  });

  it("resumo da página e itens que só o portal tem", () => {
    const resultado = compararProposta(
      [
        { numero: 1, quantidade: 10, valor_unitario: 5, marca_fabricante: "M", modelo: "N" },
        { numero: 3, quantidade: 10, valor_unitario: 1234.5, marca_fabricante: "M", modelo: "N" },
        { numero: 7, quantidade: 40, valor_unitario: 89.99, marca_fabricante: "M", modelo: "N" },
        { numero: 15, quantidade: 1, valor_unitario: 1, marca_fabricante: "M", modelo: "N" },
      ],
      {
        botoes: 4,
        naoReconhecidos: 0,
        cartoes: [
          { numero: 1, situacao: "sem_proposta", meuValor: null, aberto: false, campos: null },
          { numero: 2, situacao: "com_proposta", meuValor: "7,0000", aberto: false, campos: null },
          { numero: 3, situacao: "com_proposta", meuValor: "1.234,5000", aberto: false, campos: null },
          { numero: 7, situacao: "com_proposta", meuValor: "90,0000", aberto: false, campos: null },
        ],
      },
    );
    expect(resultado.itens.map((i) => i.situacao)).toEqual(["sem_proposta", "valor_confere", "valor_diferente", "fora_da_pagina"]);
    expect(resultado.soNoPortal).toEqual([2]);
    expect(resultado.resumo).toEqual({ naPagina: 3, foraDaPagina: 1, conferem: 1, diferentes: 1, semProposta: 1, naoLidos: 0 });
    expect(resultado.telaVazia).toBe(false);
  });
});
