// Decide o que a extensão marca no Termo de Aceitação e nas declarações de desempate da tela
// "Cadastrar proposta" (parte 13.3, entrega 2) e conduz a marcação. Quem lê e clica na tela é
// lib/declaracoes-na-tela.js.
//
// Regras (decisão do dono do projeto em 16/12/2026, docs/PROPOSTA-E-DISPUTA.md):
//   - a extensão só marca o que o responsável pela empresa autorizou em Configurações;
//   - o termo só é aceito se o texto na tela for o da versão autorizada (o texto abaixo);
//   - resposta que já está marcada no portal nunca é trocada: se for diferente do padrão, a
//     extensão avisa e a pessoa decide;
//   - na dúvida (tela não reconhecida, texto diferente, caixa travada), não marca e avisa.

/** Data em que o texto do termo foi lido no portal. A mesma de src/lib/proposta/declaracoes.ts. */
export const VERSAO_DO_TERMO = "2026-12-16";

/** O texto do diálogo "Termo de aceitação das declarações", como foi lido no portal. */
export const TERMO = {
  titulos: ["Condições de participação", "Declarações para fins de habilitação", "Declarações de cumprimento à legislação trabalhista"],
  declaracoes: [
    "Manifesto ciência em relação ao inteiro teor do ato convocatório e dos seus anexos, concordo com suas condições, respondendo pela veracidade das informações prestadas, na forma da lei.",
    "Declaro que minha proposta econômica compreenderá a integralidade dos custos para atendimento dos direitos trabalhistas assegurados na Constituição Federal de 1988, nas leis trabalhistas, nas normas infralegais, nas convenções coletivas de trabalho e nos termos de ajustamento de conduta vigentes na data da sua entrega em definitivo.",
    "Atendo aos requisitos de habilitação previstos em lei e no instrumento convocatório.",
    "Inexiste impedimento à minha habilitação e comunicarei a superveniência de ocorrência impeditiva ao órgão ou entidade contratante.",
    "Cumpro as exigências de reserva de cargos para pessoa com deficiência e para reabilitado da Previdência Social, previstas em lei e em outras normas específicas, quando cabíveis.",
    "Manifesto ciência em relação a todas as informações e condições locais para o cumprimento das obrigações objeto da licitação.",
    "Cumpro o disposto no inciso XXXIII do art. 7º da Constituição Federal de 1988, que proíbe o trabalho noturno, perigoso ou insalubre a menores de dezoito e de qualquer trabalho a menores de dezesseis anos, salvo na condição de aprendiz, a partir de quatorze anos.",
    "Observo os incisos III e IV do art. 1º e cumpro o disposto no inciso III do art. 5º, todos da Constituição Federal de 1988, que veda o tratamento desumano ou degradante.",
    "Cumpro a reserva de cargos prevista em lei para aprendiz, bem como as reservas de cargos previstas em outras normas específicas, quando cabíveis.",
  ],
};

/** O começo de cada declaração de desempate, como aparece na tela: tem de estar junto do par Sim/Não. */
export const FRASES_DE_DESEMPATE = {
  equidade: "Declaro que desenvolvo ações de equidade entre mulheres e homens no ambiente de trabalho",
  integridade: "Declaro que desenvolvo programa de integridade",
};

export const NOME_DA_DECLARACAO = {
  termo: "Termo de Aceitação",
  equidade: "Equidade entre mulheres e homens",
  integridade: "Programa de integridade",
};

/** @typedef {"termo" | "equidade" | "integridade"} Declaracao */
/** @typedef {import("./declaracoes-na-tela.js").DeclaracoesLidas} DeclaracoesLidas */
/**
 * @typedef {{
 *   aceitar_termo: boolean, termo_versao: string,
 *   equidade: boolean | null, integridade: boolean | null,
 *   autorizado_nome: string | null, autorizado_em: string | null,
 * }} Padrao o que o responsável autorizou em Configurações
 */

/** O pedido para a peça que age na tela, sempre com o texto esperado. */
export const pedidoDeDeclaracoes = (acao, mais = {}) => ({ acao, termo: TERMO, frases: FRASES_DE_DESEMPATE, ...mais });

/**
 * Confere o formato do padrão que veio do site. Qualquer coisa fora do formato vira "sem padrão".
 * @param {unknown} valor
 * @returns {Padrao | null}
 */
