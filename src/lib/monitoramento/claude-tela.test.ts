import { describe, expect, it } from "vitest";

import { codigoDaTarefa, lerEnvio, lerTarefa, textoDoEnvio } from "./claude-tela";

const TAREFA = "https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOPQRSTUVW/fire";
const CHAVE = "chave-da-tarefa-com-mais-de-vinte-letras";
const AGORA = new Date("2026-12-14T17:05:00Z");

describe("lerEnvio", () => {
  it("sem situação conhecida não há envio", () => {
    expect(lerEnvio(null, null, null, null)).toBeNull();
    expect(lerEnvio("outra", "2026-12-14T17:00:00Z", null, null)).toBeNull();
  });

  it("só aceita como link a sessão que é mesmo do Claude, e só de envio aceito", () => {
    expect(lerEnvio("enviado", "2026-12-14T17:00:00Z", "https://claude.ai/code/session_01X", null)?.sessaoUrl).toBe("https://claude.ai/code/session_01X");
    expect(lerEnvio("enviado", null, "https://exemplo.com/x", null)?.sessaoUrl).toBeNull();
    expect(lerEnvio("enviado", null, "javascript:alert(1)", null)?.sessaoUrl).toBeNull();
    expect(lerEnvio("falhou", null, "https://claude.ai/code/session_01X", " erro ")).toEqual({ situacao: "falhou", em: null, sessaoUrl: null, erro: "erro" });
  });
});

describe("textoDoEnvio", () => {
  it("diz a hora do envio, o erro ou que está enviando", () => {
    expect(textoDoEnvio({ situacao: "enviado", em: "2026-12-14T17:02:10Z", sessaoUrl: null, erro: null }, AGORA)).toEqual({ texto: "Enviado ao Claude às 14:02:10", tom: "ok" });
    expect(textoDoEnvio({ situacao: "enviado", em: "2026-12-13T17:02:10Z", sessaoUrl: null, erro: null }, AGORA).texto).toBe("Enviado ao Claude às 13/12 14:02:10");
    expect(textoDoEnvio({ situacao: "pendente", em: "2026-12-14T17:04:50Z", sessaoUrl: null, erro: null }, AGORA)).toEqual({ texto: "Enviando ao Claude…", tom: "andamento" });
    expect(textoDoEnvio({ situacao: "falhou", em: null, sessaoUrl: null, erro: "O Claude recusou a chave de disparo." }, AGORA)).toEqual({
      texto: "Envio ao Claude falhou: O Claude recusou a chave de disparo.",
      tom: "erro",
    });
    expect(textoDoEnvio({ situacao: "limite", em: null, sessaoUrl: null, erro: "Limite de 20 disparos por hora." }, AGORA).texto).toBe("Não enviado ao Claude: Limite de 20 disparos por hora.");
  });
});

describe("lerTarefa", () => {
  it("aceita o endereço de disparo com a chave, tirando os espaços das pontas", () => {
    expect(lerTarefa(`  ${TAREFA} `, ` ${CHAVE} `, null)).toEqual({ endereco: TAREFA, chave: CHAVE });
  });

  it("recusa endereço que não é o de disparo de uma tarefa do Claude", () => {
    for (const endereco of ["", "claude.ai/code/routines", "https://claude.ai/code/routines/trig_01ABCDEFGH", "https://exemplo.com/v1/claude_code/routines/trig_01ABCDEFGH/fire", `${TAREFA}/`]) {
      expect(lerTarefa(endereco, CHAVE, null), endereco).toHaveProperty("erro");
    }
  });

  it("a chave pode ficar em branco só quando já há uma guardada para o mesmo endereço", () => {
    expect(lerTarefa(TAREFA, "", { endereco: TAREFA })).toEqual({ endereco: TAREFA, chave: null });
    expect(lerTarefa(TAREFA, "", null)).toEqual({ erro: "Informe a chave de disparo da tarefa." });
    expect(lerTarefa(TAREFA, "  ", { endereco: TAREFA.replace("trig_01", "trig_02") })).toEqual({ erro: "Ao trocar o endereço, informe a chave de disparo da nova tarefa." });
  });

  it("recusa chave curta ou com espaço no meio", () => {
    expect(lerTarefa(TAREFA, "curta", null)).toHaveProperty("erro");
    expect(lerTarefa(TAREFA, "chave com espaço no meio dela toda", null)).toHaveProperty("erro");
  });
});

describe("codigoDaTarefa", () => {
  it("encurta o código da tarefa", () => {
    expect(codigoDaTarefa(TAREFA)).toBe("trig_01AB…TUVW");
    expect(codigoDaTarefa("https://api.anthropic.com/v1/claude_code/routines/trig_curto/fire")).toBe("trig_curto");
    expect(codigoDaTarefa("outra coisa")).toBe("");
  });
});
