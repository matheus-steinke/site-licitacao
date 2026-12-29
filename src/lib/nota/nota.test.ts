import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { lerConfiguracaoDaNota, termosDeDescoberta } from "./configuracao";
import { avaliarItem, calcularNota, faixaDaNota, type ItemParaNota } from "./nota";
import { contemInicioDePalavra, normalizarParaNota, semPrefixoDeLote, trechosEmVolta } from "./texto";

const bruta = JSON.parse(readFileSync("config/busca_urologia.json", "utf8"));
const comPiso = lerConfiguracaoDaNota(bruta);
// As camadas são conferidas sem o piso pela maioria dos itens (que tem os testes dele, abaixo).
const config = lerConfiguracaoDaNota({ ...bruta, pontuacao: { ...bruta.pontuacao, maioria_dos_itens: 0 } });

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

describe("camada 2: termos comerciais no item de texto livre", () => {
  it("item que cita o termo comercial conta para o nome-padrão correspondente", () => {
    const r = nota("", [item(1, "CATETER URETERAL DUPLO J 6FR X 26CM, POLIURETANO"), item(2, "Bainha de acesso ureteral 12/14 Fr")]);
    expect(r.pdms.map((x) => [x.nome, x.situacao, x.pontos])).toEqual([
      ["introdutor ureteral", "confirmado", 10],
      ["endoprotese luminal", "confirmado", 8],
    ]);
    expect(r.itensQueContam).toEqual([1, 2]);
    // "duplo j" (peso 8) vence "cateter ureteral" (peso 6): o item conta uma vez só.
    expect(avaliarItem(config, "Cateter ureteral duplo J")).toMatchObject({ situacao: "confirmado", porTermoComercial: true, termos: ["duplo j"] });
  });

  it("o termo de exclusão do mesmo nome-padrão tira o item", () => {
    const r = nota("", [item(1, "Cesta extratora de cálculos para CPRE, via biliar")]);
    expect(r.pdms[0]).toMatchObject({ nome: "sistema extrator", situacao: "excluido", pontos: 0 });
    expect(r.itensQueContam).toEqual([]);
  });

  it("o termo comercial confirma o item que começa pelo nome-padrão", () => {
    expect(avaliarItem(config, "Endoprótese luminal, tipo: duplo jota, 6 FR")).toMatchObject({ situacao: "confirmado", porTermoComercial: false });
    // Nome-padrão de um, termo comercial de outro: vale o termo comercial.
    expect(avaliarItem(config, "Cateter vias urinárias, modelo duplo J")).toMatchObject({
      regra: { nome: "endoprotese luminal" },
      situacao: "confirmado",
      porTermoComercial: true,
    });
  });

  it("item sem nome-padrão nem termo comercial não entra", () => {
    expect(avaliarItem(config, "Sonda de Foley 2 vias nº 16")).toBeNull();
    expect(avaliarItem(config, "Cateter guia Amplatz Left para hemodinâmica")).toBeNull();
  });

  it("termos para a busca do PNCP: nomes-padrão, objeto e comerciais com mais de uma palavra", () => {
    const termos = termosDeDescoberta(config);
    expect(termos).toEqual(expect.arrayContaining(["urologia", "cálculo renal", "sistema extrator", "duplo j", "bainha de acesso ureteral"]));
    expect(termos).not.toContain("ellik");
    expect(termos).not.toContain("probe p/ litotripsia");
    expect(new Set(termos).size).toBe(termos.length);
  });
});

