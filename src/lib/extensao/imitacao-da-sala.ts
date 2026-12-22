// Imitação da sala de disputa do fornecedor no Compras.gov.br, montada a partir do mapa em
// docs/COMPRASGOV-TELAS.md ("Sala do fornecedor em disputa", lida em 22/12/2026). Serve aos
// testes da extensão: nenhum teste acessa o portal. Os valores são inventados.

export type EtapaDaImitacao = "aberta" | "aleatorio" | "fechada" | "encerrada";

export type ItemDaSalaImitada = {
  numero: number;
  nome: string;
  /** Em que aba o cartão aparece. Item encerrado continua em "em_disputa" até ser retirado. */
  aba: "aguardando" | "em_disputa" | "encerrados";
  /** Só na aba "em_disputa": é o texto de situação que a tela mostra. */
  etapa?: EtapaDaImitacao;
  /** "R$ 1.234,5000" (ou "12,5000 %" em pregão por desconto). */
  melhor?: string;
  meu?: string;
  posicao?: "ganhando" | "perdendo";
  /** "14:22" */
  tempo?: string;
  /** O rótulo do valor: "(unitário)" por padrão. */
  rotulo?: string;
};

export type OpcoesDaSala = {
  /** A aba à vista. */
  aba?: "aguardando" | "em_disputa" | "encerrados";
  /** O indicador de conexão: verde por padrão. */
  conexao?: "verde" | "vermelho" | "sem";
  /** Um grupo de itens: cartão com cartões dentro (não visto no portal; a extensão não lê). */
  grupo?: boolean;
};

const escapar = (texto: string) => texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const SITUACOES: Record<EtapaDaImitacao, string> = {
  aberta: "Etapa aberta",
  aleatorio: "Etapa aberta (aleatório)",
  fechada: "Etapa fechada",
  encerrada: "Disputa Encerrada",
};

export function cartaoDaSala(item: ItemDaSalaImitada): string {
  const etapa = item.aba === "em_disputa" ? (item.etapa ?? "aberta") : null;
  const rotulo = item.rotulo ?? "(unitário)";
  // Na etapa fechada a tela não mostra o polegar; nas outras, mostra.
  const polegar =
    etapa === "fechada" || !item.posicao
      ? ""
      : item.posicao === "ganhando"
        ? `<i class="far fa-thumbs-up cp-fonte-19 cp_verde" title="Ganhando"></i>`
        : `<i class="far fa-thumbs-down cp-fonte-19 cp_vermelho" title="Perdendo"></i>`;
  const relogio =
    (etapa === "aberta" || etapa === "fechada") && item.tempo
      ? `<app-tempo-restante>
          <div class="cp-texto-item cp-valor-responsivo">Tempo restante</div>
          <span class="cp-valor-item"><i class="fas fa-clock cp-icone-relogio"></i>
            <span class="cp-item-bold" data-test="tempo-restante">${item.tempo}</span></span>
        </app-tempo-restante>`
      : "";
  const lance =
    etapa && etapa !== "encerrada"
      ? `<span>Novo lance</span> <span>${rotulo}</span>
         <input class="p-inputtext p-component" data-test="lance" id="${item.numero}" size="15" maxlength="7">
         <small>Intervalo mínimo entre lances: R$ 0,0100</small>
         <button class="br-button p-1" type="button" data-test="btn-enviar-lance"><u>${etapa === "fechada" ? "Enviar lance único" : "Enviar lance"}</u></button>`
      : "";
  const lixeira =
    etapa === "aberta" || etapa === "aleatorio"
      ? `<app-botao-icone data-test="btn-excluir-lance"><button disabled><i class="fa-trash-alt"></i></button></app-botao-icone>`
      : "";
  return `<div class="width-100 cp-itens-disputa cp-item-expansivel p-1 justify-content-around">
    <app-identificacao-e-fase-item>
      <app-identificacao-item>
        <div class="dots cp-item-bold cp-texto-item-08"><span>${item.numero}</span><span class="text-uppercase pl-1">${escapar(item.nome)}</span></div>
      </app-identificacao-item>
      <app-apelido><a class="cp-apelido-item cursor-pointer">&lt; apelido &gt;</a></app-apelido>
      <app-caracteristicas-item><div class="cp-laranja cp-fase-item"></div></app-caracteristicas-item>
      ${etapa ? `<div class="cp-laranja cp-fase-item"><span data-test="situacao-item">${SITUACOES[etapa]}</span></div>` : ""}
    </app-identificacao-e-fase-item>
    ${polegar}
    ${relogio}
    <span>${etapa === "fechada" ? "Melhor valor da etapa aberta" : "Melhor valor"} <span>${rotulo}</span></span>
    <span class="mr-2 mb-half-half">Meu valor <span>${rotulo}</span></span>
    <div class="mb-half-half" data-test="valor-geral"><span>${item.melhor ?? ""}</span></div>
    <div class="mb-half-half cp-valor-item-verde cp-label" data-test="valor-fornec">${item.meu ?? ""}</div>
    ${lixeira}
    ${lance}
    <app-botao-icone data-test="btn-prop-lances"><button class="br-button" type="button" aria-label=""><i class="fa-tasks fas"></i></button></app-botao-icone>
    <app-botao-expandir-item><button class="br-button" data-test="btn-expandir" aria-label="Mostrar detalhes do item" aria-expanded="false"><i class="fas fa-chevron-down"></i></button></app-botao-expandir-item>
  </div>`;
}

