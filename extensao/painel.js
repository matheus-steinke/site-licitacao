// Painel lateral da extensão (etapas 13.2, 13.3 e 13.4):
//   - olha o ENDEREÇO da aba do Compras.gov.br para saber qual pregão está aberto;
//   - pede ao serviço do Licita Saúde a proposta que a empresa preparou para ele;
//   - na tela "Cadastrar proposta", lê os itens que estão à vista e confere com a proposta,
//     aqui mesmo no navegador;
//   - com a proposta marcada como pronta no site, marca o Termo de Aceitação e as declarações
//     de desempate pelo padrão que o responsável pela empresa autorizou em Configurações
//     (nunca troca resposta já marcada, nem aceita termo com texto diferente do autorizado);
//   - cadastra os itens no portal: abre o item, digita os quatro campos, confere e clica em
//     Salvar (13.3), e passa as páginas da lista enquanto faltar item da proposta. Nunca
//     exclui proposta, nunca salva item cujos campos não estejam iguais aos da proposta e
//     não mexe em item que não é da proposta;
//   - avisa ao site quais itens gravou ou conferiu (número do item e um sinal), para o site
//     mostrar "x de y no portal". Nenhum valor, quantidade, marca ou modelo lido do portal sai
//     do navegador;
//   - na sala de disputa (13.4), só lê: mostra a situação de cada item da proposta, o melhor
//     valor, o seu valor, se está ganhando ou perdendo e o piso definido no site. Não dá
//     lance, não clica em nada e não envia ao site nada do que leu na sala.
import { SITE } from "./config.js";
import { agirNaTela } from "./lib/agir-na-tela.js";
import { assinaturaDoItem, camposADigitar, camposDiferentes, depoisDeSalvar, MOTIVOS, planejarItem, totalConfere } from "./lib/cadastrar.js";
import { compararItem, compararProposta } from "./lib/comparar.js";
import { decomporCompra, lerEndereco, PORTAL } from "./lib/compra.js";
import { declaracoesNaTela } from "./lib/declaracoes-na-tela.js";
import { avisosDaDisputa, contarDisputa, montarDisputa, nomeDaAba } from "./lib/disputa.js";
import { declaracoesAMarcar, lerPadrao, linhasDasDeclaracoes, marcarDeclaracoes, pedidoDeDeclaracoes, planejarDeclaracoes, portalEsperaDeclaracoes, VERSAO_DO_TERMO } from "./lib/declaracoes.js";
import {
  codigoCompleto,
  formatarCodigo,
  formatarDataHora,
  formatarQuantidade,
  formatarValor,
  nomeDoNavegador,
  passaDoLimite,
  quantidadeParaDigitar,
  valorParaDigitar,
} from "./lib/formato.js";
import { lerSalaDeDisputa } from "./lib/ler-disputa.js";
import { lerTelaDeProposta } from "./lib/ler-tela.js";
import { assinaturaDaPagina, paraOndeIr } from "./lib/paginas.js";
import { contarNoSite, marcaDoSinal, oQueRegistrar, SINAIS_POR_PEDIDO } from "./lib/registro.js";
import { chamarServico } from "./lib/servico.js";

const VERSAO = chrome.runtime.getManifest().version;
const conteudo = /** @type {HTMLElement} */ (document.getElementById("conteudo"));
const rodape = /** @type {HTMLElement} */ (document.getElementById("rodape"));

/** @type {{ chave: string, empresa: string, pessoa: string } | null} */
let ligacao = null;
/** Cada consulta ganha um número: resposta atrasada de um pregão que já saiu da tela é ignorada. */
let rodada = 0;
/** O que está na tela agora, para não redesenhar sem necessidade. */
let naTela = "";
/**
 * A proposta que está no painel enquanto a aba do portal está em "Cadastrar proposta": é o que
 * a conferência compara com a tela. Qualquer outra tela do painel zera isto.
 * @type {{ abaId: number, compra: string, itens: any[], pronta: boolean, declaracoes: import("./lib/declaracoes.js").Padrao | null } | null}
 */
let conferindo = null;
/** A última conferência desenhada, para só mexer no painel quando algo mudar. */
let conferenciaNaTela = "";
/**
 * A proposta que está no painel enquanto a aba do portal está na sala de disputa (13.4).
 * @type {{ abaId: number, compra: string, itens: any[], pronta: boolean } | null}
 */
let disputando = null;

// ---------------------------------------------------------------------------
// Peças de tela
// ---------------------------------------------------------------------------

/**
 * @param {string} tag
 * @param {Record<string, string | boolean | ((e: Event) => void)>} [atributos]
 * @param {(Node | string | null | undefined | false)[]} [filhos]
 */
function el(tag, atributos = {}, filhos = []) {
  const no = document.createElement(tag);
  for (const [nome, valor] of Object.entries(atributos)) {
    if (typeof valor === "function") no.addEventListener(nome, valor);
    else if (valor === true) no.setAttribute(nome, "");
    else if (valor !== false) no.setAttribute(nome, valor);
  }
  for (const filho of filhos) if (filho) no.append(filho);
  return no;
}

/** @param {(Node | string | null | undefined | false)[]} nos */
function mostrar(...nos) {
  conferindo = null;
  disputando = null;
  disputaNaTela = "";
  ultimaDisputa = null;
  conferenciaNaTela = "";
  pararContagem();
  cadastroNaTela = "";
  declaracoesNaTelaDoPainel = "";
  conteudo.replaceChildren(...nos.filter((n) => !!n).map((n) => (typeof n === "string" ? document.createTextNode(n) : n)));
}

function linkDoSite(caminho, texto) {
  return el("a", { href: `${SITE}${caminho}`, target: "_blank", rel: "noopener" }, [texto]);
}

function avisoSoLe() {
  return el("p", { class: "so-le", "data-testid": "so-le" }, [
    "Com a proposta marcada como pronta no site, a extensão marca as declarações pelo padrão que a empresa autorizou e cadastra no portal só os itens dessa proposta, passando as páginas da lista. Ela nunca exclui proposta, não troca declaração já marcada e não dá lances. Ao site, ela avisa só quais itens gravou ou conferiu, sem nenhum valor lido do portal.",
  ]);
}

function botaoAtualizar() {
  return el("button", { type: "button", class: "pequeno", "data-testid": "atualizar", click: () => void atualizar(true) }, ["Atualizar"]);
}

// ---------------------------------------------------------------------------
// Ligação com a empresa
// ---------------------------------------------------------------------------

async function lerLigacao() {
  const guardado = await chrome.storage.local.get(["chave", "empresa", "pessoa"]);
  ligacao = typeof guardado.chave === "string" && guardado.chave ? { chave: guardado.chave, empresa: guardado.empresa ?? "", pessoa: guardado.pessoa ?? "" } : null;
}

async function esquecerLigacao() {
  // Junto com a chave vai embora o que a extensão anotou dos cadastros feitos.
  const guardado = await chrome.storage.local.get(null);
  await chrome.storage.local.remove(["chave", "empresa", "pessoa", ...Object.keys(guardado).filter((nome) => nome.startsWith("cadastro:") || nome.startsWith("declaracoes:"))]);
  ligacao = null;
}

/** @param {string} [recado] aviso no alto (por exemplo, "este navegador foi desligado") */
function telaDeLigar(recado) {
  naTela = "ligar";
  rodape.hidden = true;
  const erro = el("p", { class: "erro", role: "alert", "data-testid": "erro-de-ligacao", hidden: true });
  const codigo = /** @type {HTMLInputElement} */ (
    el("input", { type: "text", id: "codigo", name: "codigo", autocomplete: "off", spellcheck: "false", inputmode: "text", placeholder: "XXXXX-XXXXX", maxlength: "20", "data-testid": "codigo" })
  );
  const nome = /** @type {HTMLInputElement} */ (
    el("input", { type: "text", id: "nome", name: "nome", maxlength: "60", value: nomeDoNavegador(navigator.userAgent), "data-testid": "nome-do-navegador" })
  );
  const botao = /** @type {HTMLButtonElement} */ (el("button", { type: "submit", class: "principal", disabled: true, "data-testid": "ligar" }, ["Ligar"]));
  codigo.addEventListener("input", () => {
    codigo.value = formatarCodigo(codigo.value);
    botao.disabled = !codigoCompleto(codigo.value);
    erro.hidden = true;
  });

  const formulario = el("form", { class: "caixa", "data-testid": "formulario-de-ligacao" }, [
    el("label", { for: "codigo" }, ["Código de ligação", codigo]),
    el("label", { for: "nome" }, ["Nome deste navegador", nome]),
    el("p", { class: "discreto" }, ["O nome aparece na lista de navegadores ligados, em Configurações."]),
    erro,
    botao,
  ]);
  formulario.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!codigoCompleto(codigo.value)) return;
    botao.disabled = true;
    botao.textContent = "Ligando...";
    const resposta = await chamarServico("ligar", { codigo: codigo.value, nome: nome.value.trim() }, { versao: VERSAO });
    if (resposta.ok && typeof resposta.chave === "string") {
      await chrome.storage.local.set({ chave: resposta.chave, empresa: resposta.empresa ?? "", pessoa: resposta.pessoa ?? "" });
      await lerLigacao();
      await atualizar(true);
      return;
    }
    botao.disabled = false;
    botao.textContent = "Ligar";
    erro.hidden = false;
    erro.textContent =
      resposta.ok === false && resposta.motivo === "codigo"
        ? "Código não aceito. Ele vale 10 minutos e serve uma vez: gere outro em Configurações."
        : resposta.ok === false && resposta.motivo === "versao"
          ? "Esta versão da extensão é antiga. Baixe a nova em Configurações, no site."
          : resposta.ok === false && resposta.motivo === "sem_conexao"
            ? "Sem conexão com o Licita Saúde. Confira a internet e tente de novo."
            : "Não foi possível ligar agora. Tente de novo em instantes.";
  });

  mostrar(
    recado ? el("p", { class: "aviso", role: "status", "data-testid": "recado" }, [recado]) : null,
    el("h1", {}, ["Ligar este navegador à sua empresa"]),
    el("p", {}, [
      "No Licita Saúde, abra ",
      linkDoSite("/configuracoes#extensao", "Configurações > Extensão do navegador"),
      ", clique em “Gerar código de ligação” e digite o código aqui.",
    ]),
    formulario,
    el("p", { class: "discreto" }, ["A extensão nunca pede nem vê a sua senha do gov.br."]),
    avisoSoLe(),
  );
  codigo.focus();
}

function desenharRodape() {
  if (!ligacao) {
    rodape.hidden = true;
    return;
  }
  rodape.hidden = false;
  rodape.replaceChildren(
    el("p", { "data-testid": "ligado-a" }, [`Ligado a ${ligacao.empresa || "sua empresa"}${ligacao.pessoa ? `, por ${ligacao.pessoa}` : ""}.`]),
    el("p", { class: "linha" }, [
      el("button", { type: "button", class: "texto", "data-testid": "desligar-este-navegador", click: () => void desligar() }, ["Desligar este navegador"]),
      el("span", {}, [`versão ${VERSAO}`]),
    ]),
  );
}

async function desligar() {
  if (!ligacao) return;
  if (!window.confirm("Desligar este navegador? A extensão deixa de receber a proposta. Para voltar, é só ligar de novo com outro código.")) return;
  const resposta = await chamarServico("desligar", {}, { chave: ligacao.chave, versao: VERSAO });
  // "chave" quer dizer que já estava desligado no site: o efeito é o mesmo.
  if (resposta.ok || resposta.motivo === "chave") {
    await esquecerLigacao();
    telaDeLigar("Navegador desligado.");
    return;
  }
  window.alert("Não foi possível desligar agora. Tente de novo, ou desligue em Configurações, no site.");
}

// ---------------------------------------------------------------------------
// O pregão aberto e a proposta
// ---------------------------------------------------------------------------

/** A aba do Compras.gov.br desta janela: a que está à vista ou, se não, a usada por último. */
async function abaDoPortal() {
  const abas = await chrome.tabs.query({ url: `${PORTAL}*`, currentWindow: true });
  if (abas.length === 0) return null;
  return abas.find((aba) => aba.active) ?? abas.sort((a, b) => (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0))[0];
}

