import { describe, expect, it } from "vitest";

import {
  cartoesDaEtapa,
  descreverPadrao,
  descreverPrazoPadrao,
  ehTipoDePrazo,
  motivoParaNaoApagarStatus,
  trocarDeLugar,
  type EtapaConfigurada,
  type StatusConfigurado,
} from "./configuracao";

function status(parte: Partial<StatusConfigurado> & { id: string }): StatusConfigurado {
  return { nome: parte.id, resultado: "andamento", inicial: false, acaoPadrao: null, prazoTipo: null, prazoDias: null, cartoes: 0, ...parte };
}

describe("descreverPrazoPadrao", () => {
  it("escreve cada tipo de prazo, no singular e no plural", () => {
    expect(descreverPrazoPadrao("dias", 10)).toBe("em 10 dias");
    expect(descreverPrazoPadrao("dias", 1)).toBe("em 1 dia");
    expect(descreverPrazoPadrao("dias_uteis", 3)).toBe("em 3 dias úteis");
    expect(descreverPrazoPadrao("uteis_antes_da_disputa", 1)).toBe("1 dia útil antes da disputa");
    expect(descreverPrazoPadrao("uteis_apos_a_disputa", 2)).toBe("2 dias úteis depois da disputa");
    expect(descreverPrazoPadrao("ciclo_da_assinatura_da_ata", 45)).toBe("a cada 45 dias, da assinatura da ata");
    expect(descreverPrazoPadrao("ciclo_da_renovacao_da_ata", 45)).toBe("a cada 45 dias, da renovação da ata");
  });

  it("sem tipo ou sem dias, não há prazo", () => {
    expect(descreverPrazoPadrao(null, 10)).toBeNull();
    expect(descreverPrazoPadrao("dias", null)).toBeNull();
  });
});

describe("descreverPadrao", () => {
  it("junta a ação e o prazo, ou mostra só o que existe", () => {
    expect(descreverPadrao({ acaoPadrao: "Cobrar ATA", prazoTipo: "dias", prazoDias: 10 })).toBe("Cobrar ATA, em 10 dias");
    expect(descreverPadrao({ acaoPadrao: "Acompanhar", prazoTipo: null, prazoDias: null })).toBe("Acompanhar");
    expect(descreverPadrao({ acaoPadrao: null, prazoTipo: "dias_uteis", prazoDias: 2 })).toBe("Prazo em 2 dias úteis");
    expect(descreverPadrao({ acaoPadrao: null, prazoTipo: null, prazoDias: null })).toBeNull();
  });
});

describe("ehTipoDePrazo", () => {
  it("aceita só os tipos conhecidos", () => {
    expect(ehTipoDePrazo("dias_uteis")).toBe(true);
    expect(ehTipoDePrazo("semanas")).toBe(false);
    expect(ehTipoDePrazo(null)).toBe(false);
  });
});

describe("trocarDeLugar", () => {
  it("sobe e desce um item sem mexer na lista original", () => {
    const lista = ["a", "b", "c"];
    expect(trocarDeLugar(lista, 1, -1)).toEqual(["b", "a", "c"]);
    expect(trocarDeLugar(lista, 1, 1)).toEqual(["a", "c", "b"]);
    expect(lista).toEqual(["a", "b", "c"]);
  });

  it("nas pontas não há para onde ir", () => {
    expect(trocarDeLugar(["a", "b"], 0, -1)).toBeNull();
    expect(trocarDeLugar(["a", "b"], 1, 1)).toBeNull();
    expect(trocarDeLugar(["a", "b"], 5, -1)).toBeNull();
  });
});

describe("motivoParaNaoApagarStatus", () => {
  const inicial = status({ id: "agendada", inicial: true });
  const ganha = status({ id: "homologada", resultado: "ganha" });
  const outraGanha = status({ id: "adjudicada", resultado: "ganha" });
  const perdida = status({ id: "perdido", resultado: "perdida" });
  const comum = status({ id: "amostra", cartoes: 3 });
  const etapas: EtapaConfigurada[] = [
    { id: "e1", nome: "A disputar", status: [inicial, comum] },
    { id: "e2", nome: "Ganha", status: [ganha, outraGanha] },
    { id: "e3", nome: "Encerrada", status: [perdida] },
  ];

  it("o status inicial não pode ser apagado", () => {
    expect(motivoParaNaoApagarStatus(etapas, inicial)).toMatch(/status inicial/);
  });

  it("o único status de perdida (ou de ganha) não pode ser apagado", () => {
    expect(motivoParaNaoApagarStatus(etapas, perdida)).toBe("O quadro precisa de pelo menos um status de licitação perdida.");
    expect(motivoParaNaoApagarStatus([etapas[0], { ...etapas[1], status: [ganha] }, etapas[2]], ganha)).toBe(
      "O quadro precisa de pelo menos um status de licitação ganha.",
    );
  });

  it("os demais podem, mesmo com licitações (a tela pede o destino)", () => {
    expect(motivoParaNaoApagarStatus(etapas, ganha)).toBeNull();
    expect(motivoParaNaoApagarStatus(etapas, comum)).toBeNull();
  });
});

describe("cartoesDaEtapa", () => {
  it("soma as licitações dos status da coluna", () => {
    expect(cartoesDaEtapa({ id: "e", nome: "E", status: [status({ id: "a", cartoes: 2 }), status({ id: "b", cartoes: 5 })] })).toBe(7);
    expect(cartoesDaEtapa({ id: "e", nome: "E", status: [] })).toBe(0);
  });
});
