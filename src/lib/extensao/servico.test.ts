import { describe, expect, it } from "vitest";

import { criarServicoDaExtensao, lerChave, lerPedido, versaoMenor, VERSAO_MINIMA_DA_EXTENSAO } from "./servico";

const CHAVE = `lsx_${"a".repeat(64)}`;
const AMBIENTE: Record<string, string> = { SUPABASE_URL: "https://banco.exemplo/", SUPABASE_SERVICE_ROLE_KEY: "chave-do-servico" };

type Chamada = { url: string; corpo: unknown; autorizacao: string | null };

function montar(resposta: unknown | (() => Response), ambiente: Record<string, string> = AMBIENTE) {
  const chamadas: Chamada[] = [];
  const buscar = (async (url: RequestInfo | URL, opcoes?: RequestInit) => {
    chamadas.push({
      url: String(url),
      corpo: JSON.parse(String(opcoes?.body)),
      autorizacao: new Headers(opcoes?.headers).get("authorization"),
    });
    return typeof resposta === "function" ? (resposta as () => Response)() : new Response(JSON.stringify(resposta), { status: 200 });
  }) as typeof fetch;
  return { atender: criarServicoDaExtensao((nome) => ambiente[nome], { buscar }), chamadas };
}

function pedido(corpo: unknown, cabecalhos: Record<string, string> = {}, metodo = "POST"): Request {
  return new Request("https://servico.exemplo/extensao", {
    method: metodo,
    headers: cabecalhos,
    body: metodo === "POST" ? (typeof corpo === "string" ? corpo : JSON.stringify(corpo)) : undefined,
  });
}

describe("lerChave", () => {
  it("aceita só a chave no formato da extensão", () => {
    expect(lerChave(`Bearer ${CHAVE}`)).toBe(CHAVE);
    expect(lerChave(`bearer   ${CHAVE}`)).toBe(CHAVE);
    expect(lerChave(CHAVE)).toBeNull();
    expect(lerChave("Bearer lsx_curta")).toBeNull();
    expect(lerChave(`Bearer ${CHAVE.toUpperCase()}`)).toBeNull();
    expect(lerChave(null)).toBeNull();
  });
});

describe("versaoMenor", () => {
  it("compara número a número", () => {
    expect(versaoMenor("0.1.0", "0.1.0")).toBe(false);
    expect(versaoMenor("0.0.9", "0.1.0")).toBe(true);
    expect(versaoMenor("1.2.0", "1.10.0")).toBe(true);
    expect(versaoMenor("1.10", "1.2.5")).toBe(false);
    expect(versaoMenor("1.0", "1.0.0")).toBe(false);
  });
});

describe("lerPedido", () => {
  it("lê o pedido de ligar", () => {
    expect(lerPedido({ acao: "ligar", codigo: " abcde-fghjk ", nome: " Chrome no Windows ", versao: "0.1.0" }, null)).toEqual({
      ok: true,
      pedido: { acao: "ligar", codigo: "abcde-fghjk", nome: "Chrome no Windows", versao: "0.1.0" },
    });
  });

  it("ligar sem código ou sem versão é pedido inválido", () => {
    expect(lerPedido({ acao: "ligar", versao: "0.1.0" }, null)).toMatchObject({ ok: false, status: 400 });
    expect(lerPedido({ acao: "ligar", codigo: "x".repeat(41), versao: "0.1.0" }, null)).toMatchObject({ ok: false, status: 400 });
    expect(lerPedido({ acao: "ligar", codigo: "ABCDE-FGHJK" }, null)).toMatchObject({ ok: false, status: 400 });
    expect(lerPedido({ acao: "ligar", codigo: "ABCDE-FGHJK", versao: "beta" }, null)).toMatchObject({ ok: false, status: 400 });
  });

  it("proposta e desligar pedem a chave no cabeçalho", () => {
    expect(lerPedido({ acao: "proposta", compra: "92665805001322026", versao: "0.1.0" }, null)).toMatchObject({ ok: false, status: 401 });
    expect(lerPedido({ acao: "desligar", versao: "0.1.0" }, "Bearer errada")).toMatchObject({ ok: false, status: 401 });
    // A chave no corpo do pedido não vale.
    expect(lerPedido({ acao: "proposta", chave: CHAVE, versao: "0.1.0" }, null)).toMatchObject({ ok: false, status: 401 });
    expect(lerPedido({ acao: "desligar", versao: "0.1.0" }, `Bearer ${CHAVE}`)).toEqual({
      ok: true,
      pedido: { acao: "desligar", chave: CHAVE, versao: "0.1.0" },
    });
  });

  it("código de compra fora do formato vira 'sem código', sem erro", () => {
    for (const compra of ["9266580500132202", "9266580500132202A", 92665805001322026, null, undefined, "' or 1=1"]) {
      expect(lerPedido({ acao: "proposta", compra, versao: "0.1.0" }, `Bearer ${CHAVE}`)).toEqual({
        ok: true,
        pedido: { acao: "proposta", chave: CHAVE, compra: null, versao: "0.1.0" },
      });
    }
  });

  it("recusa o que não é um pedido", () => {
    for (const corpo of [null, "texto", 3, [], { versao: "0.1.0" }, { acao: "apagar", versao: "0.1.0" }]) {
      expect(lerPedido(corpo, `Bearer ${CHAVE}`)).toMatchObject({ ok: false, status: 400 });
    }
  });
});