export function lerPadrao(valor) {
  if (!valor || typeof valor !== "object") return null;
  const v = /** @type {Record<string, unknown>} */ (valor);
  const resposta = (r) => r === true || r === false || r === null || r === undefined;
  if (typeof v.aceitar_termo !== "boolean" || typeof v.termo_versao !== "string" || !resposta(v.equidade) || !resposta(v.integridade)) return null;
  return {
    aceitar_termo: v.aceitar_termo,
    termo_versao: v.termo_versao,
    equidade: typeof v.equidade === "boolean" ? v.equidade : null,
    integridade: typeof v.integridade === "boolean" ? v.integridade : null,
    autorizado_nome: typeof v.autorizado_nome === "string" && v.autorizado_nome.trim() ? v.autorizado_nome.trim() : null,
    autorizado_em: typeof v.autorizado_em === "string" ? v.autorizado_em : null,
  };
}

/**
 * @typedef {"aceito" | "marcar" | "nao_autorizado" | "sem_padrao" | "outra_versao" | "nao_lido"} EstadoDoTermo
 * @typedef {"igual" | "ja_marcado" | "diferente" | "marcar" | "nao_marca" | "sem_padrao" | "travado" | "texto_diferente" | "nao_lido"} EstadoDoDesempate
 * @typedef {{
 *   termo: { estado: EstadoDoTermo },
 *   equidade: { estado: EstadoDoDesempate, noPortal: "sim" | "nao" | null, quer: "sim" | "nao" | null },
 *   integridade: { estado: EstadoDoDesempate, noPortal: "sim" | "nao" | null, quer: "sim" | "nao" | null },
 * }} PlanoDasDeclaracoes
 */

/**
 * @param {Padrao | null} padrao
 * @param {DeclaracoesLidas} lido
 * @returns {PlanoDasDeclaracoes}
 */
export function planejarDeclaracoes(padrao, lido) {
  /** @returns {EstadoDoTermo} */
  const termo = () => {
    if (lido.termo.aceito === true) return "aceito";
    if (lido.termo.aceito !== false) return "nao_lido";
    if (!padrao) return "sem_padrao";
    if (!padrao.aceitar_termo) return "nao_autorizado";
    if (padrao.termo_versao !== VERSAO_DO_TERMO) return "outra_versao";
    return "marcar";
  };
  /** @param {"equidade" | "integridade"} qual */
  const desempate = (qual) => {
    const naTela = lido.desempate[qual];
    const quer = padrao && padrao[qual] !== null ? (padrao[qual] ? "sim" : "nao") : null;
    const noPortal = naTela.resposta === "sim" || naTela.resposta === "nao" ? naTela.resposta : null;
    /** @type {EstadoDoDesempate} */
    let estado;
    if (naTela.resposta === "nao_lido") estado = "nao_lido";
    else if (noPortal) estado = quer === null ? "ja_marcado" : quer === noPortal ? "igual" : "diferente";
    else if (!padrao) estado = "sem_padrao";
    else if (quer === null) estado = "nao_marca";
    else if (naTela.travado) estado = "travado";
    else if (!naTela.textoConfere) estado = "texto_diferente";
    else estado = "marcar";
    return { estado, noPortal, quer: /** @type {"sim" | "nao" | null} */ (quer) };
  };
  return { termo: { estado: termo() }, equidade: desempate("equidade"), integridade: desempate("integridade") };
}

/**
 * O que a extensão ainda vai marcar sozinha: o que o plano manda e não ficou pendente.
 * @param {PlanoDasDeclaracoes} plano
 * @param {(qual: Declaracao) => boolean} [pendente]
 * @returns {Declaracao[]}
 */
export function declaracoesAMarcar(plano, pendente = () => false) {
  return /** @type {Declaracao[]} */ (["termo", "equidade", "integridade"]).filter((qual) => plano[qual].estado === "marcar" && !pendente(qual));
}

/**
 * O portal só libera os itens depois do termo aceito e das declarações escolhidas: enquanto a
 * tela mostra o aviso (ou o termo sem aceite), não adianta tentar abrir item.
 * @param {DeclaracoesLidas | null} lido
 */
export function portalEsperaDeclaracoes(lido) {
  return !!lido && (lido.aviso || lido.termo.aceito === false);
}

