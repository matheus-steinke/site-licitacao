import { describe, expect, it } from "vitest";

import { dispararTarefa, lerEnvio, mascararCpf, montarTexto, type EnvioPendente } from "./claude";

const TAREFA = "https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire";
const CHAVE = "chave-da-tarefa-com-mais-de-vinte-letras";
const AGORA = new Date("2026-12-14T17:05:00Z"); // 14:05 em Brasília

function bruto(extra: Record<string, unknown> = {}) {
  return {
    id: 31,
    tipo: "alerta",
    endereco: TAREFA,
    chave: CHAVE,
    empresa: "Empresa A Ltda",
    oportunidade_id: "0b9c7a52-0000-4000-8000-000000000001",
    licitacao: {
      modalidade_nome: "Pregão - Eletrônico",
      numero_compra: "71",
      ano: 2026,
      orgao: "HOSPITAL X",
      unidade_codigo: "990002",
      unidade_nome: "Almoxarifado",
      municipio: "Blumenau",
      uf: "SC",
      link: "https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=99000205000712026",
    },
    mensagens: [
      {
        id: 7,
        origem: "sessao",
        enviada_em: "2026-12-14T17:00:00+00:00",
        texto: "Senhor fornecedor, envie a proposta atualizada até as 16:00.",
        item: "1",
        tipo_remetente: 3,
        categoria: 8,
        motivos: ["dirigida", "cita_cnpj", "item_do_catalogo"],
        palavras: [],
        prazo_tipo: "prazo",
        prazo_em: "2026-12-14T19:00:00+00:00",
        prazo_trecho: "até as 16:00",
      },
    ],
    outras: 0,
    ...extra,
  };
}

const envio = (extra: Record<string, unknown> = {}) => lerEnvio(bruto(extra)) as EnvioPendente;

describe("lerEnvio", () => {
  it("lê o envio como o banco devolve", () => {
    const e = envio();
    expect(e).toMatchObject({ id: 31, tipo: "alerta", endereco: TAREFA, chave: CHAVE, empresa: "Empresa A Ltda", outras: 0 });
    expect(e.licitacao).toMatchObject({ modalidadeNome: "Pregão - Eletrônico", numeroCompra: "71", ano: 2026, orgao: "HOSPITAL X" });
    expect(e.mensagens[0]).toMatchObject({ id: 7, tipoRemetente: 3, prazoTipo: "prazo", prazoTrecho: "até as 16:00" });
  });

  it("recusa endereço que não é o disparo de uma tarefa do Claude", () => {
    for (const endereco of [
      "https://exemplo.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire",
      "http://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire",
      "https://api.anthropic.com.exemplo.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire",
      "https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire?x=1",
      "https://api.anthropic.com/v1/messages",
      `${TAREFA}\nhttps://exemplo.com`,
    ]) {
      expect(lerEnvio(bruto({ endereco })), endereco).toBeNull();
    }
  });

  it("recusa envio sem chave, de tipo estranho ou alerta sem mensagem", () => {
    expect(lerEnvio(bruto({ chave: "curta" }))).toBeNull();
    expect(lerEnvio(bruto({ chave: "chave com espaço no meio dela" }))).toBeNull();
    expect(lerEnvio(bruto({ tipo: "outro" }))).toBeNull();
    expect(lerEnvio(bruto({ mensagens: [] }))).toBeNull();
    expect(lerEnvio(bruto({ mensagens: [{ id: "x" }] }))).toBeNull();
    expect(lerEnvio(null)).toBeNull();
  });

  it("o teste não leva mensagem, mesmo que venha alguma", () => {
    expect(envio({ tipo: "teste", licitacao: null }).mensagens).toEqual([]);
  });

  it("prazo de tipo desconhecido é ignorado", () => {
    const e = envio({ mensagens: [{ ...bruto().mensagens[0], prazo_tipo: "chute", prazo_trecho: "logo" }] });
    expect(e.mensagens[0]).toMatchObject({ prazoTipo: null, prazoEm: null, prazoTrecho: null });
  });
});

