import { describe, expect, it } from "vitest";

import { descreverMotivosDoAlerta, destinoDoAlerta, lerAlerta, textoDoAviso, type LinhaDoAlerta } from "./alertas-tela";
import {
  diaDoEvento,
  lerEvento,
  montarLinhaDoTempo,
  textoDaConferencia,
  textoDoAlertaDeEvento,
  textoDoItem,
  tituloDaLinha,
  tituloDoArquivo,
  type EventoDoPncp,
} from "./linha-do-tempo";

let proximo = 1;
function evento(tipo: EventoDoPncp["tipo"], ocorridoEm: string, detalhes: Record<string, unknown> = {}, item: number | null = null, inicial = false): EventoDoPncp {
  return { id: proximo++, tipo, ocorridoEm, item, detalhes, inicial };
}

const EMPRESA = { itensDoCatalogo: new Set([3, 7]), cnpj: "12345678000190" };

describe("lerEvento", () => {
  it("recusa tipo desconhecido e aceita detalhes vazios", () => {
    expect(lerEvento({ id: 1, tipo: "outro", ocorrido_em: "2026-12-01T10:00:00Z", item: null, detalhes: {}, inicial: false })).toBeNull();
    expect(lerEvento({ id: 2, tipo: "arquivo", ocorrido_em: "2026-12-01T10:00:00Z", item: null, detalhes: null, inicial: true })).toEqual({
      id: 2,
      tipo: "arquivo",
      ocorridoEm: "2026-12-01T10:00:00Z",
      item: null,
      detalhes: {},
      inicial: true,
    });
  });
});

