// Declarações da tela de proposta do Compras.gov.br (etapa 13.2). O texto abaixo foi lido na
// tela do portal em 16/12/2026 (docs/COMPRASGOV-TELAS.md). A empresa autoriza um padrão em
// Configurações; a extensão só marca (parte 13.3, entrega 2) se o texto da tela for o desta versão.

/** Data em que o texto do termo foi lido no portal. Muda quando o portal mudar o texto. */
export const VERSAO_DO_TERMO = "2026-12-16";

export type GrupoDoTermo = { titulo: string; declaracoes: string[] };

/** Termo de Aceitação: as nove declarações que o portal exige para cadastrar a proposta. */
export const TERMO_DE_ACEITACAO: GrupoDoTermo[] = [
  {
    titulo: "Condições de participação",
    declaracoes: [
      "Manifesto ciência em relação ao inteiro teor do ato convocatório e dos seus anexos, concordo com suas condições, respondendo pela veracidade das informações prestadas, na forma da lei.",
      "Declaro que minha proposta econômica compreenderá a integralidade dos custos para atendimento dos direitos trabalhistas assegurados na Constituição Federal de 1988, nas leis trabalhistas, nas normas infralegais, nas convenções coletivas de trabalho e nos termos de ajustamento de conduta vigentes na data da sua entrega em definitivo.",
    ],
  },
  {
    titulo: "Declarações para fins de habilitação",
    declaracoes: [
      "Atendo aos requisitos de habilitação previstos em lei e no instrumento convocatório.",
      "Inexiste impedimento à minha habilitação e comunicarei a superveniência de ocorrência impeditiva ao órgão ou entidade contratante.",
      "Cumpro as exigências de reserva de cargos para pessoa com deficiência e para reabilitado da Previdência Social, previstas em lei e em outras normas específicas, quando cabíveis.",
      "Manifesto ciência em relação a todas as informações e condições locais para o cumprimento das obrigações objeto da licitação.",
      "Cumpro o disposto no inciso XXXIII do art. 7º da Constituição Federal de 1988, que proíbe o trabalho noturno, perigoso ou insalubre a menores de dezoito e de qualquer trabalho a menores de dezesseis anos, salvo na condição de aprendiz, a partir de quatorze anos.",
    ],
  },
  {
    titulo: "Declarações de cumprimento à legislação trabalhista",
    declaracoes: [
      "Observo os incisos III e IV do art. 1º e cumpro o disposto no inciso III do art. 5º, todos da Constituição Federal de 1988, que veda o tratamento desumano ou degradante.",
      "Cumpro a reserva de cargos prevista em lei para aprendiz, bem como as reservas de cargos previstas em outras normas específicas, quando cabíveis.",
    ],
  },
];

export type DeclaracaoDeDesempate = { campo: "equidade" | "integridade"; titulo: string; resumo: string };

/**
 * Declarações só para desempate (art. 60 da Lei 14.133/2021). O texto completo está na tela do
 * portal; aqui vai o assunto de cada uma, como foi lido.
 */
export const DECLARACOES_DE_DESEMPATE: DeclaracaoDeDesempate[] = [
  {
    campo: "equidade",
    titulo: "Equidade entre mulheres e homens",
    resumo:
      "Declaro que desenvolvo ações de equidade entre mulheres e homens no ambiente de trabalho (inciso III do art. 60 da Lei 14.133/2021 e Decreto nº 11.430/2023).",
  },
  {
    campo: "integridade",
    titulo: "Programa de integridade",
    resumo: "Declaro que desenvolvo programa de integridade (inciso IV do art. 60 da Lei 14.133/2021 e Decreto nº 12.304/2024).",
  },
];

/** Resposta de uma declaração de desempate: Sim, Não, ou a extensão não marca. */
export type RespostaDeDesempate = "sim" | "nao" | "nao_marcar";

export function lerRespostaDeDesempate(valor: unknown): RespostaDeDesempate | null {
  return valor === "sim" || valor === "nao" || valor === "nao_marcar" ? valor : null;
}

export function respostaParaBanco(resposta: RespostaDeDesempate): boolean | null {
  return resposta === "sim" ? true : resposta === "nao" ? false : null;
}

export function respostaDoBanco(valor: boolean | null | undefined): RespostaDeDesempate {
  return valor === true ? "sim" : valor === false ? "nao" : "nao_marcar";
}

export const ROTULO_DA_RESPOSTA: Record<RespostaDeDesempate, string> = {
  sim: "Sim",
  nao: "Não",
  nao_marcar: "A extensão não marca (eu marco no portal)",
};

/** Limite dos campos Marca/Fabricante e Modelo/Versão na tela de proposta do Compras.gov.br. */
export const LIMITE_DE_TEXTO_NO_PORTAL = 50;
