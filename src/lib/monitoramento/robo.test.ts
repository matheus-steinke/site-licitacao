import { describe, expect, it } from "vitest";

import { conferirCompras, criarFonteDoToken, criarRobo, paraGravar, type CompraDaRodada } from "./robo";

const CHAVE_A = "15518005000922026";
const CHAVE_B = "15501205000842026";
const PASSE = "p".repeat(72);

type Pedido = { url: URL; init?: RequestInit };
type Resposta = { status: number; corpo?: unknown };

/** Um Serpro e um banco de mentira: cada pedido passa por `responder`, e tudo fica anotado. */
function mundo(responder: (pedido: Pedido, anteriores: Pedido[]) => Resposta) {
  const pedidos: Pedido[] = [];
  const buscar = (async (endereco: RequestInfo | URL, init?: RequestInit) => {
    const pedido = { url: new URL(String(endereco)), init };
    const resposta = responder(pedido, pedidos);
    pedidos.push(pedido);
    return new Response(resposta.corpo === undefined ? null : JSON.stringify(resposta.corpo), { status: resposta.status });
  }) as typeof fetch;
  const chats = () => pedidos.filter((p) => p.url.pathname.includes("/chat/"));
  return { buscar, pedidos, chats };
}

function mensagem(n: number, extra: Record<string, unknown> = {}) {
  return {
    chaveMensagem: `m${n}`,
    texto: `Mensagem ${n}`,
    dataHora: `2026-12-11 09:00:${String(n).padStart(2, "0")}.000`,
    categoria: "9",
    tipoRemetente: "3",
    ...extra,
  };
}

function compra(chave: string, extra: Partial<CompraDaRodada> = {}): CompraDaRodada {
  return { compra_id: `id-${chave}`, chave, desde: null, diligencias: false, desde_diligencias: null, ...extra };
}

const tokenFixo = async () => "tk";

describe("paraGravar", () => {
  it("converte a hora de Brasília e os números", () => {
    expect(paraGravar({ chaveMensagem: "a", texto: "Olá", dataHora: "2026-12-11 09:00:01.880", categoria: "8", identificadorItem: "G1", tipoRemetente: "3", identificadorDestinatario: null })).toEqual({
      chave: "a",
      texto: "Olá",
      em: "2026-12-11T12:00:01.880Z",
      categoria: 8,
      remetente: 3,
      item: "G1",
      destinatario: null,
    });
  });

  it("guarda o CNPJ do destinatário, mas nunca o CPF", () => {
    const base = { chaveMensagem: "a", texto: "", dataHora: "2026-12-11 09:00:00", categoria: null, identificadorItem: null, tipoRemetente: null };
    expect(paraGravar({ ...base, identificadorDestinatario: "12.345.678/0001-90" })?.destinatario).toBe("12345678000190");
    expect(paraGravar({ ...base, identificadorDestinatario: "12abc678000190" })?.destinatario).toBe("12ABC678000190");
    expect(paraGravar({ ...base, identificadorDestinatario: "123.456.789-09" })?.destinatario).toBe("PF");
  });

  it("ignora mensagem sem data legível e categoria estranha", () => {
    const base = { chaveMensagem: "a", texto: "", identificadorItem: null, tipoRemetente: "x", identificadorDestinatario: null };
    expect(paraGravar({ ...base, dataHora: "ontem", categoria: "1" })).toBeNull();
    expect(paraGravar({ ...base, dataHora: "2026-12-11 09:00:00", categoria: "123456" })).toMatchObject({ categoria: null, remetente: null });
  });
});

