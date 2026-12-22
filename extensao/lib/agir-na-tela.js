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
 *   acao: "abrir" | "fechar" | "preencher" | "salvar" | "desfazer",
 *   numero: number,
 *   campos?: { quantidade?: string, valor?: string, marca?: string, modelo?: string },
 *   modo?: "valor" | "teclado",
 * } | { acao: "pagina", para: "proxima" | "anterior" }} Pedido
 */

/**
 * @param {Pedido} pedido
 * @returns {{ ok: boolean, motivo?: string, campo?: string, feito?: string }}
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
    vivo.click();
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
      botaoDeAbrir.click();
      return { ok: true, feito: "clicou" };

    case "fechar":
      if (!aberto) return { ok: true, feito: "ja_fechado" };
      botaoDeAbrir.click();
      return { ok: true, feito: "clicou" };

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
