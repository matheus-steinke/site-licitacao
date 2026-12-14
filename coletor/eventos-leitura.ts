// Eventos do PNCP das licitações que estão no quadro de alguma empresa (etapa 11.4).
//
// O coletor para de conferir a licitação no dia da disputa. Este passo continua depois dela:
// pergunta ao PNCP quantos registros o histórico da contratação tem e, se cresceu, lê o que é
// novo e guarda só o que importa para quem participa:
//   - mudança de data da disputa e de situação (suspensa, revogada, anulada);
//   - arquivo novo, retificado ou retirado;
//   - resultado de item (vencedor e valor), resultado corrigido pelo órgão;
//   - item fracassado, deserto ou cancelado.
// O histórico bruto tem muita repetição (cada resultado gera também uma retificação do item):
// ela fica de fora. A regra que junta os eventos em linhas da tela está em
// src/lib/monitoramento/linha-do-tempo.ts.

import { dataDoPncp, mapearArquivo, type ArquivoColetado } from "./mapear";
import {
  MAXIMO_DE_CONTROLES_POR_BUSCA,
  type ArquivoPncp,
  type HistoricoPncp,
  type ItemBusca,
  type ItemPncp,
  type ResultadoPncp,
} from "./pncp";

export type CompraAcompanhada = {
  compra_id: string;
  controle_pncp: string;
  orgao_cnpj: string;
  ano: number;
  sequencial: number;
  situacao_id: number | null;
  data_disputa: string | null;
  historico_total: number;
  historico_ate: string | null;
  /** A primeira leitura completa ainda não terminou. */
  primeira: boolean;
};

export type TipoDeEvento =
  | "data_disputa"
  | "situacao"
  | "arquivo"
  | "arquivo_removido"
  | "resultado"
  | "resultado_corrigido"
  | "item_situacao";

export type EventoLido = {
  tipo: TipoDeEvento;
  chave: string;
  ocorrido_em: string;
  item: number | null;
  detalhes: Record<string, unknown>;
};

export type DadosDaCompra = {
  situacao_id: number | null;
  data_disputa: string | null;
  eventos: EventoLido[];
  arquivos: ArquivoColetado[] | null;
  historico_total: number | null;
  historico_ate: string | null;
  completo: boolean;
};

export type PncpDosEventos = {
  buscarPorControles(controles: string[]): Promise<Map<string, ItemBusca>>;
  historicoTotal(cnpj: string, ano: number, sequencial: number): Promise<number>;
  historico(cnpj: string, ano: number, sequencial: number): Promise<HistoricoPncp[]>;
  resultados(cnpj: string, ano: number, sequencial: number, item: number): Promise<ResultadoPncp[]>;
  itens(cnpj: string, ano: number, sequencial: number): Promise<ItemPncp[]>;
  arquivos(cnpj: string, ano: number, sequencial: number): Promise<ArquivoPncp[]>;
};

export type RepositorioDeEventos = {
  /** Licitações acompanhadas, as conferidas há mais tempo primeiro. */
  pendentes(limite: number): Promise<{ total: number; compras: CompraAcompanhada[] }>;
  gravar(compraId: string, dados: DadosDaCompra | { erro: string }): Promise<{ novos: number; alteracoes: number }>;
};

export type DependenciasDosEventos = {
  repositorio: RepositorioDeEventos;
  pncp: PncpDosEventos;
  registrar?: (mensagem: string) => void;
  agora?: () => number;
};

export type OpcoesDosEventos = {
  tempoMaximoMs: number;
  /** Máximo de licitações conferidas nesta execução. */
  maxCompras: number;
  /** Licitações conferidas ao mesmo tempo. */
  paralelas?: number;
  /**
   * Depois de tantos itens com resultado a buscar numa licitação, o resto fica para a próxima
   * execução (o corte só acontece entre registros de horas diferentes).
   */
  maxItensPorCompra?: number;
};

export type ResumoDosEventos = {
  /** Licitações que estão no quadro de alguma empresa. */
  acompanhadas: number;
  conferidas: number;
  comNovidade: number;
  eventos: number;
  alteracoes: number;
  erros: number;
  interrompida?: string;
};

// Categorias do histórico: 1 Contratação, 4 Item, 5 Resultado de Item, 6 Documento.
const ITEM = 4;
const RESULTADO = 5;
const DOCUMENTO = 6;
// Tipos de registro: 0 Inclusão, 1 Retificação, 2 Exclusão.
const RETIFICACAO = 1;
const EXCLUSAO = 2;

