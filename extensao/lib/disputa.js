// O quadro "Disputa" do painel (etapa 13.4): junta a proposta do site (com o piso de cada
// item) ao que a sala de disputa do portal mostra (lido por ler-disputa.js).
// Roda no painel da extensão: nada do que veio da sala sai do navegador.
import { lerNumero } from "./comparar.js";

/**
 * @typedef {import("./ler-disputa.js").ItemDaSala} ItemDaSala
 * @typedef {ReturnType<typeof import("./ler-disputa.js").lerSalaDeDisputa>} Sala
 * @typedef {"aberta" | "aleatorio" | "fechada" | "encerrada" | "aguardando" | "reinicio" | "anulado" | "outra"} Etapa
 * @typedef {"abaixo" | "no_piso" | "acima" | null} LadoDoPiso
 * @typedef {{
 *   numero: number,
 *   descricao: string,
 *   naAba: boolean,
 *   etapa: Etapa | null,
 *   situacaoNaTela: string | null,
 *   emDisputa: boolean,
 *   posicao: "ganhando" | "perdendo" | "sem_posicao" | null,
 *   tempo: string | null,
 *   melhor: number | null,
 *   meu: number | null,
 *   melhorNaTela: string | null,
 *   meuNaTela: string | null,
 *   piso: number | null,
 *   comparavel: boolean,
 *   melhorEPiso: LadoDoPiso,
 *   distancia: number | null,
 *   meuEPiso: LadoDoPiso,
 *   folga: number | null,
 * }} LinhaDaDisputa
 *
 * etapa: o que a situação da tela quer dizer; null se o item não está na aba à vista.
 * comparavel: os valores da tela estão em reais e por unidade, como o piso do site.
 * melhorEPiso / distancia: o melhor valor da sala contra o piso (distância sempre positiva).
 * meuEPiso / folga: o meu último valor contra o piso (quanto ainda dá para baixar).
 */

const NOMES_DAS_ABAS = { aguardando: "Aguardando disputa", em_disputa: "Em disputa", encerrados: "Encerrados" };

/** @param {Sala["aba"]} aba */
export function nomeDaAba(aba) {
  return aba ? NOMES_DAS_ABAS[aba] : "";
}

const simples = (texto) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * O que a situação escrita na tela quer dizer. Decide pelo texto, nunca pelo relógio: no
 * período aleatório o relógio some com a disputa aberta.
 * @param {string | null} situacao
 * @param {Sala["aba"]} aba
 * @returns {Etapa}
 */
export function etapaDaSituacao(situacao, aba) {
  const texto = simples(situacao);
  if (!texto) return aba === "aguardando" ? "aguardando" : aba === "encerrados" ? "encerrada" : "outra";
  if (/^etapa aberta \(aleatorio\)$/.test(texto)) return "aleatorio";
  if (texto === "etapa aberta") return "aberta";
  if (texto === "etapa fechada") return "fechada";
  if (texto === "disputa encerrada") return "encerrada";
  if (/^aguardando decisao sobre reinicio/.test(texto)) return "reinicio";
  if (texto === "anulado") return "anulado";
  if (texto === "aguardando abertura") return "aguardando";
  return "outra";
}

const EM_DISPUTA = new Set(["aberta", "aleatorio", "fechada"]);
const MEIO_CENTAVO = 0.00005;

/** @returns {{ lado: LadoDoPiso, distancia: number | null }} */
function contraOPiso(valor, piso) {
  if (valor === null || piso === null) return { lado: null, distancia: null };
  const diferenca = valor - piso;
  if (Math.abs(diferenca) < MEIO_CENTAVO) return { lado: "no_piso", distancia: 0 };
  return { lado: diferenca > 0 ? "acima" : "abaixo", distancia: Math.abs(diferenca) };
}

/**
 * @param {{ numero: number, descricao?: string | null, valor_final_minimo?: number | string | null }[]} itensDaProposta
 * @param {Sala} sala
 * @returns {{ linhas: LinhaDaDisputa[], foraDaProposta: number }}
 * foraDaProposta: itens da aba à vista que não estão na proposta do site.
 */