/**
 * @param {string} titulo
 * @param {(Node | string | null | false)[]} corpo
 * @param {string} situacao
 */
function telaSimples(titulo, corpo, situacao) {
  mostrar(
    el("div", { class: "linha" }, [el("h1", { "data-testid": "titulo" }, [titulo]), botaoAtualizar()]),
    el("div", { class: "caixa", "data-testid": "situacao", "data-situacao": situacao }, corpo),
    avisoSoLe(),
  );
}

/** @param {{ modalidade?: string, numero?: string | number, ano?: number, unidade?: string, orgao?: string } | undefined} licitacao */
function nomeDaLicitacao(licitacao, compra) {
  if (licitacao?.numero) {
    const numero = String(licitacao.numero).replace(/^0+(?=\d)/, "");
    return `${licitacao.modalidade ?? "Compra"} ${numero}/${licitacao.ano ?? ""}`.trim();
  }
  return decomporCompra(compra)?.rotulo ?? "Licitação";
}

function copiar(valor, botao) {
  navigator.clipboard.writeText(valor).then(
    () => {
      botao.textContent = "Copiado";
      setTimeout(() => (botao.textContent = "Copiar"), 1500);
    },
    () => {
      botao.textContent = "Não copiou";
      setTimeout(() => (botao.textContent = "Copiar"), 1500);
    },
  );
}

/**
 * Uma linha "rótulo: valor [Copiar]". O que se copia é o valor do jeito que o portal aceita.
 * @param {string} rotulo
 * @param {string} exibido
 * @param {string} paraCopiar
 * @param {string} nomeDoCampo
 */
function linhaDoCampo(rotulo, exibido, paraCopiar, nomeDoCampo) {
  const botao = /** @type {HTMLButtonElement} */ (el("button", { type: "button", class: "pequeno", "aria-label": `Copiar ${rotulo.toLowerCase()}` }, ["Copiar"]));
  botao.addEventListener("click", () => copiar(paraCopiar, botao));
  return [el("dt", {}, [rotulo]), el("dd", { "data-campo": nomeDoCampo }, [exibido || "(em branco)"]), paraCopiar ? botao : el("span")];
}

/** @param {{ numero: number, descricao?: string, quantidade?: number, valor_unitario?: number, marca_fabricante?: string, modelo?: string }} item */
function cartaoDoItem(item) {
  const notas = [];
  if (passaDoLimite(item.marca_fabricante)) notas.push(`Marca/fabricante com ${[...String(item.marca_fabricante).trim()].length} caracteres: no portal cabem 50.`);
  if (passaDoLimite(item.modelo)) notas.push(`Modelo/versão com ${[...String(item.modelo).trim()].length} caracteres: no portal cabem 50.`);
  return el("li", { class: "item", "data-testid": "item-da-proposta", "data-item": String(item.numero) }, [
    el("h2", {}, [`Item ${item.numero}`]),
    item.descricao ? el("p", { class: "descricao" }, [item.descricao]) : null,
    el("dl", { class: "campos" }, [
      ...linhaDoCampo("Quantidade", formatarQuantidade(item.quantidade), quantidadeParaDigitar(item.quantidade), "quantidade"),
      ...linhaDoCampo("Valor unitário", formatarValor(item.valor_unitario), valorParaDigitar(item.valor_unitario), "valor"),
      ...linhaDoCampo("Marca/fabricante", item.marca_fabricante ?? "", item.marca_fabricante ?? "", "marca"),
      ...linhaDoCampo("Modelo/versão", item.modelo ?? "", item.modelo ?? "", "modelo"),
      ...notas.map((nota) => el("p", { class: "nota", "data-testid": "nota-do-item" }, [nota])),
    ]),
    // Preenchido pela conferência com a tela do portal.
    el("div", { class: "conferido", "data-testid": "conferencia-do-item", hidden: true }),
    // Preenchido pelo cadastro no portal.
    el("div", { class: "conferido cadastro-do-item", "data-testid": "cadastro-do-item", hidden: true }),
  ]);
}

// ---------------------------------------------------------------------------
// Conferência com a tela do portal (feita aqui, no navegador)
// ---------------------------------------------------------------------------

const varios = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

/**
 * O que dizer de um item, e em que tom.
 * @param {import("./lib/comparar.js").ItemComparado} c
 * @param {boolean} haDuvida a página tem cartões que a extensão não reconheceu
 * @returns {{ tom: "ok" | "ruim" | "atencao" | "neutro", linhas: (string | null)[] }}
 */
function textoDaConferencia(c, haDuvida) {
  const salvo = c.meuValor ? `R$ ${c.meuValor}` : "";
  switch (c.situacao) {
    case "fora_da_pagina":
      // Com cartão não reconhecido na página, não dá para afirmar que o item não está nela.
      return haDuvida
        ? { tom: "atencao", linhas: ["Não achei este item entre os cartões que reconheci nesta página: confira à mão."] }
        : { tom: "neutro", linhas: ["Não está nesta página do portal."] };
    case "sem_proposta":
      return { tom: "neutro", linhas: ["Ainda sem proposta no portal."] };
    case "valor_confere":
      return { tom: "ok", linhas: [`Valor igual ao que está no portal (${salvo}).`, "Abra o item no portal para conferir quantidade, marca e modelo."] };
    case "valor_diferente":
      return { tom: "ruim", linhas: [`Valor diferente: no portal está ${salvo}.`] };
    case "igual":
      return {
        tom: "ok",
        linhas: [
          "Os campos abertos na tela estão iguais aos da proposta.",
          c.salvoConfere ? `O valor salvo no portal também é igual (${salvo}).` : "Não vi o valor salvo deste item na tela: confira se ele foi salvo.",
        ],
      };
    case "diferente": {
      const diferentes = c.campos.filter((campo) => !campo.igual);
      if (diferentes.length === 0) {
        return { tom: "ruim", linhas: [`Os campos abertos na tela estão iguais aos da proposta, mas o valor salvo no portal é ${salvo}. Falta salvar o item.`] };
      }
      return {
        tom: "ruim",
        linhas: [
          "Diferença nos campos abertos na tela:",
          ...diferentes.map((campo) => `${campo.rotulo}: na tela está ${campo.noPortal.trim() ? `“${campo.noPortal.trim()}”` : "em branco"}.`),
          c.salvoConfere === false ? `Valor salvo no portal: ${salvo} (diferente).` : null,
        ],
      };
    }
    default:
      return { tom: "atencao", linhas: ["Não consegui ler este item na tela do portal."] };
  }
}

/**
 * O quadro do alto: o resumo da página do portal.
 * @param {ReturnType<typeof compararProposta> | null} resultado nulo quando a tela não pôde ser lida
 * @returns {{ estado: string, nos: Node[] }}
 */
function resumoDaConferencia(resultado) {
  const titulo = el("h2", {}, ["Conferência com a tela do portal"]);
  const p = (texto, classe = "") => el("p", classe ? { class: classe } : {}, [texto]);
  if (!resultado) {
    return { estado: "sem_leitura", nos: [titulo, p("Não consegui ler a tela do portal agora. Recarregue a página do portal e clique em Atualizar. A proposta abaixo continua valendo.")] };
  }
  if (resultado.telaVazia) {
    return { estado: "sem_itens", nos: [titulo, p("Ainda não encontrei os itens na tela do portal. Se a lista de itens já está à vista, a extensão não reconheceu esta tela: confira à mão.")] };
  }
  const { resumo, soNoPortal, naoReconhecidos } = resultado;
  const total = resultado.itens.length;
  if (resumo.naPagina === 0 && soNoPortal.length === 0 && naoReconhecidos > 0) {
    return {
      estado: "nao_reconhecida",
      nos: [titulo, p(`Não reconheci os itens desta página do portal (${varios(naoReconhecidos, "cartão", "cartões")}). Aqui a conferência não funciona: confira à mão.`)],
    };
  }

  const contas = [
    resumo.conferem > 0 && el("li", { class: "ok" }, [`${varios(resumo.conferem, "item", "itens")} sem diferença`]),
    resumo.diferentes > 0 && el("li", { class: "ruim" }, [`${varios(resumo.diferentes, "item", "itens")} com diferença`]),
    resumo.semProposta > 0 && el("li", {}, [`${varios(resumo.semProposta, "item", "itens")} ainda sem proposta no portal`]),
    resumo.naoLidos > 0 && el("li", { class: "atencao" }, [`${varios(resumo.naoLidos, "item", "itens")} que não consegui ler`]),
  ].filter(Boolean);
  return {
    estado: "conferida",
    nos: [
      titulo,
      p(resumo.naPagina === 0 ? "Nenhum item da proposta está nesta página do portal." : `Nesta página do portal: ${resumo.naPagina} de ${varios(total, "item", "itens")} da proposta.`),
      contas.length > 0 ? el("ul", { class: "contas" }, contas) : null,
      resumo.foraDaPagina > 0 ? p(`O portal mostra os itens em páginas: ${resumo.foraDaPagina === 1 ? "o outro item está" : `os outros ${resumo.foraDaPagina} estão`} em outra página. Ao cadastrar, a extensão passa as páginas sozinha.`) : null,
      soNoPortal.length > 0
        ? el("p", { class: "atencao", "data-testid": "so-no-portal" }, [
            `No portal há proposta ${soNoPortal.length === 1 ? "no item" : "nos itens"} ${soNoPortal.join(", ")}, que não ${soNoPortal.length === 1 ? "entra" : "entram"} na proposta do site.`,
          ])
        : null,
      naoReconhecidos > 0 ? p(`Não reconheci ${varios(naoReconhecidos, "cartão", "cartões")} desta página: confira à mão.`, "atencao") : null,
      resumo.conferem > 0 ? p("Com o item fechado no portal só dá para conferir o valor. Campo de item aberto é o que está digitado na tela, que pode ainda não estar salvo.", "discreto") : null,
      p("A conferência é feita neste navegador. Nenhum valor da tela do portal é enviado ao Licita Saúde.", "discreto"),
    ].filter((no) => !!no),
  };
}

/** @param {ReturnType<typeof compararProposta> | null} resultado */
function desenharConferencia(resultado) {
  const assinatura = JSON.stringify(resultado);
  if (assinatura === conferenciaNaTela) return;
  conferenciaNaTela = assinatura;

  const quadro = conteudo.querySelector('[data-testid="conferencia"]');
  if (quadro) {
    const { estado, nos } = resumoDaConferencia(resultado);
    quadro.setAttribute("data-estado", estado);
    quadro.replaceChildren(...nos);
  }
  // Tela sem itens ou toda sem reconhecer: nenhum item recebe marca.
  const reconhecida = !!resultado && !resultado.telaVazia && quadro?.getAttribute("data-estado") !== "nao_reconhecida";
  const haDuvida = !!resultado && resultado.naoReconhecidos > 0;
  const comparados = new Map((reconhecida && resultado ? resultado.itens : []).map((c) => [String(c.numero), c]));
  for (const cartao of conteudo.querySelectorAll('[data-testid="item-da-proposta"]')) {
    const bloco = /** @type {HTMLElement | null} */ (cartao.querySelector('[data-testid="conferencia-do-item"]'));
    if (!bloco) continue;
    const comparado = comparados.get(cartao.getAttribute("data-item") ?? "");
    if (!comparado) {
      bloco.hidden = true;
      bloco.removeAttribute("data-conferencia");
      bloco.replaceChildren();
      continue;
    }
    const { tom, linhas } = textoDaConferencia(comparado, haDuvida);
    bloco.hidden = false;
    bloco.className = `conferido ${tom}`;
    bloco.setAttribute("data-conferencia", comparado.situacao);
    bloco.replaceChildren(...linhas.filter(Boolean).map((linha) => el("p", {}, [linha])));
  }
}

let lendoATela = false;