/** Situações de item que valem um aviso: 3 Anulado/Revogado/Cancelado, 4 Deserto, 5 Fracassado. */
const ITEM_SEM_VENCEDOR = new Set([3, 4, 5]);

/** Depois de tantas falhas seguidas, o PNCP está fora do ar: para. */
const FALHAS_SEGUIDAS = 5;

function texto(valor: unknown, maximo = 240): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.replace(/\s+/g, " ").trim();
  return limpo ? limpo.slice(0, maximo) : null;
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function inteiro(valor: unknown): number | null {
  const n = typeof valor === "string" && valor.trim() ? Number(valor) : valor;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
}

/** Segundos desde 1970, para compor a chave de um evento que pode se repetir. */
function carimbo(iso: string): number {
  return Math.floor(new Date(iso).getTime() / 1000);
}

/** CNPJ do vencedor. CPF (pessoa física) não é guardado. */
function cnpjDoFornecedor(resultado: ResultadoPncp): string | null {
  if ((resultado.tipoPessoa ?? "").toUpperCase() !== "PJ") return null;
  const digitos = (resultado.niFornecedor ?? "").replace(/\D/g, "");
  return digitos.length === 14 ? digitos : null;
}

type Registro = HistoricoPncp & { em: string };

/**
 * Os registros ainda não lidos, do mais antigo para o mais novo. Os registros do PNCP não vêm
 * em ordem; o que separa o novo do já lido é a data. O registro com a mesma data do último lido
 * entra de novo (a gravação ignora o que já existe), para não perder dois registros do mesmo
 * segundo.
 */
export function registrosNovos(historico: HistoricoPncp[], ate: string | null): Registro[] {
  const limite = ate ? new Date(ate).getTime() : null;
  const novos: Registro[] = [];
  for (const registro of historico) {
    const em = dataDoPncp(registro.logManutencaoDataInclusao);
    if (!em) continue;
    if (limite !== null && new Date(em).getTime() < limite) continue;
    novos.push({ ...registro, em });
  }
  return novos.sort((a, b) => a.em.localeCompare(b.em));
}

/**
 * Onde cortar a leitura quando a licitação tem resultado de itens demais para uma execução.
 * O corte só cai entre registros de datas diferentes: assim a próxima execução retoma do
 * ponto certo. Um grupo de registros da mesma data é sempre lido inteiro.
 */
export function corteDaLeitura(registros: Registro[], maxItens: number): number {
  const itens = new Set<number>();
  let i = 0;
  while (i < registros.length) {
    let fim = i;
    while (fim < registros.length && registros[fim].em === registros[i].em) fim++;
    for (let k = i; k < fim; k++) {
      const item = inteiro(registros[k].itemNumero);
      if (registros[k].categoriaLogManutencao === RESULTADO && item !== null) itens.add(item);
    }
    i = fim;
    if (itens.size >= maxItens) break;
  }
  return i;
}

