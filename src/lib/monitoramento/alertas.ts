// Alertas do chat do pregão (etapa 11.2), sem IA: cada mensagem nova é classificada para cada
// empresa que acompanha a licitação. Regras em docs/MONITORAMENTO.md, seção "Alertas".
//
//   urgente      a mensagem é com a empresa (dirigida a ela ou citando o CNPJ ou o nome) e foi
//                escrita pelo pregoeiro ou pelo sistema;
//   importante   vale saber, mas não é uma cobrança direta: mensagem aberta do pregoeiro,
//                abertura ou mudança da sessão, fase recursal, suspensão ou retomada, movimento
//                num item do catálogo da empresa, palavra-chave da empresa;
//   (sem alerta) o resto: abertura e encerramento de item, lances, conversa de outros fornecedores.
//
// O sistema não chuta: o prazo só aparece quando está escrito na mensagem, com o trecho de onde
// saiu, e a tela manda conferir.
//
// Este arquivo roda na Edge Function (Deno) e nos testes: não usa nada que só exista no Node.

/** Muda quando as regras mudam (fica gravado em cada alerta). */
export const VERSAO_DOS_ALERTAS = 1;

export type NivelDoAlerta = "urgente" | "importante";

export type MotivoDoAlerta =
  | "dirigida"
  | "cita_cnpj"
  | "cita_nome"
  | "pregoeiro"
  | "sessao"
  | "recurso"
  | "suspensao"
  | "item_do_catalogo"
  | "palavra_chave";

/** O que as regras precisam saber da empresa. */
export type EmpresaDoAlerta = {
  cnpj: string;
  razaoSocial: string;
  /** Palavras-chave que a empresa cadastrou em Configurações. */
  palavras: string[];
  /** Itens desta licitação que casaram com o catálogo da empresa ("3", "12"). */
  itens: string[];
};

export type MensagemParaClassificar = {
  texto: string;
  /** Data e hora com fuso (ISO). */
  enviadaEm: string;
  /** Categoria do Compras.gov (1 a 14). */
  categoria: number | null;
  /** 0 = sistema, 1 = fornecedor, 3 = governo. */
  tipoRemetente: number | null;
  item: string | null;
  /** CNPJ do destinatário, quando é uma empresa. */
  destinatario: string | null;
  /** A mensagem tem destinatário (empresa ou pessoa física). */
  temDestinatario: boolean;
};

/**
 * prazo: há uma palavra de prazo perto da data ("até", "prazo", "limite").
 * retorno: a data é de reabertura ou retomada da sessão.
 * data: a mensagem cita uma data e hora, sem dizer para quê.
 */
export type TipoDoPrazo = "prazo" | "retorno" | "data";

export type PrazoLido = {
  tipo: TipoDoPrazo;
  /** Instante (ISO), quando deu para calcular. Nulo em "3 dias úteis" ou em data sem hora. */
  em: string | null;
  /** O pedaço da mensagem de onde o prazo saiu. */
  trecho: string;
};

export type AlertaDaMensagem = {
  nivel: NivelDoAlerta;
  motivos: MotivoDoAlerta[];
  /** As palavras-chave da empresa que apareceram. */
  palavras: string[];
  prazo: PrazoLido | null;
};

const CATEGORIA = {
  alteracaoDeAbertura: 1,
  julgamento: 7,
  solicitacao: 8,
  aberturaDaSessao: 11,
  recurso: 12,
  respostaASolicitacao: 13,
  fornecedor: 14,
} as const;

const REMETENTE = { sistema: 0, fornecedor: 1, governo: 3 } as const;

