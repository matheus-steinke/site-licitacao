"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  buscarItensDoEdital,
  buscarProdutosParaProposta,
  carregarParaPlanilha,
  type ItemParaIncluir,
  type ProdutoDaProposta,
} from "@/lib/dados/proposta";
import { obterOrganizacao } from "@/lib/organizacao";
import {
  conferirPlanilha,
  LIMITE_DE_LINHAS,
  montarLinhasParaBaixar,
  nomeDoArquivoDaPlanilha,
  type ConferenciaDaPlanilha,
  type LinhaParaBaixar,
} from "@/lib/proposta/planilha";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/tipos";

const SEM_EMPRESA = "Sua sessão expirou ou você não faz parte de uma empresa. Recarregue a página.";
const FALHA = "Não foi possível salvar. Tente de novo em instantes.";
const INVALIDO = "Dados inválidos. Recarregue a página e tente de novo.";

export type ResultadoDaProposta = { ok: true } | { ok: false; erro: string };

/** As mensagens das funções do banco já são para o usuário; o resto vira um aviso genérico. */
function traduzir(mensagem: string, contexto: string): string {
  if (
    /não encontrad|Só licitações aprovadas|Reabra a proposta|pelo menos um item|Faltam dados|Defina em Configurações|maior que zero|negativo|Itens demais|nenhum item para a proposta|item repetido/i.test(
      mensagem,
    )
  ) {
    return mensagem;
  }
  console.error(`[proposta] ${contexto}:`, mensagem);
  return FALHA;
}

/** Cria a proposta com os itens que a triagem casou com o catálogo. */
export async function prepararProposta(oportunidadeId: string): Promise<ResultadoDaProposta> {
  const id = z.uuid().safeParse(oportunidadeId);
  if (!id.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_preparar", { p_oportunidade: id.data });
  if (error) return { ok: false, erro: traduzir(error.message, "preparar") };
  refresh();
  return { ok: true };
}

const valor = z.number().min(0).max(9_999_999_999).nullable();

const edicao = z.object({
  propostaId: z.uuid(),
  numero: z.number().int().min(1).max(1_000_000),
  campos: z
    .object({
      produtoId: z.uuid().nullable(),
      entra: z.boolean(),
      marcaFabricante: z.string().trim().max(200).nullable(),
      modelo: z.string().trim().max(200).nullable(),
      quantidadeOfertada: z.number().positive().max(1e13).nullable(),
      valorUnitario: valor,
      valorFinalMinimo: valor,
    })
    .partial()
    .refine((campos) => Object.keys(campos).length > 0),
});

const NOME_NO_BANCO: Record<string, string> = {
  produtoId: "produto_id",
  entra: "entra",
  marcaFabricante: "marca_fabricante",
  modelo: "modelo",
  quantidadeOfertada: "quantidade_ofertada",
  valorUnitario: "valor_unitario",
  valorFinalMinimo: "valor_final_minimo",
};

/** Altera um item da proposta. Só os campos enviados mudam; trocar o produto traz os dados do catálogo. */
export async function salvarItemDaProposta(entrada: z.input<typeof edicao>): Promise<ResultadoDaProposta> {
  const dados = edicao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const campos = Object.fromEntries(Object.entries(dados.data.campos).map(([chave, v]) => [NOME_NO_BANCO[chave], v ?? null]));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_salvar_item", {
    p_proposta: dados.data.propostaId,
    p_numero: dados.data.numero,
    p_campos: campos as Json,
  });
  if (error) return { ok: false, erro: traduzir(error.message, "salvar item") };
  refresh();
  return { ok: true };
}

const inclusao = z.object({
  propostaId: z.uuid(),
  numeros: z.array(z.number().int().min(1).max(1_000_000)).min(1).max(500),
  produtoId: z.uuid().nullable().optional(),
  /** Item que a empresa não fornece, cotado com o valor e a marca padrão (para completar um grupo). */
  padraoDoGrupo: z.boolean().optional(),
});

/** Inclui itens do edital na proposta: com um produto do catálogo, em branco ou com o padrão do grupo. */
export async function incluirItensNaProposta(entrada: z.input<typeof inclusao>): Promise<ResultadoDaProposta> {
  const dados = inclusao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_adicionar_itens", {
    p_proposta: dados.data.propostaId,
    p_numeros: dados.data.numeros,
    p_produto: dados.data.produtoId ?? undefined,
    p_padrao_do_grupo: dados.data.padraoDoGrupo ?? false,
  });
  if (error) return { ok: false, erro: traduzir(error.message, "incluir itens") };
  refresh();
  return { ok: true };
}

