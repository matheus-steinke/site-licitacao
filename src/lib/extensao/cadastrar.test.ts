// @vitest-environment happy-dom
// Parte 13.3: agir na tela de proposta (abrir, digitar, salvar) e decidir o que cadastrar.
// Tudo em cima da imitação do portal: nenhum teste acessa o Compras.gov.br.
import { beforeEach, describe, expect, it } from "vitest";

import { agirNaTela } from "../../../extensao/lib/agir-na-tela.js";
import {
  assinaturaDoItem,
  camposADigitar,
  camposDiferentes,
  depoisDeSalvar,
  impedimentoDoItem,
  planejarItem,
  totalConfere,
  valoresParaDigitar,
} from "../../../extensao/lib/cadastrar.js";
import { lerTelaDeProposta } from "../../../extensao/lib/ler-tela.js";
import { cartaoDaImitacao, ligarImitacao, telaDaImitacao, type ManiasDaImitacao } from "./imitacao-do-portal";

const item7 = { numero: 7, quantidade: 40, valor_unitario: 89.99, marca_fabricante: "Marca A / Fabricante A", modelo: "FG-035" };
const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));
const cartao = (numero: number) => lerTelaDeProposta().cartoes.find((c) => c.numero === numero);

/** Tela nova a cada teste (o elemento antigo vai embora com os ouvintes dele). */
function montar(manias: ManiasDaImitacao = {}, html?: string) {
  document.body.innerHTML = `<div id="portal">${
    html ??
    telaDaImitacao([
      { numero: 1, nome: "TELA CIRÚRGICA" },
      { numero: 3, nome: "CATETER DUPLO J", meuValor: "1.234,5000" },
      { numero: 7, nome: "FIO GUIA" },
      { numero: 8, nome: "SONDA" },
    ])
  }</div>`;
  return ligarImitacao(document.getElementById("portal")!, manias);
}

