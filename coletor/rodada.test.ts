import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import type { ArquivoPncp, ClientePncp, ContratacaoPncp, ItemBusca, ItemPncp } from "./pncp";
import { ErroPncp } from "./pncp";
import { criarRepositorioMemoria } from "./repositorio";
import { executarRodada, type ConfiguracaoDaRodada } from "./rodada";
import type { SegmentoBruto } from "../src/lib/texto/segmentos";

const AGORA = new Date("2026-11-22T15:00:00Z"); // 12:00 em Brasília
const SEGMENTOS = [
  { id: "uro", nome: "Urologia", palavras_chave: ["cateter duplo j", "sonda de foley"], sinonimos: ["pigtail"], exclusoes: ["veterinário"] },
  { id: "lap", nome: "Laparoscopia", palavras_chave: ["trocarte"], sinonimos: [], exclusoes: [] },
];

function daBusca(sequencial: number, extras: Partial<ItemBusca> = {}): ItemBusca {
  return {
    numero_controle_pncp: `11111111000111-1-${String(sequencial).padStart(6, "0")}/2026`,
    orgao_cnpj: "11111111000111",
    orgao_nome: "HOSPITAL DE TESTE",
    ano: "2026",
    numero_sequencial: String(sequencial),
    numero: String(sequencial),
    title: `Edital nº ${sequencial}/2026`,
    description: "Aquisição de materiais",
    unidade_codigo: "1",
    unidade_nome: "Unidade",
    esfera_nome: "Municipal",
    poder_nome: "Executivo",
    municipio_nome: "Curitiba",
    codigo_ibge: "4106902",
    uf: "PR",
    modalidade_licitacao_id: "6",
    modalidade_licitacao_nome: "Pregão - Eletrônico",
    situacao_id: "1",
    data_publicacao_pncp: "2026-11-18T10:00:00",
    data_atualizacao_pncp: "2026-11-18T10:00:00",
    data_inicio_vigencia: "2026-11-18T10:00:00",
    data_fim_vigencia: "2026-12-03T10:00",
    cancelado: false,
    srp: false,
    modo_disputa_nome: "Aberto",
    valor_total_estimado: 1000,
    link_sistema_origem: null,
    ...extras,
  };
}

function doDetalhe(sequencial: number, extras: Partial<ContratacaoPncp> = {}): ContratacaoPncp {
  return {
    numeroControlePNCP: `11111111000111-1-${String(sequencial).padStart(6, "0")}/2026`,
    orgaoEntidade: { cnpj: "11111111000111", razaoSocial: "HOSPITAL DE TESTE", esferaId: "M", poderId: "E" },
    unidadeOrgao: { ufSigla: "PR", municipioNome: "Curitiba" },
    anoCompra: 2026,
    sequencialCompra: sequencial,
    numeroCompra: String(sequencial),
    objetoCompra: "Aquisição de materiais",
    modalidadeId: 6,
    modalidadeNome: "Pregão - Eletrônico",
    situacaoCompraId: 1,
    dataEncerramentoProposta: "2026-12-03T10:00:00",
    ...extras,
  };
}

type Mundo = {
  busca?: Record<string, ItemBusca[]> | "fora";
  /** Termos cuja primeira busca falha (queda de conexão passageira). */
  buscaFalhaNaPrimeira?: string[];
  /** Termos cuja busca falha sempre. */
  buscaFalhaSempre?: string[];
  itens?: Record<number, ItemPncp[] | "fora">;
  arquivos?: Record<number, ArquivoPncp[] | "fora">;
  /** O que o detalhe responde: a contratação, "excluida" (410) ou "limitado" (429). */
  detalhes?: Record<number, ContratacaoPncp | "excluida" | "limitado">;
  /** O que a busca pelo número de controle acha (em qualquer situação). Sem nada, não acha. */
  porControle?: Record<number, ItemBusca | "fora">;
  propostas?: Record<number, ContratacaoPncp[]>;
};

function pncpFalso(mundo: Mundo) {
  const chamadas: string[] = [];
  const falhas: { url: string; status?: number; mensagem: string }[] = [];
  const falhar = (url: string, status = 503): never => {
    falhas.push({ url, status, mensagem: `HTTP ${status}` });
    throw new ErroPncp(`HTTP ${status}`, url, status);
  };
  const pncp = {
    chamadas: 0,
    async obterJson() {
      throw new Error("não usado");
    },
    async buscar(termo: string, pagina: number) {
      chamadas.push(`busca:${termo}:${pagina}`);
      if (mundo.busca === "fora" || !mundo.busca) return falhar(`https://pncp.gov.br/api/search/?q=${termo}`);
      const jaTentou = chamadas.filter((c) => c === `busca:${termo}:${pagina}`).length > 1;
      if (mundo.buscaFalhaSempre?.includes(termo) || (mundo.buscaFalhaNaPrimeira?.includes(termo) && !jaTentou)) {
        return falhar(`https://pncp.gov.br/api/search/?q=${termo}`);
      }
      const itens = mundo.busca[termo] ?? [];
      return { items: pagina === 1 ? itens : [], total: itens.length };
    },
    async listarPropostasAbertas(modalidade: number, _dataFinal: string, pagina: number) {
      chamadas.push(`proposta:${modalidade}:${pagina}`);
      const data = pagina === 1 ? (mundo.propostas?.[modalidade] ?? []) : [];
      return { data, totalRegistros: data.length, totalPaginas: 1, numeroPagina: pagina, paginasRestantes: 0, empty: data.length === 0 };
    },
    async buscarPorControles(controles: string[]) {
      const sequenciais = controles.map((controle) => Number(controle.slice(17, 23)));
      chamadas.push(`controles:${sequenciais.join(",")}`);
      const achadas = new Map<string, ItemBusca>();
      controles.forEach((controle, i) => {
        const achada = mundo.porControle?.[sequenciais[i]];
        if (achada === "fora") falhar(`https://pncp.gov.br/api/search/?q=${controle}`);
        else if (achada) achadas.set(controle, achada);
      });
      return achadas;
    },
    async detalhe(cnpj: string, ano: number, sequencial: number) {
      chamadas.push(`detalhe:${sequencial}`);
      const url = `https://pncp.gov.br/api/consulta/v1/orgaos/${cnpj}/compras/${ano}/${sequencial}`;
      const detalhe = mundo.detalhes?.[sequencial];
      if (detalhe === "excluida") return falhar(url, 410);
      if (detalhe === "limitado") return falhar(url, 429);
      return detalhe;
    },
    async itens(_cnpj: string, _ano: number, sequencial: number) {
      chamadas.push(`itens:${sequencial}`);
      const itens = mundo.itens?.[sequencial] ?? [];
      if (itens === "fora") return falhar(`https://pncp.gov.br/api/pncp/v1/orgaos/x/compras/2026/${sequencial}/itens`);
      return itens;
    },
    async arquivos(_cnpj: string, _ano: number, sequencial: number) {
      chamadas.push(`arquivos:${sequencial}`);
      const arquivos = mundo.arquivos?.[sequencial] ?? [];
      if (arquivos === "fora") return falhar(`https://pncp.gov.br/api/pncp/v1/orgaos/x/compras/2026/${sequencial}/arquivos`);
      return arquivos;
    },
  } as unknown as ClientePncp;
  return { pncp, chamadas, falhas };
}

