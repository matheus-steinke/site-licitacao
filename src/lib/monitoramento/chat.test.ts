import { describe, expect, it } from "vitest";

import {
  agruparPorDia,
  conferenciaAtrasada,
  doMaisNovoParaOMaisAntigo,
  descreverMonitoramento,
  grupoDaLicitacao,
  haQuantoTempo,
  horaDaConferencia,
  horarioDePregao,
  juntarMensagens,
  lerSituacao,
  ordenarPorAtividade,
  paraAEmpresa,
  periodoDoSerpro,
  rotuloDoItem,
  rotuloDoRemetente,
  textoDoPeriodo,
  condicoesDoFiltro,
  descreverFiltro,
  filtroAtivo,
  lerItens,
  SEM_FILTRO,
  type MensagemNaTela,
  type SituacaoDoMonitoramento,
} from "./chat";

// Sexta-feira, 11/12/2026, 09:12:05 em Brasília.
const AGORA = new Date("2026-12-11T12:12:05Z");

function situacao(extra: Partial<SituacaoDoMonitoramento> = {}): SituacaoDoMonitoramento {
  return {
    oportunidadeId: "o1",
    orgId: "g1",
    compraId: "c1",
    monitorar: "automatico",
    chaveCompra: "15518005000922026",
    dataDisputa: "2026-12-11T12:00:00Z",
    ativo: true,
    noPeriodo: true,
    conferidoEm: "2026-12-11T12:11:57Z",
    tentadoEm: "2026-12-11T12:11:57Z",
    erro: null,
    mensagens: 3,
    ultimaMensagemEm: "2026-12-11T12:05:00Z",
    ...extra,
  };
}

function mensagem(id: number, enviadaEm: string, extra: Partial<MensagemNaTela> = {}): MensagemNaTela {
  return { id, origem: "sessao", enviadaEm, texto: `m${id}`, categoria: 9, tipoRemetente: 3, item: null, destinatario: null, temDestinatario: false, ...extra };
}

describe("lerSituacao", () => {
  const linha = {
    oportunidade_id: "o1",
    org_id: "g1",
    compra_id: "c1",
    monitorar: "ligado",
    chave_compra: null,
    data_disputa: null,
    ativo: null,
    no_periodo: null,
    conferido_em: null,
    tentado_em: null,
    erro: null,
    mensagens: null,
    ultima_mensagem_em: null,
  };

  it("troca os nulos da view por valores seguros", () => {
    expect(lerSituacao(linha)).toMatchObject({ monitorar: "ligado", ativo: false, noPeriodo: false, mensagens: 0 });
    expect(lerSituacao({ ...linha, monitorar: "qualquer" })?.monitorar).toBe("automatico");
  });

  it("sem identificação não há situação", () => {
    expect(lerSituacao({ ...linha, compra_id: null })).toBeNull();
  });
});