/** Minúsculas, sem acento e com um espaço só entre as palavras. */
export function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Só letras e números, separados por um espaço: "MEDHCIR COM. LTDA." vira "medhcir com ltda". */
function soPalavras(texto: string): string {
  return semAcento(texto)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function citaOCnpj(texto: string, cnpj: string): boolean {
  if (!/^[0-9A-Z]{14}$/.test(cnpj)) return false;
  // Tira a pontuação do CNPJ ("12.345.678/0001-90") e procura a sequência inteira, sem estar
  // colada em outra letra ou número.
  const limpo = texto.toUpperCase().replace(/(?<=[0-9A-Z])[./-](?=[0-9A-Z])/g, "");
  let de = 0;
  for (;;) {
    const onde = limpo.indexOf(cnpj, de);
    if (onde < 0) return false;
    const antes = limpo[onde - 1] ?? " ";
    const depois = limpo[onde + cnpj.length] ?? " ";
    if (!/[0-9A-Z]/.test(antes) && !/[0-9A-Z]/.test(depois)) return true;
    de = onde + 1;
  }
}

const SUFIXOS = /\s+(ltda|me|epp|eireli|s a|sa|ss|mei|limitada)$/;

function citaONome(texto: string, razaoSocial: string): boolean {
  const mensagem = ` ${soPalavras(texto)} `;
  let nome = soPalavras(razaoSocial);
  if (nome.length >= 8 && mensagem.includes(` ${nome} `)) return true;
  // Sem o "LTDA" do fim, desde que sobre um nome com pelo menos duas palavras.
  while (SUFIXOS.test(nome)) nome = nome.replace(SUFIXOS, "");
  return nome.length >= 10 && nome.includes(" ") && mensagem.includes(` ${nome} `);
}

/** "003" e " 3 " são o item "3"; "g1" é "G1". */
function itemNormalizado(item: string): string {
  const limpo = item.trim().toUpperCase();
  return /^\d+$/.test(limpo) ? String(Number(limpo)) : limpo;
}

const SUSPENSAO = /\b(suspens[ao]|suspendo|suspendemos|reabertura|reabert[ao]|reabrir|reinicio|reiniciad[ao]|retomad[ao]|retornaremos|retornarei|adiad[ao]|revogad[ao]|anulad[ao])\b/;

/** Palavras-chave prontas para comparar: sem acento, sem repetição e com pelo menos 3 letras. */
export function prepararPalavras(palavras: string[]): string[] {
  const prontas = new Set<string>();
  for (const palavra of palavras) {
    const limpa = semAcento(palavra);
    if (limpa.length >= 3) prontas.add(limpa);
  }
  return [...prontas];
}

/** Classifica a mensagem para uma empresa. null = sem alerta (informativa). */
export function classificar(mensagem: MensagemParaClassificar, empresa: EmpresaDoAlerta): AlertaDaMensagem | null {
  const motivos: MotivoDoAlerta[] = [];
  const texto = semAcento(mensagem.texto);
  const deFornecedor = mensagem.tipoRemetente === REMETENTE.fornecedor || mensagem.categoria === CATEGORIA.fornecedor;

  if (mensagem.destinatario !== null && mensagem.destinatario === empresa.cnpj) motivos.push("dirigida");
  if (citaOCnpj(mensagem.texto, empresa.cnpj)) motivos.push("cita_cnpj");
  if (citaONome(mensagem.texto, empresa.razaoSocial)) motivos.push("cita_nome");
  const comAEmpresa = motivos.length > 0;

  if (!deFornecedor) {
    // Mensagem do pregoeiro para todos. A dirigida a outro participante não entra aqui.
    if (mensagem.tipoRemetente === REMETENTE.governo && !mensagem.temDestinatario) motivos.push("pregoeiro");
    if (mensagem.categoria === CATEGORIA.aberturaDaSessao || mensagem.categoria === CATEGORIA.alteracaoDeAbertura) motivos.push("sessao");
    if (mensagem.categoria === CATEGORIA.recurso) motivos.push("recurso");
    if (SUSPENSAO.test(texto)) motivos.push("suspensao");
    const doItem =
      mensagem.item !== null &&
      (mensagem.categoria === CATEGORIA.julgamento || mensagem.categoria === CATEGORIA.solicitacao || mensagem.categoria === CATEGORIA.recurso) &&
      empresa.itens.some((item) => itemNormalizado(item) === itemNormalizado(mensagem.item ?? ""));
    if (doItem) motivos.push("item_do_catalogo");
  }

  const palavras = prepararPalavras(empresa.palavras).filter((palavra) => texto.includes(palavra));
  if (palavras.length > 0) motivos.push("palavra_chave");

  if (motivos.length === 0) return null;
  // Urgente: é com a empresa e quem escreveu foi o pregoeiro ou o sistema. A confirmação de uma
  // resposta já enviada (categoria 13) não pede ação.
  const urgente = comAEmpresa && !deFornecedor && mensagem.categoria !== CATEGORIA.respostaASolicitacao;
  return {
    nivel: urgente ? "urgente" : "importante",
    motivos,
    palavras,
    prazo: lerPrazo(mensagem.texto, mensagem.enviadaEm),
  };
}

// ---------------------------------------------------------------------------
// Prazo lido do texto
// ---------------------------------------------------------------------------

const HORA = String.raw`(\d{1,2})\s*(?::|h)\s*(\d{2})(?::(\d{2}))?`;
const DATA = String.raw`(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?`;

// "11:40:00 do dia 05/04/2026", "às 14h30 de 05/04"
const HORA_E_DATA = new RegExp(String.raw`${HORA}\s*(?:h(?:oras?|s)?\b)?\s*,?\s*(?:do dia|no dia|dia|de|em)\s+${DATA}`, "gi");
// "05/04/2026 às 12:10", "05/04/2026 12:10:00", "05/04 até as 14h30"
const DATA_E_HORA = new RegExp(String.raw`${DATA}\s*,?\s*(?:-\s*)?(?:at[ée]\s+)?(?:[àa]s\s+)?${HORA}`, "gi");
// "até às 14h30", "até as 14:30", "até 14h" (sem data: vale para o dia da mensagem)
const SO_HORA = /at[ée]\s+(?:[àa]s\s+)?(\d{1,2})(?:\s*(?::|h)\s*(\d{2})|\s*h(?:oras?)?\b)/gi;
// "retornaremos às 14h", "retomada amanhã às 09:00", "reabertura a partir das 15h30" (só vale com palavra de retorno antes)
const HORA_DO_RETORNO = /(amanh[ãa]\s*,?\s+)?(?:[àa]s|a\s+partir\s+das)\s+(\d{1,2})(?:\s*(?::|h)\s*(\d{2})|\s*h(?:oras?|rs?)?\b)/gi;
// "prazo de 2 (duas) horas", "em até 30 minutos", "no prazo de 02 horas"
const RELATIVO = /(?:prazo|em at[ée]|dentro de|no m[áa]ximo)[^.;\n]{0,40}?\b(\d{1,3})\s*(?:\([^)]{1,30}\)\s*)?(minutos?|min\b|horas?|h\b|dias?\s+[úu]teis|dias?)/gi;
// "até o dia 15/12/2026", "até 15/12"
const SO_DATA = new RegExp(String.raw`at[ée]\s+(?:o\s+)?(?:dia\s+)?${DATA}`, "gi");

