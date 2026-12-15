import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  acharTermosNoEdital,
  classificarPelasRegras,
  lerRegras,
  termosDeBuscaDasRegras,
  termosDoEditalDasRegras,
} from "./segmentos";

const REGRA = JSON.parse(readFileSync("config/busca_urologia.json", "utf8"));
const URO = "seg-urologia";
const regras = lerRegras([{ id: URO, nome: "Urologia", regra_nota: REGRA }]);
const item = (numero: number, descricao: string, servico = false) => ({ numero, descricao, servico });

describe("regras de nota dos segmentos", () => {
  it("lê as regras válidas e ignora, avisando, a que está com defeito", () => {
    const avisos: string[] = [];
    const lidas = lerRegras(
      [
        { id: URO, nome: "Urologia", regra_nota: REGRA },
        { id: "sem", nome: "Sem regra", regra_nota: null },
        { id: "ruim", nome: "Com defeito", regra_nota: { pdm: "não é lista" } },
      ],
      (mensagem) => avisos.push(mensagem),
    );
    expect(lidas.map((r) => r.segmentoId)).toEqual([URO]);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toContain("Com defeito");
  });

  it("o item entra no segmento quando soma pontos na regra", () => {
    const { porItem, pelaNota } = classificarPelasRegras(regras, "Material médico-hospitalar", [
      item(1, "ENDOPRÓTESE LUMINAL, ureteral, duplo J"),
      item(2, "CATETER URETERAL DUPLO J 6FR X 26CM"),
      item(3, "ENDOPRÓTESE LUMINAL, biliar"),
      item(4, "SONDA DE FOLEY 2 VIAS"),
      item(5, "Cirurgia para implante de cateter duplo J", true),
      item(6, "SERINGA 10 ML"),
    ]);
    expect([...porItem.keys()].sort()).toEqual([1, 2]);
    expect(porItem.get(1)).toEqual([URO]);
    // Dois itens de um só nome-padrão numa licitação geral não bastam para a licitação entrar pela nota.
    expect(pelaNota).toEqual([]);
  });

  it("licitação pequena em que metade ou mais dos itens é do segmento entra pela nota", () => {
    const { porItem, pelaNota } = classificarPelasRegras(regras, "KIT PARA ACESSO PERCUTANEO", [
      item(1, "CONJUNTO NEFROSTOMIA PERCUTÂNEA, 6 FR"),
    ]);
    expect([...porItem.keys()]).toEqual([1]);
    expect(pelaNota).toEqual([URO]);
  });

  it("a licitação inteira entra quando o objeto e os itens já dão \"revisar\"", () => {
    const { porItem, pelaNota } = classificarPelasRegras(regras, "Aquisição de OPME para urologia", [
      item(1, "KIT CIRÚRGICO MODELO X"),
    ]);
    expect(porItem.size).toBe(0);
    expect(pelaNota).toEqual([URO]);
    // Sem itens (ainda não baixados), não decide nada.
    expect(classificarPelasRegras(regras, "Aquisição de OPME para urologia", []).pelaNota).toEqual([]);
  });

  it("termos de busca: nomes-padrão sem barra e termos comerciais de duas palavras ou mais", () => {
    const termos = termosDeBuscaDasRegras(regras);
    expect(termos).toEqual(expect.arrayContaining(["introdutor ureteral", "endoprotese luminal", "bainha de acesso ureteral"]));
    expect(termos).not.toContain("ellik");
    expect(termos.some((termo) => termo.includes("/"))).toBe(false);
    expect(new Set(termos).size).toBe(termos.length);
  });

  it("termos do edital: a união das regras, em ordem, e só os achados são guardados", () => {
    const procurados = termosDoEditalDasRegras(regras);
    expect(procurados).toEqual([...procurados].sort());
    expect(procurados.length).toBeGreaterThan(5);
    const achados = acharTermosNoEdital(
      ["Edital de pregão. Objeto: material hospitalar.", "Item 3: Cateter DUPLO J; item 9: fibra de HÓLMIO."],
      ["duplo j", "holmio", "nefrostomia"],
    );
    expect(achados).toEqual(["duplo j", "holmio"]);
    expect(acharTermosNoEdital(["qualquer texto"], [])).toEqual([]);
  });
});
