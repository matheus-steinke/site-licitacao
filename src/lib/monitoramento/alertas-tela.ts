// Alertas na tela (etapas 11.2 e 11.4b): o que o sino, o selo do cartão e o chat mostram. O
// alerta vem de uma mensagem do chat do pregão ou de um evento do PNCP.
// Só contas e textos, sem rede: quem busca no banco é o componente AlertasAoVivo.

import { codigoDaLicitacao } from "../codigo-da-licitacao";
import { descreverMotivos, quandoEOPrazo, quantoFalta, ROTULO_DO_PRAZO, type NivelDoAlerta, type TipoDoPrazo } from "./alertas";
import { lerEnvio, type EnvioNaTela } from "./claude-tela";
import { TEXTO_DO_MOTIVO_DO_PNCP, textoDoAlertaDeEvento, type MotivoDoPncp } from "./linha-do-tempo";

export type PrazoNaTela = { tipo: TipoDoPrazo; em: string | null; trecho: string };

/** Um alerta aberto (ainda não marcado como visto), com a mensagem e a licitação. */
export type AlertaNaTela = {
  id: number;
  nivel: NivelDoAlerta;
  motivos: string[];
  palavras: string[];
  prazo: PrazoNaTela | null;
  criadoEm: string;
  /** A mensagem do chat que gerou o alerta. null = o alerta veio de um evento do PNCP. */
  mensagemId: number | null;
  /** O tipo do evento do PNCP que gerou o alerta ("arquivo", "resultado"…). null = alerta do chat. */
  evento: string | null;
  /** Hora da mensagem ou do evento. */
  enviadaEm: string;
  /** O texto da mensagem; no alerta de evento, a frase que resume o evento. */
  texto: string;
  item: string | null;
  oportunidadeId: string;
  /** "PE 780/2026". */
  codigo: string;
  orgao: string;
  uf: string | null;
  /** O envio à tarefa do Claude (etapa 11.3). null = não foi enviado. */
  envio: EnvioNaTela | null;
};

/** Colunas pedidas à view chat_alertas_lista. */
export const COLUNAS_DO_ALERTA =
  "id, nivel, motivos, palavras, prazo_tipo, prazo_em, prazo_trecho, criado_em, mensagem_id, enviada_em, texto, item, oportunidade_id, modalidade_nome, numero_compra, ano, uf, orgao_razao_social, envio_situacao, envio_em, envio_sessao_url, envio_erro, evento_id, evento_tipo, evento_detalhes, quantidade";

/** Uma linha da view chat_alertas_lista (numa view, todas as colunas vêm como opcionais). */
export type LinhaDoAlerta = {
  id: number | null;
  nivel: string | null;
  motivos: string[] | null;
  palavras: string[] | null;
  prazo_tipo: string | null;
  prazo_em: string | null;
  prazo_trecho: string | null;
  criado_em: string | null;
  mensagem_id: number | null;
  enviada_em: string | null;
  texto: string | null;
  item: string | null;
  oportunidade_id: string | null;
  modalidade_nome: string | null;
  numero_compra: string | null;
  ano: number | null;
  uf: string | null;
  orgao_razao_social: string | null;
  envio_situacao?: string | null;
  envio_em?: string | null;
  envio_sessao_url?: string | null;
  envio_erro?: string | null;
  evento_id?: number | null;
  evento_tipo?: string | null;
  evento_detalhes?: unknown;
  quantidade?: number | null;
};

function ehTipoDoPrazo(valor: string | null): valor is TipoDoPrazo {
  return valor === "prazo" || valor === "retorno" || valor === "data";
}

/** O prazo de um alerta, a partir das três colunas do banco. null = a mensagem não traz prazo. */
export function lerPrazoDoAlerta(tipo: string | null, em: string | null, trecho: string | null): PrazoNaTela | null {
  return ehTipoDoPrazo(tipo) && trecho ? { tipo, em, trecho } : null;
}