const remocao = z.object({ propostaId: z.uuid(), numero: z.number().int().min(1).max(1_000_000) });

/** Tira um item da proposta (pode ser incluído de novo). */
export async function tirarItemDaProposta(entrada: z.input<typeof remocao>): Promise<ResultadoDaProposta> {
  const dados = remocao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_remover_item", { p_proposta: dados.data.propostaId, p_numero: dados.data.numero });
  if (error) return { ok: false, erro: traduzir(error.message, "tirar item") };
  refresh();
  return { ok: true };
}

/** Traz para o item o que o edital diz hoje (descrição, quantidade, valor estimado), sem mexer nos valores ofertados. */
export async function atualizarItemPeloEdital(entrada: z.input<typeof remocao>): Promise<ResultadoDaProposta> {
  const dados = remocao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_atualizar_pelo_edital", { p_proposta: dados.data.propostaId, p_numero: dados.data.numero });
  if (error) return { ok: false, erro: traduzir(error.message, "atualizar pelo edital") };
  refresh();
  return { ok: true };
}

const marcacao = z.object({ propostaId: z.uuid(), pronta: z.boolean() });

/** Marca a proposta como pronta (conferida) ou reabre para alterar. */
export async function marcarProposta(entrada: z.input<typeof marcacao>): Promise<ResultadoDaProposta> {
  const dados = marcacao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_marcar", { p_proposta: dados.data.propostaId, p_pronta: dados.data.pronta });
  if (error) return { ok: false, erro: traduzir(error.message, "marcar") };
  refresh();
  return { ok: true };
}

const busca = z.object({ propostaId: z.uuid(), texto: z.string().max(200) });

/** Itens do edital que ainda não estão na proposta (pelo número ou por um trecho da descrição). */
export async function procurarItensDoEdital(
  entrada: z.input<typeof busca>,
): Promise<{ ok: true; itens: ItemParaIncluir[] } | { ok: false; erro: string }> {
  const dados = busca.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const atual = await obterOrganizacao();
  if (!atual) return { ok: false, erro: SEM_EMPRESA };
  try {
    return { ok: true, itens: await buscarItensDoEdital(atual.org.id, dados.data.propostaId, dados.data.texto) };
  } catch (erro) {
    console.error("[proposta] buscar itens:", erro);
    return { ok: false, erro: "Não foi possível buscar os itens do edital. Tente de novo." };
  }
}

/** Produtos do catálogo da empresa, pela busca. */
export async function procurarProdutos(
  texto: string,
): Promise<{ ok: true; produtos: ProdutoDaProposta[] } | { ok: false; erro: string }> {
  const dados = z.string().max(200).safeParse(texto);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const atual = await obterOrganizacao();
  if (!atual) return { ok: false, erro: SEM_EMPRESA };
  try {
    return { ok: true, produtos: await buscarProdutosParaProposta(atual.org.id, dados.data) };
  } catch (erro) {
    console.error("[proposta] buscar produtos:", erro);
    return { ok: false, erro: "Não foi possível buscar no catálogo. Tente de novo." };
  }
}

const SEM_EDITAL = "Os itens deste edital não estão mais guardados no site, então não dá para usar a planilha nesta licitação.";
const NAO_ESTA_NO_QUADRO = "Licitação não encontrada no quadro da empresa.";

/** As linhas da planilha para baixar: os itens do edital, com a proposta de hoje (ou a sugestão da triagem). */
export async function baixarPlanilhaDaProposta(
  oportunidadeId: string,
): Promise<{ ok: true; nome: string; linhas: LinhaParaBaixar[] } | { ok: false; erro: string }> {
  const id = z.uuid().safeParse(oportunidadeId);
  if (!id.success) return { ok: false, erro: INVALIDO };
  const atual = await obterOrganizacao();
  if (!atual) return { ok: false, erro: SEM_EMPRESA };
  try {
    const dados = await carregarParaPlanilha(atual.org, id.data, { comSugestoes: true });
    if (!dados) return { ok: false, erro: NAO_ESTA_NO_QUADRO };
    if (dados.edital.length === 0) return { ok: false, erro: SEM_EDITAL };
    return {
      ok: true,
      nome: nomeDoArquivoDaPlanilha(dados.codigo),
      linhas: montarLinhasParaBaixar({
        edital: dados.edital,
        sugestoes: dados.sugestoes,
        proposta: dados.proposta ? dados.itens : null,
        produtos: dados.produtos,
        empresaMeEpp: dados.empresaMeEpp,
      }),
    };
  } catch (erro) {
    console.error("[proposta] baixar planilha:", erro);
    return { ok: false, erro: "Não foi possível montar a planilha. Tente de novo em instantes." };
  }
}

