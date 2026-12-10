import { describe, expect, it } from "vitest";

import {
  chaveDaCompra,
  chavesDoSerpro,
  consultarChat,
  ErroDoSerpro,
  instanteDaMensagem,
  lerMensagens,
  paraODesde,
  pedirToken,
  resumirAtrasos,
} from "./serpro";

const CHAVES = { consumerKey: "chave", consumerSecret: "segredo" };

/** Um "fetch" de mentira que guarda os pedidos e devolve as respostas na ordem. */
function falso(...respostas: { status: number; corpo?: unknown }[]) {
  const pedidos: { url: string; init?: RequestInit }[] = [];
  const buscar = (async (url: RequestInfo | URL, init?: RequestInit) => {
    pedidos.push({ url: String(url), init });
    const resposta = respostas.shift() ?? { status: 500 };
    return new Response(resposta.corpo === undefined ? null : JSON.stringify(resposta.corpo), { status: resposta.status });
  }) as typeof fetch;
  return { buscar, pedidos };
}

describe("chavesDoSerpro", () => {
  it("só existe com as duas chaves", () => {
    expect(chavesDoSerpro({})).toBeNull();
    expect(chavesDoSerpro({ SERPRO_CONSUMER_KEY: "a" })).toBeNull();
    expect(chavesDoSerpro({ SERPRO_CONSUMER_KEY: " a ", SERPRO_CONSUMER_SECRET: "b\n" })).toEqual({ consumerKey: "a", consumerSecret: "b" });
  });
});

describe("chaveDaCompra", () => {
  it("lê a chave do link do Compras.gov guardado pelo PNCP", () => {
    expect(chaveDaCompra("https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=03010005000192026")).toBe(
      "03010005000192026",
    );
    expect(chaveDaCompra("https://www.compras.gov.br/algum/caminho?x=1&compra=15316305000992026")).toBe("15316305000992026");
  });

  it("não inventa chave para outros portais nem para links incompletos", () => {
    expect(chaveDaCompra(null)).toBeNull();
    expect(chaveDaCompra("não é link")).toBeNull();
    expect(chaveDaCompra("https://licitacoes-e2.bb.com.br/aop-inter-estatico/licitacao/123?compra=03010005000192026")).toBeNull();
    expect(chaveDaCompra("https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=123")).toBeNull();
    expect(chaveDaCompra("https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras")).toBeNull();
  });
});

describe("pedirToken", () => {
  it("manda as chaves em Basic e guarda quando o token vence", async () => {
    const { buscar, pedidos } = falso({ status: 200, corpo: { access_token: "abc", expires_in: 3295, token_type: "Bearer" } });
    const token = await pedirToken(CHAVES, buscar, 1_000_000);
    expect(token).toEqual({ token: "abc", venceEm: 1_000_000 + 3_295_000 });
    expect(pedidos[0].url).toBe("https://gateway.apiserpro.serpro.gov.br/token");
    const cabecalhos = pedidos[0].init?.headers as Record<string, string>;
    expect(cabecalhos.Authorization).toBe(`Basic ${Buffer.from("chave:segredo").toString("base64")}`);
    expect(pedidos[0].init?.body).toBe("grant_type=client_credentials");
  });

  it("explica quando as chaves são recusadas, sem repetir as chaves", async () => {
    const { buscar } = falso({ status: 401, corpo: { error_description: "invalid client" } });
    const erro = await pedirToken(CHAVES, buscar).catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroDoSerpro);
    expect((erro as ErroDoSerpro).message).toContain("recusou as chaves");
    expect((erro as ErroDoSerpro).message).not.toContain("segredo");
  });
});

describe("lerMensagens", () => {
  it("lê o formato da documentação e ignora o que vier sem identificador ou data", () => {
    const mensagens = lerMensagens([
      {
        chaveCompra: { numeroUasg: 999988, idModalidade: 3, numero: 1, ano: 2026 },
        identificadorItem: "1",
        chaveMensagem: "a15915db-8e1d-42fb-9320-fa8e20b38ad8",
        texto: "A abertura do item 1 para lances está agendada para daqui a 10 minutos.",
        categoria: "2",
        dataHora: "2026-02-05 16:15:00.466",
        tipoRemetente: "0",
      },
      { chaveMensagem: "b", texto: "Convocado", categoria: 8, dataHora: "2026-05-08T14:30:11.271Z", tipoRemetente: "3", identificadorDestinatario: "12345678000190" },
      { texto: "sem identificador", dataHora: "2026-05-08T14:30:11.271Z" },
      { chaveMensagem: "c", texto: "sem data" },
      "lixo",
    ]);
    expect(mensagens).toHaveLength(2);
    expect(mensagens[0]).toMatchObject({ identificadorItem: "1", categoria: "2", tipoRemetente: "0", identificadorDestinatario: null });
    expect(mensagens[1]).toMatchObject({ categoria: "8", identificadorDestinatario: "12345678000190", identificadorItem: null });
    expect(lerMensagens({ erro: "x" })).toEqual([]);
  });
});

