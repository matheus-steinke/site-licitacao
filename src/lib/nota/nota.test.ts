import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { lerConfiguracaoDaNota } from "./configuracao";
import { calcularNota, faixaDaNota, type ItemParaNota } from "./nota";
import { contemInicioDePalavra, normalizarParaNota, semPrefixoDeLote, trechosEmVolta } from "./texto";

const bruta = JSON.parse(readFileSync("config/busca_urologia.json", "utf8"));
const config = lerConfiguracaoDaNota(bruta);

const item = (numero: number, descricao: string, beneficio: string | null = "Não se aplica"): ItemParaNota => ({ numero, descricao, beneficio });
const nota = (objeto: string, itens: ItemParaNota[], textoDoEdital: string | null = null, empresaMeEpp = false) =>
  calcularNota(config, { objeto, itens, textoDoEdital }, { empresaMeEpp });

describe("texto da nota", () => {
  it("normaliza: minúsculas, sem acento, p, vira p/", () => {
    expect(normalizarParaNota("  Sistema p, correção da  Incontinência URINÁRIA ")).toBe("sistema p/ correcao da incontinencia urinaria");
    expect(normalizarParaNota("Probe P/ Litotripsia")).toBe("probe p/ litotripsia");
    expect(normalizarParaNota('Fio guia 0,014"')).toBe('fio guia 0,014"');
  });

  it("o termo vale como começo de palavra", () => {
    expect(contemInicioDePalavra("materiais para urologia", "urolog")).toBe(true);
    expect(contemInicioDePalavra("insumos urologicos", "urolog")).toBe(true);
    expect(contemInicioDePalavra("glandula adrenal", "renal")).toBe(false);
    expect(contemInicioDePalavra("calculo renal ou ureteral", "renal")).toBe(true);
    expect(contemInicioDePalavra("neurologia", "urolog")).toBe(false);
  });

  it("tira o prefixo de lote da descrição", () => {
    expect(semPrefixoDeLote("lote 1 - sistema extrator")).toBe("sistema extrator");
    expect(semPrefixoDeLote("(l3) fio guia")).toBe("fio guia");
    expect(semPrefixoDeLote("grupo 12: dilatador")).toBe("dilatador");
    expect(semPrefixoDeLote("item unico")).toBe("item unico");
  });

  it("guarda um trecho em volta de cada termo, sem começar no meio de uma palavra", () => {
    const texto = "glandula suprarrenal e depois cateter duplo j de poliuretano";
    expect(trechosEmVolta(texto, ["duplo j", "amplatz"], 10)).toEqual(["cateter duplo j de poliur"]);
    const trechos = trechosEmVolta(`${"x".repeat(50)} suprarrenal litotripsia`, ["litotri"], 6);
    expect(contemInicioDePalavra(trechos.join("\n"), "renal")).toBe(false);
  });
});

describe("camada 1: objeto", () => {
  it("termo forte soma 30 e termo médio soma 10", () => {
    expect(nota("Aquisição de materiais para UROLOGIA", []).objeto).toEqual({ fortes: ["urolog"], medios: [], pontos: 30 });
    expect(nota("Aquisição de OPME para clínicas especializadas", []).objeto.pontos).toBe(10);
    expect(nota("OPME de urologia e endoscopia", []).objeto.pontos).toBe(40);
    expect(nota("Material de expediente", []).nota).toBe(0);
  });
});