const celula = z.union([z.string().max(300), z.number(), z.null()]);
const planilha = z.object({
  oportunidadeId: z.uuid(),
  linhas: z
    .array(
      z.object({
        linha: z.number().int().min(1).max(5_000_000),
        item: celula,
        produto: celula,
        marca: celula,
        modelo: celula,
        quantidade: celula,
        valor: celula,
        minimo: celula,
      }),
    )
    .min(1)
    .max(LIMITE_DE_LINHAS),
});

type PlanilhaConferida = { ok: true; conferencia: ConferenciaDaPlanilha; pronta: boolean } | { ok: false; erro: string };

async function conferir(dados: z.output<typeof planilha>): Promise<PlanilhaConferida> {
  const atual = await obterOrganizacao();
  if (!atual) return { ok: false, erro: SEM_EMPRESA };
  const contexto = await carregarParaPlanilha(atual.org, dados.oportunidadeId, { comSugestoes: false });
  if (!contexto) return { ok: false, erro: NAO_ESTA_NO_QUADRO };
  if (contexto.edital.length === 0) return { ok: false, erro: SEM_EDITAL };
  return {
    ok: true,
    pronta: contexto.proposta?.situacao === "pronta",
    conferencia: conferirPlanilha(dados.linhas, {
      edital: new Map(contexto.edital.map((item) => [item.numero, { quantidade: item.quantidade }])),
      produtos: contexto.produtos,
      proposta: contexto.itens,
    }),
  };
}

const PRONTA = "A proposta está marcada como pronta. Reabra a proposta para importar uma planilha.";

/** Confere a planilha contra o edital, o catálogo e a proposta de hoje. Não grava nada. */
export async function conferirPlanilhaDaProposta(
  entrada: z.input<typeof planilha>,
): Promise<{ ok: true; conferencia: ConferenciaDaPlanilha } | { ok: false; erro: string }> {
  const dados = planilha.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Não consegui ler as linhas da planilha. Confira o arquivo e tente de novo." };
  try {
    const resultado = await conferir(dados.data);
    if (!resultado.ok) return resultado;
    if (resultado.pronta) return { ok: false, erro: PRONTA };
    return { ok: true, conferencia: resultado.conferencia };
  } catch (erro) {
    console.error("[proposta] conferir planilha:", erro);
    return { ok: false, erro: "Não foi possível conferir a planilha. Tente de novo em instantes." };
  }
}

const importacao = planilha.extend({
  arquivo: z.string().trim().max(200),
  /** A pessoa viu as linhas com erro e mandou importar sem elas. */
  semAsLinhasComErro: z.boolean(),
});

/** A planilha passa a ser a proposta: grava os itens dela e tira os que não vieram. */
export async function importarPlanilhaDaProposta(
  entrada: z.input<typeof importacao>,
): Promise<{ ok: true; itens: number } | { ok: false; erro: string }> {
  const dados = importacao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  let resultado: PlanilhaConferida;
  try {
    resultado = await conferir(dados.data);
  } catch (erro) {
    console.error("[proposta] importar planilha:", erro);
    return { ok: false, erro: FALHA };
  }
  if (!resultado.ok) return resultado;
  if (resultado.pronta) return { ok: false, erro: PRONTA };
  const { conferencia } = resultado;
  if (conferencia.itens.length === 0) return { ok: false, erro: "Nenhuma linha da planilha pode entrar na proposta. Corrija os erros e importe de novo." };
  if (conferencia.linhasComErro > 0 && !dados.data.semAsLinhasComErro) {
    return { ok: false, erro: "A planilha tem linhas com erro. Confira de novo antes de importar." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("proposta_importar", {
    p_oportunidade: dados.data.oportunidadeId,
    p_itens: conferencia.itens.map((item) => ({
      numero: item.numero,
      produto_id: item.produtoId,
      marca_fabricante: item.marcaFabricante,
      modelo: item.modelo,
      quantidade_ofertada: item.quantidadeOfertada,
      valor_unitario: item.valorUnitario,
      valor_final_minimo: item.valorFinalMinimo,
    })) as Json,
    p_arquivo: dados.data.arquivo,
  });
  if (error) return { ok: false, erro: traduzir(error.message, "importar planilha") };
  refresh();
  return { ok: true, itens: conferencia.itens.length };
}
