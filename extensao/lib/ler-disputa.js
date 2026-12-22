// Lê a sala de disputa do fornecedor no Compras.gov.br (docs/COMPRASGOV-TELAS.md, "Sala do
// fornecedor em disputa").
//
// Só LÊ: não clica, não digita, não troca de aba, não rola a página e não chama o portal.
// O que é lido fica no navegador: nada daqui é enviado ao Licita Saúde.
//
// Esta função é injetada na página pelo painel (chrome.scripting.executeScript), então precisa
// ser completa em si mesma: não pode usar nada de fora dela.
//
// Regra geral: na dúvida, não reconhece. Cartão sem número claro (por exemplo, um grupo de
// itens) entra em "naoReconhecidos", e valor que aparece mais de uma vez no cartão fica vazio.

/**
 * @typedef {{
 *   numero: number,
 *   situacao: string | null,
 *   tempo: string | null,
 *   melhor: string | null,
 *   meu: string | null,
 *   unitario: boolean,
 *   posicao: "ganhando" | "perdendo" | null,
 *   campoDeLance: boolean,
 * }} ItemDaSala
 *
 * situacao: o texto que a tela mostra ("Etapa aberta", "Etapa fechada"...); nas abas
 *   "Aguardando disputa" e "Encerrados" a tela não mostra texto, e vem null.
 * melhor, meu: o texto do valor como está na tela ("R$ 1.234,5000").
 * unitario: o rótulo do melhor valor diz "(unitário)".
 * posicao: o polegar da tela; null quando a tela não mostra (na etapa fechada, por exemplo).
 */

/**
 * @returns {{
 *   sala: boolean,
 *   aba: "aguardando" | "em_disputa" | "encerrados" | null,
 *   conectado: boolean | null,
 *   escondida: boolean,
 *   itens: ItemDaSala[],
 *   naoReconhecidos: number,
 * }}
 * sala: achei a sala de disputa nesta página.
 * aba: a aba que está à vista; só os itens dela são lidos (as outras continuam na página,
 *   escondidas).
 * conectado: o indicador de conexão do portal; null quando não achei o indicador.
 * escondida: a aba do navegador está em segundo plano (o relógio da tela pode atrasar).
 */
export function lerSalaDeDisputa() {
  const texto = (no) => (no?.textContent ?? "").replace(/\s+/g, " ").trim();
  const escondida = document.visibilityState === "hidden";
  const vazio = { sala: false, aba: null, conectado: null, escondida, itens: [], naoReconhecidos: 0 };

  const raiz = document.querySelector("app-disputa-fornecedor");
  if (!raiz) return vazio;

  // A aba à vista, pelo começo do texto (os ids são gerados).
  const marcadas = [...raiz.querySelectorAll('p-tab[role="tab"], [role="tab"]')].filter((aba) => aba.getAttribute("aria-selected") === "true");
  /** @type {"aguardando" | "em_disputa" | "encerrados" | null} */
  let aba = null;
  if (marcadas.length === 1) {
    const rotulo = texto(marcadas[0]);
    if (/^Aguardando disputa/i.test(rotulo)) aba = "aguardando";
    else if (/^Em disputa/i.test(rotulo)) aba = "em_disputa";
    else if (/^Encerrad/i.test(rotulo)) aba = "encerrados";
  }

  // Os três painéis ficam na página ao mesmo tempo: só vale o que está à vista.
  const paineis = [...raiz.querySelectorAll("p-tabpanel")];
  const ativos = paineis.filter((painel) => painel.classList.contains("p-tabpanel-active") && !painel.hidden);
  let onde = null;
  if (paineis.length === 0) onde = raiz;
  else if (ativos.length === 1) onde = ativos[0];

  let conectado = null;
  const sinais = document.querySelectorAll("app-situacao-conexao-sistema img");
  if (sinais.length === 1) conectado = /separator-verde\.svg(\?.*)?$/i.test(sinais[0].getAttribute("src") ?? "");

  // Sem saber qual painel está à vista (ou qual é a aba), não leio item nenhum.
  if (!onde || !aba) return { sala: true, aba, conectado, escondida, itens: [], naoReconhecidos: 0 };

  const um = (cartao, seletor) => {
    const achados = cartao.querySelectorAll(seletor);
    return achados.length === 1 ? achados[0] : null;
  };
  const valor = (no) => {
    const lido = texto(no);
    return /[0-9]/.test(lido) ? lido : null;
  };

  /** @type {ItemDaSala[]} */
  const lidos = [];
  let naoReconhecidos = 0;
  for (const cartao of onde.querySelectorAll("div.cp-itens-disputa")) {
    // Cartão dentro de outro cartão (grupo de itens): não sei ler.
    if (cartao.querySelector("div.cp-itens-disputa") || cartao.parentElement?.closest("div.cp-itens-disputa")) {
      naoReconhecidos++;
      continue;
    }
    const identificacao = um(cartao, "app-identificacao-item");
    const numeroLido = identificacao ? texto(identificacao.querySelector("span")) : "";
    if (!/^[0-9]{1,5}$/.test(numeroLido)) {
      naoReconhecidos++;
      continue;
    }
    const situacaoNaTela = um(cartao, '[data-test="situacao-item"]');
    const relogio = um(cartao, '[data-test="tempo-restante"]');
    const tempo = relogio ? texto(relogio) : "";
    const ganhando = cartao.querySelectorAll('i.fa-thumbs-up[title="Ganhando"]').length;
    const perdendo = cartao.querySelectorAll('i.fa-thumbs-down[title="Perdendo"]').length;
    lidos.push({
      numero: Number(numeroLido),
      situacao: situacaoNaTela ? texto(situacaoNaTela) || null : null,
      tempo: /^[0-9]{1,3}:[0-9]{2}(:[0-9]{2})?$/.test(tempo) ? tempo : null,
      melhor: valor(um(cartao, '[data-test="valor-geral"]')),
      meu: valor(um(cartao, '[data-test="valor-fornec"]')),
      unitario: /Melhor valor[^()]{0,40}\(unit[áa]rio\)/i.test(texto(cartao)),
      posicao: ganhando === 1 && perdendo === 0 ? "ganhando" : perdendo === 1 && ganhando === 0 ? "perdendo" : null,
      campoDeLance: cartao.querySelectorAll('input[data-test="lance"]').length === 1,
    });
  }

  // Dois cartões com o mesmo número: nenhum dos dois é confiável.
  const vezes = new Map();
  for (const item of lidos) vezes.set(item.numero, (vezes.get(item.numero) ?? 0) + 1);
  const itens = lidos.filter((item) => vezes.get(item.numero) === 1).sort((a, b) => a.numero - b.numero);
  naoReconhecidos += lidos.length - itens.length;

  return { sala: true, aba, conectado, escondida, itens, naoReconhecidos };
}
