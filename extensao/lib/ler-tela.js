// Lê os cartões de item da tela "Cadastrar proposta" do Compras.gov.br (docs/COMPRASGOV-TELAS.md).
//
// Só LÊ: não clica, não digita, não rola a página e não chama o portal. O que é lido fica no
// navegador (o painel compara com a proposta do site); nada daqui é enviado ao Licita Saúde.
//
// Esta função é injetada na página pelo painel (chrome.scripting.executeScript), então precisa
// ser completa em si mesma: não pode usar nada de fora dela.
//
// Regra geral: na dúvida, não reconhece. Cartão sem número claro, ou com mais de um
// formulário, entra em "naoReconhecidos" e o painel avisa em vez de comparar errado.

/**
 * @typedef {{
 *   numero: number,
 *   situacao: "sem_proposta" | "com_proposta" | "desconhecida",
 *   meuValor: string | null,
 *   aberto: boolean,
 *   campos: { quantidade: string, valor: string, marca: string, modelo: string } | null,
 *   valorTotal?: string | null,
 * }} CartaoLido
 *
 * valorTotal é o "Valor total" que a tela calcula para o item aberto: serve para saber se a
 * tela entendeu a quantidade e o valor digitados.
 */

/**
 * @typedef {"ha" | "apagada" | "sem"} BotaoDePagina
 *   ha: o botão está na tela e dá para clicar; apagada: está, mas desligado (não há mais
 *   páginas para aquele lado); sem: não achei o botão.
 */

/**
 * @returns {{ cartoes: CartaoLido[], naoReconhecidos: number, botoes: number, sucesso: boolean, paginas: { proxima: BotaoDePagina, anterior: BotaoDePagina } }}
 * sucesso: o aviso "Operação realizada com sucesso" está à vista.
 * paginas: os botões "Próxima Página" e "Página Anterior" da lista de itens.
 */
export function lerTelaDeProposta() {
  const ABRIR = 'button[data-test="btn-expandir-proposta"]';
  const CAMPOS = {
    quantidade: 'input[data-test="input-quantidade-ofertada"]',
    valor: 'input[data-test="input-valor-proposta"]',
    marca: 'input[data-test="input-marca-fabricante"]',
    modelo: 'input[data-test="input-modelo-versao"]',
  };
  const texto = (no) => (no?.textContent ?? "").replace(/\s+/g, " ").trim();
  const quantos = (no, seletor) => no.querySelectorAll(seletor).length;

  /** O menor bloco em volta do botão que já mostra os dados do item fechado. */
  function blocoDoItem(botao) {
    let no = botao.parentElement;
    while (no && no !== document.body) {
      if (quantos(no, ABRIR) !== 1) return null;
      if (/Quantidade solicitada/i.test(texto(no))) return no;
      no = no.parentElement;
    }
    return null;
  }

  /** O número do item: o primeiro texto só com dígitos, seguido do nome ("7 FIO GUIA"). */
  function numeroDoItem(bloco) {
    for (const no of bloco.querySelectorAll("*")) {
      if (no.childElementCount > 0 || !no.nextElementSibling) continue;
      const lido = texto(no);
      if (/^[0-9]{1,5}$/.test(lido)) return Number(lido);
    }
    return null;
  }

  /** O maior bloco em volta do botão que ainda é só deste item (pega o formulário aberto). */
  function blocoInteiro(botao) {
    let no = botao.parentElement;
    while (no?.parentElement && no.parentElement !== document.body && quantos(no.parentElement, ABRIR) === 1) no = no.parentElement;
    return no;
  }

  const botoes = [...document.querySelectorAll(ABRIR)];
  /** @type {CartaoLido[]} */
  const lidos = [];
  let naoReconhecidos = 0;

  for (const botao of botoes) {
    const bloco = blocoDoItem(botao);
    const numero = bloco ? numeroDoItem(bloco) : null;
    if (!bloco || numero === null) {
      naoReconhecidos++;
      continue;
    }
    const inteiro = blocoInteiro(botao) ?? bloco;

    const situacoes = inteiro.querySelectorAll('span[data-test="situacao-item"]');
    const situacaoNaTela = situacoes.length === 1 ? texto(situacoes[0]) : "";
    const meuValor = /Meu valor \(unit[áa]rio\)\s*(?:R\$)?\s*([0-9.]+,[0-9]{2,4})/i.exec(texto(inteiro))?.[1] ?? null;
    /** @type {CartaoLido["situacao"]} */
    const situacao = /n[ãa]o cadastrada/i.test(situacaoNaTela) ? "sem_proposta" : meuValor ? "com_proposta" : "desconhecida";

    // Formulário aberto: só vale se houver exatamente um de cada campo dentro do bloco do item.
    const contagem = Object.values(CAMPOS).map((seletor) => quantos(inteiro, seletor));
    let campos = null;
    if (contagem.every((n) => n === 1)) {
      campos = {
        quantidade: inteiro.querySelector(CAMPOS.quantidade).value ?? "",
        valor: inteiro.querySelector(CAMPOS.valor).value ?? "",
        marca: inteiro.querySelector(CAMPOS.marca).value ?? "",
        modelo: inteiro.querySelector(CAMPOS.modelo).value ?? "",
      };
    } else if (contagem.some((n) => n > 0)) {
      // Campos pela metade ou repetidos: não dá para saber de quem são.
      naoReconhecidos++;
      continue;
    }

    const valorTotal = campos ? (/Valor total\s*(?:R\$)?\s*([0-9.]+,[0-9]{2,4})/i.exec(texto(inteiro))?.[1] ?? null) : null;
    lidos.push({ numero, situacao, meuValor, aberto: campos !== null, campos, valorTotal });
  }

  // Dois cartões com o mesmo número: nenhum dos dois é confiável.
  const vezes = new Map();
  for (const cartao of lidos) vezes.set(cartao.numero, (vezes.get(cartao.numero) ?? 0) + 1);
  const cartoes = lidos.filter((cartao) => vezes.get(cartao.numero) === 1).sort((a, b) => a.numero - b.numero);
  naoReconhecidos += lidos.length - cartoes.length;

  const sucesso = /Opera[çc][ãa]o realizada com sucesso/i.test(document.body?.textContent ?? "");

  /** @returns {BotaoDePagina} */
  function botaoDePagina(rotulo) {
    const achados = [...document.querySelectorAll("button[aria-label]")].filter((b) => (b.getAttribute("aria-label") ?? "").trim() === rotulo);
    if (achados.length === 0) return "sem";
    const apagado = (b) => b.disabled || b.getAttribute("aria-disabled") === "true" || b.classList.contains("disabled") || b.classList.contains("p-disabled");
    return achados.every(apagado) ? "apagada" : "ha";
  }
  const paginas = { proxima: botaoDePagina("Próxima Página"), anterior: botaoDePagina("Página Anterior") };
  return { cartoes, naoReconhecidos, botoes: botoes.length, sucesso, paginas };
}
