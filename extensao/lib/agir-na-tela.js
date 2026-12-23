// Age na tela "Cadastrar proposta" do Compras.gov.br (parte 13.3): abre o item, digita nos
// quatro campos, clica em Salvar ou em "Desfazer alterações" DAQUELE item, e passa a página da
// lista de itens (botões "Próxima Página" e "Página Anterior"). As declarações ficam em
// lib/declaracoes-na-tela.js.
//
// O que ela nunca faz: excluir proposta (lixeira), mexer em item que não foi pedido, clicar
// em outro botão fora do bloco do item além dos dois de página, chamar o portal por conta
// própria.
//
// É injetada na página pelo painel (chrome.scripting.executeScript), então precisa ser
// completa em si mesma. Quem decide o que fazer e confere o resultado é o painel
// (lib/cadastrar.js), sempre relendo a tela com lib/ler-tela.js.
//
// Regra geral, a mesma da leitura: na dúvida, não age. Item sem número claro, repetido ou
// com campos faltando devolve { ok: false, motivo } e nada é tocado.

/**
 * @typedef {{
 *   acao: "abrir" | "fechar" | "preencher" | "salvar" | "desfazer" | "descrever",
 *   numero: number,
 *   campos?: { quantidade?: string, valor?: string, marca?: string, modelo?: string },
 *   modo?: "valor" | "teclado",
 * } | { acao: "pagina", para: "proxima" | "anterior" }} Pedido
 */

/**
 * @param {Pedido} pedido
 * @returns {{ ok: boolean, motivo?: string, campo?: string, feito?: string, descricao?: string }}
 * "abrir" aceita modo "teclado" (segunda tentativa). "descrever" não toca em nada: devolve
 * como o botão de abrir é feito (marcas e classes, sem nenhum texto da tela), para entender
 * por que um item não abriu.
 */
