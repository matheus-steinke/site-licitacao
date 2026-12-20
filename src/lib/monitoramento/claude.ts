// Disparo da tarefa agendada do Claude (etapa 11.3, docs/MONITORAMENTO.md).
//
// Quando o robô grava um alerta urgente, o banco monta um "envio" (claude_envios_pendentes) com o
// endereço e a chave da tarefa da empresa. Aqui o envio vira um texto e uma chamada ao Claude, e
// o resultado volta para o banco (claude_envios_gravar), que guarda o registro de cada envio.
//
// Cuidados (contrato do Integra Compras, cláusula 3.1.5): vão só mensagens de alerta urgente,
// nunca o chat inteiro (a nova e, como contexto, as urgentes da mesma licitação que já tinham
// sido enviadas nas últimas 24 horas, decisão de 20/12/2026); o destinatário não vai; CPF escrito no texto é mascarado; a chave não aparece em
// log nem em mensagem de erro; e o robô só chama o endereço de disparo de tarefas do Claude.
//
// Como robo.ts, este arquivo não usa nada que só exista no Node nem no Deno.

import { codigoDaLicitacao } from "../codigo-da-licitacao.ts";
import { descreverMotivos, quandoEOPrazo, ROTULO_DO_PRAZO, type TipoDoPrazo } from "./alertas.ts";

/** O único endereço que o robô aceita chamar: o disparo de uma tarefa agendada do Claude. */
export const ENDERECO_DA_TAREFA = /^https:\/\/api\.anthropic\.com\/v1\/claude_code\/routines\/[A-Za-z0-9_-]{8,100}\/fire$/;
const SESSAO_DO_CLAUDE = /^https:\/\/claude\.ai\/[A-Za-z0-9/_-]{1,200}$/;

// O disparo por fora é um recurso em fase de testes do Claude: estes cabeçalhos vêm da
// documentação (code.claude.com/docs/en/routines) e podem mudar.
const CABECALHOS_DO_CLAUDE = { "anthropic-beta": "experimental-cc-routine-2026-04-01", "anthropic-version": "2023-06-01" };

const PRAZO_DO_DISPARO_MS = 10_000;
const ENVIOS_POR_RODADA = 10;
const TAMANHO_DA_MENSAGEM = 2_500;
/** As mensagens de contexto vão mais curtas: servem para entender o pedido, não para responder. */
const TAMANHO_DO_CONTEXTO = 1_500;

export type MensagemDoEnvio = {
  id: number;
  origem: string;
  enviadaEm: string;
  texto: string;
  item: string | null;
  tipoRemetente: number | null;
  motivos: string[];
  palavras: string[];
  prazoTipo: TipoDoPrazo | null;
  prazoEm: string | null;
  prazoTrecho: string | null;
};

export type LicitacaoDoEnvio = {
  modalidadeNome: string | null;
  numeroCompra: string | null;
  ano: number | null;
  orgao: string | null;
  unidadeCodigo: string | null;
  unidadeNome: string | null;
  municipio: string | null;
  uf: string | null;
  link: string | null;
};

export type EnvioPendente = {
  id: number;
  tipo: "alerta" | "teste";
  endereco: string;
  chave: string;
  empresa: string;
  oportunidadeId: string | null;
  licitacao: LicitacaoDoEnvio | null;
  mensagens: MensagemDoEnvio[];
  /** Mensagens urgentes anteriores da mesma licitação, já enviadas antes: vão para dar contexto. */
  contexto: MensagemDoEnvio[];
  /** Alertas urgentes da mesma licitação que não couberam neste envio. */
  outras: number;
};

export type ResultadoDoDisparo = { ok: true; sessao_url: string | null } | { ok: false; erro: string; definitivo: boolean };

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor : null;
}

function lista(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string") : [];
}

function lerMensagem(dado: unknown): MensagemDoEnvio | null {
  if (!dado || typeof dado !== "object") return null;
  const m = dado as Record<string, unknown>;
  if (typeof m.id !== "number" || typeof m.texto !== "string" || typeof m.enviada_em !== "string") return null;
  const tipo = m.prazo_tipo === "prazo" || m.prazo_tipo === "retorno" || m.prazo_tipo === "data" ? m.prazo_tipo : null;
  return {
    id: m.id,
    origem: typeof m.origem === "string" ? m.origem : "sessao",
    enviadaEm: m.enviada_em,
    texto: m.texto,
    item: texto(m.item),
    tipoRemetente: typeof m.tipo_remetente === "number" ? m.tipo_remetente : null,
    motivos: lista(m.motivos),
    palavras: lista(m.palavras),
    prazoTipo: tipo,
    prazoEm: tipo ? texto(m.prazo_em) : null,
    prazoTrecho: tipo ? texto(m.prazo_trecho) : null,
  };
}

