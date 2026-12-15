// A nota nos 20 pregões reais do relatório de palavras-chave (14/12/2026), de que a empresa
// participou. Os dados vêm do PNCP (objeto, todos os itens e trechos do edital) e ficam em
// fixtures/pregoes-do-relatorio.json; para baixar de novo: pnpm nota:referencia.
// O teste mostra a nota de cada um. Meta do dono do projeto: pelo menos 18 de 20 em "alta"
// ou "revisar".

import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { lerConfiguracaoDaNota } from "./configuracao";
import { calcularNota } from "./nota";

type Pregao = {
  pregao: string;
  uf: string | null;
  objeto: string | null;
  itens: { numero: number; descricao: string; beneficio: string | null }[];
  trechosDoEdital: string[];
};

const config = lerConfiguracaoDaNota(JSON.parse(readFileSync("config/busca_urologia.json", "utf8")));
const pregoes = JSON.parse(readFileSync("src/lib/nota/fixtures/pregoes-do-relatorio.json", "utf8")) as Pregao[];

const notas = pregoes.map((p) => ({
  pregao: p,
  completa: calcularNota(config, { objeto: p.objeto, itens: p.itens, textoDoEdital: p.trechosDoEdital.join("\n") }),
  semEdital: calcularNota(config, { objeto: p.objeto, itens: p.itens, textoDoEdital: null }),
}));

describe("nota nos 20 pregões do relatório", () => {
  it("mostra a nota de cada pregão", () => {
    const linhas = notas.map(({ pregao, completa, semEdital }) => {
      const pdm = completa.pdms.reduce((soma, x) => soma + x.pontos, 0);
      return [
        pregao.pregao.padEnd(18),
        pregao.uf ?? "--",
        String(completa.nota).padStart(5),
        completa.faixa.padEnd(9),
        `objeto ${String(completa.objeto.pontos).padStart(2)}`,
        `itens ${String(pdm + completa.bonusDeVariedade).padStart(3)} (${completa.pdmsQueContam} nomes)`,
        `edital ${String(completa.edital.pontos).padStart(2)}`,
        `ME/EPP ${completa.exclusivos.pontos}`,
        `| sem o edital: ${semEdital.nota} ${semEdital.faixa}`,
      ].join("  ");
    });
    console.log(`\nNota dos 20 pregões do relatório (alta >= ${config.faixas.alta}, revisar >= ${config.faixas.revisar}):\n${linhas.join("\n")}\n`);
    expect(notas).toHaveLength(20);
  });

  it("pelo menos 18 de 20 ficam em alta ou revisar", () => {
    const aproveitados = notas.filter((n) => n.completa.faixa !== "descartar");
    expect(aproveitados.length).toBeGreaterThanOrEqual(18);
  });

  it("antes de o edital ser lido, pelo menos 18 de 20 já aparecem", () => {
    const aproveitados = notas.filter((n) => n.semEdital.faixa !== "descartar");
    expect(aproveitados.length).toBeGreaterThanOrEqual(18);
  });

  it("os pregões de objeto genérico são achados pelos nomes dos itens", () => {
    // Hospital das Clínicas da UFMG: "consignação de OPME para bloco cirúrgico".
    const hc = notas.find((n) => n.pregao.pregao === "155021-90083/2025")!;
    expect(hc.completa.objeto.fortes).toEqual([]);
    expect(hc.completa.pdmsQueContam).toBeGreaterThanOrEqual(3);
    expect(hc.completa.faixa).toBe("alta");
  });

  it("sistema extrator de cálculo biliar não conta como urologia", () => {
    // SESA do Ceará 880/2026, itens 1 e 2: "montado em cateter triplo lúmen".
    const sesa = notas.find((n) => n.pregao.pregao === "943001-880/2026")!;
    const extrator = sesa.completa.pdms.find((x) => x.nome === "sistema extrator")!;
    expect(extrator.situacao).toBe("excluido");
    expect(extrator.pontos).toBe(0);
  });
});