const PALAVRA_DE_PRAZO = /\b(prazo|ate|limite|encerrar|encerramento|convocad[ao]|convocamos|convoco)\b/;
const PALAVRA_DE_RETORNO = /\b(reabertura|reabert[ao]|reabrir|retorno|retornaremos|retornarei|reinicio|reiniciad[ao]|retomad[ao]|suspens[ao]|remarcad[ao]|agendad[ao]|continuidade|prosseguimento)\b/;

const TRES_HORAS = 3 * 60 * 60 * 1000;

/** Data e hora de Brasília (UTC-3, sem horário de verão) para o instante. null = data impossível. */
function instanteDeBrasilia(ano: number, mes: number, dia: number, hora: number, minuto: number, segundo: number): Date | null {
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hora > 23 || minuto > 59 || segundo > 59) return null;
  const instante = new Date(Date.UTC(ano, mes - 1, dia, hora, minuto, segundo) + TRES_HORAS);
  // 31/02 vira março: recusa.
  const local = new Date(instante.getTime() - TRES_HORAS);
  return local.getUTCDate() === dia && local.getUTCMonth() === mes - 1 ? instante : null;
}

/** O ano de uma data escrita sem ano: o da mensagem, ou o seguinte quando a data já ficou bem para trás. */
function anoDaData(ano: string | undefined, mes: number, dia: number, enviada: Date): number {
  if (ano) return ano.length === 2 ? 2000 + Number(ano) : Number(ano);
  const local = new Date(enviada.getTime() - TRES_HORAS);
  const doAno = Date.UTC(local.getUTCFullYear(), mes - 1, dia);
  return doAno < local.getTime() - 180 * 24 * 60 * 60 * 1000 ? local.getUTCFullYear() + 1 : local.getUTCFullYear();
}

function tipoPeloContexto(texto: string, inicio: number): TipoDoPrazo {
  const antes = semAcento(texto.slice(Math.max(0, inicio - 70), inicio + 4));
  if (PALAVRA_DE_RETORNO.test(antes)) return "retorno";
  if (PALAVRA_DE_PRAZO.test(antes)) return "prazo";
  return "data";
}

