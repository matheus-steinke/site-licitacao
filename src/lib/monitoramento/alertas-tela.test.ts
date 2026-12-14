import { describe, expect, it } from "vitest";

import {
  contarAlertas,
  contarPorOportunidade,
  lerAlerta,
  lerPalavras,
  lerPreferencia,
  oQueAvisar,
  textoDaContagem,
  textoDoAviso,
  textoDoPrazoDoAlerta,
  tituloDaAba,
  type AlertaNaTela,
  type LinhaDoAlerta,
} from "./alertas-tela";

// 14/12/2026 às 14:00 em Brasília.
const AGORA = new Date("2026-12-14T17:00:00.000Z");

const LINHA: LinhaDoAlerta = {
  id: 7,
  nivel: "urgente",
  motivos: ["dirigida"],
  palavras: [],
  prazo_tipo: "prazo",
  prazo_em: "2026-12-14T19:00:00+00:00",
  prazo_trecho: "até as 16:00",
  criado_em: "2026-12-14T16:59:30+00:00",
  mensagem_id: 70,
  enviada_em: "2026-12-14T16:59:00+00:00",
  texto: "Senhor fornecedor, envie a proposta até as 16:00.",
  item: "3",
  oportunidade_id: "op-1",
  modalidade_nome: "Pregão - Eletrônico",
  numero_compra: "90012",
  ano: 2026,
  uf: "SC",
  orgao_razao_social: "HOSPITAL UNIVERSITÁRIO",
};

function alerta(parcial: Partial<AlertaNaTela> = {}): AlertaNaTela {
  const base = lerAlerta(LINHA);
  if (!base) throw new Error("linha de teste inválida");
  return { ...base, ...parcial };
}

describe("lerAlerta", () => {
  it("monta o alerta com o código da licitação e o prazo", () => {
    expect(lerAlerta(LINHA)).toEqual({
      id: 7,
      nivel: "urgente",
      motivos: ["dirigida"],
      palavras: [],
      prazo: { tipo: "prazo", em: "2026-12-14T19:00:00+00:00", trecho: "até as 16:00" },
      criadoEm: "2026-12-14T16:59:30+00:00",
      mensagemId: 70,
      enviadaEm: "2026-12-14T16:59:00+00:00",
      texto: "Senhor fornecedor, envie a proposta até as 16:00.",
      item: "3",
      oportunidadeId: "op-1",
      codigo: "PE 90012/2026",
      orgao: "HOSPITAL UNIVERSITÁRIO",
      uf: "SC",
      envio: null,
      evento: null,
    });
  });

  it("traz a situação do envio ao Claude, com o link só quando é do Claude", () => {
    const enviado = { ...LINHA, envio_situacao: "enviado", envio_em: "2026-12-14T17:00:05+00:00", envio_sessao_url: "https://claude.ai/code/session_01ABC", envio_erro: null };
    expect(lerAlerta(enviado)?.envio).toEqual({ situacao: "enviado", em: "2026-12-14T17:00:05+00:00", sessaoUrl: "https://claude.ai/code/session_01ABC", erro: null });
    expect(lerAlerta({ ...enviado, envio_sessao_url: "https://exemplo.com/sessao" })?.envio?.sessaoUrl).toBeNull();
    expect(lerAlerta({ ...LINHA, envio_situacao: "falhou", envio_erro: " O Claude recusou a chave de disparo. " })?.envio).toEqual({ situacao: "falhou", em: null, sessaoUrl: null, erro: "O Claude recusou a chave de disparo." });
    expect(lerAlerta({ ...LINHA, envio_situacao: "outra" })?.envio).toBeNull();
  });

  it("sem prazo escrito, não inventa prazo", () => {
    expect(lerAlerta({ ...LINHA, prazo_tipo: null, prazo_em: null, prazo_trecho: null })?.prazo).toBeNull();
    expect(lerAlerta({ ...LINHA, prazo_tipo: "qualquer" })?.prazo).toBeNull();
    expect(lerAlerta({ ...LINHA, prazo_trecho: null })?.prazo).toBeNull();
  });

  it("recusa linha incompleta ou de nível desconhecido", () => {
    expect(lerAlerta({ ...LINHA, id: null })).toBeNull();
    expect(lerAlerta({ ...LINHA, oportunidade_id: null })).toBeNull();
    expect(lerAlerta({ ...LINHA, nivel: "informativa" })).toBeNull();
  });
});