describe("camada 2: nomes-padrão dos itens", () => {
  it("nome que não exige confirmação conta só pelo nome", () => {
    const r = nota("", [item(1, "Introdutor Ureteral")]);
    expect(r.pdms).toMatchObject([{ nome: "introdutor ureteral", situacao: "confirmado", pontos: 10 }]);
    expect(r.nota).toBe(10);
  });

  it("descritivo com termo de confirmação conta; com termo de exclusão não conta", () => {
    const duploJ = nota("", [item(1, "Endoprótese Luminal Tipo: Stent, Tipo Uso: Ureteral, Formato: Duplo J (Pigtail)")]);
    expect(duploJ.pdms[0]).toMatchObject({ situacao: "confirmado", pontos: 8 });
    expect(duploJ.pdms[0].termos).toEqual(["ureteral", "duplo j"]);

    const biliar = nota("", [item(1, "Endoprótese Luminal Tipo: Stent, Tipo Uso: Biliar, Material: Nitinol")]);
    expect(biliar.pdms[0]).toMatchObject({ situacao: "excluido", pontos: 0 });
    expect(biliar.exclusao).toEqual({ excluidos: 1, confirmados: 0, pontos: -10 });
    expect(biliar.nota).toBe(-10);
  });

  it("a exclusão vale mesmo quando também há termo de confirmação", () => {
    const r = nota("", [item(1, "Sistema Extrator material: nitinol, adicionais: montado em cateter triplo lúmen, aplicação: cálculos biliares")]);
    expect(r.pdms[0].situacao).toBe("excluido");
  });

  it("descritivo sem confirmação nem exclusão não soma", () => {
    const r = nota("", [item(1, "Cateter Vias Urinárias modelo: nelaton, material: pvc, calibre: 12 fr")]);
    expect(r.pdms[0]).toMatchObject({ situacao: "sem_confirmacao", pontos: 0 });
    expect(r.nota).toBe(0);
  });

  it("só o nome (item do Compras.gov.br) conta com o peso configurado", () => {
    const r = nota("", [item(1, "Sistema extrator")]);
    expect(r.pdms[0]).toMatchObject({ situacao: "sem_descritivo", pontos: 8 });

    const metade = lerConfiguracaoDaNota({ ...bruta, pontuacao: { ...bruta.pontuacao, pdm_sem_descritivo: 0.5 } });
    expect(calcularNota(metade, { objeto: "", itens: [item(1, "Sistema extrator")] }).pdms[0].pontos).toBe(4);
  });

  it("cada nome soma uma vez, pela melhor situação entre os itens", () => {
    const r = nota("", [
      item(1, "Sistema Extrator aplicação: cálculos biliares"),
      item(2, "Sistema Extrator material: nitinol, tipo: dormia c/ cesta c/ 4 fios"),
      item(3, "Sistema Extrator material: nitinol, aplicação: p/ cálculo renal ou ureteral"),
    ]);
    expect(r.pdms).toHaveLength(1);
    expect(r.pdms[0]).toMatchObject({ situacao: "confirmado", pontos: 8 });
    expect(r.pdms[0].itens).toMatchObject({ confirmado: [2, 3], excluido: [1] });
    expect(r.exclusao.pontos).toBe(0);
  });

  it("o nome precisa estar no começo da descrição e ser a palavra inteira", () => {
    expect(nota("", [item(1, "Cateter balão c/ fio guia e dilatador")]).pdms.map((x) => x.nome)).toEqual(["cateter balao"]);
    expect(nota("", [item(1, "Dilatadores esofágicos")]).pdms).toEqual([]);
    expect(nota("", [item(1, "LOTE 2 - Evacuador de Ellik c/ adaptador")]).pdms[0].nome).toBe("evacuador de ellik");
    expect(nota("", [item(1, "Probe p, litotripsia (intracorpórea)")]).pdms[0].nome).toBe("probe p/ litotripsia");
  });

  it("três nomes distintos ou mais ganham o bônus", () => {
    const dois = nota("", [item(1, "Introdutor ureteral"), item(2, "Evacuador de Ellik")]);
    expect(dois.bonusDeVariedade).toBe(0);
    expect(dois.nota).toBe(18);
    const tres = nota("", [item(1, "Introdutor ureteral"), item(2, "Evacuador de Ellik"), item(3, "Fio guia")]);
    expect(tres.pdmsQueContam).toBe(3);
    expect(tres.bonusDeVariedade).toBe(5);
    expect(tres.nota).toBe(25);
  });
});