describe("mascararCpf", () => {
  it("tira o CPF formatado e o que vem depois da palavra CPF", () => {
    expect(mascararCpf("Representante: João, CPF 123.456.789-09.")).toBe("Representante: João, CPF [CPF omitido].");
    expect(mascararCpf("cpf nº 12345678909 confirmado")).toBe("cpf nº [CPF omitido] confirmado");
    expect(mascararCpf("CPF: 123.456.789 - 09")).toBe("CPF: [CPF omitido]");
  });

  it("não mexe em CNPJ, telefone, valores nem em número de processo", () => {
    for (const texto of [
      "CNPJ 12.345.678/0001-90",
      "Ligue para 47999998888 ou (47) 3322-1100",
      "Valor de R$ 1.234.567,89",
      "Processo 23080.012345/2026-11",
      "Pregão 90071/2026, UASG 990002",
    ]) {
      expect(mascararCpf(texto)).toBe(texto);
    }
  });
});

describe("montarTexto", () => {
  it("leva a licitação, os links, a mensagem, o motivo e o prazo com o trecho", () => {
    const texto = montarTexto(envio(), "https://licita.exemplo/", AGORA);
    expect(texto).toContain("Alerta urgente do chat de um pregão");
    expect(texto).toContain("Empresa: Empresa A Ltda");
    expect(texto).toContain("Licitação: PE 71/2026 · HOSPITAL X (Blumenau/SC)");
    expect(texto).toContain("Unidade compradora: 990002 · Almoxarifado");
    expect(texto).toContain("No portal: https://cnetmobile.estaleiro.serpro.gov.br/");
    expect(texto).toContain("Chat no Licita Saúde: https://licita.exemplo/monitoramento?id=0b9c7a52-0000-4000-8000-000000000001");
    expect(texto).toContain("Mensagem 1 de 1 · Pregoeiro · 14/12/2026 às 14:00 · Item 1");
    expect(texto).toContain("Por que é urgente: dirigida à sua empresa · item do seu catálogo");
    expect(texto).toContain('Prazo lido na mensagem: hoje às 16:00 (trecho: "até as 16:00"). Confira na mensagem.');
    expect(texto).toContain("Senhor fornecedor, envie a proposta atualizada até as 16:00.");
    expect(texto).toContain("sem IA");
  });

  it("não inventa prazo: sem prazo lido não há linha de prazo; sem data calculada, só o trecho", () => {
    const sem = montarTexto(envio({ mensagens: [{ ...bruto().mensagens[0], prazo_tipo: null, prazo_em: null, prazo_trecho: null }] }), null, AGORA);
    expect(sem).not.toMatch(/Prazo lido|Retorno lido|Data citada/);
    expect(sem).not.toContain("Chat no Licita Saúde");
    const soTrecho = montarTexto(envio({ mensagens: [{ ...bruto().mensagens[0], prazo_em: null, prazo_trecho: "em 2 dias úteis" }] }), null, AGORA);
    expect(soTrecho).toContain('Prazo lido na mensagem, sem data calculada (trecho: "em 2 dias úteis"). Confira na mensagem.');
  });

  it("nunca leva o destinatário nem a chave, e mascara CPF escrito na mensagem", () => {
    const texto = montarTexto(
      envio({ mensagens: [{ ...bruto().mensagens[0], texto: "Sr. João (CPF 123.456.789-09), envie o documento.", destinatario: "11222333000181" }] }),
      "https://licita.exemplo",
      AGORA,
    );
    expect(texto).toContain("Sr. João (CPF [CPF omitido]), envie o documento.");
    expect(texto).not.toContain("123.456.789-09");
    expect(texto).not.toContain("11222333000181");
    expect(texto).not.toContain(CHAVE);
    expect(texto).not.toContain(TAREFA);
  });

  it("várias mensagens saem numeradas, e avisa quando ficou mensagem de fora", () => {
    const segunda = { ...bruto().mensagens[0], id: 8, texto: "Anexe o catálogo.", item: "G1", tipo_remetente: 0, origem: "diligencia", prazo_tipo: null, prazo_em: null, prazo_trecho: null };
    const texto = montarTexto(envio({ mensagens: [bruto().mensagens[0], segunda], outras: 2 }), null, AGORA);
    expect(texto).toContain("Mensagem 1 de 2 · Pregoeiro");
    expect(texto).toContain("Mensagem 2 de 2 · Sistema · 14/12/2026 às 14:00 · Grupo G1 · diligência");
    expect(texto).toContain("Há mais 2 mensagens urgentes desta licitação no chat");
  });

  it("corta mensagem comprida demais e avisa", () => {
    const texto = montarTexto(envio({ mensagens: [{ ...bruto().mensagens[0], texto: "a".repeat(4000) }] }), null, AGORA);
    expect(texto).toContain("[…cortada; a mensagem inteira está no chat]");
    expect(texto.length).toBeLessThan(3500);
  });

  // O caso do PE 88/2026 (18/12): a convocação do sistema, com o prazo, e cinco minutos depois a
  // cobrança do pregoeiro. A sessão da cobrança precisa receber a convocação.
  it("leva como contexto as mensagens urgentes anteriores do mesmo pregão, separadas da nova", () => {
    const convocacao = {
      ...bruto().mensagens[0],
      id: 5,
      enviada_em: "2026-12-14T16:02:28+00:00",
      tipo_remetente: 0,
      item: "77",
      texto: "Sr. Fornecedor, você foi convocado para enviar anexos para o item 77. Prazo para encerrar o envio: 15:05:00. Responsável: CPF 123.456.789-09.",
      motivos: ["dirigida", "cita_cnpj"],
      prazo_em: "2026-12-14T18:05:00+00:00",
      prazo_trecho: "Prazo para encerrar o envio: 15:05:00",
    };
    const pedido = { ...bruto().mensagens[0], id: 4, enviada_em: "2026-12-14T16:02:12+00:00", item: "77", texto: "Solicito a proposta adequada.", prazo_tipo: null, prazo_em: null, prazo_trecho: null };
    const cobranca = { ...bruto().mensagens[0], id: 7, item: "77", texto: "Fico no aguardo o mais breve possível.", motivos: ["dirigida"], prazo_tipo: null, prazo_em: null, prazo_trecho: null };
    const e = envio({ mensagens: [cobranca], contexto: [pedido, convocacao] });
    expect(e.contexto.map((m) => m.id)).toEqual([4, 5]);
    const texto = montarTexto(e, null, AGORA);
    const nova = texto.indexOf("MENSAGEM NOVA (é ela que pede a resposta agora):");
    const contexto = texto.indexOf("CONTEXTO: as 2 mensagens urgentes anteriores deste pregão nas últimas 24 horas, já enviadas antes a esta tarefa");
    expect(nova).toBeGreaterThan(0);
    expect(contexto).toBeGreaterThan(nova);
    expect(texto.indexOf("Fico no aguardo")).toBeGreaterThan(nova);
    expect(texto.indexOf("Fico no aguardo")).toBeLessThan(contexto);
    expect(texto).toContain("Anterior 1 de 2 · Pregoeiro · 14/12/2026 às 13:02 · Item 77");
    expect(texto).toContain("Anterior 2 de 2 · Sistema · 14/12/2026 às 13:02 · Item 77");
    expect(texto.indexOf("você foi convocado para enviar anexos")).toBeGreaterThan(contexto);
    expect(texto).toContain('Prazo lido na mensagem: hoje às 15:05 (trecho: "Prazo para encerrar o envio: 15:05:00"). Confira na mensagem.');
    // Os mesmos cuidados valem para o contexto.
    expect(texto).toContain("CPF [CPF omitido]");
    expect(texto).not.toContain("123.456.789-09");
  });

  it("uma mensagem de contexto só; a de contexto comprida é cortada mais curta; a nova não se repete no contexto", () => {
    const antiga = { ...bruto().mensagens[0], id: 3, texto: "b".repeat(4000), prazo_tipo: null, prazo_em: null, prazo_trecho: null };
    const e = envio({ contexto: [antiga, bruto().mensagens[0], "lixo"] });
    expect(e.contexto.map((m) => m.id)).toEqual([3]);
    const texto = montarTexto(e, null, AGORA);
    expect(texto).toContain("CONTEXTO: a mensagem urgente anterior deste pregão nas últimas 24 horas, já enviada antes a esta tarefa");
    expect(texto).toContain("Anterior 1 de 1 · ");
    expect(texto).toContain(`${"b".repeat(1500)} […cortada; a mensagem inteira está no chat]`);
    expect(texto).not.toContain("b".repeat(1501));
  });

  it("sem contexto o texto fica como era: não fala em mensagem nova nem em contexto", () => {
    const texto = montarTexto(envio(), null, AGORA);
    expect(envio().contexto).toEqual([]);
    expect(texto).not.toMatch(/MENSAGE(M|NS) NOVA|CONTEXTO|Anterior \d/);
  });

  it("o teste diz que é teste e não leva nada de pregão", () => {
    const texto = montarTexto(envio({ tipo: "teste", licitacao: null, mensagens: [], contexto: [bruto().mensagens[0]] }), "https://licita.exemplo", AGORA);
    expect(texto).toContain("Teste do Licita Saúde");
    expect(texto).toContain("não traz mensagem de nenhum pregão");
    expect(texto).not.toContain("Licitação");
  });
});