describe("contagem", () => {
  const alertas = [alerta({ id: 1 }), alerta({ id: 2, nivel: "importante" }), alerta({ id: 3, nivel: "importante", oportunidadeId: "op-2" })];

  it("conta os urgentes e os importantes, no total e por cartão", () => {
    expect(contarAlertas(alertas)).toEqual({ urgentes: 1, importantes: 2 });
    const porCartao = contarPorOportunidade(alertas);
    expect(porCartao.get("op-1")).toEqual({ urgentes: 1, importantes: 1 });
    expect(porCartao.get("op-2")).toEqual({ urgentes: 0, importantes: 1 });
    expect(porCartao.get("op-3")).toBeUndefined();
  });

  it("escreve a contagem", () => {
    expect(textoDaContagem({ urgentes: 2, importantes: 0 })).toBe("2 urgentes");
    expect(textoDaContagem({ urgentes: 1, importantes: 3 })).toBe("1 urgente e 3 importantes");
    expect(textoDaContagem({ urgentes: 0, importantes: 1 })).toBe("1 importante");
    expect(textoDaContagem({ urgentes: 0, importantes: 0 })).toBe("");
  });
});

describe("oQueAvisar", () => {
  const alertas = [alerta({ id: 12, nivel: "importante" }), alerta({ id: 11 }), alerta({ id: 10, nivel: "importante" })];

  it("anuncia só o que é novo neste navegador, e toca o som do mais grave", () => {
    const aviso = oQueAvisar(alertas, 10, "tudo", AGORA);
    expect(aviso.novos.map((a) => a.id)).toEqual([12, 11]);
    expect(aviso.som).toBe("urgente");
    expect(aviso.ultimo).toBe(12);
  });

  it("nada novo: não toca de novo ao recarregar a página", () => {
    expect(oQueAvisar(alertas, 12, "tudo", AGORA)).toEqual({ novos: [], som: null, ultimo: 12 });
  });

  it("só importantes novos: som mais discreto", () => {
    expect(oQueAvisar(alertas, 11, "tudo", AGORA).som).toBe("importante");
  });

  it("respeita a preferência, mas guarda o que já passou para não tocar depois", () => {
    const urgentes = oQueAvisar(alertas, 0, "urgentes", AGORA);
    expect(urgentes.novos.map((a) => a.id)).toEqual([11]);
    expect(urgentes.ultimo).toBe(12);
    expect(oQueAvisar(alertas, 0, "nada", AGORA)).toEqual({ novos: [], som: null, ultimo: 12 });
  });

  it("alerta de mais de 12 horas atrás aparece no sino, mas não toca", () => {
    const velho = alerta({ id: 20, criadoEm: "2026-12-14T03:00:00+00:00" });
    expect(oQueAvisar([velho], 0, "tudo", AGORA)).toEqual({ novos: [], som: null, ultimo: 20 });
  });

  it("lê a preferência guardada", () => {
    expect(lerPreferencia(null)).toBe("tudo");
    expect(lerPreferencia("urgentes")).toBe("urgentes");
    expect(lerPreferencia("nada")).toBe("nada");
    expect(lerPreferencia("x")).toBe("tudo");
  });
});