const CFG: Partial<ConfiguracaoDaRodada> = { agora: () => AGORA, registrar: () => {}, paralelas: 2 };
const chave = (sequencial: number) => `11111111000111-1-${String(sequencial).padStart(6, "0")}/2026`;

async function rodar(mundo: Mundo, memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA), cfg = CFG) {
  const { pncp, chamadas, falhas } = pncpFalso(mundo);
  const totais = await executarRodada(pncp, memoria.repositorio, cfg, falhas);
  return { totais, memoria, chamadas };
}

describe("rodada do coletor", () => {
  it("busca pelos termos de todos os segmentos, baixa os itens e mantém só a área da saúde", async () => {
    const { totais, memoria, chamadas } = await rodar({
      busca: {
        "cateter duplo j": [daBusca(1), daBusca(2)],
        trocarte: [daBusca(1), daBusca(3)],
      },
      itens: {
        1: [
          { numeroItem: 1, descricao: "CATETER URETERAL DUPLO J 6FR", quantidade: 10, tipoBeneficio: 1 },
          { numeroItem: 2, descricao: "TROCARTES 5 MM" },
          { numeroItem: 3, descricao: "PAPEL A4" },
        ],
        2: [{ numeroItem: 1, descricao: "CANETA ESFEROGRÁFICA" }],
        3: [{ numeroItem: 1, descricao: "SONDA DE FOLEY USO VETERINÁRIO" }],
      },
      arquivos: { 1: [{ sequencialDocumento: 1, titulo: "Edital", url: "https://pncp.gov.br/a/1" }] },
    });

    expect(totais).toMatchObject({
      status: "sucesso",
      fonte: "busca",
      termos_buscados: 3,
      compras_encontradas: 3,
      compras_novas: 1,
      compras_descartadas: 2,
      compras_pendentes: 0,
      erros: 0,
    });
    const compra = memoria.compras.get(chave(1))!;
    expect(compra.area_saude).toBe(true);
    expect(compra.segmento_ids.sort()).toEqual(["lap", "uro"]);
    expect(compra.itens.map((i) => i.segmento_ids)).toEqual([["uro"], ["lap"], []]);
    expect(compra.itens[0].exclusivo_me_epp).toBe(true);
    expect(compra.arquivos).toHaveLength(1);
    // Fora da saúde: fica o registro (para não baixar de novo), sem itens; exclusão do segmento vale.
    expect(memoria.compras.get(chave(2))).toMatchObject({ area_saude: false, itens: [] });
    expect(memoria.compras.get(chave(3))).toMatchObject({ area_saude: false });
    expect(memoria.fases).toEqual([
      "buscando 3 termos no PNCP",
      "baixando itens de 3 editais",
      "conferindo editais já conhecidos",
    ]);
    // Só busca arquivos do que é da saúde, e cada compra é baixada uma vez.
    expect(chamadas.filter((c) => c.startsWith("arquivos"))).toEqual(["arquivos:1"]);
    expect(chamadas.filter((c) => c === "itens:1")).toHaveLength(1);
  });

  it("ignora o que está fora da janela de 30 dias, outras modalidades e cancelados", async () => {
    const { totais } = await rodar({
      busca: {
        trocarte: [
          daBusca(1, { data_fim_vigencia: "2026-11-22T08:00" }), // já passou hoje
          daBusca(2, { data_fim_vigencia: "2026-12-23T10:00" }), // mais de 30 dias
          daBusca(3, { modalidade_licitacao_id: "12" }), // credenciamento
          daBusca(4, { cancelado: true }),
          daBusca(5, { data_fim_vigencia: "2026-12-22T11:00" }), // dentro (30 dias menos 1 hora)
        ],
      },
      itens: { 5: [{ numeroItem: 1, descricao: "TROCARTE 10MM" }] },
    });
    expect(totais.compras_encontradas).toBe(1);
    expect(totais.compras_novas).toBe(1);
  });

  it("não repete o trabalho na rodada seguinte e registra adiamento e suspensão", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    const itens = { 1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }], 2: [{ numeroItem: 1, descricao: "CANETA" }] };
    await rodar({ busca: { trocarte: [daBusca(1), daBusca(2)] }, itens }, memoria);

    const segunda = await rodar(
      {
        busca: {
          trocarte: [
            daBusca(1, { data_fim_vigencia: "2026-12-10T09:00", situacao_id: "4" }),
            daBusca(2),
          ],
        },
        itens,
      },
      memoria,
    );
    expect(segunda.chamadas.filter((c) => c.startsWith("itens"))).toEqual([]);
    expect(segunda.totais).toMatchObject({ compras_novas: 0, compras_atualizadas: 1, alteracoes: 2, compras_descartadas: 0 });
    expect(memoria.alteracoes).toEqual([
      { controle_pncp: chave(1), campo: "situacao_id", de: 1, para: 4 },
      { controle_pncp: chave(1), campo: "data_disputa", de: "2026-12-03T13:00:00.000Z", para: "2026-12-10T12:00:00.000Z" },
    ]);
  });

  it("baixa os itens de novo quando o PNCP informa atualização depois da nossa coleta (retificação)", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    await rodar({ busca: { trocarte: [daBusca(1)] }, itens: { 1: [{ numeroItem: 1, descricao: "CANETA" }] } }, memoria);
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(false);

    const { chamadas } = await rodar(
      {
        busca: { trocarte: [daBusca(1, { data_atualizacao_pncp: "2026-11-22T13:00:00" })] }, // 16:00Z, depois da coleta
        itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }] },
      },
      memoria,
    );
    expect(chamadas).toContain("itens:1");
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(true);
  });

  it("reclassifica o que já foi coletado quando um segmento é editado", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    const mundo = {
      busca: { trocarte: [daBusca(1), daBusca(2)] },
      itens: {
        1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }],
        2: [{ numeroItem: 1, descricao: "BOLSA DE COLOSTOMIA" }],
      },
    };
    await rodar(mundo, memoria);
    expect(memoria.compras.get(chave(2))?.area_saude).toBe(false);

    // Sem mudança de regra, nada é baixado de novo.
    const semMudanca = await rodar(mundo, memoria);
    expect(semMudanca.chamadas.filter((c) => c.startsWith("itens"))).toEqual([]);

    // O admin acrescenta um termo: as duas compras são reavaliadas, e a descartada entra.
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const depois = await rodar({ ...mundo, busca: { ...mundo.busca, "bolsa de colostomia": [daBusca(2)] } }, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens")).sort()).toEqual(["itens:1", "itens:2"]);
    expect(memoria.compras.get(chave(2))).toMatchObject({ area_saude: true, segmento_ids: ["uro"] });
    expect(depois.totais).toMatchObject({ compras_novas: 0, compras_atualizadas: 2, status: "sucesso" });

    // E a partir daí volta a não repetir.
    const estavel = await rodar({ ...mundo, busca: { ...mundo.busca, "bolsa de colostomia": [daBusca(2)] } }, memoria);
    expect(estavel.chamadas.filter((c) => c.startsWith("itens"))).toEqual([]);
  });

  it("casa itens descritos no formato do catálogo federal (palavras distantes)", async () => {
    const segmentos = [
      { id: "c", nome: "Consumo", palavras_chave: ["seringa descartável"], sinonimos: [], exclusoes: [] },
    ];
    const { memoria } = await rodar(
      {
        busca: { "seringa descartável": [daBusca(1)] },
        itens: {
          1: [
            {
              numeroItem: 1,
              descricao:
                "SERINGA - ADICIONAL: GRADUADA (ESCALA ML), NUMERADA; APRESENTAÇÃO: EMBALAGEM INDIVIDUAL; CAPACIDADE: 1 ML; ESTERILIDADE: ESTÉRIL, DESCARTÁVEL",
            },
          ],
        },
      },
      criarRepositorioMemoria(segmentos, () => AGORA),
    );
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: true, segmento_ids: ["c"] });
  });

  it("com a API de itens fora do ar, guarda a compra como pendente e tenta de novo depois", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    const primeira = await rodar({ busca: { trocarte: [daBusca(1)] }, itens: { 1: "fora" } }, memoria);
    expect(primeira.totais).toMatchObject({ status: "parcial", compras_pendentes: 1, compras_novas: 1, erros: 1 });
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: null, tentativas_itens: 1 });
    expect(memoria.erros[0]).toMatchObject({ etapa: "itens", status_http: 503 });
    expect(primeira.totais.mensagem).toContain("itens pendentes");

    // Na rodada seguinte a compra nem aparece na busca, mas é revisitada pelo detalhe.
    const segunda = await rodar(
      { busca: { trocarte: [] }, detalhes: { 1: doDetalhe(1) }, itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE" }] } },
      memoria,
      { ...CFG, agora: () => new Date("2026-11-22T17:00:00Z") },
    );
    expect(segunda.chamadas).toEqual(expect.arrayContaining(["detalhe:1", "itens:1"]));
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(true);
    expect(segunda.totais.status).toBe("sucesso");
  });

  it("para de insistir nos itens depois de várias falhas seguidas", async () => {
    const sequenciais = Array.from({ length: 12 }, (_, i) => i + 1);
    const { totais, chamadas, memoria } = await rodar(
      {
        busca: { trocarte: sequenciais.map((n) => daBusca(n)) },
        itens: Object.fromEntries(sequenciais.map((n) => [n, "fora" as const])),
      },
      criarRepositorioMemoria(SEGMENTOS, () => AGORA),
      { ...CFG, paralelas: 1 },
    );
    expect(chamadas.filter((c) => c.startsWith("itens"))).toHaveLength(5);
    expect(totais).toMatchObject({ status: "parcial", compras_pendentes: 12, compras_novas: 12, erros: 5 });
    expect(totais.mensagem).toContain("API de itens do PNCP está fora do ar");
    expect([...memoria.compras.values()].every((c) => c.area_saude === null)).toBe(true);
  });

  it("falha na lista de arquivos não impede a compra de entrar", async () => {
    const { totais, memoria } = await rodar({
      busca: { trocarte: [daBusca(1)] },
      itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE" }] },
      arquivos: { 1: "fora" },
    });
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: true, arquivos: [] });
    expect(totais).toMatchObject({ status: "parcial", erros: 1, compras_novas: 1 });
  });

  it("repete, no fim da busca, os termos que falharam; só conta como erro o que falhar de novo", async () => {
    const segmentos = [
      { id: "s", nome: "S", palavras_chave: ["a1", "a2", "a3", "a4", "trocarte", "zz"], sinonimos: [], exclusoes: [] },
    ];
    const { totais, memoria, chamadas } = await rodar(
      {
        busca: { trocarte: [daBusca(1)] },
        buscaFalhaNaPrimeira: ["trocarte"],
        buscaFalhaSempre: ["zz"],
        itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }] },
      },
      criarRepositorioMemoria(segmentos, () => AGORA),
    );
    expect(chamadas.filter((c) => c === "busca:trocarte:1")).toHaveLength(2);
    expect(chamadas.filter((c) => c === "busca:zz:1")).toHaveLength(2);
    expect(memoria.fases).toContain("repetindo 2 termos que falharam na busca");
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(true);
    // O termo que se recuperou não vira erro; o que falhou duas vezes, sim.
    expect(totais).toMatchObject({ status: "parcial", fonte: "busca", termos_buscados: 5, erros: 1, compras_novas: 1 });
    expect(totais.mensagem).toContain("1 de 6 termos falharam na busca");
  });

  it("corta a busca quando o tempo dela acaba e segue para os itens", async () => {
    // Cada chamada à busca "gasta" um minuto; a busca tem cinco.
    let relogio = AGORA.getTime();
    const termos = Array.from({ length: 12 }, (_, i) => `termo${String(i).padStart(2, "0")}`);
    const segmentos = [{ id: "s", nome: "S", palavras_chave: termos, sinonimos: ["trocarte"], exclusoes: [] }];
    const { pncp, chamadas, falhas } = pncpFalso({
      busca: Object.fromEntries(termos.map((termo) => [termo, [daBusca(1)]])),
      itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }] },
    });
    const buscar = pncp.buscar.bind(pncp);
    pncp.buscar = async (...argumentos: Parameters<ClientePncp["buscar"]>) => {
      relogio += 60_000;
      return buscar(...argumentos);
    };
    const memoria = criarRepositorioMemoria(segmentos, () => new Date(relogio));
    const totais = await executarRodada(
      pncp,
      memoria.repositorio,
      { ...CFG, agora: () => new Date(relogio), paralelasNaBusca: 1, tempoMaximoDaBuscaMs: 5 * 60_000 },
      falhas,
    );
    expect(chamadas.filter((c) => c.startsWith("busca:"))).toHaveLength(6);
    expect(chamadas).toContain("itens:1");
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(true);
    expect(totais).toMatchObject({ status: "parcial", fonte: "busca", termos_buscados: 6, erros: 0, compras_novas: 1 });
    expect(totais.mensagem).toContain("O tempo da busca acabou: 6 de 12 termos ficaram para a próxima rodada.");
  });

  it("começa a lista de termos de um ponto diferente a cada rodada", async () => {
    const termos = ["a", "b", "c", "d", "e", "f"];
    const segmentos = [{ id: "s", nome: "S", palavras_chave: termos, sinonimos: [], exclusoes: [] }];
    const primeiroTermo = async (quando: Date) => {
      const { chamadas } = await rodar({ busca: {} }, criarRepositorioMemoria(segmentos, () => quando), {
        ...CFG,
        agora: () => quando,
        paralelasNaBusca: 1,
      });
      expect(chamadas.filter((c) => c.startsWith("busca:"))).toHaveLength(termos.length);
      return chamadas[0];
    };
    const duasHorasDepois = new Date(AGORA.getTime() + 2 * 3_600_000);
    expect(await primeiroTermo(AGORA)).not.toBe(await primeiroTermo(duasHorasDepois));
  });

  it("informa o andamento dentro da busca", async () => {
    const termos = Array.from({ length: 30 }, (_, i) => `termo${String(i).padStart(2, "0")}`);
    const segmentos = [{ id: "s", nome: "S", palavras_chave: termos, sinonimos: [], exclusoes: [] }];
    const { memoria } = await rodar({ busca: {} }, criarRepositorioMemoria(segmentos, () => AGORA));
    expect(memoria.fases).toContain("buscando termos no PNCP: 25 de 30");
  });

  it("com a busca fora do ar, usa o plano B e filtra pelo objeto", async () => {
    const { totais, memoria, chamadas } = await rodar({
      busca: "fora",
      propostas: {
        6: [
          doDetalhe(1, { objetoCompra: "Aquisição de trocartes e pinças" }),
          doDetalhe(2, { objetoCompra: "Sementes e fertilizantes" }),
          doDetalhe(3, { objetoCompra: "Sondas de Foley", dataEncerramentoProposta: "2026-11-20T10:00:00" }),
        ],
        8: [doDetalhe(4, { objetoCompra: "Cateter duplo J", modalidadeId: 8, modalidadeNome: "Dispensa" })],
      },
      itens: {
        1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }],
        4: [{ numeroItem: 1, descricao: "CATETER DUPLO J 6FR" }],
      },
    });
    expect(totais).toMatchObject({ fonte: "plano_b", compras_encontradas: 2, compras_novas: 2, status: "parcial" });
    expect(totais.mensagem).toContain("plano B");
    expect([...memoria.compras.keys()].sort()).toEqual([chave(1), chave(4)]);
    // Sondou a busca com poucos termos e desistiu; consultou as duas modalidades.
    expect(chamadas.filter((c) => c.startsWith("busca")).length).toBeLessThanOrEqual(4);
    expect(chamadas).toEqual(expect.arrayContaining(["proposta:6:1", "proposta:8:1"]));
  });

  describe("compras conhecidas que sumiram da busca de 'recebendo proposta'", () => {
    const coletada: Mundo = { busca: { trocarte: [daBusca(1)] }, itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE" }] } };
    const depois = new Date("2026-11-22T17:00:00Z");
    const DEPOIS = { ...CFG, agora: () => depois };

    it("confere pelo número de controle, sem chamar o detalhe (ex.: revogada)", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      await rodar(coletada, memoria);

      const { totais, chamadas } = await rodar(
        { busca: { trocarte: [] }, porControle: { 1: daBusca(1, { situacao_id: "2" }) } },
        memoria,
        DEPOIS,
      );
      expect(chamadas).toContain("controles:1");
      expect(chamadas.filter((c) => c.startsWith("detalhe") || c.startsWith("itens"))).toEqual([]);
      expect(totais).toMatchObject({ compras_atualizadas: 1, alteracoes: 1, erros: 0, status: "sucesso" });
      expect(memoria.compras.get(chave(1))?.compra.situacao_id).toBe(2);
      expect(memoria.alteracoes.at(-1)).toMatchObject({ campo: "situacao_id", de: 1, para: 2 });
    });

    it("se a busca não conhece o controle, pergunta ao detalhe", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      await rodar(coletada, memoria);

      const { totais, chamadas } = await rodar(
        { busca: { trocarte: [] }, detalhes: { 1: doDetalhe(1, { situacaoCompraId: 4 }) } },
        memoria,
        DEPOIS,
      );
      expect(chamadas).toEqual(expect.arrayContaining(["controles:1", "detalhe:1"]));
      expect(totais).toMatchObject({ compras_atualizadas: 1, alteracoes: 1 });
      expect(memoria.compras.get(chave(1))?.compra.situacao_id).toBe(4);
    });

    it("contratação excluída do PNCP (410) é marcada, sem contar como erro, e não é mais conferida", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      await rodar(coletada, memoria);

      const mundo: Mundo = { busca: { trocarte: [] }, detalhes: { 1: "excluida" } };
      const { totais } = await rodar(mundo, memoria, DEPOIS);
      expect(totais).toMatchObject({ compras_atualizadas: 1, alteracoes: 1, erros: 0, status: "sucesso" });
      expect(memoria.erros).toEqual([]);
      expect(memoria.compras.get(chave(1))?.compra.situacao_id).toBe(99);
      expect(memoria.alteracoes.at(-1)).toMatchObject({ campo: "situacao_id", de: 1, para: 99 });

      const maisTarde = new Date("2026-11-22T19:00:00Z");
      const { chamadas } = await rodar(mundo, memoria, { ...CFG, agora: () => maisTarde });
      expect(chamadas.filter((c) => c.startsWith("controle") || c.startsWith("detalhe"))).toEqual([]);
    });

    it("para de chamar o detalhe depois de três recusas seguidas por limite de requisições (429)", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      const sequenciais = [1, 2, 3, 4, 5, 6];
      await rodar(
        {
          busca: { trocarte: sequenciais.map((n) => daBusca(n)) },
          itens: Object.fromEntries(sequenciais.map((n) => [n, [{ numeroItem: 1, descricao: "TROCARTE" }]])),
        },
        memoria,
      );

      const { totais, chamadas } = await rodar(
        {
          // Uma compra nova aparece na busca: a rodada funciona, só o detalhe é recusado.
          busca: { trocarte: [daBusca(7)] },
          itens: { 7: [{ numeroItem: 1, descricao: "TROCARTE" }] },
          detalhes: Object.fromEntries(sequenciais.map((n) => [n, "limitado" as const])),
        },
        memoria,
        DEPOIS,
      );
      // Uma chamada só confere as seis.
      expect(chamadas.filter((c) => c.startsWith("controles"))).toEqual(["controles:1,2,3,4,5,6"]);
      expect(chamadas.filter((c) => c.startsWith("detalhe"))).toHaveLength(3);
      expect(totais).toMatchObject({ erros: 3, status: "parcial" });
      expect(totais.mensagem).toContain("limite de requisições");
      // Nada foi alterado: as compras continuam como estavam e voltam na próxima rodada.
      expect([...memoria.compras.values()].every((c) => c.compra.situacao_id === 1)).toBe(true);
    });

    it("confere em lotes de 20 controles por chamada", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      const sequenciais = Array.from({ length: 45 }, (_, i) => i + 1);
      await rodar(
        {
          busca: { trocarte: sequenciais.map((n) => daBusca(n)) },
          itens: Object.fromEntries(sequenciais.map((n) => [n, [{ numeroItem: 1, descricao: "TROCARTE" }]])),
        },
        memoria,
      );

      const { totais, chamadas } = await rodar(
        {
          busca: { trocarte: [] },
          porControle: Object.fromEntries(sequenciais.map((n) => [n, daBusca(n, { situacao_id: n === 45 ? "4" : "1" })])),
        },
        memoria,
        DEPOIS,
      );
      const lotes = chamadas.filter((c) => c.startsWith("controles")).map((c) => c.split(",").length);
      expect(lotes).toEqual([20, 20, 5]);
      expect(chamadas.filter((c) => c.startsWith("detalhe"))).toEqual([]);
      expect(totais).toMatchObject({ alteracoes: 1, erros: 0, status: "sucesso" });
      expect(memoria.compras.get(chave(45))?.compra.situacao_id).toBe(4);
    });

    it("uma queda da busca pelo controle não leva ao detalhe nem altera a compra", async () => {
      const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
      await rodar(coletada, memoria);

      const { chamadas } = await rodar(
        { busca: { trocarte: [] }, porControle: { 1: "fora" }, detalhes: { 1: "excluida" } },
        memoria,
        DEPOIS,
      );
      expect(chamadas).toContain("controles:1");
      expect(chamadas).not.toContain("detalhe:1");
      expect(memoria.compras.get(chave(1))?.compra.situacao_id).toBe(1);
    });
  });

  it("respeita o máximo de compras por rodada, começando pelas disputas mais próximas", async () => {
    const { totais, memoria } = await rodar(
      {
        busca: {
          trocarte: [
            daBusca(1, { data_fim_vigencia: "2026-12-10T10:00" }),
            daBusca(2, { data_fim_vigencia: "2026-11-25T10:00" }),
            daBusca(3, { data_fim_vigencia: "2026-12-01T10:00" }),
          ],
        },
        itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE" }], 2: [{ numeroItem: 1, descricao: "TROCARTE" }], 3: [{ numeroItem: 1, descricao: "TROCARTE" }] },
      },
      criarRepositorioMemoria(SEGMENTOS, () => AGORA),
      { ...CFG, maximoDeCompras: 2, paralelas: 1 },
    );
    expect(totais).toMatchObject({ compras_pendentes: 1, status: "sucesso" });
    expect(memoria.compras.get(chave(2))?.area_saude).toBe(true);
    expect(memoria.compras.get(chave(3))?.area_saude).toBe(true);
    expect(memoria.compras.get(chave(1))?.area_saude).toBeNull();
  });

  it("termina como erro quando não consegue consultar o PNCP de jeito nenhum", async () => {
    const { pncp, falhas } = pncpFalso({ busca: "fora" });
    (pncp as unknown as { listarPropostasAbertas: () => never }).listarPropostasAbertas = () => {
      falhas.push({ url: "https://pncp.gov.br/api/consulta/v1/contratacoes/proposta", status: 503, mensagem: "HTTP 503" });
      throw new ErroPncp("HTTP 503", "https://pncp.gov.br/api/consulta/v1/contratacoes/proposta", 503);
    };
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    const totais = await executarRodada(pncp, memoria.repositorio, CFG, falhas);
    expect(totais.status).toBe("erro");
    expect(totais.mensagem).toContain("Não foi possível consultar o PNCP");
    expect(memoria.erros.map((e) => e.etapa)).toEqual(expect.arrayContaining(["busca", "plano_b"]));
    expect(memoria.rodadas[0]).toMatchObject({ status: "erro" });
  });

  it("termina como erro se não houver segmentos com palavras-chave", async () => {
    const memoria = criarRepositorioMemoria([], () => AGORA);
    const { totais } = await rodar({ busca: {} }, memoria);
    expect(totais).toMatchObject({ status: "erro", mensagem: "Nenhum segmento ativo com palavras-chave." });
  });
});

