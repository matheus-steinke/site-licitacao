// De onde veio cada ponto da nota, em frases, para a tela da oportunidade. Lê o que a triagem
// gravou em oportunidades.nota_detalhes (um JSON) sem confiar no formato: se algo não bate,
// a tela mostra só a nota.

import { z } from "zod";

import type { Faixa } from "./nota";

const numeros = z.array(z.number()).catch([]);
const textos = z.array(z.string()).catch([]);

const esquema = z.object({
  segmento_id: z.string(),
  nota: z.number(),
  faixa: z.enum(["alta", "revisar", "descartar"]),
  faixas: z.object({ alta: z.number(), revisar: z.number() }).optional().catch(undefined),
  soServico: z.boolean().catch(false),
  objeto: z.object({ fortes: textos, medios: textos, pontos: z.number() }),
  pdms: z
    .array(
      z.object({
        nome: z.string(),
        situacao: z.enum(["confirmado", "sem_descritivo", "sem_confirmacao", "excluido"]),
        pontos: z.number(),
        itens: z.object({ confirmado: numeros, sem_descritivo: numeros, sem_confirmacao: numeros, excluido: numeros }),
        termos: textos,
      }),
    )
    .catch([]),
  bonusDeVariedade: z.number().catch(0),
  pdmsQueContam: z.number().catch(0),
  edital: z.object({ lido: z.boolean(), termos: textos, pontos: z.number() }),
  exclusivos: z.object({ itens: z.number(), total: z.number(), pontos: z.number() }),
  exclusao: z.object({ excluidos: z.number(), confirmados: z.number(), pontos: z.number() }),
  // Nota gravada antes de existir o piso pela maioria dos itens não traz o campo.
  maioria: z.object({ itens: z.number(), total: z.number(), pontos: z.number() }).optional().catch(undefined),
  itensQueContam: numeros,
});

export type NotaGravada = z.infer<typeof esquema>;

/** A nota como a triagem gravou, ou null se não há (ou se o formato é de outra versão). */
export function lerNotaGravada(valor: unknown): NotaGravada | null {
  const lida = esquema.safeParse(valor);
  return lida.success ? lida.data : null;
}

export const ROTULO_DA_FAIXA: Record<Faixa, string> = { alta: "alta", revisar: "revisar", descartar: "baixa" };