describe("horas", () => {
  it("mostra só a hora quando é de hoje (Brasília) e a data quando não é", () => {
    expect(horaDaConferencia("2026-12-11T12:11:57Z", AGORA)).toBe("09:11:57");
    expect(horaDaConferencia("2026-12-11T02:30:00Z", AGORA)).toBe("10/12 23:30:00");
  });

  it("diz há quanto tempo", () => {
    expect(haQuantoTempo("2026-12-11T12:12:03Z", AGORA)).toBe("agora mesmo");
    expect(haQuantoTempo("2026-12-11T12:11:57Z", AGORA)).toBe("há 8 segundos");
    expect(haQuantoTempo("2026-12-11T12:11:00Z", AGORA)).toBe("há 1 minuto");
    expect(haQuantoTempo("2026-12-11T11:42:05Z", AGORA)).toBe("há 30 minutos");
    expect(haQuantoTempo("2026-12-11T10:00:00Z", AGORA)).toBe("há 2 horas");
    expect(haQuantoTempo("2026-12-08T12:12:05Z", AGORA)).toBe("há 3 dias");
    expect(haQuantoTempo("2026-12-11T12:13:00Z", AGORA)).toBe("agora mesmo");
  });

  it("horário de pregão: dia útil, das 7h30 às 19h30 de Brasília", () => {
    expect(horarioDePregao(AGORA)).toBe(true);
    expect(horarioDePregao(new Date("2026-12-11T10:29:59Z"))).toBe(false); // 07:29:59
    expect(horarioDePregao(new Date("2026-12-11T10:30:00Z"))).toBe(true);
    expect(horarioDePregao(new Date("2026-12-11T22:30:00Z"))).toBe(false); // 19:30
    expect(horarioDePregao(new Date("2026-12-12T15:00:00Z"))).toBe(false); // sábado
    expect(horarioDePregao(new Date("2026-12-14T01:00:00Z"))).toBe(false); // domingo, 22h
  });

  it("a conferência está atrasada depois de 90 segundos no pregão e de 7 minutos fora dele", () => {
    expect(conferenciaAtrasada("2026-12-11T12:11:00Z", AGORA)).toBe(false);
    expect(conferenciaAtrasada("2026-12-11T12:10:00Z", AGORA)).toBe(true);
    const sabado = new Date("2026-12-12T15:00:00Z");
    expect(conferenciaAtrasada("2026-12-12T14:54:00Z", sabado)).toBe(false);
    expect(conferenciaAtrasada("2026-12-12T14:50:00Z", sabado)).toBe(true);
  });
});

describe("periodoDoSerpro", () => {
  it("vai do dia 21 ao dia 20, no horário de Brasília", () => {
    expect(periodoDoSerpro(AGORA)).toEqual({ inicio: "2026-11-21", fim: "2026-12-20" });
    expect(periodoDoSerpro(new Date("2026-12-21T03:00:00Z"))).toEqual({ inicio: "2026-12-21", fim: "2027-01-20" });
    expect(periodoDoSerpro(new Date("2026-12-21T02:59:59Z"))).toEqual({ inicio: "2026-11-21", fim: "2026-12-20" });
    expect(periodoDoSerpro(new Date("2027-01-10T12:00:00Z"))).toEqual({ inicio: "2026-12-21", fim: "2027-01-20" });
    expect(textoDoPeriodo({ inicio: "2026-11-21", fim: "2026-12-20" })).toBe("21/11 a 20/12");
  });
});