describe("retenção dos itens", () => {
  const mundo: Mundo = { busca: { trocarte: [daBusca(1)] }, itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE" }] } };
  // A disputa da compra 1 é em 03/12/2026: 38 dias antes desta data.
  const bemDepois = new Date("2027-01-10T15:00:00Z");
  const DEPOIS = { ...CFG, agora: () => bemDepois };

  /** Coleta a compra 1 em 22/11/2026 e adianta o relógio do banco para 10/01/2027. */
  async function coletarEAdiantar() {
    let relogio = AGORA;
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => relogio);
    await rodar(mundo, memoria);
    expect(memoria.compras.get(chave(1))?.itens).toHaveLength(1);
    relogio = bemDepois;
    return memoria;
  }

  it("apaga os itens das compras com disputa encerrada há mais tempo que o configurado", async () => {
    const memoria = await coletarEAdiantar();

    // Com 60 dias de retenção ainda não é hora; desligada (0), nunca apaga.
    await rodar({ busca: { trocarte: [] } }, memoria, { ...DEPOIS, diasDeRetencao: 60 });
    await rodar({ busca: { trocarte: [] } }, memoria, { ...DEPOIS, diasDeRetencao: 0 });
    expect(memoria.compras.get(chave(1))?.itens).toHaveLength(1);

    const { totais } = await rodar({ busca: { trocarte: [] } }, memoria, DEPOIS);
    const compra = memoria.compras.get(chave(1));
    expect(compra?.itens).toEqual([]);
    expect(compra?.itens_removidos_em).toBe(bemDepois.toISOString());
    // A compra em si continua, classificada como antes.
    expect(compra?.area_saude).toBe(true);
    expect(totais.status).toBe("sucesso");
  });

  it("baixa os itens de novo se a disputa for remarcada para a frente", async () => {
    const memoria = await coletarEAdiantar();
    await rodar({ busca: { trocarte: [] } }, memoria, DEPOIS);
    expect(memoria.compras.get(chave(1))?.itens).toEqual([]);

    // Mesma data de atualização no PNCP: o que pede os itens é a marca da retenção.
    const { chamadas } = await rodar(
      { busca: { trocarte: [daBusca(1, { data_fim_vigencia: "2027-01-20T10:00" })] }, itens: mundo.itens },
      memoria,
      DEPOIS,
    );
    expect(chamadas).toContain("itens:1");
    const compra = memoria.compras.get(chave(1));
    expect(compra?.itens).toHaveLength(1);
    expect(compra?.itens_removidos_em).toBeNull();
  });

  it("uma falha na retenção não muda o resultado da rodada", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    memoria.repositorio.removerItensAntigos = async () => {
      throw new Error("statement timeout");
    };
    const { totais } = await rodar(mundo, memoria);
    expect(totais).toMatchObject({ status: "sucesso", erros: 0, compras_novas: 1 });
    expect(memoria.erros).toEqual([{ etapa: "retencao", mensagem: "statement timeout" }]);
  });
});

