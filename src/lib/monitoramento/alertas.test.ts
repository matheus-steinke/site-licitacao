import { describe, expect, it } from "vitest";

import {
  classificar,
  classificarFila,
  descreverMotivos,
  lerPrazo,
  prepararPalavras,
  quandoEOPrazo,
  quantoFalta,
  type EmpresaDoAlerta,
  type MensagemParaClassificar,
} from "./alertas";

const EMPRESA: EmpresaDoAlerta = {
  cnpj: "12345678000190",
  razaoSocial: "Medhcir Comércio de Produtos Médicos Ltda.",
  palavras: [],
  itens: ["3", "12"],
};

// 10/12/2026 às 10:00 em Brasília.
const DEZ_HORAS = "2026-12-10T13:00:00.000Z";

function mensagem(parcial: Partial<MensagemParaClassificar>): MensagemParaClassificar {
  return { texto: "", enviadaEm: DEZ_HORAS, categoria: null, tipoRemetente: 0, item: null, destinatario: null, temDestinatario: false, ...parcial };
}

describe("classificar", () => {
  it("é urgente quando o sistema convoca a empresa (destinatário = CNPJ da empresa)", () => {
    const alerta = classificar(
      mensagem({
        categoria: 8,
        item: "3",
        destinatario: "12345678000190",
        temDestinatario: true,
        texto:
          "Sr. Fornecedor MEDHCIR COMERCIO DE PRODUTOS MEDICOS LTDA, CNPJ 12.345.678/0001-90, você foi convocado para enviar anexos para o ítem 3. Prazo para encerrar o envio: 12:00:00 do dia 10/12/2026. Justificativa: proposta ajustada.",
      }),
      EMPRESA,
    );
    expect(alerta?.nivel).toBe("urgente");
    expect(alerta?.motivos).toEqual(expect.arrayContaining(["dirigida", "cita_cnpj", "cita_nome", "item_do_catalogo"]));
    expect(alerta?.prazo).toMatchObject({ tipo: "prazo", em: "2026-12-10T15:00:00.000Z" });
  });

  it("é urgente quando a mensagem só cita o CNPJ, com ou sem pontuação", () => {
    for (const cnpj of ["12.345.678/0001-90", "12345678000190", "12.345.678/000190"]) {
      const alerta = classificar(mensagem({ categoria: 6, texto: `Convocamos o fornecedor ${cnpj} a enviar um lance único.` }), EMPRESA);
      expect(alerta?.nivel, cnpj).toBe("urgente");
      expect(alerta?.motivos).toContain("cita_cnpj");
    }
  });

  it("não confunde o CNPJ com outro número que o contém", () => {
    expect(classificar(mensagem({ categoria: 6, texto: "Convocamos o fornecedor 912.345.678/0001-905 a enviar um lance." }), EMPRESA)).toBeNull();
    expect(classificar(mensagem({ categoria: 6, texto: "Convocamos o fornecedor 99.999.999/0001-99 a enviar um lance." }), EMPRESA)).toBeNull();
  });

  it("é urgente quando o pregoeiro cita o nome da empresa, mesmo sem o LTDA e sem acento", () => {
    const alerta = classificar(
      mensagem({ categoria: 9, tipoRemetente: 3, texto: "Solicito à empresa MEDHCIR COMERCIO DE PRODUTOS MEDICOS que envie o catálogo do item 7." }),
      EMPRESA,
    );
    expect(alerta?.nivel).toBe("urgente");
    expect(alerta?.motivos).toEqual(expect.arrayContaining(["cita_nome", "pregoeiro"]));
  });

  it("não acha o nome da empresa dentro de outro nome", () => {
    const outra = { ...EMPRESA, razaoSocial: "Sul Med Ltda" };
    expect(classificar(mensagem({ categoria: 7, texto: "O fornecedor CONSUL MEDICA LTDA teve a proposta aceita." }), outra)).toBeNull();
  });

  it("é só importante quando quem cita a empresa é outro fornecedor", () => {
    const alerta = classificar(
      mensagem({ categoria: 14, tipoRemetente: 1, texto: "O produto da MEDHCIR COMERCIO DE PRODUTOS MEDICOS LTDA não atende ao edital." }),
      EMPRESA,
    );
    expect(alerta?.nivel).toBe("importante");
    expect(alerta?.motivos).toEqual(["cita_nome"]);
  });

  it("é só importante na confirmação de uma resposta já enviada (categoria 13)", () => {
    const alerta = classificar(
      mensagem({
        categoria: 13,
        item: "3",
        texto: "O item 3 teve a convocação para envio de anexos encerrada às 10:59:32 de 10/12/2026. 1 anexo foi enviado pelo fornecedor MEDHCIR, CNPJ 12.345.678/0001-90.",
      }),
      EMPRESA,
    );
    expect(alerta?.nivel).toBe("importante");
    // 10:59 de hoje ainda não passou às 10:00, mas "encerrada às" não é um prazo para a empresa:
    // o que importa aqui é o nível. O prazo é conferido nos testes de lerPrazo.
  });

  it("é importante: mensagem aberta do pregoeiro", () => {
    const alerta = classificar(mensagem({ categoria: 9, tipoRemetente: 3, texto: "Bom dia, senhores licitantes. Vamos iniciar a análise das propostas." }), EMPRESA);
    expect(alerta).toMatchObject({ nivel: "importante", motivos: ["pregoeiro"], prazo: null });
  });

  it("não alerta quando o pregoeiro fala com outro participante sobre um item fora do catálogo", () => {
    const alerta = classificar(
      mensagem({ categoria: 8, tipoRemetente: 3, item: "40", destinatario: "99999999000199", temDestinatario: true, texto: "Favor enviar a proposta ajustada." }),
      EMPRESA,
    );
    expect(alerta).toBeNull();
  });

  it("é importante quando o movimento é num item do catálogo da empresa", () => {
    const alerta = classificar(
      mensagem({ categoria: 8, item: "012", destinatario: "99999999000199", temDestinatario: true, texto: "Sr. Fornecedor OUTRA LTDA, você foi convocado para enviar anexos para o ítem 12." }),
      EMPRESA,
    );
    expect(alerta).toMatchObject({ nivel: "importante", motivos: ["item_do_catalogo"] });
  });

  it("não alerta em abertura e encerramento de item, nem no item do catálogo", () => {
    expect(classificar(mensagem({ categoria: 2, item: "3", texto: "O item 3 foi aberto. Solicitamos o envio de lances." }), EMPRESA)).toBeNull();
    expect(classificar(mensagem({ categoria: 5, item: "3", texto: "O item 3 está encerrado." }), EMPRESA)).toBeNull();
    expect(classificar(mensagem({ categoria: 14, tipoRemetente: 1, texto: "Bom dia a todos." }), EMPRESA)).toBeNull();
  });

  it("é importante: abertura da sessão, mudança da abertura e fase recursal", () => {
    expect(classificar(mensagem({ categoria: 11, texto: "A sessão pública está aberta." }), EMPRESA)?.motivos).toEqual(["sessao"]);
    expect(classificar(mensagem({ categoria: 1, texto: "A abertura da sessão pública foi alterada." }), EMPRESA)?.motivos).toEqual(["sessao"]);
    expect(classificar(mensagem({ categoria: 12, texto: "Foi aberto o prazo para intenção de recurso." }), EMPRESA)?.motivos).toEqual(["recurso"]);
  });

  it("é importante: suspensão ou retomada, com a hora do retorno", () => {
    const alerta = classificar(
      mensagem({ categoria: 9, tipoRemetente: 3, texto: "Senhores, a sessão será suspensa para almoço e reaberta às 14h00 de 10/12/2026." }),
      EMPRESA,
    );
    expect(alerta?.nivel).toBe("importante");
    expect(alerta?.motivos).toEqual(expect.arrayContaining(["pregoeiro", "suspensao"]));
    expect(alerta?.prazo).toMatchObject({ tipo: "retorno", em: "2026-12-10T17:00:00.000Z" });
  });

  it("não trata a suspensão escrita por um fornecedor como aviso do pregoeiro", () => {
    expect(classificar(mensagem({ categoria: 14, tipoRemetente: 1, texto: "A sessão vai ser suspensa?" }), EMPRESA)).toBeNull();
  });

  it("é importante quando aparece uma palavra-chave da empresa, sem depender de acento ou maiúscula", () => {
    const empresa = { ...EMPRESA, palavras: ["Amostra", "catálogo", "ab"] };
    const alerta = classificar(mensagem({ categoria: 14, tipoRemetente: 1, texto: "Vão pedir AMOSTRAS e catalogo?" }), empresa);
    expect(alerta).toMatchObject({ nivel: "importante", motivos: ["palavra_chave"], palavras: ["amostra", "catalogo"] });
  });
});