/** Lê os itens à vista na aba do portal e confere com a proposta do painel. Só lê. */
async function conferir() {
  const alvo = conferindo;
  if (!alvo || lendoATela || document.visibilityState !== "visible") return;
  lendoATela = true;
  /** @type {ReturnType<typeof lerTelaDeProposta> | null} */
  let lido = null;
  let mesmaTela = true;
  try {
    const naMesmaTela = async () => {
      const endereco = lerEndereco((await chrome.tabs.get(alvo.abaId)).url);
      return endereco.compra === alvo.compra && endereco.tela === "proposta";
    };
    // Confere o endereço antes e depois: leitura feita no meio de uma troca de tela não vale.
    if (await naMesmaTela()) {
      const [resultado] = await chrome.scripting.executeScript({ target: { tabId: alvo.abaId }, func: lerTelaDeProposta });
      const veio = resultado?.result;
      if (veio && Array.isArray(veio.cartoes) && (await naMesmaTela())) lido = veio;
      else if (veio) mesmaTela = false;
    } else {
      mesmaTela = false;
    }
  } catch {
    lido = null;
  } finally {
    lendoATela = false;
  }
  // A aba saiu desta tela: o painel já vai se atualizar pelo aviso da aba.
  if (conferindo !== alvo || !mesmaTela) return;
  desenharConferencia(lido ? compararProposta(alvo.itens, lido) : null);
  if (lido) {
    ultimaLeitura = lido;
    // O termo e as declarações de desempate, na mesma tela.
    const declaracoes = await naAba(alvo, declaracoesNaTela, [pedidoDeDeclaracoes("ler")]);
    if (conferindo !== alvo) return;
    ultimasDeclaracoes = declaracoes?.lido ?? null;
    desenharDeclaracoes();
    desenharCadastro();
    talvezComecar();
    void enviarRegistros(alvo);
  }
}

// ---------------------------------------------------------------------------
// Cadastro no portal (13.3): abrir o item, digitar, conferir e salvar
// ---------------------------------------------------------------------------

/** A última leitura da tela do portal, para decidir o que falta cadastrar. */
let ultimaLeitura = /** @type {ReturnType<typeof lerTelaDeProposta> | null} */ (null);
/** O que está desenhado do cadastro, para só mexer quando mudar. */
let cadastroNaTela = "";
/** A última leitura do termo e das declarações de desempate na tela do portal. */
let ultimasDeclaracoes = /** @type {import("./lib/declaracoes-na-tela.js").DeclaracoesLidas | null} */ (null);
let declaracoesNaTelaDoPainel = "";

const cadastro = {
  /** @type {"parado" | "contando" | "cadastrando"} */
  fase: "parado",
  segundos: 0,
  relogio: 0,
  /** Cada passada tem um número: uma passada antiga, interrompida, não mexe no estado da nova. */
  passada: 0,
  /** Número do item que está sendo cadastrado agora. */
  itemAtual: /** @type {number | null} */ (null),
  /** Pregões em que a pessoa cancelou ou pausou: só volta com "Cadastrar agora". */
  pausados: /** @type {Set<string>} */ (new Set()),
  /** Pregões em que o portal gravou um valor diferente do enviado: para tudo até a pessoa mandar seguir. */
  travados: /** @type {Map<string, string>} */ (new Map()),
  /** Itens que não deu para cadastrar nesta sessão do painel: não são tentados de novo sozinhos. */
  pendentes: /** @type {Map<string, { motivo: string, detalhe: string }>} */ (new Map()),
  /** O que a extensão já cadastrou do pregão que está no painel (cópia do que fica guardado). */
  compra: "",
  registros: /** @type {Record<string, import("./lib/registro.js").RegistroLocal>} */ ({}),
  /** As declarações que a extensão marcou neste pregão (cópia do que fica guardado). */
  declaracoes: /** @type {Partial<Record<import("./lib/declaracoes.js").Declaracao, { em: string, resposta?: string }>>} */ ({}),
  /** Declarações que não deu para marcar nesta sessão do painel ("compra:qual"): não são tentadas de novo sozinhas. */
  declaracoesPendentes: /** @type {Map<string, { motivo: string, detalhe: string }>} */ (new Map()),
  /** A declaração que está sendo marcada agora. */
  marcando: /** @type {import("./lib/declaracoes.js").Declaracao | null} */ (null),
  /** Para que lado a página do portal está sendo passada agora. */
  mudandoDePagina: /** @type {"proxima" | "anterior" | null} */ (null),
  /**
   * Itens que a extensão já teve à vista numa página e não cadastrou ("compra:numero:assinatura"),
   * por não ter conseguido ler o cartão, por exemplo. Não volta sozinha à página deles: sem
   * isso, dois itens assim em páginas diferentes a fariam ir e voltar sem parar.
   */
  vistos: /** @type {Set<string>} */ (new Set()),
  /** Itens da proposta que não apareceram em nenhuma página percorrida, por pregão. */
  naoAchados: /** @type {Map<string, Set<number>>} */ (new Map()),
  /** Por que a extensão parou de passar as páginas, por pregão, e em que página foi: enquanto a página for a mesma, não tenta de novo sozinha. */
  avisoDePagina: /** @type {Map<string, { texto: string, pagina: string }>} */ (new Map()),
  /** Pregões em que a pessoa mandou tentar os itens mesmo com o portal esperando as declarações. */
  forcados: /** @type {Set<string>} */ (new Set()),
};

/** O aviso ao site do que foi cadastrado (entrega 3 da 13.3). */
const noSite = {
  enviando: false,
  /** Depois de uma falha, só tenta de novo a partir deste instante. */
  esperarAte: 0,
  falhas: 0,
  /** Itens que a leitura anterior viu como mudados no portal ("numero:selo"). */
  mudancasVistas: /** @type {Set<string>} */ (new Set()),
};

const pausa = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
const chaveDoPendente = (compra, item) => `${compra}:${item.numero}:${assinaturaDoItem(item)}`;

function pararContagem() {
  clearInterval(cadastro.relogio);
  if (cadastro.fase === "contando") cadastro.fase = "parado";
}

async function carregarRegistros(compra) {
  const nome = `cadastro:${compra}`;
  const dasDeclaracoes = `declaracoes:${compra}`;
  const guardado = await chrome.storage.local.get([nome, dasDeclaracoes]);
  cadastro.compra = compra;
  cadastro.registros = guardado[nome] && typeof guardado[nome] === "object" ? guardado[nome] : {};
  cadastro.declaracoes = guardado[dasDeclaracoes] && typeof guardado[dasDeclaracoes] === "object" ? guardado[dasDeclaracoes] : {};
  noSite.mudancasVistas = new Set();
  noSite.esperarAte = 0;
  noSite.falhas = 0;
}

async function anotarCadastro(compra, item, dados) {
  cadastro.registros = { ...cadastro.registros, [String(item.numero)]: { assinatura: assinaturaDoItem(item), em: new Date().toISOString(), ...dados } };
  await chrome.storage.local.set({ [`cadastro:${compra}`]: cadastro.registros });
}

async function anotarDeclaracao(compra, qual, dados) {
  cadastro.declaracoes = { ...cadastro.declaracoes, [qual]: { em: new Date().toISOString(), ...dados } };
  await chrome.storage.local.set({ [`declaracoes:${compra}`]: cadastro.declaracoes });
}

/**
 * Avisa ao site o que a extensão gravou ou conferiu no portal. Vai só o número do item, o selo
 * que o site deu e o sinal; nenhum valor. Chamada depois de cada leitura da tela, com o
 * cadastro parado, para não falar de um item no meio da gravação.
 * @param {NonNullable<typeof conferindo>} alvo
 */
async function enviarRegistros(alvo) {
  if (!ligacao || noSite.enviando || conferindo !== alvo || cadastro.fase !== "parado" || cadastro.compra !== alvo.compra) return;
  if (Date.now() < noSite.esperarAte) return;
  const linhas = planoDaPagina(alvo).map((linha) => ({ ...linha, registro: cadastro.registros[String(linha.item.numero)] }));
  const { enviar, mudancasVistas } = oQueRegistrar(linhas, noSite.mudancasVistas);
  noSite.mudancasVistas = mudancasVistas;
  if (enviar.length === 0) return;

  const lote = enviar.slice(0, SINAIS_POR_PEDIDO);
  /** Os registros de que este lote fala: se um deles mudar no meio, a marca não é posta. */
  const enviados = new Map(lote.map((sinal) => [String(sinal.numero), cadastro.registros[String(sinal.numero)]]));
  noSite.enviando = true;
  try {
    const resposta = await chamarServico("registrar", { compra: alvo.compra, itens: lote }, { chave: ligacao.chave, versao: VERSAO });
    if (!resposta.ok || resposta.situacao !== "registrado") {
      // Sem conexão, serviço fora do ar ou proposta que saiu do lugar: tenta de novo mais tarde.
      noSite.falhas += 1;
      noSite.esperarAte = Date.now() + Math.min(30_000 * 2 ** (noSite.falhas - 1), 600_000);
      return;
    }
    noSite.falhas = 0;
    noSite.esperarAte = 0;
    if (cadastro.compra !== alvo.compra) return;
    const registros = { ...cadastro.registros };
    let mudou = false;
    for (const sinal of lote) {
      const nome = String(sinal.numero);
      if (registros[nome] && registros[nome] === enviados.get(nome)) {
        registros[nome] = { ...registros[nome], noSite: marcaDoSinal(sinal) };
        mudou = true;
      }
    }
    if (!mudou) return;
    cadastro.registros = registros;
    await chrome.storage.local.set({ [`cadastro:${alvo.compra}`]: registros });
    if (conferindo === alvo) desenharCadastro();
  } finally {
    noSite.enviando = false;
  }
}

/** O que falta fazer com cada item da proposta, pela última leitura da tela. */
function planoDaPagina(alvo) {
  const porNumero = new Map((ultimaLeitura?.cartoes ?? []).map((cartao) => [cartao.numero, cartao]));
  return alvo.itens.map((item) => {
    const cartao = porNumero.get(item.numero);
    const plano = planejarItem(item, cartao, cadastro.registros[String(item.numero)]);
    const pendente = cadastro.pendentes.get(chaveDoPendente(alvo.compra, item));
    return { item, cartao, plano, pendente };
  });
}

const chaveDaDeclaracao = (compra, qual) => `${compra}:${qual}`;

/** O que a última leitura diz das declarações: o plano, o que a extensão ainda marca e se o portal está esperando. */
function situacaoDasDeclaracoes(alvo) {
  const plano = ultimasDeclaracoes ? planejarDeclaracoes(alvo.declaracoes, ultimasDeclaracoes) : null;
  const aMarcar = plano && alvo.pronta ? declaracoesAMarcar(plano, (qual) => cadastro.declaracoesPendentes.has(chaveDaDeclaracao(alvo.compra, qual))) : [];
  return { plano, aMarcar, esperando: portalEsperaDeclaracoes(ultimasDeclaracoes) };
}

/** Itens da proposta que não estão na página aberta e que a extensão ainda não cadastrou. */
function itensDeOutrasPaginas(alvo) {
  const naoAchados = cadastro.naoAchados.get(alvo.compra);
  return planoDaPagina(alvo)
    .filter((linha) => !linha.cartao && !linha.pendente && linha.plano.fazer === "nada" && linha.plano.estado === "fora_da_pagina")
    .filter((linha) => cadastro.registros[String(linha.item.numero)]?.assinatura !== assinaturaDoItem(linha.item))
    .filter((linha) => !cadastro.vistos.has(chaveDoPendente(alvo.compra, linha.item)))
    .map((linha) => linha.item.numero)
    .filter((numero) => !naoAchados?.has(numero));
}

/** Para que lado a extensão passaria a página agora (nulo: não há por que, ou não há como). */
function proximaPagina(alvo) {
  if (!ultimaLeitura) return null;
  return paraOndeIr(itensDeOutrasPaginas(alvo), ultimaLeitura.cartoes.map((cartao) => cartao.numero), ultimaLeitura.paginas ?? { proxima: "sem", anterior: "sem" });
}

/** Roda uma função na aba do portal, só se ela continua na mesma tela do mesmo pregão. */
async function naAba(alvo, func, args = []) {
  try {
    if (conferindo !== alvo) return null;
    const endereco = lerEndereco((await chrome.tabs.get(alvo.abaId)).url);
    if (endereco.compra !== alvo.compra || endereco.tela !== "proposta") return null;
    const [resultado] = await chrome.scripting.executeScript({ target: { tabId: alvo.abaId }, func, args });
    return resultado?.result ?? null;
  } catch {
    return null;
  }
}