describe("falhas do banco durante a rodada", () => {
  const itens = Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [i + 1, [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }]]),
  );
  const busca = { trocarte: Array.from({ length: 8 }, (_, i) => daBusca(i + 1)) };

  it("uma gravação que falha não derruba a rodada: a compra fica para a próxima", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    const original = memoria.repositorio.gravarCompra;
    memoria.repositorio.gravarCompra = async (gravacao) => {
      if (gravacao.compra.sequencial === 3) throw new Error("Banco (gravar x): resposta HTML: supabase.co | 522: Connection timed out");
      return original(gravacao);
    };
    const { totais } = await rodar({ busca, itens }, memoria, { ...CFG, paralelas: 1 });
    expect(totais).toMatchObject({ status: "parcial", compras_novas: 7, erros: 1 });
    expect(memoria.compras.has(chave(3))).toBe(false);
    expect(memoria.erros).toEqual([
      { etapa: "banco", mensagem: "Banco (gravar x): resposta HTML: supabase.co | 522: Connection timed out" },
    ]);
  });

  it("encerra como erro se o banco falhar várias vezes seguidas", async () => {
    const memoria = criarRepositorioMemoria(SEGMENTOS, () => AGORA);
    let chamadas = 0;
    memoria.repositorio.gravarCompra = async () => {
      chamadas++;
      throw new Error("Banco (gravar x): fetch failed");
    };
    const { totais } = await rodar({ busca, itens }, memoria, { ...CFG, paralelas: 1 });
    expect(chamadas).toBe(5);
    expect(totais.status).toBe("erro");
    expect(totais.mensagem).toContain("O banco falhou 5 vezes seguidas");
  });
});