function lerLicitacao(dado: unknown): LicitacaoDoEnvio | null {
  if (!dado || typeof dado !== "object") return null;
  const l = dado as Record<string, unknown>;
  return {
    modalidadeNome: texto(l.modalidade_nome),
    numeroCompra: texto(l.numero_compra),
    ano: typeof l.ano === "number" ? l.ano : null,
    orgao: texto(l.orgao),
    unidadeCodigo: texto(l.unidade_codigo),
    unidadeNome: texto(l.unidade_nome),
    municipio: texto(l.municipio),
    uf: texto(l.uf),
    link: texto(l.link),
  };
}

/** Lê um envio como claude_envios_pendentes devolve. null = fora do formato (não é disparado). */
export function lerEnvio(dado: unknown): EnvioPendente | null {
  if (!dado || typeof dado !== "object") return null;
  const e = dado as Record<string, unknown>;
  if (typeof e.id !== "number" || (e.tipo !== "alerta" && e.tipo !== "teste")) return null;
  if (typeof e.endereco !== "string" || !ENDERECO_DA_TAREFA.test(e.endereco)) return null;
  if (typeof e.chave !== "string" || e.chave.length < 20 || /\s/.test(e.chave)) return null;
  const mensagens = Array.isArray(e.mensagens) ? e.mensagens.map(lerMensagem).filter((m): m is MensagemDoEnvio => m !== null) : [];
  // Alerta sem mensagem (apagada nesse meio-tempo) não tem o que enviar.
  if (e.tipo === "alerta" && mensagens.length === 0) return null;
  const novas = new Set(mensagens.map((m) => m.id));
  return {
    id: e.id,
    tipo: e.tipo,
    endereco: e.endereco,
    chave: e.chave,
    empresa: texto(e.empresa) ?? "",
    oportunidadeId: texto(e.oportunidade_id),
    licitacao: lerLicitacao(e.licitacao),
    mensagens: e.tipo === "teste" ? [] : mensagens,
    contexto: e.tipo === "teste" || !Array.isArray(e.contexto) ? [] : e.contexto.map(lerMensagem).filter((m): m is MensagemDoEnvio => m !== null && !novas.has(m.id)),
    outras: typeof e.outras === "number" && e.outras > 0 ? Math.floor(e.outras) : 0,
  };
}

/**
 * Tira do texto qualquer CPF escrito: o formatado (123.456.789-09) sempre, e o de 11 dígitos
 * seguidos só quando vem depois da palavra "CPF" (11 dígitos soltos costumam ser telefone).
 */
export function mascararCpf(textoOriginal: string): string {
  return textoOriginal
    .replace(/(?<![\d.])\d{3}\.\d{3}\.\d{3}\s?-\s?\d{2}(?!\d)/g, "[CPF omitido]")
    .replace(/(cpf[^0-9\n]{0,15})\d{11}(?!\d)/gi, "$1[CPF omitido]");
}

const diaEHora = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function quando(instante: string): string {
  const data = new Date(instante);
  return Number.isNaN(data.getTime()) ? "" : diaEHora.format(data).replace(", ", " às ");
}

function remetente(tipo: number | null): string {
  if (tipo === 3) return "Pregoeiro";
  if (tipo === 1) return "Fornecedor";
  if (tipo === 0) return "Sistema";
  return "Portal";
}

function linhaDoPrazo(m: MensagemDoEnvio, agora: Date): string | null {
  if (!m.prazoTipo || !m.prazoTrecho) return null;
  const trecho = `trecho: "${mascararCpf(m.prazoTrecho)}"`;
  if (!m.prazoEm) return `${ROTULO_DO_PRAZO[m.prazoTipo]}, sem data calculada (${trecho}). Confira na mensagem.`;
  return `${ROTULO_DO_PRAZO[m.prazoTipo]}: ${quandoEOPrazo(m.prazoEm, agora)} (${trecho}). Confira na mensagem.`;
}