/** Converte a linha do banco. null = linha incompleta (não deveria acontecer). */
export function lerAlerta(linha: LinhaDoAlerta): AlertaNaTela | null {
  if (linha.id === null || !linha.oportunidade_id || !linha.enviada_em || !linha.criado_em) return null;
  if (linha.nivel !== "urgente" && linha.nivel !== "importante") return null;
  const evento = linha.evento_id != null ? (linha.evento_tipo ?? "") : null;
  if (linha.mensagem_id === null && evento === null) return null;
  const motivos = linha.motivos ?? [];
  return {
    id: linha.id,
    nivel: linha.nivel,
    motivos,
    palavras: linha.palavras ?? [],
    prazo: lerPrazoDoAlerta(linha.prazo_tipo, linha.prazo_em, linha.prazo_trecho),
    criadoEm: linha.criado_em,
    mensagemId: linha.mensagem_id,
    evento,
    enviadaEm: linha.enviada_em,
    texto: evento !== null ? textoDoAlertaDeEvento(evento, linha.evento_detalhes, linha.item, linha.quantidade ?? 1, motivos) : (linha.texto ?? ""),
    // No alerta que junta vários itens, o número do primeiro item não diz nada.
    item: evento !== null && (linha.quantidade ?? 1) > 1 ? null : linha.item,
    oportunidadeId: linha.oportunidade_id,
    codigo: codigoDaLicitacao(linha.modalidade_nome, linha.numero_compra, linha.ano),
    orgao: linha.orgao_razao_social ?? "Órgão não informado",
    uf: linha.uf,
    envio: lerEnvio(linha.envio_situacao, linha.envio_em, linha.envio_sessao_url, linha.envio_erro),
  };
}

/** Por que virou alerta: "dirigida à sua empresa · palavra-chave: amostra" ou "resultado em item do seu catálogo". */
export function descreverMotivosDoAlerta(alerta: Pick<AlertaNaTela, "motivos" | "palavras" | "evento">): string {
  if (alerta.evento === null) return descreverMotivos(alerta.motivos, alerta.palavras);
  return alerta.motivos
    .filter((motivo): motivo is MotivoDoPncp => motivo in TEXTO_DO_MOTIVO_DO_PNCP)
    .map((motivo) => TEXTO_DO_MOTIVO_DO_PNCP[motivo])
    .join(" · ");
}

/** Para onde o alerta leva: o chat da licitação, ou o cartão no Quadro (linha do tempo). */
export function destinoDoAlerta(alerta: Pick<AlertaNaTela, "evento" | "oportunidadeId">): { href: string; rotulo: string } {
  return alerta.evento === null
    ? { href: `/monitoramento?id=${alerta.oportunidadeId}`, rotulo: "Abrir o chat" }
    : { href: `/quadro?cartao=${alerta.oportunidadeId}`, rotulo: "Abrir o cartão" };
}

export type ContagemDeAlertas = { urgentes: number; importantes: number };

export const SEM_ALERTAS: ContagemDeAlertas = { urgentes: 0, importantes: 0 };

export function contarAlertas(alertas: readonly AlertaNaTela[]): ContagemDeAlertas {
  let urgentes = 0;
  for (const alerta of alertas) if (alerta.nivel === "urgente") urgentes++;
  return { urgentes, importantes: alertas.length - urgentes };
}

/** Quantos alertas abertos cada cartão tem (para o selo). */
export function contarPorOportunidade(alertas: readonly AlertaNaTela[]): Map<string, ContagemDeAlertas> {
  const mapa = new Map<string, ContagemDeAlertas>();
  for (const alerta of alertas) {
    const atual = mapa.get(alerta.oportunidadeId) ?? { urgentes: 0, importantes: 0 };
    if (alerta.nivel === "urgente") atual.urgentes++;
    else atual.importantes++;
    mapa.set(alerta.oportunidadeId, atual);
  }
  return mapa;
}