/** Por que a extensão não marcou, para o painel. */
export const MOTIVOS_DAS_DECLARACOES = {
  sem_link_do_termo: "não achei o link do Termo de Aceitação na tela",
  termo_nao_esta_pendente: "a tela não mostra o termo como pendente",
  dialogo_nao_abriu: "o diálogo do termo não abriu",
  dialogo_nao_reconhecido: "não reconheci o diálogo do termo",
  dialogo_fechado: "o diálogo do termo fechou antes da hora",
  dialogo_aberto: "há um diálogo aberto na tela do portal",
  texto_diferente: "o texto na tela não é o que a empresa autorizou",
  caixas_diferentes: "o diálogo não tem as nove caixas esperadas",
  caixas_travadas: "as caixas do termo estão travadas",
  caixa_escondida: "uma caixa do termo não está à vista",
  caixas_desmarcadas: "o portal não deixou marcar todas as caixas",
  nao_marcou: "o portal não deixou marcar todas as caixas",
  sem_botao_confirmar: "não achei o botão Confirmar do termo",
  confirmar_apagado: "o botão Confirmar do termo estava apagado",
  nao_confirmou: "o portal não confirmou a marcação",
  sem_sanfona: "não achei as declarações de desempate à vista",
  escondido: "a declaração não está à vista na tela",
  ja_respondida: "já havia outra resposta marcada no portal",
  travado: "o portal não deixou marcar",
  nao_lido: "não consegui ler a declaração na tela",
  tela_mudou: "a tela do portal mudou no meio",
  erro: "a extensão não conseguiu agir na tela",
};

/**
 * @typedef {{ tipo: "feito", resposta?: "sim" | "nao" } | { tipo: "pendente", motivo: string, detalhe: string }} Desfecho
 */

/**
 * Marca o que o padrão manda, uma declaração por vez, sempre relendo a tela.
 *
 * @param {{
 *   agir: (pedido: ReturnType<typeof pedidoDeDeclaracoes>) => Promise<{ ok: boolean, motivo?: string, lido?: DeclaracoesLidas } | null>,
 *   padrao: Padrao | null,
 *   pular?: (qual: Declaracao) => boolean,
 *   continuar?: () => boolean,
 *   aoComecar?: (qual: Declaracao) => void,
 *   passo?: number,
 *   limites?: Partial<typeof LIMITES>,
 * }} opcoes
 * @returns {Promise<{ desfechos: Partial<Record<Declaracao, Desfecho>>, lido: DeclaracoesLidas | null }>}
 */