describe("agir na tela de proposta", () => {
  let portal: ReturnType<typeof ligarImitacao>;
  beforeEach(() => {
    portal = montar({ salvos: { 3: { quantidade: "120", valor: "1.234,5000", marca: "MARCA BOA", modelo: "DJ-626" } } });
  });

  it("abre e fecha só o item pedido", () => {
    expect(agirNaTela({ acao: "abrir", numero: 7 })).toEqual({ ok: true, feito: "clicou" });
    expect(lerTelaDeProposta().cartoes.filter((c) => c.aberto).map((c) => c.numero)).toEqual([7]);
    expect(agirNaTela({ acao: "abrir", numero: 7 })).toEqual({ ok: true, feito: "ja_aberto" });
    expect(agirNaTela({ acao: "fechar", numero: 7 })).toEqual({ ok: true, feito: "clicou" });
    expect(agirNaTela({ acao: "fechar", numero: 7 })).toEqual({ ok: true, feito: "ja_fechado" });
    expect(portal.cliques).toEqual(["abrir:7", "abrir:7"]);
  });

  it("abre o item que não responde ao clique simples (visto no portal em 23/12/2026)", () => {
    // Abre quando o botão do mouse desce: o clique como o do mouse resolve.
    montar({ abremNoMousedown: [7] });
    expect(agirNaTela({ acao: "abrir", numero: 7 })).toEqual({ ok: true, feito: "clicou" });
    expect(lerTelaDeProposta().cartoes.filter((c) => c.aberto).map((c) => c.numero)).toEqual([7]);
    // Só pelo teclado: a primeira tentativa não abre, a segunda sim.
    montar({ abremSoNoTeclado: [7] });
    agirNaTela({ acao: "abrir", numero: 7 });
    expect(lerTelaDeProposta().cartoes.some((c) => c.aberto)).toBe(false);
    expect(agirNaTela({ acao: "abrir", numero: 7, modo: "teclado" })).toEqual({ ok: true, feito: "clicou" });
    expect(lerTelaDeProposta().cartoes.filter((c) => c.aberto).map((c) => c.numero)).toEqual([7]);
  });

  it("descreve o botão de abrir sem nenhum texto da tela e sem tocar em nada", () => {
    const resposta = agirNaTela({ acao: "descrever", numero: 7 });
    expect(resposta.ok).toBe(true);
    expect(resposta.descricao).toContain('data-test="btn-expandir-proposta"');
    expect(resposta.descricao).toContain("<i.fa-chevron-down>");
    expect(resposta.descricao).not.toMatch(/FIO GUIA|R\$|[0-9]+,[0-9]{2}/);
    expect(portal.cliques).toEqual([]);
    expect(lerTelaDeProposta().cartoes.some((c) => c.aberto)).toBe(false);
  });

  it("digita nos campos e a tela entende (o valor total acompanha)", () => {
    agirNaTela({ acao: "abrir", numero: 7 });
    expect(agirNaTela({ acao: "preencher", numero: 7, campos: valoresParaDigitar(item7) })).toEqual({ ok: true, feito: "digitou" });
    const lido = cartao(7)!;
    expect(lido.campos).toEqual({ quantidade: "40", valor: "89,9900", marca: "Marca A / Fabricante A", modelo: "FG-035" });
    expect(lido.valorTotal).toBe("3.599,60");
    expect(camposDiferentes(item7, lido)).toEqual([]);
    expect(totalConfere(item7, lido)).toBe(true);
  });

  it("digita só os campos pedidos", () => {
    agirNaTela({ acao: "abrir", numero: 3 });
    agirNaTela({ acao: "preencher", numero: 3, campos: { modelo: "DJ-700" } });
    expect(cartao(3)!.campos).toEqual({ quantidade: "120", valor: "1.234,5000", marca: "MARCA BOA", modelo: "DJ-700" });
  });

  it("texto que não cabe no campo: não digita em nenhum", () => {
    agirNaTela({ acao: "abrir", numero: 7 });
    const resposta = agirNaTela({ acao: "preencher", numero: 7, campos: { valor: "10,0000", marca: "M".repeat(51) } });
    expect(resposta).toEqual({ ok: false, motivo: "nao_cabe", campo: "marca" });
    expect(cartao(7)!.campos).toEqual({ quantidade: "120", valor: "", marca: "", modelo: "" });
  });

  it("item fechado não é preenchido nem salvo", () => {
    expect(agirNaTela({ acao: "preencher", numero: 7, campos: { valor: "1,0000" } })).toEqual({ ok: false, motivo: "item_fechado" });
    expect(agirNaTela({ acao: "salvar", numero: 7 })).toEqual({ ok: false, motivo: "item_fechado" });
    expect(portal.cliques).toEqual([]);
  });

  it("salva só o item pedido, e a tela mostra o valor salvo e o aviso de sucesso", async () => {
    agirNaTela({ acao: "abrir", numero: 7 });
    agirNaTela({ acao: "abrir", numero: 1 });
    agirNaTela({ acao: "preencher", numero: 7, campos: valoresParaDigitar(item7) });
    expect(agirNaTela({ acao: "salvar", numero: 7 })).toEqual({ ok: true, feito: "clicou" });
    await espera(320);
    expect(portal.salvos).toEqual([{ numero: 7, quantidade: "40", valor: "89,9900", marca: "Marca A / Fabricante A", modelo: "FG-035" }]);
    const tela = lerTelaDeProposta();
    expect(tela.sucesso).toBe(true);
    expect(tela.cartoes.find((c) => c.numero === 7)).toMatchObject({ situacao: "com_proposta", meuValor: "89,9900", aberto: false });
    // O portal abre o item seguinte sozinho.
    expect(tela.cartoes.find((c) => c.numero === 8)?.aberto).toBe(true);
    expect(portal.cliques.filter((c) => c.startsWith("salvar"))).toEqual(["salvar:7"]);
  });

  it("desfaz a edição do item", () => {
    agirNaTela({ acao: "abrir", numero: 3 });
    expect(agirNaTela({ acao: "desfazer", numero: 3 })).toEqual({ ok: true, feito: "nada_a_desfazer" });
    agirNaTela({ acao: "preencher", numero: 3, campos: { valor: "9,0000" } });
    expect(agirNaTela({ acao: "desfazer", numero: 3 })).toEqual({ ok: true, feito: "clicou" });
    expect(cartao(3)!.campos?.valor).toBe("1.234,5000");
  });

  it("na dúvida, não age: item que não está na tela, repetido ou com formulário pela metade", () => {
    expect(agirNaTela({ acao: "abrir", numero: 99 })).toEqual({ ok: false, motivo: "item_nao_encontrado" });
    const repetido = cartaoDaImitacao({ numero: 5, nome: "REPETIDO" });
    const pelaMetade = cartaoDaImitacao({ numero: 9, nome: "METADE", aberto: { quantidade: "1", valor: "1,00", marca: "M", modelo: "N" } }).replace(
      /<label>Modelo\/Versão.*?<\/label>/,
      "",
    );
    portal = montar({}, `<main><div class="itens">${repetido}${repetido}${pelaMetade}</div></main>`);
    expect(agirNaTela({ acao: "abrir", numero: 5 })).toEqual({ ok: false, motivo: "item_repetido" });
    for (const acao of ["abrir", "preencher", "salvar", "desfazer", "fechar"] as const) {
      expect(agirNaTela({ acao, numero: 9, campos: { valor: "2,0000" } })).toEqual({ ok: false, motivo: "formulario_incompleto" });
    }
    expect(portal.cliques).toEqual([]);
  });

  it("nunca clica na lixeira nem em botão de outro item", async () => {
    for (const numero of [1, 7]) {
      agirNaTela({ acao: "abrir", numero });
      agirNaTela({ acao: "preencher", numero, campos: valoresParaDigitar({ ...item7, numero }) });
      agirNaTela({ acao: "salvar", numero });
      await espera(320);
    }
    expect(portal.cliques.filter((c) => c.startsWith("icone"))).toEqual([]);
    expect(portal.salvos.map((s) => s.numero)).toEqual([1, 7]);
  });

  it("pedido malformado não faz nada", () => {
    // @ts-expect-error pedido errado de propósito
    expect(agirNaTela({ acao: "excluir", numero: 7 })).toEqual({ ok: false, motivo: "pedido_invalido" });
    // @ts-expect-error pedido errado de propósito
    expect(agirNaTela({ acao: "abrir", numero: "7" })).toEqual({ ok: false, motivo: "pedido_invalido" });
    expect(portal.cliques).toEqual([]);
  });
});