const agir = (alvo, pedido) => naAba(alvo, agirNaTela, [pedido]).then((r) => r ?? { ok: false, motivo: "erro" });
const lerAgora = (alvo) => naAba(alvo, lerTelaDeProposta);
const cartaoDe = (tela, numero) => tela?.cartoes?.find((cartao) => cartao.numero === numero);

/** Relê a tela até a condição devolver algo, ou o tempo acabar. */
async function esperarNaTela(alvo, condicao, limite) {
  const fim = Date.now() + limite;
  for (;;) {
    const tela = await lerAgora(alvo);
    const achou = tela ? condicao(tela) : null;
    if (achou) return achou;
    if (Date.now() >= fim || conferindo !== alvo) return null;
    await pausa(300);
  }
}

/**
 * Cadastra um item: abre, digita o que está diferente, confere e salva.
 * @returns {Promise<{ tipo: "feito" | "igual" | "pendente" | "divergente", motivo?: string, detalhe?: string, antes?: string | null, salvo?: string | null }>}
 */
async function cadastrarItem(alvo, item) {
  const numero = item.numero;
  const pendente = (motivo, detalhe = "") => ({ tipo: /** @type {const} */ ("pendente"), motivo, detalhe });
  const desistir = async (motivo, detalhe = "") => {
    // Deixa o item como estava: desfaz o que foi digitado e fecha.
    await agir(alvo, { acao: "desfazer", numero });
    await pausa(200);
    await agir(alvo, { acao: "fechar", numero });
    return pendente(motivo, detalhe);
  };

  const antes = cartaoDe(await lerAgora(alvo), numero);
  if (!antes) return pendente("item_nao_encontrado");
  const valorAntes = antes.meuValor ?? null;

  // 1. Abrir.
  //    Duas tentativas: clicar como o mouse e, se o item não abrir, pelo teclado.
  const estaAberto = (tela) => (cartaoDe(tela, numero)?.campos ? cartaoDe(tela, numero) : null);
  let abriu = await agir(alvo, { acao: "abrir", numero });
  if (!abriu.ok) return pendente(abriu.motivo ?? "erro");
  let aberto = await esperarNaTela(alvo, estaAberto, 4000);
  if (!aberto) {
    abriu = await agir(alvo, { acao: "abrir", numero, modo: "teclado" });
    if (abriu.ok) aberto = await esperarNaTela(alvo, estaAberto, 4000);
  }
  if (!aberto) {
    // Como o botão é feito (só marcas e classes, nenhum texto da tela), para o suporte.
    const descrito = await agir(alvo, { acao: "descrever", numero });
    return pendente("nao_abriu", descrito.descricao ? `detalhe técnico para o suporte: ${descrito.descricao}` : "");
  }

  // 2. Digitar o que está diferente. Duas tentativas: trocar o valor do campo e, se a tela
  //    não aceitar, digitar como no teclado.
  if (camposDiferentes(item, aberto).length === 0) {
    const comparado = compararItem(item, aberto);
    if (comparado.salvoConfere === true) {
      // Já está no portal exatamente como na proposta: nada a gravar.
      await agir(alvo, { acao: "fechar", numero });
      return { tipo: "igual" };
    }
  } else {
    let diferentes = camposDiferentes(item, aberto);
    for (const modo of /** @type {const} */ (["valor", "teclado"])) {
      const digitou = await agir(alvo, { acao: "preencher", numero, campos: camposADigitar(item, aberto), modo });
      if (!digitou.ok) return desistir(digitou.motivo ?? "erro");
      await pausa(350);
      const relido = cartaoDe(await lerAgora(alvo), numero);
      if (!relido?.campos) return desistir("tela_mudou");
      aberto = relido;
      diferentes = camposDiferentes(item, aberto);
      if (diferentes.length === 0) break;
    }
    if (diferentes.length > 0) {
      return desistir("nao_aceitou", diferentes.map((campo) => `${campo.rotulo} ficou “${campo.noPortal}”`).join("; "));
    }
  }

  // 3. A tela entendeu? O valor total que ela calcula tem de bater com quantidade x valor.
  if (totalConfere(item, aberto) === false) {
    const acertou = await esperarNaTela(alvo, (tela) => (cartaoDe(tela, numero)?.campos && totalConfere(item, cartaoDe(tela, numero)) !== false ? cartaoDe(tela, numero) : null), 2500);
    if (!acertou) return desistir("total_diferente", `a tela mostra R$ ${aberto.valorTotal}`);
    aberto = acertou;
    if (camposDiferentes(item, aberto).length > 0) return desistir("tela_mudou");
  }

  // 4. Salvar. Antes, espera sumir o aviso de sucesso do item anterior, para não confundir.
  await esperarNaTela(alvo, (tela) => (tela.sucesso ? null : tela), 5000);
  const salvou = await agir(alvo, { acao: "salvar", numero });
  if (!salvou.ok) return desistir(salvou.motivo ?? "erro");

  // 5. Conferir o que o portal mostra como salvo.
  let viuSucesso = false;
  let desfecho = /** @type {ReturnType<typeof depoisDeSalvar>} */ ("aguardando");
  let depois = /** @type {import("./lib/ler-tela.js").CartaoLido | undefined} */ (undefined);
  const fim = Date.now() + 12000;
  while (Date.now() < fim && conferindo === alvo) {
    await pausa(300);
    const tela = await lerAgora(alvo);
    if (!tela) continue;
    viuSucesso = viuSucesso || tela.sucesso;
    depois = cartaoDe(tela, numero);
    desfecho = depoisDeSalvar(item, depois, { valorAntes, viuSucesso });
    if (desfecho !== "aguardando") break;
  }
  if (desfecho === "divergente") return { tipo: "divergente", salvo: depois?.meuValor ?? null };
  if (desfecho !== "confirmado") return pendente("nao_confirmou");
  if (depois?.aberto) await agir(alvo, { acao: "fechar", numero });
  return { tipo: "feito", antes: valorAntes };
}

/**
 * Passa pelos itens da página, um por vez.
 * @param {NonNullable<typeof conferindo>} alvo
 * @param {Set<number> | null} soEstes quando a pessoa pediu para gravar de novo itens específicos
 */
async function cadastrarPagina(alvo, soEstes = null) {
  if (cadastro.fase === "cadastrando" || conferindo !== alvo || !alvo.pronta || !ligacao) return;
  pararContagem();
  const minha = ++cadastro.passada;
  cadastro.fase = "cadastrando";
  cadastro.itemAtual = null;
  desenharCadastro();
  try {
    // A proposta pode ter mudado no site desde que o painel a buscou: confere antes de gravar.
    const resposta = await chamarServico("proposta", { compra: alvo.compra }, { chave: ligacao.chave, versao: VERSAO });
    const frescos = resposta.ok && resposta.situacao === "pronta" && Array.isArray(resposta.proposta?.itens) ? resposta.proposta.itens : null;
    if (cadastro.passada !== minha) return;
    if (!frescos || JSON.stringify(frescos) !== JSON.stringify(alvo.itens) || JSON.stringify(lerPadrao(resposta.declaracoes)) !== JSON.stringify(alvo.declaracoes)) {
      // Mudou (a proposta, o padrão das declarações, ou deixou de estar pronta): mostra o de
      // agora, sem gravar nem marcar nada.
      cadastro.fase = "parado";
      if (conferindo === alvo) void atualizar(true);
      return;
    }

    // Antes dos itens: o termo e as declarações de desempate, pelo padrão da empresa.
    if (!soEstes) {
      await marcarAsDeclaracoes(alvo, minha);
      if (conferindo !== alvo || cadastro.passada !== minha || cadastro.pausados.has(alvo.compra)) return;
      // O portal não abre item enquanto espera o termo e as declarações: não adianta tentar.
      if (portalEsperaDeclaracoes(ultimasDeclaracoes) && !cadastro.forcados.has(alvo.compra)) return;
    }

    let trocasDePagina = 0;
    paginas: for (;;) {
    let parou = false;
    for (const item of [...alvo.itens].sort((a, b) => a.numero - b.numero)) {
      if (conferindo !== alvo || cadastro.pausados.has(alvo.compra)) {
        parou = true;
        break;
      }
      ultimaLeitura = (await lerAgora(alvo)) ?? ultimaLeitura;
      const cartao = cartaoDe(ultimaLeitura, item.numero);
      const chave = chaveDoPendente(alvo.compra, item);
      let plano;
      if (soEstes) {
        if (!soEstes.has(item.numero)) continue;
        // Pedido da pessoa: vale como primeira passada, sem olhar o que já foi anotado.
        plano = planejarItem(item, cartao, undefined);
      } else {
        if (cadastro.pendentes.has(chave)) continue;
        plano = planejarItem(item, cartao, cadastro.registros[String(item.numero)]);
      }
      if (plano.fazer !== "cadastrar") continue;

      cadastro.itemAtual = item.numero;
      cadastro.pendentes.delete(chave);
      desenharCadastro();
      const resultado = await cadastrarItem(alvo, item);
      // A tela do painel mudou no meio (outro pregão, Atualizar): o que não foi confirmado
      // não vira pendência; a próxima passada olha de novo.
      if ((conferindo !== alvo || cadastro.passada !== minha) && resultado.tipo === "pendente") {
        parou = true;
        break;
      }
      if (resultado.tipo === "feito") {
        const substituiu = resultado.antes && compararItem(item, { numero: item.numero, situacao: "com_proposta", meuValor: resultado.antes, aberto: false, campos: null }).situacao === "valor_diferente" ? resultado.antes : null;
        await anotarCadastro(alvo.compra, item, { substituiu });
      } else if (resultado.tipo === "igual") {
        await anotarCadastro(alvo.compra, item, { substituiu: null, conferido: true });
      } else if (resultado.tipo === "pendente") {
        cadastro.pendentes.set(chave, { motivo: resultado.motivo ?? "erro", detalhe: resultado.detalhe ?? "" });
      } else {
        // O portal gravou um valor que não é o enviado: para tudo.
        cadastro.pendentes.set(chave, { motivo: "gravou_diferente", detalhe: `enviado R$ ${formatarValor(item.valor_unitario).replace("R$ ", "")}, gravado R$ ${resultado.salvo ?? "?"}` });
        cadastro.travados.set(alvo.compra, `O item ${item.numero} foi gravado no portal com R$ ${resultado.salvo ?? "?"}, e o valor enviado foi ${formatarValor(item.valor_unitario)}. Parei para não repetir o erro nos outros itens. Confira esse item no portal.`);
        parou = true;
        break;
      }
      await pausa(400);
    }

    // Terminou esta página: se ainda falta item da proposta em outra, passa a página.
    if (parou || soEstes || conferindo !== alvo || cadastro.passada !== minha || cadastro.pausados.has(alvo.compra)) break paginas;
    ultimaLeitura = (await lerAgora(alvo)) ?? ultimaLeitura;
    // Os itens desta página já tiveram a sua vez: o que não foi cadastrado aqui não é motivo
    // para voltar a esta página sozinha.
    for (const item of alvo.itens) if (cartaoDe(ultimaLeitura, item.numero)) cadastro.vistos.add(chaveDoPendente(alvo.compra, item));
    const destino = proximaPagina(alvo);
    if (!destino) break paginas;
    if (destino.naoAchados.length > 0) {
      const naoAchados = cadastro.naoAchados.get(alvo.compra) ?? new Set();
      for (const numero of destino.naoAchados) naoAchados.add(numero);
      cadastro.naoAchados.set(alvo.compra, naoAchados);
    }
    if (!destino.ir) {
      if (destino.semBotao) {
        cadastro.avisoDePagina.set(alvo.compra, {
          texto: "Há item da proposta em outra página do portal, e não achei os botões de página nesta tela. Passe a página à mão: a extensão continua de onde parou.",
          pagina: assinaturaDaPagina(ultimaLeitura),
        });
      }
      break paginas;
    }
    if (++trocasDePagina > 60) {
      cadastro.avisoDePagina.set(alvo.compra, { texto: "Passei por 60 páginas do portal e parei. Confira à mão os itens que faltam.", pagina: assinaturaDaPagina(ultimaLeitura) });
      break paginas;
    }
    const antes = assinaturaDaPagina(ultimaLeitura);
    cadastro.mudandoDePagina = destino.ir;
    desenharCadastro();
    const clicou = await agir(alvo, { acao: "pagina", para: destino.ir });
    // A página nova chegou quando os itens à vista são outros.
    const nova = clicou.ok ? await esperarNaTela(alvo, (tela) => (tela.cartoes.length > 0 && assinaturaDaPagina(tela) !== antes ? tela : null), 12000) : null;
    cadastro.mudandoDePagina = null;
    if (conferindo !== alvo || cadastro.passada !== minha) break paginas;
    if (!nova) {
      cadastro.avisoDePagina.set(alvo.compra, {
        texto: clicou.ok
          ? "Cliquei para passar a página do portal e a lista de itens não mudou. Passe a página à mão: a extensão continua de onde parou."
          : clicou.motivo === "item_em_edicao"
            ? "Há um item aberto com alteração por salvar no portal: não passei a página para não perder o que foi digitado. Salve ou desfaça o item e passe a página à mão: a extensão continua de onde parou."
            : "Não consegui passar a página do portal. Passe a página à mão: a extensão continua de onde parou.",
        pagina: antes,
      });
      break paginas;
    }
    cadastro.avisoDePagina.delete(alvo.compra);
    // Um instante para a página nova assentar antes de mexer nos itens.
    await pausa(500);
    ultimaLeitura = (await lerAgora(alvo)) ?? nova;
    desenharConferencia(compararProposta(alvo.itens, ultimaLeitura));
    desenharCadastro();
    }
  } finally {
    if (cadastro.passada === minha) {
      cadastro.itemAtual = null;
      cadastro.marcando = null;
      cadastro.mudandoDePagina = null;
      if (cadastro.fase === "cadastrando") cadastro.fase = "parado";
    }
    if (conferindo === alvo && cadastro.passada === minha) {
      ultimaLeitura = (await lerAgora(alvo)) ?? ultimaLeitura;
      desenharCadastro();
      void conferir();
    }
  }
}

