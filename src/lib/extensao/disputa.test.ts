// @vitest-environment happy-dom
// Leitura da sala de disputa do portal (em cima de uma imitação) e o quadro "Disputa".
import { beforeEach, describe, expect, it } from "vitest";

import { avisosDaDisputa, contarDisputa, etapaDaSituacao, montarDisputa, nomeDaAba } from "../../../extensao/lib/disputa.js";
import { lerSalaDeDisputa } from "../../../extensao/lib/ler-disputa.js";
import { salaDaImitacao, type ItemDaSalaImitada } from "./imitacao-da-sala";

function montar(html: string) {
  document.body.innerHTML = html;
}

const ITENS: ItemDaSalaImitada[] = [
  { numero: 2, nome: "CATETER", aba: "aguardando", melhor: "R$ 80,0000", meu: "R$ 80,0000", posicao: "ganhando" },
  { numero: 4, nome: "FIO GUIA", aba: "em_disputa", etapa: "aberta", melhor: "R$ 120,5000", meu: "R$ 121,0000", posicao: "perdendo", tempo: "14:22" },
  { numero: 5, nome: "SONDA", aba: "em_disputa", etapa: "aleatorio", melhor: "R$ 9,9000", meu: "R$ 9,9000", posicao: "ganhando", tempo: "00:10" },
  { numero: 6, nome: "AGULHA", aba: "em_disputa", etapa: "fechada", melhor: "R$ 1.234,5600", meu: "R$ 1.300,0000", posicao: "perdendo", tempo: "04:59" },
  { numero: 7, nome: "TELA", aba: "em_disputa", etapa: "encerrada", melhor: "R$ 50,0000", meu: "R$ 50,0000", posicao: "ganhando" },
  { numero: 9, nome: "DRENO", aba: "encerrados", melhor: "R$ 10,0000", meu: "R$ 12,0000", posicao: "perdendo" },
];

describe("leitura da sala de disputa", () => {
  beforeEach(() => montar(""));

  it("fora da sala, não lê nada", () => {
    montar("<main><div class='cp-itens-disputa'><app-identificacao-item><span>1</span></app-identificacao-item></div></main>");
    expect(lerSalaDeDisputa()).toEqual({ sala: false, aba: null, conectado: null, escondida: false, itens: [], naoReconhecidos: 0 });
  });

  it("lê só a aba que está à vista, com situação, valores, posição e relógio", () => {
    montar(salaDaImitacao(ITENS));
    expect(lerSalaDeDisputa()).toEqual({
      sala: true,
      aba: "em_disputa",
      conectado: true,
      escondida: false,
      naoReconhecidos: 0,
      itens: [
        { numero: 4, situacao: "Etapa aberta", tempo: "14:22", melhor: "R$ 120,5000", meu: "R$ 121,0000", unitario: true, posicao: "perdendo", campoDeLance: true },
        // No período aleatório a tela não tem relógio.
        { numero: 5, situacao: "Etapa aberta (aleatório)", tempo: null, melhor: "R$ 9,9000", meu: "R$ 9,9000", unitario: true, posicao: "ganhando", campoDeLance: true },
        // Na etapa fechada a tela não tem polegar.
        { numero: 6, situacao: "Etapa fechada", tempo: "04:59", melhor: "R$ 1.234,5600", meu: "R$ 1.300,0000", unitario: true, posicao: null, campoDeLance: true },
        { numero: 7, situacao: "Disputa Encerrada", tempo: null, melhor: "R$ 50,0000", meu: "R$ 50,0000", unitario: true, posicao: "ganhando", campoDeLance: false },
      ],
    });
  });

  it("nas abas Aguardando e Encerrados a tela não escreve a situação", () => {
    montar(salaDaImitacao(ITENS, { aba: "aguardando" }));
    expect(lerSalaDeDisputa()).toMatchObject({ aba: "aguardando", itens: [{ numero: 2, situacao: null, posicao: "ganhando", campoDeLance: false }] });
    montar(salaDaImitacao(ITENS, { aba: "encerrados" }));
    expect(lerSalaDeDisputa()).toMatchObject({ aba: "encerrados", itens: [{ numero: 9, situacao: null, posicao: "perdendo" }] });
  });

  it("indicador de conexão: verde, outra cor e ausente", () => {
    montar(salaDaImitacao(ITENS, { conexao: "vermelho" }));
    expect(lerSalaDeDisputa().conectado).toBe(false);
    montar(salaDaImitacao(ITENS, { conexao: "sem" }));
    expect(lerSalaDeDisputa().conectado).toBeNull();
  });

  it("sem saber qual painel está à vista, não lê item nenhum", () => {
    montar(salaDaImitacao(ITENS));
    for (const painel of document.querySelectorAll("p-tabpanel")) {
      painel.classList.add("p-tabpanel-active");
      painel.removeAttribute("hidden");
    }
    expect(lerSalaDeDisputa()).toMatchObject({ sala: true, aba: "em_disputa", itens: [] });
    montar(salaDaImitacao(ITENS));
    for (const aba of document.querySelectorAll("p-tab")) aba.setAttribute("aria-selected", "false");
    expect(lerSalaDeDisputa()).toMatchObject({ sala: true, aba: null, itens: [] });
  });

  it("na dúvida, não reconhece: grupo de itens, número repetido e cartão sem número", () => {
    montar(salaDaImitacao(ITENS, { grupo: true }));
    // O cartão de fora (o grupo) e os quatro de dentro.
    expect(lerSalaDeDisputa()).toMatchObject({ itens: [], naoReconhecidos: 5 });

    montar(
      salaDaImitacao([
        { numero: 4, nome: "FIO GUIA", aba: "em_disputa", melhor: "R$ 1,0000", meu: "R$ 1,0000" },
        { numero: 4, nome: "FIO GUIA", aba: "em_disputa", melhor: "R$ 2,0000", meu: "R$ 2,0000" },
        { numero: 8, nome: "SONDA", aba: "em_disputa", melhor: "R$ 3,0000", meu: "R$ 3,0000" },
      ]),
    );
    expect(lerSalaDeDisputa()).toMatchObject({ itens: [{ numero: 8 }], naoReconhecidos: 2 });

    montar(salaDaImitacao([{ numero: 8, nome: "SONDA", aba: "em_disputa", melhor: "R$ 3,0000", meu: "R$ 3,0000" }]));
    (document.querySelector("app-identificacao-item span") as HTMLElement).textContent = "G1";
    expect(lerSalaDeDisputa()).toMatchObject({ itens: [], naoReconhecidos: 1 });
  });

  it("valor repetido ou vazio no cartão fica sem valor; dois polegares, sem posição", () => {
    montar(salaDaImitacao([{ numero: 8, nome: "SONDA", aba: "em_disputa", melhor: "R$ 3,0000", posicao: "ganhando" }]));
    const cartao = document.querySelector(".cp-itens-disputa") as HTMLElement;
    cartao.insertAdjacentHTML("beforeend", `<div data-test="valor-geral">R$ 9,0000</div><i class="fa-thumbs-down" title="Perdendo"></i>`);
    expect(lerSalaDeDisputa().itens[0]).toMatchObject({ melhor: null, meu: null, posicao: null });
  });
});

