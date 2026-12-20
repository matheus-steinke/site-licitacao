import { describe, expect, it } from "vitest";

import { criarServicoDaExtensao, lerChave, lerPedido, MAXIMO_DE_ITENS_POR_REGISTRO, versaoMenor, VERSAO_MINIMA_DA_EXTENSAO } from "./servico";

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

describe("lerPedido: registrar", () => {
  const SELO = "0123456789abcdef0123456789abcdef";
  const autorizacao = `Bearer ${CHAVE}`;
  const base = { acao: "registrar", compra: "92665805001322026", versao: "0.4.0" };

  it("lê o número, o selo e o sinal de cada item", () => {
    const lido = lerPedido(
      { ...base, itens: [{ numero: 1, selo: SELO, como: "gravado" }, { numero: 77, selo: SELO, como: "conferido" }, { numero: 3, selo: SELO, como: "mudou" }] },
      autorizacao,
    );
    expect(lido).toEqual({
      ok: true,
      pedido: {
        acao: "registrar",
        chave: CHAVE,
        compra: "92665805001322026",
        versao: "0.4.0",
        itens: [{ numero: 1, selo: SELO, como: "gravado" }, { numero: 77, selo: SELO, como: "conferido" }, { numero: 3, selo: SELO, como: "mudou" }],
      },
    });
  });

  it("descarta o que vier a mais no item: nenhum valor do portal segue adiante", () => {
    const lido = lerPedido(
      { ...base, sobra: "x", itens: [{ numero: 1, selo: SELO, como: "gravado", valor: "150,1234", marca: "MARCA", quantidade: 10, substituiu: "R$ 90,0000" }] },
      autorizacao,
    );
    expect(lido.ok && lido.pedido).toEqual({ acao: "registrar", chave: CHAVE, compra: "92665805001322026", versao: "0.4.0", itens: [{ numero: 1, selo: SELO, como: "gravado" }] });
    expect(JSON.stringify(lido)).not.toMatch(/150|MARCA|substituiu|sobra/);
  });

  it("pede a chave no cabeçalho", () => {
    expect(lerPedido({ ...base, itens: [{ numero: 1, selo: SELO, como: "gravado" }] }, null)).toMatchObject({ ok: false, status: 401 });
  });

  it("sem o código da compra não há onde registrar", () => {
    for (const compra of [undefined, null, "abc", "9266580500132202", 92665805001322026]) {
      expect(lerPedido({ ...base, compra, itens: [{ numero: 1, selo: SELO, como: "gravado" }] }, autorizacao)).toMatchObject({ ok: false, status: 400 });
    }
  });

  it("recusa lista vazia, grande demais ou com item fora do formato", () => {
    const bom = { numero: 1, selo: SELO, como: "gravado" };
    const ruins: unknown[] = [
      undefined,
      [],
      "itens",
      { 0: bom },
      Array.from({ length: MAXIMO_DE_ITENS_POR_REGISTRO + 1 }, (_, i) => ({ ...bom, numero: i + 1 })),
      [bom, null],
      [bom, "1"],
      [{ ...bom, numero: "1" }],
      [{ ...bom, numero: 1.5 }],
      [{ ...bom, numero: 0 }],
      [{ ...bom, numero: -3 }],
      [{ ...bom, numero: 1_000_000 }],
      [{ ...bom, selo: "XYZ" }],
      [{ ...bom, selo: SELO.toUpperCase() }],
      [{ ...bom, selo: undefined }],
      [{ ...bom, como: "apagado" }],
      [{ ...bom, como: undefined }],
    ];
    for (const itens of ruins) {
      expect(lerPedido({ ...base, itens }, autorizacao), JSON.stringify(itens)?.slice(0, 80)).toMatchObject({ ok: false, status: 400 });
    }
    const cheio = Array.from({ length: MAXIMO_DE_ITENS_POR_REGISTRO }, (_, i) => ({ ...bom, numero: i + 1 }));
    expect(lerPedido({ ...base, itens: cheio }, autorizacao).ok).toBe(true);
  });
});

describe("serviço da extensão", () => {
  it("registrar manda a chave, a compra e só número, selo e sinal de cada item", async () => {
    const SELO = "0123456789abcdef0123456789abcdef";
    const { atender, chamadas } = montar({ ok: true, situacao: "registrado", gravados: 2, repetidos: 0, ignorados: 0 });
    const resposta = await atender(
      pedido(
        { acao: "registrar", compra: "92665805001322026", versao: "0.4.0", itens: [{ numero: 1, selo: SELO, como: "gravado", valor: 150.1234 }, { numero: 2, selo: SELO, como: "mudou" }] },
        { Authorization: `Bearer ${CHAVE}` },
      ),
    );
    expect(await resposta.json()).toEqual({ ok: true, situacao: "registrado", gravados: 2, repetidos: 0, ignorados: 0 });
    expect(chamadas).toEqual([
      {
        url: "https://banco.exemplo/rest/v1/rpc/extensao_registrar",
        corpo: {
          p_chave: CHAVE,
          p_codigo_compra: "92665805001322026",
          p_itens: [{ numero: 1, selo: SELO, como: "gravado" }, { numero: 2, selo: SELO, como: "mudou" }],
          p_versao: "0.4.0",
        },
        autorizacao: "Bearer chave-do-servico",
      },
    ]);
  });

  it("registrar com 100 itens cabe no tamanho do pedido; fora do formato não chega ao banco", async () => {
    const SELO = "0123456789abcdef0123456789abcdef";
    const { atender, chamadas } = montar({ ok: true, situacao: "registrado", gravados: 100, repetidos: 0, ignorados: 0 });
    const itens = Array.from({ length: 100 }, (_, i) => ({ numero: 999_900 + i, selo: SELO, como: "conferido" }));
    expect((await atender(pedido({ acao: "registrar", compra: "92665805001322026", versao: "0.4.0", itens }, { Authorization: `Bearer ${CHAVE}` }))).status).toBe(200);
    expect(chamadas).toHaveLength(1);
    expect((await atender(pedido({ acao: "registrar", compra: "92665805001322026", versao: "0.4.0", itens: [] }, { Authorization: `Bearer ${CHAVE}` }))).status).toBe(400);
    expect((await atender(pedido({ acao: "registrar", compra: "92665805001322026", versao: "0.4.0", itens }))).status).toBe(401);
    expect(chamadas).toHaveLength(1);
  });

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
    expect((await atender(pedido({ acao: "ligar", codigo: "ABCDE-FGHJK", versao: "0.1.0", sobra: "x".repeat(13_000) }))).status).toBe(413);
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