/**
 * Marca o Termo de Aceitação e as declarações de desempate que o padrão da empresa manda.
 * @param {NonNullable<typeof conferindo>} alvo
 * @param {number} minha o número da passada de cadastro
 */
async function marcarAsDeclaracoes(alvo, minha) {
  const vale = () => conferindo === alvo && cadastro.passada === minha && !cadastro.pausados.has(alvo.compra);
  const { desfechos, lido } = await marcarDeclaracoes({
    agir: (pedido) => naAba(alvo, declaracoesNaTela, [pedido]),
    padrao: alvo.declaracoes,
    pular: (qual) => cadastro.declaracoesPendentes.has(chaveDaDeclaracao(alvo.compra, qual)),
    continuar: vale,
    aoComecar: (qual) => {
      cadastro.marcando = qual;
      desenharDeclaracoes();
      desenharCadastro();
    },
  });
  if (cadastro.passada === minha) cadastro.marcando = null;
  for (const [qual, desfecho] of Object.entries(desfechos)) {
    if (desfecho.tipo === "feito") {
      cadastro.declaracoesPendentes.delete(chaveDaDeclaracao(alvo.compra, qual));
      await anotarDeclaracao(alvo.compra, qual, qual === "termo" ? { versao: VERSAO_DO_TERMO } : { resposta: desfecho.resposta });
    } else if (vale()) {
      // Interrompido no meio (outra tela, pausa) não vira pendência: a próxima passada olha de novo.
      cadastro.declaracoesPendentes.set(chaveDaDeclaracao(alvo.compra, qual), { motivo: desfecho.motivo, detalhe: desfecho.detalhe });
    }
  }
  if (conferindo !== alvo) return;
  if (lido) ultimasDeclaracoes = lido;
  desenharDeclaracoes();
  desenharCadastro();
}

/** Desenha o quadro das declarações: o que está no portal e o que a extensão faz com cada uma. */
function desenharDeclaracoes() {
  const alvo = conferindo;
  const quadro = conteudo.querySelector('[data-testid="declaracoes"]');
  if (!alvo || !quadro) return;
  const { plano } = situacaoDasDeclaracoes(alvo);
  const pendentes = Object.fromEntries(["termo", "equidade", "integridade"].map((qual) => [qual, cadastro.declaracoesPendentes.get(chaveDaDeclaracao(alvo.compra, qual))]).filter(([, pendente]) => !!pendente));
  const registros = cadastro.compra === alvo.compra ? cadastro.declaracoes : {};
  const assinatura = JSON.stringify([plano, alvo.declaracoes, alvo.pronta, pendentes, registros, cadastro.marcando, cadastro.fase === "parado"]);
  if (assinatura === declaracoesNaTelaDoPainel) return;
  declaracoesNaTelaDoPainel = assinatura;

  const titulo = el("h2", {}, ["Declarações"]);
  if (!plano) {
    quadro.setAttribute("data-estado", "sem_leitura");
    quadro.replaceChildren(titulo, el("p", { class: "discreto" }, ["Não consegui ler o termo e as declarações na tela do portal agora."]));
    return;
  }
  const linhas = linhasDasDeclaracoes(plano, { padrao: alvo.declaracoes, pendentes, registros, marcando: cadastro.marcando, quando: formatarDataHora });
  const haPendente = linhas.some((linha) => linha.estado === "pendente");
  quadro.setAttribute("data-estado", cadastro.marcando ? "marcando" : haPendente ? "pendente" : linhas.every((linha) => linha.tom === "ok" || linha.estado === "ja_marcado") ? "feito" : "aberto");
  const nos = [
    titulo,
    el("ul", { class: "contas" }, linhas.map((linha) => el("li", { class: linha.tom === "neutro" ? "" : linha.tom, "data-testid": `declaracao-${linha.qual}`, "data-estado": linha.estado }, [linha.texto]))),
    haPendente && cadastro.fase === "parado"
      ? botaoDoCadastro("Tentar marcar de novo", "tentar-declaracoes", () => {
          for (const qual of ["termo", "equidade", "integridade"]) cadastro.declaracoesPendentes.delete(chaveDaDeclaracao(alvo.compra, qual));
          cadastro.pausados.delete(alvo.compra);
          void cadastrarPagina(alvo);
        })
      : null,
    !alvo.pronta && linhas.some((linha) => linha.estado === "marcar") ? el("p", { class: "discreto" }, ["A extensão só marca quando a proposta estiver marcada como pronta no site."]) : null,
    el("p", { class: "discreto" }, ["A extensão segue o padrão que o responsável pela empresa autorizou em Configurações, no site. Ela não troca resposta que já está marcada no portal."]),
  ];
  // replaceChildren escreveria "null" na tela para o que não há a mostrar.
  quadro.replaceChildren(...nos.filter((no) => !!no));
}

/** O que há para a extensão fazer sozinha agora: declarações, itens desta página e itens de outras páginas. */
function oQueHaParaFazer(alvo) {
  const declaracoes = situacaoDasDeclaracoes(alvo);
  const fila = planoDaPagina(alvo).filter((linha) => linha.plano.fazer === "cadastrar" && !linha.pendente);
  // Depois de uma troca de página que não deu certo, só volta a tentar sozinha quando a
  // página à vista for outra (a pessoa passou à mão) ou quando a pessoa mandar.
  const parouAqui = cadastro.avisoDePagina.get(alvo.compra)?.pagina === assinaturaDaPagina(ultimaLeitura);
  const fora = !parouAqui && proximaPagina(alvo)?.ir ? itensDeOutrasPaginas(alvo) : [];
  // Com o portal esperando o termo ou as declarações, os itens não abrem: só conta o que a
  // extensão pode marcar (ou o pedido da pessoa para tentar assim mesmo).
  const itensLiberados = !declaracoes.esperando || declaracoes.aMarcar.length > 0 || cadastro.forcados.has(alvo.compra);
  return { ...declaracoes, fila, fora, itensLiberados, ha: declaracoes.aMarcar.length > 0 || (itensLiberados && fila.length + fora.length > 0) };
}

/** Começa sozinha, depois de uma contagem que a pessoa pode cancelar. */
function talvezComecar() {
  const alvo = conferindo;
  if (!alvo || !alvo.pronta || cadastro.fase !== "parado" || cadastro.compra !== alvo.compra) return;
  if (cadastro.pausados.has(alvo.compra) || cadastro.travados.has(alvo.compra)) return;
  if (!oQueHaParaFazer(alvo).ha) return;
  cadastro.fase = "contando";
  cadastro.segundos = 5;
  desenharCadastro();
  clearInterval(cadastro.relogio);
  cadastro.relogio = setInterval(() => {
    if (conferindo !== alvo || cadastro.fase !== "contando") return pararContagem();
    cadastro.segundos -= 1;
    if (cadastro.segundos > 0) return desenharCadastro();
    clearInterval(cadastro.relogio);
    cadastro.fase = "parado";
    void cadastrarPagina(alvo);
  }, 1000);
}

function botaoDoCadastro(texto, teste, aoClicar, classe = "pequeno") {
  return el("button", { type: "button", class: classe, "data-testid": teste, click: aoClicar }, [texto]);
}