describe("descreverMonitoramento", () => {
  it("acompanhando: mostra a hora da última conferência, nunca que não há novidades", () => {
    const estado = descreverMonitoramento(situacao(), AGORA);
    expect(estado).toMatchObject({ tipo: "acompanhando", titulo: "Acompanhando o chat", tom: "ok" });
    expect(estado.detalhe).toBe("Última conferência às 09:11:57 (há 8 segundos).");
    expect(JSON.stringify(estado)).not.toMatch(/sem novidade|nenhuma novidade/i);
  });

  it("conferência velha vira aviso", () => {
    const estado = descreverMonitoramento(situacao({ conferidoEm: "2026-12-11T12:02:00Z" }), AGORA);
    expect(estado).toMatchObject({ tipo: "acompanhando", titulo: "Conferência atrasada", tom: "aviso" });
    expect(estado.detalhe).toContain("há 10 minutos");
  });

  it("outro portal e cartão desligado", () => {
    expect(descreverMonitoramento(situacao({ chaveCompra: null, ativo: false }), AGORA).tipo).toBe("outro_portal");
    expect(descreverMonitoramento(situacao({ monitorar: "desligado", ativo: false }), AGORA).tipo).toBe("desligado");
  });

  it("antes da disputa, sem data e depois dos 28 dias", () => {
    const futura = descreverMonitoramento(situacao({ ativo: false, dataDisputa: "2026-12-15T13:00:00Z" }), AGORA);
    expect(futura.tipo).toBe("aguardando_disputa");
    expect(futura.detalhe).toContain("15/12/2026");
    expect(descreverMonitoramento(situacao({ ativo: false, dataDisputa: null }), AGORA).tipo).toBe("sem_data");
    expect(descreverMonitoramento(situacao({ ativo: false, dataDisputa: "2026-10-01T13:00:00Z" }), AGORA).tipo).toBe("encerrado");
  });

  it("ativa mas fora do mês: limite atingido ou ainda na fila", () => {
    const fora = descreverMonitoramento(situacao({ noPeriodo: false, conferidoEm: null }), AGORA, { usadas: 100, limite: 100 });
    expect(fora).toMatchObject({ tipo: "fora_do_limite", tom: "aviso" });
    expect(fora.detalhe).toContain("100 licitações");
    expect(fora.detalhe).toContain("21/11 a 20/12");
    expect(descreverMonitoramento(situacao({ noPeriodo: false, conferidoEm: null }), AGORA, { usadas: 12, limite: 100 }).tipo).toBe("na_fila");
    expect(descreverMonitoramento(situacao({ noPeriodo: false, conferidoEm: null }), AGORA).tipo).toBe("na_fila");
    expect(descreverMonitoramento(situacao({ conferidoEm: null, tentadoEm: null }), AGORA).tipo).toBe("na_fila");
  });

  it("erro: diz a hora da tentativa e da última conferência que deu certo", () => {
    const estado = descreverMonitoramento(situacao({ erro: "O Serpro respondeu com erro (502).", tentadoEm: "2026-12-11T12:12:00Z", conferidoEm: "2026-12-11T12:10:00Z" }), AGORA);
    expect(estado).toMatchObject({ tipo: "erro", tom: "erro" });
    expect(estado.detalhe).toBe("Tentativa às 09:12:00: O Serpro respondeu com erro (502). A última conferência que deu certo foi às 09:10:00 (há 2 minutos).");
    const nunca = descreverMonitoramento(situacao({ erro: "Falhou.", conferidoEm: null }), AGORA);
    expect(nunca.detalhe).toContain("Ainda não houve conferência que deu certo.");
  });

  it("erro antigo, com conferência boa depois, não aparece", () => {
    const estado = descreverMonitoramento(situacao({ erro: "Falhou.", tentadoEm: "2026-12-11T12:11:57Z", conferidoEm: "2026-12-11T12:11:57Z" }), AGORA);
    expect(estado.tipo).toBe("acompanhando");
  });
});

