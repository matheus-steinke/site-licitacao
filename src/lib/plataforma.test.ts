import { describe, expect, it } from "vitest";

import { plataformaDaDisputa } from "./plataforma";

describe("plataforma da disputa", () => {
  it("reconhece as plataformas mais comuns pelo link", () => {
    const casos: Array<[string, string]> = [
      ["https://cnetmobile.estaleiro.serpro.gov.br/comprasnet-web/public/compras/acompanhamento-compra?compra=92776105003792026", "Compras.gov.br"],
      ["https://www.comprasnet.gov.br/seguro/loginPortal.asp", "Compras.gov.br"],
      ["https://www.portaldecompraspublicas.com.br/processos/sp/x-123", "Portal de Compras Públicas"],
      ["https://bllcompras.com/Process/ProcessView?param1=abc", "BLL Compras"],
      ["https://bnccompras.com/Process/ProcessView", "BNC Compras"],
      ["https://licitanet.com.br/sessao/208313", "Licitanet"],
      ["https://licitacoes-e2.bb.com.br/aop-inter-estatico/", "Licitações-e (Banco do Brasil)"],
      ["https://app2.licitardigital.com.br/pesquisa/123", "Licitar Digital"],
      ["https://www1.compras.mg.gov.br/processocompra/pregao", "Portal de Compras MG"],
    ];
    for (const [link, nome] of casos) {
      expect(plataformaDaDisputa(link)).toMatchObject({ nome, conhecida: true });
    }
  });

  it("sem link, não diz plataforma nenhuma", () => {
    expect(plataformaDaDisputa(null)).toBeNull();
    expect(plataformaDaDisputa(undefined)).toBeNull();
    expect(plataformaDaDisputa("   ")).toBeNull();
    expect(plataformaDaDisputa("ver edital")).toBeNull();
  });

  it("portal desconhecido aparece pelo endereço, sem www", () => {
    expect(plataformaDaDisputa("https://www.compras.rs.gov.br/editais/1")).toEqual({
      nome: "compras.rs.gov.br",
      endereco: "compras.rs.gov.br",
      conhecida: false,
    });
    expect(plataformaDaDisputa("compras.barueri.sp.gov.br/pregao")?.nome).toBe("compras.barueri.sp.gov.br");
    expect(plataformaDaDisputa("HTTP://Guaimbe.ddns.net:8079/transparencia")?.nome).toBe("guaimbe.ddns.net");
  });

  it("endereço só com números vira portal próprio do órgão", () => {
    expect(plataformaDaDisputa("http://187.17.201.73:8078/comprasedital/")).toEqual({
      nome: "Portal próprio do órgão",
      endereco: "187.17.201.73",
      conhecida: false,
    });
  });

  it("não confunde um endereço parecido com uma plataforma conhecida", () => {
    expect(plataformaDaDisputa("https://meulicitanet.com.br/x")?.conhecida).toBe(false);
  });
});
