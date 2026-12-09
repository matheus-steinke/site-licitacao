"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { obterOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/tipos";

const SEM_EMPRESA = "Sua sessão expirou ou você não faz parte de uma empresa. Recarregue a página.";
const FALHA = "Não foi possível salvar. Tente de novo em instantes.";
const INVALIDO = "Dados inválidos. Recarregue a página e tente de novo.";

export type ResultadoDoQuadro = { ok: true } | { ok: false; erro: string };

/** As mensagens das funções do banco já são para o usuário; o resto vira um aviso genérico. */
function traduzir(mensagem: string, contexto: string): string {
  if (/ainda não aconteceu/i.test(mensagem)) {
    return "A disputa ainda não aconteceu: este status só vale depois da data da disputa.";
  }
  if (/não encontrad|Só licitações aprovadas|pessoa da empresa|negativo/i.test(mensagem)) return mensagem;
  console.error(`[quadro] ${contexto}:`, mensagem);
  return FALHA;
}

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const movimento = z.object({
  id: z.uuid(),
  statusId: z.uuid(),
  /** No "Desfazer": a ação e o prazo que o cartão tinha antes. */
  restaurar: z.object({ proximaAcao: z.string().max(500).nullable(), prazoAcao: dia.nullable() }).optional(),
});

/** Move o cartão para outro status (de qualquer coluna). */
export async function moverCartao(entrada: z.input<typeof movimento>): Promise<ResultadoDoQuadro> {
  const dados = movimento.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_mover", {
    p_oportunidade: dados.data.id,
    p_status: dados.data.statusId,
    p_restaurar: dados.data.restaurar
      ? { proxima_acao: dados.data.restaurar.proximaAcao, prazo_acao: dados.data.restaurar.prazoAcao }
      : undefined,
  });
  if (error) return { ok: false, erro: traduzir(error.message, "mover") };
  refresh();
  return { ok: true };
}

const edicao = z.object({
  id: z.uuid(),
  campos: z
    .object({
      proximaAcao: z.string().trim().max(500).nullable(),
      prazoAcao: dia.nullable(),
      responsavelId: z.uuid().nullable(),
      valorGanho: z.number().min(0).max(1e13).nullable(),
      ataAssinatura: dia.nullable(),
      ataRenovacao: dia.nullable(),
      ataVigencia: dia.nullable(),
      observacoes: z.string().trim().max(4000).nullable(),
    })
    .partial()
    .refine((campos) => Object.keys(campos).length > 0),
});

const NOME_NO_BANCO: Record<string, string> = {
  proximaAcao: "proxima_acao",
  prazoAcao: "prazo_acao",
  responsavelId: "responsavel_id",
  valorGanho: "valor_ganho",
  ataAssinatura: "ata_assinatura",
  ataRenovacao: "ata_renovacao",
  ataVigencia: "ata_vigencia",
  observacoes: "observacoes",
};

/** Altera campos do cartão (próxima ação, prazo, responsável...). Só os campos enviados mudam. */
export async function atualizarCartao(entrada: z.input<typeof edicao>): Promise<ResultadoDoQuadro> {
  const dados = edicao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  if (!(await obterOrganizacao())) return { ok: false, erro: SEM_EMPRESA };

  const campos = Object.fromEntries(Object.entries(dados.data.campos).map(([chave, valor]) => [NOME_NO_BANCO[chave], valor ?? null]));
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_atualizar_cartao", { p_oportunidade: dados.data.id, p_campos: campos as Json });
  if (error) return { ok: false, erro: traduzir(error.message, "atualizar cartão") };
  refresh();
  return { ok: true };
}