/** Desenha o quadro do cadastro e a linha de cada item. */
function desenharCadastro() {
  const alvo = conferindo;
  const quadro = conteudo.querySelector('[data-testid="cadastro"]');
  if (!alvo || !quadro) return;
  const linhas = alvo.pronta && cadastro.compra === alvo.compra ? planoDaPagina(alvo) : [];
  const naPagina = linhas.filter((linha) => linha.cartao);
  const fazer = alvo.pronta && cadastro.compra === alvo.compra ? oQueHaParaFazer(alvo) : null;
  const fila = fazer?.fila ?? [];
  const fora = fazer?.fora ?? [];
  const aMarcar = fazer?.aMarcar ?? [];
  const naoAchados = [...(cadastro.naoAchados.get(alvo.compra) ?? [])].filter((numero) => linhas.some((linha) => linha.item.numero === numero && !linha.cartao)).sort((a, b) => a - b);
  // O aviso da troca de página vale enquanto a página à vista for a mesma em que ela falhou.
  const avisoDePagina = cadastro.avisoDePagina.get(alvo.compra)?.pagina === assinaturaDaPagina(ultimaLeitura) ? (cadastro.avisoDePagina.get(alvo.compra)?.texto ?? "") : "";
  /** O portal está esperando o termo ou as declarações e a extensão não tem o que marcar. */
  const esperandoDeclaracoes = !!fazer && fazer.esperando && !fazer.itensLiberados && linhas.some((linha) => (linha.plano.fazer === "cadastrar" && !linha.pendente) || (!linha.cartao && linha.plano.fazer === "nada" && linha.plano.estado === "fora_da_pagina"));
  const pendentes = naPagina.filter((linha) => linha.pendente);
  // Gravado pela extensão e agora em outra página do portal: conta como cadastrado (a proposta do site não mudou desde então).
  const emOutraPagina = (linha) => !linha.cartao && !linha.pendente && cadastro.registros[String(linha.item.numero)]?.assinatura === assinaturaDoItem(linha.item);
  const cadastrados = linhas.filter((linha) => (linha.plano.fazer === "nada" && linha.plano.estado === "cadastrado") || emOutraPagina(linha));
  const alterados = linhas.filter((linha) => linha.plano.fazer === "nada" && linha.plano.estado === "alterado_no_portal");
  // Em outra página agora, e a extensão passou por ele sem cadastrar (não leu o cartão, por exemplo).
  const vistoSemCadastro = (linha) => !linha.cartao && !linha.pendente && linha.plano.fazer === "nada" && linha.plano.estado === "fora_da_pagina" && !emOutraPagina(linha) && cadastro.vistos.has(chaveDoPendente(alvo.compra, linha.item));
  const semCadastro = linhas.filter(vistoSemCadastro);
  const travado = cadastro.travados.get(alvo.compra) ?? "";
  const pausado = cadastro.pausados.has(alvo.compra);
  const estado = !alvo.pronta
    ? "espera_pronta"
    : travado
      ? "travado"
      : cadastro.fase !== "parado"
        ? cadastro.fase
        : pausado && fazer?.ha
          ? "pausado"
          : esperandoDeclaracoes
            ? "esperando_declaracoes"
            : "parado";

  const assinatura = JSON.stringify([
    estado,
    cadastro.segundos,
    cadastro.itemAtual,
    cadastro.marcando,
    cadastro.mudandoDePagina,
    travado,
    aMarcar,
    fora,
    naoAchados,
    avisoDePagina,
    semCadastro.map((linha) => linha.item.numero),
    linhas.map((linha) => [linha.item.numero, linha.plano, linha.pendente ?? null, cadastro.registros[String(linha.item.numero)] ?? null, !!linha.cartao]),
  ]);
  if (assinatura === cadastroNaTela) return;
  cadastroNaTela = assinatura;

  const p = (texto, classe = "") => el("p", classe ? { class: classe } : {}, [texto]);
  const comecarJa = (soEstes = null) => {
    cadastro.pausados.delete(alvo.compra);
    cadastro.travados.delete(alvo.compra);
    if (!soEstes) {
      // Pedido da pessoa: procura de novo o que não foi achado e tenta de novo passar a página.
      cadastro.naoAchados.delete(alvo.compra);
      cadastro.avisoDePagina.delete(alvo.compra);
      for (const chave of [...cadastro.vistos]) if (chave.startsWith(`${alvo.compra}:`)) cadastro.vistos.delete(chave);
    }
    void cadastrarPagina(alvo, soEstes);
  };
  /** "marcar 2 declarações, cadastrar 6 itens desta página e procurar 4 itens nas outras páginas" */
  const oQueVouFazer = () => {
    const partes = [
      aMarcar.length > 0 && `marcar ${varios(aMarcar.length, "declaração", "declarações")} pelo padrão da empresa`,
      fazer?.itensLiberados && fila.length > 0 && `cadastrar ${varios(fila.length, "item", "itens")} desta página`,
      fazer?.itensLiberados && fora.length > 0 && `procurar ${varios(fora.length, "item", "itens")} nas outras páginas`,
    ].filter(Boolean);
    return partes.length <= 1 ? (partes[0] ?? "") : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  };
  /** @type {(Node | null | false)[]} */
  const nos = [el("h2", {}, ["Cadastro no portal"])];
  if (estado === "espera_pronta") {
    nos.push(p("A extensão cadastra os itens no portal sozinha quando a proposta está marcada como pronta no site. Marque como pronta e clique em Atualizar."));
  } else if (estado === "travado") {
    nos.push(p(travado, "ruim"), botaoDoCadastro("Continuar com os outros itens", "continuar-cadastro", () => comecarJa()));
  } else if (estado === "contando") {
    nos.push(
      p(`Vou ${oQueVouFazer()} no portal em ${cadastro.segundos} s.`),
      botaoDoCadastro("Cancelar", "cancelar-cadastro", () => {
        cadastro.pausados.add(alvo.compra);
        pararContagem();
        desenharCadastro();
      }),
    );
  } else if (estado === "cadastrando") {
    nos.push(
      p(
        cadastro.marcando
          ? "Marcando as declarações no portal. Não mexa na tela do portal até terminar."
          : cadastro.mudandoDePagina
            ? `Passando para a página ${cadastro.mudandoDePagina === "proxima" ? "seguinte" : "anterior"} do portal...`
            : cadastro.itemAtual === null
              ? "Conferindo a proposta no site antes de gravar..."
              : `Cadastrando o item ${cadastro.itemAtual} no portal. Não mexa na tela do portal até terminar.`,
      ),
      pausado
        ? p("Vou parar depois deste item.", "discreto")
        : botaoDoCadastro("Pausar", "pausar-cadastro", () => {
            cadastro.pausados.add(alvo.compra);
            cadastroNaTela = "";
            desenharCadastro();
          }),
    );
  } else if (estado === "pausado") {
    nos.push(
      p(
        fila.length > 0
          ? `Cadastro pausado: ${varios(fila.length, "item", "itens")} desta página ainda não ${fila.length === 1 ? "foi cadastrado" : "foram cadastrados"}. Nada é gravado no portal até você mandar.`
          : `Cadastro pausado: falta ${oQueVouFazer()}. Nada é feito no portal até você mandar.`,
      ),
      botaoDoCadastro("Cadastrar agora", "cadastrar-agora", () => comecarJa()),
    );
  } else if (estado === "esperando_declaracoes") {
    nos.push(
      p("O portal só libera os itens depois do Termo de Aceitação aceito e das declarações de desempate marcadas. Veja o quadro Declarações, acima, e marque no portal o que falta: a extensão continua sozinha em seguida.", "atencao"),
      botaoDoCadastro(
        "Tentar cadastrar os itens mesmo assim",
        "forcar-cadastro",
        () => {
          cadastro.forcados.add(alvo.compra);
          comecarJa();
        },
        "texto",
      ),
    );
  } else {
    const contas = [
      cadastrados.length > 0 && el("li", { class: "ok" }, [`${varios(cadastrados.length, "item cadastrado", "itens cadastrados")} pela extensão`]),
      pendentes.length > 0 && el("li", { class: "ruim" }, [`${varios(pendentes.length, "item", "itens")} desta página não ${pendentes.length === 1 ? "foi cadastrado" : "foram cadastrados"}: termine à mão ou tente de novo`]),
      alterados.length > 0 && el("li", { class: "atencao" }, [`${varios(alterados.length, "item mudou", "itens mudaram")} no portal depois do cadastro`]),
      semCadastro.length > 0 &&
        el("li", { class: "atencao", "data-testid": "vistos-sem-cadastro" }, [
          `${semCadastro.length === 1 ? "O item" : "Os itens"} ${semCadastro.map((linha) => linha.item.numero).join(", ")}, de outra página do portal, ${semCadastro.length === 1 ? "não foi cadastrado" : "não foram cadastrados"}: a extensão passou por ${semCadastro.length === 1 ? "ele" : "eles"} e não conseguiu. Abra a página ${semCadastro.length === 1 ? "dele" : "deles"} no portal para ver o motivo`,
        ]),
    ].filter(Boolean);
    const sabe = contarNoSite(linhas.map((linha) => ({ item: linha.item, registro: cadastro.registros[String(linha.item.numero)] })));
    nos.push(
      contas.length > 0 ? el("ul", { class: "contas" }, contas) : p("Nenhum item desta página para cadastrar agora.", "discreto"),
      pendentes.length > 0 ? botaoDoCadastro("Tentar de novo os pendentes", "tentar-pendentes", () => comecarJa(new Set(pendentes.map((linha) => linha.item.numero)))) : null,
      avisoDePagina ? el("p", { class: "atencao", "data-testid": "aviso-de-pagina" }, [avisoDePagina]) : null,
      naoAchados.length > 0
        ? el("p", { class: "atencao", "data-testid": "nao-achados" }, [
            `Não encontrei ${naoAchados.length === 1 ? "o item" : "os itens"} ${naoAchados.join(", ")} nas páginas do portal que percorri. Confira no portal se ${naoAchados.length === 1 ? "ele existe" : "eles existem"} neste pregão.`,
          ])
        : null,
      avisoDePagina || naoAchados.length > 0 || semCadastro.length > 0 ? botaoDoCadastro("Procurar de novo nas páginas", "procurar-de-novo", () => comecarJa(), "texto") : null,
      sabe.sabidos + sabe.faltam > 0
        ? el("p", { class: "discreto", "data-testid": "registro-no-site", "data-faltam": String(sabe.faltam) }, [
            sabe.faltam === 0
              ? `O site já registrou ${varios(sabe.sabidos, "item cadastrado", "itens cadastrados")} por este navegador (só o número do item, sem valores).`
              : `Falta avisar o site de ${varios(sabe.faltam, "item cadastrado", "itens cadastrados")}. A extensão tenta de novo sozinha.`,
          ])
        : null,
    );
  }
  quadro.setAttribute("data-estado", estado);
  quadro.replaceChildren(...nos.filter((no) => !!no));

  const porNumero = new Map(linhas.map((linha) => [String(linha.item.numero), linha]));
  for (const cartao of conteudo.querySelectorAll('[data-testid="item-da-proposta"]')) {
    const bloco = /** @type {HTMLElement | null} */ (cartao.querySelector('[data-testid="cadastro-do-item"]'));
    if (!bloco) continue;
    const linha = porNumero.get(cartao.getAttribute("data-item") ?? "");
    const registro = linha ? cadastro.registros[String(linha.item.numero)] : undefined;
    /** @type {{ situacao: string, tom: string, nos: (Node | string | null)[] } | null} */
    let mostra = null;
    if (!linha) mostra = null;
    else if (cadastro.itemAtual === linha.item.numero) mostra = { situacao: "cadastrando", tom: "neutro", nos: ["Cadastrando no portal..."] };
    else if (linha.pendente) {
      mostra = {
        situacao: "pendente",
        tom: "ruim",
        nos: [
          `${linha.pendente.motivo === "gravou_diferente" ? "Gravado com valor errado" : "Não cadastrado"}: ${MOTIVOS[linha.pendente.motivo] ?? MOTIVOS.erro}${linha.pendente.detalhe ? ` (${linha.pendente.detalhe})` : ""}.`,
          cadastro.fase === "parado" && linha.cartao ? botaoDoCadastro("Tentar de novo", "tentar-item", () => comecarJa(new Set([linha.item.numero])), "texto") : null,
        ],
      };
    } else if (linha.plano.fazer === "nada" && linha.plano.estado === "impedido") {
      mostra = { situacao: "impedido", tom: "atencao", nos: [`A extensão não cadastra este item: ${MOTIVOS[linha.plano.motivo ?? "erro"] ?? MOTIVOS.erro}.`] };
    } else if (linha.plano.fazer === "nada" && linha.plano.estado === "cadastrado" && registro) {
      mostra = {
        situacao: "cadastrado",
        tom: "ok",
        nos: [
          registro.conferido
            ? `Já estava igual no portal: conferido pela extensão em ${formatarDataHora(registro.em)}.`
            : `Cadastrado no portal pela extensão em ${formatarDataHora(registro.em)}.${registro.substituiu ? ` Substituiu o valor que estava lá (R$ ${registro.substituiu}).` : ""}`,
        ],
      };
    } else if (emOutraPagina(linha) && registro) {
      mostra = {
        situacao: "cadastrado",
        tom: "ok",
        nos: [`${registro.conferido ? "Já estava igual no portal: conferido" : "Cadastrado no portal"} pela extensão em ${formatarDataHora(registro.em)}. Está em outra página do portal agora.`],
      };
    } else if (linha.plano.fazer === "nada" && linha.plano.estado === "alterado_no_portal") {
      mostra = {
        situacao: "alterado_no_portal",
        tom: "atencao",
        nos: [
          "Mudou no portal depois do cadastro. A extensão não regrava sozinha.",
          cadastro.fase === "parado" ? botaoDoCadastro("Gravar de novo o da proposta", "gravar-de-novo", () => comecarJa(new Set([linha.item.numero])), "texto") : null,
        ],
      };
    } else if (linha.plano.fazer === "cadastrar" && cadastro.fase !== "parado") {
      mostra = { situacao: "na_fila", tom: "neutro", nos: ["Na fila para cadastrar."] };
    } else if (vistoSemCadastro(linha)) {
      mostra = { situacao: "visto_sem_cadastro", tom: "atencao", nos: ["Está em outra página do portal. A extensão passou por este item e não cadastrou: abra a página dele no portal para ver o motivo."] };
    } else if (!linha.cartao && naoAchados.includes(linha.item.numero)) {
      mostra = { situacao: "nao_achado", tom: "atencao", nos: ["Não encontrei este item nas páginas do portal que percorri."] };
    } else if (!linha.cartao && fora.includes(linha.item.numero) && cadastro.fase !== "parado") {
      mostra = { situacao: "em_outra_pagina", tom: "neutro", nos: ["Em outra página do portal: a extensão vai até lá."] };
    }
    if (!mostra) {
      bloco.hidden = true;
      bloco.removeAttribute("data-cadastro");
      bloco.replaceChildren();
      continue;
    }
    bloco.hidden = false;
    bloco.className = `conferido cadastro-do-item ${mostra.tom}`;
    bloco.setAttribute("data-cadastro", mostra.situacao);
    bloco.replaceChildren(...mostra.nos.filter((no) => !!no).map((no) => (typeof no === "string" ? el("p", {}, [no]) : no)));
  }
}

