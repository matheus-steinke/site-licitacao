import { describe, expect, it } from "vitest";

import {
  corteDaLeitura,
  lerEventos,
  lerEventosDaCompra,
  registrosNovos,
  type CompraAcompanhada,
  type DadosDaCompra,
  type PncpDosEventos,
  type RepositorioDeEventos,
} from "./eventos-leitura";
import type { HistoricoPncp, ItemBusca, ItemPncp, ResultadoPncp } from "./pncp";

function compra(parcial: Partial<CompraAcompanhada> = {}): CompraAcompanhada {
  return {
    compra_id: "c1",
    controle_pncp: "15180714000104-1-000293/2025",
    orgao_cnpj: "15180714000104",
    ano: 2025,
    sequencial: 293,
    situacao_id: 1,
    data_disputa: "2025-12-12T12:00:00.000Z",
    historico_total: 0,
    historico_ate: null,
    primeira: true,
    ...parcial,
  };
}

function log(categoria: number, tipo: number, em: string, resto: Partial<HistoricoPncp> = {}): HistoricoPncp {
  return { categoriaLogManutencao: categoria, tipoLogManutencao: tipo, logManutencaoDataInclusao: em, ...resto };
}

function resultado(item: number, parcial: Partial<ResultadoPncp> = {}): ResultadoPncp {
  return {
    numeroItem: item,
    sequencialResultado: 1,
    tipoPessoa: "PJ",
    niFornecedor: "07797579000104",
    nomeRazaoSocialFornecedor: "HOMACC COMERCIO  DE MATERIAL MEDICO LTDA",
    porteFornecedorNome: "Demais",
    quantidadeHomologada: 5,
    valorUnitarioHomologado: 9999.9,
    valorTotalHomologado: 49999.5,
    situacaoCompraItemResultadoNome: "Informado",
    dataInclusao: "2026-01-29T15:36:17",
    ...parcial,
  };
}

function item(numero: number, situacao: number, nome: string): ItemPncp {
  return { numeroItem: numero, descricao: `Cateter  duplo J ${numero}`, situacaoCompraItem: situacao, situacaoCompraItemNome: nome };
}

type Chamadas = { historico: number; resultados: number[]; itens: number; arquivos: number; buscas: string[][] };

function pncpFalso(dados: {
  historico?: HistoricoPncp[];
  total?: number;
  resultados?: Record<number, ResultadoPncp[]>;
  itens?: ItemPncp[];
  busca?: Record<string, Partial<ItemBusca>>;
  falhar?: (cnpj: string, sequencial: number) => boolean;
}) {
  const chamadas: Chamadas = { historico: 0, resultados: [], itens: 0, arquivos: 0, buscas: [] };
  const historico = dados.historico ?? [];
  const pncp: PncpDosEventos = {
    async buscarPorControles(controles) {
      chamadas.buscas.push(controles);
      const achadas = new Map<string, ItemBusca>();
      for (const controle of controles) {
        const achada = dados.busca?.[controle];
        if (achada) achadas.set(controle, { numero_controle_pncp: controle, ...achada } as ItemBusca);
      }
      return achadas;
    },
    async historicoTotal(cnpj, _ano, sequencial) {
      if (dados.falhar?.(cnpj, sequencial)) throw new Error("HTTP 500");
      return dados.total ?? historico.length;
    },
    async historico() {
      chamadas.historico++;
      return historico;
    },
    async resultados(_cnpj, _ano, _seq, numero) {
      chamadas.resultados.push(numero);
      return dados.resultados?.[numero] ?? [];
    },
    async itens() {
      chamadas.itens++;
      return dados.itens ?? [];
    },
    async arquivos() {
      chamadas.arquivos++;
      return [
        { sequencialDocumento: 1, titulo: "Edital", tipoDocumentoNome: "Edital", url: "https://pncp.gov.br/pncp-api/v1/x/arquivos/1", dataPublicacaoPncp: "2025-12-02T07:07:10" },
        { sequencialDocumento: 2, titulo: "Errata 01", tipoDocumentoNome: "Outros", url: "https://pncp.gov.br/pncp-api/v1/x/arquivos/2", dataPublicacaoPncp: "2025-12-05T10:00:00" },
      ];
    },
  };
  return { pncp, chamadas };
}