export function agirNaTela(pedido) {
  const ABRIR = 'button[data-test="btn-expandir-proposta"]';
  const CAMPOS = {
    quantidade: 'input[data-test="input-quantidade-ofertada"]',
    valor: 'input[data-test="input-valor-proposta"]',
    marca: 'input[data-test="input-marca-fabricante"]',
    modelo: 'input[data-test="input-modelo-versao"]',
  };
  const texto = (no) => (no?.textContent ?? "").replace(/\s+/g, " ").trim();
  const quantos = (no, seletor) => no.querySelectorAll(seletor).length;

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

  // Mesmas regras de lib/ler-tela.js para achar o cartão de um item.
  function blocoDoItem(botao) {
    let no = botao.parentElement;
    while (no && no !== document.body) {
      if (quantos(no, ABRIR) !== 1) return null;
      if (/Quantidade solicitada/i.test(texto(no))) return no;
      no = no.parentElement;
    }
    return null;
  }
  function numeroDoItem(bloco) {
    for (const no of bloco.querySelectorAll("*")) {
      if (no.childElementCount > 0 || !no.nextElementSibling) continue;
      const lido = texto(no);
      if (/^[0-9]{1,5}$/.test(lido)) return Number(lido);
    }
    return null;
  }
  function blocoInteiro(botao) {
    let no = botao.parentElement;
    while (no?.parentElement && no.parentElement !== document.body && quantos(no.parentElement, ABRIR) === 1) no = no.parentElement;
    return no;
  }

  if (pedido?.acao === "pagina") {
    const rotulo = pedido.para === "proxima" ? "Próxima Página" : pedido.para === "anterior" ? "Página Anterior" : null;
    if (!rotulo) return { ok: false, motivo: "pedido_invalido" };
    // Não troca de página com item aberto e editado: a edição se perderia sem aviso.
    const editando = [...document.querySelectorAll("button")].some((b) => texto(b) === "Desfazer alterações" && !b.disabled && b.closest("[hidden]") === null);
    if (editando) return { ok: false, motivo: "item_em_edicao" };
    const desligado = (b) => b.disabled || b.getAttribute("aria-disabled") === "true" || b.classList.contains("disabled") || b.classList.contains("p-disabled");
    const botoes = [...document.querySelectorAll("button[aria-label]")].filter((b) => (b.getAttribute("aria-label") ?? "").trim() === rotulo);
    if (botoes.length === 0) return { ok: false, motivo: "sem_botao_de_pagina" };
    const vivo = botoes.find((b) => !desligado(b) && b.closest("[hidden]") === null);
    if (!vivo) return { ok: false, motivo: "sem_mais_paginas" };
    clicar(vivo);
    return { ok: true, feito: "clicou" };
  }

  if (!pedido || !Number.isInteger(pedido.numero)) return { ok: false, motivo: "pedido_invalido" };

  // O cartão do item pedido: tem de haver exatamente um com esse número.
  const doItem = [...document.querySelectorAll(ABRIR)].filter((botao) => {
    const bloco = blocoDoItem(botao);
    return bloco !== null && numeroDoItem(bloco) === pedido.numero;
  });
  if (doItem.length !== 1) return { ok: false, motivo: doItem.length === 0 ? "item_nao_encontrado" : "item_repetido" };
  const botaoDeAbrir = doItem[0];
  const inteiro = blocoInteiro(botaoDeAbrir);
  if (!inteiro) return { ok: false, motivo: "item_nao_encontrado" };

  const contagem = Object.values(CAMPOS).map((seletor) => quantos(inteiro, seletor));
  const aberto = contagem.every((n) => n === 1);
  const pelaMetade = !aberto && contagem.some((n) => n > 0);
  if (pelaMetade) return { ok: false, motivo: "formulario_incompleto" };

  /** O botão do item com exatamente este texto. Mais de um, ou nenhum: não clica. */
  function botaoComTexto(rotulo) {
    const achados = [...inteiro.querySelectorAll("button")].filter((b) => texto(b) === rotulo);
    return achados.length === 1 ? achados[0] : null;
  }
  /** Botão que a pessoa não conseguiria clicar: desligado ou escondido. */
  const apagado = (botao) => botao.disabled || botao.getAttribute("aria-disabled") === "true" || botao.closest("[hidden]") !== null;

  switch (pedido.acao) {
    case "abrir":
      if (aberto) return { ok: true, feito: "ja_aberto" };
      clicar(botaoDeAbrir, pedido.modo === "teclado" ? "teclado" : "mouse");
      return { ok: true, feito: "clicou" };

    case "fechar":
      if (!aberto) return { ok: true, feito: "ja_fechado" };
      clicar(botaoDeAbrir);
      return { ok: true, feito: "clicou" };

    case "descrever": {
      // Só a estrutura: nome da marca, classes e atributos de comportamento. Nenhum texto.
      const marca = (no) => {
        const atributos = ["data-test", "type", "role", "aria-expanded", "aria-label", "aria-controls", "disabled", "tabindex"]
          .filter((nome) => no.hasAttribute(nome))
          .map((nome) => `${nome}="${(no.getAttribute(nome) ?? "").slice(0, 40)}"`);
        const classes = [...no.classList].filter((classe) => !/^ng-|^_ng/.test(classe)).slice(0, 8).join(".");
        return `<${no.tagName.toLowerCase()}${classes ? `.${classes}` : ""}${atributos.length ? ` ${atributos.join(" ")}` : ""}>`;
      };
      const dentro = [...botaoDeAbrir.querySelectorAll("*")].slice(0, 6).map(marca).join(" ");
      const acima = [];
      for (let no = botaoDeAbrir.parentElement; no && no !== inteiro.parentElement && acima.length < 5; no = no.parentElement) acima.push(marca(no));
      const caixa = botaoDeAbrir.getBoundingClientRect();
      return { ok: true, feito: "descreveu", descricao: `botão ${marca(botaoDeAbrir)} | dentro: ${dentro || "(nada)"} | acima: ${acima.join(" < ")} | tamanho ${Math.round(caixa.width)}x${Math.round(caixa.height)} | aberto: ${aberto}`.slice(0, 900) };
    }

    case "preencher": {
      if (!aberto) return { ok: false, motivo: "item_fechado" };
      const pedidos = Object.entries(pedido.campos ?? {}).filter(([nome, valor]) => nome in CAMPOS && typeof valor === "string");
      if (pedidos.length === 0) return { ok: false, motivo: "pedido_invalido" };
      // Confere tudo antes de digitar qualquer coisa.
      for (const [nome, valor] of pedidos) {
        const campo = inteiro.querySelector(CAMPOS[nome]);
        if (campo.disabled || campo.readOnly) return { ok: false, motivo: "campo_travado", campo: nome };
        if (campo.maxLength > 0 && [...valor].length > campo.maxLength) return { ok: false, motivo: "nao_cabe", campo: nome };
      }
      const definir = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      for (const [nome, valor] of pedidos) {
        const campo = inteiro.querySelector(CAMPOS[nome]);
        campo.focus();
        if (pedido.modo === "teclado") {
          // Segunda tentativa: troca o texto como se fosse digitado, para campo com máscara
          // que ignora a troca direta do valor.
          campo.select();
          const trocou = document.execCommand("insertText", false, valor);
          if (!trocou) {
            if (definir) definir.call(campo, valor);
            else campo.value = valor;
            campo.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: valor }));
          }
        } else {
          if (definir) definir.call(campo, valor);
          else campo.value = valor;
          campo.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: valor }));
        }
        campo.dispatchEvent(new Event("change", { bubbles: true }));
        // Sair do campo: é quando a tela formata o valor e refaz o total.
        campo.dispatchEvent(new FocusEvent("blur"));
        campo.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
        campo.blur();
      }
      return { ok: true, feito: "digitou" };
    }

    case "salvar": {
      if (!aberto) return { ok: false, motivo: "item_fechado" };
      const salvar = botaoComTexto("Salvar");
      if (!salvar) return { ok: false, motivo: "sem_botao_salvar" };
      if (apagado(salvar)) return { ok: false, motivo: "salvar_apagado" };
      salvar.click();
      return { ok: true, feito: "clicou" };
    }

    case "desfazer": {
      if (!aberto) return { ok: true, feito: "ja_fechado" };
      const desfazer = botaoComTexto("Desfazer alterações");
      if (!desfazer || apagado(desfazer)) return { ok: true, feito: "nada_a_desfazer" };
      desfazer.click();
      return { ok: true, feito: "clicou" };
    }

    default:
      return { ok: false, motivo: "pedido_invalido" };
  }
}