export async function marcarDeclaracoes({ agir, padrao, pular = () => false, continuar = () => true, aoComecar = () => {}, passo = 300, limites = {} }) {
  const tempo = { ...LIMITES, ...limites };
  const pausa = (ms) => new Promise((pronto) => setTimeout(pronto, ms));
  const pedir = async (acao, mais) => (await agir(pedidoDeDeclaracoes(acao, mais))) ?? { ok: false, motivo: "erro" };
  const ler = async () => (await pedir("ler")).lido ?? null;
  /** Relê até a condição valer ou o tempo acabar. */
  const esperar = async (condicao, limite) => {
    const fim = Date.now() + limite;
    for (;;) {
      const lido = await ler();
      if (lido && condicao(lido)) return lido;
      if (Date.now() >= fim || !continuar()) return null;
      await pausa(passo);
    }
  };
  /** @returns {Desfecho} */
  const pendente = (motivo, detalhe = "") => ({ tipo: "pendente", motivo: motivo ?? "erro", detalhe });

  /** @returns {Promise<Desfecho>} */
  async function aceitarTermo() {
    // Desistir é fechar o diálogo sem confirmar: nada fica aceito.
    const desistir = async (motivo, detalhe = "") => {
      await pedir("fechar_termo");
      return pendente(motivo, detalhe);
    };
    const abriu = await pedir("abrir_termo");
    if (!abriu.ok) return pendente(abriu.motivo);
    if (!(await esperar((lido) => lido.dialogo !== null, tempo.abrir))) return pendente("dialogo_nao_abriu");
    // Espera o diálogo terminar de aparecer: duas leituras seguidas iguais.
    let anterior = "";
    const parado = await esperar((lido) => {
      const agora = JSON.stringify(lido.dialogo);
      const igual = agora === anterior && !!lido.dialogo?.reconhecido && lido.dialogo.caixas > 0;
      anterior = agora;
      return igual;
    }, tempo.abrir);
    const dialogo = (parado ?? (await ler()))?.dialogo;
    if (!dialogo) return pendente("dialogo_fechado");
    if (!dialogo.reconhecido) return desistir("dialogo_nao_reconhecido");
    if (!dialogo.confere) {
      return desistir("texto_diferente", dialogo.sobra ? `trecho que não é do texto autorizado: “${dialogo.sobra}”` : `${dialogo.faltam} trecho(s) do texto autorizado não aparecem na tela`);
    }
    if (dialogo.caixas !== TERMO.declaracoes.length) return desistir("caixas_diferentes");
    if (dialogo.travadas > 0) return desistir("caixas_travadas");

    const todasMarcadas = (lido) => !!lido.dialogo && lido.dialogo.caixas === TERMO.declaracoes.length && lido.dialogo.marcadas === lido.dialogo.caixas;
    const marcou = await pedir("marcar_termo");
    if (!marcou.ok) return desistir(marcou.motivo);
    let cheio = await esperar(todasMarcadas, tempo.marcar);
    if (!cheio && dialogo.temMarcarTodas) {
      // Segunda forma: o botão "Marcar todas" do próprio diálogo.
      const todas = await pedir("marcar_todas");
      if (todas.ok) cheio = await esperar(todasMarcadas, tempo.marcar);
    }
    if (!cheio) return desistir("nao_marcou");
    // O botão Confirmar pode levar um instante para acender depois da última caixa.
    const pronto = await esperar((lido) => todasMarcadas(lido) && !!lido.dialogo?.temConfirmar && !lido.dialogo.confirmarApagado, tempo.marcar);
    if (!pronto) return desistir(cheio.dialogo?.temConfirmar ? "confirmar_apagado" : "sem_botao_confirmar");

    const confirmou = await pedir("confirmar_termo");
    if (!confirmou.ok) return desistir(confirmou.motivo);
    const aceito = await esperar((lido) => lido.dialogo === null && lido.termo.aceito === true, tempo.confirmar);
    return aceito ? { tipo: "feito" } : pendente("nao_confirmou");
  }

  /** @param {"equidade" | "integridade"} qual @param {"sim" | "nao"} quer @returns {Promise<Desfecho>} */
  async function marcarDesempate(qual, quer) {
    const antes = await ler();
    if (!antes) return pendente("erro");
    if (!antes.desempate[qual].aVista) {
      const abriu = await pedir("abrir_desempate");
      if (!abriu.ok) return pendente(abriu.motivo);
      if (!(await esperar((lido) => lido.desempate[qual].aVista, tempo.marcar))) return pendente("escondido");
    }
    const clicou = await pedir("desempate", { qual, resposta: quer });
    if (!clicou.ok) return pendente(clicou.motivo);
    const marcado = await esperar((lido) => lido.desempate[qual].resposta === quer, tempo.marcar);
    return marcado ? { tipo: "feito", resposta: quer } : pendente("nao_confirmou");
  }

  /** @type {Partial<Record<Declaracao, Desfecho>>} */
  const desfechos = {};
  for (const qual of /** @type {Declaracao[]} */ (["termo", "equidade", "integridade"])) {
    if (!continuar()) break;
    if (pular(qual)) continue;
    const lido = await ler();
    if (!lido) break;
    const plano = planejarDeclaracoes(padrao, lido);
    if (plano[qual].estado !== "marcar") continue;
    aoComecar(qual);
    desfechos[qual] = qual === "termo" ? await aceitarTermo() : await marcarDesempate(qual, /** @type {"sim" | "nao"} */ (plano[qual].quer));
    await pausa(passo);
  }
  return { desfechos, lido: await ler() };
}

/** Quanto esperar a tela em cada passo, em milissegundos. */
const LIMITES = { abrir: 6000, marcar: 3000, confirmar: 10000 };

const simOuNao = (resposta) => (resposta === "sim" ? "Sim" : "Não");

/**
 * As linhas do quadro "Declarações" do painel.
 * @param {PlanoDasDeclaracoes} plano
 * @param {{
 *   padrao: Padrao | null,
 *   pendentes?: Partial<Record<Declaracao, { motivo: string, detalhe: string }>>,
 *   registros?: Partial<Record<Declaracao, { em: string, resposta?: string }>>,
 *   marcando?: Declaracao | null,
 *   quando?: (data: string) => string,
 * }} contexto
 * @returns {{ qual: Declaracao, estado: string, tom: "ok" | "ruim" | "atencao" | "neutro", texto: string }[]}
 */
