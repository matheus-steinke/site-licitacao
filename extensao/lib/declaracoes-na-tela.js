// Lê e marca o Termo de Aceitação e as declarações de desempate da tela "Cadastrar proposta"
// do Compras.gov.br (parte 13.3, entrega 2; mapa em docs/COMPRASGOV-TELAS.md).
//
// A decisão do que marcar não é daqui: quem decide é o painel (lib/declaracoes.js), pelo
// padrão que o responsável pela empresa autorizou em Configurações. Esta peça só:
//   - lê o estado do termo, do diálogo do termo e dos dois pares Sim/Não;
//   - abre o diálogo, marca as caixas e confirma, SE o texto do diálogo for o que foi pedido;
//   - marca Sim ou Não numa declaração de desempate que ainda está sem resposta.
//
// O que ela nunca faz: trocar uma resposta que já está marcada, confirmar um termo cujo texto
// não seja exatamente o esperado, clicar pelo `value` do rádio (no portal ele é invertido: usa
// só o `data-test`), mexer em item, lance ou qualquer outro botão.
//
// É injetada na página pelo painel (chrome.scripting.executeScript), então precisa ser
// completa em si mesma. Regra geral, a mesma das outras peças: na dúvida, não age.

/**
 * @typedef {"equidade" | "integridade"} Desempate
 * @typedef {{
 *   acao: "ler" | "abrir_termo" | "marcar_termo" | "marcar_todas" | "confirmar_termo" | "fechar_termo" | "abrir_desempate" | "desempate",
 *   termo: { titulos: string[], declaracoes: string[] },
 *   frases: Record<Desempate, string>,
 *   qual?: Desempate,
 *   resposta?: "sim" | "nao",
 * }} PedidoDeDeclaracoes
 *
 * @typedef {{
 *   resposta: "sim" | "nao" | "nenhuma" | "nao_lido",
 *   travado: boolean,
 *   textoConfere: boolean,
 *   aVista: boolean,
 * }} DesempateLido
 *
 * @typedef {{
 *   termo: { aceito: boolean | null, temLink: boolean },
 *   aviso: boolean,
 *   dialogo: null | {
 *     reconhecido: boolean,
 *     caixas: number, marcadas: number, travadas: number,
 *     confere: boolean, faltam: number, sobra: string,
 *     temConfirmar: boolean, confirmarApagado: boolean, temFechar: boolean, temMarcarTodas: boolean,
 *   },
 *   desempate: Record<Desempate, DesempateLido>,
 * }} DeclaracoesLidas
 *
 * termo.aceito nulo: não achei a caixa do termo na tela.
 * aviso: a tela mostra "É necessário o aceite do termo..." (o portal não libera os itens).
 * dialogo.sobra: trecho do diálogo que não é do texto esperado (fica só no navegador).
 */

/**
 * @param {PedidoDeDeclaracoes} pedido
 * @returns {{ ok: boolean, motivo?: string, feito?: string, lido: DeclaracoesLidas }}
 */
