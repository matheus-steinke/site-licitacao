// Normalização e comparação de texto usadas pela nota do segmento.
// Diferente de src/lib/texto (palavras inteiras, no singular): aqui os termos da configuração
// são começos de palavra ("urolog" vale para urologia, urológico, urológica).

/**
 * Minúsculas, sem acento, espaços simples, e "p," -> "p/" ("Sistema p, correção" é como o
 * PNCP escreve "p/ correção"). A pontuação fica: "0,014" e "p/ litotripsia" são termos.
 */
export function normalizarParaNota(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/µ/g, "u")
    .replace(/\b([pc]),(?=\s|$)/g, "$1/")
    .replace(/[\s ]+/g, " ")
    .trim();
}

const letraOuNumero = (c: string | undefined) => c !== undefined && /[a-z0-9]/.test(c);

/**
 * true se o termo aparece no texto começando uma palavra. Os dois já normalizados.
 * "renal" casa com "cálculo renal" e não com "adrenal"; "urolog" casa com "urologia".
 */
export function contemInicioDePalavra(texto: string, termo: string): boolean {
  if (!termo) return false;
  let de = 0;
  for (;;) {
    const posicao = texto.indexOf(termo, de);
    if (posicao < 0) return false;
    // Termo que começa com letra ou número precisa começar a palavra.
    if (!letraOuNumero(termo[0]) || !letraOuNumero(texto[posicao - 1])) return true;
    de = posicao + 1;
  }
}

/** Os termos da lista que aparecem no texto (os dois normalizados), na ordem da lista. */
export function termosPresentes(texto: string, termos: string[]): string[] {
  return termos.filter((termo) => contemInicioDePalavra(texto, termo));
}

/** "LOTE 1 - ", "GRUPO 2: ", "ITEM 03 - ", "(L3) " no começo da descrição de um item. */
const PREFIXO_DE_LOTE = /^(?:\((?:l|g|lote|grupo)\s*\d+\)|(?:lote|grupo|item)\s*\d+)\s*[-:.)]*\s*/;

/** A descrição do item sem o prefixo de lote, para o nome-padrão ficar no começo. */
export function semPrefixoDeLote(descricao: string): string {
  return descricao.replace(PREFIXO_DE_LOTE, "");
}

/**
 * Um trecho do texto (já normalizado) em volta da primeira ocorrência de cada termo. Serve
 * para guardar só o que interessa de um edital: procurar os mesmos termos nos trechos dá o
 * mesmo resultado que procurar no texto inteiro.
 */
export function trechosEmVolta(texto: string, termos: string[], margem = 60): string[] {
  const trechos: string[] = [];
  for (const termo of termos) {
    let de = 0;
    for (;;) {
      const posicao = texto.indexOf(termo, de);
      if (posicao < 0) break;
      if (!letraOuNumero(termo[0]) || !letraOuNumero(texto[posicao - 1])) {
        // Não começa no meio de uma palavra: o pedaço cortado passaria por início de palavra.
        let inicio = Math.max(0, posicao - margem);
        while (inicio > 0 && inicio < posicao && letraOuNumero(texto[inicio - 1])) inicio++;
        trechos.push(texto.slice(inicio, posicao + termo.length + margem));
        break;
      }
      de = posicao + 1;
    }
  }
  return trechos;
}
