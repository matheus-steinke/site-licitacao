// @vitest-environment happy-dom
// Parte 13.3, entrega 2: a extensão passa as páginas da lista de itens do portal.
import { describe, expect, it } from "vitest";

import { agirNaTela } from "../../../extensao/lib/agir-na-tela.js";
import { lerTelaDeProposta } from "../../../extensao/lib/ler-tela.js";
import { assinaturaDaPagina, paraOndeIr } from "../../../extensao/lib/paginas.js";
import { ligarImitacao, telaDaImitacao, type ManiasDaImitacao } from "./imitacao-do-portal";

const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));
const itens = Array.from({ length: 25 }, (_, i) => ({ numero: i + 1, nome: `ITEM ${i + 1}` }));
function montar(manias: ManiasDaImitacao = {}) {
  document.body.innerHTML = `<div id="portal">${telaDaImitacao(itens, { porPagina: 10 })}</div>`;
  return ligarImitacao(document.getElementById("portal")!, manias);
}
const numeros = () => lerTelaDeProposta().cartoes.map((c) => c.numero);
const ha = { proxima: "ha", anterior: "ha" } as const;

describe("para onde ir", () => {
  it("nada faltando: não anda", () => {
    expect(paraOndeIr([], [1, 2, 3], ha)).toEqual({ ir: null, naoAchados: [], semBotao: false });
  });
  it("falta item de número maior: próxima", () => {
    expect(paraOndeIr([47], [21, 22, 30], ha)).toEqual({ ir: "proxima", naoAchados: [], semBotao: false });
  });
  it("falta item para os dois lados: primeiro vai para a frente", () => {
    expect(paraOndeIr([3, 47], [21, 30], ha)).toEqual({ ir: "proxima", naoAchados: [], semBotao: false });
  });
  it("só falta item de número menor: anterior", () => {
    expect(paraOndeIr([3], [41, 50], ha)).toEqual({ ir: "anterior", naoAchados: [], semBotao: false });
  });
  it("número que cairia nesta página e não está nela: não há onde procurar", () => {
    expect(paraOndeIr([25, 47], [21, 30], ha)).toEqual({ ir: "proxima", naoAchados: [25], semBotao: false });
    expect(paraOndeIr([25], [21, 30], ha)).toEqual({ ir: null, naoAchados: [25], semBotao: false });
  });
  it("última página e ainda falta item maior: desiste dele e volta pelos menores", () => {
    expect(paraOndeIr([3, 47], [41, 45], { proxima: "apagada", anterior: "ha" })).toEqual({ ir: "anterior", naoAchados: [47], semBotao: false });
  });
  it("sem botão de página: não anda, e não diz que o item não existe", () => {
    expect(paraOndeIr([3, 47], [21, 30], { proxima: "sem", anterior: "sem" })).toEqual({ ir: null, naoAchados: [], semBotao: true });
    expect(paraOndeIr([3, 25, 47], [21, 30], { proxima: "sem", anterior: "apagada" })).toEqual({ ir: null, naoAchados: [3, 25], semBotao: true });
  });
  it("primeira e última página ao mesmo tempo (uma página só): o que falta não existe no portal", () => {
    expect(paraOndeIr([3, 47], [21, 30], { proxima: "apagada", anterior: "apagada" })).toEqual({ ir: null, naoAchados: [3, 47], semBotao: false });
  });
  it("sem item à vista: não anda (não dá para saber onde está)", () => {
    expect(paraOndeIr([3], [], ha)).toEqual({ ir: null, naoAchados: [], semBotao: false });
  });
  it("sempre termina: andando pelas páginas, a conta do que falta só diminui", () => {
    // Proposta com itens espalhados, um deles inexistente no portal (60), começando no meio.
    const paginas = [
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
      [21, 22, 23, 24, 25],
    ];
    let onde = 1;
    let faltam = [2, 14, 23, 60];
    const visitas: number[] = [];
    for (let passos = 0; passos < 20; passos++) {
      faltam = faltam.filter((n) => !paginas[onde].includes(n));
      const { ir, naoAchados } = paraOndeIr(faltam, paginas[onde], { proxima: onde < 2 ? "ha" : "apagada", anterior: onde > 0 ? "ha" : "apagada" });
      faltam = faltam.filter((n) => !naoAchados.includes(n));
      if (!ir) break;
      onde += ir === "proxima" ? 1 : -1;
      visitas.push(onde);
    }
    expect(visitas).toEqual([2, 1, 0]);
    expect(faltam).toEqual([]);
  });
});