/** O texto que a tarefa do Claude recebe. Texto corrido: o Claude não interpreta campos. */
export function montarTexto(envio: EnvioPendente, site: string | null, agora: Date): string {
  if (envio.tipo === "teste") {
    return [
      "Teste do Licita Saúde.",
      "Esta chamada não traz mensagem de nenhum pregão: serve só para confirmar que o site consegue disparar esta tarefa.",
      "Não há nada a preparar. Responda apenas confirmando o recebimento.",
    ].join("\n");
  }

  const linhas: string[] = ["Alerta urgente do chat de um pregão, enviado pelo Licita Saúde.", ""];
  if (envio.empresa) linhas.push(`Empresa: ${envio.empresa}`);
  const l = envio.licitacao;
  if (l) {
    const local = [l.municipio, l.uf].filter(Boolean).join("/");
    linhas.push(`Licitação: ${codigoDaLicitacao(l.modalidadeNome, l.numeroCompra, l.ano)}${l.orgao ? ` · ${l.orgao}` : ""}${local ? ` (${local})` : ""}`);
    if (l.unidadeCodigo || l.unidadeNome) linhas.push(`Unidade compradora: ${[l.unidadeCodigo, l.unidadeNome].filter(Boolean).join(" · ")}`);
    if (l.link) linhas.push(`No portal: ${l.link}`);
  }
  if (site && envio.oportunidadeId) linhas.push(`Chat no Licita Saúde: ${site.replace(/\/+$/, "")}/monitoramento?id=${envio.oportunidadeId}`);

  const cabecalhoDe = (m: MensagemDoEnvio) =>
    [remetente(m.tipoRemetente), quando(m.enviadaEm), m.item ? (/^g/i.test(m.item) ? `Grupo ${m.item.toUpperCase()}` : `Item ${m.item}`) : null, m.origem === "diligencia" ? "diligência" : null]
      .filter(Boolean)
      .join(" · ");
  const corpoDe = (m: MensagemDoEnvio, tamanho: number) => {
    const corpo = mascararCpf(m.texto.trim());
    return corpo.length > tamanho ? `${corpo.slice(0, tamanho)} […cortada; a mensagem inteira está no chat]` : corpo;
  };

  const comContexto = envio.contexto.length > 0;
  if (comContexto) linhas.push("", envio.mensagens.length === 1 ? "MENSAGEM NOVA (é ela que pede a resposta agora):" : "MENSAGENS NOVAS (são elas que pedem a resposta agora):");
  envio.mensagens.forEach((m, i) => {
    linhas.push("", `Mensagem ${i + 1} de ${envio.mensagens.length} · ${cabecalhoDe(m)}`);
    const motivos = descreverMotivos(m.motivos, m.palavras);
    if (motivos) linhas.push(`Por que é urgente: ${motivos}`);
    const prazo = linhaDoPrazo(m, agora);
    if (prazo) linhas.push(prazo);
    linhas.push("Texto da mensagem:", '"""', corpoDe(m, TAMANHO_DA_MENSAGEM), '"""');
  });

  if (comContexto) {
    const n = envio.contexto.length;
    linhas.push(
      "",
      `CONTEXTO: ${n === 1 ? "a mensagem urgente anterior" : `as ${n} mensagens urgentes anteriores`} deste pregão nas últimas 24 horas, já ${n === 1 ? "enviada" : "enviadas"} antes a esta tarefa, da mais antiga para a mais recente.`,
      "Use para entender o que foi pedido e os prazos. O pedido original ou a convocação pode estar aqui.",
    );
    envio.contexto.forEach((m, i) => {
      linhas.push("", `Anterior ${i + 1} de ${n} · ${cabecalhoDe(m)}`);
      const prazo = linhaDoPrazo(m, agora);
      if (prazo) linhas.push(prazo);
      linhas.push("Texto da mensagem:", '"""', corpoDe(m, TAMANHO_DO_CONTEXTO), '"""');
    });
  }

  linhas.push("");
  if (envio.outras > 0) {
    linhas.push(`Há mais ${envio.outras === 1 ? "1 mensagem urgente" : `${envio.outras} mensagens urgentes`} desta licitação no chat, que não ${envio.outras === 1 ? "coube" : "couberam"} aqui.`);
  }
  linhas.push("O motivo e o prazo acima foram lidos do texto por regra automática, sem IA. Vale o que está escrito na mensagem.");
  return linhas.join("\n");
}