export function declaracoesNaTela(pedido) {
  const ITEM = 'button[data-test="btn-expandir-proposta"]';
  const CONFIRMAR = '[data-test="btn-aceitar-declaracoes"]';
  const RADIOS = {
    equidade: { sim: '[data-test="btn-declarar-sim-equidade-genero"]', nao: '[data-test="btn-declarar-nao-equidade-genero"]' },
    integridade: { sim: '[data-test="btn-declarar-sim-programaintegridade"]', nao: '[data-test="btn-declarar-nao-programaintegridade"]' },
  };
  const texto = (no) => (no?.textContent ?? "").replace(/\s+/g, " ").trim();
  /**
   * Só letras e números, em minúsculas e tudo junto: pontuação, espaço e quebra de linha não
   * contam na comparação (a tela pode juntar ou separar as palavras de blocos vizinhos).
   */
  const canon = (t) =>
    String(t ?? "")
      .toLocaleLowerCase("pt-BR")
      .replace(/[^\p{L}\p{N}]+/gu, "");
  /** As palavras, em minúsculas e separadas por um espaço: só para mostrar um trecho à pessoa. */
  const palavras = (t) =>
    String(t ?? "")
      .toLocaleLowerCase("pt-BR")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .trim();
  /** O texto de um bloco com um espaço entre cada pedaço (títulos e parágrafos não grudam). */
  function textoSeparado(no) {
    const pedacos = [];
    const andador = document.createTreeWalker(no, NodeFilter.SHOW_TEXT);
    while (andador.nextNode()) pedacos.push(andador.currentNode.nodeValue ?? "");
    return pedacos.join(" ");
  }

  function visivel(no) {
    if (!no || !no.isConnected) return false;
    for (let n = no; n && n.nodeType === 1; n = n.parentElement) {
      if (n.hidden) return false;
      const estilo = getComputedStyle(n);
      if (estilo.display === "none" || estilo.visibility === "hidden") return false;
    }
    return true;
  }
  const apagado = (no) => no.disabled === true || no.getAttribute("aria-disabled") === "true";
  /** De uma lista de elementos, só os que não têm outro da lista dentro (os mais de dentro). */
  const maisDeDentro = (nos) => nos.filter((no) => !nos.some((outro) => outro !== no && no.contains(outro)));
  /** Os elementos mais de dentro cujo texto casa com o padrão, e que estão à vista. */
  const comTexto = (raiz, seletor, padrao) => maisDeDentro([...raiz.querySelectorAll(seletor)].filter((no) => padrao.test(texto(no)))).filter(visivel);
  /** O rótulo de uma caixa ou de um rádio. */
  const rotuloDe = (entrada) => entrada.labels?.[0] ?? entrada.closest("label") ?? (entrada.id ? document.querySelector(`label[for="${CSS.escape(entrada.id)}"]`) : null);
  /** Onde clicar para marcar: a própria entrada ou, se ela fica escondida atrás do rótulo, o rótulo. */
  const alvoDoClique = (entrada) => (visivel(entrada) ? entrada : visivel(rotuloDe(entrada)) ? rotuloDe(entrada) : null);

  // -------------------------------------------------------------------------
  // O diálogo "Termo de aceitação das declarações"
  // -------------------------------------------------------------------------
  function acharDialogo() {
    const titulos = comTexto(document, "h1,h2,h3,h4,h5,h6,header,legend,strong,span,div,p", /^termo de aceita[çc][ãa]o das declara[çc][õo]es$/i);
    if (titulos.length === 0) return { aberto: false, no: null };
    if (titulos.length > 1) return { aberto: true, no: null };
    // O menor bloco em volta do título que já tem as caixas e o botão de confirmar ou de fechar.
    let no = titulos[0].parentElement;
    while (no && no !== document.body && no !== document.documentElement) {
      const temBotao = no.querySelector(CONFIRMAR) !== null || [...no.querySelectorAll("button")].some((b) => /^(fechar|cancelar)$/i.test(texto(b)));
      if (temBotao && no.querySelector('input[type="checkbox"]') !== null) break;
      no = no.parentElement;
    }
    if (!no || no === document.body || no === document.documentElement || no.querySelector(ITEM) !== null) return { aberto: true, no: null };
    return { aberto: true, no };
  }

  function lerDialogo(no) {
    const todas = [...no.querySelectorAll('input[type="checkbox"]')];
    // Uma caixa "Marcar todas", se existir, não é declaração.
    const caixas = todas.filter((caixa) => !/^(des)?marcar todas$/i.test(texto(rotuloDe(caixa))));
    const ROTULOS = ["termo de aceitação das declarações", "desmarcar todas", "marcar todas", "confirmar", "cancelar", "fechar"];
    const esperados = [...(pedido.termo?.declaracoes ?? []), ...(pedido.termo?.titulos ?? [])].sort((a, b) => b.length - a.length);
    // A decisão: tirando do diálogo cada trecho esperado (uma vez só) e os rótulos dos
    // botões, não pode sobrar nada.
    let resto = canon(texto(no));
    let faltam = 0;
    for (const trecho of esperados) {
      const partes = resto.split(canon(trecho));
      if (partes.length !== 2) faltam++;
      resto = partes.join("\u0001");
    }
    for (const rotulo of ROTULOS) resto = resto.split(canon(rotulo)).join("\u0001");
    const sobrou = resto.replace(/\u0001+/g, " ").trim().replace(/^x$/, "");
    // O trecho para mostrar à pessoa, com as palavras separadas (melhor esforço).
    let legivel = ` ${palavras(textoSeparado(no))} `;
    for (const trecho of [...esperados, ...ROTULOS]) legivel = legivel.split(` ${palavras(trecho)} `).join("  ");
    legivel = legivel.replace(/\s+/g, " ").trim();
    const sobra = sobrou === "" ? "" : legivel !== "" ? legivel : sobrou;
    const confirmar = [...no.querySelectorAll(CONFIRMAR)];
    const fechar = [...no.querySelectorAll("button")].filter((b) => /^(fechar|cancelar)$/i.test(texto(b)) && visivel(b));
    return {
      reconhecido: true,
      caixas: caixas.length,
      marcadas: caixas.filter((caixa) => caixa.checked).length,
      travadas: caixas.filter((caixa) => caixa.disabled).length,
      confere: faltam === 0 && sobrou === "" && esperados.length > 0,
      faltam,
      sobra: sobra.slice(0, 200),
      temConfirmar: confirmar.length === 1 && visivel(confirmar[0]),
      confirmarApagado: confirmar.length === 1 ? apagado(confirmar[0]) : false,
      temFechar: fechar.length === 1,
      temMarcarTodas: marcarTodas(no) !== null,
      _caixas: caixas,
      _confirmar: confirmar.length === 1 ? confirmar[0] : null,
      _fechar: fechar.length === 1 ? fechar[0] : null,
    };
  }

  function marcarTodas(no) {
    const achados = comTexto(no, "button,label,a,span", /^marcar todas$/i);
    return achados.length === 1 ? achados[0] : null;
  }

  // -------------------------------------------------------------------------
  // A tela, fora do diálogo
  // -------------------------------------------------------------------------
  const dialogo = acharDialogo();
  const foraDoDialogo = (no) => !dialogo.no || !dialogo.no.contains(no);

  /** A caixa travada "Termo de Aceitação. Declaro que cumpro e estou ciente...". */
  function caixaDoTermo() {
    const achadas = [...document.querySelectorAll('input[type="checkbox"]')].filter((caixa) => {
      if (!foraDoDialogo(caixa)) return false;
      let no = caixa.parentElement;
      for (let i = 0; i < 4 && no && no !== document.body; i++, no = no.parentElement) {
        if (no.querySelector(ITEM) !== null) return false;
        if (/Declaro que cumpro e estou ciente de todas as declara/i.test(texto(no))) return true;
      }
      return false;
    });
    return achadas.length === 1 ? achadas[0] : null;
  }

  /**
   * Clica como o mouse: desce e solta o botão em cima do que está no meio do elemento (o
   * ícone, quando há), e então o clique. No portal real, o `.click()` direto no botão de
   * abrir não abria o item (visto em 23/12/2026); o clique da pessoa abria.
   * modo "teclado": foca e tecla Enter, para o botão que só responde ao teclado.
   */
  function clicar(no, modo = "mouse") {
    try {
      no.scrollIntoView({ block: "center", inline: "nearest" });
    } catch {
      // Sem rolagem nesta tela: clica onde está.
    }
    if (modo === "teclado") {
      no.focus?.();
      for (const tipo of ["keydown", "keypress", "keyup"]) no.dispatchEvent(new KeyboardEvent(tipo, { bubbles: true, cancelable: true, composed: true, key: "Enter", code: "Enter", keyCode: 13, which: 13 }));
      return;
    }
    const caixa = no.getBoundingClientRect();
    const x = caixa.left + caixa.width / 2;
    const y = caixa.top + caixa.height / 2;
    const noPonto = typeof document.elementFromPoint === "function" ? document.elementFromPoint(x, y) : null;
    const alvo = noPonto && no.contains(noPonto) ? noPonto : no;
    const base = { bubbles: true, cancelable: true, composed: true, view: window, clientX: x, clientY: y, button: 0 };
    const Ponteiro = typeof PointerEvent === "function" ? PointerEvent : MouseEvent;
    const doPonteiro = { ...base, pointerId: 1, pointerType: "mouse", isPrimary: true };
    alvo.dispatchEvent(new Ponteiro("pointerover", doPonteiro));
    alvo.dispatchEvent(new MouseEvent("mouseover", base));
    alvo.dispatchEvent(new Ponteiro("pointerdown", { ...doPonteiro, buttons: 1 }));
    alvo.dispatchEvent(new MouseEvent("mousedown", { ...base, buttons: 1 }));
    no.focus?.();
    alvo.dispatchEvent(new Ponteiro("pointerup", doPonteiro));
    alvo.dispatchEvent(new MouseEvent("mouseup", base));
    if (typeof alvo.click === "function") alvo.click();
    else alvo.dispatchEvent(new MouseEvent("click", base));
  }

  function linkDoTermo() {
    const achados = comTexto(document, "a,button,[role='link'],[role='button']", /^termo de aceita[çc][ãa]o\.?$/i).filter(foraDoDialogo);
    return achados.length === 1 ? achados[0] : null;
  }

  function avisoDeBloqueio() {
    return comTexto(document, "p,span,div,small,strong,li", /[ÉE] necess[áa]rio o aceite do termo/i).filter(foraDoDialogo).length > 0;
  }

  /** O rádio de um `data-test`: o próprio elemento ou o que ele guarda. */
  function radioDe(seletor) {
    const achados = [...document.querySelectorAll(seletor)];
    if (achados.length !== 1) return null;
    const no = achados[0];
    if (no.matches('input[type="radio"]')) return no;
    const dentro = no.querySelectorAll('input[type="radio"]');
    if (dentro.length === 1) return dentro[0];
    return no.control?.matches?.('input[type="radio"]') ? no.control : null;
  }

  /** @param {Desempate} qual */
  function parDe(qual) {
    const sim = radioDe(RADIOS[qual].sim);
    const nao = radioDe(RADIOS[qual].nao);
    if (!sim || !nao || sim === nao) return null;
    // O menor bloco com os dois rádios deste par e nenhum rádio do outro par.
    const outro = qual === "equidade" ? "integridade" : "equidade";
    let bloco = sim.parentElement;
    while (bloco && !bloco.contains(nao)) bloco = bloco.parentElement;
    if (!bloco || bloco === document.body) return null;
    while (bloco.parentElement && bloco.parentElement !== document.body && !bloco.parentElement.querySelector(`${RADIOS[outro].sim},${RADIOS[outro].nao}`) && !bloco.parentElement.querySelector(ITEM)) {
      if (canon(texto(bloco)).includes(canon(pedido.frases?.[qual] ?? "\u0000"))) break;
      bloco = bloco.parentElement;
    }
    if (bloco.querySelector(`${RADIOS[outro].sim},${RADIOS[outro].nao}`)) return null;
    return { sim, nao, bloco };
  }

  /** @param {Desempate} qual @returns {DesempateLido} */
  function lerDesempate(qual) {
    const par = parDe(qual);
    if (!par || (par.sim.checked && par.nao.checked)) return { resposta: "nao_lido", travado: false, textoConfere: false, aVista: false };
    const frase = canon(pedido.frases?.[qual] ?? "");
    let textoConfere = frase !== "" && canon(texto(par.bloco)).includes(frase);
    if (!textoConfere && frase !== "") {
      // Textos e rádios soltos no mesmo bloco: vale se as duas frases aparecem uma vez cada e
      // na mesma ordem dos dois pares de rádio.
      const outro = qual === "equidade" ? "integridade" : "equidade";
      const outroPar = parDe(outro);
      const outraFrase = canon(pedido.frases?.[outro] ?? "");
      let comum = par.sim.parentElement;
      while (comum && outroPar && !comum.contains(outroPar.sim)) comum = comum.parentElement;
      if (outroPar && outraFrase !== "" && comum && comum !== document.body && !comum.querySelector(ITEM)) {
        const tudo = canon(texto(comum));
        const aqui = tudo.indexOf(frase);
        const la = tudo.indexOf(outraFrase);
        const umaVez = aqui >= 0 && la >= 0 && aqui === tudo.lastIndexOf(frase) && la === tudo.lastIndexOf(outraFrase);
        const antesNaTela = (par.sim.compareDocumentPosition(outroPar.sim) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
        textoConfere = umaVez && antesNaTela === aqui < la;
      }
    }
    return {
      resposta: par.sim.checked ? "sim" : par.nao.checked ? "nao" : "nenhuma",
      travado: par.sim.disabled || par.nao.disabled,
      textoConfere,
      aVista: alvoDoClique(par.sim) !== null && alvoDoClique(par.nao) !== null,
    };
  }

  const caixa = caixaDoTermo();
  const lidoDoDialogo = dialogo.aberto ? (dialogo.no ? lerDialogo(dialogo.no) : null) : null;
  /** @type {DeclaracoesLidas} */
  const lido = {
    termo: { aceito: caixa ? caixa.checked : null, temLink: linkDoTermo() !== null },
    aviso: avisoDeBloqueio(),
    dialogo: !dialogo.aberto
      ? null
      : lidoDoDialogo
        ? Object.fromEntries(Object.entries(lidoDoDialogo).filter(([nome]) => !nome.startsWith("_")))
        : { reconhecido: false, caixas: 0, marcadas: 0, travadas: 0, confere: false, faltam: 0, sobra: "", temConfirmar: false, confirmarApagado: false, temFechar: false, temMarcarTodas: false },
    desempate: { equidade: lerDesempate("equidade"), integridade: lerDesempate("integridade") },
  };
  const nao = (motivo) => ({ ok: false, motivo, lido });
  const sim = (feito) => ({ ok: true, feito, lido });

  switch (pedido?.acao) {
    case "ler":
      return sim("leu");

    case "abrir_termo": {
      if (dialogo.aberto) return sim("ja_aberto");
      if (lido.termo.aceito !== false) return nao("termo_nao_esta_pendente");
      const link = linkDoTermo();
      if (!link) return nao("sem_link_do_termo");
      clicar(link);
      return sim("clicou");
    }

    case "marcar_termo":
    case "marcar_todas":
    case "confirmar_termo": {
      if (!lidoDoDialogo) return nao(dialogo.aberto ? "dialogo_nao_reconhecido" : "dialogo_fechado");
      // O texto na tela tem de ser exatamente o que a empresa autorizou, com as nove caixas.
      if (!lidoDoDialogo.confere) return nao("texto_diferente");
      if (lidoDoDialogo.caixas !== (pedido.termo?.declaracoes ?? []).length) return nao("caixas_diferentes");
      if (lidoDoDialogo.travadas > 0) return nao("caixas_travadas");
      if (pedido.acao === "marcar_termo") {
        const faltando = lidoDoDialogo._caixas.filter((c) => !c.checked);
        const alvos = faltando.map(alvoDoClique);
        if (alvos.some((alvo) => alvo === null)) return nao("caixa_escondida");
        for (const alvo of alvos) alvo.click();
        return sim(faltando.length === 0 ? "ja_marcadas" : "clicou");
      }
      if (pedido.acao === "marcar_todas") {
        if (lidoDoDialogo.marcadas === lidoDoDialogo.caixas) return sim("ja_marcadas");
        const todas = marcarTodas(dialogo.no);
        if (!todas) return nao("sem_marcar_todas");
        todas.click();
        return sim("clicou");
      }
      if (lidoDoDialogo.marcadas !== lidoDoDialogo.caixas) return nao("caixas_desmarcadas");
      if (!lidoDoDialogo._confirmar || !lidoDoDialogo.temConfirmar) return nao("sem_botao_confirmar");
      if (lidoDoDialogo.confirmarApagado) return nao("confirmar_apagado");
      lidoDoDialogo._confirmar.click();
      return sim("clicou");
    }

    case "fechar_termo": {
      if (!dialogo.aberto) return sim("ja_fechado");
      if (!lidoDoDialogo?._fechar) return nao("sem_botao_fechar");
      lidoDoDialogo._fechar.click();
      return sim("clicou");
    }

    case "abrir_desempate": {
      // A sanfona que guarda as declarações de desempate.
      const cabecalhos = comTexto(document, "button,[role='button'],summary,a", /^Declara[çc][õo]es exclusivamente para crit[ée]rios de desempate/i).filter(foraDoDialogo);
      if (cabecalhos.length !== 1) return nao("sem_sanfona");
      clicar(cabecalhos[0]);
      return sim("clicou");
    }

    case "desempate": {
      const qual = pedido.qual;
      if (qual !== "equidade" && qual !== "integridade") return nao("pedido_invalido");
      if (pedido.resposta !== "sim" && pedido.resposta !== "nao") return nao("pedido_invalido");
      if (dialogo.aberto) return nao("dialogo_aberto");
      const estado = lido.desempate[qual];
      if (estado.resposta === "nao_lido") return nao("nao_lido");
      if (estado.resposta === pedido.resposta) return sim("ja_marcado");
      // Resposta já dada no portal não é trocada pela extensão.
      if (estado.resposta !== "nenhuma") return nao("ja_respondida");
      if (estado.travado) return nao("travado");
      if (!estado.textoConfere) return nao("texto_diferente");
      const par = parDe(qual);
      const alvo = par ? alvoDoClique(par[pedido.resposta]) : null;
      if (!alvo) return nao("escondido");
      alvo.click();
      return sim("clicou");
    }

    default:
      return nao("pedido_invalido");
  }
}