describe("serviço da extensão", () => {
  it("só aceita POST", async () => {
    const { atender, chamadas } = montar({});
    expect((await atender(pedido(null, {}, "GET"))).status).toBe(405);
    expect(chamadas).toHaveLength(0);
  });

  it("sem acesso ao banco, avisa e não tenta", async () => {
    const { atender, chamadas } = montar({}, {});
    expect((await atender(pedido({ acao: "ligar", codigo: "ABCDE-FGHJK", versao: "0.1.0" }))).status).toBe(500);
    expect(chamadas).toHaveLength(0);
  });

  it("recusa corpo que não é JSON e corpo grande demais", async () => {
    const { atender, chamadas } = montar({});
    expect((await atender(pedido("{acao"))).status).toBe(400);
    expect((await atender(pedido({ acao: "ligar", codigo: "ABCDE-FGHJK", versao: "0.1.0", sobra: "x".repeat(3000) }))).status).toBe(413);
    expect(chamadas).toHaveLength(0);
  });

  it("ligar repassa código, nome e versão ao banco, com a chave do serviço", async () => {
    const { atender, chamadas } = montar({ ok: true, chave: CHAVE, empresa: "Empresa X", pessoa: "Maria" });
    const resposta = await atender(pedido({ acao: "ligar", codigo: "ABCDE-FGHJK", nome: "Chrome no Windows", versao: "0.1.0" }));
    expect(resposta.status).toBe(200);
    expect(resposta.headers.get("cache-control")).toBe("no-store");
    expect(await resposta.json()).toEqual({ ok: true, chave: CHAVE, empresa: "Empresa X", pessoa: "Maria" });
    expect(chamadas).toEqual([
      {
        url: "https://banco.exemplo/rest/v1/rpc/extensao_ligar",
        corpo: { p_codigo: "ABCDE-FGHJK", p_nome: "Chrome no Windows", p_versao: "0.1.0" },
        autorizacao: "Bearer chave-do-servico",
      },
    ]);
  });

  it("código recusado volta como o banco respondeu", async () => {
    const { atender } = montar({ ok: false, motivo: "codigo" });
    const resposta = await atender(pedido({ acao: "ligar", codigo: "ABCDE-FGHJK", versao: "0.1.0" }));
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ ok: false, motivo: "codigo" });
  });

  it("proposta manda a chave do navegador e o código da compra", async () => {
    const { atender, chamadas } = montar({ ok: true, situacao: "sem_proposta" });
    const resposta = await atender(pedido({ acao: "proposta", compra: "92665805001322026", versao: "0.2.0" }, { Authorization: `Bearer ${CHAVE}` }));
    expect(await resposta.json()).toEqual({ ok: true, situacao: "sem_proposta" });
    expect(chamadas[0]).toMatchObject({
      url: "https://banco.exemplo/rest/v1/rpc/extensao_proposta",
      corpo: { p_chave: CHAVE, p_codigo_compra: "92665805001322026", p_versao: "0.2.0" },
    });
  });

  it("proposta sem chave não chega ao banco", async () => {
    const { atender, chamadas } = montar({});
    expect((await atender(pedido({ acao: "proposta", compra: "92665805001322026", versao: "0.1.0" }))).status).toBe(401);
    expect(chamadas).toHaveLength(0);
  });

  it("desligar apaga a chave pelo banco", async () => {
    const { atender, chamadas } = montar({ ok: true });
    const resposta = await atender(pedido({ acao: "desligar", versao: "0.1.0" }, { Authorization: `Bearer ${CHAVE}` }));
    expect(await resposta.json()).toEqual({ ok: true });
    expect(chamadas[0]).toMatchObject({ url: "https://banco.exemplo/rest/v1/rpc/extensao_desligar_pela_chave", corpo: { p_chave: CHAVE } });
  });

  it("extensão antiga recebe o pedido de atualizar, sem consultar o banco", async () => {
    const { atender, chamadas } = montar({});
    const resposta = await atender(pedido({ acao: "proposta", compra: "92665805001322026", versao: "0.0.9" }, { Authorization: `Bearer ${CHAVE}` }));
    expect(await resposta.json()).toEqual({ ok: false, motivo: "versao", minima: VERSAO_MINIMA_DA_EXTENSAO });
    expect(chamadas).toHaveLength(0);
  });

  it("banco fora do ar vira 'indisponível', sem vazar o erro", async () => {
    const { atender } = montar(() => new Response("erro interno com detalhes", { status: 500 }));
    const resposta = await atender(pedido({ acao: "proposta", compra: "92665805001322026", versao: "0.1.0" }, { Authorization: `Bearer ${CHAVE}` }));
    expect(resposta.status).toBe(502);
    expect(await resposta.text()).toBe('{"ok":false,"motivo":"indisponivel"}');
  });
});