/** "2 urgentes", "1 urgente e 3 importantes", "1 importante". Vazio sem alertas. */
export function textoDaContagem(contagem: ContagemDeAlertas): string {
  const partes: string[] = [];
  if (contagem.urgentes > 0) partes.push(contagem.urgentes === 1 ? "1 urgente" : `${contagem.urgentes} urgentes`);
  if (contagem.importantes > 0) partes.push(contagem.importantes === 1 ? "1 importante" : `${contagem.importantes} importantes`);
  return partes.join(" e ");
}

// ---------------------------------------------------------------------------
// Som e notificação
// ---------------------------------------------------------------------------

/** O que avisa com som e notificação. O contador do sino aparece sempre. */
export type PreferenciaDeAviso = "tudo" | "urgentes" | "nada";

export const PREFERENCIAS_DE_AVISO: { valor: PreferenciaDeAviso; rotulo: string }[] = [
  { valor: "tudo", rotulo: "Urgentes e importantes" },
  { valor: "urgentes", rotulo: "Só os urgentes" },
  { valor: "nada", rotulo: "Sem som (só o contador)" },
];

export function lerPreferencia(valor: string | null): PreferenciaDeAviso {
  return valor === "urgentes" || valor === "nada" ? valor : "tudo";
}

/** Alerta mais velho que isto não toca mais: a pessoa abriu o site muito depois. */
const VALIDADE_DO_AVISO_MS = 12 * 60 * 60 * 1000;

export type Aviso = {
  /** Alertas que ainda não foram anunciados neste navegador, do mais novo para o mais antigo. */
  novos: AlertaNaTela[];
  /** O som a tocar. null = nenhum (preferência, ou só alertas antigos). */
  som: NivelDoAlerta | null;
  /** O maior id visto: é o que se guarda para não anunciar duas vezes. */
  ultimo: number;
};

/**
 * Dos alertas abertos, quais anunciar agora. `ultimoAvisado` é o maior id já anunciado neste
 * navegador (0 = nunca): cada alerta toca uma vez só, mesmo que a pessoa recarregue a página.
 */
export function oQueAvisar(alertas: readonly AlertaNaTela[], ultimoAvisado: number, preferencia: PreferenciaDeAviso, agora: Date): Aviso {
  let ultimo = ultimoAvisado;
  const novos: AlertaNaTela[] = [];
  for (const alerta of alertas) {
    if (alerta.id <= ultimoAvisado) continue;
    if (alerta.id > ultimo) ultimo = alerta.id;
    if (agora.getTime() - new Date(alerta.criadoEm).getTime() > VALIDADE_DO_AVISO_MS) continue;
    if (preferencia === "nada") continue;
    if (preferencia === "urgentes" && alerta.nivel !== "urgente") continue;
    novos.push(alerta);
  }
  novos.sort((a, b) => b.id - a.id);
  const som = novos.some((a) => a.nivel === "urgente") ? "urgente" : novos.length > 0 ? "importante" : null;
  return { novos, som, ultimo };
}

function encurtar(texto: string, maximo: number): string {
  const limpo = texto.replace(/\s+/g, " ").trim();
  return limpo.length > maximo ? `${limpo.slice(0, maximo - 1).trimEnd()}…` : limpo;
}

/** "Prazo lido na mensagem: hoje às 16:00 (faltam 42 min)". Sem instante, mostra o trecho. null = sem prazo. */
export function textoDoPrazoDoAlerta(prazo: PrazoNaTela | null, agora: Date): { texto: string; passou: boolean; perto: boolean } | null {
  if (!prazo) return null;
  const rotulo = ROTULO_DO_PRAZO[prazo.tipo];
  if (!prazo.em) return { texto: `${rotulo}: "${prazo.trecho}"`, passou: false, perto: false };
  const falta = quantoFalta(prazo.em, agora);
  return { texto: `${rotulo}: ${quandoEOPrazo(prazo.em, agora)} (${falta.texto})`, passou: falta.passou, perto: falta.perto };
}

