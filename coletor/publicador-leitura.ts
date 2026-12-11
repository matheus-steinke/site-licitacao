// Descobre quem publicou no PNCP cada licitação que veio sem o link do portal da disputa.
// A busca do PNCP não traz esse nome ("usuarioNome"): ele só aparece na consulta de detalhe.
// O site usa o nome para mostrar "Publicada por X" ou a plataforma deduzida (src/lib/plataforma.ts).

import { ErroPncp } from "./pncp";

export type PublicadorPendente = { compra_id: string; orgao_cnpj: string; ano: number; sequencial: number };

export type RepositorioDePublicadores = {
  /** Licitações sem link e ainda não consultadas, as mais importantes primeiro. */
  pendentes(limite: number): Promise<{ restantes: number; compras: PublicadorPendente[] }>;
  /** Nome nulo = consultada, e o PNCP não informa quem publicou. */
  gravar(compraId: string, nome: string | null): Promise<void>;
};

export type DependenciasDosPublicadores = {
  repositorio: RepositorioDePublicadores;
  /** Consulta de detalhe do PNCP. */
  detalhe: (cnpj: string, ano: number, sequencial: number) => Promise<{ usuarioNome?: string | null } | undefined>;
  registrar?: (mensagem: string) => void;
  agora?: () => number;
};

export type OpcoesDosPublicadores = {
  tempoMaximoMs: number;
  /** Máximo de licitações consultadas nesta execução. */
  maxCompras: number;
  /** Consultas simultâneas ao PNCP. */
  paralelas?: number;
  /** Quantas licitações pedir à fila de cada vez. */
  lote?: number;
};

export type ResumoDosPublicadores = {
  consultadas: number;
  comNome: number;
  semNome: number;
  erros: number;
  restantes: number;
  interrompida?: string;
};

/** Depois de tantas falhas seguidas, a consulta do PNCP está fora do ar ou recusando: para. */
const FALHAS_SEGUIDAS = 3;

export async function lerPublicadores(
  deps: DependenciasDosPublicadores,
  opcoes: OpcoesDosPublicadores,
): Promise<ResumoDosPublicadores> {
  const agora = deps.agora ?? Date.now;
  const inicio = agora();
  const paralelas = Math.max(1, opcoes.paralelas ?? 2);
  const lote = Math.max(1, opcoes.lote ?? 200);
  const resumo: ResumoDosPublicadores = { consultadas: 0, comNome: 0, semNome: 0, erros: 0, restantes: 0 };
  // O que falhou continua na fila do banco; aqui evita insistir na mesma execução.
  const falhadas = new Set<string>();
  let falhasSeguidas = 0;

  const parar = (): string | undefined => {
    if (resumo.interrompida) return resumo.interrompida;
    if (falhasSeguidas >= FALHAS_SEGUIDAS) return "o PNCP falhou várias vezes seguidas";
    if (resumo.consultadas + resumo.erros >= opcoes.maxCompras) return "chegou ao máximo desta execução";
    if (agora() - inicio >= opcoes.tempoMaximoMs) return "o tempo acabou";
    return undefined;
  };

  for (;;) {
    const fila = await deps.repositorio.pendentes(lote);
    resumo.restantes = fila.restantes;
    const compras = fila.compras.filter((c) => !falhadas.has(c.compra_id));
    if (compras.length === 0) break;

    let proxima = 0;
    const trabalhar = async () => {
      for (;;) {
        if (parar()) return;
        const compra = compras[proxima++];
        if (!compra) return;
        try {
          let nome: string | null = null;
          try {
            const detalhe = await deps.detalhe(compra.orgao_cnpj, compra.ano, compra.sequencial);
            nome = detalhe?.usuarioNome?.replace(/\s+/g, " ").trim() || null;
          } catch (erro) {
            // 404 ou 410: o PNCP não conhece mais a licitação (ou ela foi excluída). Fica como
            // consultada, sem nome.
            if (!(erro instanceof ErroPncp && (erro.status === 404 || erro.status === 410))) throw erro;
          }
          await deps.repositorio.gravar(compra.compra_id, nome);
          resumo.consultadas++;
          if (nome) resumo.comNome++;
          else resumo.semNome++;
          falhasSeguidas = 0;
        } catch (erro) {
          resumo.erros++;
          falhasSeguidas++;
          falhadas.add(compra.compra_id);
          deps.registrar?.(
            `publicadores: falha em ${compra.orgao_cnpj}/${compra.ano}/${compra.sequencial}: ${erro instanceof Error ? erro.message : String(erro)}`,
          );
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(paralelas, compras.length) }, trabalhar));

    const motivo = parar();
    if (motivo) {
      resumo.interrompida = motivo;
      break;
    }
  }

  // Conta de novo o que ficou na fila, já sem o que foi gravado agora.
  if (resumo.consultadas > 0 || resumo.erros > 0) {
    try {
      resumo.restantes = (await deps.repositorio.pendentes(1)).restantes;
    } catch {
      // O resumo fica com a última contagem conhecida.
    }
  }
  return resumo;
}