/** Lê o que há de novo no histórico de uma licitação e devolve os eventos resumidos. */
export async function lerEventosDaCompra(
  compra: CompraAcompanhada,
  atual: { situacao_id: number | null; data_disputa: string | null } | undefined,
  pncp: PncpDosEventos,
  maxItens: number,
): Promise<DadosDaCompra> {
  const dados: DadosDaCompra = {
    situacao_id: atual?.situacao_id ?? null,
    data_disputa: atual?.data_disputa ?? null,
    eventos: [],
    arquivos: null,
    historico_total: null,
    historico_ate: null,
    completo: false,
  };
  const { orgao_cnpj: cnpj, ano, sequencial } = compra;

  const total = await pncp.historicoTotal(cnpj, ano, sequencial);
  if (total === compra.historico_total && !compra.primeira) {
    dados.completo = true;
    return dados;
  }

  const historico = await pncp.historico(cnpj, ano, sequencial);
  const novos = registrosNovos(historico, compra.historico_ate);
  const corte = corteDaLeitura(novos, maxItens);
  const lidos = novos.slice(0, corte);
  dados.completo = corte === novos.length;
  // Sem ler até o fim, o total fica como estava: a próxima execução volta a esta licitação.
  dados.historico_total = dados.completo ? Math.max(total, historico.length) : null;
  dados.historico_ate = lidos.length > 0 ? lidos[lidos.length - 1].em : null;
  if (lidos.length === 0) return dados;

  const mexeuEmItens = lidos.some((r) => r.categoriaLogManutencao === ITEM || r.categoriaLogManutencao === RESULTADO);
  const itens = new Map<number, ItemPncp>();
  if (mexeuEmItens) {
    for (const item of await pncp.itens(cnpj, ano, sequencial)) itens.set(item.numeroItem, item);
  }
  const descricao = (item: number) => texto(itens.get(item)?.descricao);

  // Arquivos: um evento por documento incluído, retificado ou retirado.
  const mexeuEmArquivos = lidos.some((r) => r.categoriaLogManutencao === DOCUMENTO);
  const urls = new Map<number, string>();
  if (mexeuEmArquivos) {
    dados.arquivos = (await pncp.arquivos(cnpj, ano, sequencial)).flatMap((bruto) => mapearArquivo(bruto) ?? []);
    for (const arquivo of dados.arquivos) urls.set(arquivo.sequencial_documento, arquivo.url);
  }
  for (const r of lidos) {
    if (r.categoriaLogManutencao !== DOCUMENTO) continue;
    const seq = inteiro(r.documentoSequencial);
    if (seq === null) continue;
    const detalhes: Record<string, unknown> = {
      sequencial: seq,
      tipo: texto(r.documentoTipo, 80),
      titulo: texto(r.documentoTitulo),
    };
    if (r.tipoLogManutencao === EXCLUSAO) {
      dados.eventos.push({
        tipo: "arquivo_removido",
        chave: `arquivo_removido:${seq}:${carimbo(r.em)}`,
        ocorrido_em: r.em,
        item: null,
        detalhes: { ...detalhes, justificativa: texto(r.justificativa) },
      });
      continue;
    }
    const retificado = r.tipoLogManutencao === RETIFICACAO;
    dados.eventos.push({
      tipo: "arquivo",
      chave: retificado ? `arquivo:${seq}:r${carimbo(r.em)}` : `arquivo:${seq}`,
      ocorrido_em: r.em,
      item: null,
      detalhes: { ...detalhes, url: urls.get(seq) ?? null, retificado, justificativa: texto(r.justificativa) },
    });
  }

  // Resultado: busca o vencedor de cada item que teve resultado incluído ou mexido.
  const itensComResultado = new Map<number, string>();
  for (const r of lidos) {
    const item = inteiro(r.itemNumero);
    if (r.categoriaLogManutencao !== RESULTADO || item === null) continue;
    itensComResultado.set(item, r.em);
    if (r.tipoLogManutencao === RETIFICACAO || r.tipoLogManutencao === EXCLUSAO) {
      const seq = inteiro(r.itemResultadoSequencial) ?? 0;
      dados.eventos.push({
        tipo: "resultado_corrigido",
        chave: `resultado_corrigido:${item}:${seq}:${carimbo(r.em)}`,
        ocorrido_em: r.em,
        item,
        detalhes: {
          acao: r.tipoLogManutencao === EXCLUSAO ? "excluido" : "retificado",
          justificativa: texto(r.justificativa, 500),
          descricao: descricao(item),
        },
      });
    }
  }
  for (const [item, em] of itensComResultado) {
    for (const resultado of await pncp.resultados(cnpj, ano, sequencial, item)) {
      const seq = inteiro(resultado.sequencialResultado);
      if (seq === null) continue;
      dados.eventos.push({
        tipo: "resultado",
        chave: `resultado:${item}:${seq}`,
        ocorrido_em: dataDoPncp(resultado.dataInclusao) ?? em,
        item,
        detalhes: {
          fornecedor: texto(resultado.nomeRazaoSocialFornecedor, 200),
          cnpj: cnpjDoFornecedor(resultado),
          porte: texto(resultado.porteFornecedorNome, 40),
          quantidade: numero(resultado.quantidadeHomologada),
          valor_unitario: numero(resultado.valorUnitarioHomologado),
          valor_total: numero(resultado.valorTotalHomologado),
          situacao: texto(resultado.situacaoCompraItemResultadoNome, 60),
          cancelado: Boolean(resultado.dataCancelamento),
          motivo_cancelamento: texto(resultado.motivoCancelamento, 300),
          descricao: descricao(item),
        },
      });
    }
  }

  // Item sem vencedor: fracassado, deserto ou cancelado. A retificação que só acompanha a
  // inclusão do resultado (item homologado) é repetição e fica de fora.
  const itensMexidos = new Map<number, string>();
  for (const r of lidos) {
    const item = inteiro(r.itemNumero);
    if (r.categoriaLogManutencao === ITEM && item !== null) itensMexidos.set(item, r.em);
  }
  for (const [item, em] of itensMexidos) {
    const situacao = inteiro(itens.get(item)?.situacaoCompraItem);
    if (situacao === null || !ITEM_SEM_VENCEDOR.has(situacao)) continue;
    dados.eventos.push({
      tipo: "item_situacao",
      chave: `item_situacao:${item}:${situacao}`,
      ocorrido_em: em,
      item,
      detalhes: {
        situacao_id: situacao,
        situacao: texto(itens.get(item)?.situacaoCompraItemNome, 80),
        descricao: descricao(item),
      },
    });
  }

  return dados;
}

