// Onde o coletor lê e grava. A implementação real usa o Supabase com a chave
// de serviço; os testes e o modo "simular" usam a versão em memória.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { SegmentoBruto } from "../src/lib/texto/segmentos";
import type { Database } from "../src/lib/supabase/tipos";
import type { ArquivoColetado, CompraColetada, ItemColetado } from "./mapear";

export type CompraConhecida = {
  controle_pncp: string;
  area_saude: boolean | null;
  itens_coletados_em: string | null;
  tentativas_itens: number;
  /** Com qual regra de classificação os itens foram avaliados (null = nunca). */
  classificacao_versao: string | null;
  /** Os itens foram apagados pela retenção (a disputa tinha passado havia muito tempo). */
  itens_removidos_em?: string | null;
};

export type ItensRemovidos = { compras: number; itens: number };

export type CompraParaVerificar = { controle_pncp: string; orgao_cnpj: string; ano: number; sequencial: number };

export type ClassificacaoDaCompra = {
  area_saude: boolean;
  segmento_ids: string[];
  /** Resumo da regra usada (ver assinaturaDaClassificacao). */
  versao: string;
};
export type ItemComSegmentos = ItemColetado & { segmento_ids: string[] };

export type Gravacao = {
  compra: CompraColetada;
  /** Presente quando os itens foram baixados nesta rodada. */
  classificacao?: ClassificacaoDaCompra;
  itens?: ItemComSegmentos[];
  arquivos?: ArquivoColetado[];
  /** A tentativa de baixar os itens falhou (conta para o diagnóstico). */
  falhaItens?: boolean;
};

/** Item como está guardado no banco: o bastante para classificar de novo. */
export type ItemGuardado = Pick<ItemColetado, "numero_item" | "descricao" | "exclusivo_me_epp" | "material_ou_servico">;

/** Classificação refeita com os itens guardados (a regra mudou, os itens não). */
export type Reclassificacao = {
  controle_pncp: string;
  segmento_ids: string[];
  versao: string;
  /** Só os itens que ficaram com algum segmento; item ausente = sem segmento. */
  itens: { numero_item: number; segmento_ids: string[] }[];
};

export type ResultadoDaReclassificacao = {
  /** false = não deu para reclassificar por aqui (itens apagados, fora da saúde...). */
  feito: boolean;
  /** Algum segmento de item ou da licitação mudou (a triagem é refeita). */
  mudou: boolean;
};

export type ResultadoGravacao = { resultado: "nova" | "atualizada" | "igual"; alteracoes: number };

export type TotaisDaRodada = {
  status: "sucesso" | "parcial" | "erro";
  fonte: "busca" | "plano_b" | null;
  termos_buscados: number;
  compras_encontradas: number;
  compras_novas: number;
  compras_atualizadas: number;
  compras_descartadas: number;
  compras_pendentes: number;
  alteracoes: number;
  erros: number;
  mensagem: string | null;
};

export type ErroDaRodada = { etapa: string; url?: string; status_http?: number; mensagem: string };

export interface Repositorio {
  listarSegmentosAtivos(): Promise<SegmentoBruto[]>;
  iniciarRodada(origem: "agendado" | "manual"): Promise<string>;
  registrarErro(rodadaId: string, erro: ErroDaRodada): Promise<void>;
  /** Grava os números parciais e em que fase a rodada está (para acompanhar pelo painel). */
  registrarAndamento(rodadaId: string, parcial: TotaisDaRodada, fase: string): Promise<void>;
  finalizarRodada(rodadaId: string, totais: TotaisDaRodada): Promise<void>;
  buscarConhecidas(controles: string[]): Promise<Map<string, CompraConhecida>>;
  gravarCompra(gravacao: Gravacao): Promise<ResultadoGravacao>;
  /**
   * Itens guardados de uma licitação da saúde, para classificar de novo sem baixar do PNCP.
   * null = não há o que usar (desconhecida, fora da saúde, itens apagados ou sem itens).
   */
  itensGuardados(controle: string): Promise<ItemGuardado[] | null>;
  /** Grava só o que mudou nas marcas de segmento e a versão da regra; não mexe nos itens. */
  reclassificarCompra(reclassificacao: Reclassificacao): Promise<ResultadoDaReclassificacao>;
  /** Compras da saúde com disputa a partir de `desde` que não foram conferidas depois de `antesDe`. */
  listarParaVerificar(desde: string, antesDe: string, limite: number): Promise<CompraParaVerificar[]>;
  /** Compras com itens pendentes e disputa a partir de `desde`, não conferidas depois de `antesDe`. */
  listarPendentes(desde: string, antesDe: string, limite: number): Promise<CompraParaVerificar[]>;
  /**
   * Retenção: apaga os itens das compras com disputa encerrada há mais de `dias` dias que
   * nenhuma organização aprovou. A compra em si, as oportunidades e as decisões ficam.
   */
  removerItensAntigos(dias: number, limite: number): Promise<ItensRemovidos>;
  /**
   * O PNCP respondeu que a contratação foi excluída: marca com a situação 99 e registra a
   * alteração. Devolve se algo mudou (false se já estava marcada ou se não conhecemos a compra).
   */
  marcarExcluida(controle: string): Promise<boolean>;
}