describe("montarLinhaDoTempo", () => {
  it("junta os resultados do mesmo dia em uma linha, com os itens do catálogo primeiro", () => {
    const linhas = montarLinhaDoTempo(
      [
        evento("resultado", "2026-12-10T13:00:00Z", { fornecedor: "A LTDA", cnpj: "11111111000111", valor_unitario: 10 }, 1),
        evento("resultado", "2026-12-10T13:05:00Z", { fornecedor: "B LTDA", cnpj: "22222222000122", valor_unitario: 20 }, 7),
        evento("resultado", "2026-12-10T13:07:00Z", { fornecedor: "MINHA EMPRESA", cnpj: "12345678000190", valor_unitario: 5 }, 9),
        evento("resultado", "2026-12-10T13:09:00Z", { fornecedor: "C LTDA", cnpj: "33333333000133" }, 3),
        // Dia seguinte em Brasília (02:30 UTC do dia 11 ainda é dia 10 em Brasília; 14:00 UTC do dia 11 é dia 11).
        evento("resultado", "2026-12-11T02:30:00Z", { fornecedor: "D LTDA" }, 2),
        evento("resultado", "2026-12-11T14:00:00Z", { fornecedor: "E LTDA" }, 4),
      ],
      EMPRESA,
    );
    expect(linhas).toHaveLength(2);
    const [dia11, dia10] = linhas;
    expect(dia11.tipo === "resultado" && dia11.itens.map((i) => i.numero)).toEqual([4]);
    if (dia10.tipo !== "resultado") throw new Error("esperava resultado");
    expect(dia10.itens.map((i) => i.numero)).toEqual([9, 3, 7, 1, 2]);
    expect(dia10.doCatalogo).toBe(2);
    expect(dia10.daEmpresa).toBe(1);
    expect(dia10.quando).toBe("2026-12-11T02:30:00Z");
    expect(tituloDaLinha(dia10)).toBe("Resultado publicado em 5 itens (1 com a sua empresa vencedora, 2 do seu catálogo)");
    expect(tituloDaLinha(dia11)).toBe("Resultado publicado em 1 item");
  });

  it("resultado cancelado não conta como vitória da empresa", () => {
    const [linha] = montarLinhaDoTempo([evento("resultado", "2026-12-10T13:00:00Z", { cnpj: "12345678000190", cancelado: true, motivo_cancelamento: "Erro" }, 5)], EMPRESA);
    if (linha.tipo !== "resultado") throw new Error("esperava resultado");
    expect(linha.daEmpresa).toBe(0);
    expect(linha.itens[0]).toMatchObject({ cancelado: true, daEmpresa: false, motivoDoCancelamento: "Erro" });
  });

  it("separa o que já estava no PNCP do que é novidade", () => {
    const linhas = montarLinhaDoTempo(
      [evento("resultado", "2026-12-10T13:00:00Z", {}, 1, true), evento("resultado", "2026-12-10T15:00:00Z", {}, 2, false)],
      EMPRESA,
    );
    expect(linhas.map((l) => l.inicial)).toEqual([false, true]);
  });

  it("data e situação: uma linha por mudança, com o antes e o depois", () => {
    const linhas = montarLinhaDoTempo(
      [
        evento("data_disputa", "2026-12-01T12:00:00Z", { de: "2026-12-10T12:00:00Z", para: "2026-12-20T13:30:00Z" }),
        evento("situacao", "2026-12-02T12:00:00Z", { de: 1, para: 4 }),
        evento("situacao", "2026-12-03T12:00:00Z", { de: 4, para: 1 }),
      ],
      EMPRESA,
    );
    expect(linhas.map(tituloDaLinha)).toEqual([
      "Situação mudou: de Suspensa para Divulgada",
      "Situação mudou: de Divulgada para Suspensa",
      "Data da disputa mudou: de 10/12/2026 09:00 para 20/12/2026 10:30",
    ]);
  });

  it("arquivo: uma linha por arquivo, com tipo e título", () => {
    const linhas = montarLinhaDoTempo(
      [
        evento("arquivo", "2026-12-01T12:00:00Z", { tipo: "Edital", titulo: "Edital%20PL%20096.2026.pdf", url: "https://pncp.gov.br/x/1" }),
        evento("arquivo", "2026-12-02T12:00:00Z", { tipo: "Outros Documentos", titulo: "Ata da Sessão.pdf", url: "https://pncp.gov.br/x/2" }),
        evento("arquivo", "2026-12-03T12:00:00Z", { tipo: "Edital", titulo: "Edital.pdf", retificado: true, justificativa: "Correção do anexo" }),
        evento("arquivo_removido", "2026-12-04T12:00:00Z", { tipo: "Termo de Referência", titulo: "TR.pdf", url: "https://pncp.gov.br/x/3" }),
      ],
      EMPRESA,
    );
    expect(linhas.map(tituloDaLinha)).toEqual([
      "Arquivo retirado: Termo de Referência: TR.pdf",
      "Arquivo substituído: Edital: Edital.pdf",
      "Arquivo novo: Ata da Sessão.pdf",
      "Arquivo novo: Edital: Edital PL 096.2026.pdf",
    ]);
    expect(linhas[0]).toMatchObject({ removido: true, url: null });
    expect(linhas[1]).toMatchObject({ justificativa: "Correção do anexo" });
  });

  it("resultado corrigido e itens sem vencedor", () => {
    const linhas = montarLinhaDoTempo(
      [
        evento("resultado_corrigido", "2026-12-05T12:00:00Z", { acao: "retificado", justificativa: "Empresa inabilitada." }, 3),
        evento("resultado_corrigido", "2026-12-05T13:00:00Z", { acao: "excluido" }, 8),
        evento("item_situacao", "2026-12-06T12:00:00Z", { situacao_id: 5 }, 7),
        evento("item_situacao", "2026-12-06T12:10:00Z", { situacao_id: 4, descricao: "SONDA" }, 2),
      ],
      EMPRESA,
    );
    expect(linhas.map(tituloDaLinha)).toEqual([
      "2 itens ficaram sem vencedor (1 do seu catálogo)",
      "Resultado excluído pelo órgão no item 8",
      "Resultado corrigido pelo órgão no item 3 (do seu catálogo)",
    ]);
    const semVencedor = linhas[0];
    if (semVencedor.tipo !== "sem_vencedor") throw new Error("esperava sem_vencedor");
    expect(semVencedor.itens).toEqual([
      { numero: 7, descricao: null, situacao: "Fracassado", doCatalogo: true },
      { numero: 2, descricao: "SONDA", situacao: "Deserto", doCatalogo: false },
    ]);
  });

  it("sem eventos, sem linhas", () => {
    expect(montarLinhaDoTempo([], EMPRESA)).toEqual([]);
  });
});

