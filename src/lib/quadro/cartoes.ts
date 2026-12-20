// Regras de tela do quadro (Kanban): filtros, ordenação e textos de prazo e de disputa.
// Sem banco e sem React: serve à tela e aos testes. As datas "de dia" (prazo, ata) andam como
// texto AAAA-MM-DD, no horário de Brasília.

import { FUSO } from "../app";

export type ResultadoDoStatus = "andamento" | "ganha" | "perdida" | "sem_resultado";

/** acaoPadrao: a próxima ação que o cartão recebe ao entrar no status (o prazo é calculado no banco). */
export type StatusDoQuadro = { id: string; nome: string; resultado: ResultadoDoStatus; acaoPadrao: string | null };
/** Uma coluna do quadro, com os status dela na ordem. */
export type EtapaDoQuadro = { id: string; nome: string; status: StatusDoQuadro[] };
export type PessoaDaEmpresa = { id: string; nome: string };

export type CartaoDoQuadro = {
  id: string;
  statusId: string;
  statusNome: string;
  etapaId: string;
  resultado: ResultadoDoStatus;
  proximaAcao: string | null;
  /** AAAA-MM-DD */
  prazoAcao: string | null;
  responsavelId: string | null;
  responsavelNome: string | null;
  valorGanho: number | null;
  ataAssinatura: string | null;
  ataRenovacao: string | null;
  ataVigencia: string | null;
  observacoes: string | null;
  /** "PE 780/2026" */
  codigo: string;
  orgao: string;
  modalidade: string;
  numeroCompra: string | null;
  uf: string;
  municipio: string | null;
  objeto: string;
  /** ISO, com fuso. */
  dataDisputa: string | null;
  /** 1 Divulgada, 2 Revogada, 3 Anulada, 4 Suspensa, 99 Excluída do PNCP. */
  situacaoId: number;
  controlePncp: string;
  itensCompativeis: number;
  linkPncp: string | null;
  linkDoPortal: string | null;
  /** Pasta da licitação no Google Drive, quando a integração criou. */
  linkDaPasta: string | null;
  /** A proposta preparada no site, quando existe: quantos itens entram e quanto somam. */
  proposta: {
    situacao: "rascunho" | "pronta";
    itens: number;
    valorTotal: number;
    /** O que a extensão avisou ter cadastrado no portal. null sem nenhum aviso. */
    noPortal: { conferem: number; comAviso: number } | null;
  } | null;
};

export type Filtros = { busca: string; responsavelId: string; soVencidas: boolean };
export const SEM_FILTROS: Filtros = { busca: "", responsavelId: "", soVencidas: false };

const DIA_MS = 86_400_000;
const diaEmBrasilia = new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" });
const horaEmBrasilia = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

/** AAAA-MM-DD de um instante, no horário de Brasília. */
export function diaDe(instante: Date | string): string {
  return diaEmBrasilia.format(typeof instante === "string" ? new Date(instante) : instante);
}

const emUtc = (dia: string) => Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)));

/** Quantos dias de "de" até "ate" (negativo se "ate" já passou). */
export function diasEntre(de: string, ate: string): number {
  return Math.round((emUtc(ate) - emUtc(de)) / DIA_MS);
}

export function somarDias(dia: string, dias: number): string {
  return new Date(emUtc(dia) + dias * DIA_MS).toISOString().slice(0, 10);
}

