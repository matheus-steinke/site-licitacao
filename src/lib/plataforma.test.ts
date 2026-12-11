import { describe, expect, it } from "vitest";

import { descreverPlataforma, plataformaDaDisputa } from "./plataforma";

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
      expect(plataformaDaDisputa({ link })).toMatchObject({ tipo: "link", nome, conhecida: true });
    }
  });

  it("sem link e sem quem publicou, não diz plataforma nenhuma", () => {
    expect(plataformaDaDisputa({})).toBeNull();
    expect(plataformaDaDisputa({ link: null, publicadoPor: null })).toBeNull();
    expect(plataformaDaDisputa({ link: "   ", publicadoPor: "  " })).toBeNull();
    expect(plataformaDaDisputa({ link: "ver edital" })).toBeNull();
    expect(descreverPlataforma(null)).toBe("não informada no PNCP");
  });

  it("portal desconhecido aparece pelo endereço, sem www", () => {
    expect(plataformaDaDisputa({ link: "https://www.compras.rs.gov.br/editais/1" })).toEqual({
      tipo: "link",
      nome: "compras.rs.gov.br",
      endereco: "compras.rs.gov.br",
      conhecida: false,
    });
    expect(plataformaDaDisputa({ link: "compras.barueri.sp.gov.br/pregao" })).toMatchObject({ nome: "compras.barueri.sp.gov.br" });
    expect(plataformaDaDisputa({ link: "HTTP://Guaimbe.ddns.net:8079/transparencia" })).toMatchObject({ nome: "guaimbe.ddns.net" });
  });

  it("endereço só com números vira portal próprio do órgão", () => {
    expect(plataformaDaDisputa({ link: "http://187.17.201.73:8078/comprasedital/" })).toEqual({
      tipo: "link",
      nome: "Portal próprio do órgão",
      endereco: "187.17.201.73",
      conhecida: false,
    });
  });

  it("não confunde um endereço parecido com uma plataforma conhecida", () => {
    expect(plataformaDaDisputa({ link: "https://meulicitanet.com.br/x" })).toMatchObject({ conhecida: false });
  });

  it("Estado de SC sem link: deduz o Portal de Compras SC (e-LIC) de quem publicou", () => {
    expect(plataformaDaDisputa({ publicadoPor: "Secretaria de Estado da Administração de Santa Catarina", uf: "SC" })).toEqual({
      tipo: "deduzida",
      nome: "Portal de Compras SC (e-LIC)",
      publicadoPor: "Secretaria de Estado da Administração de Santa Catarina",
    });
    // Como o PNCP manda: com espaço na frente.
    expect(plataformaDaDisputa({ publicadoPor: " Secretaria de Estado da Saúde", uf: "sc" })).toMatchObject({
      tipo: "deduzida",
      nome: "Portal de Compras SC (e-LIC)",
      publicadoPor: "Secretaria de Estado da Saúde",
    });
  });

  it("o nome genérico 'Secretaria de Estado da Saúde' só vale como regra em SC", () => {
    expect(plataformaDaDisputa({ publicadoPor: "Secretaria de Estado da Saúde", uf: "GO" })).toEqual({
      tipo: "publicada_por",
      publicadoPor: "Secretaria de Estado da Saúde",
    });
    expect(plataformaDaDisputa({ publicadoPor: "Secretaria de Estado da Saúde" })).toMatchObject({ tipo: "publicada_por" });
  });

  it("sem regra, mostra só quem publicou", () => {
    expect(plataformaDaDisputa({ publicadoPor: "IPM   Sistemas", uf: "SC" })).toEqual({ tipo: "publicada_por", publicadoPor: "IPM Sistemas" });
  });

  it("o link informado pelo órgão vale mais do que a dedução", () => {
    expect(
      plataformaDaDisputa({ link: "https://licitanet.com.br/sessao/1", publicadoPor: "Secretaria de Estado da Saúde", uf: "SC" }),
    ).toMatchObject({ tipo: "link", nome: "Licitanet" });
  });

  it("o texto da dedução sempre traz 'confira no edital'", () => {
    expect(descreverPlataforma(plataformaDaDisputa({ link: "https://bllcompras.com/x" }))).toBe("BLL Compras");
    expect(descreverPlataforma(plataformaDaDisputa({ publicadoPor: "Secretaria de Estado da Saúde", uf: "SC" }))).toBe(
      "Portal de Compras SC (e-LIC) (deduzida de quem publicou no PNCP: Secretaria de Estado da Saúde; confira no edital)",
    );
    expect(descreverPlataforma(plataformaDaDisputa({ publicadoPor: "Betha Sistemas" }))).toBe(
      "não informada no PNCP (publicada por Betha Sistemas; confira no edital)",
    );
  });
});