describe("camada 3: texto do edital", () => {
  it("cada termo comercial soma 2, até 10 termos", () => {
    const r = nota("", [], "Cateter DUPLO J (pigtail), kit de nefrostomia e fibra laser para Holmium.");
    expect(r.edital).toEqual({ lido: true, termos: ["duplo j", "pigtail", "nefrostom", "fibra laser", "holmium"], pontos: 10 });
    const todos = nota("", [], config.editalConfirma.join(" ; "));
    expect(todos.edital.termos.length).toBe(config.editalConfirma.length);
    expect(todos.edital.pontos).toBe(20);
  });

  it("sem o texto do edital a camada não soma e fica marcada como não lida", () => {
    expect(nota("", [], null).edital).toEqual({ lido: false, termos: [], pontos: 0 });
    expect(nota("", [], "   ").edital.lido).toBe(false);
  });
});

describe("rebaixamentos e faixas", () => {
  const exclusivo = "Participação exclusiva para ME/EPP";

  it("rebaixa quando mais da metade dos itens que somam é exclusiva ME/EPP", () => {
    const r = nota("urologia", [item(1, "Introdutor ureteral", exclusivo), item(2, "Evacuador de Ellik", exclusivo), item(3, "Ureterorrenoscópio", "Sem benefício")]);
    expect(r.exclusivos).toEqual({ itens: 2, total: 3, pontos: -8 });
    expect(r.nota).toBe(30 + 28 + 5 - 8);
  });

  it("não rebaixa com metade ou menos, nem item exclusivo que não soma", () => {
    const r = nota("urologia", [item(1, "Introdutor ureteral", exclusivo), item(2, "Evacuador de Ellik", "Sem benefício"), item(3, "Luva cirúrgica", exclusivo)]);
    expect(r.exclusivos).toEqual({ itens: 1, total: 2, pontos: 0 });
  });

  it("empresa ME/EPP não é rebaixada", () => {
    const r = nota("urologia", [item(1, "Introdutor ureteral", exclusivo)], null, true);
    expect(r.exclusivos.pontos).toBe(0);
    expect(r.nota).toBe(40);
  });

  it("exclusão dominante: mais itens excluídos do que confirmados", () => {
    const r = nota("endoscopia", [
      item(1, "Sistema Extrator aplicação: cálculos biliares"),
      item(2, "Endoprótese Luminal tipo uso: biliar"),
      item(3, "Fio guia material: nitinol, revestimento: hidrofílico"),
    ]);
    expect(r.exclusao).toEqual({ excluidos: 2, confirmados: 1, pontos: -10 });
    expect(r.nota).toBe(10 + 2 - 10);
  });

  it("faixas: alta a partir de 40, revisar a partir de 20", () => {
    expect(faixaDaNota(40, config.faixas)).toBe("alta");
    expect(faixaDaNota(39.5, config.faixas)).toBe("revisar");
    expect(faixaDaNota(20, config.faixas)).toBe("revisar");
    expect(faixaDaNota(19, config.faixas)).toBe("descartar");
  });
});

describe("configuração", () => {
  it("o arquivo config/busca_urologia.json é válido e fica normalizado", () => {
    expect(config.segmento).toBe("urologia");
    expect(config.pdms.map((x) => x.nome)).toContain("fibra optica - uso medico");
    expect(config.pdms.find((x) => x.nome === "introdutor ureteral")).toEqual({ nome: "introdutor ureteral", peso: 10, confirma: null, exclui: [] });
    expect(config.beneficioQueRebaixa).toBe("exclusiva");
    expect(config.pesoDoRebaixamento).toBe(-8);
  });

  it("aceita termos com acento e maiúsculas", () => {
    const c = lerConfiguracaoDaNota({ ...bruta, objeto_forte: ["UROLÓG", "Cálculo Renal"] });
    expect(c.objetoForte).toEqual(["urolog", "calculo renal"]);
  });

  it("recusa configuração errada dizendo onde está o problema", () => {
    expect(() => lerConfiguracaoDaNota({ ...bruta, faixas: { alta: 10, revisar: 20 } })).toThrow(/faixas/);
    expect(() => lerConfiguracaoDaNota({ ...bruta, pdm: { "fio guia": { peso: "dois" } } })).toThrow(/pdm\.fio guia\.peso/);
    expect(() => lerConfiguracaoDaNota({})).toThrow(/Configuração da nota inválida/);
  });
});