/** "18/12" e, fora do ano corrente, "18/12/27". */
export function diaCurto(dia: string, hoje: string): string {
  const base = `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  return dia.slice(0, 4) === hoje.slice(0, 4) ? base : `${base}/${dia.slice(2, 4)}`;
}

/** "18/12/2026" */
export function diaCompleto(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
}

export type EstadoDoPrazo = "vencido" | "hoje" | null;

export function estadoDoPrazo(prazo: string | null, hoje: string): EstadoDoPrazo {
  if (!prazo) return null;
  const falta = diasEntre(hoje, prazo);
  return falta < 0 ? "vencido" : falta === 0 ? "hoje" : null;
}

export function textoDoPrazo(prazo: string | null, hoje: string): { texto: string; estado: EstadoDoPrazo } | null {
  if (!prazo) return null;
  const estado = estadoDoPrazo(prazo, hoje);
  const dia = diaCurto(prazo, hoje);
  return {
    estado,
    texto: estado === "vencido" ? `Ação venceu ${dia}` : estado === "hoje" ? "Ação vence hoje" : `Prazo da ação ${dia}`,
  };
}

/** "Disputa hoje 08:00", "Disputa 21/12 08:00, em 5 dias", "Disputa 03/12 09:00". */
export function textoDaDisputa(dataDisputa: string | null, agora: Date): { texto: string; perto: boolean } {
  if (!dataDisputa) return { texto: "Sem data de disputa", perto: false };
  const hoje = diaDe(agora);
  const dia = diaDe(dataDisputa);
  const hora = horaEmBrasilia.format(new Date(dataDisputa));
  const falta = diasEntre(hoje, dia);
  if (falta === 0) return { texto: `Disputa hoje ${hora}`, perto: true };
  const quando = `Disputa ${diaCurto(dia, hoje)} ${hora}`;
  if (falta > 0 && falta <= 7) return { texto: `${quando}, em ${falta} ${falta === 1 ? "dia" : "dias"}`, perto: true };
  return { texto: quando, perto: false };
}

const semAcento = (texto: string) => texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const soDigitos = (texto: string | null) => (texto ?? "").replace(/\D+/g, "");

/** Busca por órgão, código, objeto ou município; só números procura no número do pregão. */
export function casaComABusca(cartao: CartaoDoQuadro, busca: string): boolean {
  const termo = semAcento(busca);
  if (!termo) return true;
  const texto = semAcento([cartao.orgao, cartao.codigo, cartao.numeroCompra, cartao.objeto, cartao.municipio, cartao.uf, cartao.controlePncp].join(" "));
  if (texto.includes(termo)) return true;
  const digitos = soDigitos(busca);
  if (/[a-z]/i.test(termo) || digitos.length < 2) return false;
  return soDigitos(cartao.numeroCompra).includes(digitos) || soDigitos(cartao.controlePncp).includes(digitos);
}

export function filtrar(cartoes: CartaoDoQuadro[], filtros: Filtros, hoje: string): CartaoDoQuadro[] {
  return cartoes.filter(
    (cartao) =>
      (!filtros.responsavelId || cartao.responsavelId === filtros.responsavelId) &&
      (!filtros.soVencidas || estadoDoPrazo(cartao.prazoAcao, hoje) !== null) &&
      casaComABusca(cartao, filtros.busca),
  );
}

/**
 * Dentro da coluna: primeiro quem tem prazo, do mais antigo para o mais distante; depois, pela
 * disputa (as que ainda vão acontecer antes, da mais próxima para a mais distante; em seguida
 * as já disputadas, da mais recente para a mais antiga).
 */
export function ordenar(cartoes: CartaoDoQuadro[], agora: Date): CartaoDoQuadro[] {
  const agoraMs = agora.getTime();
  const disputa = (c: CartaoDoQuadro) => (c.dataDisputa ? new Date(c.dataDisputa).getTime() : null);
  return [...cartoes].sort((a, b) => {
    if (a.prazoAcao && b.prazoAcao && a.prazoAcao !== b.prazoAcao) return a.prazoAcao < b.prazoAcao ? -1 : 1;
    if (a.prazoAcao && !b.prazoAcao) return -1;
    if (!a.prazoAcao && b.prazoAcao) return 1;
    const da = disputa(a);
    const db = disputa(b);
    if (da === null || db === null) return da === null ? (db === null ? a.orgao.localeCompare(b.orgao) : 1) : -1;
    const futuraA = da >= agoraMs;
    const futuraB = db >= agoraMs;
    if (futuraA !== futuraB) return futuraA ? -1 : 1;
    return (futuraA ? da - db : db - da) || a.orgao.localeCompare(b.orgao);
  });
}

/** Os cartões de cada coluna, já ordenados. Toda coluna aparece, mesmo vazia. */
export function distribuir(etapas: EtapaDoQuadro[], cartoes: CartaoDoQuadro[], agora: Date): Map<string, CartaoDoQuadro[]> {
  const porEtapa = new Map<string, CartaoDoQuadro[]>(etapas.map((etapa) => [etapa.id, []]));
  for (const cartao of cartoes) porEtapa.get(cartao.etapaId)?.push(cartao);
  for (const [id, lista] of porEtapa) porEtapa.set(id, ordenar(lista, agora));
  return porEtapa;
}

/** Quantos cartões têm a ação vencida ou vencendo hoje (o número no botão do filtro). */
export function contarVencidas(cartoes: CartaoDoQuadro[], hoje: string): number {
  return cartoes.filter((cartao) => estadoDoPrazo(cartao.prazoAcao, hoje) !== null).length;
}

export const ADIAMENTOS = [1, 3, 7, 14, 30, 60];

/** "+7 dias → 25/12/2026": conta do prazo atual, ou de hoje quando não há prazo ou ele já venceu. */
export function opcoesDeAdiamento(prazo: string | null, hoje: string): { dias: number; dia: string; rotulo: string }[] {
  const base = prazo && diasEntre(hoje, prazo) >= 0 ? prazo : hoje;
  return ADIAMENTOS.map((dias) => {
    const dia = somarDias(base, dias);
    return { dias, dia, rotulo: `+${dias} ${dias === 1 ? "dia" : "dias"} → ${diaCompleto(dia)}` };
  });
}

/** Ao soltar o cartão numa coluna: o que fazer. */
export type DestinoNaColuna =
  | { tipo: "nada" }
  | { tipo: "mover"; statusId: string }
  | { tipo: "escolher"; opcoes: StatusDoQuadro[] };

export function destinoNaColuna(cartao: CartaoDoQuadro, etapa: EtapaDoQuadro): DestinoNaColuna {
  if (etapa.status.length === 0 || etapa.status.some((status) => status.id === cartao.statusId)) return { tipo: "nada" };
  if (etapa.status.length === 1) return { tipo: "mover", statusId: etapa.status[0].id };
  return { tipo: "escolher", opcoes: etapa.status };
}

/** Só o primeiro nome, para caber no cartão. */
export function primeiroNome(nome: string | null): string | null {
  const limpo = (nome ?? "").trim();
  if (!limpo) return null;
  return limpo.includes("@") ? limpo.split("@")[0] : limpo.split(/\s+/)[0];
}

/** O cartão mostra o bloco de valor ganho e ata: status de licitação ganha, ou algum desses campos já preenchido. */
export function mostraDadosDaAta(cartao: Pick<CartaoDoQuadro, "resultado" | "valorGanho" | "ataAssinatura" | "ataRenovacao" | "ataVigencia">): boolean {
  return (
    cartao.resultado === "ganha" ||
    cartao.valorGanho !== null ||
    cartao.ataAssinatura !== null ||
    cartao.ataRenovacao !== null ||
    cartao.ataVigencia !== null
  );
}

export type ValorLido = { valor: number | null } | { erro: string };

/**
 * Lê um valor em reais como se escreve no Brasil: "48.250,00", "48250", "R$ 1.234,5".
 * Ponto é separador de milhar ("48.250" são quarenta e oito mil), a não ser no formato de
 * calculadora, com uma ou duas casas ("1234.56"). Em branco limpa o campo.
 */
export function lerValorEmReais(texto: string): ValorLido {
  const limpo = texto.replace(/r\$/i, "").replace(/\s/g, "");
  if (limpo === "") return { valor: null };
  const erro = { erro: "Escreva o valor assim: 48.250,00" };
  let numero: number;
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(limpo) || /^\d+(,\d{1,2})?$/.test(limpo)) {
    numero = Number(limpo.replace(/\./g, "").replace(",", "."));
  } else if (/^\d+\.\d{1,2}$/.test(limpo)) {
    numero = Number(limpo);
  } else {
    return erro;
  }
  if (!Number.isFinite(numero) || numero > 1e13) return erro;
  return { valor: Math.round(numero * 100) / 100 };
}