/**
 * @param {Record<string, any>} resposta o que o serviço devolveu
 * @param {string} compra
 * @param {"proposta" | "disputa" | "outra"} tela
 * @param {number | undefined} abaId a aba do portal, para a conferência
 */
function telaDaProposta(resposta, compra, tela, abaId) {
  const licitacao = resposta.licitacao;
  const nome = nomeDaLicitacao(licitacao, compra);
  const onde = [licitacao?.unidade, licitacao?.orgao].filter(Boolean).join(" · ");
  const caminhoDaProposta = licitacao?.oportunidade ? `/quadro/${licitacao.oportunidade}/proposta` : "/quadro";

  if (resposta.situacao === "licitacao_desconhecida") {
    return telaSimples(nome, ["Esta licitação ainda não está no Licita Saúde. O site recebe as licitações do PNCP; ela pode ser de fora da área da saúde ou ainda não ter sido coletada."], resposta.situacao);
  }
  if (resposta.situacao === "fora_do_quadro") {
    return telaSimples(nome, [onde ? el("p", { class: "discreto" }, [onde]) : null, "A licitação está no Licita Saúde, mas não foi aprovada no Quadro da sua empresa. Aprove a oportunidade no site para preparar a proposta."], resposta.situacao);
  }
  if (resposta.situacao === "sem_proposta") {
    return telaSimples(nome, [onde ? el("p", { class: "discreto" }, [onde]) : null, "Ainda não há proposta preparada para esta licitação. ", linkDoSite(caminhoDaProposta, "Preparar a proposta no site")], resposta.situacao);
  }

  const itens = Array.isArray(resposta.proposta?.itens) ? resposta.proposta.itens : [];
  const pronta = resposta.situacao === "pronta";
  const declaracoes = lerPadrao(resposta.declaracoes);
  const confere = tela === "proposta" && itens.length > 0 && typeof abaId === "number";
  const naDisputa = tela === "disputa" && itens.length > 0 && typeof abaId === "number";
  // Uma passada de cadastro que estivesse em curso para aqui: a tela vai ser redesenhada.
  cadastro.passada += 1;
  cadastro.itemAtual = null;
  cadastro.marcando = null;
  cadastro.mudandoDePagina = null;
  if (cadastro.fase === "cadastrando") cadastro.fase = "parado";
  mostrar(
    el("div", { class: "linha" }, [el("h1", { "data-testid": "titulo" }, [nome]), botaoAtualizar()]),
    onde ? el("p", { class: "discreto" }, [onde]) : null,
    el("div", { class: "caixa", "data-testid": "situacao", "data-situacao": resposta.situacao }, [
      el("p", {}, [
        pronta
          ? `Proposta pronta${resposta.proposta?.pronta_em ? ` desde ${formatarDataHora(resposta.proposta.pronta_em)}` : ""}: ${itens.length} ${itens.length === 1 ? "item" : "itens"}.`
          : `Proposta em preparo: ${itens.length} ${itens.length === 1 ? "item" : "itens"} até agora.`,
      ]),
      el("p", {}, [linkDoSite(caminhoDaProposta, "Abrir a proposta no site")]),
    ]),
    pronta
      ? null
      : el("p", { class: "aviso", role: "status", "data-testid": "aviso-em-preparo" }, [
          naDisputa ? "A proposta ainda não foi marcada como pronta no site: o piso de cada item só vem para a extensão com a proposta pronta." : "A proposta ainda não foi marcada como pronta no site. Os valores abaixo podem mudar.",
        ]),
    tela === "outra" ? el("p", { class: "discreto", "data-testid": "outra-tela" }, ["Para cadastrar e conferir, abra a tela “Cadastrar proposta” deste pregão no portal. Para acompanhar os lances, abra a disputa."]) : null,
    tela === "disputa" && !naDisputa && itens.length > 0 ? el("p", { class: "discreto" }, ["Não achei a aba do portal para acompanhar a disputa. Clique em Atualizar."]) : null,
    confere
      ? el("div", { class: "caixa conferencia", role: "status", "data-testid": "conferencia", "data-estado": "lendo" }, [
          el("h2", {}, ["Conferência com a tela do portal"]),
          el("p", { class: "discreto" }, ["Lendo os itens que estão à vista no portal..."]),
        ])
      : null,
    confere ? el("div", { class: "caixa conferencia", role: "status", "data-testid": "declaracoes", "data-estado": "lendo" }, [el("h2", {}, ["Declarações"])]) : null,
    confere ? el("div", { class: "caixa conferencia", role: "status", "data-testid": "cadastro", "data-estado": "lendo" }, [el("h2", {}, ["Cadastro no portal"])]) : null,
    naDisputa ? caixaDaDisputa() : null,
    naDisputa
      ? el("ul", { class: "itens", "data-testid": "itens-da-disputa" })
      : itens.length > 0
        ? el("ul", { class: "itens", "data-testid": "itens-da-proposta" }, itens.map(cartaoDoItem))
        : el("p", { class: "discreto" }, ["Nenhum item marcado para entrar na proposta."]),
    naDisputa ? avisoSoLeDaDisputa() : avisoSoLe(),
  );
  if (naDisputa) {
    disputando = { abaId, compra, itens, pronta };
    void lerDisputa();
  }
  if (confere) {
    const alvo = { abaId, compra, itens, pronta, declaracoes };
    conferindo = alvo;
    ultimaLeitura = null;
    ultimasDeclaracoes = null;
    // Primeiro o que já foi cadastrado neste pregão; só então a leitura pode disparar o cadastro.
    void carregarRegistros(compra).then(() => {
      if (conferindo === alvo) void conferir();
    });
  }
}

/** @param {boolean} [forcar] consulta de novo mesmo que o pregão seja o mesmo */
async function atualizar(forcar = false) {
  const minha = ++rodada;
  if (!ligacao) {
    if (naTela !== "ligar") telaDeLigar();
    return;
  }
  desenharRodape();

  const aba = await abaDoPortal();
  if (minha !== rodada) return;
  const endereco = lerEndereco(aba?.url);
  if (!aba || !endereco.noPortal) {
    naTela = "sem-portal";
    return telaSimples("Abra um pregão no Compras.gov.br", ["Entre no Compras.gov.br como fornecedor e abra a tela da proposta do pregão. A proposta preparada no Licita Saúde aparece aqui."], "sem_portal");
  }
  if (!endereco.compra) {
    naTela = "sem-pregao";
    return telaSimples("Nenhum pregão aberto", ["O Compras.gov.br está aberto, mas não em um pregão. Abra “Cadastrar proposta” ou a disputa de um pregão."], "sem_pregao");
  }

  const chave = `${endereco.compra}:${endereco.tela}`;
  if (!forcar && naTela === chave) return;
  if (naTela.split(":")[0] !== endereco.compra) {
    mostrar(el("p", { class: "discreto", role: "status", "data-testid": "carregando" }, [`Buscando a proposta de ${decomporCompra(endereco.compra)?.rotulo ?? "este pregão"}...`]));
  }
  naTela = chave;

  const resposta = await chamarServico("proposta", { compra: endereco.compra }, { chave: ligacao.chave, versao: VERSAO });
  if (minha !== rodada) return;
  if (resposta.ok) return telaDaProposta(resposta, endereco.compra, endereco.tela, aba.id);

  naTela = "";
  if (resposta.motivo === "chave") {
    await esquecerLigacao();
    return telaDeLigar("Este navegador foi desligado no site. Para voltar a usar, gere um novo código em Configurações.");
  }
  if (resposta.motivo === "versao") {
    return telaSimples("Atualize a extensão", [`Esta versão (${VERSAO}) é antiga${resposta.minima ? `: a mínima é a ${resposta.minima}` : ""}. Baixe a nova em `, linkDoSite("/configuracoes#extensao", "Configurações > Extensão do navegador"), "."], "versao");
  }
  return telaSimples(
    "Sem resposta do Licita Saúde",
    [resposta.motivo === "sem_conexao" ? "Sem conexão. Confira a internet e clique em Atualizar." : "O serviço não respondeu agora. Clique em Atualizar em instantes."],
    "erro",
  );
}

// ---------------------------------------------------------------------------
// Sala de disputa (13.4): só leitura
// ---------------------------------------------------------------------------

/** O que está desenhado no quadro "Disputa", para só mexer no painel quando algo mudar. */
let disputaNaTela = "";
/** As linhas da última leitura, para saber o que mudou (aviso sonoro). */
let ultimaDisputa = null;
let lendoASala = false;
/** O último aviso dado (texto), mostrado no quadro até vir outro. */
let ultimoAvisoDaDisputa = "";

let somLigado = false;
/** @type {AudioContext | null} */
let audio = null;

/** Um ou mais bipes curtos. Só toca com o aviso sonoro ligado pela pessoa. */
function tocarAviso(vezes = 2) {
  if (!somLigado) return;
  try {
    audio ??= new AudioContext();
    void audio.resume();
    for (let i = 0; i < vezes; i++) {
      const inicio = audio.currentTime + i * 0.28;
      const nota = audio.createOscillator();
      const volume = audio.createGain();
      nota.frequency.value = 880;
      volume.gain.setValueAtTime(0.0001, inicio);
      volume.gain.exponentialRampToValueAtTime(0.25, inicio + 0.02);
      volume.gain.exponentialRampToValueAtTime(0.0001, inicio + 0.2);
      nota.connect(volume).connect(audio.destination);
      nota.start(inicio);
      nota.stop(inicio + 0.22);
    }
  } catch {
    // Sem som neste navegador: o aviso continua aparecendo escrito no quadro.
  }
}

function botaoDoSom() {
  const botao = /** @type {HTMLButtonElement} */ (el("button", { type: "button", class: "pequeno", "data-testid": "som-da-disputa" }));
  const escrever = () => {
    botao.textContent = somLigado ? "Desligar aviso sonoro" : "Ligar aviso sonoro";
    botao.setAttribute("aria-pressed", String(somLigado));
  };
  escrever();
  botao.addEventListener("click", () => {
    somLigado = !somLigado;
    escrever();
    void chrome.storage.local.set({ somDaDisputa: somLigado });
    // Um bipe de amostra, para a pessoa saber como é (e para o navegador liberar o som).
    tocarAviso(1);
  });
  return botao;
}

function caixaDaDisputa() {
  return el("div", { class: "caixa conferencia", "data-testid": "disputa", "data-estado": "lendo" }, [
    el("div", { class: "linha" }, [el("h2", {}, ["Disputa"]), botaoDoSom()]),
    el("p", { class: "discreto" }, ["O aviso sonoro toca quando você passa a perder um item ou quando o melhor valor chega ao piso."]),
    el("div", { class: "resumo-da-disputa", role: "status", "data-testid": "resumo-da-disputa" }, [el("p", { class: "discreto" }, ["Lendo a sala de disputa..."])]),
  ]);
}

function avisoSoLeDaDisputa() {
  return el("p", { class: "so-le", "data-testid": "so-le" }, [
    "Na sala de disputa a extensão só lê a aba que está à vista no portal: não dá lances, não clica em nada e não envia ao site nada do que leu. O piso é o valor final mínimo definido na proposta do site; os lances são seus.",
  ]);
}

const ROTULOS_DA_ETAPA = {
  aberta: "Etapa aberta",
  aleatorio: "Etapa aberta (aleatório): pode encerrar a qualquer momento",
  fechada: "Etapa fechada: lance único",
  encerrada: "Disputa encerrada",
  aguardando: "Aguardando disputa",
  reinicio: "Aguardando decisão sobre reinício",
  anulado: "Anulado",
};

