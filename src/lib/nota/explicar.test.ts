import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { lerConfiguracaoDaNota } from "./configuracao";
import { explicarNota, formatarNota, lerNotaGravada } from "./explicar";
import { calcularNota, type ItemParaNota } from "./nota";

const config = lerConfiguracaoDaNota(JSON.parse(readFileSync("config/busca_urologia.json", "utf8")));
const item = (numero: number, descricao: string, extras: Partial<ItemParaNota> = {}): ItemParaNota => ({ numero, descricao, ...extras });

/** Como a triagem grava: a nota, o segmento e as faixas, passando por JSON. */
function gravada(objeto: string, itens: ItemParaNota[], termosDoEdital: string[] | null = null) {
  const detalhes = calcularNota(config, { objeto, itens, termosDoEdital });
  return lerNotaGravada(JSON.parse(JSON.stringify({ segmento_id: "seg", faixas: config.faixas, ...detalhes })));
}

describe("explicação da nota", () => {
  it("lê o que a triagem gravou e recusa o que não é uma nota", () => {
    expect(gravada("Material para urologia", [item(1, "INTRODUTOR URETERAL, 12 FR")])).toMatchObject({ segmento_id: "seg", faixa: "alta" });
    expect(lerNotaGravada(null)).toBeNull();
    expect(lerNotaGravada({ nota: 10 })).toBeNull();
    expect(lerNotaGravada("texto")).toBeNull();
  });

  it("uma linha por camada: objeto, tipos de produto, variedade e edital", () => {
    const nota = gravada(
      "Aquisição de materiais para urologia",
      [
        item(1, "ENDOPRÓTESE LUMINAL, ureteral, duplo J"),
        item(2, "ENDOPRÓTESE LUMINAL, biliar"),
        item(3, "INTRODUTOR URETERAL"),
        item(4, "EVACUADOR DE ELLIK"),
        item(5, "SERINGA 10 ML"),
      ],
      ["duplo j", "holmio"],
    )!;
    const linhas = explicarNota(nota);
    expect(linhas[0]).toMatchObject({ pontos: 30, texto: "O objeto da licitação fala do segmento" });
    expect(linhas[0].detalhe).toContain("“urolog”");
    const endoprotese = linhas.find((l) => l.texto === "Itens de “endoprotese luminal”")!;
    expect(endoprotese.pontos).toBe(8);
    expect(endoprotese.detalhe).toContain("item 1");
    expect(endoprotese.detalhe).toContain("item 2 de outra área");
    expect(linhas.some((l) => l.texto.startsWith("Variedade: 3 tipos") && l.pontos === 5)).toBe(true);
    const edital = linhas.find((l) => l.texto.startsWith("O texto do edital"))!;
    expect(edital).toMatchObject({ pontos: 4, detalhe: "“duplo j”, “holmio”." });
    // A soma das linhas é a nota.
    expect(linhas.reduce((soma, l) => soma + (l.pontos ?? 0), 0)).toBe(nota.nota);
  });

  it("edital não lido não é dado como lido sem achados", () => {
    const outros = [item(2, "SERINGA 10 ML"), item(3, "LUVA CIRÚRGICA")];
    const linhas = explicarNota(gravada("Material hospitalar", [item(1, "INTRODUTOR URETERAL"), ...outros])!);
    expect(linhas.find((l) => l.texto === "Edital ainda não lido")).toMatchObject({ pontos: null });
    expect(linhas[0]).toMatchObject({ pontos: 0, texto: "O objeto da licitação não cita o segmento" });
    const lido = explicarNota(gravada("Material hospitalar", [item(1, "INTRODUTOR URETERAL"), ...outros], [])!);
    expect(lido.at(-1)).toMatchObject({ pontos: 0, texto: "A leitura automática não achou termos do segmento no texto do edital" });
  });

  it("explica os rebaixamentos e o caso só de serviço", () => {
    const exclusivos = explicarNota(
      gravada("Material para urologia", [
        item(1, "INTRODUTOR URETERAL", { exclusivoMeEpp: true }),
        item(2, "EVACUADOR DE ELLIK", { exclusivoMeEpp: true }),
      ])!,
    );
    const linha = exclusivos.find((l) => l.texto.includes("exclusiva para ME/EPP"))!;
    expect(linha.pontos).toBe(-8);
    expect(linha.detalhe).toContain("2 de 2");

    const servico = explicarNota(gravada("Serviços de urologia", [item(1, "Consulta em urologia", { servico: true })])!);
    expect(servico).toHaveLength(1);
    expect(servico[0].texto).toContain("serviço");
  });

  it("explica o piso pela maioria dos itens, e a soma das linhas continua sendo a nota", () => {
    const unico = gravada("KIT PARA ACESSO PERCUTANEO", [item(1, "CONJUNTO NEFROSTOMIA PERCUTÂNEA, 6 FR")])!;
    expect(unico).toMatchObject({ nota: 20, faixa: "revisar" });
    const linhas = explicarNota(unico);
    expect(linhas.at(-1)).toMatchObject({ pontos: 13, texto: "O único item de material é do segmento" });
    expect(linhas.at(-1)?.detalhe).toContain("mínimo de “revisar”");
    expect(linhas.reduce((soma, l) => soma + (l.pontos ?? 0), 0)).toBe(20);

    const dois = explicarNota(gravada("Insumos", [item(1, "INTRODUTOR URETERAL"), item(2, "EVACUADOR DE ELLIK"), item(3, "SERINGA")])!);
    expect(dois.at(-1)).toMatchObject({ pontos: 2, texto: "2 dos 3 itens de material são do segmento" });
    // Quem já passou da linha não ganha a explicação.
    const alta = explicarNota(gravada("Material para urologia", [item(1, "INTRODUTOR URETERAL")])!);
    expect(alta.some((l) => l.texto.includes("itens de material") || l.texto.includes("único item"))).toBe(false);
  });

  it("nota gravada antes do piso (sem o campo) continua sendo lida", () => {
    const detalhes = JSON.parse(JSON.stringify(calcularNota(config, { objeto: "Material para urologia", itens: [item(1, "INTRODUTOR URETERAL")] })));
    delete detalhes.maioria;
    const antiga = lerNotaGravada({ segmento_id: "seg", faixas: config.faixas, ...detalhes });
    expect(antiga).toMatchObject({ nota: 40, faixa: "alta" });
    expect(explicarNota(antiga!).length).toBeGreaterThan(0);
  });

  it("muitos itens: mostra os primeiros e conta o resto", () => {
    const itens = Array.from({ length: 12 }, (_, i) => item(i + 1, "INTRODUTOR URETERAL, 12 FR"));
    const linhas = explicarNota(gravada("Material hospitalar", itens)!);
    expect(linhas.find((l) => l.texto === "Itens de “introdutor ureteral”")?.detalhe).toBe("itens 1, 2, 3, 4, 5, 6, 7, 8 e mais 4.");
  });

  it("formata a nota com vírgula", () => {
    expect(formatarNota(64)).toBe("64");
    expect(formatarNota(12.5)).toBe("12,5");
  });
});
