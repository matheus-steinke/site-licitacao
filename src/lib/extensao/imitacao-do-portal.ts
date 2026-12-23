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

/** O texto do diálogo do termo, como o portal mostrava em 16/12/2026 (docs/COMPRASGOV-TELAS.md). */
const TERMO_NO_PORTAL: { titulo: string; declaracoes: string[] }[] = [
  {
    titulo: "Condições de participação",
    declaracoes: [
      "Manifesto ciência em relação ao inteiro teor do ato convocatório e dos seus anexos, concordo com suas condições, respondendo pela veracidade das informações prestadas, na forma da lei.",
      "Declaro que minha proposta econômica compreenderá a integralidade dos custos para atendimento dos direitos trabalhistas assegurados na Constituição Federal de 1988, nas leis trabalhistas, nas normas infralegais, nas convenções coletivas de trabalho e nos termos de ajustamento de conduta vigentes na data da sua entrega em definitivo.",
    ],
  },
  {
    titulo: "Declarações para fins de habilitação",
    declaracoes: [
      "Atendo aos requisitos de habilitação previstos em lei e no instrumento convocatório.",
      "Inexiste impedimento à minha habilitação e comunicarei a superveniência de ocorrência impeditiva ao órgão ou entidade contratante.",
      "Cumpro as exigências de reserva de cargos para pessoa com deficiência e para reabilitado da Previdência Social, previstas em lei e em outras normas específicas, quando cabíveis.",
      "Manifesto ciência em relação a todas as informações e condições locais para o cumprimento das obrigações objeto da licitação.",
      "Cumpro o disposto no inciso XXXIII do art. 7º da Constituição Federal de 1988, que proíbe o trabalho noturno, perigoso ou insalubre a menores de dezoito e de qualquer trabalho a menores de dezesseis anos, salvo na condição de aprendiz, a partir de quatorze anos.",
    ],
  },
  {
    titulo: "Declarações de cumprimento à legislação trabalhista",
    declaracoes: [
      "Observo os incisos III e IV do art. 1º e cumpro o disposto no inciso III do art. 5º, todos da Constituição Federal de 1988, que veda o tratamento desumano ou degradante.",
      "Cumpro a reserva de cargos prevista em lei para aprendiz, bem como as reservas de cargos previstas em outras normas específicas, quando cabíveis.",
    ],
  },
];

export type DeclaracoesDaImitacao = {
  /** O Termo de Aceitação já foi aceito neste pregão? */
  termo: "pendente" | "aceito";
  /** A resposta já marcada em cada declaração de desempate (nada = sem resposta). */
  equidade?: "sim" | "nao" | null;
  integridade?: "sim" | "nao" | null;
  /** A sanfona das declarações de desempate começa fechada. */
  sanfonaFechada?: boolean;
  /** O texto do diálogo do termo: igual ao lido, com uma declaração alterada, com um parágrafo a mais ou com uma caixa a menos. */
  texto?: "igual" | "mudou" | "extra" | "oito";
  /** O texto da declaração de equidade na tela é outro. */
  equidadeMudou?: boolean;
};

export type OpcoesDaTela = {
  /** Sem isto, a tela não tem o bloco das declarações (os itens abrem direto). */
  declaracoes?: DeclaracoesDaImitacao;
  /** Itens por página (o portal mostra 10). Sem isto, todos aparecem de uma vez. */
  porPagina?: number;
};

function dialogoDoTermo(opcoes: DeclaracoesDaImitacao): string {
  const aceito = opcoes.termo === "aceito";
  let n = 0;
  const grupos = TERMO_NO_PORTAL.map((grupo, g) => {
    let declaracoes = grupo.declaracoes;
    if (opcoes.texto === "mudou" && g === 2) declaracoes = [declaracoes[0], `${declaracoes[1].replace("quando cabíveis.", "quando cabíveis, e autorizo o uso dos meus dados.")}`];
    if (opcoes.texto === "oito" && g === 2) declaracoes = [declaracoes[0]];
    return `<h4>${escapar(grupo.titulo)}</h4>${declaracoes
      .map((texto) => {
        n++;
        return `<div class="br-checkbox"><input type="checkbox" id="decl-${n}"${aceito ? " checked disabled" : ""}><label for="decl-${n}">${escapar(texto)}</label></div>`;
      })
      .join("")}`;
  }).join("");
  return `<div class="modal-do-termo" role="dialog">
    <div class="cabecalho-modal"><span>Termo de aceitação das declarações</span></div>
    <div class="corpo-modal">
      ${aceito ? "" : `<button type="button" class="marcar-todas">Marcar todas</button>`}
      ${grupos}
      ${opcoes.texto === "extra" ? `<p>Autorizo, ainda, o envio de comunicações por e-mail.</p>` : ""}
    </div>
    <div class="rodape-modal">
      <button type="button" class="fechar-termo">Fechar</button>
      ${aceito ? "" : `<button type="button" data-test="btn-aceitar-declaracoes" disabled>Confirmar</button>`}
    </div>
  </div>`;
}

