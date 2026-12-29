// As regras de produtos de Laparoscopia, Cirurgia Geral e Histeroscopia (29/12/2026), conferidas
// com descrições reais de itens do PNCP (estudo de 213 pregões). Os arquivos de config/ são a
// carga inicial da migration; depois disso a regra é editada em Admin > Segmentos.

import { readFileSync, readdirSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { lerConfiguracaoDaNota, termosDeDescoberta } from "./configuracao";
import { avaliarItem, itemConta } from "./nota";
import { classificarPelasRegras, objetoCitaOSegmento } from "./segmentos";

const ler = (arquivo: string) => lerConfiguracaoDaNota(JSON.parse(readFileSync(`config/${arquivo}`, "utf8")));
const laparoscopia = ler("busca_laparoscopia.json");
const cirurgiaGeral = ler("busca_cirurgia_geral.json");
const histeroscopia = ler("busca_histeroscopia.json");

const conta = (config: typeof laparoscopia, descricao: string) => itemConta(config, avaliarItem(config, descricao));

describe("regra de Laparoscopia", () => {
  it.each([
    "Trocarte",
    "Trocarte apresentação: conjunto, material*: polímero, isento látex natural, tipo cânula: tipo hasson, válvula: vedante em silicone",
    "Pinça P/ Videocirurgia",
    "Tesoura p/ videocirurgia",
    "Porta-Agulha P/ Videocirurgia material: aço inoxidável, formato ponta: ponta curva",
    "Grampeador linear endoscópico",
    "Grampeador Cirúrgico Linear Endoscópico formato: articulado, modelo 01: haste média",
    "Grampo - Carga Para Grampeador Cirúrgico compatibilidade: linear endoscópico, material grampo: titânio",
    "Instrumento P/ Corte E Coagulação De Vaso / Tecido modelo: até 7 mm, aplicação: p/ videocirurgia",
    "Redutor Uso Médico aplicação*: p/ vedação trocarte, dimensões: cerca de 12 para 10",
    "Bolsa P/ Acondicionamento Órgãos E Espécimes tipo: uso em videocirurgia, material*: plástico",
    "Clipador Uso Médico aplicação*: p/ videocirurgia, modelo*: carregado - clip titânio",
    "Clipe Uso Cirúrgico matéria prima: polímero, aplicação*: hemostático, tamanho*: grande",
    "Agulha Uso Médico material: aço inoxidável, tipo ponta agulha: tipo veress, dimensões: cerca de 120",
    "Cânula Instrumental aplicação: p/ aspiração e irrigação, modelo: videocirurgia, diâmetro: cerca de 5,0",
    "Endoscópio Rígido ângulo visão: 30°, revestimento: aço inoxidável, dimensão: cerca de 10 x 400",
    "Instrumental Cirúrgico modelo: morcelador rotativo - lâmina, dimensões: cerca de 5 mm x 35 cm",
    "Capa Uso Médico compatibilidade: c/ microcâmera e cabo - videocirurgia, aplicação: p/ paramentação do equipamento",
    "Manipulador uterino",
    "PINÇA SELADORA DE VASOS 5 MM, 37 CM, DESCARTÁVEL",
  ])("conta: %s", (descricao) => {
    expect(conta(laparoscopia, descricao)).toBe(true);
  });

  it.each([
    // Trocarte de outra área.
    "Trocarte aplicação: para artroscopia, apresentação: conjunto, material*: polímero",
    "Dreno Cirúrgico modelo: torácico, material: pvc, componente: c/ trocarte",
    // Nomes genéricos só contam quando o descritivo confirma.
    "Clipe uso cirúrgico",
    "Clipador Uso Médico aplicação*: p/ endoscopia - tgi, modelo*: carregado c/ clip nitinol",
    "Grampo - Carga Para Grampeador Cirúrgico compatibilidade: linear, material grampo: titânio",
    "Agulha Uso Médico material: aço inoxidável, aplicação: p/ punção cateter implantável",
    "Cânula Instrumental aplicação: p/ aspiração, modelo: frazier, diâmetro: cerca de 4,0",
    "Endoscópio Rígido ângulo visão: 30°, revestimento: aço inoxidável, dimensão: cerca de 4 x 200",
    "Capa Uso Médico compatibilidade: c/ microscópio cirúrgico, aplicação: p/ paramentação do equipamento",
    "Insuflador Uso Médico tipo: manual, indicação: para balão endoscópico, controle: com manômetro",
    "Bisturi ultrassônico veterinário, com pinça seladora de vasos",
    "Fio De Sutura Agulhado material fio: poliéster bicolor",
  ])("não conta: %s", (descricao) => {
    expect(conta(laparoscopia, descricao)).toBe(false);
  });

  it("o objeto que fala em videocirurgia ou laparoscopia traz a licitação", () => {
    expect(objetoCitaOSegmento(laparoscopia, "Aquisição de materiais para cirurgias laparoscópicas")).toBe(true);
    expect(objetoCitaOSegmento(laparoscopia, "Registro de preços de instrumentais de videocirurgia")).toBe(true);
    // "Trocarte" no objeto não basta: aparece em fratura vertebral e em dreno.
    expect(objetoCitaOSegmento(laparoscopia, "Cimento ósseo com trocarte para fratura vertebral")).toBe(false);
  });
});

describe("regra de Cirurgia Geral", () => {
  it.each([
    "Grampeador cirúrgico",
    "Grampeador Cirúrgico Circular Intraluminal material grampo: titânio, diâmetro grampo: cerca de 35",
    "Grampo - Carga Para Grampeador Cirúrgico compatibilidade: linear, material grampo: titânio",
    "Tela Cirúrgica modelo: implantável, material: monofilamento de polipropileno",
    "Hemostático Absorvível apresentação: esponja, princípio ativo: colágeno microfibrilar",
    "Adesivo Cirúrgico princípio ativo: de 2-octil-cianoacrilato, aspecto físico: líquido",
    "Fio De Sutura Agulhado material fio: poliéster bicolor, modelo fio: multifilamentar",
    "Placa Eletrocirúrgica materia prima: espuma, tipo: adesiva, modelo: bipartida",
    "Caneta Uso Médico aplicação: p/ cauterização, tipo*: bipolar, controle: comando manual",
    "Eletrodo Bisturi Elétrico aplicação: p/ caneta, tipo uso: monopolar, tipo: ponta bola",
    "Pinça para bisturi elétrico",
    "Bisturi Elétrico modelo: radiofrequência, modo de operação monopolar: monopolar",
    "Clipe uso cirúrgico",
    "Dreno Cirúrgico modelo: tubular, material: silicone, calibre: 10 french",
    "CERA PARA OSSO",
    "Instrumento P/ Corte E Coagulação De Vaso / Tecido modelo: até 5 mm, aplicação: p/ cirurgia aberta",
  ])("conta: %s", (descricao) => {
    expect(conta(cirurgiaGeral, descricao)).toBe(true);
  });

  it.each([
    // Material odontológico e veterinário.
    "FIO DE SUTURA AGULHADO, MATERIAL FIO: SEDA PRETO, adequado para procedimentos odontológicos",
    "Hemostático Absorvível material: esponja de gelatina, para procedimentos cirúrgicos/odontológicos",
    "Bisturi Elétrico veterinário, potência 150 W",
    // Tela de incontinência é da urologia.
    "Tela Cirúrgica modelo: sling, aplicação: incontinência urinária",
    // Alça de ressecção (urologia e histeroscopia) e eletrodo de videocirurgia (laparoscopia).
    "Eletrodo Bisturi Elétrico aplicação: p/ elemento de trabalho, tamanho: 24 ch, tipo: ponta alça",
    "Eletrodo Bisturi Elétrico",
    "Caneta uso médico",
    "Caneta Uso Médico aplicação: p/ laser, tipo: bipolar",
    // Material básico que saiu do segmento por decisão do dono do projeto (29/12/2026).
    "Lâmina Bisturi material: aço carbono, tamanho: nº 15",
    "Pinça Cirúrgica modelo: kelly, material: aço inoxidável",
    "Afastador Cirúrgico modelo: farabeuf",
  ])("não conta: %s", (descricao) => {
    expect(conta(cirurgiaGeral, descricao)).toBe(false);
  });

  it("o objeto que fala em grampeador, tela ou sutura mecânica traz a licitação", () => {
    expect(objetoCitaOSegmento(cirurgiaGeral, "Aquisição de Grampos e Grampeadores Cirúrgicos")).toBe(true);
    expect(objetoCitaOSegmento(cirurgiaGeral, "Instrumentos de sutura mecânica e cargas")).toBe(true);
    expect(objetoCitaOSegmento(cirurgiaGeral, "Aquisição de telas cirúrgicas")).toBe(true);
    expect(objetoCitaOSegmento(cirurgiaGeral, "Aquisição de material médico-hospitalar")).toBe(false);
  });
});

describe("regra de Histeroscopia", () => {
  it.each([
    "Elemento De Trabalho modelo: ativo, material: aço inoxidável, conexão: p/ bisturi bipolar",
    "Eletrodo Bisturi Elétrico aplicação: p/ elemento de trabalho, tamanho: 24 ch, tipo uso: bipolar, tipo: ponta alça",
    "Camisa Endoscópica material: aço inoxidável, aplicação: p/ histeroscópio, componente 1: c/ 2 torneiras",
    "Endoscópio Rígido ângulo visão: 30°, revestimento: aço inoxidável, dimensão: cerca de 3 x 300",
    "Instrumental Cirúrgico modelo: morcelador uterino, material: aço inoxidável",
    "ALÇA DE RESSECÇÃO BIPOLAR PARA HISTEROSCOPIA CIRÚRGICA",
  ])("conta: %s", (descricao) => {
    expect(conta(histeroscopia, descricao)).toBe(true);
  });

  it.each([
    "Eletrodo Bisturi Elétrico aplicação: p/ caneta, tipo uso: monopolar, tipo: ponta bola",
    "Eletrodo Bisturi Elétrico",
    "Camisa endoscópica",
    "Camisa Endoscópica material: aço inoxidável, tipo: cânula superfície lisa, aplicação: p/ cistoscópio",
    "Endoscópio Rígido ângulo visão: 30°, revestimento: aço inoxidável, dimensão: cerca de 10 x 400",
    "Clipador Uso Médico adicionais: c/ alça de ressecção de espessura total, aplicação*: p/ endoscopia - tgi",
  ])("não conta: %s", (descricao) => {
    expect(conta(histeroscopia, descricao)).toBe(false);
  });

  it("pregão federal de histeroscópio entra pelo objeto, mesmo sem a palavra nos itens", () => {
    const classificacao = classificarPelasRegras(
      [{ segmentoId: "hist", config: histeroscopia }],
      "Aquisição de Histeroscópio e acessórios",
      [
        { numero: 1, descricao: "Equipo Especial - Uso Médico aplicação: p/ irrigação cirúrgica de soluções", servico: false },
        { numero: 2, descricao: "Instrumental p/ endoscópio", servico: false },
      ],
    );
    expect(classificacao.peloObjeto).toEqual(["hist"]);
  });

  it("serviço não conta: exame de histeroscopia e manutenção ficam de fora", () => {
    const classificacao = classificarPelasRegras(
      [{ segmentoId: "hist", config: histeroscopia }],
      "Contratação de empresa para realização de histeroscopia diagnóstica",
      [{ numero: 1, descricao: "Elemento de trabalho - manutenção", servico: true }],
    );
    expect(classificacao.peloObjeto).toEqual([]);
    expect(classificacao.porItem.size).toBe(0);
  });
});

describe("busca do PNCP pelas três regras", () => {
  it("não procura os nomes genéricos (buscar: false)", () => {
    const termos = [laparoscopia, cirurgiaGeral, histeroscopia].flatMap(termosDeDescoberta);
    for (const generico of ["capa uso medico", "canula instrumental", "agulha uso medico", "endoscopio rigido", "instrumental cirurgico", "caneta uso medico", "eletrodo bisturi eletrico", "clipador uso medico"]) {
      expect(termos).not.toContain(generico);
    }
    expect(termos).toEqual(expect.arrayContaining(["trocarte", "manipulador uterino", "grampeador cirurgico", "tela cirurgica", "elemento de trabalho", "sutura mecânica"]));
    // Nome com barra não funciona na busca do PNCP.
    expect(termos.some((termo) => termo.includes("/"))).toBe(false);
  });

  it("as três regras somam poucos termos novos (a rodada tem tempo contado)", () => {
    const termos = new Set([laparoscopia, cirurgiaGeral, histeroscopia].flatMap(termosDeDescoberta));
    expect(termos.size).toBeLessThanOrEqual(45);
  });
});

describe("carga inicial das regras", () => {
  it("a migration leva ao banco exatamente os arquivos de config/", () => {
    const arquivo = readdirSync("supabase/migrations").find((nome) => nome.endsWith("_regras_de_tres_segmentos.sql"))!;
    const sql = readFileSync(`supabase/migrations/${arquivo}`, "utf8");
    for (const config of ["busca_laparoscopia.json", "busca_cirurgia_geral.json", "busca_histeroscopia.json"]) {
      expect(sql).toContain(readFileSync(`config/${config}`, "utf8").trim());
    }
  });
});