describe("registros novos do histórico", () => {
  const historico = [
    log(5, 0, "2026-01-29T15:36:17", { itemNumero: 2 }),
    log(1, 0, "2025-12-02T07:07:10"),
    log(4, 1, "2026-01-29T15:36:17", { itemNumero: 2 }),
    log(6, 0, "2025-12-05T10:00:00", { documentoSequencial: 2 }),
    log(6, 0, null as unknown as string),
  ];

  it("ordena do mais antigo para o mais novo e ignora registro sem data", () => {
    expect(registrosNovos(historico, null).map((r) => r.em)).toEqual([
      "2025-12-02T10:07:10.000Z",
      "2025-12-05T13:00:00.000Z",
      "2026-01-29T18:36:17.000Z",
      "2026-01-29T18:36:17.000Z",
    ]);
  });

  it("volta a ler o registro da mesma data do último lido, e nada mais antigo", () => {
    expect(registrosNovos(historico, "2025-12-05T13:00:00.000Z")).toHaveLength(3);
    expect(registrosNovos(historico, "2026-01-29T18:36:18.000Z")).toHaveLength(0);
  });
});

describe("corte da leitura", () => {
  it("só corta entre registros de datas diferentes", () => {
    const registros = registrosNovos(
      [
        log(5, 0, "2026-01-29T15:00:00", { itemNumero: 1 }),
        log(5, 0, "2026-01-29T15:00:00", { itemNumero: 2 }),
        log(5, 0, "2026-01-29T15:00:00", { itemNumero: 3 }),
        log(5, 0, "2026-01-30T09:00:00", { itemNumero: 4 }),
        log(6, 0, "2026-01-31T09:00:00", { documentoSequencial: 3 }),
      ],
      null,
    );
    // O limite é 2, mas os três resultados da mesma hora entram juntos.
    expect(corteDaLeitura(registros, 2)).toBe(3);
    expect(corteDaLeitura(registros, 4)).toBe(4);
    expect(corteDaLeitura(registros, 100)).toBe(5);
  });
});

