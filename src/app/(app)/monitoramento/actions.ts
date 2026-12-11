"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { obterOrganizacao } from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoDoMonitoramento = { ok: true } | { ok: false; erro: string };

const entradaDoModo = z.object({ id: z.uuid(), modo: z.enum(["automatico", "ligado", "desligado"]) });

/** Liga, desliga ou devolve ao automático o monitoramento do chat de um cartão. */
export async function definirMonitoramento(entrada: z.input<typeof entradaDoModo>): Promise<ResultadoDoMonitoramento> {
  const dados = entradaDoModo.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "Dados inválidos. Recarregue a página e tente de novo." };
  if (!(await obterOrganizacao())) {
    return { ok: false, erro: "Sua sessão expirou ou você não faz parte de uma empresa. Recarregue a página." };
  }

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("monitoramento_definir", { p_oportunidade: dados.data.id, p_modo: dados.data.modo });
  if (error) {
    // As mensagens da função do banco já são para o usuário; o resto vira um aviso genérico.
    if (/não é do Compras\.gov|Só licitações aprovadas|não encontrada/i.test(error.message)) return { ok: false, erro: error.message };
    console.error("[monitoramento] definir:", error.message);
    return { ok: false, erro: "Não foi possível salvar. Tente de novo em instantes." };
  }
  refresh();
  return { ok: true };
}