function trechoDe(texto: string, inicio: number, fim: number): string {
  let de = Math.max(0, inicio - 60);
  // Começa no início de uma palavra e, se der, no início da frase.
  const frase = Math.max(texto.lastIndexOf(". ", inicio), texto.lastIndexOf("\n", inicio));
  if (frase >= de) de = frase + 1;
  else if (de > 0) de = texto.indexOf(" ", de) + 1 || de;
  const trecho = texto.slice(de, fim).replace(/\s+/g, " ").trim();
  return (de > 0 && frase < de - 1 ? "…" : "") + (trecho.length > 200 ? `${trecho.slice(0, 199)}…` : trecho);
}

type Achado = { inicio: number; prazo: PrazoLido };

/**
 * Procura na mensagem uma data e hora (ou um prazo como "2 horas") e diz de que tipo é.
 * Não inventa: sem data escrita, devolve null; data que já tinha passado quando a mensagem foi
 * enviada não é prazo.
 */
export function lerPrazo(texto: string, enviadaEm: string): PrazoLido | null {
  const enviada = new Date(enviadaEm);
  if (Number.isNaN(enviada.getTime())) return null;
  const achados: Achado[] = [];
  const guardar = (m: RegExpExecArray, instante: Date | null, tipoFixo?: TipoDoPrazo) => {
    if (!instante) return;
    // Uma data anterior à mensagem conta o que já aconteceu ("encerrada às 10:59").
    if (instante.getTime() < enviada.getTime() - 60_000) return;
    achados.push({
      inicio: m.index,
      prazo: { tipo: tipoFixo ?? tipoPeloContexto(texto, m.index), em: instante.toISOString(), trecho: trechoDe(texto, m.index, m.index + m[0].length) },
    });
  };

  for (const m of texto.matchAll(HORA_E_DATA) as IterableIterator<RegExpExecArray>) {
    const [, hora, minuto, segundo, dia, mes, ano] = m;
    guardar(m, instanteDeBrasilia(anoDaData(ano, Number(mes), Number(dia), enviada), Number(mes), Number(dia), Number(hora), Number(minuto), Number(segundo ?? 0)));
  }
  for (const m of texto.matchAll(DATA_E_HORA) as IterableIterator<RegExpExecArray>) {
    const [, dia, mes, ano, hora, minuto, segundo] = m;
    guardar(m, instanteDeBrasilia(anoDaData(ano, Number(mes), Number(dia), enviada), Number(mes), Number(dia), Number(hora), Number(minuto), Number(segundo ?? 0)));
  }
  if (achados.length === 0) {
    // Hora sem data: vale para o dia da mensagem, e só se ainda não passou.
    const local = new Date(enviada.getTime() - TRES_HORAS);
    for (const m of texto.matchAll(SO_HORA) as IterableIterator<RegExpExecArray>) {
      const instante = instanteDeBrasilia(local.getUTCFullYear(), local.getUTCMonth() + 1, local.getUTCDate(), Number(m[1]), Number(m[2] ?? 0), 0);
      if (instante && instante.getTime() > enviada.getTime()) guardar(m, instante, tipoPeloContexto(texto, m.index) === "retorno" ? "retorno" : "prazo");
    }
  }
  if (achados.length === 0) {
    // Retorno com hora e sem data: vale para o dia da mensagem (ou o seguinte, com "amanhã" escrito).
    // Hora que já passou no dia não é lida: pode ser o relato do que aconteceu, ou outro dia.
    const local = new Date(enviada.getTime() - TRES_HORAS);
    for (const m of texto.matchAll(HORA_DO_RETORNO) as IterableIterator<RegExpExecArray>) {
      if (tipoPeloContexto(texto, m.index) !== "retorno") continue;
      const dia = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + (m[1] ? 1 : 0)));
      const instante = instanteDeBrasilia(dia.getUTCFullYear(), dia.getUTCMonth() + 1, dia.getUTCDate(), Number(m[2]), Number(m[3] ?? 0), 0);
      if (instante && instante.getTime() > enviada.getTime() + 5 * 60_000) guardar(m, instante, "retorno");
    }
  }
  if (achados.length === 0) {
    for (const m of texto.matchAll(RELATIVO) as IterableIterator<RegExpExecArray>) {
      const quanto = Number(m[1]);
      const unidade = semAcento(m[2]);
      if (quanto <= 0) continue;
      const trecho = trechoDe(texto, m.index, m.index + m[0].length);
      if (unidade.startsWith("dia")) {
        // Dias (úteis ou não): o instante depende de como o órgão conta. Fica só o trecho.
        achados.push({ inicio: m.index, prazo: { tipo: "prazo", em: null, trecho } });
      } else {
        const minutos = unidade.startsWith("min") ? quanto : quanto * 60;
        achados.push({ inicio: m.index, prazo: { tipo: "prazo", em: new Date(enviada.getTime() + minutos * 60_000).toISOString(), trecho } });
      }
    }
  }
  if (achados.length === 0) {
    for (const m of texto.matchAll(SO_DATA) as IterableIterator<RegExpExecArray>) {
      const [, dia, mes, ano] = m;
      // Data sem hora: confere se existe e se não passou; o instante fica em aberto.
      const fimDoDia = instanteDeBrasilia(anoDaData(ano, Number(mes), Number(dia), enviada), Number(mes), Number(dia), 23, 59, 59);
      if (fimDoDia && fimDoDia.getTime() >= enviada.getTime()) {
        achados.push({ inicio: m.index, prazo: { tipo: "prazo", em: null, trecho: trechoDe(texto, m.index, m.index + m[0].length) } });
      }
    }
  }
  if (achados.length === 0) return null;
  // Um prazo vale mais que uma data solta; entre iguais, o que aparece primeiro na mensagem.
  const peso: Record<TipoDoPrazo, number> = { prazo: 0, retorno: 1, data: 2 };
  achados.sort((a, b) => peso[a.prazo.tipo] - peso[b.prazo.tipo] || a.inicio - b.inicio);
  return achados[0].prazo;
}