describe("o que a situação quer dizer", () => {
  it("decide pelo texto da tela", () => {
    expect(etapaDaSituacao("Etapa aberta", "em_disputa")).toBe("aberta");
    expect(etapaDaSituacao("Etapa aberta (aleatório)", "em_disputa")).toBe("aleatorio");
    expect(etapaDaSituacao("Etapa fechada", "em_disputa")).toBe("fechada");
    expect(etapaDaSituacao("Disputa Encerrada", "em_disputa")).toBe("encerrada");
    expect(etapaDaSituacao("Aguardando Decisão sobre Reinício", "em_disputa")).toBe("reinicio");
    expect(etapaDaSituacao("Anulado", "em_disputa")).toBe("anulado");
    expect(etapaDaSituacao("Suspenso", "em_disputa")).toBe("outra");
  });
  it("sem texto, a situação é a aba", () => {
    expect(etapaDaSituacao(null, "aguardando")).toBe("aguardando");
    expect(etapaDaSituacao(null, "encerrados")).toBe("encerrada");
    expect(etapaDaSituacao(null, "em_disputa")).toBe("outra");
    expect(nomeDaAba("em_disputa")).toBe("Em disputa");
  });
});

const PROPOSTA = [
  { numero: 2, descricao: "CATETER", valor_final_minimo: 60 },
  { numero: 4, descricao: "FIO GUIA", valor_final_minimo: 120.5 },
  { numero: 5, descricao: "SONDA", valor_final_minimo: 9.5 },
  { numero: 6, descricao: "AGULHA" },
  { numero: 7, descricao: "TELA", valor_final_minimo: 55 },
];

function quadro(itens: ItemDaSalaImitada[] = ITENS, proposta = PROPOSTA, opcoes = {}) {
  montar(salaDaImitacao(itens, opcoes));
  return montarDisputa(proposta, lerSalaDeDisputa());
}
const linha = (q: ReturnType<typeof montarDisputa>, numero: number) => q.linhas.find((l) => l.numero === numero)!;