describe("eventos de uma licitação", () => {
  it("sem registro novo no histórico, não baixa nada", async () => {
    const { pncp, chamadas } = pncpFalso({ total: 70 });
    const dados = await lerEventosDaCompra(compra({ historico_total: 70, primeira: false }), undefined, pncp, 300);
    expect(dados).toMatchObject({ eventos: [], arquivos: null, completo: true, historico_total: null });
    expect(chamadas.historico).toBe(0);
  });

  it("resume o histórico: resultado com vencedor, sem a retificação repetida do item", async () => {
    const { pncp, chamadas } = pncpFalso({
      historico: [
        log(1, 0, "2025-12-02T07:07:10"),
        log(6, 0, "2025-12-02T07:07:10", { documentoSequencial: 1, documentoTipo: "Edital", documentoTitulo: "Edital" }),
        log(5, 0, "2026-01-29T15:36:17", { itemNumero: 1, itemResultadoSequencial: 1 }),
        log(4, 1, "2026-01-29T15:36:17", { itemNumero: 1, justificativa: "Atualização da situação com a inclusão do resultado do item" }),
        log(4, 1, "2026-01-29T15:36:18", { itemNumero: 2 }),
        log(4, 1, "2026-01-29T15:36:18", { itemNumero: 3 }),
      ],
      resultados: { 1: [resultado(1)] },
      itens: [item(1, 2, "Homologado"), item(2, 5, "Fracassado"), item(3, 1, "Em andamento")],
    });
    const dados = await lerEventosDaCompra(compra(), { situacao_id: 1, data_disputa: "2025-12-12T12:00:00.000Z" }, pncp, 300);

    expect(dados.eventos.map((e) => e.chave)).toEqual(["arquivo:1", "resultado:1:1", "item_situacao:2:5"]);
    expect(dados.eventos[1]).toMatchObject({
      tipo: "resultado",
      item: 1,
      ocorrido_em: "2026-01-29T18:36:17.000Z",
      detalhes: {
        fornecedor: "HOMACC COMERCIO DE MATERIAL MEDICO LTDA",
        cnpj: "07797579000104",
        quantidade: 5,
        valor_unitario: 9999.9,
        valor_total: 49999.5,
        cancelado: false,
        descricao: "Cateter duplo J 1",
      },
    });
    expect(dados.eventos[2].detalhes).toMatchObject({ situacao: "Fracassado", descricao: "Cateter duplo J 2" });
    expect(dados.eventos[0].detalhes).toMatchObject({ tipo: "Edital", url: "https://pncp.gov.br/pncp-api/v1/x/arquivos/1", retificado: false });
    expect(dados.arquivos).toHaveLength(2);
    expect(dados).toMatchObject({ completo: true, historico_total: 6, historico_ate: "2026-01-29T18:36:18.000Z", situacao_id: 1 });
    expect(chamadas).toMatchObject({ historico: 1, resultados: [1], itens: 1, arquivos: 1 });
  });

  it("nunca guarda CPF de vencedor pessoa física", async () => {
    const { pncp } = pncpFalso({
      historico: [log(5, 0, "2026-01-29T15:36:17", { itemNumero: 1 })],
      resultados: { 1: [resultado(1, { tipoPessoa: "PF", niFornecedor: "12345678909", nomeRazaoSocialFornecedor: "Fulano de Tal" })] },
    });
    const dados = await lerEventosDaCompra(compra(), undefined, pncp, 300);
    expect(dados.eventos[0].detalhes).toMatchObject({ fornecedor: "Fulano de Tal", cnpj: null });
    expect(JSON.stringify(dados)).not.toContain("12345678909");
  });

  it("resultado corrigido e arquivo retirado viram eventos próprios, com a justificativa", async () => {
    const { pncp } = pncpFalso({
      historico: [
        log(5, 1, "2026-03-02T08:16:48", { itemNumero: 4, itemResultadoSequencial: 1, justificativa: "Registro errôneo na habilitação." }),
        log(6, 2, "2026-03-03T09:00:00", { documentoSequencial: 3, documentoTipo: "Outros", documentoTitulo: "Aviso", justificativa: "Arquivo errado." }),
        log(6, 1, "2026-03-03T10:00:00", { documentoSequencial: 2, documentoTipo: "Outros", documentoTitulo: "Errata 01" }),
      ],
      resultados: { 4: [resultado(4, { dataCancelamento: "2026-03-02T08:16:48", motivoCancelamento: "Inabilitada" })] },
      itens: [item(4, 2, "Homologado")],
    });
    const dados = await lerEventosDaCompra(compra({ primeira: false, historico_total: 70, historico_ate: "2026-03-01T00:00:00.000Z" }), undefined, pncp, 300);
    const porTipo = Object.fromEntries(dados.eventos.map((e) => [e.tipo + (e.detalhes.retificado ? "_retificado" : ""), e]));
    expect(porTipo.resultado_corrigido).toMatchObject({ item: 4, detalhes: { acao: "retificado", justificativa: "Registro errôneo na habilitação." } });
    expect(porTipo.resultado.detalhes).toMatchObject({ cancelado: true, motivo_cancelamento: "Inabilitada" });
    expect(porTipo.arquivo_removido).toMatchObject({ detalhes: { sequencial: 3, justificativa: "Arquivo errado." } });
    expect(porTipo.arquivo_retificado.chave).toMatch(/^arquivo:2:r\d+$/);
  });

  it("licitação com resultado demais: lê uma parte e deixa o total como estava, para continuar depois", async () => {
    const historico = [
      ...[1, 2, 3].map((n) => log(5, 0, "2026-01-29T15:00:00", { itemNumero: n })),
      ...[4, 5].map((n) => log(5, 0, "2026-01-30T15:00:00", { itemNumero: n })),
    ];
    const { pncp, chamadas } = pncpFalso({ historico, resultados: { 1: [resultado(1)], 2: [resultado(2)], 3: [resultado(3)], 4: [resultado(4)], 5: [resultado(5)] } });
    const primeira = await lerEventosDaCompra(compra(), undefined, pncp, 2);
    expect(primeira).toMatchObject({ completo: false, historico_total: null, historico_ate: "2026-01-29T18:00:00.000Z" });
    expect(chamadas.resultados).toEqual([1, 2, 3]);

    const segunda = await lerEventosDaCompra(compra({ historico_ate: primeira.historico_ate }), undefined, pncp, 100);
    expect(segunda).toMatchObject({ completo: true, historico_total: 5, historico_ate: "2026-01-30T18:00:00.000Z" });
    expect(segunda.eventos.map((e) => e.item)).toEqual([1, 2, 3, 4, 5]);
  });
});