function blocoDasDeclaracoes(opcoes: DeclaracoesDaImitacao): string {
  const aceito = opcoes.termo === "aceito";
  const respondidas = !!opcoes.equidade && !!opcoes.integridade;
  // No portal o `value` é invertido: "Não" tem value="true". A extensão usa só o data-test.
  const par = (nome: string, sufixo: string, resposta: "sim" | "nao" | null | undefined) =>
    `<label><input type="radio" name="${nome}" value="false" data-test="btn-declarar-sim-${sufixo}"${resposta === "sim" ? " checked" : ""}> Sim</label>
     <label><input type="radio" name="${nome}" value="true" data-test="btn-declarar-nao-${sufixo}"${resposta === "nao" ? " checked" : ""}> Não</label>`;
  return `<section class="termo">
    <div class="br-checkbox">
      <input type="checkbox" id="aceite-do-termo" disabled${aceito ? " checked" : ""}>
      <label for="aceite-do-termo"><a class="link-do-termo">Termo de Aceitação.</a> Declaro que cumpro e estou ciente de todas as declarações contidas no termo de aceitação.</label>
    </div>
    <p class="aviso-do-termo"${aceito && respondidas ? " hidden" : ""}>É necessário o aceite do termo e a escolha do enquadramento adequado da(s) declaração(ões) abaixo para iniciar o cadastramento das propostas</p>
    <div class="sanfona">
      <button type="button" class="cabecalho-da-sanfona">Declarações exclusivamente para critérios de desempate previstos no art. 60 da Lei nº 14.133/2021</button>
      <div class="corpo-da-sanfona"${opcoes.sanfonaFechada ? " hidden" : ""}>
        <div class="declaracao">
          <p>${
            opcoes.equidadeMudou
              ? "Declaro que desenvolvo ações de diversidade no ambiente de trabalho, nos termos do regulamento."
              : "Declaro que desenvolvo ações de equidade entre mulheres e homens no ambiente de trabalho, nos termos do inciso III do art. 60 da Lei nº 14.133/2021 e do Decreto nº 11.430/2023."
          }</p>
          ${par("equidade", "equidade-genero", opcoes.equidade)}
        </div>
        <div class="declaracao">
          <p>Declaro que desenvolvo programa de integridade, nos termos do inciso IV do art. 60 da Lei nº 14.133/2021 e do Decreto nº 12.304/2024.</p>
          ${par("integridade", "programaintegridade", opcoes.integridade)}
        </div>
      </div>
    </div>
    <template class="modelo-do-dialogo">${dialogoDoTermo(opcoes)}</template>
  </section>`;
}