describe("conferirCompras", () => {
  it("traz só o que é novo e devolve de onde continuar", async () => {
    const { buscar, chats } = mundo(() => ({ status: 200, corpo: [mensagem(1), mensagem(2)] }));
    const [resultado] = await conferirCompras([compra(CHAVE_A, { desde: "2026-12-11T08:59:00.000" })], tokenFixo, { buscar });
    expect(resultado).toMatchObject({ compra_id: `id-${CHAVE_A}`, consultas: 1, chat: { ok: true, desde: "2026-12-11T09:00:02.000" } });
    expect(resultado.chat.ok && resultado.chat.mensagens.map((m) => m.chave)).toEqual(["m1", "m2"]);
    expect(resultado.diligencias).toBeUndefined();
    const pedido = chats()[0];
    expect(pedido.url.pathname).toBe(`/integra-compras/v1/chat/${CHAVE_A}`);
    expect(pedido.url.searchParams.get("desde")).toBe("2026-12-11T08:59:00.000");
    expect(pedido.url.searchParams.get("ordem")).toBe("asc");
    expect((pedido.init?.headers as Record<string, string>).Authorization).toBe("Bearer tk");
  });

  it("sem mensagens (404) a conferência vale e o ponto de partida fica como estava", async () => {
    const { buscar } = mundo(() => ({ status: 404, corpo: [] }));
    const [resultado] = await conferirCompras([compra(CHAVE_A)], tokenFixo, { buscar });
    expect(resultado).toEqual({ compra_id: `id-${CHAVE_A}`, consultas: 1, chat: { ok: true, desde: null, mensagens: [] } });
  });

  it("lê as páginas seguintes com o mesmo ponto de partida", async () => {
    const { buscar, chats } = mundo((pedido) => {
      const pagina = Number(pedido.url.searchParams.get("page"));
      return pagina < 2 ? { status: 206, corpo: [mensagem(pagina + 1)] } : { status: 200, corpo: [mensagem(3)] };
    });
    const [resultado] = await conferirCompras([compra(CHAVE_A, { desde: "2026-12-11T08:00:00.000" })], tokenFixo, { buscar });
    expect(resultado.consultas).toBe(3);
    expect(resultado.chat.ok && resultado.chat.mensagens).toHaveLength(3);
    expect(chats().map((p) => p.url.searchParams.get("page"))).toEqual(["0", "1", "2"]);
    expect(new Set(chats().map((p) => p.url.searchParams.get("desde")))).toEqual(new Set(["2026-12-11T08:00:00.000"]));
  });

  it("para em 5 páginas por rodada", async () => {
    const { buscar, chats } = mundo(() => ({ status: 206, corpo: [mensagem(1)] }));
    await conferirCompras([compra(CHAVE_A)], tokenFixo, { buscar });
    expect(chats()).toHaveLength(5);
  });

  it("consulta as diligências só quando pedido, com o ponto de partida delas", async () => {
    const { buscar, chats } = mundo((pedido) =>
      pedido.url.pathname.endsWith("/diligencias") ? { status: 200, corpo: [mensagem(7)] } : { status: 404, corpo: [] },
    );
    const [resultado] = await conferirCompras([compra(CHAVE_A, { diligencias: true, desde_diligencias: "2026-12-10T10:00:00.000" })], tokenFixo, { buscar });
    expect(resultado.consultas).toBe(2);
    expect(resultado.diligencias).toMatchObject({ ok: true, desde: "2026-12-11T09:00:07.000" });
    expect(chats()[1].url.searchParams.get("desde")).toBe("2026-12-10T10:00:00.000");
  });

  it("erro do Serpro vira erro da licitação, sem contar consulta nem tentar as diligências", async () => {
    const { buscar, chats } = mundo((pedido) => (pedido.url.pathname.includes(CHAVE_A) ? { status: 502, corpo: "fora" } : { status: 200, corpo: [mensagem(1)] }));
    const resultados = await conferirCompras([compra(CHAVE_A, { diligencias: true }), compra(CHAVE_B)], tokenFixo, { buscar, paralelas: 1 });
    expect(resultados[0]).toMatchObject({ consultas: 0, chat: { ok: false } });
    expect(resultados[0].chat.ok === false && resultados[0].chat.erro).toContain("502");
    expect(resultados[0].diligencias).toBeUndefined();
    expect(resultados[1]).toMatchObject({ consultas: 1, chat: { ok: true } });
    expect(chats()).toHaveLength(2);
  });

  it("se uma página falha depois de outra chegar, aproveita o que chegou", async () => {
    const { buscar } = mundo((pedido) => (pedido.url.searchParams.get("page") === "0" ? { status: 206, corpo: [mensagem(1)] } : { status: 500 }));
    const [resultado] = await conferirCompras([compra(CHAVE_A)], tokenFixo, { buscar });
    expect(resultado).toMatchObject({ consultas: 1, chat: { ok: true, desde: "2026-12-11T09:00:01.000" } });
  });

  it("token recusado: pede outro e tenta de novo, uma vez", async () => {
    const pedidosDeToken: boolean[] = [];
    const token = async (renovar = false) => {
      pedidosDeToken.push(renovar);
      return renovar ? "novo" : "velho";
    };
    const { buscar, chats } = mundo((pedido) =>
      (pedido.init?.headers as Record<string, string>).Authorization === "Bearer novo" ? { status: 200, corpo: [mensagem(1)] } : { status: 401 },
    );
    const [resultado] = await conferirCompras([compra(CHAVE_A)], token, { buscar });
    expect(resultado).toMatchObject({ consultas: 1, chat: { ok: true } });
    expect(pedidosDeToken).toEqual([false, true]);
    expect(chats()).toHaveLength(2);

    const sempre401 = mundo(() => ({ status: 401 }));
    const [recusado] = await conferirCompras([compra(CHAVE_A)], token, { buscar: sempre401.buscar });
    expect(recusado).toMatchObject({ consultas: 0, chat: { ok: false } });
    expect(sempre401.chats()).toHaveLength(2);
  });

  it("sem token, todas as licitações ficam com o erro e nada é consultado", async () => {
    const { buscar, pedidos } = mundo(() => ({ status: 200, corpo: [] }));
    const resultados = await conferirCompras(
      [compra(CHAVE_A), compra(CHAVE_B)],
      async () => {
        throw new Error("O Serpro recusou as chaves de acesso.");
      },
      { buscar },
    );
    expect(resultados).toHaveLength(2);
    expect(resultados.every((r) => r.consultas === 0 && !r.chat.ok)).toBe(true);
    expect(pedidos).toHaveLength(0);
  });

  it("depois do prazo da rodada, o que sobrou fica para a próxima", async () => {
    let relogio = 0;
    const { buscar } = mundo(() => {
      relogio += 6_000;
      return { status: 404, corpo: [] };
    });
    const resultados = await conferirCompras([compra(CHAVE_A), compra(CHAVE_B), compra("15501205000852026")], tokenFixo, {
      buscar,
      paralelas: 1,
      prazoDaRodadaMs: 9_000,
      agora: () => relogio,
    });
    expect(resultados.map((r) => r.compra_id)).toEqual([`id-${CHAVE_A}`, `id-${CHAVE_B}`]);
  });
});