export function linhasDasDeclaracoes(plano, { padrao, pendentes = {}, registros = {}, marcando = null, quando = (data) => data }) {
  const autorizado = padrao ? `pelo padrão autorizado${padrao.autorizado_nome ? ` por ${padrao.autorizado_nome}` : ""}${padrao.autorizado_em ? ` em ${quando(padrao.autorizado_em)}` : ""}` : "";
  /** @type {ReturnType<typeof linhasDasDeclaracoes>} */
  const linhas = [];
  for (const qual of /** @type {Declaracao[]} */ (["termo", "equidade", "integridade"])) {
    const nome = NOME_DA_DECLARACAO[qual];
    const estado = plano[qual].estado;
    const registro = registros[qual];
    const pendente = pendentes[qual];
    const feitoPelaExtensao = registro ? ` pela extensão em ${quando(registro.em)}` : "";
    /** @type {"ok" | "ruim" | "atencao" | "neutro"} */
    let tom = "neutro";
    let texto = "";
    let mostra = estado;
    if (marcando === qual) {
      mostra = "marcando";
      texto = `${nome}: marcando no portal...`;
    } else if (pendente && estado === "marcar") {
      mostra = "pendente";
      tom = "ruim";
      texto = `${nome}: a extensão não marcou, porque ${MOTIVOS_DAS_DECLARACOES[pendente.motivo] ?? MOTIVOS_DAS_DECLARACOES.erro}${pendente.detalhe ? ` (${pendente.detalhe})` : ""}. Marque no portal.`;
    } else if (qual === "termo") {
      if (estado === "aceito") {
        tom = "ok";
        texto = registro ? `${nome}: aceito${feitoPelaExtensao}, ${autorizado || "pelo padrão da empresa"}.` : `${nome}: já aceito no portal.`;
      } else if (estado === "marcar") texto = `${nome}: a extensão vai aceitar, ${autorizado}.`;
      else {
        tom = "atencao";
        texto =
          estado === "nao_autorizado"
            ? `${nome}: falta aceitar no portal. Pelo padrão da empresa, a extensão não aceita o termo.`
            : estado === "sem_padrao"
              ? `${nome}: falta aceitar no portal. A empresa ainda não definiu o padrão das declarações (Configurações, no site).`
              : estado === "outra_versao"
                ? `${nome}: falta aceitar no portal. A autorização da empresa vale para outra versão do texto do termo${padrao ? ` (${padrao.termo_versao})` : ""}; esta extensão conhece a de ${VERSAO_DO_TERMO}. Atualize a extensão ou autorize de novo em Configurações.`
                : `${nome}: não achei o termo nesta tela. Confira no portal.`;
      }
    } else {
      const d = plano[qual];
      if (estado === "igual") {
        tom = "ok";
        texto = `${nome}: ${simOuNao(d.noPortal)} no portal${registro ? `, marcado${feitoPelaExtensao}` : ""}, igual ao padrão da empresa.`;
      } else if (estado === "ja_marcado") texto = `${nome}: ${simOuNao(d.noPortal)} no portal.`;
      else if (estado === "marcar") texto = `${nome}: a extensão vai marcar ${simOuNao(d.quer)}, ${autorizado}.`;
      else {
        tom = "atencao";
        texto =
          estado === "diferente"
            ? `${nome}: no portal está ${simOuNao(d.noPortal)}, e o padrão da empresa é ${simOuNao(d.quer)}. A extensão não troca resposta já marcada: confira.`
            : estado === "nao_marca"
              ? `${nome}: falta marcar no portal. Pelo padrão da empresa, a extensão não marca esta declaração.`
              : estado === "sem_padrao"
                ? `${nome}: falta marcar no portal. A empresa ainda não definiu o padrão das declarações (Configurações, no site).`
                : estado === "travado"
                  ? `${nome}: sem resposta no portal, e o portal não deixa marcar agora. Confira no portal.`
                  : estado === "texto_diferente"
                    ? `${nome}: o texto desta declaração na tela não é o que a empresa autorizou. A extensão não marca: marque no portal.`
                    : `${nome}: não achei esta declaração na tela. Confira no portal.`;
      }
    }
    linhas.push({ qual, estado: mostra, tom, texto });
  }
  return linhas;
}
