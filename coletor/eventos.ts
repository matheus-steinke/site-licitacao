// Eventos do PNCP das licitações que estão no quadro de alguma empresa: mudança de data e de
// situação, arquivos e resultado dos itens. Roda depois da coleta (GitHub Actions) ou à mão:
//   pnpm eventos                confere o que estiver na fila, por até 12 minutos
//   pnpm eventos --minutos 30   muda o tempo máximo (útil na primeira carga)
//   pnpm eventos --max 50       confere no máximo 50 licitações
// Usa a chave de serviço (SUPABASE_SERVICE_ROLE_KEY), como o coletor.

import { createClient } from "@supabase/supabase-js";

import type { Database, Json } from "../src/lib/supabase/tipos";
import { lerEventos, type CompraAcompanhada, type RepositorioDeEventos } from "./eventos-leitura";
import { problemaNaChave } from "./index";
import { criarClientePncp } from "./pncp";

function numero(nome: string, ambiente: string | undefined, padrao: number): number {
  const posicao = process.argv.indexOf(`--${nome}`);
  const valor = Number(posicao >= 0 ? process.argv[posicao + 1] : ambiente);
  return Number.isFinite(valor) && valor > 0 ? valor : padrao;
}

async function principal() {
  const url = (process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const chave = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").replace(/\s+/g, "");
  if (!url || !chave) {
    console.error("Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (veja o README, seção Coletor).");
    process.exitCode = 1;
    return;
  }
  const problema = problemaNaChave(chave);
  if (problema) {
    console.error(`SUPABASE_SERVICE_ROLE_KEY não parece uma chave de serviço do Supabase: ${problema}`);
    process.exitCode = 1;
    return;
  }
  const supabase = createClient<Database>(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
  const pncp = criarClientePncp({ pausaMs: 300 });

  const repositorio: RepositorioDeEventos = {
    async pendentes(limite) {
      const { data, error } = await supabase.rpc("coletor_eventos_pendentes", { p_limite: limite });
      if (error) throw new Error(`Falha ao listar as licitações acompanhadas: ${error.message}`);
      return data as unknown as { total: number; compras: CompraAcompanhada[] };
    },
    async gravar(compraId, dados) {
      const { data, error } = await supabase.rpc("coletor_eventos_gravar", { p_compra: compraId, p_dados: dados as unknown as Json });
      if (error) throw new Error(`Falha ao gravar os eventos: ${error.message}`);
      return data as unknown as { novos: number; alteracoes: number };
    },
  };

  const minutos = numero("minutos", process.env.EVENTOS_MINUTOS, 12);
  const resumo = await lerEventos(
    { repositorio, pncp, registrar: (m) => console.log(m) },
    { tempoMaximoMs: minutos * 60_000, maxCompras: numero("max", process.env.EVENTOS_MAXIMO, 1000) },
  );
  console.log(
    `eventos: ${resumo.conferidas} de ${resumo.acompanhadas} licitações acompanhadas conferidas, ` +
      `${resumo.comNovidade} com novidade (${resumo.eventos} eventos, ${resumo.alteracoes} mudanças de data ou situação), ` +
      `${resumo.erros} com erro` +
      (resumo.interrompida ? `; parou porque ${resumo.interrompida}` : ""),
  );
  // Os eventos novos viram alerta no sino das empresas que têm a licitação no quadro. Se falhar
  // aqui, os eventos continuam marcados como pendentes e a próxima rodada avisa.
  const { data: alertas, error: erroDosAlertas } = await supabase.rpc("coletor_eventos_alertar");
  if (erroDosAlertas) {
    console.error(`eventos: falha ao criar os alertas: ${erroDosAlertas.message}`);
    process.exitCode = 1;
  } else if (alertas) {
    console.log(`eventos: ${alertas} alerta(s) criado(s) para as empresas.`);
  }
  // Falha em tudo o que tentou = PNCP ou banco fora do ar: o passo termina em erro.
  if (resumo.erros > 0 && resumo.conferidas === 0) process.exitCode = 1;
}

principal().catch((erro) => {
  console.error("Falha inesperada ao ler os eventos do PNCP:", erro);
  process.exitCode = 1;
});