describe("datas da mensagem", () => {
  it("lê a data com ou sem indicação de fuso (sem indicação, horário de Brasília)", () => {
    expect(instanteDaMensagem("2026-05-08T14:30:11.271Z")?.toISOString()).toBe("2026-05-08T14:30:11.271Z");
    expect(instanteDaMensagem("2026-12-10 14:30:01.880")?.toISOString()).toBe("2026-12-10T17:30:01.880Z");
    expect(instanteDaMensagem("2026-12-10 22:15:00.144")?.toISOString()).toBe("2026-12-11T01:15:00.144Z");
    expect(instanteDaMensagem("2026-02-05T13:15:00-03:00")?.toISOString()).toBe("2026-02-05T16:15:00.000Z");
    expect(instanteDaMensagem("ontem")).toBeNull();
  });

  it("monta o parâmetro desde no mesmo fuso em que a data veio", () => {
    expect(paraODesde("2026-02-05 16:15:00.144")).toBe("2026-02-05T16:15:00.144");
    expect(paraODesde("2026-05-08T14:30:11.271Z")).toBe("2026-05-08T14:30:11.271");
    expect(paraODesde("2026-05-08T14:30:11")).toBe("2026-05-08T14:30:11.000");
    expect(paraODesde("ontem")).toBeNull();
  });
});

describe("consultarChat", () => {
  it("monta a consulta com ordem, desde e paginação", async () => {
    const { buscar, pedidos } = falso({ status: 200, corpo: [{ chaveMensagem: "a", texto: "oi", dataHora: "2026-05-08T14:30:11.271Z" }] });
    const resposta = await consultarChat("token", "03010005000192026", { desde: "2026-05-08T14:30:00.000", tamanho: 100, pagina: 0 }, buscar);
    expect(resposta).toMatchObject({ status: 200, temMais: false });
    expect(resposta.mensagens).toHaveLength(1);
    const url = new URL(pedidos[0].url);
    expect(url.pathname).toBe("/integra-compras/v1/chat/03010005000192026");
    expect(Object.fromEntries(url.searchParams)).toEqual({ ordem: "asc", desde: "2026-05-08T14:30:00.000", page: "0", size: "100" });
    expect((pedidos[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer token");
  });

  it("consulta as diligências e avisa quando há mais páginas (206)", async () => {
    const { buscar, pedidos } = falso({ status: 206, corpo: [] });
    const resposta = await consultarChat("token", "03010005000192026", { ordem: "desc", diligencias: true }, buscar);
    expect(resposta.temMais).toBe(true);
    expect(new URL(pedidos[0].url).pathname).toBe("/integra-compras/v1/chat/03010005000192026/diligencias");
  });

  it("trata 404 como chat sem mensagens", async () => {
    const { buscar } = falso({ status: 404 });
    expect(await consultarChat("token", "03010005000192026", {}, buscar)).toEqual({ status: 404, mensagens: [], temMais: false });
  });

  it("recusa chave de compra fora do formato, sem consultar", async () => {
    const { buscar, pedidos } = falso();
    await expect(consultarChat("token", "123", {}, buscar)).rejects.toBeInstanceOf(ErroDoSerpro);
    expect(pedidos).toHaveLength(0);
  });

  it("diferencia token vencido, acesso negado e limite de frequência", async () => {
    for (const status of [401, 403, 429, 502]) {
      const { buscar } = falso({ status, corpo: {} });
      const erro = await consultarChat("token", "03010005000192026", {}, buscar).catch((e: unknown) => e);
      expect(erro).toBeInstanceOf(ErroDoSerpro);
      expect((erro as ErroDoSerpro).status).toBe(status);
    }
  });
});

describe("resumirAtrasos", () => {
  it("dá mediana, 90% e máximo", () => {
    expect(resumirAtrasos([])).toBeNull();
    expect(resumirAtrasos([4])).toEqual({ quantidade: 1, mediana: 4, p90: 4, maximo: 4 });
    expect(resumirAtrasos([10, 1, 2, 3, 4, 5, 6, 7, 8, 9])).toEqual({ quantidade: 10, mediana: 5, p90: 9, maximo: 10 });
  });
});
