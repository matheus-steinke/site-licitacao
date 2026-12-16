// Testes das peças da extensão do navegador que não dependem do navegador (pasta extensao/lib).
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { decomporCompra, lerEndereco, PORTAL } from "../../../extensao/lib/compra.js";
import {
  codigoCompleto,
  formatarCodigo,
  formatarDataHora,
  formatarQuantidade,
  formatarValor,
  nomeDoNavegador,
  passaDoLimite,
  quantidadeParaDigitar,
  valorParaDigitar,
} from "../../../extensao/lib/formato.js";
import { chamarServico } from "../../../extensao/lib/servico.js";
import { LIMITE_DE_TEXTO_NO_PORTAL } from "../proposta/declaracoes";
import { VERSAO_MINIMA_DA_EXTENSAO, versaoMenor } from "./servico";

const semEspacoDuro = (texto: string) => texto.replace(/ /g, " ");

describe("endereço do Compras.gov.br", () => {
  it("reconhece o pregão e a tela pelo endereço", () => {
    expect(lerEndereco(`${PORTAL}seguro/fornecedor/cadastro-propostas?compra=92665805001322026`)).toEqual({
      noPortal: true,
      compra: "92665805001322026",
      tela: "proposta",
    });
    expect(lerEndereco(`${PORTAL}seguro/fornecedor/disputa?compra=15591105000882026&x=1`)).toEqual({
      noPortal: true,
      compra: "15591105000882026",
      tela: "disputa",
    });
  });

  it("no portal, mas sem pregão", () => {
    expect(lerEndereco(`${PORTAL}seguro/fornecedor/compras`)).toEqual({ noPortal: true, compra: null, tela: "outra" });
    expect(lerEndereco(`${PORTAL}seguro/fornecedor/cadastro-propostas?compra=123`)).toMatchObject({ noPortal: true, compra: null });
    expect(lerEndereco(`${PORTAL}seguro/fornecedor/cadastro-propostas?compra=9266580500132202X`)).toMatchObject({ compra: null });
  });

  it("fora do portal não procura nada", () => {
    for (const endereco of [
      undefined,
      null,
      "",
      "https://www.gov.br/compras/pt-br",
      "https://sso.acesso.gov.br/login?compra=92665805001322026",
      "https://cnetmobile.estaleiro.serpro.gov.br.exemplo.com/comprasnet-web/x?compra=92665805001322026",
      "http://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/x?compra=92665805001322026",
    ]) {
      expect(lerEndereco(endereco)).toEqual({ noPortal: false, compra: null, tela: "outra" });
    }
  });

  it("decompõe o código de 17 dígitos", () => {
    expect(decomporCompra("92665805001322026")).toEqual({ uasg: "926658", modalidade: "Pregão", numero: 132, ano: 2026, rotulo: "Pregão 132/2026, UASG 926658" });
    expect(decomporCompra("15591106000882026")?.rotulo).toBe("Compra 88/2026, UASG 155911");
    expect(decomporCompra("123")).toBeNull();
  });
});

