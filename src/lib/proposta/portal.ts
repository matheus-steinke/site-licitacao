// O que a extensão avisou ter feito no portal, item a item (etapa 13.3, entrega 3).
// O site só sabe o que a extensão viu na hora em que a tela do portal estava aberta: os textos
// daqui dizem o fato e a hora, nunca "está no portal agora".

/** Como o último aviso de um item se compara com a proposta de hoje. */
export type SituacaoNoPortal = "confere" | "proposta_mudou" | "mudou_no_portal";

export type RegistroNoPortal = {
  situacao: SituacaoNoPortal;
  /** "gravado": a extensão digitou e salvou; "conferido": já estava igual; "mudou": deixou de estar igual. */
  como: "gravado" | "conferido" | "mudou";
  em: string;
  pessoa: string | null;
};

export type ResumoNoPortal = {
  /** Itens marcados para entrar na proposta. */
  entram: number;
  /** Destes, quantos a extensão gravou ou conferiu com o conteúdo que a proposta tem hoje. */
  conferem: number;
  /** A proposta mudou no site depois do aviso: falta levar de novo ao portal. */
  propostaMudou: number[];
  /** A extensão viu o que está salvo no portal diferente da proposta. */
  mudouNoPortal: number[];
  /** Entram na proposta e a extensão ainda não avisou nada. */
  semRegistro: number[];
  /** O aviso mais recente entre os itens que entram. */
  ultimo: { em: string; pessoa: string | null } | null;
};

const SITUACOES: readonly string[] = ["confere", "proposta_mudou", "mudou_no_portal"];
const SINAIS: readonly string[] = ["gravado", "conferido", "mudou"];

/** Lê uma linha da visão proposta_no_portal. null para item fora da proposta ou linha estranha. */
export function registroDaLinha(linha: {
  numero_item: number | null;
  situacao: string | null;
  como: string | null;
  criado_em: string | null;
  pessoa_nome: string | null;
}): [number, RegistroNoPortal] | null {
  if (linha.numero_item === null || !linha.criado_em) return null;
  if (!SITUACOES.includes(linha.situacao ?? "") || !SINAIS.includes(linha.como ?? "")) return null;
  return [
    linha.numero_item,
    { situacao: linha.situacao as SituacaoNoPortal, como: linha.como as RegistroNoPortal["como"], em: linha.criado_em, pessoa: linha.pessoa_nome },
  ];
}

/** Junta os avisos com os itens que entram na proposta. */
export function resumirNoPortal(itens: { numero: number; entra: boolean }[], registros: ReadonlyMap<number, RegistroNoPortal>): ResumoNoPortal {
  const resumo: ResumoNoPortal = { entram: 0, conferem: 0, propostaMudou: [], mudouNoPortal: [], semRegistro: [], ultimo: null };
  for (const item of [...itens].sort((a, b) => a.numero - b.numero)) {
    if (!item.entra) continue;
    resumo.entram += 1;
    const registro = registros.get(item.numero);
    if (!registro) {
      resumo.semRegistro.push(item.numero);
      continue;
    }
    if (registro.situacao === "confere") resumo.conferem += 1;
    else if (registro.situacao === "proposta_mudou") resumo.propostaMudou.push(item.numero);
    else resumo.mudouNoPortal.push(item.numero);
    if (!resumo.ultimo || registro.em > resumo.ultimo.em) resumo.ultimo = { em: registro.em, pessoa: registro.pessoa };
  }
  return resumo;
}

/** "3, 4 e 7"; listas longas são cortadas ("1, 2, 3, 4, 5, 6, 7, 8 e mais 12"). */
export function listarItens(numeros: number[], maximo = 8): string {
  if (numeros.length <= 1) return numeros.join("");
  if (numeros.length > maximo) return `${numeros.slice(0, maximo).join(", ")} e mais ${numeros.length - maximo}`;
  return `${numeros.slice(0, -1).join(", ")} e ${numeros[numeros.length - 1]}`;
}

/** O Compras.gov.br é o único portal em que a extensão trabalha. */
export function ehDoComprasGov(linkDoPortal: string | null): boolean {
  return /comprasnet-web|compras\.gov\.br|comprasnet\.gov\.br/i.test(linkDoPortal ?? "");
}