describe("mensagens", () => {
  it("rótulos do remetente e do item", () => {
    expect([3, 1, 0, null, 7].map(rotuloDoRemetente)).toEqual(["Pregoeiro", "Fornecedor", "Sistema", "Portal", "Portal"]);
    expect(rotuloDoItem("103")).toBe("Item 103");
    expect(rotuloDoItem("g1")).toBe("Grupo G1");
    expect(rotuloDoItem(null)).toBeNull();
  });

  it("reconhece a mensagem dirigida ao CNPJ da empresa", () => {
    const m = mensagem(1, "2026-12-11T12:00:00Z", { destinatario: "12345678000190", temDestinatario: true });
    expect(paraAEmpresa(m, "12345678000190")).toBe(true);
    expect(paraAEmpresa(m, "12.345.678/0001-90")).toBe(true);
    expect(paraAEmpresa(m, "99999999000199")).toBe(false);
    expect(paraAEmpresa(m, null)).toBe(false);
    expect(paraAEmpresa(mensagem(2, "2026-12-11T12:00:00Z", { temDestinatario: true }), "12345678000190")).toBe(false);
  });

  it("junta sem repetir e na ordem do envio", () => {
    const atuais = [mensagem(1, "2026-12-11T12:00:00Z"), mensagem(3, "2026-12-11T12:02:00Z")];
    expect(juntarMensagens(atuais, [])).toBe(atuais);
    const juntas = juntarMensagens(atuais, [mensagem(3, "2026-12-11T12:02:00Z"), mensagem(4, "2026-12-11T12:01:00Z"), mensagem(2, "2026-12-11T12:02:00Z")]);
    expect(juntas.map((m) => m.id)).toEqual([1, 4, 2, 3]);
  });

  it("separa por dia de Brasília, com a hora de cada mensagem", () => {
    const dias = agruparPorDia(
      [mensagem(1, "2026-12-11T02:30:00Z"), mensagem(2, "2026-12-11T12:00:01Z"), mensagem(3, "2026-12-11T12:05:00Z")],
      AGORA,
    );
    expect(dias.map((d) => d.rotulo)).toEqual(["quinta, 10/12/2026", "Hoje, 11/12/2026"]);
    expect(dias[0].mensagens.map((m) => m.hora)).toEqual(["23:30:00"]);
    expect(dias[1].mensagens.map((m) => m.hora)).toEqual(["09:00:01", "09:05:00"]);
  });

  it("na tela, o dia e a mensagem mais novos ficam em cima, sem mexer na lista original", () => {
    const dias = agruparPorDia(
      [mensagem(1, "2026-12-11T02:30:00Z"), mensagem(2, "2026-12-11T12:00:01Z"), mensagem(3, "2026-12-11T12:05:00Z")],
      AGORA,
    );
    const naTela = doMaisNovoParaOMaisAntigo(dias);
    expect(naTela.map((d) => d.rotulo)).toEqual(["Hoje, 11/12/2026", "quinta, 10/12/2026"]);
    expect(naTela[0].mensagens.map((m) => m.id)).toEqual([3, 2]);
    expect(dias[1].mensagens.map((m) => m.id)).toEqual([2, 3]);
  });
});

describe("tela Monitoramento", () => {
  it("separa o que está sendo conferido, o que espera a disputa e o que só tem chat guardado", () => {
    expect(grupoDaLicitacao(situacao(), AGORA)).toBe("agora");
    expect(grupoDaLicitacao(situacao({ ativo: false, dataDisputa: "2026-12-15T13:00:00Z", mensagens: 0 }), AGORA)).toBe("aguardando");
    expect(grupoDaLicitacao(situacao({ ativo: false, dataDisputa: "2026-10-01T13:00:00Z", mensagens: 40 }), AGORA)).toBe("guardado");
    expect(grupoDaLicitacao(situacao({ ativo: false, monitorar: "desligado", dataDisputa: "2026-12-15T13:00:00Z", mensagens: 2 }), AGORA)).toBe("guardado");
  });

  it("deixa de fora os outros portais e o que está parado sem chat", () => {
    expect(grupoDaLicitacao(situacao({ chaveCompra: null, ativo: false }), AGORA)).toBeNull();
    expect(grupoDaLicitacao(situacao({ ativo: false, dataDisputa: "2026-10-01T13:00:00Z", mensagens: 0 }), AGORA)).toBeNull();
    expect(grupoDaLicitacao(situacao({ ativo: false, monitorar: "desligado", dataDisputa: "2026-12-15T13:00:00Z", mensagens: 0 }), AGORA)).toBeNull();
  });

  it("ordena pela mensagem mais recente e, sem mensagem, pela disputa mais próxima", () => {
    const lista = [
      { id: "sem-b", situacao: situacao({ ultimaMensagemEm: null, dataDisputa: "2026-12-20T12:00:00Z" }) },
      { id: "velha", situacao: situacao({ ultimaMensagemEm: "2026-12-11T11:00:00Z" }) },
      { id: "sem-a", situacao: situacao({ ultimaMensagemEm: null, dataDisputa: "2026-12-12T12:00:00Z" }) },
      { id: "nova", situacao: situacao({ ultimaMensagemEm: "2026-12-11T12:10:00Z" }) },
    ];
    expect(ordenarPorAtividade(lista).map((l) => l.id)).toEqual(["nova", "velha", "sem-a", "sem-b"]);
  });
});