describe("prepararPalavras", () => {
  it("tira acento, repetição e palavra curta demais", () => {
    expect(prepararPalavras([" Amostra ", "amostra", "ÓRTESE", "de", ""])).toEqual(["amostra", "ortese"]);
  });
});

describe("lerPrazo", () => {
  it("lê a hora e a data do aviso de convocação do sistema", () => {
    const prazo = lerPrazo("Prazo para encerrar o envio: 11:40:00 do dia 10/12/2026. Justificativa: proposta.", DEZ_HORAS);
    expect(prazo).toMatchObject({ tipo: "prazo", em: "2026-12-10T14:40:00.000Z" });
    expect(prazo?.trecho).toContain("Prazo para encerrar o envio: 11:40:00 do dia 10/12/2026");
  });

  it("lê 'até às HH:MM:SS do dia DD/MM/AAAA' (desempate)", () => {
    const prazo = lerPrazo("Convocamos o fornecedor a enviar um lance único inferior ao lance vencedor, até às 10:05:53 do dia 10/12/2026.", DEZ_HORAS);
    expect(prazo).toMatchObject({ tipo: "prazo", em: "2026-12-10T13:05:53.000Z" });
  });

  it("lê a data antes da hora", () => {
    expect(lerPrazo("Data limite: 11/12/2026 às 12:10.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-11T15:10:00.000Z" });
    expect(lerPrazo("Enviar até 11/12/2026 14h30.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-11T17:30:00.000Z" });
  });

  it("completa o ano que falta, inclusive na virada do ano", () => {
    expect(lerPrazo("Prazo até as 09:00 do dia 11/12.", DEZ_HORAS)?.em).toBe("2026-12-11T12:00:00.000Z");
    expect(lerPrazo("Prazo até as 09:00 do dia 05/01.", DEZ_HORAS)?.em).toBe("2027-01-05T12:00:00.000Z");
  });

  it("lê a hora sem data como sendo do dia da mensagem, só se ainda não passou", () => {
    expect(lerPrazo("Aguardo a proposta até às 14h30.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-10T17:30:00.000Z" });
    expect(lerPrazo("Aguardo a proposta até as 15 horas.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-10T18:00:00.000Z" });
    expect(lerPrazo("Aguardei até às 09h30.", DEZ_HORAS)).toBeNull();
  });

  it("lê prazo em horas e minutos a partir da hora da mensagem", () => {
    expect(lerPrazo("Envie a proposta ajustada no prazo de 2 (duas) horas.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-10T15:00:00.000Z" });
    expect(lerPrazo("Responda em até 30 minutos.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: "2026-12-10T13:30:00.000Z" });
  });

  it("em prazo de dias, guarda só o trecho (não calcula o instante)", () => {
    const prazo = lerPrazo("A amostra deve ser entregue no prazo de 3 (três) dias úteis.", DEZ_HORAS);
    expect(prazo).toMatchObject({ tipo: "prazo", em: null });
    expect(prazo?.trecho).toContain("3 (três) dias úteis");
  });

  it("em data sem hora, guarda só o trecho", () => {
    expect(lerPrazo("Enviar os documentos até o dia 15/12/2026.", DEZ_HORAS)).toMatchObject({ tipo: "prazo", em: null });
  });

  it("chama de retorno a hora de reabertura da sessão", () => {
    expect(lerPrazo("A sessão será reaberta em 11/12/2026 às 10:00.", DEZ_HORAS)).toMatchObject({ tipo: "retorno", em: "2026-12-11T13:00:00.000Z" });
  });

  it("lê o retorno com hora e sem data, no dia da mensagem ou no seguinte com \"amanhã\"", () => {
    expect(lerPrazo("Suspenderei a sessão para o almoço. Retornaremos às 14h.", DEZ_HORAS)).toMatchObject({ tipo: "retorno", em: "2026-12-10T17:00:00.000Z" });
    expect(lerPrazo("Sessão suspensa, com retorno às 13:30.", DEZ_HORAS)).toMatchObject({ tipo: "retorno", em: "2026-12-10T16:30:00.000Z" });
    expect(lerPrazo("A sessão será suspensa para análise e retomada amanhã às 09:00.", DEZ_HORAS)).toMatchObject({
      tipo: "retorno",
      em: "2026-12-11T12:00:00.000Z",
      trecho: "A sessão será suspensa para análise e retomada amanhã às 09:00",
    });
    expect(lerPrazo("Reabertura da sessão a partir das 15h30.", DEZ_HORAS)).toMatchObject({ tipo: "retorno", em: "2026-12-10T18:30:00.000Z" });
  });

  it("não lê como retorno a hora que já passou, a hora sem palavra de retorno nem a hora sem minutos ou \"h\"", () => {
    // Relato do que aconteceu, ou retorno em outro dia que a mensagem não diz qual é.
    expect(lerPrazo("A sessão foi suspensa às 09:32.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("Retornaremos às 9h.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("A sessão foi suspensa às 10:01.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("O fornecedor enviou o anexo às 14:20.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("Retornaremos às 14.", DEZ_HORAS)).toBeNull();
  });

  it("chama de data a hora citada sem palavra de prazo", () => {
    expect(lerPrazo("Nova sessão: 12/12/2026 09:00.", DEZ_HORAS)).toMatchObject({ tipo: "data", em: "2026-12-12T12:00:00.000Z" });
  });

  it("prefere o prazo a uma data solta na mesma mensagem", () => {
    const prazo = lerPrazo("Sessão de 12/12/2026 09:00 mantida. Prazo para envio: 16:00:00 do dia 10/12/2026.", DEZ_HORAS);
    expect(prazo).toMatchObject({ tipo: "prazo", em: "2026-12-10T19:00:00.000Z" });
  });

  it("não inventa: sem data, data impossível ou data que já passou não é prazo", () => {
    expect(lerPrazo("Favor enviar a proposta ajustada.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("Prazo até 25:00 do dia 10/12/2026.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("Prazo até 10:00 do dia 31/02/2027.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("A convocação foi encerrada às 09:30:00 de 10/12/2026.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("O item 3 foi aberto. Solicitamos o envio de lances.", DEZ_HORAS)).toBeNull();
    expect(lerPrazo("qualquer coisa", "data inválida")).toBeNull();
  });

  it("não confunde valor em reais nem número de processo com hora", () => {
    expect(lerPrazo("O valor de R$ 1.234,56 está acima do estimado. Processo 23072.012345/2026-11.", DEZ_HORAS)).toBeNull();
  });
});

describe("textos para a tela", () => {
  it("descreve os motivos sem repetir o óbvio", () => {
    expect(descreverMotivos(["dirigida", "cita_cnpj", "item_do_catalogo"])).toBe("dirigida à sua empresa · item do seu catálogo");
    expect(descreverMotivos(["pregoeiro", "palavra_chave"], ["amostra"])).toBe("mensagem do pregoeiro · palavra-chave: amostra");
    expect(descreverMotivos(["desconhecido"])).toBe("");
  });

  it("diz quando é o prazo e quanto falta", () => {
    const agora = new Date(DEZ_HORAS);
    expect(quandoEOPrazo("2026-12-10T15:00:00.000Z", agora)).toBe("hoje às 12:00");
    expect(quandoEOPrazo("2026-12-11T12:00:00.000Z", agora)).toBe("amanhã às 09:00");
    expect(quandoEOPrazo("2026-12-15T13:00:00.000Z", agora)).toBe("15/12/2026 às 10:00");
    expect(quantoFalta("2026-12-10T13:42:00.000Z", agora)).toEqual({ texto: "faltam 42 min", passou: false, perto: true });
    expect(quantoFalta("2026-12-10T15:05:00.000Z", agora)).toEqual({ texto: "faltam 2 h 05 min", passou: false, perto: false });
    expect(quantoFalta("2026-12-13T13:00:00.000Z", agora)).toEqual({ texto: "faltam 3 dias", passou: false, perto: false });
    expect(quantoFalta("2026-12-10T12:00:00.000Z", agora)).toEqual({ texto: "já passou", passou: true, perto: false });
  });
});

describe("classificarFila", () => {
  const fila = {
    mensagens: [
      { id: 1, compra_id: "c1", texto: "Senhor fornecedor, envie a proposta até as 16:00.", enviada_em: DEZ_HORAS, categoria: 8, tipo_remetente: 3, item: "3", destinatario: "12345678000190", tem_destinatario: true },
      { id: 2, compra_id: "c1", texto: "Item 5 aberto para lances.", enviada_em: DEZ_HORAS, categoria: 2, tipo_remetente: 0, item: "5", destinatario: null, tem_destinatario: false },
      { id: 3, compra_id: "c2", texto: "Bom dia a todos.", enviada_em: DEZ_HORAS, categoria: 9, tipo_remetente: 3, item: null, destinatario: null, tem_destinatario: false },
      { id: 4, compra_id: "c3", texto: "Sessão aberta.", enviada_em: DEZ_HORAS, categoria: 11, tipo_remetente: 0, item: null, destinatario: null, tem_destinatario: false },
    ],
    empresas: [
      { compra_id: "c1", org_id: "org-a", cnpj: "12345678000190", razao_social: "Medhcir Comércio de Produtos Médicos Ltda.", palavras: [], itens: ["3"] },
      { compra_id: "c1", org_id: "org-b", cnpj: "99888777000166", razao_social: "Outra Distribuidora Ltda", palavras: [], itens: [] },
      { compra_id: "c2", org_id: "org-a", cnpj: "12345678000190", razao_social: "Medhcir Comércio de Produtos Médicos Ltda.", palavras: [], itens: [] },
    ],
  };

  it("classifica cada mensagem para cada empresa que acompanha a licitação", () => {
    const resultado = classificarFila(fila);
    expect(resultado.mensagens).toEqual([1, 2, 3, 4]);
    expect(resultado.alertas.map((a) => [a.mensagem_id, a.org_id, a.nivel])).toEqual([
      [1, "org-a", "urgente"],
      [3, "org-a", "importante"],
    ]);
    expect(resultado.alertas[0]).toEqual({
      mensagem_id: 1,
      org_id: "org-a",
      nivel: "urgente",
      motivos: ["dirigida", "item_do_catalogo"],
      palavras: [],
      prazo_tipo: "prazo",
      prazo_em: "2026-12-10T19:00:00.000Z",
      prazo_trecho: "Senhor fornecedor, envie a proposta até as 16:00",
      regras: 1,
    });
    expect(resultado.alertas[1]).toMatchObject({ motivos: ["pregoeiro"], prazo_tipo: null, prazo_em: null, prazo_trecho: null });
  });

  it("mensagem dirigida a outro participante não vira alerta para quem só acompanha", () => {
    const resultado = classificarFila(fila);
    expect(resultado.alertas.some((a) => a.org_id === "org-b")).toBe(false);
  });

  it("licitação sem empresa acompanhando: a mensagem sai da fila sem alerta", () => {
    const resultado = classificarFila({ mensagens: [fila.mensagens[3]], empresas: [] });
    expect(resultado).toEqual({ mensagens: [4], alertas: [] });
  });

  it("ignora o que vem fora do formato, sem travar a fila", () => {
    expect(classificarFila(null)).toEqual({ mensagens: [], alertas: [] });
    expect(classificarFila({ compras: 1 })).toEqual({ mensagens: [], alertas: [] });
    const resultado = classificarFila({
      mensagens: [{ id: "x" }, { id: 9, compra_id: "c1" }, null, { id: 10, compra_id: "c1", texto: "Sessão aberta.", enviada_em: DEZ_HORAS, categoria: 11 }],
      empresas: [{ compra_id: "c1" }, "x", { compra_id: "c1", org_id: "org-a", cnpj: "12345678000190" }],
    });
    // A mensagem 9 não tem texto: sai da fila sem alerta. A 10 vale mesmo sem os campos opcionais.
    expect(resultado.mensagens).toEqual([9, 10]);
    expect(resultado.alertas).toEqual([expect.objectContaining({ mensagem_id: 10, org_id: "org-a", nivel: "importante", motivos: ["sessao"] })]);
  });
});