// ---------------------------------------------------------------------------
// A fila do robô
// ---------------------------------------------------------------------------

/** Um alerta no formato que monitoramento_alertas_gravar espera. */
export type AlertaParaGravar = {
  mensagem_id: number;
  org_id: string;
  nivel: NivelDoAlerta;
  motivos: MotivoDoAlerta[];
  palavras: string[];
  prazo_tipo: TipoDoPrazo | null;
  prazo_em: string | null;
  prazo_trecho: string | null;
  regras: number;
};

export type FilaClassificada = {
  /** As mensagens que passaram pelas regras (saem da fila). */
  mensagens: number[];
  alertas: AlertaParaGravar[];
};

function numeroOuNulo(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function textos(valor: unknown): string[] {
  return Array.isArray(valor) ? valor.filter((v): v is string => typeof v === "string") : [];
}

/**
 * Recebe o que monitoramento_alertas_pendentes devolve (mensagens na fila e as empresas que
 * acompanham cada licitação) e devolve os alertas de cada empresa. Mensagem ou empresa fora do
 * formato é ignorada; a mensagem sai da fila do mesmo jeito, para não travar as seguintes.
 */
export function classificarFila(fila: unknown): FilaClassificada {
  const resultado: FilaClassificada = { mensagens: [], alertas: [] };
  if (!fila || typeof fila !== "object") return resultado;
  const { mensagens, empresas } = fila as { mensagens?: unknown; empresas?: unknown };

  const porCompra = new Map<string, { orgId: string; empresa: EmpresaDoAlerta }[]>();
  if (Array.isArray(empresas)) {
    for (const item of empresas) {
      if (!item || typeof item !== "object") continue;
      const e = item as Record<string, unknown>;
      if (typeof e.compra_id !== "string" || typeof e.org_id !== "string" || typeof e.cnpj !== "string") continue;
      const lista = porCompra.get(e.compra_id) ?? [];
      lista.push({
        orgId: e.org_id,
        empresa: {
          cnpj: e.cnpj.toUpperCase(),
          razaoSocial: typeof e.razao_social === "string" ? e.razao_social : "",
          palavras: textos(e.palavras),
          itens: textos(e.itens),
        },
      });
      porCompra.set(e.compra_id, lista);
    }
  }

  if (!Array.isArray(mensagens)) return resultado;
  for (const item of mensagens) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    if (typeof m.id !== "number" || !Number.isSafeInteger(m.id)) continue;
    resultado.mensagens.push(m.id);
    if (typeof m.compra_id !== "string" || typeof m.texto !== "string" || typeof m.enviada_em !== "string") continue;
    const mensagem: MensagemParaClassificar = {
      texto: m.texto,
      enviadaEm: m.enviada_em,
      categoria: numeroOuNulo(m.categoria),
      tipoRemetente: numeroOuNulo(m.tipo_remetente),
      item: typeof m.item === "string" && m.item ? m.item : null,
      destinatario: typeof m.destinatario === "string" && m.destinatario ? m.destinatario.toUpperCase() : null,
      temDestinatario: m.tem_destinatario === true,
    };
    for (const { orgId, empresa } of porCompra.get(m.compra_id) ?? []) {
      const alerta = classificar(mensagem, empresa);
      if (!alerta) continue;
      resultado.alertas.push({
        mensagem_id: m.id,
        org_id: orgId,
        nivel: alerta.nivel,
        motivos: alerta.motivos,
        palavras: alerta.palavras,
        prazo_tipo: alerta.prazo?.tipo ?? null,
        prazo_em: alerta.prazo?.em ?? null,
        prazo_trecho: alerta.prazo?.trecho ?? null,
        regras: VERSAO_DOS_ALERTAS,
      });
    }
  }
  return resultado;
}

