import { describe, expect, it } from "vitest";

import { ErroPncp } from "./pncp";
import { lerPublicadores, type PublicadorPendente, type RepositorioDePublicadores } from "./publicador-leitura";

function compra(n: number): PublicadorPendente {
  return { compra_id: `c${n}`, orgao_cnpj: "82951245000169", ano: 2026, sequencial: n };
}

/** Fila em memória: o que foi gravado sai da fila, como no banco. */
function repositorio(compras: PublicadorPendente[]) {
  const gravadas = new Map<string, string | null>();
  const repo: RepositorioDePublicadores = {
    async pendentes(limite) {
      const fila = compras.filter((c) => !gravadas.has(c.compra_id));
      return { restantes: fila.length, compras: fila.slice(0, limite) };
    },
    async gravar(id, nome) {
      gravadas.set(id, nome);
    },
  };
  return { repo, gravadas };
}

const OPCOES = { tempoMaximoMs: 60_000, maxCompras: 1000, paralelas: 2, lote: 2 };

describe("quem publicou no PNCP", () => {
  it("consulta a fila inteira, em lotes, e grava o nome sem espaços sobrando", async () => {
    const { repo, gravadas } = repositorio([1, 2, 3, 4, 5].map(compra));
    const resumo = await lerPublicadores(
      { repositorio: repo, detalhe: async (_cnpj, _ano, seq) => ({ usuarioNome: seq === 2 ? "  Secretaria de   Estado da Saúde " : "IPM Sistemas" }) },
      OPCOES,
    );
    expect(resumo).toMatchObject({ consultadas: 5, comNome: 5, semNome: 0, erros: 0, restantes: 0 });
    expect(resumo.interrompida).toBeUndefined();
    expect(gravadas.get("c2")).toBe("Secretaria de Estado da Saúde");
    expect(gravadas.get("c5")).toBe("IPM Sistemas");
  });

  it("PNCP sem o nome, ou que não conhece a licitação (404): grava vazio e segue", async () => {
    const { repo, gravadas } = repositorio([1, 2, 3].map(compra));
    const resumo = await lerPublicadores(
      {
        repositorio: repo,
        detalhe: async (_cnpj, _ano, seq) => {
          if (seq === 1) throw new ErroPncp("HTTP 404", "https://pncp.gov.br/x", 404);
          if (seq === 2) return { usuarioNome: "   " };
          return undefined;
        },
      },
      OPCOES,
    );
    expect(resumo).toMatchObject({ consultadas: 3, comNome: 0, semNome: 3, erros: 0 });
    expect([...gravadas.values()]).toEqual([null, null, null]);
  });

  it("falha passageira não é gravada: a licitação continua na fila para a próxima vez", async () => {
    const { repo, gravadas } = repositorio([1, 2, 3].map(compra));
    const mensagens: string[] = [];
    const resumo = await lerPublicadores(
      {
        repositorio: repo,
        detalhe: async (_cnpj, _ano, seq) => {
          if (seq === 2) throw new ErroPncp("HTTP 500", "https://pncp.gov.br/x", 500);
          return { usuarioNome: "Betha Sistemas" };
        },
        registrar: (m) => mensagens.push(m),
      },
      { ...OPCOES, paralelas: 1 },
    );
    expect(resumo).toMatchObject({ consultadas: 2, erros: 1, restantes: 1 });
    expect(gravadas.has("c2")).toBe(false);
    expect(mensagens[0]).toContain("82951245000169/2026/2");
  });

  it("para depois de três falhas seguidas, sem insistir no PNCP fora do ar", async () => {
    const { repo, gravadas } = repositorio(Array.from({ length: 20 }, (_, i) => compra(i + 1)));
    let chamadas = 0;
    const resumo = await lerPublicadores(
      {
        repositorio: repo,
        detalhe: async () => {
          chamadas++;
          throw new ErroPncp("HTTP 429", "https://pncp.gov.br/x", 429);
        },
      },
      { ...OPCOES, paralelas: 1, lote: 10 },
    );
    expect(chamadas).toBe(3);
    expect(gravadas.size).toBe(0);
    expect(resumo.interrompida).toBe("o PNCP falhou várias vezes seguidas");
    expect(resumo.restantes).toBe(20);
  });

  it("respeita o máximo da execução e o tempo", async () => {
    const { repo } = repositorio(Array.from({ length: 10 }, (_, i) => compra(i + 1)));
    const detalhe = async () => ({ usuarioNome: "IPM Sistemas" });
    const noMaximo = await lerPublicadores({ repositorio: repo, detalhe }, { ...OPCOES, paralelas: 1, maxCompras: 3 });
    expect(noMaximo).toMatchObject({ consultadas: 3, restantes: 7, interrompida: "chegou ao máximo desta execução" });

    let relogio = 0;
    const noTempo = await lerPublicadores(
      { repositorio: repo, detalhe, agora: () => (relogio += 400) },
      { ...OPCOES, paralelas: 1, tempoMaximoMs: 1000 },
    );
    expect(noTempo.interrompida).toBe("o tempo acabou");
    expect(noTempo.consultadas).toBeLessThan(7);
  });
});