describe("rodada com regra de nota no segmento", () => {
  const REGRA = JSON.parse(readFileSync("config/busca_urologia.json", "utf8"));
  const comRegra = (): SegmentoBruto[] => [{ ...structuredClone(SEGMENTOS[0]), regra_nota: REGRA }, structuredClone(SEGMENTOS[1])];

  it("busca também os nomes-padrão e os termos comerciais da regra", async () => {
    const { chamadas } = await rodar({ busca: {} }, criarRepositorioMemoria(comRegra(), () => AGORA));
    const buscados = chamadas.filter((c) => c.startsWith("busca:")).map((c) => c.split(":")[1]);
    expect(buscados).toEqual(expect.arrayContaining(["sonda de foley", "trocarte", "endoprotese luminal", "bainha de acesso ureteral"]));
  });

  it("item com nome-padrão do catálogo federal entra no segmento, sem ter palavra-chave", async () => {
    const mundo = {
      busca: { "endoprotese luminal": [daBusca(1), daBusca(2)] },
      itens: {
        1: [
          { numeroItem: 1, descricao: "ENDOPRÓTESE LUMINAL", informacaoComplementar: "aplicação: ureteral, modelo: duplo J" },
          { numeroItem: 2, descricao: "SERINGA 10 ML" },
        ],
        // A mesma endoprótese, de outra área: não é do segmento.
        2: [{ numeroItem: 1, descricao: "ENDOPRÓTESE LUMINAL", informacaoComplementar: "aplicação: biliar, 10 FR" }],
      },
    };
    const comARegra = await rodar(mundo, criarRepositorioMemoria(comRegra(), () => AGORA));
    expect(comARegra.memoria.compras.get(chave(1))).toMatchObject({ area_saude: true, segmento_ids: ["uro"] });
    expect(comARegra.memoria.compras.get(chave(1))?.itens.map((i) => [i.numero_item, i.segmento_ids])).toEqual([
      [1, ["uro"]],
      [2, []],
    ]);
    expect(comARegra.memoria.compras.get(chave(2))?.area_saude).toBe(false);

    // Sem a regra, a mesma licitação não era reconhecida.
    const semARegra = await rodar(
      { ...mundo, busca: { trocarte: [daBusca(1)] } },
      criarRepositorioMemoria(structuredClone(SEGMENTOS), () => AGORA),
    );
    expect(semARegra.memoria.compras.get(chave(1))?.area_saude).toBe(false);
  });

  it("licitação com objeto de urologia fica guardada mesmo sem item reconhecido; só de serviço, não", async () => {
    const { memoria } = await rodar(
      {
        busca: {
          "sonda de foley": [
            daBusca(1, { description: "Aquisição de OPME para urologia" }),
            daBusca(2, { description: "Contratação de serviços médicos em urologia" }),
          ],
        },
        itens: {
          1: [{ numeroItem: 1, descricao: "KIT CIRÚRGICO MODELO X", materialOuServico: "M" }],
          2: [{ numeroItem: 1, descricao: "CONSULTA MÉDICA EM UROLOGIA", materialOuServico: "S" }],
        },
      },
      criarRepositorioMemoria(comRegra(), () => AGORA),
    );
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: true, segmento_ids: ["uro"] });
    expect(memoria.compras.get(chave(1))?.itens[0]).toMatchObject({ segmento_ids: [], material_ou_servico: "M" });
    expect(memoria.compras.get(chave(2))?.area_saude).toBe(false);
  });

  it("mudar a regra reclassifica o que já foi coletado", async () => {
    const segmentos = comRegra();
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    const mundo = {
      busca: { "endoprotese luminal": [daBusca(1)] },
      itens: { 1: [{ numeroItem: 1, descricao: "ENDOPRÓTESE LUMINAL", informacaoComplementar: "aplicação: ureteral" }] },
    };
    await rodar(mundo, memoria);
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(true);
    const estavel = await rodar(mundo, memoria);
    expect(estavel.chamadas.filter((c) => c.startsWith("itens"))).toEqual([]);

    // O admin passa a excluir "ureteral" desse nome-padrão: a licitação sai do segmento.
    const regra = structuredClone(REGRA);
    const pdm = regra.pdm["endoprotese luminal"];
    pdm.confirma = ["duplo j"];
    pdm.exclui = [...(pdm.exclui ?? []), "ureteral"];
    segmentos[0].regra_nota = regra;
    const depois = await rodar(mundo, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens"))).toEqual(["itens:1"]);
    expect(memoria.compras.get(chave(1))?.area_saude).toBe(false);
  });
});

