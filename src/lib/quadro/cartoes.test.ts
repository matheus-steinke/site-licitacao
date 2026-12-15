import { describe, expect, it } from "vitest";

import {
  casaComABusca, contarVencidas, destinoNaColuna, diaDe, diasEntre, distribuir, estadoDoPrazo, filtrar,
  opcoesDeAdiamento, ordenar, primeiroNome, SEM_FILTROS, somarDias, textoDaDisputa, textoDoPrazo,
  type CartaoDoQuadro, type EtapaDoQuadro,
  lerValorEmReais,
  mostraDadosDaAta,
} from "./cartoes";

/** 09/12/2026, 10:00 em Brasília. */
const AGORA = new Date("2026-12-09T13:00:00Z");
const HOJE = "2026-12-09";

function cartao(parcial: Partial<CartaoDoQuadro> = {}): CartaoDoQuadro {
  return {
    id: "c1", statusId: "s1", statusNome: "Agendada", etapaId: "e1", resultado: "andamento",
    proximaAcao: "Subir proposta na plataforma", prazoAcao: null, responsavelId: null, responsavelNome: null,
    valorGanho: null, ataAssinatura: null, ataRenovacao: null, ataVigencia: null, observacoes: null,
    codigo: "PE 780/2026", orgao: "Secretaria de Estado da Saúde", modalidade: "Pregão - Eletrônico", numeroCompra: "780",
    uf: "SC", municipio: "Florianópolis", objeto: "Aquisição de cateteres e sondas", dataDisputa: "2026-12-21T11:00:00Z",
    situacaoId: 1, controlePncp: "82951351000142-1-000780/2026", itensCompativeis: 2,
    linkPncp: null, linkDoPortal: null, linkDaPasta: null, proposta: null, ...parcial,
  };
}

const ETAPAS: EtapaDoQuadro[] = [
  { id: "e1", nome: "A disputar", status: [{ id: "s1", nome: "Agendada", resultado: "andamento", acaoPadrao: "Subir proposta na plataforma" }, { id: "s2", nome: "Proposta Enviada", resultado: "andamento", acaoPadrao: null }] },
  { id: "e2", nome: "Amostra", status: [{ id: "s3", nome: "Amostra Solicitada", resultado: "andamento", acaoPadrao: "Enviar amostras" }] },
  { id: "e3", nome: "Vazia", status: [] },
];