export function telaDaImitacao(itens: ItemDaImitacao[], opcoes: OpcoesDaTela = {}): string {
  const paginas = opcoes.porPagina ? Math.max(1, Math.ceil(itens.length / opcoes.porPagina)) : 0;
  const nav = opcoes.porPagina
    ? `<nav class="paginacao">
        <button type="button" aria-label="Primeira Página" disabled>«</button>
        <button type="button" aria-label="Página Anterior" disabled>‹</button>
        ${Array.from({ length: paginas }, (_, i) => `<button type="button" aria-label="Página ${i + 1}">${i + 1}</button>`).join("")}
        <button type="button" aria-label="Próxima Página"${paginas > 1 ? "" : " disabled"}>›</button>
        <button type="button" aria-label="Última Página"${paginas > 1 ? "" : " disabled"}>»</button>
      </nav>`
    : `<nav><button aria-label="Página 1">1</button><button aria-label="Página 2">2</button></nav>`;
  return `<header><span>Compras.gov.br (imitação)</span><span>3</span><span>mensagens</span></header>
  <main>
    <h1>Cadastrar proposta</h1>
    ${opcoes.declaracoes ? blocoDasDeclaracoes(opcoes.declaracoes) : `<section class="termo"><a>Termo de Aceitação.</a></section>`}
    <div class="itens"${opcoes.porPagina ? ` data-por-pagina="${opcoes.porPagina}"` : ""}>${itens.map(cartaoDaImitacao).join("\n")}</div>
    ${nav}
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
  /** O item só abre com o clique em cima do ícone do botão (não no botão). */
  abremSoNoIcone?: number[];
  /** O item abre quando o botão do mouse desce (mousedown) e ignora o clique. */
  abremNoMousedown?: number[];
  /** O item só abre com Enter no botão. */
  abremSoNoTeclado?: number[];
  /** O Confirmar do diálogo do termo não faz nada. */
  termoNaoConfirma?: boolean;
  /** As caixas do termo não aceitam o clique uma a uma (só "Marcar todas" funciona). */
  caixasTeimosas?: boolean;
  /** O portal não aceita a resposta destas declarações de desempate. */
  desempateSurdo?: ("equidade" | "integridade")[];
  /** O botão de página não troca a página. */
  paginaNaoTroca?: boolean;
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
  const registro = {
    salvos: [] as (CamposDaImitacao & { numero: number })[],
    cliques: [] as string[],
    /** O que foi feito nas declarações e nas páginas: "termo:aceito", "equidade:sim", "pagina:2". */
    declaracoes: [] as string[],
    paginas: [] as number[],
  };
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

  // ---- Termo de Aceitação e declarações de desempate ----
  const aviso = raiz.querySelector(".aviso-do-termo");
  /** O portal só deixa abrir item depois do termo aceito e das declarações escolhidas. */
  const liberado = () => !aviso || aviso.hasAttribute("hidden");
  function refazerAviso() {
    if (!aviso) return;
    const aceito = (raiz.querySelector("#aceite-do-termo") as HTMLInputElement | null)?.checked ?? false;
    const respondidas = ["equidade", "integridade"].every((nome) => raiz.querySelector(`input[type="radio"][name="${nome}"]:checked`) !== null);
    if (aceito && respondidas) aviso.setAttribute("hidden", "");
    else aviso.removeAttribute("hidden");
  }
  const dialogo = () => raiz.querySelector(".modal-do-termo");
  function refazerConfirmar() {
    const modal = dialogo();
    const confirmar = modal?.querySelector('[data-test="btn-aceitar-declaracoes"]') as HTMLButtonElement | null;
    if (!modal || !confirmar) return;
    const caixas = [...modal.querySelectorAll('input[type="checkbox"]')] as HTMLInputElement[];
    confirmar.disabled = !caixas.every((caixa) => caixa.checked);
  }

  // ---- Páginas da lista de itens ----
  const lista = raiz.querySelector(".itens");
  const porPagina = Number(lista?.getAttribute("data-por-pagina") ?? "0");
  const todos = lista ? [...lista.querySelectorAll(".cp-item")] : [];
  const totalDePaginas = porPagina > 0 ? Math.max(1, Math.ceil(todos.length / porPagina)) : 1;
  let pagina = 1;
  function mostrarPagina(n: number) {
    if (!lista || porPagina <= 0) return;
    pagina = Math.min(Math.max(1, n), totalDePaginas);
    for (const cartao of todos) cartao.querySelector(".formulario")?.remove();
    lista.replaceChildren(...todos.slice((pagina - 1) * porPagina, pagina * porPagina));
    const desligar = (rotulo: string, sim: boolean) => {
      const botao = raiz.querySelector(`button[aria-label="${rotulo}"]`) as HTMLButtonElement | null;
      if (botao) botao.disabled = sim;
    };
    desligar("Primeira Página", pagina === 1);
    desligar("Página Anterior", pagina === 1);
    desligar("Próxima Página", pagina === totalDePaginas);
    desligar("Última Página", pagina === totalDePaginas);
  }
  mostrarPagina(1);

  function abrir(cartao: Element) {
    const numero = numeroDe(cartao);
    if (!liberado()) return;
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

  // Portais em que o botão de abrir não responde ao clique simples.
  const alternar = (cartao: Element) => {
    registro.cliques.push(`abrir:${numeroDe(cartao)}`);
    const aberto = cartao.querySelector(".formulario");
    if (aberto) aberto.remove();
    else abrir(cartao);
  };
  for (const [tipo, lista] of [["mousedown", manias.abremNoMousedown], ["keydown", manias.abremSoNoTeclado]] as const) {
    raiz.addEventListener(tipo, (evento) => {
      const botao = (evento.target as Element).closest?.('[data-test="btn-expandir-proposta"]');
      const cartao = botao ? cartaoDe(botao) : null;
      if (!cartao || !tem(lista, numeroDe(cartao))) return;
      if (tipo === "keydown" && (evento as KeyboardEvent).key !== "Enter") return;
      alternar(cartao);
    });
  }

  raiz.addEventListener("click", (evento) => {
    const alvo = evento.target as Element;
    if (!alvo.closest) return;

    // Termo de Aceitação: o link abre o diálogo.
    if (alvo.closest(".link-do-termo")) {
      evento.preventDefault();
      registro.cliques.push("termo:link");
      const modelo = raiz.querySelector("template.modelo-do-dialogo") as HTMLTemplateElement | null;
      if (!modelo || dialogo()) return;
      setTimeout(() => {
        const caixa = documento.createElement("div");
        caixa.innerHTML = modelo.innerHTML;
        const modal = caixa.firstElementChild;
        if (!modal) return;
        if ((raiz.querySelector("#aceite-do-termo") as HTMLInputElement | null)?.checked) {
          // Já aceito: caixas marcadas e travadas, e só o botão Fechar.
          for (const c of modal.querySelectorAll('input[type="checkbox"]')) {
            (c as HTMLInputElement).checked = true;
            (c as HTMLInputElement).disabled = true;
          }
          modal.querySelector(".marcar-todas")?.remove();
          modal.querySelector('[data-test="btn-aceitar-declaracoes"]')?.remove();
        }
        raiz.append(modal);
        registro.declaracoes.push("termo:aberto");
      }, 120);
      return;
    }
    const modal = alvo.closest(".modal-do-termo");
    if (modal) {
      if (alvo.matches('input[type="checkbox"]')) {
        registro.cliques.push("termo:caixa");
        if (manias.caixasTeimosas) evento.preventDefault();
        setTimeout(refazerConfirmar, 0);
        return;
      }
      if (alvo.closest(".marcar-todas")) {
        registro.cliques.push("termo:marcar-todas");
        for (const c of modal.querySelectorAll('input[type="checkbox"]')) (c as HTMLInputElement).checked = true;
        refazerConfirmar();
        return;
      }
      if (alvo.closest(".fechar-termo")) {
        registro.cliques.push("termo:fechar");
        modal.remove();
        return;
      }
      const confirmar = alvo.closest('[data-test="btn-aceitar-declaracoes"]') as HTMLButtonElement | null;
      if (confirmar) {
        registro.cliques.push("termo:confirmar");
        if (confirmar.disabled || manias.termoNaoConfirma) return;
        setTimeout(() => {
          modal.remove();
          const caixa = raiz.querySelector("#aceite-do-termo") as HTMLInputElement | null;
          if (caixa) caixa.checked = true;
          registro.declaracoes.push("termo:aceito");
          refazerAviso();
        }, 200);
      }
      return;
    }
    // Declarações de desempate.
    if (alvo.matches('input[type="radio"][data-test^="btn-declarar-"]')) {
      const nome = (alvo as HTMLInputElement).name as "equidade" | "integridade";
      const resposta = (alvo.getAttribute("data-test") ?? "").includes("-sim-") ? "sim" : "nao";
      registro.cliques.push(`${nome}:${resposta}`);
      if ((manias.desempateSurdo ?? []).includes(nome)) return void evento.preventDefault();
      setTimeout(() => {
        if ((alvo as HTMLInputElement).checked) registro.declaracoes.push(`${nome}:${resposta}`);
        refazerAviso();
      }, 0);
      return;
    }
    if (alvo.closest(".cabecalho-da-sanfona")) {
      registro.cliques.push("sanfona");
      const corpo = raiz.querySelector(".corpo-da-sanfona");
      if (corpo?.hasAttribute("hidden")) corpo.removeAttribute("hidden");
      else corpo?.setAttribute("hidden", "");
      return;
    }
    // Páginas.
    const dePagina = alvo.closest(".paginacao button") as HTMLButtonElement | null;
    if (dePagina) {
      const rotulo = dePagina.getAttribute("aria-label") ?? "";
      registro.cliques.push(`pagina:${rotulo}`);
      if (dePagina.disabled || manias.paginaNaoTroca) return;
      const destino =
        rotulo === "Próxima Página" ? pagina + 1 : rotulo === "Página Anterior" ? pagina - 1 : rotulo === "Primeira Página" ? 1 : rotulo === "Última Página" ? totalDePaginas : Number(rotulo.replace("Página ", ""));
      if (!Number.isInteger(destino)) return;
      // Como no portal: a lista some enquanto a página nova carrega.
      lista?.replaceChildren();
      setTimeout(() => {
        mostrarPagina(destino);
        registro.paginas.push(pagina);
      }, 200);
      return;
    }

    const botao = alvo.closest("button");
    const cartao = botao ? cartaoDe(botao) : null;
    if (!botao || !cartao) return;
    const numero = numeroDe(cartao);

    if (botao.matches('[data-test="botao-icone"]')) return void registro.cliques.push(`icone:${numero}`);
    if (botao.matches('[data-test="btn-expandir-proposta"]')) {
      if (tem(manias.abremNoMousedown, numero) || tem(manias.abremSoNoTeclado, numero)) return;
      if (tem(manias.abremSoNoIcone, numero) && !alvo.matches("i")) return;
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