describe("criarFonteDoToken", () => {
  it("guarda o token, renova perto do vencimento e não pede dois ao mesmo tempo", async () => {
    let relogio = 1_000_000;
    let n = 0;
    const { buscar, pedidos } = mundo(() => ({ status: 200, corpo: { access_token: `t${++n}`, expires_in: 3600 } }));
    const token = criarFonteDoToken({ consumerKey: "k", consumerSecret: "s" }, buscar, () => relogio);
    expect(await Promise.all([token(), token(), token()])).toEqual(["t1", "t1", "t1"]);
    expect(pedidos).toHaveLength(1);

    relogio += 3_550_000; // faltam 50 segundos para vencer
    expect(await token()).toBe("t2");

    // Recusado logo depois de renovado (outra consulta já pediu): usa o que acabou de chegar.
    expect(await token(true)).toBe("t2");
    relogio += 10_000;
    expect(await token(true)).toBe("t3");
    expect(pedidos).toHaveLength(3);
  });
});

describe("criarRobo", () => {
  const AMBIENTE: Record<string, string> = {
    SUPABASE_URL: "https://abc.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY: "servico",
    SERPRO_CONSUMER_KEY: "k",
    SERPRO_CONSUMER_SECRET: "s",
  };
  const pedir = (passe: string | null = PASSE, method = "POST") =>
    new Request("https://abc.supabase.co/functions/v1/monitorar", { method, headers: passe ? { "x-passe": passe } : {}, body: method === "POST" ? "{}" : undefined });

  const FILA_VAZIA = { mensagens: [], empresas: [] };
  function cenario(inicio: unknown, chat: (pedido: Pedido) => Resposta = () => ({ status: 404, corpo: [] }), filas: unknown[] = []) {
    let lote = 0;
    return mundo((pedido) => {
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_iniciar")) return { status: 200, corpo: inicio };
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_gravar")) return { status: 200, corpo: { compras: 1, novas: 1, erros: 0 } };
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_alertas_pendentes")) return { status: 200, corpo: filas[lote++] ?? FILA_VAZIA };
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_alertas_gravar")) {
        const corpo = JSON.parse(String(pedido.init?.body)).p_classificadas;
        return { status: 200, corpo: { mensagens: corpo.mensagens.length, alertas: corpo.alertas.length } };
      }
      if (pedido.url.pathname.endsWith("/rpc/claude_envios_pendentes")) return { status: 200, corpo: { ok: true, site: null, envios: [] } };
      if (pedido.url.pathname === "/token") return { status: 200, corpo: { access_token: "tk", expires_in: 3600 } };
      return chat(pedido);
    });
  }
  const corpoDe = (pedido: Pedido) => JSON.parse(String(pedido.init?.body));
  const rpc = (pedidos: Pedido[], nome: string) => pedidos.filter((p) => p.url.pathname.endsWith(`/rpc/${nome}`));

  it("recusa quem não é o agendador, sem tocar no banco", async () => {
    const m = cenario({ rodar: true, compras: [] });
    const robo = criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar });
    expect((await robo(pedir(PASSE, "GET"))).status).toBe(405);
    expect((await robo(pedir(null))).status).toBe(401);
    expect((await robo(pedir("curto"))).status).toBe(401);
    expect(m.pedidos).toHaveLength(0);
  });

  it("passe errado: o banco recusa e a função responde 401", async () => {
    const m = cenario({ rodar: false, motivo: "passe" });
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    expect(resposta.status).toBe(401);
    expect(m.pedidos).toHaveLength(1);
    expect(corpoDe(m.pedidos[0])).toEqual({ p_passe: PASSE, p_maximo: 60 });
    const cabecalhos = m.pedidos[0].init?.headers as Record<string, string>;
    expect(cabecalhos.apikey).toBe("servico");
    expect(cabecalhos.Authorization).toBe("Bearer servico");
  });

  it("robô desligado ou rodada cedo demais: não consulta o Serpro nem grava", async () => {
    for (const motivo of ["desligado", "cedo"]) {
      const m = cenario({ rodar: false, motivo });
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
      expect(resposta.status).toBe(200);
      expect(await resposta.json()).toEqual({ rodar: false, motivo });
      expect(m.pedidos).toHaveLength(1);
    }
  });

  it("conferência das chaves com o robô desligado: só pede o token e diz se o Serpro aceitou", async () => {
    const conferir = () =>
      new Request("https://abc.supabase.co/functions/v1/monitorar", { method: "POST", headers: { "x-passe": PASSE, "x-conferir": "chaves" }, body: "{}" });
    const ok = cenario({ rodar: false, motivo: "desligado" });
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: ok.buscar })(conferir());
    expect(await resposta.json()).toEqual({ rodar: false, motivo: "desligado", chaves: { situacao: "ok" } });
    expect(ok.pedidos.map((p) => p.url.pathname)).toEqual(["/rest/v1/rpc/monitoramento_rodada_iniciar", "/token"]);

    const semChaves = cenario({ rodar: false, motivo: "desligado" });
    const faltando = await criarRobo((nome) => (nome.startsWith("SERPRO") ? undefined : AMBIENTE[nome]), { buscar: semChaves.buscar })(conferir());
    expect(await faltando.json()).toEqual({ rodar: false, motivo: "desligado", chaves: { situacao: "faltando" } });
    expect(semChaves.pedidos).toHaveLength(1);

    const recusa = mundo((pedido) => (pedido.url.pathname === "/token" ? { status: 401, corpo: {} } : { status: 200, corpo: { rodar: false, motivo: "desligado" } }));
    const recusadas = await criarRobo((nome) => AMBIENTE[nome], { buscar: recusa.buscar })(conferir());
    expect((await recusadas.json()).chaves.situacao).toBe("recusadas");

    // Passe errado não confere nada.
    const errado = cenario({ rodar: false, motivo: "passe" });
    expect((await criarRobo((nome) => AMBIENTE[nome], { buscar: errado.buscar })(conferir())).status).toBe(401);
    expect(errado.pedidos).toHaveLength(1);
  });

  it("rodada completa: lista, consulta e grava", async () => {
    const m = cenario({ rodar: true, compras: [compra(CHAVE_A), { compra_id: "x", chave: "errada" }] }, () => ({ status: 200, corpo: [mensagem(1)] }));
    const robo = criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar });
    const resposta = await robo(pedir());
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ rodar: true, resumo: { compras: 1, novas: 1, erros: 0 }, alertas: { mensagens: 0, alertas: 0 }, claude: { enviados: 0, falhas: 0 } });
    const gravado = corpoDe(rpc(m.pedidos, "monitoramento_rodada_gravar")[0]);
    expect(gravado.p_resultados).toHaveLength(1);
    expect(gravado.p_resultados[0]).toMatchObject({ compra_id: `id-${CHAVE_A}`, consultas: 1, chat: { ok: true, desde: "2026-12-11T09:00:01.000" } });
    expect(gravado.p_resultados[0].chat.mensagens[0]).toMatchObject({ chave: "m1", em: "2026-12-11T12:00:01.000Z", categoria: 9, remetente: 3 });

    // Na chamada seguinte o token é o mesmo: não pede outro.
    await robo(pedir());
    expect(m.pedidos.filter((p) => p.url.pathname === "/token")).toHaveLength(1);
  });

  it("depois de gravar o chat, passa as mensagens novas pelas regras e grava os alertas de cada empresa", async () => {
    const fila = {
      mensagens: [
        { id: 7, compra_id: "c1", texto: "Senhor fornecedor, envie a proposta até as 16:00.", enviada_em: "2026-12-14T17:00:00+00:00", categoria: 8, tipo_remetente: 3, item: "1", destinatario: "11222333000181", tem_destinatario: true },
        { id: 8, compra_id: "c1", texto: "Item 2 aberto para lances.", enviada_em: "2026-12-14T17:01:00+00:00", categoria: 2, tipo_remetente: 0, item: "2", destinatario: null, tem_destinatario: false },
      ],
      empresas: [
        { compra_id: "c1", org_id: "org-a", cnpj: "11222333000181", razao_social: "Empresa A Ltda", palavras: [], itens: ["1"] },
        { compra_id: "c1", org_id: "org-b", cnpj: "44555666000199", razao_social: "Empresa B Ltda", palavras: ["proposta"], itens: [] },
      ],
    };
    const m = cenario({ rodar: true, compras: [] }, undefined, [fila]);
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    expect(await resposta.json()).toEqual({ rodar: true, resumo: { compras: 1, novas: 1, erros: 0 }, alertas: { mensagens: 2, alertas: 2 }, claude: { enviados: 0, falhas: 0 } });
    expect(m.pedidos.map((p) => p.url.pathname.replace("/rest/v1/rpc/", ""))).toEqual([
      "monitoramento_rodada_iniciar",
      "monitoramento_rodada_gravar",
      "monitoramento_alertas_pendentes",
      "monitoramento_alertas_gravar",
      "claude_envios_pendentes",
    ]);
    expect(corpoDe(rpc(m.pedidos, "monitoramento_alertas_pendentes")[0])).toEqual({ p_maximo: 200 });
    const gravado = corpoDe(rpc(m.pedidos, "monitoramento_alertas_gravar")[0]).p_classificadas;
    expect(gravado.mensagens).toEqual([7, 8]);
    expect(gravado.alertas).toHaveLength(2);
    expect(gravado.alertas[0]).toMatchObject({
      mensagem_id: 7,
      org_id: "org-a",
      nivel: "urgente",
      motivos: ["dirigida", "item_do_catalogo"],
      prazo_tipo: "prazo",
      prazo_em: "2026-12-14T19:00:00.000Z",
      regras: 1,
    });
    // Para a outra empresa a mensagem é dirigida a um concorrente: só a palavra-chave conta.
    expect(gravado.alertas[1]).toMatchObject({ mensagem_id: 7, org_id: "org-b", nivel: "importante", motivos: ["palavra_chave"], palavras: ["proposta"] });
  });

  it("fila grande: no máximo 3 lotes de alertas por rodada, e para quando o lote vem incompleto", async () => {
    const lote = (de: number, quantas: number) => ({
      mensagens: Array.from({ length: quantas }, (_, i) => ({ id: de + i, compra_id: "c1", texto: "Item aberto.", enviada_em: "2026-12-14T17:00:00+00:00", categoria: 2, tipo_remetente: 0, item: null, destinatario: null, tem_destinatario: false })),
      empresas: [],
    });
    const cheia = cenario({ rodar: true, compras: [] }, undefined, [lote(1, 200), lote(201, 200), lote(401, 200), lote(601, 200)]);
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: cheia.buscar })(pedir());
    expect((await resposta.json()).alertas).toEqual({ mensagens: 600, alertas: 0 });
    expect(rpc(cheia.pedidos, "monitoramento_alertas_pendentes")).toHaveLength(3);

    const parcial = cenario({ rodar: true, compras: [] }, undefined, [lote(1, 200), lote(201, 5), lote(206, 200)]);
    await criarRobo((nome) => AMBIENTE[nome], { buscar: parcial.buscar })(pedir());
    expect(rpc(parcial.pedidos, "monitoramento_alertas_pendentes")).toHaveLength(2);
    expect(rpc(parcial.pedidos, "monitoramento_alertas_gravar")).toHaveLength(2);
  });

  it("se os alertas falham, a rodada vale e as mensagens ficam na fila para a próxima", async () => {
    const m = mundo((pedido) => {
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_iniciar")) return { status: 200, corpo: { rodar: true, compras: [] } };
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_gravar")) return { status: 200, corpo: { compras: 0, novas: 0, erros: 0 } };
      return { status: 500, corpo: { message: "fora" } };
    });
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ rodar: true, resumo: { compras: 0, novas: 0, erros: 0 }, alertas: { erro: "Os alertas falharam." }, claude: { erro: "Os envios ao Claude falharam." } });
    expect(rpc(m.pedidos, "monitoramento_alertas_gravar")).toHaveLength(0);
  });

  describe("envios ao Claude", () => {
    const TAREFA = "https://api.anthropic.com/v1/claude_code/routines/trig_01ABCDEFGHJKLMNOP/fire";
    const CHAVE = "chave-da-tarefa-com-mais-de-vinte-letras";
    const ENVIO = {
      id: 31,
      tipo: "alerta",
      endereco: TAREFA,
      chave: CHAVE,
      empresa: "Empresa A Ltda",
      oportunidade_id: "op-1",
      licitacao: { modalidade_nome: "Pregão - Eletrônico", numero_compra: "71", ano: 2026, orgao: "HOSPITAL X", municipio: "Blumenau", uf: "SC", link: "https://portal.exemplo/compra=1" },
      mensagens: [{ id: 7, origem: "sessao", enviada_em: "2026-12-14T17:00:00+00:00", texto: "Senhor fornecedor, envie a proposta até as 16:00.", item: "1", tipo_remetente: 3, motivos: ["dirigida"], palavras: [], prazo_tipo: null, prazo_em: null, prazo_trecho: null }],
      outras: 0,
    };
    function comEnvios(envios: unknown[], claude: (pedido: Pedido) => Resposta, inicio: unknown = { rodar: true, compras: [] }) {
      return mundo((pedido) => {
        if (pedido.url.hostname === "api.anthropic.com") return claude(pedido);
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_iniciar")) return { status: 200, corpo: inicio };
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_gravar")) return { status: 200, corpo: { compras: 0, novas: 0, erros: 0 } };
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_alertas_pendentes")) return { status: 200, corpo: FILA_VAZIA };
        if (pedido.url.pathname.endsWith("/rpc/claude_envios_pendentes")) return { status: 200, corpo: { ok: true, site: "https://licita.exemplo", envios } };
        if (pedido.url.pathname.endsWith("/rpc/claude_envios_gravar")) return { status: 200, corpo: { gravados: envios.length } };
        return { status: 404, corpo: [] };
      });
    }
    const soEnvios = (passe = PASSE) =>
      new Request("https://abc.supabase.co/functions/v1/monitorar", { method: "POST", headers: { "x-passe": passe, "x-so": "envios" }, body: "{}" });

    it("no fim da rodada, dispara a tarefa de cada envio e grava o resultado", async () => {
      const m = comEnvios([ENVIO], () => ({ status: 200, corpo: { type: "routine_fire", claude_code_session_id: "session_01X", claude_code_session_url: "https://claude.ai/code/session_01X" } }));
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
      expect(await resposta.json()).toMatchObject({ rodar: true, claude: { enviados: 1, falhas: 0 } });
      expect(corpoDe(rpc(m.pedidos, "claude_envios_pendentes")[0])).toEqual({ p_passe: PASSE, p_maximo: 10 });

      const disparo = m.pedidos.find((p) => p.url.hostname === "api.anthropic.com");
      expect(String(disparo?.url)).toBe(TAREFA);
      expect(disparo?.init?.method).toBe("POST");
      expect(disparo?.init?.headers).toMatchObject({ Authorization: `Bearer ${CHAVE}`, "anthropic-version": "2023-06-01", "anthropic-beta": "experimental-cc-routine-2026-04-01" });
      const texto = corpoDe(disparo as Pedido).text as string;
      expect(texto).toContain("PE 71/2026");
      expect(texto).toContain("Senhor fornecedor, envie a proposta até as 16:00.");
      expect(texto).toContain("https://licita.exemplo/monitoramento?id=op-1");

      expect(corpoDe(rpc(m.pedidos, "claude_envios_gravar")[0])).toEqual({ p_resultados: [{ id: 31, ok: true, sessao_url: "https://claude.ai/code/session_01X" }] });
      // A chave só vai para o Claude: não aparece em nada que volta para o banco nem na resposta.
      expect(JSON.stringify(corpoDe(rpc(m.pedidos, "claude_envios_gravar")[0]))).not.toContain(CHAVE);
    });

    it("com 'x-so: envios' cuida só dos envios: não começa rodada nem consulta o Serpro", async () => {
      const m = comEnvios([{ ...ENVIO, id: 40, tipo: "teste", licitacao: null, mensagens: [], oportunidade_id: null }], () => ({ status: 200, corpo: { claude_code_session_url: "https://claude.ai/code/session_01T" } }));
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(soEnvios());
      expect(resposta.status).toBe(200);
      expect(await resposta.json()).toEqual({ rodar: false, motivo: "envios", claude: { enviados: 1, falhas: 0 } });
      expect(m.pedidos.map((p) => p.url.pathname.split("/").pop())).toEqual(["claude_envios_pendentes", "fire", "claude_envios_gravar"]);
      const texto = corpoDe(m.pedidos[1]).text as string;
      expect(texto).toContain("Teste do Licita Saúde");
      expect(texto).not.toContain("Licitação:");
    });

    it("com o passe errado, 'x-so: envios' responde 401 e não dispara nada", async () => {
      const m = mundo((pedido) => (pedido.url.pathname.endsWith("/rpc/claude_envios_pendentes") ? { status: 200, corpo: { ok: false, motivo: "passe" } } : { status: 500 }));
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(soEnvios("x".repeat(40)));
      expect(resposta.status).toBe(401);
      expect(m.pedidos).toHaveLength(1);
    });

    it("chave recusada é falha definitiva; erro do servidor volta para a fila; um não atrapalha o outro", async () => {
      const m = comEnvios([ENVIO, { ...ENVIO, id: 32, endereco: TAREFA.replace("trig_01ABCDEFGHJKLMNOP", "trig_02ABCDEFGHJKLMNOP") }, { ...ENVIO, id: 33, endereco: "https://exemplo.com/roubo" }], (pedido) =>
        pedido.url.pathname.includes("trig_02") ? { status: 503 } : { status: 401, corpo: { error: "nope" } },
      );
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
      expect(await resposta.json()).toMatchObject({ rodar: true, claude: { enviados: 0, falhas: 3 } });
      const gravados = corpoDe(rpc(m.pedidos, "claude_envios_gravar")[0]).p_resultados;
      expect(gravados[0]).toMatchObject({ id: 31, ok: false, definitivo: true });
      expect(gravados[0].erro).toContain("recusou a chave");
      expect(gravados[1]).toEqual({ id: 32, ok: false, erro: "O Claude respondeu com erro (503).", definitivo: false });
      // Endereço que não é do Claude nem é chamado: a chave nunca vai para outro lugar.
      expect(gravados[2]).toMatchObject({ id: 33, ok: false, definitivo: true });
      expect(m.pedidos.filter((p) => p.url.hostname === "exemplo.com")).toHaveLength(0);
    });

    it("se o Claude ou o banco falham nos envios, a rodada vale do mesmo jeito", async () => {
      const m = mundo((pedido) => {
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_iniciar")) return { status: 200, corpo: { rodar: true, compras: [] } };
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_gravar")) return { status: 200, corpo: { compras: 0, novas: 0, erros: 0 } };
        if (pedido.url.pathname.endsWith("/rpc/monitoramento_alertas_pendentes")) return { status: 200, corpo: FILA_VAZIA };
        return { status: 500, corpo: { message: "fora" } };
      });
      const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
      expect(resposta.status).toBe(200);
      expect(await resposta.json()).toEqual({ rodar: true, resumo: { compras: 0, novas: 0, erros: 0 }, alertas: { mensagens: 0, alertas: 0 }, claude: { erro: "Os envios ao Claude falharam." } });
    });

    it("robô desligado não dispara nada na chamada normal", async () => {
      const m = comEnvios([ENVIO], () => ({ status: 200, corpo: {} }), { rodar: false, motivo: "desligado" });
      await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
      expect(rpc(m.pedidos, "claude_envios_pendentes")).toHaveLength(0);
    });
  });

  it("nada a conferir: grava a rodada vazia, para a saúde do robô, sem pedir token", async () => {
    const m = cenario({ rodar: true, compras: [] });
    await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    expect(corpoDe(rpc(m.pedidos, "monitoramento_rodada_gravar")[0])).toEqual({ p_resultados: [] });
    expect(m.pedidos.filter((p) => p.url.pathname === "/token")).toHaveLength(0);
  });

  it("sem as chaves do Serpro, registra o erro em cada licitação", async () => {
    const m = cenario({ rodar: true, compras: [compra(CHAVE_A)] });
    const semChaves = { ...AMBIENTE, SERPRO_CONSUMER_SECRET: "" };
    await criarRobo((nome) => semChaves[nome as keyof typeof semChaves], { buscar: m.buscar })(pedir());
    const gravado = corpoDe(rpc(m.pedidos, "monitoramento_rodada_gravar")[0]);
    expect(gravado.p_resultados[0]).toMatchObject({ consultas: 0, chat: { ok: false, erro: "As chaves do Serpro não estão guardadas no Supabase." } });
    expect(m.chats()).toHaveLength(0);
  });

  it("chaves recusadas pelo Serpro: o erro vai para o banco e nenhum segredo aparece", async () => {
    const m = mundo((pedido) => {
      if (pedido.url.pathname.endsWith("/rpc/monitoramento_rodada_iniciar")) return { status: 200, corpo: { rodar: true, compras: [compra(CHAVE_A)] } };
      if (pedido.url.pathname === "/token") return { status: 401, corpo: {} };
      return { status: 200, corpo: { compras: 1, novas: 0, erros: 1 } };
    });
    await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    const texto = String(rpc(m.pedidos, "monitoramento_rodada_gravar")[0].init?.body);
    expect(texto).toContain("recusou as chaves");
    expect(texto).not.toContain("servico");
    expect(texto).not.toContain(PASSE);
  });

  it("banco fora: responde 500 sem detalhe", async () => {
    const m = mundo(() => ({ status: 503, corpo: { message: "fora" } }));
    const resposta = await criarRobo((nome) => AMBIENTE[nome], { buscar: m.buscar })(pedir());
    expect(resposta.status).toBe(500);
    expect(await resposta.json()).toEqual({ erro: "A rodada falhou." });
  });

  it("sem acesso ao banco configurado, nem tenta", async () => {
    const m = cenario({ rodar: true, compras: [] });
    const resposta = await criarRobo(() => undefined, { buscar: m.buscar })(pedir());
    expect(resposta.status).toBe(500);
    expect(m.pedidos).toHaveLength(0);
  });
});
