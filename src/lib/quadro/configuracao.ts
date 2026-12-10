// Regras de tela do editor do quadro (colunas e status). Sem banco e sem React: serve à tela
// e aos testes. As mesmas regras valem no banco, que é quem decide de fato.

import type { ResultadoDoStatus } from "./cartoes";

export const TIPOS_DE_PRAZO = [
  "dias",
  "dias_uteis",
  "uteis_antes_da_disputa",
  "uteis_apos_a_disputa",
  "ciclo_da_assinatura_da_ata",
  "ciclo_da_renovacao_da_ata",
] as const;
export type TipoDePrazo = (typeof TIPOS_DE_PRAZO)[number];

export const RESULTADOS: readonly ResultadoDoStatus[] = ["andamento", "ganha", "perdida", "sem_resultado"];

export const ROTULO_DO_RESULTADO: Record<ResultadoDoStatus, string> = {
  andamento: "Em andamento",
  ganha: "Ganha",
  perdida: "Perdida",
  sem_resultado: "Sem resultado",
};

export const EXPLICACAO_DO_RESULTADO: Record<ResultadoDoStatus, string> = {
  andamento: "A licitação segue em disputa ou em análise.",
  ganha: "Conta como licitação ganha no Dashboard. Só vale depois da data da disputa.",
  perdida: "Conta como licitação perdida no Dashboard. Só vale depois da data da disputa.",
  sem_resultado: "Não participou, foi cancelada ou era só consulta: fica fora dos números do Dashboard.",
};

export const ROTULO_DO_PRAZO: Record<TipoDePrazo, string> = {
  dias: "Dias corridos, a partir do dia em que entrar no status",
  dias_uteis: "Dias úteis, a partir do dia em que entrar no status",
  uteis_antes_da_disputa: "Dias úteis antes da disputa",
  uteis_apos_a_disputa: "Dias úteis depois da disputa",
  ciclo_da_assinatura_da_ata: "De tantos em tantos dias, a partir da assinatura da ata",
  ciclo_da_renovacao_da_ata: "De tantos em tantos dias, a partir da renovação da ata",
};

export type StatusConfigurado = {
  id: string;
  nome: string;
  resultado: ResultadoDoStatus;
  /** Onde a licitação entra ao ser aprovada. Um por empresa. */
  inicial: boolean;
  acaoPadrao: string | null;
  prazoTipo: TipoDePrazo | null;
  prazoDias: number | null;
  /** Quantas licitações estão neste status agora. */
  cartoes: number;
};
export type EtapaConfigurada = { id: string; nome: string; status: StatusConfigurado[] };

export function ehTipoDePrazo(valor: unknown): valor is TipoDePrazo {
  return typeof valor === "string" && (TIPOS_DE_PRAZO as readonly string[]).includes(valor);
}

const plural = (quantos: number, um: string, varios: string) => `${quantos} ${quantos === 1 ? um : varios}`;

/** "em 10 dias", "1 dia útil antes da disputa", "a cada 45 dias, da assinatura da ata". Null se não há prazo. */
export function descreverPrazoPadrao(tipo: TipoDePrazo | null, dias: number | null): string | null {
  if (!tipo || !dias) return null;
  switch (tipo) {
    case "dias":
      return `em ${plural(dias, "dia", "dias")}`;
    case "dias_uteis":
      return `em ${plural(dias, "dia útil", "dias úteis")}`;
    case "uteis_antes_da_disputa":
      return `${plural(dias, "dia útil", "dias úteis")} antes da disputa`;
    case "uteis_apos_a_disputa":
      return `${plural(dias, "dia útil", "dias úteis")} depois da disputa`;
    case "ciclo_da_assinatura_da_ata":
      return `a cada ${plural(dias, "dia", "dias")}, da assinatura da ata`;
    case "ciclo_da_renovacao_da_ata":
      return `a cada ${plural(dias, "dia", "dias")}, da renovação da ata`;
  }
}

/** "Subir proposta na plataforma, 1 dia útil antes da disputa". Null se o status não tem nem ação nem prazo. */
export function descreverPadrao(status: Pick<StatusConfigurado, "acaoPadrao" | "prazoTipo" | "prazoDias">): string | null {
  const prazo = descreverPrazoPadrao(status.prazoTipo, status.prazoDias);
  if (status.acaoPadrao && prazo) return `${status.acaoPadrao}, ${prazo}`;
  return status.acaoPadrao ?? (prazo ? `Prazo ${prazo}` : null);
}

/** A lista com o item uma posição acima (-1) ou abaixo (+1). Null se ele já está na ponta. */
export function trocarDeLugar<T>(lista: readonly T[], indice: number, passo: -1 | 1): T[] | null {
  const destino = indice + passo;
  if (indice < 0 || indice >= lista.length || destino < 0 || destino >= lista.length) return null;
  const nova = [...lista];
  [nova[indice], nova[destino]] = [nova[destino], nova[indice]];
  return nova;
}

/** Por que este status não pode ser apagado (ou null, se pode). */
export function motivoParaNaoApagarStatus(etapas: readonly EtapaConfigurada[], status: StatusConfigurado): string | null {
  if (status.inicial) {
    return "Este é o status inicial, onde a licitação aprovada entra. Marque outro status como inicial antes de apagar.";
  }
  if (status.resultado === "ganha" || status.resultado === "perdida") {
    const outros = etapas.flatMap((etapa) => etapa.status).filter((s) => s.id !== status.id && s.resultado === status.resultado);
    if (outros.length === 0) return `O quadro precisa de pelo menos um status de licitação ${status.resultado}.`;
  }
  return null;
}

/** Quantas licitações há nos status de uma coluna. */
export function cartoesDaEtapa(etapa: EtapaConfigurada): number {
  return etapa.status.reduce((soma, status) => soma + status.cartoes, 0);
}
