// Quem publicou cada licitação no PNCP, para as que vieram sem o link do portal da disputa.
// Roda depois da coleta (GitHub Actions) ou à mão:
//   pnpm publicadores                consulta o que estiver pendente, por até 8 minutos
//   pnpm publicadores --minutos 20   muda o tempo máximo (útil na primeira carga)
//   pnpm publicadores --max 50       consulta no máximo 50 licitações
// Usa a chave de serviço (SUPABASE_SERVICE_ROLE_KEY), como o coletor.

import { createClient } from "@supabase/supabase-js";

import type { Database } from "../src/lib/supabase/tipos";
import { problemaNaChave } from "./index";
import { criarClientePncp } from "./pncp";
import { lerPublicadores, type PublicadorPendente, type RepositorioDePublicadores } from "./publicador-leitura";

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

  const repositorio: RepositorioDePublicadores = {
    async pendentes(limite) {
      const { data, error } = await supabase.rpc("coletor_publicadores_pendentes", { p_limite: limite });
      if (error) throw new Error(`Falha ao listar as licitações sem quem publicou: ${error.message}`);
      return data as unknown as { restantes: number; compras: PublicadorPendente[] };
    },
    async gravar(compraId, nome) {
      const { error } = await supabase.rpc("coletor_gravar_publicador", { p_compra: compraId, p_nome: nome ?? "" });
      if (error) throw new Error(`Falha ao gravar quem publicou: ${error.message}`);
    },
  };

  const minutos = numero("minutos", process.env.PUBLICADORES_MINUTOS, 8);
  const resumo = await lerPublicadores(
    {
      repositorio,
      detalhe: (cnpj, ano, sequencial) => pncp.detalhe(cnpj, ano, sequencial),
      registrar: (m) => console.log(m),
    },
    { tempoMaximoMs: minutos * 60_000, maxCompras: numero("max", process.env.PUBLICADORES_MAXIMO, 3000) },
  );
  console.log(
    `publicadores: ${resumo.consultadas} licitações consultadas (${resumo.comNome} com o nome de quem publicou, ` +
      `${resumo.semNome} sem), ${resumo.erros} com erro, ${resumo.restantes} na fila` +
      (resumo.interrompida ? `; parou porque ${resumo.interrompida}` : ""),
  );
}

principal().catch((erro) => {
  console.error("Falha inesperada ao consultar quem publicou:", erro);
  process.exitCode = 1;
});
