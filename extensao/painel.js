// Painel lateral da extensão (etapa 13.2). Só lê e mostra:
//   - olha o ENDEREÇO da aba do Compras.gov.br para saber qual pregão está aberto;
//   - pede ao serviço do Licita Saúde a proposta que a empresa preparou para ele;
//   - não digita, não clica e não salva nada no portal, e não manda ao site nada do que
//     está na tela do portal.
import { SITE } from "./config.js";
import { decomporCompra, lerEndereco, PORTAL } from "./lib/compra.js";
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
  conteudo.replaceChildren(...nos.filter((n) => !!n).map((n) => (typeof n === "string" ? document.createTextNode(n) : n)));
}

function linkDoSite(caminho, texto) {
  return el("a", { href: `${SITE}${caminho}`, target: "_blank", rel: "noopener" }, [texto]);
}

function avisoSoLe() {
  return el("p", { class: "so-le", "data-testid": "so-le" }, [
    "Nesta versão a extensão só mostra a proposta. Ela não digita nem salva nada no portal.",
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
  await chrome.storage.local.remove(["chave", "empresa", "pessoa"]);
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
  ]);
}

/**
 * @param {Record<string, any>} resposta o que o serviço devolveu
 * @param {string} compra
 * @param {"proposta" | "disputa" | "outra"} tela
 */
function telaDaProposta(resposta, compra, tela) {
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
    pronta ? null : el("p", { class: "aviso", role: "status", "data-testid": "aviso-em-preparo" }, ["A proposta ainda não foi marcada como pronta no site. Os valores abaixo podem mudar."]),
    tela === "proposta" ? null : el("p", { class: "discreto", "data-testid": "outra-tela" }, ["Para cadastrar, abra a tela “Cadastrar proposta” deste pregão no portal."]),
    itens.length > 0 ? el("ul", { class: "itens", "data-testid": "itens-da-proposta" }, itens.map(cartaoDoItem)) : el("p", { class: "discreto" }, ["Nenhum item marcado para entrar na proposta."]),
    avisoSoLe(),
  );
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
  if (resposta.ok) return telaDaProposta(resposta, endereco.compra, endereco.tela);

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
  if (area === "local" && "chave" in mudancas) void lerLigacao().then(() => atualizar(true));
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void atualizar(true);
});

void lerLigacao().then(() => atualizar(true));