/** Situação e data atuais de várias licitações, pela busca do PNCP (20 por chamada). */
async function situacoesAtuais(
  compras: CompraAcompanhada[],
  pncp: PncpDosEventos,
  registrar?: (mensagem: string) => void,
): Promise<Map<string, { situacao_id: number | null; data_disputa: string | null }>> {
  const atuais = new Map<string, { situacao_id: number | null; data_disputa: string | null }>();
  for (let i = 0; i < compras.length; i += MAXIMO_DE_CONTROLES_POR_BUSCA) {
    const lote = compras.slice(i, i + MAXIMO_DE_CONTROLES_POR_BUSCA);
    try {
      const achadas = await pncp.buscarPorControles(lote.map((c) => c.controle_pncp));
      for (const [controle, item] of achadas) {
        atuais.set(controle, {
          situacao_id: inteiro(item.situacao_id),
          data_disputa: dataDoPncp(item.data_fim_vigencia),
        });
      }
    } catch (erro) {
      // Sem a busca, data e situação ficam para a próxima execução; o histórico segue.
      registrar?.(`eventos: a busca do PNCP falhou (${erro instanceof Error ? erro.message : String(erro)}); data e situação não foram conferidas em ${lote.length} licitações`);
    }
  }
  return atuais;
}

export async function lerEventos(deps: DependenciasDosEventos, opcoes: OpcoesDosEventos): Promise<ResumoDosEventos> {
  const agora = deps.agora ?? Date.now;
  const inicio = agora();
  const paralelas = Math.max(1, opcoes.paralelas ?? 2);
  const maxItens = Math.max(1, opcoes.maxItensPorCompra ?? 300);
  const resumo: ResumoDosEventos = { acompanhadas: 0, conferidas: 0, comNovidade: 0, eventos: 0, alteracoes: 0, erros: 0 };
  let falhasSeguidas = 0;

  const fila = await deps.repositorio.pendentes(opcoes.maxCompras);
  resumo.acompanhadas = fila.total;
  const compras = fila.compras.slice(0, opcoes.maxCompras);
  if (compras.length === 0) return resumo;

  const atuais = await situacoesAtuais(compras, deps.pncp, deps.registrar);

  const parar = (): string | undefined => {
    if (falhasSeguidas >= FALHAS_SEGUIDAS) return "o PNCP falhou várias vezes seguidas";
    if (agora() - inicio >= opcoes.tempoMaximoMs) return "o tempo acabou";
    return undefined;
  };

  let proxima = 0;
  const trabalhar = async () => {
    for (;;) {
      if (parar()) return;
      const compra = compras[proxima++];
      if (!compra) return;
      const nome = `${compra.orgao_cnpj}/${compra.ano}/${compra.sequencial}`;
      try {
        const dados = await lerEventosDaCompra(compra, atuais.get(compra.controle_pncp), deps.pncp, maxItens);
        const gravado = await deps.repositorio.gravar(compra.compra_id, dados);
        resumo.conferidas++;
        resumo.eventos += gravado.novos;
        resumo.alteracoes += gravado.alteracoes;
        if (gravado.novos > 0) {
          resumo.comNovidade++;
          deps.registrar?.(`eventos: ${nome}: ${gravado.novos} eventos novos${dados.completo ? "" : " (continua na próxima execução)"}`);
        }
        falhasSeguidas = 0;
      } catch (erro) {
        resumo.erros++;
        falhasSeguidas++;
        const mensagem = erro instanceof Error ? erro.message : String(erro);
        deps.registrar?.(`eventos: falha em ${nome}: ${mensagem}`);
        try {
          await deps.repositorio.gravar(compra.compra_id, { erro: mensagem });
        } catch {
          // O banco também falhou: a licitação volta na próxima execução do mesmo jeito.
        }
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(paralelas, compras.length) }, trabalhar));

  const motivo = parar();
  if (motivo && proxima < compras.length) resumo.interrompida = motivo;
  return resumo;
}