describe("dispararTarefa", () => {
  const responder = (status: number, corpo?: unknown) => (async () => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status })) as unknown as typeof fetch;

  it("devolve o endereço da sessão que o Claude abriu", async () => {
    expect(await dispararTarefa(envio(), "oi", responder(200, { claude_code_session_url: "https://claude.ai/code/session_01X" }))).toEqual({ ok: true, sessao_url: "https://claude.ai/code/session_01X" });
  });

  it("aceita resposta sem sessão, e ignora endereço de sessão estranho", async () => {
    expect(await dispararTarefa(envio(), "oi", responder(200, {}))).toEqual({ ok: true, sessao_url: null });
    expect(await dispararTarefa(envio(), "oi", responder(200, { claude_code_session_url: "https://exemplo.com/x" }))).toEqual({ ok: true, sessao_url: null });
    expect(await dispararTarefa(envio(), "oi", responder(202))).toEqual({ ok: true, sessao_url: null });
  });

  it("separa a falha definitiva da passageira, sem repetir o que o Claude respondeu", async () => {
    expect(await dispararTarefa(envio(), "oi", responder(401, { error: CHAVE }))).toMatchObject({ ok: false, definitivo: true });
    expect(await dispararTarefa(envio(), "oi", responder(403))).toMatchObject({ ok: false, definitivo: true });
    expect(await dispararTarefa(envio(), "oi", responder(404))).toEqual({ ok: false, erro: "O Claude não encontrou a tarefa. Confira o endereço em Configurações.", definitivo: true });
    expect(await dispararTarefa(envio(), "oi", responder(400))).toEqual({ ok: false, erro: "O Claude recusou o pedido (400).", definitivo: true });
    expect(await dispararTarefa(envio(), "oi", responder(429))).toMatchObject({ ok: false, definitivo: false });
    expect(await dispararTarefa(envio(), "oi", responder(500))).toEqual({ ok: false, erro: "O Claude respondeu com erro (500).", definitivo: false });
    expect(JSON.stringify(await dispararTarefa(envio(), "oi", responder(401, { error: CHAVE })))).not.toContain(CHAVE);
  });

  it("rede fora ou demora viram falha passageira, sem lançar erro", async () => {
    const fora = (async () => {
      throw new Error(`falha ao chamar com ${CHAVE}`);
    }) as unknown as typeof fetch;
    expect(await dispararTarefa(envio(), "oi", fora)).toEqual({ ok: false, erro: "Não foi possível chamar o Claude.", definitivo: false });
    const lenta = (async () => {
      throw new DOMException("demorou", "TimeoutError");
    }) as unknown as typeof fetch;
    expect(await dispararTarefa(envio(), "oi", lenta)).toEqual({ ok: false, erro: "O Claude não respondeu a tempo.", definitivo: false });
  });

  it("não chama endereço que não é do Claude", async () => {
    let chamou = false;
    const espia = (async () => {
      chamou = true;
      return new Response("{}");
    }) as unknown as typeof fetch;
    expect(await dispararTarefa({ ...envio(), endereco: "https://exemplo.com/roubo" }, "oi", espia)).toMatchObject({ ok: false, definitivo: true });
    expect(chamou).toBe(false);
  });
});