describe("textos", () => {
  it("dia do evento no horário de Brasília", () => {
    expect(diaDoEvento("2026-12-11T02:30:00Z")).toBe("2026-12-10");
    expect(diaDoEvento("2026-12-11T03:00:00Z")).toBe("2026-12-11");
  });

  it("título do arquivo decodifica %20 e não quebra com % solto", () => {
    expect(tituloDoArquivo("Ata%20da%20Sessao.pdf")).toBe("Ata da Sessao.pdf");
    expect(tituloDoArquivo("100% final.pdf")).toBe("100% final.pdf");
    expect(tituloDoArquivo(null)).toBe("Arquivo sem título");
  });

  it("texto do item com vencedor e valores", () => {
    const base = { numero: 1, descricao: null, cancelado: false, motivoDoCancelamento: null, doCatalogo: false, daEmpresa: false };
    expect(textoDoItem({ ...base, fornecedor: "A LTDA", quantidade: 100, valorUnitario: 12, valorTotal: 1200 })).toBe("A LTDA · R$ 12,00 por unidade · 100 un. · total R$ 1.200,00");
    expect(textoDoItem({ ...base, fornecedor: null, quantidade: null, valorUnitario: null, valorTotal: null })).toBe("Vencedor não informado");
  });

  it("última conferência: sempre com a hora, nunca só 'sem novidades'", () => {
    const hora = (instante: string) => `[${instante}]`;
    expect(textoDaConferencia(null, 0, hora).tom).toBe("aviso");
    expect(textoDaConferencia({ conferidoEm: "A", tentadoEm: "A", erro: null, primeiraEm: "A" }, 3, hora)).toEqual({ texto: "PNCP conferido pela última vez em [A].", tom: "ok" });
    expect(textoDaConferencia({ conferidoEm: "A", tentadoEm: "A", erro: null, primeiraEm: "A" }, 0, hora).texto).toBe(
      "PNCP conferido pela última vez em [A]. Até essa conferência, nenhum evento registrado.",
    );
    expect(textoDaConferencia({ conferidoEm: "A", tentadoEm: "B", erro: "HTTP 500", primeiraEm: "A" }, 0, hora)).toEqual({
      texto: "A última tentativa de conferir o PNCP falhou ([B]). A última que deu certo foi em [A].",
      tom: "aviso",
    });
    expect(textoDaConferencia({ conferidoEm: null, tentadoEm: "B", erro: "HTTP 500", primeiraEm: null }, 0, hora).texto).toContain("Ainda não houve conferência que deu certo.");
  });
});