describe("formatos da extensão", () => {
  it("código de ligação", () => {
    expect(formatarCodigo("abcde fghjk")).toBe("ABCDE-FGHJK");
    expect(formatarCodigo("ab")).toBe("AB");
    expect(formatarCodigo("a1b0cIdOe-fghjk-zzz")).toBe("ABCDE-FGHJK");
    expect(codigoCompleto("ABCDE-FGHJK")).toBe(true);
    expect(codigoCompleto("ABCDE-FGHJ")).toBe(false);
  });

  it("valor e quantidade, na tela e para digitar no portal", () => {
    expect(semEspacoDuro(formatarValor(1234.5))).toBe("R$ 1.234,50");
    expect(semEspacoDuro(formatarValor(89.9876))).toBe("R$ 89,9876");
    expect(valorParaDigitar(1234.5)).toBe("1234,50");
    expect(valorParaDigitar("89.9876")).toBe("89,9876");
    expect(formatarQuantidade(12000)).toBe("12.000");
    expect(quantidadeParaDigitar(12000)).toBe("12000");
    expect(quantidadeParaDigitar(40.5)).toBe("40,5");
    for (const vazio of [null, undefined, "", "abc"]) {
      expect(formatarValor(vazio)).toBe("");
      expect(valorParaDigitar(vazio)).toBe("");
      expect(formatarQuantidade(vazio)).toBe("");
    }
  });

  it("data no fuso de Brasília", () => {
    expect(formatarDataHora("2026-12-16T15:30:00Z").replace(",", "")).toBe("16/12/2026 12:30");
    expect(formatarDataHora(null)).toBe("");
    expect(formatarDataHora("ontem")).toBe("");
  });

  it("nome sugerido para o navegador", () => {
    expect(nomeDoNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome no Windows");
    expect(nomeDoNavegador("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0")).toBe("Edge no Windows");
    expect(nomeDoNavegador("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36")).toBe("Chrome no Mac");
    expect(nomeDoNavegador("")).toBe("Navegador");
  });

  it("o limite do portal é o mesmo do site", () => {
    expect(passaDoLimite("x".repeat(LIMITE_DE_TEXTO_NO_PORTAL))).toBe(false);
    expect(passaDoLimite("x".repeat(LIMITE_DE_TEXTO_NO_PORTAL + 1))).toBe(true);
    expect(passaDoLimite(null)).toBe(false);
  });
});

describe("conversa da extensão com o serviço", () => {
  const CHAVE = `lsx_${"a".repeat(64)}`;
  type Pedido = { url: string; corpo: Record<string, unknown>; autorizacao: string | null; credenciais: RequestCredentials | undefined };

  function buscarFalso(resposta: () => Response | Promise<Response>) {
    const pedidos: Pedido[] = [];
    const buscar = (async (url: RequestInfo | URL, opcoes?: RequestInit) => {
      pedidos.push({
        url: String(url),
        corpo: JSON.parse(String(opcoes?.body)),
        autorizacao: new Headers(opcoes?.headers).get("authorization"),
        credenciais: opcoes?.credentials,
      });
      return resposta();
    }) as typeof fetch;
    return { buscar, pedidos };
  }
  const json = (status: number, corpo: unknown) => () => new Response(JSON.stringify(corpo), { status });

  it("manda a ação, a versão e a chave no cabeçalho, sem cookies", async () => {
    const { buscar, pedidos } = buscarFalso(json(200, { ok: true, situacao: "sem_proposta" }));
    expect(await chamarServico("proposta", { compra: "92665805001322026" }, { chave: CHAVE, versao: "0.1.0", buscar })).toEqual({ ok: true, situacao: "sem_proposta" });
    expect(pedidos).toEqual([
      {
        url: "https://zfcciahosdzgtihdgsbo.supabase.co/functions/v1/extensao",
        corpo: { compra: "92665805001322026", acao: "proposta", versao: "0.1.0" },
        autorizacao: `Bearer ${CHAVE}`,
        credenciais: "omit",
      },
    ]);
  });

  it("ligar não manda chave", async () => {
    const { buscar, pedidos } = buscarFalso(json(200, { ok: true, chave: CHAVE, empresa: "X", pessoa: "Y" }));
    await chamarServico("ligar", { codigo: "ABCDE-FGHJK", nome: "Chrome" }, { versao: "0.1.0", buscar });
    expect(pedidos[0].autorizacao).toBeNull();
  });

  it("traduz as recusas", async () => {
    const chamar = (resposta: () => Response | Promise<Response>) => chamarServico("proposta", {}, { chave: CHAVE, versao: "0.1.0", buscar: buscarFalso(resposta).buscar });
    expect(await chamar(json(200, { ok: false, motivo: "chave" }))).toEqual({ ok: false, motivo: "chave" });
    expect(await chamar(json(401, { ok: false, erro: "Navegador não ligado." }))).toEqual({ ok: false, motivo: "chave" });
    expect(await chamar(json(200, { ok: false, motivo: "versao", minima: "0.2.0" }))).toEqual({ ok: false, motivo: "versao", minima: "0.2.0" });
    expect(await chamar(json(200, { ok: false, motivo: "coisa nova" }))).toMatchObject({ ok: false, motivo: "indisponivel" });
    expect(await chamar(json(502, { ok: false, motivo: "indisponivel" }))).toMatchObject({ ok: false, motivo: "indisponivel" });
    expect(await chamar(json(400, { ok: false, erro: "Pedido inválido." }))).toMatchObject({ ok: false, motivo: "pedido" });
    expect(await chamar(() => new Response("<html>fora do ar</html>", { status: 200 }))).toMatchObject({ ok: false, motivo: "indisponivel" });
    expect(
      await chamar(() => {
        throw new TypeError("Failed to fetch");
      }),
    ).toEqual({ ok: false, motivo: "sem_conexao" });
  });
});

describe("manifesto da extensão", () => {
  const manifesto = JSON.parse(readFileSync(new URL("../../../extensao/manifest.json", import.meta.url), "utf8")) as {
    version: string;
    permissions: string[];
    host_permissions: string[];
    content_scripts?: unknown[];
  };

  it("pede só o que usa: painel lateral, guardar a chave, ler a tela do portal e o serviço", () => {
    expect(manifesto.permissions.sort()).toEqual(["scripting", "sidePanel", "storage"]);
    expect(manifesto.host_permissions.sort()).toEqual([
      "https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/*",
      "https://zfcciahosdzgtihdgsbo.supabase.co/functions/v1/extensao",
    ]);
    // Nada de gov.br (login) nem de "todas as páginas".
    expect(JSON.stringify(manifesto)).not.toMatch(/acesso\.gov\.br|<all_urls>|\*:\/\/\*/);
  });

  it("a versão do manifesto é atendida pelo serviço", () => {
    expect(versaoMenor(manifesto.version, VERSAO_MINIMA_DA_EXTENSAO)).toBe(false);
  });
});