describe("passo de eventos", () => {
  function repositorio(compras: CompraAcompanhada[]) {
    const gravadas = new Map<string, DadosDaCompra | { erro: string }>();
    const repo: RepositorioDeEventos = {
      async pendentes(limite) {
        return { total: compras.length, compras: compras.slice(0, limite) };
      },
      async gravar(id, dados) {
        gravadas.set(id, dados);
        return { novos: "eventos" in dados ? dados.eventos.length : 0, alteracoes: 0 };
      },
    };
    return { repo, gravadas };
  }
  const OPCOES = { tempoMaximoMs: 60_000, maxCompras: 100, paralelas: 2 };
  const fila = (n: number) =>
    Array.from({ length: n }, (_, i) => compra({ compra_id: `c${i + 1}`, sequencial: i + 1, controle_pncp: `15180714000104-1-${String(i + 1).padStart(6, "0")}/2025` }));

  it("confere data e situação pela busca, 20 por chamada, e passa adiante o que o PNCP mostra", async () => {
    const compras = fila(23);
    const { repo, gravadas } = repositorio(compras);
    const { pncp, chamadas } = pncpFalso({
      historico: [log(6, 0, "2025-12-05T10:00:00", { documentoSequencial: 2, documentoTipo: "Outros", documentoTitulo: "Errata 01" })],
      busca: { [compras[0].controle_pncp]: { situacao_id: "4", data_fim_vigencia: "2026-01-10T09:00:00" } },
    });
    const resumo = await lerEventos({ repositorio: repo, pncp }, OPCOES);
    expect(chamadas.buscas.map((b) => b.length)).toEqual([20, 3]);
    expect(resumo).toMatchObject({ acompanhadas: 23, conferidas: 23, comNovidade: 23, eventos: 23, erros: 0 });
    expect(resumo.interrompida).toBeUndefined();
    expect(gravadas.get("c1")).toMatchObject({ situacao_id: 4, data_disputa: "2026-01-10T12:00:00.000Z" });
    // O que a busca não devolveu fica sem conferir (null), sem apagar o que o banco tem.
    expect(gravadas.get("c2")).toMatchObject({ situacao_id: null, data_disputa: null });
  });

  it("falha numa licitação fica registrada e não impede as outras", async () => {
    const { repo, gravadas } = repositorio(fila(3));
    const mensagens: string[] = [];
    const { pncp } = pncpFalso({ falhar: (_cnpj, sequencial) => sequencial === 2 });
    const resumo = await lerEventos({ repositorio: repo, pncp, registrar: (m) => mensagens.push(m) }, { ...OPCOES, paralelas: 1 });
    expect(resumo).toMatchObject({ conferidas: 2, erros: 1 });
    expect(gravadas.get("c2")).toEqual({ erro: "HTTP 500" });
    expect(mensagens.join("\n")).toContain("falha em 15180714000104/2025/2");
  });

  it("PNCP fora do ar: para depois de cinco falhas seguidas", async () => {
    const { repo, gravadas } = repositorio(fila(12));
    const { pncp } = pncpFalso({ falhar: () => true });
    const resumo = await lerEventos({ repositorio: repo, pncp }, { ...OPCOES, paralelas: 1 });
    expect(resumo).toMatchObject({ conferidas: 0, erros: 5, interrompida: "o PNCP falhou várias vezes seguidas" });
    expect(gravadas.size).toBe(5);
  });

  it("respeita o tempo máximo", async () => {
    const { repo } = repositorio(fila(5));
    const { pncp } = pncpFalso({});
    let relogio = 0;
    const resumo = await lerEventos({ repositorio: repo, pncp, agora: () => (relogio += 30_000) }, { ...OPCOES, paralelas: 1 });
    expect(resumo.interrompida).toBe("o tempo acabou");
    expect(resumo.conferidas).toBeLessThan(5);
  });

  it("busca do PNCP fora do ar: o histórico é lido do mesmo jeito", async () => {
    const { repo } = repositorio(fila(2));
    const { pncp } = pncpFalso({});
    pncp.buscarPorControles = async () => {
      throw new Error("HTTP 503");
    };
    const mensagens: string[] = [];
    const resumo = await lerEventos({ repositorio: repo, pncp, registrar: (m) => mensagens.push(m) }, OPCOES);
    expect(resumo).toMatchObject({ conferidas: 2, erros: 0 });
    expect(mensagens[0]).toContain("data e situação não foram conferidas em 2 licitações");
  });
});