/** 12 ou 12,5 (uma casa, vírgula). */
export function formatarNota(nota: number): string {
  return (Math.round(nota * 10) / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
}

export type LinhaDaNota = {
  /** Pontos que a linha soma (ou tira); null = linha só informativa. */
  pontos: number | null;
  texto: string;
  /** Complemento em letra menor (itens, termos). */
  detalhe?: string;
};

const MAXIMO_DE_ITENS_NA_FRASE = 8;

function itensEmFrase(lista: number[]): string {
  const ordenados = [...lista].sort((a, b) => a - b);
  const mostrados = ordenados.slice(0, MAXIMO_DE_ITENS_NA_FRASE).join(", ");
  const resto = ordenados.length - MAXIMO_DE_ITENS_NA_FRASE;
  const rotulo = ordenados.length === 1 ? "item" : "itens";
  return resto > 0 ? `${rotulo} ${mostrados} e mais ${resto}` : `${rotulo} ${mostrados}`;
}

const citados = (termos: string[]) => termos.map((termo) => `“${termo}”`).join(", ");

/** As linhas da explicação, na ordem das camadas: objeto, itens, edital e o que rebaixa. */
export function explicarNota(nota: NotaGravada): LinhaDaNota[] {
  const linhas: LinhaDaNota[] = [];
  if (nota.soServico) {
    return [{ pontos: null, texto: "Todos os itens são serviço (não é compra de material): a licitação não recebe nota." }];
  }

  // 1. Objeto.
  const doObjeto = [...nota.objeto.fortes, ...nota.objeto.medios];
  if (nota.objeto.pontos > 0) {
    linhas.push({ pontos: nota.objeto.pontos, texto: "O objeto da licitação fala do segmento", detalhe: `Cita ${citados(doObjeto)}.` });
  } else {
    linhas.push({ pontos: 0, texto: "O objeto da licitação não cita o segmento" });
  }

  // 2. Itens, por tipo de produto (nome-padrão).
  for (const pdm of nota.pdms) {
    const partes: string[] = [];
    const { confirmado, sem_descritivo: soNome, sem_confirmacao: semConfirmar, excluido } = pdm.itens;
    if (confirmado.length > 0) {
      partes.push(`${itensEmFrase(confirmado)}${pdm.termos.length > 0 && pdm.situacao === "confirmado" ? ` (pelo descritivo: ${citados(pdm.termos)})` : ""}`);
    }
    if (soNome.length > 0) partes.push(`${itensEmFrase(soNome)} só com o nome, sem descritivo${pdm.situacao === "sem_descritivo" ? " (vale metade: confira no edital)" : ""}`);
    if (semConfirmar.length > 0) partes.push(`${itensEmFrase(semConfirmar)} sem nada no descritivo que confirme o segmento`);
    if (excluido.length > 0) {
      partes.push(`${itensEmFrase(excluido)} de outra área${pdm.situacao === "excluido" && pdm.termos.length > 0 ? ` (${citados(pdm.termos)})` : ""}`);
    }
    linhas.push({ pontos: pdm.pontos, texto: `Itens de “${pdm.nome}”`, detalhe: `${partes.join("; ")}.` });
  }
  if (nota.pdms.length === 0) linhas.push({ pontos: 0, texto: "Nenhum item com nome de produto do segmento" });
  if (nota.bonusDeVariedade > 0) {
    linhas.push({ pontos: nota.bonusDeVariedade, texto: `Variedade: ${nota.pdmsQueContam} tipos de produto do segmento na mesma licitação` });
  }

  // 3. Texto do edital.
  if (!nota.edital.lido) {
    linhas.push({ pontos: null, texto: "Edital ainda não lido", detalhe: "A nota pode subir depois da leitura automática do edital." });
  } else if (nota.edital.pontos > 0) {
    linhas.push({ pontos: nota.edital.pontos, texto: "O texto do edital cita termos do segmento", detalhe: `${citados(nota.edital.termos)}.` });
  } else {
    linhas.push({ pontos: 0, texto: "A leitura automática não achou termos do segmento no texto do edital" });
  }

  // O que rebaixa.
  if (nota.exclusao.pontos < 0) {
    linhas.push({
      pontos: nota.exclusao.pontos,
      texto: "Há mais itens de outras áreas do que do segmento",
      detalhe: `${nota.exclusao.excluidos} de outra área (biliar, vascular…) contra ${nota.exclusao.confirmados} do segmento.`,
    });
  }
  if (nota.exclusivos.pontos < 0) {
    linhas.push({
      pontos: nota.exclusivos.pontos,
      texto: "A maior parte dos itens do segmento é exclusiva para ME/EPP",
      detalhe: `${nota.exclusivos.itens} de ${nota.exclusivos.total}. A nota cai, mas a licitação não sai da lista só por isso.`,
    });
  } else if (nota.exclusivos.itens > 0 && nota.exclusivos.itens * 2 > nota.exclusivos.total && nota.exclusivos.total > 0) {
    // Empresa ME/EPP (não rebaixa) ou licitação no piso de "revisar".
    linhas.push({ pontos: null, texto: `Exclusiva para ME/EPP em ${nota.exclusivos.itens} de ${nota.exclusivos.total} itens do segmento` });
  }
  // O que segura a licitação na lista.
  if (nota.maioria && nota.maioria.pontos > 0) {
    const { itens, total } = nota.maioria;
    linhas.push({
      pontos: nota.maioria.pontos,
      texto: total === 1 ? "O único item de material é do segmento" : `${itens} dos ${total} itens de material são do segmento`,
      detalhe: "Licitação pequena e voltada ao segmento: a nota sobe para o mínimo de “revisar”.",
    });
  }
  return linhas;
}