describe("quadro Disputa", () => {
  it("mostra primeiro o que está em disputa e separa o que não está na aba", () => {
    const q = quadro();
    expect(q.linhas.map((l) => l.numero)).toEqual([4, 5, 6, 2, 7]);
    expect(linha(q, 2)).toMatchObject({ naAba: false, etapa: null, melhor: null, piso: 60, posicao: null });
    expect(q.foraDaProposta).toBe(0);
    expect(contarDisputa(q.linhas)).toEqual({ naAba: 4, emDisputa: 3, ganhando: 1, perdendo: 1, semPosicao: 1, noPiso: 1 });
  });

  it("compara o melhor valor e o meu valor com o piso", () => {
    const q = quadro();
    // Melhor valor igual ao piso; o meu ainda tem R$ 0,50 de folga.
    expect(linha(q, 4)).toMatchObject({ etapa: "aberta", melhor: 120.5, meu: 121, piso: 120.5, comparavel: true, melhorEPiso: "no_piso", distancia: 0, meuEPiso: "acima", tempo: "14:22", posicao: "perdendo" });
    expect(linha(q, 4).folga).toBeCloseTo(0.5, 6);
    expect(linha(q, 5)).toMatchObject({ etapa: "aleatorio", melhorEPiso: "acima", tempo: null, posicao: "ganhando" });
    expect(linha(q, 5).distancia).toBeCloseTo(0.4, 6);
    // Encerrado abaixo do piso.
    expect(linha(q, 7)).toMatchObject({ etapa: "encerrada", emDisputa: false, melhorEPiso: "abaixo", distancia: 5 });
  });

  it("na etapa fechada mostra sem posição; item sem piso não compara", () => {
    const q = quadro();
    expect(linha(q, 6)).toMatchObject({ etapa: "fechada", posicao: "sem_posicao", piso: null, melhor: 1234.56, melhorEPiso: null, distancia: null, tempo: "04:59" });
  });

  it("valor que não é em reais por unidade não é comparado com o piso", () => {
    const desconto = quadro([{ numero: 4, nome: "FIO GUIA", aba: "em_disputa", etapa: "aberta", melhor: "12,5000 %", meu: "10,0000 %", posicao: "perdendo" }]);
    expect(linha(desconto, 4)).toMatchObject({ comparavel: false, melhorEPiso: null, meuEPiso: null });
    const total = quadro([{ numero: 4, nome: "FIO GUIA", aba: "em_disputa", etapa: "aberta", melhor: "R$ 100,0000", meu: "R$ 100,0000", rotulo: "(total)" }]);
    expect(linha(total, 4)).toMatchObject({ comparavel: false, melhor: 100, melhorEPiso: null });
  });

  it("conta os itens da sala que não são da proposta e ignora piso zerado", () => {
    const q = quadro(ITENS, [{ numero: 4, descricao: "FIO GUIA", valor_final_minimo: 0 }]);
    expect(q.foraDaProposta).toBe(3);
    expect(linha(q, 4)).toMatchObject({ piso: null, melhorEPiso: null });
  });
});

describe("aviso sonoro", () => {
  const item = (mudanca: Partial<ItemDaSalaImitada>): ItemDaSalaImitada[] => [
    { numero: 4, nome: "FIO GUIA", aba: "em_disputa", etapa: "aberta", melhor: "R$ 130,0000", meu: "R$ 130,0000", posicao: "ganhando", ...mudanca },
  ];
  const proposta = [{ numero: 4, descricao: "FIO GUIA", valor_final_minimo: 120.5 }];

  it("a primeira leitura não avisa", () => {
    expect(avisosDaDisputa(null, quadro(item({ posicao: "perdendo" }), proposta).linhas)).toEqual([]);
  });

  it("avisa quando passa a perder e quando o melhor valor chega ao piso", () => {
    const antes = quadro(item({}), proposta).linhas;
    expect(avisosDaDisputa(antes, quadro(item({}), proposta).linhas)).toEqual([]);
    expect(avisosDaDisputa(antes, quadro(item({ posicao: "perdendo", melhor: "R$ 125,0000" }), proposta).linhas)).toEqual([{ numero: 4, motivo: "perdendo" }]);
    expect(avisosDaDisputa(antes, quadro(item({ posicao: "perdendo", melhor: "R$ 120,0000" }), proposta).linhas)).toEqual([
      { numero: 4, motivo: "perdendo" },
      { numero: 4, motivo: "piso" },
    ]);
  });

  it("não repete o aviso nem avisa por item que acabou de aparecer ou já encerrou", () => {
    const perdendo = quadro(item({ posicao: "perdendo", melhor: "R$ 120,0000" }), proposta).linhas;
    expect(avisosDaDisputa(perdendo, quadro(item({ posicao: "perdendo", melhor: "R$ 119,0000" }), proposta).linhas)).toEqual([]);
    const fora = quadro(item({ aba: "aguardando" }), proposta).linhas;
    expect(avisosDaDisputa(fora, perdendo)).toEqual([]);
    const ganhando = quadro(item({}), proposta).linhas;
    expect(avisosDaDisputa(ganhando, quadro(item({ etapa: "encerrada", posicao: "perdendo" }), proposta).linhas)).toEqual([]);
    // Etapa fechada: a tela deixa de mostrar a posição; isso não é "passou a perder".
    expect(avisosDaDisputa(ganhando, quadro(item({ etapa: "fechada" }), proposta).linhas)).toEqual([]);
  });
});