function erroDoStatus(status: number): { erro: string; definitivo: boolean } {
  if (status === 401 || status === 403) {
    return { erro: "O Claude recusou a chave de disparo. Gere outra chave na tela da tarefa e salve em Configurações.", definitivo: true };
  }
  if (status === 404) return { erro: "O Claude não encontrou a tarefa. Confira o endereço em Configurações.", definitivo: true };
  if (status === 429) return { erro: "O Claude recusou por limite de disparos por hora (429).", definitivo: false };
  if (status >= 400 && status < 500) return { erro: `O Claude recusou o pedido (${status}).`, definitivo: true };
  return { erro: `O Claude respondeu com erro (${status}).`, definitivo: false };
}

/** Chama o endereço de disparo da tarefa. Nunca lança erro nem devolve a chave. */
export async function dispararTarefa(envio: EnvioPendente, corpo: string, buscar: typeof fetch = fetch): Promise<ResultadoDoDisparo> {
  if (!ENDERECO_DA_TAREFA.test(envio.endereco)) return { ok: false, erro: "Endereço da tarefa inválido.", definitivo: true };
  let resposta: Response;
  try {
    resposta = await buscar(envio.endereco, {
      method: "POST",
      headers: { Authorization: `Bearer ${envio.chave}`, "Content-Type": "application/json", ...CABECALHOS_DO_CLAUDE },
      body: JSON.stringify({ text: corpo }),
      redirect: "error",
      signal: AbortSignal.timeout(PRAZO_DO_DISPARO_MS),
    });
  } catch (erro) {
    const demorou = erro instanceof Error && (erro.name === "TimeoutError" || erro.name === "AbortError");
    return { ok: false, erro: demorou ? "O Claude não respondeu a tempo." : "Não foi possível chamar o Claude.", definitivo: false };
  }
  if (!resposta.ok) {
    await resposta.body?.cancel().catch(() => undefined);
    return { ok: false, ...erroDoStatus(resposta.status) };
  }
  const dados = (await resposta.json().catch(() => null)) as { claude_code_session_url?: unknown } | null;
  const sessao = typeof dados?.claude_code_session_url === "string" && SESSAO_DO_CLAUDE.test(dados.claude_code_session_url) ? dados.claude_code_session_url : null;
  return { ok: true, sessao_url: sessao };
}

export type ResumoDoClaude = { enviados: number; falhas: number } | { erro: string } | { motivo: "passe" };

/**
 * Pega no banco os envios que estão esperando, dispara a tarefa de cada empresa e devolve o
 * resultado. Os disparos saem ao mesmo tempo; a falha de um não atrapalha os outros.
 */
export async function enviarAoClaude(
  banco: (funcao: string, corpo: unknown) => Promise<unknown>,
  passe: string,
  buscar: typeof fetch = fetch,
  agora: () => number = Date.now,
): Promise<ResumoDoClaude> {
  const fila = (await banco("claude_envios_pendentes", { p_passe: passe, p_maximo: ENVIOS_POR_RODADA })) as { ok?: unknown; motivo?: unknown; site?: unknown; envios?: unknown } | null;
  if (fila?.ok !== true) return fila?.motivo === "passe" ? { motivo: "passe" } : { erro: "A fila dos envios não respondeu." };
  const brutos = Array.isArray(fila.envios) ? fila.envios : [];
  if (brutos.length === 0) return { enviados: 0, falhas: 0 };
  const site = typeof fila.site === "string" && /^https:\/\//.test(fila.site) ? fila.site : null;

  const resultados = (
    await Promise.all(
      brutos.map(async (bruto) => {
        const id = (bruto as { id?: unknown } | null)?.id;
        if (typeof id !== "number") return null;
        const envio = lerEnvio(bruto);
        if (!envio) return { id, ok: false as const, erro: "Não há o que enviar (a mensagem não existe mais ou o envio está fora do formato).", definitivo: true };
        return { id, ...(await dispararTarefa(envio, montarTexto(envio, site, new Date(agora())), buscar)) };
      }),
    )
  ).filter((r) => r !== null);

  await banco("claude_envios_gravar", { p_resultados: resultados });
  const enviados = resultados.filter((r) => r.ok).length;
  return { enviados, falhas: resultados.length - enviados };
}
