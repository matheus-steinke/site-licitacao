// Imitação da tela "Cadastrar proposta" do Compras.gov.br, montada a partir do mapa em
// docs/COMPRASGOV-TELAS.md. Serve aos testes da extensão: nenhum teste acessa o portal.
// Os valores são inventados.

export type ItemDaImitacao = {
  numero: number;
  nome: string;
  /** Valor salvo no portal ("89,9900"), ou nada quando o item ainda não tem proposta. */
  meuValor?: string;
  /** Formulário aberto, com o que está nos campos. */
  aberto?: { quantidade: string; valor: string; marca: string; modelo: string };
};

const escapar = (texto: string) => texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

export function cartaoDaImitacao(item: ItemDaImitacao): string {
  const situacao = item.meuValor
    ? `<div class="meu-valor"><span>Meu valor (unitário)</span> <strong>R$ ${item.meuValor}</strong></div>`
    : `<span data-test="situacao-item">Proposta não cadastrada</span>`;
  const formulario = item.aberto
    ? `<div class="formulario">
        <p>Descrição detalhada: ${escapar(item.nome)} conforme o catálogo</p>
        <label>Quantidade ofertada <input type="text" data-test="input-quantidade-ofertada" maxlength="12" value="${escapar(item.aberto.quantidade)}"></label>
        <small>Mínimo: 1</small>
        <label>Valor unitário (R$) <input type="text" data-test="input-valor-proposta" maxlength="18" value="${escapar(item.aberto.valor)}"></label>
        <p>Valor total <b>R$ 0,00</b></p>
        <label>Marca/Fabricante <input type="text" data-test="input-marca-fabricante" maxlength="50" placeholder="digite a marca e o fabricante" value="${escapar(item.aberto.marca)}"></label>
        <label>Modelo/Versão <input type="text" data-test="input-modelo-versao" maxlength="50" placeholder="digite o modelo/versão" value="${escapar(item.aberto.modelo)}"></label>
        <button class="br-button" type="button">Desfazer alterações</button>
        <button class="br-button" type="button">Salvar</button>
      </div>`
    : "";
  return `<div class="cp-item">
    <div class="cabecalho">
      <div class="titulo"><span>${item.numero}</span><span>${escapar(item.nome)}</span><a class="cp-apelido-item">&lt; apelido &gt;</a></div>
      <span class="selo">Sem benefícios ME/EPP</span>
      <dl>
        <div><dt>Quantidade solicitada</dt><dd>120</dd></div>
        <div><dt>Quantidade mínima</dt><dd>1</dd></div>
        <div><dt>Unidade fornecimento</dt><dd>Unidade</dd></div>
        <div><dt>Valor estimado (unitário)</dt><dd>Sigiloso</dd></div>
      </dl>
      ${situacao}
      <button type="button" data-test="botao-icone"><i class="fa-info-circle"></i></button>
      <button type="button" data-test="btn-expandir-proposta"><i class="fa-chevron-down"></i></button>
    </div>
    ${formulario}
  </div>`;
}

export function telaDaImitacao(itens: ItemDaImitacao[]): string {
  return `<header><span>Compras.gov.br (imitação)</span><span>3</span><span>mensagens</span></header>
  <main>
    <h1>Cadastrar proposta</h1>
    <section class="termo"><a>Termo de Aceitação.</a></section>
    <div class="itens">${itens.map(cartaoDaImitacao).join("\n")}</div>
    <nav><button aria-label="Página 1">1</button><button aria-label="Página 2">2</button></nav>
  </main>`;
}

export type CamposDaImitacao = { quantidade: string; valor: string; marca: string; modelo: string };

