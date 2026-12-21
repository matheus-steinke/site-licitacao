// Decide para que lado passar a página da lista de itens do portal (parte 13.3, entrega 2).
// Só contas: quem lê é lib/ler-tela.js e quem clica é lib/agir-na-tela.js.
//
// O portal mostra 10 itens por página, em ordem de número. A extensão não supõe em que página
// está cada item: anda uma página por vez, para o lado em que ainda falta item da proposta, e
// para quando não falta mais nada ou quando as páginas acabam.

/**
 * @param {number[]} faltam números dos itens da proposta que ainda não foram vistos em página nenhuma
 * @param {number[]} naPagina números dos itens que a página aberta mostra
 * @param {{ proxima: "ha" | "apagada" | "sem", anterior: "ha" | "apagada" | "sem" }} paginas
 * @returns {{ ir: "proxima" | "anterior" | null, naoAchados: number[], semBotao: boolean }}
 *   naoAchados: itens que já não há onde procurar (ficam fora das próximas contas).
 *   semBotao: faltou item para um lado em que a extensão não achou o botão de página (não dá
 *   para dizer que o item não existe: a pessoa passa a página à mão).
 */
export function paraOndeIr(faltam, naPagina, paginas) {
  // Sem item à vista não dá para saber onde se está: não anda.
  if (faltam.length === 0 || naPagina.length === 0) return { ir: null, naoAchados: [], semBotao: false };
  const menor = Math.min(...naPagina);
  const maior = Math.max(...naPagina);
  const depois = faltam.filter((numero) => numero > maior);
  const antes = faltam.filter((numero) => numero < menor);
  // Número que cairia nesta página e não está nela: o portal não tem esse item na lista.
  const noMeio = faltam.filter((numero) => numero >= menor && numero <= maior);
  if (depois.length > 0 && paginas.proxima === "ha") return { ir: "proxima", naoAchados: noMeio, semBotao: false };
  // Botão apagado: as páginas acabaram para aquele lado, e o item não apareceu.
  const acabouDepois = paginas.proxima === "apagada" ? depois : [];
  if (antes.length > 0 && paginas.anterior === "ha") return { ir: "anterior", naoAchados: [...noMeio, ...acabouDepois], semBotao: false };
  const acabouAntes = paginas.anterior === "apagada" ? antes : [];
  return {
    ir: null,
    naoAchados: [...acabouAntes, ...noMeio, ...acabouDepois],
    semBotao: (depois.length > 0 && paginas.proxima === "sem") || (antes.length > 0 && paginas.anterior === "sem"),
  };
}

/** O que identifica a página que está à vista: os números dos itens, em ordem. */
export function assinaturaDaPagina(tela) {
  return (tela?.cartoes ?? []).map((cartao) => cartao.numero).join(",");
}