describe("os botões de página na tela", () => {
  it("a leitura diz se há página para cada lado", async () => {
    montar();
    expect(numeros()).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(lerTelaDeProposta().paginas).toEqual({ proxima: "ha", anterior: "apagada" });
    expect(agirNaTela({ acao: "pagina", para: "proxima" })).toEqual({ ok: true, feito: "clicou" });
    // Enquanto a página nova carrega, a lista fica vazia.
    expect(numeros()).toEqual([]);
    await espera(250);
    expect(numeros()).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    expect(lerTelaDeProposta().paginas).toEqual({ proxima: "ha", anterior: "ha" });
    agirNaTela({ acao: "pagina", para: "proxima" });
    await espera(250);
    expect(numeros()).toEqual([21, 22, 23, 24, 25]);
    expect(lerTelaDeProposta().paginas).toEqual({ proxima: "apagada", anterior: "ha" });
    expect(assinaturaDaPagina(lerTelaDeProposta())).toBe("21,22,23,24,25");
  });

  it("na última página não clica em Próxima; na primeira, não clica em Anterior", async () => {
    const portal = montar();
    expect(agirNaTela({ acao: "pagina", para: "anterior" })).toEqual({ ok: false, motivo: "sem_mais_paginas" });
    expect(portal.cliques).toEqual([]);
  });

  it("tela sem os botões de página: avisa que não achou", () => {
    document.body.innerHTML = `<div id="portal">${telaDaImitacao(itens.slice(0, 3))}</div>`;
    expect(lerTelaDeProposta().paginas).toEqual({ proxima: "sem", anterior: "sem" });
    expect(agirNaTela({ acao: "pagina", para: "proxima" })).toEqual({ ok: false, motivo: "sem_botao_de_pagina" });
  });

  it("não troca de página com um item em edição", async () => {
    const portal = montar();
    agirNaTela({ acao: "abrir", numero: 2 });
    agirNaTela({ acao: "preencher", numero: 2, campos: { valor: "10,0000" } });
    expect(agirNaTela({ acao: "pagina", para: "proxima" })).toEqual({ ok: false, motivo: "item_em_edicao" });
    expect(portal.cliques.some((c) => c.startsWith("pagina:"))).toBe(false);
    agirNaTela({ acao: "desfazer", numero: 2 });
    agirNaTela({ acao: "fechar", numero: 2 });
    expect(agirNaTela({ acao: "pagina", para: "proxima" }).ok).toBe(true);
  });

  it("só aceita ir para a próxima ou para a anterior", () => {
    const portal = montar();
    // @ts-expect-error destino fora do formato, de propósito
    expect(agirNaTela({ acao: "pagina", para: "ultima" })).toEqual({ ok: false, motivo: "pedido_invalido" });
    expect(portal.cliques).toEqual([]);
  });

  it("o valor salvo acompanha o item quando a página volta", async () => {
    montar();
    agirNaTela({ acao: "abrir", numero: 3 });
    agirNaTela({ acao: "preencher", numero: 3, campos: { quantidade: "5", valor: "12,5000", marca: "MARCA", modelo: "MOD" } });
    agirNaTela({ acao: "salvar", numero: 3 });
    await espera(300);
    agirNaTela({ acao: "fechar", numero: 4 });
    agirNaTela({ acao: "pagina", para: "proxima" });
    await espera(250);
    agirNaTela({ acao: "pagina", para: "anterior" });
    await espera(250);
    expect(lerTelaDeProposta().cartoes.find((c) => c.numero === 3)?.meuValor).toBe("12,5000");
  });
});