/** O texto da notificação do navegador (e do aviso na tela) para os alertas novos. */
export function textoDoAviso(novos: readonly AlertaNaTela[], agora: Date): { titulo: string; corpo: string; oportunidadeId: string | null; destino: { href: string; rotulo: string } } {
  if (novos.length === 0) return { titulo: "", corpo: "", oportunidadeId: null, destino: { href: "/monitoramento", rotulo: "Abrir o chat" } };
  // O urgente mais novo é o que aparece; os outros entram na contagem.
  const principal = novos.find((a) => a.nivel === "urgente") ?? novos[0];
  const rotulo = principal.nivel === "urgente" ? "Urgente" : "Importante";
  const prazo = textoDoPrazoDoAlerta(principal.prazo, agora);
  const outros = novos.length - 1;
  const corpo = [
    encurtar(principal.texto, 160),
    prazo ? `${prazo.texto}. Confira na mensagem.` : null,
    outros > 0 ? (outros === 1 ? "E mais 1 alerta novo." : `E mais ${outros} alertas novos.`) : null,
  ]
    .filter(Boolean)
    .join("\n");
  const mesmaLicitacao = novos.every((a) => a.oportunidadeId === principal.oportunidadeId);
  return {
    titulo: `${rotulo}: ${principal.codigo} · ${encurtar(principal.orgao, 60)}`,
    corpo,
    oportunidadeId: mesmaLicitacao ? principal.oportunidadeId : null,
    destino: mesmaLicitacao ? destinoDoAlerta(principal) : principal.evento === null ? { href: "/monitoramento", rotulo: "Abrir o chat" } : { href: "/quadro", rotulo: "Abrir o Quadro" },
  };
}

/** Título da aba com os urgentes abertos na frente: "(2) Quadro | Licita Saúde". */
export function tituloDaAba(titulo: string, urgentes: number): string {
  const base = titulo.replace(/^\(\d+\+?\) /, "");
  if (urgentes <= 0) return base;
  return `(${urgentes > 99 ? "99+" : urgentes}) ${base}`;
}

// ---------------------------------------------------------------------------
// Palavras-chave da empresa (Configurações)
// ---------------------------------------------------------------------------

export const MAXIMO_DE_PALAVRAS = 30;
export const TAMANHO_DA_PALAVRA = { minimo: 3, maximo: 40 } as const;

/**
 * Lê o que a pessoa digitou (uma palavra ou expressão por linha, ou separadas por vírgula ou
 * ponto e vírgula). Tira espaços sobrando e repetidas (sem diferenciar maiúsculas).
 */
export function lerPalavras(texto: string): { palavras: string[]; erro: string | null } {
  const vistas = new Set<string>();
  const palavras: string[] = [];
  for (const parte of texto.split(/[\n,;]+/)) {
    const palavra = parte.replace(/\s+/g, " ").trim();
    if (!palavra) continue;
    const chave = palavra.toLocaleLowerCase("pt-BR");
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    palavras.push(palavra);
  }
  const curta = palavras.find((p) => p.length < TAMANHO_DA_PALAVRA.minimo);
  if (curta) return { palavras, erro: `"${curta}" é curta demais: use pelo menos ${TAMANHO_DA_PALAVRA.minimo} letras.` };
  const longa = palavras.find((p) => p.length > TAMANHO_DA_PALAVRA.maximo);
  if (longa) return { palavras, erro: `"${encurtar(longa, 30)}" é comprida demais: use até ${TAMANHO_DA_PALAVRA.maximo} letras.` };
  if (palavras.length > MAXIMO_DE_PALAVRAS) return { palavras, erro: `Use até ${MAXIMO_DE_PALAVRAS} palavras-chave (você informou ${palavras.length}).` };
  return { palavras, erro: null };
}