/** Defeitos que a imitação sabe fingir, por número de item, para testar as travas da extensão. */
export type ManiasDaImitacao = {
  /** O que já está salvo no portal para cada item (o resto está sem proposta). */
  salvos?: Record<number, CamposDaImitacao>;
  /** O campo de valor muda o que foi digitado (máscara que não aceita o preenchimento). */
  teimosos?: number[];
  /** A tela mostra o que foi digitado, mas não entende: o total não muda e o Salvar reclama. */
  surdos?: number[];
  /** Salvar grava um valor diferente do que estava no campo. */
  gravamErrado?: number[];
  /** Salvar não faz nada. */
  naoGravam?: number[];
  /** O botão de abrir o item não abre. */
  naoAbrem?: number[];
};

/**
 * Dá vida à imitação: abrir o item mostra o formulário, digitar atualiza o que a tela
 * "entendeu" e o valor total, sair do campo de valor formata com 4 casas, Salvar grava,
 * mostra "Operação realizada com sucesso!" e abre o próximo item (como o mapa descreve).
 *
 * `raiz` é o elemento que contém a tela (os ouvintes ficam nele). Não usa nada de fora dela:
 * os testes de navegador a injetam na página imitada.
 */
export function ligarImitacao(raiz: Element, manias: ManiasDaImitacao = {}) {
  const documento = raiz.ownerDocument;
  const registro = { salvos: [] as (CamposDaImitacao & { numero: number })[], cliques: [] as string[] };
  const salvos = new Map<number, CamposDaImitacao>(Object.entries(manias.salvos ?? {}).map(([n, campos]) => [Number(n), campos]));
  const entendido = new Map<number, CamposDaImitacao>();
  const tem = (lista: number[] | undefined, n: number) => (lista ?? []).includes(n);
  const ler = (texto: string) => {
    const limpo = texto.replace(/\./g, "").replace(",", ".");
    return limpo !== "" && Number.isFinite(Number(limpo)) ? Number(limpo) : null;
  };
  const escrever = (numero: number, casas: number) => numero.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const numeroDe = (cartao: Element) => Number(cartao.querySelector(".titulo span")?.textContent ?? "0");
  const cartaoDe = (no: Element) => no.closest(".cp-item");
  const SELETOR = {
    quantidade: '[data-test="input-quantidade-ofertada"]',
    valor: '[data-test="input-valor-proposta"]',
    marca: '[data-test="input-marca-fabricante"]',
    modelo: '[data-test="input-modelo-versao"]',
  } as const;
  const campoDe = (entrada: Element) => (Object.keys(SELETOR) as (keyof typeof SELETOR)[]).find((nome) => entrada.matches(SELETOR[nome]));

  function refazerTotal(cartao: Element) {
    const modelo = entendido.get(numeroDe(cartao));
    const total = cartao.querySelector(".total b");
    if (!modelo || !total) return;
    const conta = (ler(modelo.quantidade) ?? 0) * (ler(modelo.valor) ?? 0);
    total.textContent = `R$ ${escrever(conta, 2)}`;
  }

  function abrir(cartao: Element) {
    const numero = numeroDe(cartao);
    if (cartao.querySelector(".formulario") || tem(manias.naoAbrem, numero)) return;
    const inicial = salvos.get(numero) ?? { quantidade: "120", valor: "", marca: "", modelo: "" };
    entendido.set(numero, { ...inicial });
    const formulario = documento.createElement("div");
    formulario.className = "formulario";
    formulario.innerHTML =
      `<label>Quantidade ofertada <input type="text" data-test="input-quantidade-ofertada" maxlength="12"></label><small>Mínimo: 1</small>` +
      `<label>Valor unitário (R$) <input type="text" data-test="input-valor-proposta" maxlength="18"></label>` +
      `<p class="total">Valor total <b>R$ 0,00</b></p>` +
      `<label>Marca/Fabricante <input type="text" data-test="input-marca-fabricante" maxlength="50"></label>` +
      `<label>Modelo/Versão <input type="text" data-test="input-modelo-versao" maxlength="50"></label>` +
      `<p class="erro" hidden>Campo obrigatório</p>` +
      `<button class="br-button desfazer" type="button" hidden>Desfazer alterações</button>` +
      `<button class="br-button salvar" type="button">Salvar</button>`;
    for (const nome of Object.keys(SELETOR) as (keyof typeof SELETOR)[]) (formulario.querySelector(SELETOR[nome]) as HTMLInputElement).value = inicial[nome];
    cartao.append(formulario);
    refazerTotal(cartao);
  }

  raiz.addEventListener("input", (evento) => {
    const entrada = evento.target as HTMLInputElement;
    const cartao = cartaoDe(entrada);
    const campo = cartao ? campoDe(entrada) : undefined;
    if (!cartao || !campo) return;
    const numero = numeroDe(cartao);
    if (campo === "valor" && tem(manias.teimosos, numero)) entrada.value = escrever((ler(entrada.value) ?? 0) * 100, 4);
    cartao.querySelector(".desfazer")?.removeAttribute("hidden");
    if (tem(manias.surdos, numero)) return;
    const modelo = entendido.get(numero);
    if (modelo) modelo[campo] = entrada.value;
    refazerTotal(cartao);
  });

  raiz.addEventListener("focusout", (evento) => {
    const entrada = evento.target as HTMLInputElement;
    const cartao = cartaoDe(entrada);
    if (!cartao || campoDe(entrada) !== "valor") return;
    const valor = ler(entrada.value);
    if (valor === null) return;
    entrada.value = escrever(valor, 4);
    const modelo = entendido.get(numeroDe(cartao));
    if (modelo && !tem(manias.surdos, numeroDe(cartao))) modelo.valor = entrada.value;
  });

  raiz.addEventListener("click", (evento) => {
    const alvo = evento.target as Element;
    const botao = alvo.closest ? alvo.closest("button") : null;
    const cartao = botao ? cartaoDe(botao) : null;
    if (!botao || !cartao) return;
    const numero = numeroDe(cartao);

    if (botao.matches('[data-test="botao-icone"]')) return void registro.cliques.push(`icone:${numero}`);
    if (botao.matches('[data-test="btn-expandir-proposta"]')) {
      registro.cliques.push(`abrir:${numero}`);
      const aberto = cartao.querySelector(".formulario");
      if (aberto) aberto.remove();
      else abrir(cartao);
      return;
    }
    if (botao.matches(".desfazer")) {
      registro.cliques.push(`desfazer:${numero}`);
      cartao.querySelector(".formulario")?.remove();
      abrir(cartao);
      return;
    }
    if (botao.matches(".salvar")) {
      registro.cliques.push(`salvar:${numero}`);
      if (tem(manias.naoGravam, numero)) return;
      const modelo = entendido.get(numero);
      const erro = cartao.querySelector(".erro");
      if (!modelo || !modelo.quantidade || !modelo.valor || !modelo.marca || !modelo.modelo) return void erro?.removeAttribute("hidden");
      const gravado = { ...modelo };
      if (tem(manias.gravamErrado, numero)) gravado.valor = escrever((ler(modelo.valor) ?? 0) + 1, 4);
      setTimeout(() => {
        salvos.set(numero, gravado);
        registro.salvos.push({ numero, ...gravado });
        const situacao = cartao.querySelector('.meu-valor, [data-test="situacao-item"]');
        const novo = documento.createElement("div");
        novo.className = "meu-valor";
        novo.innerHTML = `<span>Meu valor (unitário)</span> <strong>R$ ${gravado.valor}</strong>`;
        situacao?.replaceWith(novo);
        cartao.querySelector(".formulario")?.remove();
        const aviso = documento.createElement("div");
        aviso.className = "aviso-de-sucesso";
        aviso.textContent = "Operação realizada com sucesso!";
        documento.body.append(aviso);
        setTimeout(() => aviso.remove(), 1200);
        const proximo = cartao.nextElementSibling;
        if (proximo?.matches(".cp-item")) abrir(proximo);
      }, 250);
    }
  });

  return registro;
}