describe("reclassificação leve (a regra mudou, os itens não)", () => {
  // Itens já coletados com "material ou serviço" preenchido: dá para reclassificar pelo guardado.
  const mundo = {
    busca: { trocarte: [daBusca(1), daBusca(2)] },
    itens: {
      1: [
        { numeroItem: 1, descricao: "TROCARTE 5 MM", materialOuServico: "M" },
        { numeroItem: 2, descricao: "BOLSA DE COLOSTOMIA", materialOuServico: "M" },
      ],
      2: [{ numeroItem: 1, descricao: "TROCARTE 10 MM", materialOuServico: "M" }],
    },
  };
  const baixados = (chamadas: string[]) => chamadas.filter((c) => c.startsWith("itens") || c.startsWith("arquivos"));

  it("usa os itens guardados: não baixa do PNCP e grava só o que mudou", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    await rodar(mundo, memoria);
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: true, segmento_ids: ["lap"] });
    const versaoAntiga = memoria.compras.get(chave(1))?.classificacao_versao;

    // O admin acrescenta um termo à Urologia: o item 2 da licitação 1 passa a ser do segmento.
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const depois = await rodar(mundo, memoria);
    expect(baixados(depois.chamadas)).toEqual([]);
    expect(memoria.reclassificacoes).toEqual([
      { controle_pncp: chave(1), mudou: true },
      { controle_pncp: chave(2), mudou: false },
    ]);
    const compra = memoria.compras.get(chave(1));
    expect([...(compra?.segmento_ids ?? [])].sort()).toEqual(["lap", "uro"]);
    expect(compra?.itens.map((i) => [i.numero_item, i.segmento_ids])).toEqual([
      [1, ["lap"]],
      [2, ["uro"]],
    ]);
    expect(compra?.classificacao_versao).not.toBe(versaoAntiga);
    // A licitação 2 não mudou de classificação: só a versão da regra é marcada.
    expect(memoria.compras.get(chave(2))?.classificacao_versao).toBe(compra?.classificacao_versao);
    expect(depois.totais).toMatchObject({ compras_novas: 0, compras_atualizadas: 1, compras_pendentes: 0, status: "sucesso" });

    // Na rodada seguinte, com a mesma regra, não há o que refazer.
    const estavel = await rodar(mundo, memoria);
    expect(baixados(estavel.chamadas)).toEqual([]);
    expect(memoria.reclassificacoes).toHaveLength(2);
  });

  it("reclassifica também a licitação que nenhum termo achou mais (palavra-chave tirada do segmento)", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    await rodar(mundo, memoria);
    const versaoAntiga = memoria.compras.get(chave(1))?.classificacao_versao;

    // O admin acrescenta um termo à Urologia, e a busca por "trocarte" não devolve mais nada:
    // as duas licitações só são alcançadas pela conferência por número de controle.
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const depois = await rodar(
      { busca: { trocarte: [] }, porControle: { 1: daBusca(1), 2: daBusca(2) } },
      memoria,
      { ...CFG, agora: () => new Date(AGORA.getTime() + 2 * 3_600_000) },
    );
    expect(depois.chamadas).toContain("controles:1,2");
    expect(baixados(depois.chamadas)).toEqual([]);
    expect(memoria.reclassificacoes).toEqual([
      { controle_pncp: chave(1), mudou: true },
      { controle_pncp: chave(2), mudou: false },
    ]);
    const compra = memoria.compras.get(chave(1));
    expect([...(compra?.segmento_ids ?? [])].sort()).toEqual(["lap", "uro"]);
    expect(compra?.classificacao_versao).not.toBe(versaoAntiga);
    expect(memoria.compras.get(chave(2))?.classificacao_versao).toBe(compra?.classificacao_versao);

    // Com a regra em dia, a conferência volta a gravar só o cabeçalho.
    const estavel = await rodar(
      { busca: { trocarte: [] }, porControle: { 1: daBusca(1), 2: daBusca(2) } },
      memoria,
      { ...CFG, agora: () => new Date(AGORA.getTime() + 4 * 3_600_000) },
    );
    expect(baixados(estavel.chamadas)).toEqual([]);
    expect(memoria.reclassificacoes).toHaveLength(2);
  });

  it("baixa de novo quando falta 'material ou serviço' em algum item guardado", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    const antigo = { busca: { trocarte: [daBusca(1)] }, itens: { 1: [{ numeroItem: 1, descricao: "TROCARTE 5 MM" }] } };
    await rodar(antigo, memoria);
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const depois = await rodar(antigo, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens"))).toEqual(["itens:1"]);
    expect(memoria.reclassificacoes).toEqual([]);
  });

  it("licitação que sairia da saúde segue pelo caminho completo (os itens são apagados)", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    await rodar(mundo, memoria);
    // O admin tira "trocarte" da Laparoscopia: nada mais casa nas duas licitações.
    segmentos[1].palavras_chave = ["grampeador"];
    const depois = await rodar({ ...mundo, busca: { grampeador: [daBusca(1), daBusca(2)] } }, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens")).sort()).toEqual(["itens:1", "itens:2"]);
    expect(memoria.reclassificacoes).toEqual([]);
    expect(memoria.compras.get(chave(1))).toMatchObject({ area_saude: false, itens: [] });
  });

  it("licitação fora da saúde continua sendo baixada para reavaliar", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    const so = { busca: { trocarte: [daBusca(3)] }, itens: { 3: [{ numeroItem: 1, descricao: "BOLSA DE COLOSTOMIA", materialOuServico: "M" }] } };
    await rodar(so, memoria);
    expect(memoria.compras.get(chave(3))?.area_saude).toBe(false);
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const depois = await rodar(so, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens"))).toEqual(["itens:3"]);
    expect(memoria.compras.get(chave(3))).toMatchObject({ area_saude: true, segmento_ids: ["uro"] });
  });

  it("retificação no PNCP junto com a mudança de regra: baixa os itens", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    await rodar(mundo, memoria);
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    const retificada = { ...mundo, busca: { trocarte: [daBusca(1, { data_atualizacao_pncp: "2026-11-23T10:00:00" }), daBusca(2)] } };
    const depois = await rodar(retificada, memoria);
    expect(depois.chamadas.filter((c) => c.startsWith("itens"))).toEqual(["itens:1"]);
    expect(memoria.reclassificacoes).toEqual([{ controle_pncp: chave(2), mudou: false }]);
  });

  it("se o banco falhar na reclassificação leve, registra o erro e segue pelo caminho completo", async () => {
    const segmentos = structuredClone(SEGMENTOS);
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    await rodar(mundo, memoria);
    segmentos[0].palavras_chave.push("bolsa de colostomia");
    memoria.repositorio.itensGuardados = async () => {
      throw new Error("Banco (itens guardados de x): canceling statement due to statement timeout");
    };
    const depois = await rodar(mundo, memoria, { ...CFG, paralelas: 1 });
    expect(depois.chamadas.filter((c) => c.startsWith("itens"))).toEqual(["itens:1", "itens:2"]);
    expect(depois.totais).toMatchObject({ erros: 2, status: "parcial" });
    expect([...(memoria.compras.get(chave(1))?.segmento_ids ?? [])].sort()).toEqual(["lap", "uro"]);
  });

  it("com regra de nota: item que passa a pontuar entra no segmento sem baixar nada", async () => {
    const REGRA = JSON.parse(readFileSync("config/busca_urologia.json", "utf8"));
    const segmentos: SegmentoBruto[] = [{ ...structuredClone(SEGMENTOS[0]), regra_nota: REGRA }, structuredClone(SEGMENTOS[1])];
    const memoria = criarRepositorioMemoria(segmentos, () => AGORA);
    const comEletrodo = {
      busca: { trocarte: [daBusca(1)] },
      itens: {
        1: [
          { numeroItem: 1, descricao: "TROCARTE 5 MM", materialOuServico: "M" },
          { numeroItem: 2, descricao: "ELETRODO BISTURI ELÉTRICO", informacaoComplementar: "tipo: alça, p/ caneta", materialOuServico: "M" },
        ],
      },
    };
    await rodar(comEletrodo, memoria);
    // Com "caneta" na lista de exclusão, o eletrodo não é da urologia.
    expect(memoria.compras.get(chave(1))?.itens[1].segmento_ids).toEqual([]);

    // O dono da regra tira a exclusão: o item passa a contar, sem baixar os itens de novo.
    const regra = structuredClone(REGRA);
    regra.pdm["eletrodo bisturi eletrico"].exclui = regra.pdm["eletrodo bisturi eletrico"].exclui.filter((t: string) => t !== "caneta");
    segmentos[0].regra_nota = regra;
    const depois = await rodar(comEletrodo, memoria);
    expect(baixados(depois.chamadas)).toEqual([]);
    expect(memoria.compras.get(chave(1))?.itens[1].segmento_ids).toEqual(["uro"]);
    expect([...(memoria.compras.get(chave(1))?.segmento_ids ?? [])].sort()).toEqual(["lap", "uro"]);
  });
});
