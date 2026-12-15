"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import {
  buscarItensDoEdital,
  buscarProdutosParaProposta,
  type ItemParaIncluir,
  type ProdutoDaProposta,
} from "@/lib/dados/proposta";
import { obterOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/tipos";

const SEM_EMPRESA = "Sua sessão expirou ou você não faz parte de uma empresa. Recarregue a página.";
const FALHA = "Não foi possível salvar. Tente de novo em instantes.";
const INVALIDO = "Dados inválidos. Recarregue a página e tente de novo.";

export type ResultadoDaProposta = { ok: true } | { ok: false; erro: string };

/** As mensagens das funções do banco já são para o usuário; o resto vira um aviso genérico. */
function traduzir(mensagem: string, contexto: string): string {
  if (
    /não encontrad|Só licitações aprovadas|Reabra a proposta|pelo menos um item|Faltam dados|Defina em Configurações|maior que zero|negativo|Itens demais/i.test(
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
