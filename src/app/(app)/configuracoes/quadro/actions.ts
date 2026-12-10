"use server";

import { refresh } from "next/cache";
import { z } from "zod";

import { obterOrganizacao } from "@/lib/organizacao";
import { TIPOS_DE_PRAZO } from "@/lib/quadro/configuracao";
import { criarClienteServidor } from "@/lib/supabase/server";

const SEM_EMPRESA = "Sua sessão expirou ou você não faz parte de uma empresa. Recarregue a página.";
const SEM_PERMISSAO = "Só o responsável pela empresa pode alterar o quadro.";
const FALHA = "Não foi possível salvar. Tente de novo em instantes.";
const INVALIDO = "Dados inválidos. Recarregue a página e tente de novo.";

export type ResultadoDoEditor = { ok: true } | { ok: false; erro: string };

/**
 * As funções do banco recusam com mensagens escritas para o usuário (códigos P0001 e P0002).
 * Qualquer outro erro vira um aviso genérico e vai para o log.
 */
function traduzir(erro: { code?: string; message: string }, contexto: string): string {
  if (erro.code === "P0001" || erro.code === "P0002") return erro.message;
  if (erro.code === "42501") return SEM_PERMISSAO;
  console.error(`[quadro/editor] ${contexto}:`, erro.code, erro.message);
  return FALHA;
}

/** A empresa de quem está logado, se for o responsável por ela. */
async function empresaDoResponsavel(): Promise<{ orgId: string } | { erro: string }> {
  const atual = await obterOrganizacao();
  if (!atual) return { erro: SEM_EMPRESA };
  if (!atual.ehDono) return { erro: SEM_PERMISSAO };
  return { orgId: atual.org.id };
}

const etapa = z.object({ id: z.uuid().nullable(), nome: z.string().trim().min(1).max(40) });

/** Cria (id nulo) ou renomeia uma coluna. */
export async function salvarEtapa(entrada: z.input<typeof etapa>): Promise<ResultadoDoEditor> {
  const dados = etapa.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: "O nome da coluna precisa ter de 1 a 40 letras." };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_salvar_etapa", { p_org: empresa.orgId, p_id: dados.data.id, p_nome: dados.data.nome });
  if (error) return { ok: false, erro: traduzir(error, "salvar coluna") };
  refresh();
  return { ok: true };
}

const ordemDasEtapas = z.object({ ids: z.array(z.uuid()).min(1).max(20) });

/** Grava a ordem das colunas: a lista traz todas, na ordem nova. */
export async function ordenarEtapas(entrada: z.input<typeof ordemDasEtapas>): Promise<ResultadoDoEditor> {
  const dados = ordemDasEtapas.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_ordenar_etapas", { p_org: empresa.orgId, p_ids: dados.data.ids });
  if (error) return { ok: false, erro: traduzir(error, "ordenar colunas") };
  refresh();
  return { ok: true };
}

const exclusao = z.object({ id: z.uuid(), destino: z.uuid().nullable() });

/** Apaga uma coluna. Se ela tem status, eles vão para a coluna de destino. */
export async function excluirEtapa(entrada: z.input<typeof exclusao>): Promise<ResultadoDoEditor> {
  const dados = exclusao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_excluir_etapa", { p_etapa: dados.data.id, p_destino: dados.data.destino ?? undefined });
  if (error) return { ok: false, erro: traduzir(error, "apagar coluna") };
  refresh();
  return { ok: true };
}

const status = z.object({
  id: z.uuid().nullable(),
  etapaId: z.uuid(),
  nome: z.string().trim().min(1).max(60),
  resultado: z.enum(["andamento", "ganha", "perdida", "sem_resultado"]),
  inicial: z.boolean(),
  acaoPadrao: z.string().trim().max(200).nullable(),
  prazoTipo: z.enum(TIPOS_DE_PRAZO).nullable(),
  prazoDias: z.number().int().min(1).max(365).nullable(),
});

/** Cria (id nulo) ou altera um status: nome, coluna, resultado, inicial, ação e prazo padrão. */
export async function salvarStatus(entrada: z.input<typeof status>): Promise<ResultadoDoEditor> {
  const dados = status.safeParse(entrada);
  if (!dados.success) {
    const campo = dados.error.issues[0]?.path[0];
    if (campo === "nome") return { ok: false, erro: "O nome do status precisa ter de 1 a 60 letras." };
    if (campo === "acaoPadrao") return { ok: false, erro: "A próxima ação padrão aceita até 200 letras." };
    if (campo === "prazoDias") return { ok: false, erro: "Informe o prazo padrão em dias, de 1 a 365." };
    return { ok: false, erro: INVALIDO };
  }
  const s = dados.data;
  if (s.prazoTipo && !s.prazoDias) return { ok: false, erro: "Informe o prazo padrão em dias, de 1 a 365." };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_salvar_status", {
    p_org: empresa.orgId,
    p_id: s.id,
    p_etapa: s.etapaId,
    p_nome: s.nome,
    p_resultado: s.resultado,
    p_inicial: s.inicial,
    p_acao_padrao: s.acaoPadrao || null,
    p_prazo_tipo: s.prazoTipo,
    p_prazo_dias: s.prazoTipo ? s.prazoDias : null,
  });
  if (error) return { ok: false, erro: traduzir(error, "salvar status") };
  refresh();
  return { ok: true };
}

const ordemDosStatus = z.object({ etapaId: z.uuid(), ids: z.array(z.uuid()).min(1).max(100) });

/** Grava a ordem dos status de uma coluna: a lista traz todos os dela, na ordem nova. */
export async function ordenarStatus(entrada: z.input<typeof ordemDosStatus>): Promise<ResultadoDoEditor> {
  const dados = ordemDosStatus.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_ordenar_status", { p_etapa: dados.data.etapaId, p_ids: dados.data.ids });
  if (error) return { ok: false, erro: traduzir(error, "ordenar status") };
  refresh();
  return { ok: true };
}

/** Apaga um status. Se há licitações nele, elas vão para o status de destino. */
export async function excluirStatus(entrada: z.input<typeof exclusao>): Promise<ResultadoDoEditor> {
  const dados = exclusao.safeParse(entrada);
  if (!dados.success) return { ok: false, erro: INVALIDO };
  const empresa = await empresaDoResponsavel();
  if ("erro" in empresa) return { ok: false, erro: empresa.erro };

  const supabase = await criarClienteServidor();
  const { error } = await supabase.rpc("quadro_excluir_status", { p_status: dados.data.id, p_destino: dados.data.destino ?? undefined });
  if (error) return { ok: false, erro: traduzir(error, "apagar status") };
  refresh();
  return { ok: true };
}