/** @param {import("./lib/disputa.js").LinhaDaDisputa} linha */
function linhasDoPiso(linha) {
  /** @type {{ tom: string, texto: string, marca: string }[]} */
  const saida = [];
  if (!linha.naAba || linha.piso === null) return saida;
  if (!linha.comparavel) {
    saida.push({ tom: "atencao", marca: "nao-comparado", texto: "Não comparei com o piso: os valores desta tela não estão em reais por unidade." });
    return saida;
  }
  if (linha.melhorEPiso === "acima") saida.push({ tom: "neutro", marca: "melhor", texto: `O melhor valor está ${formatarValor(linha.distancia)} acima do piso.` });
  if (linha.melhorEPiso === "no_piso") saida.push({ tom: "ruim", marca: "melhor", texto: "O melhor valor chegou ao piso." });
  if (linha.melhorEPiso === "abaixo") saida.push({ tom: "ruim", marca: "melhor", texto: `O melhor valor está ${formatarValor(linha.distancia)} abaixo do piso.` });
  if (linha.meuEPiso === "acima") saida.push({ tom: "neutro", marca: "meu", texto: `Seu valor ainda pode baixar ${formatarValor(linha.folga)} até o piso.` });
  if (linha.meuEPiso === "no_piso") saida.push({ tom: "atencao", marca: "meu", texto: "Seu valor já está no piso." });
  if (linha.meuEPiso === "abaixo") saida.push({ tom: "ruim", marca: "meu", texto: `Seu valor está ${formatarValor(linha.folga)} abaixo do piso.` });
  return saida;
}

/**
 * @param {import("./lib/disputa.js").LinhaDaDisputa} linha
 * @param {import("./lib/disputa.js").Sala["aba"]} aba
 */
function cartaoDaDisputa(linha, aba) {
  const piso = linha.piso !== null ? formatarValor(linha.piso) : "sem piso no site";
  const cabeca = [el("h2", {}, [`Item ${linha.numero}`]), linha.descricao ? el("p", { class: "descricao" }, [linha.descricao]) : null];
  if (!linha.naAba) {
    return el("li", { class: "item", "data-testid": "item-da-disputa", "data-item": String(linha.numero), "data-etapa": "fora" }, [
      ...cabeca,
      el("p", { class: "discreto", "data-testid": "fora-da-aba" }, [`Não está na aba “${nomeDaAba(aba)}” do portal agora.`]),
      el("dl", { class: "campos" }, [el("dt", {}, ["Piso"]), el("dd", { "data-campo": "piso" }, [piso]), el("span")]),
    ]);
  }
  const etapa = linha.etapa ?? "outra";
  const tomDaPosicao = linha.posicao === "ganhando" ? "ok" : linha.posicao === "perdendo" ? "ruim" : "neutro";
  const textoDaPosicao =
    linha.posicao === "ganhando" ? "Ganhando" : linha.posicao === "perdendo" ? "Perdendo" : linha.posicao === "sem_posicao" ? "Sem posição: a tela não mostra quem está ganhando agora" : null;
  const valor = (numero, naTela) => (numero !== null ? formatarValor(numero) : naTela || "(não li)");
  return el("li", { class: `item${linha.emDisputa ? " em-disputa" : ""}`, "data-testid": "item-da-disputa", "data-item": String(linha.numero), "data-etapa": etapa, "data-posicao": linha.posicao ?? "", "data-piso": linha.melhorEPiso ?? "" }, [
    ...cabeca,
    el("p", { class: "etapa", "data-testid": "etapa" }, [ROTULOS_DA_ETAPA[etapa] ?? (linha.situacaoNaTela ? `${linha.situacaoNaTela} (situação que a extensão não conhece)` : "Situação não reconhecida")]),
    textoDaPosicao ? el("p", { class: `posicao ${tomDaPosicao}`, "data-testid": "posicao" }, [textoDaPosicao]) : null,
    el("dl", { class: "campos" }, [
      el("dt", {}, [etapa === "fechada" ? "Melhor valor da etapa aberta" : "Melhor valor"]),
      el("dd", { "data-campo": "melhor" }, [valor(linha.melhor, linha.melhorNaTela)]),
      el("span"),
      el("dt", {}, ["Meu valor"]),
      el("dd", { "data-campo": "meu" }, [valor(linha.meu, linha.meuNaTela)]),
      el("span"),
      el("dt", {}, ["Piso"]),
      el("dd", { "data-campo": "piso" }, [piso]),
      el("span"),
      ...(linha.tempo ? [el("dt", {}, ["Tempo restante"]), el("dd", { "data-campo": "tempo" }, [`${linha.tempo} (aproximado)`]), el("span")] : []),
    ]),
    ...linhasDoPiso(linha).map((nota) => el("p", { class: `conferido ${nota.tom}`, "data-testid": "piso-do-item", "data-sobre": nota.marca }, [nota.texto])),
  ]);
}

const horaDeAgora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** @param {import("./lib/disputa.js").Sala | null} sala a leitura da sala; null se não deu para ler */
function desenharDisputa(sala) {
  const alvo = disputando;
  const caixa = conteudo.querySelector('[data-testid="disputa"]');
  const resumo = conteudo.querySelector('[data-testid="resumo-da-disputa"]');
  const lista = conteudo.querySelector('[data-testid="itens-da-disputa"]');
  if (!alvo || !caixa || !resumo || !lista) return;

  const p = (classe, marca, texto) => el("p", { class: classe, "data-testid": marca }, [texto]);
  if (!sala || !sala.sala) {
    const assinatura = "sem-sala";
    if (disputaNaTela === assinatura) return;
    disputaNaTela = assinatura;
    ultimaDisputa = null;
    caixa.setAttribute("data-estado", "sem_sala");
    resumo.replaceChildren(p("atencao", "sem-sala", "Não reconheci a sala de disputa nesta tela. Se a página ainda está carregando, aguarde. Se continuar assim, o portal pode ter mudado: acompanhe direto por ele."));
    lista.replaceChildren();
    return;
  }

  const { linhas, foraDaProposta } = montarDisputa(alvo.itens, sala);
  const semAba = sala.aba === null;
  // O aviso sonoro só vale de uma leitura boa para outra, na mesma aba.
  const avisos = semAba ? [] : avisosDaDisputa(ultimaDisputa, linhas);
  ultimaDisputa = semAba ? null : linhas;
  if (avisos.length > 0) {
    ultimoAvisoDaDisputa = `${horaDeAgora()}: ${avisos.map((aviso) => (aviso.motivo === "perdendo" ? `você passou a perder o item ${aviso.numero}` : `o melhor valor do item ${aviso.numero} chegou ao piso`)).join("; ")}.`;
    tocarAviso(avisos.some((aviso) => aviso.motivo === "piso") ? 3 : 2);
  }

  const assinatura = JSON.stringify([sala, linhas, ultimoAvisoDaDisputa]);
  const lidoAs = p("discreto", "lido-as", `Lido às ${horaDeAgora()}.`);
  if (disputaNaTela === assinatura) {
    // Nada mudou na sala: só a hora da leitura anda.
    resumo.querySelector('[data-testid="lido-as"]')?.replaceWith(lidoAs);
    return;
  }
  disputaNaTela = assinatura;
  caixa.setAttribute("data-estado", semAba ? "sem_aba" : "lida");
  caixa.setAttribute("data-aba", sala.aba ?? "");

  if (semAba) {
    resumo.replaceChildren(p("atencao", "sem-aba", "Não consegui ver qual aba da sala está aberta. Clique em “Em disputa” no portal."), lidoAs);
    lista.replaceChildren();
    return;
  }
  const contas = contarDisputa(linhas);
  const partes = [];
  if (contas.ganhando) partes.push(`${contas.ganhando} ganhando`);
  if (contas.perdendo) partes.push(`${contas.perdendo} perdendo`);
  if (contas.semPosicao) partes.push(`${contas.semPosicao} sem posição`);
  resumo.replaceChildren(
    ...[
      p("", "aba-a-vista", `Aba à vista no portal: ${nomeDaAba(sala.aba)}.`),
      sala.aba === "em_disputa" ? null : p("atencao", "outra-aba", "Para acompanhar os lances, deixe o portal na aba “Em disputa”: a extensão só lê a aba que está à vista."),
      sala.aba === "em_disputa"
        ? p(contas.perdendo ? "ruim" : "", "contas-da-disputa", contas.emDisputa === 0 ? "Nenhum item da proposta em disputa agora." : `${varios(contas.emDisputa, "item da proposta em disputa", "itens da proposta em disputa")}: ${partes.join(", ")}.`)
        : null,
      contas.noPiso ? p("ruim", "no-piso", `${varios(contas.noPiso, "item com o melhor valor", "itens com o melhor valor")} no piso ou abaixo dele.`) : null,
      ultimoAvisoDaDisputa ? p("atencao", "ultimo-aviso", `Último aviso, às ${ultimoAvisoDaDisputa}`) : null,
      sala.conectado === false ? p("ruim", "sem-conexao", "O portal não está mostrando a conexão em verde: os valores podem estar parados. Recarregue a página do portal.") : null,
      sala.escondida ? p("atencao", "aba-escondida", "A aba do portal está em segundo plano: o relógio pode estar atrasado.") : null,
      sala.naoReconhecidos > 0 ? p("atencao", "nao-reconhecidos", `${varios(sala.naoReconhecidos, "cartão da sala que não reconheci", "cartões da sala que não reconheci")} (pode ser um grupo de itens): acompanhe direto pelo portal.`) : null,
      foraDaProposta > 0 ? p("discreto", "fora-da-proposta", `${varios(foraDaProposta, "item desta aba não está", "itens desta aba não estão")} na proposta do site.`) : null,
      lidoAs,
    ].filter((no) => !!no),
  );
  lista.replaceChildren(...linhas.map((linha) => cartaoDaDisputa(linha, sala.aba)));
}

/** Lê a sala de disputa na aba do portal. Só lê. */
async function lerDisputa() {
  const alvo = disputando;
  if (!alvo || lendoASala || document.visibilityState !== "visible") return;
  lendoASala = true;
  /** @type {import("./lib/disputa.js").Sala | null} */
  let lido = null;
  let mesmaTela = true;
  try {
    const naMesmaTela = async () => {
      const endereco = lerEndereco((await chrome.tabs.get(alvo.abaId)).url);
      return endereco.compra === alvo.compra && endereco.tela === "disputa";
    };
    if (await naMesmaTela()) {
      const [resultado] = await chrome.scripting.executeScript({ target: { tabId: alvo.abaId }, func: lerSalaDeDisputa });
      const veio = resultado?.result;
      if (veio && Array.isArray(veio.itens) && (await naMesmaTela())) lido = veio;
      else if (veio) mesmaTela = false;
    } else {
      mesmaTela = false;
    }
  } catch {
    lido = null;
  } finally {
    lendoASala = false;
  }
  // A aba saiu da sala: o painel já vai se atualizar pelo aviso da aba.
  if (disputando !== alvo || !mesmaTela) return;
  desenharDisputa(lido);
}

// ---------------------------------------------------------------------------
// Início e o que faz o painel se atualizar
// ---------------------------------------------------------------------------

let espera = 0;
function atualizarLogo() {
  clearTimeout(espera);
  espera = setTimeout(() => void atualizar(), 250);
}

// O portal troca de tela sem recarregar a página: o endereço muda e a aba avisa.
chrome.tabs.onUpdated.addListener((_id, mudanca) => {
  if (mudanca.url !== undefined || mudanca.status === "complete") atualizarLogo();
});
chrome.tabs.onActivated.addListener(atualizarLogo);
chrome.tabs.onRemoved.addListener(atualizarLogo);
// Ligado ou desligado em outro painel deste navegador.
chrome.storage.onChanged.addListener((mudancas, area) => {
  if (area === "local" && "chave" in mudancas) void chrome.storage.local.get("somDaDisputa").then((guardado) => {
  somLigado = guardado.somDaDisputa === true;
});
void lerLigacao().then(() => atualizar(true));
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void atualizar(true);
});

// A pessoa mexe na tela do portal (abre item, digita, salva, troca de página): a conferência
// acompanha, relendo o que está à vista de tempos em tempos enquanto o painel está aberto.
setInterval(() => void conferir(), 2500);
// A sala de disputa muda sozinha (situação, valores, relógio): a leitura é a cada segundo.
setInterval(() => void lerDisputa(), 1000);

void chrome.storage.local.get("somDaDisputa").then((guardado) => {
  somLigado = guardado.somDaDisputa === true;
});
void lerLigacao().then(() => atualizar(true));