const ABAS = [
  { chave: "aguardando", nome: "Aguardando disputa" },
  { chave: "em_disputa", nome: "Em disputa" },
  { chave: "encerrados", nome: "Encerrados" },
] as const;

/** A página inteira: cabeçalho, as três abas (as três no DOM, uma à vista) e os cartões. */
export function salaDaImitacao(itens: ItemDaSalaImitada[], opcoes: OpcoesDaSala = {}): string {
  const aVista = opcoes.aba ?? "em_disputa";
  const conexao = opcoes.conexao ?? "verde";
  const abas = ABAS.map(({ chave, nome }, indice) => {
    // Item encerrado ainda na aba "Em disputa" já conta em "Encerrados".
    const quantos = itens.filter((item) => (chave === "encerrados" ? item.aba === "encerrados" || item.etapa === "encerrada" : item.aba === chave && item.etapa !== "encerrada")).length;
    const ativa = chave === aVista;
    return `<p-tab role="tab" id="pn_id_3_tab_${indice}" class="p-tab${ativa ? " p-tab-active" : ""}" aria-selected="${ativa}">${nome}${quantos > 0 ? ` (${quantos})` : ""}</p-tab>`;
  }).join("");
  const paineis = ABAS.map(({ chave }) => {
    const ativa = chave === aVista;
    const daAba = itens.filter((item) => item.aba === chave);
    const cartoes = daAba.map(cartaoDaSala).join("");
    const conteudo = opcoes.grupo && chave === "em_disputa" ? `<div class="cp-itens-disputa cp-grupo"><span>Grupo 1</span>${cartoes}</div>` : cartoes;
    return `<p-tabpanel class="p-tabpanel${ativa ? " p-tabpanel-active" : ""}"${ativa ? "" : " hidden"}>
      <app-disputa-fornecedor-itens>
        <p-dataview><div class="p-dataview-content">${daAba.length > 0 ? conteudo : "<p>Nenhum item ou grupo a ser apresentado</p>"}</div></p-dataview>
      </app-disputa-fornecedor-itens>
    </p-tabpanel>`;
  }).join("");
  return `<app-root><main class="container-lg">
    <app-disputa-fornecedor>
      <app-cabecalho-disputa-fornecedor>
        <p class="compra">Pregão Eletrônico N° 74/2026</p>
        ${conexao === "sem" ? "" : `<app-situacao-conexao-sistema><img class="w-9" src="assets/img/separator-${conexao}.svg" alt=""></app-situacao-conexao-sistema>`}
        <button class="br-button" type="button" aria-label="Recarregar página">Recarregar</button>
        <p>Abertura de itens em andamento até: 22/12/2026 18:00 (Horário de Brasília)</p>
      </app-cabecalho-disputa-fornecedor>
      <p-tabs><p-tablist>${abas}</p-tablist><p-tabpanels>${paineis}</p-tabpanels></p-tabs>
      <app-compras-resumo-fornecedor><p>Demais compras que estou participando</p></app-compras-resumo-fornecedor>
    </app-disputa-fornecedor>
  </main></app-root>`;
}
