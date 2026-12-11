"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { ehAdminPlataforma } from "@/lib/auth";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoDoAdmin = { ok: true } | { ok: false; erro: string };

const SEM_PERMISSAO = "Só o admin da plataforma pode fazer isso.";
const FALHA = "Não foi possível salvar. Tente de novo em instantes.";

/** Liga ou desliga o robô do monitoramento (a chave geral). O banco confere de novo quem é admin. */
export async function ligarMonitoramento(ligado: boolean): Promise<ResultadoDoAdmin> {
  if (typeof ligado !== "boolean") return { ok: false, erro: FALHA };
  if (!(await ehAdminPlataforma())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_monitoramento_ligar", { p_ligado: ligado });
  if (error) {
    console.error("[admin] ligar monitoramento:", error.message);
    return { ok: false, erro: FALHA };
  }
  refresh();
  return { ok: true };
}

const entradaDoLimite = z.object({ orgId: z.uuid(), limite: z.number().int().min(0).max(100000) });

/** Muda o limite de licitações monitoradas por mês de uma empresa. */
export async function mudarLimiteDeMonitoramento(entrada: z.input<typeof entradaDoLimite>): Promise<ResultadoDoAdmin> {
  const dados = entradaDoLimite.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "O limite precisa ser um número inteiro de 0 a 100000." };
  if (!(await ehAdminPlataforma())) return { ok: false, erro: SEM_PERMISSAO };
  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("admin_monitoramento_limite", { p_org: dados.data.orgId, p_limite: dados.data.limite });
  if (error) {
    console.error("[admin] limite de monitoramento:", error.message);
    return { ok: false, erro: FALHA };
  }
  refresh();
  return { ok: true };
}