// ---------------------------------------------------------------------------
// Textos para a tela
// ---------------------------------------------------------------------------

export const ROTULO_DO_NIVEL: Record<NivelDoAlerta, string> = { urgente: "Urgente", importante: "Importante" };

const TEXTO_DO_MOTIVO: Record<MotivoDoAlerta, string> = {
  dirigida: "dirigida à sua empresa",
  cita_cnpj: "cita o CNPJ da sua empresa",
  cita_nome: "cita o nome da sua empresa",
  pregoeiro: "mensagem do pregoeiro",
  sessao: "abertura ou mudança da sessão",
  recurso: "fase recursal",
  suspensao: "suspensão ou retomada",
  item_do_catalogo: "item do seu catálogo",
  palavra_chave: "palavra-chave",
};

const MOTIVOS: MotivoDoAlerta[] = Object.keys(TEXTO_DO_MOTIVO) as MotivoDoAlerta[];

export function ehMotivo(valor: string): valor is MotivoDoAlerta {
  return (MOTIVOS as string[]).includes(valor);
}

/** "dirigida à sua empresa · palavra-chave: amostra". */
export function descreverMotivos(motivos: string[], palavras: string[] = []): string {
  const conhecidos = motivos.filter(ehMotivo);
  // "cita o CNPJ" é detalhe quando a mensagem já é dirigida à empresa.
  const enxutos = conhecidos.includes("dirigida") ? conhecidos.filter((m) => m !== "cita_cnpj" && m !== "cita_nome") : conhecidos;
  return enxutos
    .map((motivo) => (motivo === "palavra_chave" && palavras.length > 0 ? `palavra-chave: ${palavras.join(", ")}` : TEXTO_DO_MOTIVO[motivo]))
    .join(" · ");
}

export const ROTULO_DO_PRAZO: Record<TipoDoPrazo, string> = {
  prazo: "Prazo lido na mensagem",
  retorno: "Retorno lido na mensagem",
  data: "Data citada na mensagem",
};

const dataEmBrasilia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const horaEmBrasilia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });

/** "hoje às 15:30", "amanhã às 09:00" ou "15/12/2026 às 10:00". */
export function quandoEOPrazo(em: string, agora: Date): string {
  const instante = new Date(em);
  const dia = dataEmBrasilia.format(instante);
  const hoje = dataEmBrasilia.format(agora);
  const amanha = dataEmBrasilia.format(new Date(agora.getTime() + 24 * 60 * 60 * 1000));
  const hora = horaEmBrasilia.format(instante);
  if (dia === hoje) return `hoje às ${hora}`;
  if (dia === amanha) return `amanhã às ${hora}`;
  return `${dia} às ${hora}`;
}

/** "faltam 42 min", "faltam 2 h 05 min", "faltam 3 dias" ou "já passou". */
export function quantoFalta(em: string, agora: Date): { texto: string; passou: boolean; perto: boolean } {
  const minutos = Math.floor((new Date(em).getTime() - agora.getTime()) / 60_000);
  if (minutos < 0) return { texto: "já passou", passou: true, perto: false };
  if (minutos < 1) return { texto: "falta menos de 1 min", passou: false, perto: true };
  if (minutos < 60) return { texto: `faltam ${minutos} min`, passou: false, perto: true };
  if (minutos < 24 * 60) {
    return { texto: `faltam ${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, "0")} min`, passou: false, perto: minutos < 120 };
  }
  const dias = Math.floor(minutos / (24 * 60));
  return { texto: dias === 1 ? "falta 1 dia" : `faltam ${dias} dias`, passou: false, perto: false };
}