describe("alerta de evento no sino", () => {
  it("texto por tipo de evento", () => {
    expect(textoDoAlertaDeEvento("data_disputa", { de: "2026-12-10T12:00:00Z", para: "2026-12-20T13:30:00Z" }, null, 1, ["pncp_data"])).toBe(
      "A data da disputa mudou no PNCP: de 10/12/2026 09:00 para 20/12/2026 10:30.",
    );
    expect(textoDoAlertaDeEvento("situacao", { de: 1, para: 2 }, null, 1, ["pncp_situacao"])).toBe("A situação no PNCP mudou de Divulgada para Revogada.");
    expect(textoDoAlertaDeEvento("arquivo", { tipo: "Outros Documentos", titulo: "Ata%20Final.pdf" }, null, 1, ["pncp_arquivo"])).toBe("Arquivo novo no PNCP: Ata Final.pdf.");
    expect(textoDoAlertaDeEvento("resultado", { fornecedor: "A LTDA", valor_unitario: 12 }, "5", 1, ["pncp_resultado"])).toBe("Resultado do item 5 no PNCP: A LTDA, R$ 12,00 por unidade.");
    expect(textoDoAlertaDeEvento("resultado", { fornecedor: "EU", valor_unitario: 12 }, "5", 1, ["pncp_resultado", "pncp_venceu"])).toBe(
      "Sua empresa aparece como vencedora do item 5 no PNCP, a R$ 12,00 por unidade.",
    );
    expect(textoDoAlertaDeEvento("resultado", {}, "5", 3, ["pncp_resultado", "pncp_venceu"])).toBe(
      "Resultado publicado no PNCP em 3 itens que interessam à sua empresa, com a sua empresa entre os vencedores. Veja os vencedores e os valores na linha do tempo.",
    );
    expect(textoDoAlertaDeEvento("item_situacao", { situacao_id: 5 }, "7", 1, ["pncp_item"])).toBe("O item 7 ficou sem vencedor no PNCP (fracassado).");
    expect(textoDoAlertaDeEvento("resultado_corrigido", { acao: "retificado", justificativa: "Empresa inabilitada." }, "3", 1, ["pncp_resultado_corrigido"])).toBe(
      "O órgão corrigiu o resultado do item 3: Empresa inabilitada.",
    );
  });

  const linha: LinhaDoAlerta = {
    id: 9,
    nivel: "importante",
    motivos: ["pncp_resultado", "pncp_venceu"],
    palavras: [],
    prazo_tipo: null,
    prazo_em: null,
    prazo_trecho: null,
    criado_em: "2026-12-14T12:00:00Z",
    mensagem_id: null,
    enviada_em: "2026-12-14T11:00:00Z",
    texto: null,
    item: "5",
    oportunidade_id: "op-1",
    modalidade_nome: "Pregão - Eletrônico",
    numero_compra: "780",
    ano: 2026,
    uf: "SC",
    orgao_razao_social: "HOSPITAL X",
    evento_id: 44,
    evento_tipo: "resultado",
    evento_detalhes: { fornecedor: "EU", valor_unitario: 12 },
    quantidade: 1,
  };

  it("a linha do banco vira alerta do sino, com texto, motivos e destino", () => {
    const alerta = lerAlerta(linha);
    expect(alerta).toMatchObject({ id: 9, mensagemId: null, evento: "resultado", envio: null, texto: "Sua empresa aparece como vencedora do item 5 no PNCP, a R$ 12,00 por unidade." });
    expect(descreverMotivosDoAlerta(alerta!)).toBe("resultado em item do seu catálogo · sua empresa aparece como vencedora");
    expect(destinoDoAlerta(alerta!)).toEqual({ href: "/quadro?cartao=op-1", rotulo: "Abrir o cartão" });
    expect(textoDoAviso([alerta!], new Date("2026-12-14T12:00:00Z")).destino).toEqual({ href: "/quadro?cartao=op-1", rotulo: "Abrir o cartão" });
  });

  it("alerta que junta vários itens não mostra o número de um item só", () => {
    expect(lerAlerta({ ...linha, quantidade: 3 })).toMatchObject({ item: null });
    expect(lerAlerta(linha)).toMatchObject({ item: "5" });
  });

  it("alerta sem mensagem e sem evento é descartado; o do chat continua indo para o chat", () => {
    expect(lerAlerta({ ...linha, evento_id: null })).toBeNull();
    const doChat = lerAlerta({ ...linha, evento_id: null, evento_tipo: null, mensagem_id: 7, texto: "Senhor licitante", motivos: ["pregoeiro"] });
    expect(doChat).toMatchObject({ evento: null, mensagemId: 7, texto: "Senhor licitante" });
    expect(destinoDoAlerta(doChat!)).toEqual({ href: "/monitoramento?id=op-1", rotulo: "Abrir o chat" });
  });
});