describe("licitação só de serviço", () => {
  const servico = (numero: number, descricao: string): ItemParaNota => ({ numero, descricao, servico: true });

  it("não recebe nota quando todos os itens são serviço", () => {
    const r = nota("Serviços médicos em urologia e litotripsia", [servico(1, "Consulta em urologia"), servico(2, "Litotripsia extracorpórea")]);
    expect(r).toMatchObject({ nota: 0, faixa: "descartar", soServico: true });
    expect(r.objeto.pontos).toBe(30);
  });

  it("com algum material a nota vale, e o item de serviço não soma", () => {
    const r = nota("urologia", [servico(1, "Introdutor ureteral - locação"), item(2, "Evacuador de Ellik")]);
    expect(r.soServico).toBe(false);
    expect(r.pdms.map((x) => x.nome)).toEqual(["evacuador de ellik"]);
    expect(r.nota).toBe(38);
  });

  it("licitação ainda sem itens não é tratada como serviço", () => {
    expect(nota("urologia", []).soServico).toBe(false);
  });
});

describe("camada 3: texto do edital", () => {
  it("aceita os termos já achados pelo coletor no lugar do texto", () => {
    const r = calcularNota(config, { objeto: "", itens: [], termosDoEdital: ["Duplo J", "holmium", "termo que saiu da regra"] });
    expect(r.edital).toEqual({ lido: true, termos: ["duplo j", "holmium"], pontos: 4 });
    expect(calcularNota(config, { objeto: "", itens: [], termosDoEdital: [] }).edital).toEqual({ lido: true, termos: [], pontos: 0 });
    expect(calcularNota(config, { objeto: "", itens: [], termosDoEdital: null }).edital.lido).toBe(false);
  });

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

  it("o rebaixamento nunca tira da lista: para, no mínimo, na linha de revisar", () => {
    // 10 (objeto médio) + 10 + 5... sem rebaixar daria 26; com -8 cairia para 18 (descartar).
    const r = calcularNota(config, {
      objeto: "material médico hospitalar",
      itens: [{ numero: 1, descricao: "Introdutor ureteral", exclusivoMeEpp: true }, { numero: 2, descricao: "Cateter vias urinárias, ureteral", exclusivoMeEpp: true }],
    });
    expect(r.exclusivos).toEqual({ itens: 2, total: 2, pontos: -6 });
    expect(r).toMatchObject({ nota: 20, faixa: "revisar" });
    // Quem já estaria em descartar continua sendo rebaixado por inteiro.
    const baixa = calcularNota(config, { objeto: "", itens: [{ numero: 1, descricao: "Introdutor ureteral", exclusivoMeEpp: true }] });
    expect(baixa).toMatchObject({ nota: 2, faixa: "descartar" });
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

describe("piso pela maioria dos itens", () => {
  const piso = (objeto: string, itens: ItemParaNota[], extras: { itensDeMaterial?: number } = {}) =>
    calcularNota(comPiso, { objeto, itens, ...extras });
  const kit = "Conjunto Nefrostomia Percutânea diâmetro do cateter: cerca de 6 fr";

  it("o único item é do segmento: a nota sobe para a linha de revisar", () => {
    const r = piso("KIT PARA ACESSO PERCUTANEO", [item(1, kit)]);
    expect(r.maioria).toEqual({ itens: 1, total: 1, pontos: 13 });
    expect(r).toMatchObject({ nota: 20, faixa: "revisar" });
    // Sem o piso, o mesmo pregão ficava fora.
    expect(nota("KIT PARA ACESSO PERCUTANEO", [item(1, kit)])).toMatchObject({ nota: 7, faixa: "descartar", maioria: { pontos: 0 } });
  });

  it("vale com metade ou mais dos itens de material; abaixo disso, não", () => {
    const metade = piso("Insumos hospitalares", [item(1, kit), item(2, "Seringa 10 ml")]);
    expect(metade.maioria).toEqual({ itens: 1, total: 2, pontos: 13 });
    expect(metade.faixa).toBe("revisar");
    const umDeQuatro = piso("Insumos hospitalares", [item(1, kit), item(2, "Seringa 10 ml"), item(3, "Luva cirúrgica"), item(4, "Gaze")]);
    expect(umDeQuatro.maioria).toEqual({ itens: 1, total: 4, pontos: 0 });
    expect(umDeQuatro).toMatchObject({ nota: 7, faixa: "descartar" });
  });

  it("item de serviço não entra na conta, e licitação só de serviço continua sem nota", () => {
    const r = piso("Insumos", [item(1, kit), { numero: 2, descricao: "Instalação do equipamento", servico: true }]);
    expect(r.maioria).toMatchObject({ itens: 1, total: 1 });
    expect(r.faixa).toBe("revisar");
    const servico = piso("Serviços", [{ numero: 1, descricao: kit, servico: true }]);
    expect(servico).toMatchObject({ nota: 0, faixa: "descartar", maioria: { itens: 0, total: 0, pontos: 0 } });
  });

  it("só conta item confirmado: de outra área, sem confirmação ou só com o nome não contam", () => {
    expect(piso("", [item(1, "Endoprótese Luminal tipo uso: biliar")]).faixa).toBe("descartar");
    expect(piso("", [item(1, "Sistema Extrator material: aço")]).faixa).toBe("descartar");
    const soONome = piso("", [item(1, "Endoprótese Luminal")]);
    expect(soONome.pdms[0].situacao).toBe("sem_descritivo");
    expect(soONome).toMatchObject({ nota: 8, faixa: "descartar", maioria: { itens: 0 } });
  });

  it("nome que outras áreas também compram (peso abaixo do mínimo) não conta", () => {
    const fioGuia = piso("FIOS-GUIA", [item(1, "Fio Guia aplicação: vascular, material: nitinol, revestimento: hidrofílico, diâmetro: 0,035")]);
    expect(fioGuia.pdms[0]).toMatchObject({ nome: "fio guia", situacao: "confirmado" });
    expect(fioGuia).toMatchObject({ nota: 2, faixa: "descartar", maioria: { itens: 0, total: 1, pontos: 0 } });
    expect(piso("", [item(1, "Introdutor Percutâneo tipo: arterial")]).faixa).toBe("descartar");
    // Sem o peso mínimo na regra, todo nome confirmado conta.
    const semMinimo = lerConfiguracaoDaNota({ ...bruta, pontuacao: { ...bruta.pontuacao, maioria_peso_minimo: undefined } });
    expect(calcularNota(semMinimo, { objeto: "", itens: [item(1, "Introdutor Percutâneo tipo: arterial")] }).faixa).toBe("revisar");
  });

  it("a conta é sobre a licitação inteira, mesmo quando parte dos itens foi tirada antes", () => {
    expect(piso("", [item(1, kit)], { itensDeMaterial: 4 })).toMatchObject({ faixa: "descartar", maioria: { itens: 1, total: 4, pontos: 0 } });
    expect(piso("", [item(1, kit)], { itensDeMaterial: 2 }).faixa).toBe("revisar");
  });

  it("é a última conta: segura em revisar mesmo com o desconto de ME/EPP, e não mexe em quem já passou", () => {
    const exclusiva = piso("", [{ numero: 1, descricao: "Introdutor ureteral", exclusivoMeEpp: true }]);
    expect(exclusiva.exclusivos.pontos).toBe(-8);
    expect(exclusiva).toMatchObject({ nota: 20, faixa: "revisar", maioria: { pontos: 18 } });
    const alta = piso("Material para urologia", [item(1, "Introdutor ureteral")]);
    expect(alta).toMatchObject({ nota: 40, faixa: "alta", maioria: { itens: 1, total: 1, pontos: 0 } });
  });
});

describe("configuração", () => {
  it("o arquivo config/busca_urologia.json é válido e fica normalizado", () => {
    expect(comPiso.pontuacao).toMatchObject({ maioria_dos_itens: 0.5, maioria_peso_minimo: 3 });
    expect(config.segmento).toBe("urologia");
    expect(config.pdms.map((x) => x.nome)).toContain("fibra optica - uso medico");
    expect(config.pdms.find((x) => x.nome === "introdutor ureteral")).toEqual({
      nome: "introdutor ureteral",
      peso: 10,
      confirma: null,
      exclui: [],
      comerciais: ["bainha de acesso ureteral", "bainha ureteral"],
      buscar: true,
    });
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