describe("textos do aviso", () => {
  it("mostra o prazo lido com quanto falta", () => {
    expect(textoDoPrazoDoAlerta(alerta().prazo, AGORA)).toEqual({ texto: "Prazo lido na mensagem: hoje às 16:00 (faltam 2 h 00 min)", passou: false, perto: false });
    expect(textoDoPrazoDoAlerta({ tipo: "prazo", em: "2026-12-14T17:30:00.000Z", trecho: "x" }, AGORA)).toMatchObject({ perto: true, passou: false });
    expect(textoDoPrazoDoAlerta({ tipo: "retorno", em: "2026-12-14T16:00:00.000Z", trecho: "x" }, AGORA)).toEqual({
      texto: "Retorno lido na mensagem: hoje às 13:00 (já passou)",
      passou: true,
      perto: false,
    });
  });

  it("prazo que não dá para calcular fica só com o trecho da mensagem", () => {
    expect(textoDoPrazoDoAlerta({ tipo: "prazo", em: null, trecho: "prazo de 3 dias úteis" }, AGORA)).toEqual({
      texto: 'Prazo lido na mensagem: "prazo de 3 dias úteis"',
      passou: false,
      perto: false,
    });
    expect(textoDoPrazoDoAlerta(null, AGORA)).toBeNull();
  });

  it("a notificação mostra o urgente mais novo e conta os outros", () => {
    const aviso = textoDoAviso([alerta({ id: 12, nivel: "importante", texto: "Bom dia a todos." }), alerta({ id: 11 })], AGORA);
    expect(aviso.titulo).toBe("Urgente: PE 90012/2026 · HOSPITAL UNIVERSITÁRIO");
    expect(aviso.corpo).toBe(
      "Senhor fornecedor, envie a proposta até as 16:00.\nPrazo lido na mensagem: hoje às 16:00 (faltam 2 h 00 min). Confira na mensagem.\nE mais 1 alerta novo.",
    );
    expect(aviso.oportunidadeId).toBe("op-1");
  });

  it("alertas de licitações diferentes: a notificação não aponta para uma só", () => {
    const aviso = textoDoAviso([alerta({ id: 12, nivel: "importante", prazo: null, texto: "Sessão aberta." }), alerta({ id: 11, nivel: "importante", oportunidadeId: "op-2" })], AGORA);
    expect(aviso.titulo).toMatch(/^Importante: /);
    expect(aviso.corpo).toBe("Sessão aberta.\nE mais 1 alerta novo.");
    expect(aviso.oportunidadeId).toBeNull();
    expect(textoDoAviso([], AGORA)).toEqual({ titulo: "", corpo: "", oportunidadeId: null, destino: { href: "/monitoramento", rotulo: "Abrir o chat" } });
  });

  it("corta mensagem comprida", () => {
    const aviso = textoDoAviso([alerta({ texto: "a".repeat(400), prazo: null })], AGORA);
    expect(aviso.corpo).toHaveLength(160);
    expect(aviso.corpo.endsWith("…")).toBe(true);
  });

  it("põe os urgentes abertos na frente do título da aba, sem acumular", () => {
    expect(tituloDaAba("Quadro | Licita Saúde", 2)).toBe("(2) Quadro | Licita Saúde");
    expect(tituloDaAba("(2) Quadro | Licita Saúde", 3)).toBe("(3) Quadro | Licita Saúde");
    expect(tituloDaAba("(3) Quadro | Licita Saúde", 0)).toBe("Quadro | Licita Saúde");
    expect(tituloDaAba("Quadro", 120)).toBe("(99+) Quadro");
    expect(tituloDaAba("(99+) Quadro", 0)).toBe("Quadro");
  });
});

describe("lerPalavras", () => {
  it("aceita uma por linha ou separadas por vírgula, sem repetir", () => {
    expect(lerPalavras("amostra\n  duplo   J , catálogo;AMOSTRA\n\n")).toEqual({ palavras: ["amostra", "duplo J", "catálogo"], erro: null });
    expect(lerPalavras("")).toEqual({ palavras: [], erro: null });
  });

  it("recusa palavra curta ou comprida demais e mais de 30", () => {
    expect(lerPalavras("ok").erro).toContain("curta demais");
    expect(lerPalavras("x".repeat(41)).erro).toContain("comprida demais");
    const muitas = Array.from({ length: 31 }, (_, i) => `palavra${i}`).join("\n");
    expect(lerPalavras(muitas).erro).toContain("até 30");
    expect(lerPalavras(Array.from({ length: 30 }, (_, i) => `palavra${i}`).join(",")).erro).toBeNull();
  });
});