/** Código nosso (o PNCP usa de 1 a 4): a contratação foi excluída do portal. */
export const SITUACAO_EXCLUIDA = 99;

/**
 * Deixa uma mensagem de erro curta e numa linha só. Quando o Supabase está
 * instável, a "mensagem" chega como uma página HTML inteira da rede dele.
 */
export function resumirErro(mensagem: string): string {
  const titulo = /<title>([^<]*)<\/title>/i.exec(mensagem)?.[1];
  const texto = titulo ? `resposta HTML: ${titulo}` : mensagem;
  return texto.replace(/\s+/g, " ").trim().slice(0, 300);
}

type RespostaDoBanco<T> = { data: T; error: { message: string; code?: string } | null; status?: number };

/** Falha passageira: rede, tempo limite, 5xx ou página de erro no lugar do JSON. */
export function falhaPassageira(resposta: { error: { message: string } | null; status?: number }): boolean {
  if (!resposta.error) return false;
  const status = resposta.status ?? 0;
  return (
    status === 0 ||
    status === 408 ||
    status === 429 ||
    status >= 500 ||
    /<html|<!doctype|fetch failed|timed? ?out|ECONNRESET|socket hang up/i.test(resposta.error.message)
  );
}

/** Repete a operação no banco quando a falha é passageira (até 4 tentativas). */
export async function tentarNoBanco<T>(
  operacao: () => PromiseLike<RespostaDoBanco<T>>,
  dormir: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  tentativas = 4,
): Promise<RespostaDoBanco<T>> {
  let resposta: RespostaDoBanco<T> | undefined;
  for (let tentativa = 1; tentativa <= tentativas; tentativa++) {
    try {
      resposta = await operacao();
    } catch (erro) {
      // O cliente do Supabase costuma devolver o erro, mas falhas de rede podem estourar.
      resposta = { data: null as T, error: { message: erro instanceof Error ? erro.message : String(erro) }, status: 0 };
    }
    if (!falhaPassageira(resposta) || tentativa === tentativas) break;
    await dormir(1000 * 2 ** (tentativa - 1));
  }
  return resposta!;
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------
export function criarRepositorioSupabase(url: string, chaveDeServico: string): Repositorio {
  const supabase: SupabaseClient<Database> = createClient<Database>(url, chaveDeServico, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const falhar = (acao: string, mensagem: string): never => {
    throw new Error(`Banco (${acao}): ${resumirErro(mensagem)}`);
  };

  async function listarCompras(
    filtro: "saude" | "pendentes",
    desde: string,
    antesDe: string,
    limite: number,
  ): Promise<CompraParaVerificar[]> {
    let consulta = supabase
      .from("compras")
      .select("controle_pncp, orgao_cnpj, ano, sequencial")
      .eq("exemplo", false)
      // Excluída do PNCP não volta: não há o que conferir.
      .neq("situacao_id", SITUACAO_EXCLUIDA)
      .gte("data_disputa", desde)
      .or(`verificado_em.is.null,verificado_em.lt.${antesDe}`);
    consulta = filtro === "saude" ? consulta.eq("area_saude", true) : consulta.is("area_saude", null);
    const { data, error } = await tentarNoBanco(() =>
      consulta.order("verificado_em", { ascending: true, nullsFirst: true }).limit(limite),
    );
    if (error) falhar("listar compras", error.message);
    return data ?? [];
  }

  return {
    async listarSegmentosAtivos() {
      const { data, error } = await tentarNoBanco(() =>
        supabase
          .from("segmentos")
          .select("id, nome, palavras_chave, sinonimos, exclusoes, regra_nota")
          .eq("ativo", true)
          .order("ordem"),
      );
      if (error) falhar("segmentos", error.message);
      return data ?? [];
    },

    async iniciarRodada(origem) {
      const { data, error } = await tentarNoBanco(() =>
        supabase.from("coletor_rodadas").insert({ origem }).select("id").single(),
      );
      if (error || !data) return falhar("iniciar rodada", error?.message ?? "sem resposta");
      return data.id;
    },

    async registrarErro(rodadaId, erro) {
      const { error } = await tentarNoBanco(() =>
        supabase.from("coletor_erros").insert({
          rodada_id: rodadaId,
          etapa: erro.etapa,
          url: erro.url ?? null,
          status_http: erro.status_http ?? null,
          mensagem: resumirErro(erro.mensagem),
        }),
      );
      // Falhar ao registrar um erro não pode derrubar a rodada.
      if (error) console.error("não consegui registrar o erro:", resumirErro(error.message));
    },

    async registrarAndamento(rodadaId, parcial, fase) {
      // O status continua "em_andamento" até a rodada terminar.
      const { error } = await tentarNoBanco(() =>
        supabase
          .from("coletor_rodadas")
          .update({ ...parcial, status: "em_andamento", mensagem: `Em andamento: ${fase}` })
          .eq("id", rodadaId),
      );
      // O andamento é só informativo: não pode derrubar a rodada.
      if (error) console.error("não consegui registrar o andamento:", resumirErro(error.message));
    },

    async finalizarRodada(rodadaId, totais) {
      const { error } = await tentarNoBanco(() =>
        supabase
          .from("coletor_rodadas")
          .update({
            ...totais,
            mensagem: totais.mensagem ? totais.mensagem.slice(0, 1000) : null,
            finalizado_em: new Date().toISOString(),
          })
          .eq("id", rodadaId),
      );
      if (error) falhar("finalizar rodada", error.message);
    },

    async buscarConhecidas(controles) {
      const mapa = new Map<string, CompraConhecida>();
      for (let i = 0; i < controles.length; i += 100) {
        const lote = controles.slice(i, i + 100);
        const { data, error } = await tentarNoBanco(() =>
          supabase
            .from("compras")
            .select(
              "controle_pncp, area_saude, itens_coletados_em, tentativas_itens, classificacao_versao, itens_removidos_em",
            )
            .in("controle_pncp", lote),
        );
        if (error) falhar("compras conhecidas", error.message);
        for (const compra of data ?? []) mapa.set(compra.controle_pncp, compra);
      }
      return mapa;
    },

    async gravarCompra({ compra, classificacao, itens, arquivos, falhaItens }) {
      // Gravar de novo a mesma compra dá o mesmo resultado, então repetir é seguro.
      const { data, error } = await tentarNoBanco(() =>
        supabase.rpc("coletor_gravar_compra", {
          p_compra: {
            ...compra,
            area_saude: classificacao?.area_saude,
            segmento_ids: classificacao?.segmento_ids,
            falha_itens: falhaItens ?? false,
          },
          p_itens: itens ?? null,
          p_arquivos: arquivos ?? null,
        }),
      );
      if (error) falhar(`gravar ${compra.controle_pncp}`, error.message);

      if (itens && classificacao) {
        // Marca com qual regra a compra foi classificada. Se esta gravação falhar, o único
        // efeito é a compra ser baixada e classificada de novo na próxima rodada.
        const { error: erroVersao } = await tentarNoBanco(() =>
          supabase
            .from("compras")
            // Se a retenção tinha apagado os itens (disputa remarcada), eles voltaram agora.
            .update({ classificacao_versao: classificacao.versao, itens_removidos_em: null })
            .eq("controle_pncp", compra.controle_pncp),
        );
        if (erroVersao) console.error("não consegui marcar a versão da classificação:", resumirErro(erroVersao.message));
      }
      return data as ResultadoGravacao;
    },

    async itensGuardados(controle) {
      const { data, error } = await tentarNoBanco(() => supabase.rpc("coletor_itens_guardados", { p_controle: controle }));
      if (error) falhar(`itens guardados de ${controle}`, error.message);
      return (data as ItemGuardado[] | null) ?? null;
    },

    async reclassificarCompra({ controle_pncp, segmento_ids, versao, itens }) {
      // Repetir dá o mesmo resultado: a função só grava a diferença.
      const { data, error } = await tentarNoBanco(() =>
        supabase.rpc("coletor_reclassificar_compra", {
          p_controle: controle_pncp,
          p_segmento_ids: segmento_ids,
          p_versao: versao,
          p_itens: itens,
        }),
      );
      if (error) falhar(`reclassificar ${controle_pncp}`, error.message);
      return data as ResultadoDaReclassificacao;
    },

    listarParaVerificar: (desde, antesDe, limite) => listarCompras("saude", desde, antesDe, limite),
    listarPendentes: (desde, antesDe, limite) => listarCompras("pendentes", desde, antesDe, limite),

    async removerItensAntigos(dias, limite) {
      const { data, error } = await tentarNoBanco(() =>
        supabase.rpc("coletor_remover_itens_antigos", { p_dias: dias, p_limite: limite }),
      );
      if (error) falhar("remover itens antigos", error.message);
      return data as ItensRemovidos;
    },

    async marcarExcluida(controle) {
      const { data, error } = await tentarNoBanco(() => supabase.rpc("coletor_marcar_excluida", { p_controle: controle }));
      if (error) falhar(`marcar excluída ${controle}`, error.message);
      return data === true;
    },
  };
}

// ---------------------------------------------------------------------------
// Memória (testes e modo "simular")
// ---------------------------------------------------------------------------
export type CompraEmMemoria = {
  compra: CompraColetada;
  area_saude: boolean | null;
  segmento_ids: string[];
  itens: ItemComSegmentos[];
  arquivos: ArquivoColetado[];
  itens_coletados_em: string | null;
  tentativas_itens: number;
  verificado_em: string | null;
  classificacao_versao: string | null;
  itens_removidos_em?: string | null;
};

export function criarRepositorioMemoria(segmentos: SegmentoBruto[], agora: () => Date = () => new Date()) {
  const compras = new Map<string, CompraEmMemoria>();
  const rodadas: (TotaisDaRodada | { status: "em_andamento" })[] = [];
  const fases: string[] = [];
  const erros: ErroDaRodada[] = [];
  const alteracoes: { controle_pncp: string; campo: string; de: unknown; para: unknown }[] = [];
  /** Reclassificações feitas com os itens guardados (sem baixar do PNCP). */
  const reclassificacoes: { controle_pncp: string; mudou: boolean }[] = [];

  const listar = (saude: boolean, desde: string, antesDe: string, limite: number) =>
    [...compras.values()]
      .filter((c) => (saude ? c.area_saude === true : c.area_saude === null))
      .filter((c) => c.compra.situacao_id !== SITUACAO_EXCLUIDA)
      .filter((c) => (c.compra.data_disputa ?? "") >= desde)
      .filter((c) => c.verificado_em === null || c.verificado_em < antesDe)
      .slice(0, limite)
      .map((c) => ({
        controle_pncp: c.compra.controle_pncp,
        orgao_cnpj: c.compra.orgao_cnpj,
        ano: c.compra.ano,
        sequencial: c.compra.sequencial,
      }));

  const repositorio: Repositorio = {
    async listarSegmentosAtivos() {
      return segmentos;
    },
    async iniciarRodada() {
      rodadas.push({ status: "em_andamento" });
      return String(rodadas.length - 1);
    },
    async registrarErro(_rodadaId, erro) {
      erros.push(erro);
    },
    async registrarAndamento(_rodadaId, _parcial, fase) {
      fases.push(fase);
    },
    async finalizarRodada(rodadaId, totais) {
      rodadas[Number(rodadaId)] = totais;
    },
    async buscarConhecidas(controles) {
      const mapa = new Map<string, CompraConhecida>();
      for (const controle of controles) {
        const c = compras.get(controle);
        if (c) {
          mapa.set(controle, {
            controle_pncp: controle,
            area_saude: c.area_saude,
            itens_coletados_em: c.itens_coletados_em,
            tentativas_itens: c.tentativas_itens,
            classificacao_versao: c.classificacao_versao,
            itens_removidos_em: c.itens_removidos_em ?? null,
          });
        }
      }
      return mapa;
    },
    async gravarCompra({ compra, classificacao, itens, arquivos, falhaItens }) {
      const momento = agora().toISOString();
      const antiga = compras.get(compra.controle_pncp);
      if (!antiga) {
        compras.set(compra.controle_pncp, {
          compra,
          area_saude: itens ? (classificacao?.area_saude ?? false) : null,
          segmento_ids: itens ? (classificacao?.segmento_ids ?? []) : [],
          itens: itens ?? [],
          arquivos: arquivos ?? [],
          itens_coletados_em: itens ? momento : null,
          tentativas_itens: falhaItens ? 1 : 0,
          verificado_em: momento,
          classificacao_versao: itens ? (classificacao?.versao ?? null) : null,
        });
        return { resultado: "nova", alteracoes: 0 };
      }

      let mudancas = 0;
      for (const campo of ["situacao_id", "data_disputa"] as const) {
        const novo = compra[campo];
        if (novo !== null && novo !== antiga.compra[campo]) {
          alteracoes.push({ controle_pncp: compra.controle_pncp, campo, de: antiga.compra[campo], para: novo });
          mudancas++;
        }
      }
      // Como no banco: campo ausente (null) não apaga o que já existe.
      const mesclada = { ...antiga.compra };
      for (const [campo, valor] of Object.entries(compra)) {
        if (valor !== null) (mesclada as Record<string, unknown>)[campo] = valor;
      }
      antiga.compra = mesclada;
      if (itens) {
        antiga.itens = itens;
        antiga.area_saude = classificacao?.area_saude ?? false;
        antiga.segmento_ids = classificacao?.segmento_ids ?? [];
        antiga.itens_coletados_em = momento;
        antiga.classificacao_versao = classificacao?.versao ?? null;
        antiga.itens_removidos_em = null;
      }
      if (arquivos) antiga.arquivos = arquivos;
      if (falhaItens) antiga.tentativas_itens++;
      antiga.verificado_em = momento;
      return { resultado: mudancas > 0 || itens ? "atualizada" : "igual", alteracoes: mudancas };
    },
    async itensGuardados(controle) {
      const c = compras.get(controle);
      if (!c || c.area_saude !== true || c.itens_removidos_em || c.itens.length === 0) return null;
      return c.itens.map((item) => ({
        numero_item: item.numero_item,
        descricao: item.descricao,
        exclusivo_me_epp: item.exclusivo_me_epp,
        material_ou_servico: item.material_ou_servico,
      }));
    },
    async reclassificarCompra({ controle_pncp, segmento_ids, versao, itens }) {
      const c = compras.get(controle_pncp);
      if (!c || c.area_saude !== true || c.itens_removidos_em || segmento_ids.length === 0) {
        return { feito: false, mudou: false };
      }
      const chave = (ids: string[]) => [...new Set(ids)].sort().join(",");
      const novos = new Map(itens.map((item) => [item.numero_item, item.segmento_ids]));
      let mudou = chave(c.segmento_ids) !== chave(segmento_ids);
      for (const item of c.itens) {
        const ids = novos.get(item.numero_item) ?? [];
        if (chave(item.segmento_ids) !== chave(ids)) {
          mudou = true;
          item.segmento_ids = [...new Set(ids)];
        }
      }
      if (chave(c.segmento_ids) !== chave(segmento_ids)) c.segmento_ids = [...new Set(segmento_ids)].sort();
      c.classificacao_versao = versao;
      reclassificacoes.push({ controle_pncp, mudou });
      return { feito: true, mudou };
    },
    listarParaVerificar: async (desde, antesDe, limite) => listar(true, desde, antesDe, limite),
    listarPendentes: async (desde, antesDe, limite) => listar(false, desde, antesDe, limite),
    async removerItensAntigos(dias, limite) {
      const corte = new Date(agora().getTime() - dias * 24 * 60 * 60 * 1000).toISOString();
      const resultado = { compras: 0, itens: 0 };
      for (const c of compras.values()) {
        if (resultado.compras >= limite) break;
        if (c.itens.length === 0 || !c.compra.data_disputa || c.compra.data_disputa >= corte) continue;
        resultado.compras++;
        resultado.itens += c.itens.length;
        c.itens = [];
        c.itens_removidos_em = agora().toISOString();
      }
      return resultado;
    },
    async marcarExcluida(controle) {
      const c = compras.get(controle);
      if (!c) return false;
      const mudou = c.compra.situacao_id !== SITUACAO_EXCLUIDA;
      if (mudou) {
        alteracoes.push({ controle_pncp: controle, campo: "situacao_id", de: c.compra.situacao_id, para: SITUACAO_EXCLUIDA });
        c.compra = { ...c.compra, situacao_id: SITUACAO_EXCLUIDA };
      }
      c.verificado_em = agora().toISOString();
      return mudou;
    },
  };

  return { repositorio, compras, rodadas, erros, alteracoes, fases, reclassificacoes };
}