export function montarDisputa(itensDaProposta, sala) {
  const naSala = new Map(sala.itens.map((item) => [item.numero, item]));
  const daProposta = new Set(itensDaProposta.map((item) => Number(item.numero)));
  const linhas = itensDaProposta.map((item) => {
    const numero = Number(item.numero);
    const lido = naSala.get(numero) ?? null;
    const pisoLido = item.valor_final_minimo === null || item.valor_final_minimo === undefined || item.valor_final_minimo === "" ? null : Number(item.valor_final_minimo);
    const piso = pisoLido !== null && Number.isFinite(pisoLido) && pisoLido > 0 ? pisoLido : null;
    /** @type {LinhaDaDisputa} */
    const linha = {
      numero,
      descricao: String(item.descricao ?? ""),
      naAba: lido !== null,
      etapa: null,
      situacaoNaTela: null,
      emDisputa: false,
      posicao: null,
      tempo: null,
      melhor: null,
      meu: null,
      melhorNaTela: null,
      meuNaTela: null,
      piso,
      comparavel: false,
      melhorEPiso: null,
      distancia: null,
      meuEPiso: null,
      folga: null,
    };
    if (!lido) return linha;
    linha.etapa = etapaDaSituacao(lido.situacao, sala.aba);
    linha.situacaoNaTela = lido.situacao;
    linha.emDisputa = EM_DISPUTA.has(linha.etapa);
    // Na etapa fechada (e sempre que o polegar não aparece) a tela não diz quem está ganhando:
    // o painel mostra "sem posição", nunca repete a última.
    linha.posicao = lido.posicao ?? (linha.emDisputa ? "sem_posicao" : null);
    // Relógio só vale junto de uma etapa que tem contagem.
    linha.tempo = linha.etapa === "aberta" || linha.etapa === "fechada" ? lido.tempo : null;
    linha.melhor = lerNumero(lido.melhor);
    linha.meu = lerNumero(lido.meu);
    linha.melhorNaTela = lido.melhor;
    linha.meuNaTela = lido.meu;
    // O piso do site é em reais, por unidade: só comparo com valor da tela do mesmo tipo.
    linha.comparavel = lido.unitario && [lido.melhor, lido.meu].every((valor) => valor === null || /R\$/.test(valor));
    if (linha.comparavel) {
      const melhor = contraOPiso(linha.melhor, piso);
      linha.melhorEPiso = melhor.lado;
      linha.distancia = melhor.distancia;
      const meu = contraOPiso(linha.meu, piso);
      linha.meuEPiso = meu.lado;
      linha.folga = meu.distancia;
    }
    return linha;
  });
  // Primeiro o que está em disputa agora; depois, pela ordem dos itens.
  linhas.sort((a, b) => Number(b.emDisputa) - Number(a.emDisputa) || a.numero - b.numero);
  return { linhas, foraDaProposta: sala.itens.filter((item) => !daProposta.has(item.numero)).length };
}

/** @param {LinhaDaDisputa[]} linhas */
export function contarDisputa(linhas) {
  const emDisputa = linhas.filter((linha) => linha.emDisputa);
  return {
    naAba: linhas.filter((linha) => linha.naAba).length,
    emDisputa: emDisputa.length,
    ganhando: emDisputa.filter((linha) => linha.posicao === "ganhando").length,
    perdendo: emDisputa.filter((linha) => linha.posicao === "perdendo").length,
    semPosicao: emDisputa.filter((linha) => linha.posicao === "sem_posicao").length,
    noPiso: emDisputa.filter((linha) => linha.melhorEPiso === "no_piso" || linha.melhorEPiso === "abaixo").length,
  };
}

/**
 * O que mudou de uma leitura para a outra e merece o aviso sonoro:
 *   - "perdendo": o item em disputa estava ganhando e passou a perder;
 *   - "piso": o melhor valor da sala chegou ao piso (ou passou dele).
 * A primeira leitura (anterior vazia) e o item que acabou de aparecer na aba não avisam: só
 * conta a mudança vista pela extensão.
 * @param {LinhaDaDisputa[] | null} anterior
 * @param {LinhaDaDisputa[]} atual
 * @returns {{ numero: number, motivo: "perdendo" | "piso" }[]}
 */
export function avisosDaDisputa(anterior, atual) {
  if (!anterior) return [];
  const antes = new Map(anterior.map((linha) => [linha.numero, linha]));
  const avisos = [];
  for (const linha of atual) {
    const era = antes.get(linha.numero);
    if (!era || !era.naAba || !linha.emDisputa) continue;
    if (linha.posicao === "perdendo" && era.posicao === "ganhando") avisos.push({ numero: linha.numero, motivo: /** @type {const} */ ("perdendo") });
    const noPiso = (l) => l.melhorEPiso === "no_piso" || l.melhorEPiso === "abaixo";
    if (noPiso(linha) && era.melhorEPiso === "acima") avisos.push({ numero: linha.numero, motivo: /** @type {const} */ ("piso") });
  }
  return avisos;
}