describe("filtro do chat", () => {
  it("lerItens: aceita vírgula, espaço e ponto e vírgula, tira zeros e repetidos, grupo em maiúscula", () => {
    expect(lerItens("3, 07; 12 g1 3")).toEqual(["3", "7", "12", "G1"]);
    expect(lerItens("item 5 e 6")).toEqual(["5", "6"]);
    expect(lerItens("  ")).toEqual([]);
    expect(lerItens("1),item.is.null")).toEqual(["1"]);
  });

  it("filtroAtivo: modo itens sem item e busca de uma letra não filtram", () => {
    expect(filtroAtivo(SEM_FILTRO)).toBe(false);
    expect(filtroAtivo({ ...SEM_FILTRO, modo: "itens" })).toBe(false);
    expect(filtroAtivo({ ...SEM_FILTRO, busca: "a" })).toBe(false);
    expect(filtroAtivo({ ...SEM_FILTRO, modo: "itens", itens: ["3"] })).toBe(true);
    expect(filtroAtivo({ ...SEM_FILTRO, modo: "empresa" })).toBe(true);
    expect(filtroAtivo({ ...SEM_FILTRO, semFornecedores: true })).toBe(true);
    expect(filtroAtivo({ ...SEM_FILTRO, busca: "amostra" })).toBe(true);
  });

  it("por item: entram também as mensagens gerais e as dirigidas à empresa", () => {
    expect(condicoesDoFiltro({ ...SEM_FILTRO, modo: "itens", itens: ["3", "G1"] }, "03.383.476/0001-47")).toEqual({
      ou: ["item.in.(3,G1),item.is.null,destinatario.eq.03383476000147"],
      destinatario: null,
      busca: null,
      vazio: false,
    });
    expect(condicoesDoFiltro({ ...SEM_FILTRO, modo: "itens", itens: ["3"] }, null).ou).toEqual(["item.in.(3),item.is.null"]);
  });

  it("por item: o que não é número nem letra nunca chega à consulta", () => {
    const { ou } = condicoesDoFiltro({ ...SEM_FILTRO, modo: "itens", itens: ["1),id.gt.(0", "2"] }, null);
    expect(ou).toEqual(["item.in.(1,0,2),item.is.null"]);
  });

  it("para a empresa: pelo CNPJ; sem CNPJ não mostra nada", () => {
    expect(condicoesDoFiltro({ ...SEM_FILTRO, modo: "empresa" }, "03383476000147")).toMatchObject({ destinatario: "03383476000147", vazio: false, ou: [] });
    expect(condicoesDoFiltro({ ...SEM_FILTRO, modo: "empresa" }, null).vazio).toBe(true);
  });

  it("sem fornecedores e busca no texto, com os curingas escapados", () => {
    const condicoes = condicoesDoFiltro({ ...SEM_FILTRO, semFornecedores: true, busca: " 100%_ok " }, null);
    expect(condicoes.ou).toEqual(["tipo_remetente.is.null,tipo_remetente.neq.1"]);
    expect(condicoes.busca).toBe("%100\\%\\_ok%");
  });

  it("descreverFiltro", () => {
    expect(descreverFiltro({ ...SEM_FILTRO, modo: "itens", itens: ["3", "7"], semFornecedores: true })).toBe(
      "itens 3 e 7, as mensagens gerais e as dirigidas à sua empresa; sem as de fornecedores",
    );
    expect(descreverFiltro({ ...SEM_FILTRO, modo: "empresa", busca: "amostra" })).toBe("só as dirigidas à sua empresa; com o texto “amostra”");
    expect(descreverFiltro({ ...SEM_FILTRO, modo: "itens", itens: ["5"] })).toBe("item 5, as mensagens gerais e as dirigidas à sua empresa");
    expect(descreverFiltro(SEM_FILTRO)).toBe("");
  });
});