describe("as travas contra o portal que não aceita o que foi digitado", () => {
  it("campo que muda o valor digitado: aparece como diferente", () => {
    montar({ teimosos: [7] });
    agirNaTela({ acao: "abrir", numero: 7 });
    agirNaTela({ acao: "preencher", numero: 7, campos: valoresParaDigitar(item7) });
    expect(camposDiferentes(item7, cartao(7)!).map((c) => c.campo)).toEqual(["valor"]);
  });

  it("tela que mostra o texto mas não entende: os campos parecem iguais, o total entrega", () => {
    montar({ surdos: [7] });
    agirNaTela({ acao: "abrir", numero: 7 });
    agirNaTela({ acao: "preencher", numero: 7, campos: valoresParaDigitar(item7) });
    const lido = cartao(7)!;
    expect(camposDiferentes(item7, lido)).toEqual([]);
    expect(totalConfere(item7, lido)).toBe(false);
  });
});

describe("o que fazer com cada item", () => {
  const fechado = { numero: 7, aberto: false, campos: null };
  const semProposta = { ...fechado, situacao: "sem_proposta" as const, meuValor: null };
  const comValor = (meuValor: string) => ({ ...fechado, situacao: "com_proposta" as const, meuValor });
  const registro = { assinatura: assinaturaDoItem(item7), em: "2026-12-16T18:00:00Z" };

  it("valores do jeito que se digita no portal", () => {
    expect(valoresParaDigitar(item7)).toEqual({ quantidade: "40", valor: "89,9900", marca: "Marca A / Fabricante A", modelo: "FG-035" });
    expect(valoresParaDigitar({ numero: 1, quantidade: 1200.5, valor_unitario: 1234.5, marca_fabricante: "  M  A ", modelo: " X " })).toEqual({
      quantidade: "1200,5",
      valor: "1234,5000",
      marca: "M A",
      modelo: "X",
    });
    expect(valoresParaDigitar({ ...item7, valor_unitario: 0.12345 }).valor).toBe("0,1235");
  });

  it("a assinatura muda quando a proposta muda, e não com maiúsculas e espaços", () => {
    expect(assinaturaDoItem({ ...item7, marca_fabricante: " MARCA A /  FABRICANTE A" })).toBe(assinaturaDoItem(item7));
    expect(assinaturaDoItem({ ...item7, valor_unitario: 90 })).not.toBe(assinaturaDoItem(item7));
  });

  it("item que não dá para cadastrar", () => {
    expect(impedimentoDoItem(item7)).toBeNull();
    expect(impedimentoDoItem({ ...item7, quantidade: null })).toBe("sem_quantidade");
    expect(impedimentoDoItem({ ...item7, valor_unitario: 0 })).toBe("sem_valor");
    expect(impedimentoDoItem({ ...item7, marca_fabricante: " " })).toBe("sem_marca");
    expect(impedimentoDoItem({ ...item7, modelo: null })).toBe("sem_modelo");
    expect(impedimentoDoItem({ ...item7, marca_fabricante: "M".repeat(51) })).toBe("marca_longa");
    expect(impedimentoDoItem({ ...item7, modelo: "M".repeat(51) })).toBe("modelo_longo");
    expect(planejarItem({ ...item7, modelo: "M".repeat(51) }, semProposta, undefined)).toEqual({ fazer: "nada", estado: "impedido", motivo: "modelo_longo" });
  });

  it("primeira passada: cadastra o novo, substitui o diferente e abre o igual para conferir", () => {
    expect(planejarItem(item7, undefined, undefined)).toEqual({ fazer: "nada", estado: "fora_da_pagina" });
    expect(planejarItem(item7, semProposta, undefined)).toEqual({ fazer: "cadastrar", motivo: "novo" });
    expect(planejarItem(item7, comValor("95,0000"), undefined)).toEqual({ fazer: "cadastrar", motivo: "substituir" });
    expect(planejarItem(item7, comValor("89,9900"), undefined)).toEqual({ fazer: "cadastrar", motivo: "conferir" });
    expect(planejarItem(item7, { ...fechado, situacao: "desconhecida", meuValor: null }, undefined)).toEqual({ fazer: "nada", estado: "nao_lido" });
  });

  it("item que a extensão já cadastrou não é regravado sozinho", () => {
    expect(planejarItem(item7, comValor("89,9900"), registro)).toEqual({ fazer: "nada", estado: "cadastrado" });
    // Alguém mudou no portal depois: mostra e espera.
    expect(planejarItem(item7, comValor("80,0000"), registro)).toEqual({ fazer: "nada", estado: "alterado_no_portal" });
    expect(planejarItem(item7, semProposta, registro)).toEqual({ fazer: "nada", estado: "alterado_no_portal" });
    expect(planejarItem(item7, { ...fechado, situacao: "desconhecida", meuValor: null }, registro)).toEqual({ fazer: "nada", estado: "nao_lido" });
  });

  it("proposta mudou no site depois do cadastro: atualiza no portal", () => {
    expect(planejarItem({ ...item7, valor_unitario: 85 }, comValor("89,9900"), registro)).toEqual({ fazer: "cadastrar", motivo: "proposta_mudou" });
  });

  it("com o item aberto, digita só o que está diferente", () => {
    const aberto = { numero: 7, situacao: "com_proposta" as const, meuValor: "95,0000", aberto: true, campos: { quantidade: "40", valor: "95,0000", marca: "MARCA A / FABRICANTE A", modelo: "" } };
    expect(camposADigitar(item7, aberto)).toEqual({ valor: "89,9900", modelo: "FG-035" });
  });

  it("valor total: confere, não confere ou a tela não mostra", () => {
    const aberto = { numero: 7, situacao: "sem_proposta" as const, meuValor: null, aberto: true, campos: { quantidade: "40", valor: "89,9900", marca: "M", modelo: "N" } };
    expect(totalConfere(item7, { ...aberto, valorTotal: "3.599,60" })).toBe(true);
    expect(totalConfere(item7, { ...aberto, valorTotal: "3.599,6000" })).toBe(true);
    expect(totalConfere(item7, { ...aberto, valorTotal: "0,00" })).toBe(false);
    expect(totalConfere(item7, { ...aberto, valorTotal: "359.960,00" })).toBe(false);
    expect(totalConfere(item7, { ...aberto, valorTotal: null })).toBeNull();
    expect(totalConfere(item7, aberto)).toBeNull();
    // Total arredondado para 2 casas.
    expect(totalConfere({ ...item7, quantidade: 3, valor_unitario: 0.3333 }, { ...aberto, valorTotal: "1,00" })).toBe(true);
  });

  it("depois de salvar: confirmado, aguardando ou divergente", () => {
    const antes = { valorAntes: null, viuSucesso: false };
    expect(depoisDeSalvar(item7, undefined, antes)).toBe("aguardando");
    expect(depoisDeSalvar(item7, semProposta, antes)).toBe("aguardando");
    expect(depoisDeSalvar(item7, comValor("89,9900"), antes)).toBe("confirmado");
    expect(depoisDeSalvar(item7, comValor("90,9900"), antes)).toBe("divergente");
    // Substituição: enquanto mostra o valor antigo, ainda não gravou.
    expect(depoisDeSalvar(item7, comValor("95,0000"), { valorAntes: "95,0000", viuSucesso: false })).toBe("aguardando");
    expect(depoisDeSalvar(item7, comValor("89,9900"), { valorAntes: "95,0000", viuSucesso: false })).toBe("confirmado");
    expect(depoisDeSalvar(item7, comValor("70,0000"), { valorAntes: "95,0000", viuSucesso: true })).toBe("divergente");
    // O valor já era o mesmo (mudou só a marca): só o aviso de sucesso confirma.
    expect(depoisDeSalvar(item7, comValor("89,9900"), { valorAntes: "89,9900", viuSucesso: false })).toBe("aguardando");
    expect(depoisDeSalvar(item7, comValor("89,9900"), { valorAntes: "89,9900", viuSucesso: true })).toBe("confirmado");
  });
});