describe("datas", () => {
  it("o dia é o de Brasília, também perto da meia-noite", () => {
    expect(diaDe(new Date("2026-12-10T02:30:00Z"))).toBe("2026-12-09");
    expect(diaDe("2026-12-10T03:00:00Z")).toBe("2026-12-10");
  });
  it("soma e diferença de dias atravessam mês, ano e horário de verão de outros países", () => {
    expect(diasEntre("2026-12-09", "2026-12-21")).toBe(12);
    expect(diasEntre("2026-12-09", "2026-12-02")).toBe(-7);
    expect(somarDias("2026-12-28", 7)).toBe("2027-01-04");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("prazo da ação", () => {
  it("vencido, hoje ou futuro", () => {
    expect(estadoDoPrazo("2026-12-08", HOJE)).toBe("vencido");
    expect(estadoDoPrazo(HOJE, HOJE)).toBe("hoje");
    expect(estadoDoPrazo("2026-12-10", HOJE)).toBeNull();
    expect(estadoDoPrazo(null, HOJE)).toBeNull();
    expect(textoDoPrazo("2026-12-02", HOJE)).toEqual({ texto: "Ação venceu 02/12", estado: "vencido" });
    expect(textoDoPrazo(HOJE, HOJE)).toEqual({ texto: "Ação vence hoje", estado: "hoje" });
    expect(textoDoPrazo("2027-01-15", HOJE)).toEqual({ texto: "Prazo da ação 15/01/27", estado: null });
    expect(textoDoPrazo(null, HOJE)).toBeNull();
  });
  it("adiar conta do prazo atual; sem prazo ou vencido, conta de hoje", () => {
    expect(opcoesDeAdiamento("2026-12-18", HOJE)[2]).toEqual({ dias: 7, dia: "2026-12-25", rotulo: "+7 dias → 25/12/2026" });
    expect(opcoesDeAdiamento("2026-12-02", HOJE)[0]).toEqual({ dias: 1, dia: "2026-12-10", rotulo: "+1 dia → 10/12/2026" });
    expect(opcoesDeAdiamento(null, HOJE).map((o) => o.dias)).toEqual([1, 3, 7, 14, 30, 60]);
  });
});

describe("texto da disputa", () => {
  it("hoje, nos próximos 7 dias, mais longe e no passado", () => {
    expect(textoDaDisputa("2026-12-09T11:00:00Z", AGORA)).toEqual({ texto: "Disputa hoje 08:00", perto: true });
    expect(textoDaDisputa("2026-12-10T11:00:00Z", AGORA)).toEqual({ texto: "Disputa 10/12 08:00, em 1 dia", perto: true });
    expect(textoDaDisputa("2026-12-16T12:30:00Z", AGORA)).toEqual({ texto: "Disputa 16/12 09:30, em 7 dias", perto: true });
    expect(textoDaDisputa("2026-12-21T11:00:00Z", AGORA)).toEqual({ texto: "Disputa 21/12 08:00", perto: false });
    expect(textoDaDisputa("2026-12-03T11:00:00Z", AGORA)).toEqual({ texto: "Disputa 03/12 08:00", perto: false });
    expect(textoDaDisputa("2027-01-05T11:00:00Z", AGORA).texto).toBe("Disputa 05/01/27 08:00");
    expect(textoDaDisputa(null, AGORA)).toEqual({ texto: "Sem data de disputa", perto: false });
  });
});

describe("busca e filtros", () => {
  it("procura sem acento em órgão, código, objeto e município", () => {
    const c = cartao();
    for (const termo of ["saude", "SECRETARIA", "pe 780", "cateter", "florianopolis", "780", "000780"]) {
      expect(casaComABusca(c, termo), termo).toBe(true);
    }
    expect(casaComABusca(c, "joinville")).toBe(false);
    expect(casaComABusca(c, "781")).toBe(false);
    expect(casaComABusca(c, "  ")).toBe(true);
  });
  it("responsável e ações vencidas ou de hoje se combinam com a busca", () => {
    const lista = [
      cartao({ id: "a", responsavelId: "u1", prazoAcao: "2026-12-02" }),
      cartao({ id: "b", responsavelId: "u2", prazoAcao: HOJE }),
      cartao({ id: "c", responsavelId: "u1", prazoAcao: "2026-12-20", orgao: "Hospital Municipal" }),
      cartao({ id: "d" }),
    ];
    expect(filtrar(lista, SEM_FILTROS, HOJE)).toHaveLength(4);
    expect(filtrar(lista, { ...SEM_FILTROS, responsavelId: "u1" }, HOJE).map((c) => c.id)).toEqual(["a", "c"]);
    expect(filtrar(lista, { ...SEM_FILTROS, soVencidas: true }, HOJE).map((c) => c.id)).toEqual(["a", "b"]);
    expect(filtrar(lista, { busca: "hospital", responsavelId: "u1", soVencidas: false }, HOJE).map((c) => c.id)).toEqual(["c"]);
    expect(contarVencidas(lista, HOJE)).toBe(2);
  });
});

describe("ordem dentro da coluna", () => {
  it("prazo mais antigo primeiro; sem prazo, a disputa mais próxima; as já disputadas por último", () => {
    const lista = [
      cartao({ id: "sem-prazo-passada-antiga", dataDisputa: "2026-11-20T11:00:00Z" }),
      cartao({ id: "sem-prazo-futura-longe", dataDisputa: "2026-12-30T11:00:00Z" }),
      cartao({ id: "prazo-depois", prazoAcao: "2026-12-18" }),
      cartao({ id: "sem-prazo-passada-recente", dataDisputa: "2026-12-03T11:00:00Z" }),
      cartao({ id: "prazo-vencido", prazoAcao: "2026-12-02" }),
      cartao({ id: "sem-prazo-futura-perto", dataDisputa: "2026-12-11T11:00:00Z" }),
      cartao({ id: "sem-data", dataDisputa: null }),
    ];
    expect(ordenar(lista, AGORA).map((c) => c.id)).toEqual([
      "prazo-vencido", "prazo-depois", "sem-prazo-futura-perto", "sem-prazo-futura-longe",
      "sem-prazo-passada-recente", "sem-prazo-passada-antiga", "sem-data",
    ]);
  });
  it("toda coluna aparece, mesmo vazia, e nenhum cartão fica de fora", () => {
    const lista = [cartao({ id: "a" }), cartao({ id: "b", etapaId: "e2", statusId: "s3" }), cartao({ id: "c" })];
    const colunas = distribuir(ETAPAS, lista, AGORA);
    expect([...colunas.keys()]).toEqual(["e1", "e2", "e3"]);
    expect([...colunas.values()].map((l) => l.length)).toEqual([2, 1, 0]);
    expect([...colunas.values()].flat()).toHaveLength(lista.length);
  });
});

describe("soltar o cartão numa coluna", () => {
  it("mesma coluna não faz nada; um status move direto; vários pedem escolha", () => {
    expect(destinoNaColuna(cartao(), ETAPAS[0])).toEqual({ tipo: "nada" });
    expect(destinoNaColuna(cartao(), ETAPAS[1])).toEqual({ tipo: "mover", statusId: "s3" });
    expect(destinoNaColuna(cartao({ statusId: "s3", etapaId: "e2" }), ETAPAS[0])).toEqual({ tipo: "escolher", opcoes: ETAPAS[0].status });
    expect(destinoNaColuna(cartao(), ETAPAS[2])).toEqual({ tipo: "nada" });
  });
});

describe("primeiroNome", () => {
  it("encurta o nome e o e-mail", () => {
    expect(primeiroNome("Matheus Steinke")).toBe("Matheus");
    expect(primeiroNome("camila@empresa.com.br")).toBe("camila");
    expect(primeiroNome("  ")).toBeNull();
    expect(primeiroNome(null)).toBeNull();
  });
});

describe("lerValorEmReais", () => {
  it("lê o valor como se escreve no Brasil", () => {
    expect(lerValorEmReais("48.250,00")).toEqual({ valor: 48250 });
    expect(lerValorEmReais("R$ 1.234,5")).toEqual({ valor: 1234.5 });
    expect(lerValorEmReais("48250")).toEqual({ valor: 48250 });
    expect(lerValorEmReais("0,99")).toEqual({ valor: 0.99 });
    expect(lerValorEmReais("1.000.000")).toEqual({ valor: 1000000 });
  });

  it("ponto com três casas é milhar, não centavos", () => {
    expect(lerValorEmReais("48.250")).toEqual({ valor: 48250 });
    expect(lerValorEmReais("1.234")).toEqual({ valor: 1234 });
  });

  it("aceita o formato de calculadora, com uma ou duas casas", () => {
    expect(lerValorEmReais("1234.56")).toEqual({ valor: 1234.56 });
    expect(lerValorEmReais("99.9")).toEqual({ valor: 99.9 });
  });

  it("em branco limpa o campo", () => {
    expect(lerValorEmReais("")).toEqual({ valor: null });
    expect(lerValorEmReais("  R$  ")).toEqual({ valor: null });
  });

  it("recusa o que não é um valor", () => {
    for (const texto of ["abc", "-10", "1,2,3", "12,345", "1.23.456", "10 mil", "1e5"]) {
      expect(lerValorEmReais(texto), texto).toHaveProperty("erro");
    }
  });
});

describe("mostraDadosDaAta", () => {
  const vazio = { resultado: "andamento" as const, valorGanho: null, ataAssinatura: null, ataRenovacao: null, ataVigencia: null };

  it("aparece em status de licitação ganha", () => {
    expect(mostraDadosDaAta({ ...vazio, resultado: "ganha" })).toBe(true);
  });

  it("aparece se algum dos campos já foi preenchido, em qualquer status", () => {
    expect(mostraDadosDaAta({ ...vazio, valorGanho: 0 })).toBe(true);
    expect(mostraDadosDaAta({ ...vazio, resultado: "perdida", ataVigencia: "2027-01-01" })).toBe(true);
  });

  it("fica escondido nos demais casos", () => {
    expect(mostraDadosDaAta(vazio)).toBe(false);
    expect(mostraDadosDaAta({ ...vazio, resultado: "sem_resultado" })).toBe(false);
  });
});
