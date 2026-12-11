// Integra Compras (Serpro): API oficial do chat do Compras.gov.br. Estudo e plano em
// docs/MONITORAMENTO.md. Usada pela validação (pnpm validar-serpro) e pelo robô do monitoramento
// (robo.ts, que roda numa Edge Function do Supabase). Por isso este arquivo não usa nada que só
// exista no Node.
//
// O acesso usa o par de chaves do contrato (Consumer Key e Consumer Secret), trocado por um token
// que vale 1 hora. As chaves são segredo: só em variável de ambiente, nunca no código, no git ou
// em variável NEXT_PUBLIC_.

const URL_DO_TOKEN = "https://gateway.apiserpro.serpro.gov.br/token";
const URL_DA_API = "https://gateway.apiserpro.serpro.gov.br/integra-compras/v1";

export type ChavesDoSerpro = { consumerKey: string; consumerSecret: string };

/** SERPRO_CONSUMER_KEY e SERPRO_CONSUMER_SECRET. null = Serpro não configurado. */
export function chavesDoSerpro(ambiente: Record<string, string | undefined> = typeof process === "undefined" ? {} : process.env): ChavesDoSerpro | null {
  const consumerKey = (ambiente.SERPRO_CONSUMER_KEY ?? "").trim();
  const consumerSecret = (ambiente.SERPRO_CONSUMER_SECRET ?? "").trim();
  if (!consumerKey || !consumerSecret) return null;
  return { consumerKey, consumerSecret };
}

/**
 * Chave da compra no Compras.gov.br: UASG (6 dígitos) + modalidade (2) + número (5) + ano (4).
 * O link que o PNCP guarda para as licitações do Compras.gov termina em "compra=<chave>".
 * Devolve null quando o link é de outro portal ou não traz a chave.
 */
export function chaveDaCompra(link: string | null | undefined): string | null {
  if (!link) return null;
  let endereco: URL;
  try {
    endereco = new URL(link.trim());
  } catch {
    return null;
  }
  if (!/(^|\.)(compras|comprasnet)\.gov\.br$|(^|\.)estaleiro\.serpro\.gov\.br$/i.test(endereco.hostname)) return null;
  const chave = endereco.searchParams.get("compra")?.trim() ?? "";
  return /^\d{17}$/.test(chave) ? chave : null;
}

export class ErroDoSerpro extends Error {
  constructor(
    mensagem: string,
    readonly status?: number,
  ) {
    super(mensagem);
  }
}

export type TokenDoSerpro = { token: string; venceEm: number };

/** Pede o token temporário (1 hora). `agora` em milissegundos, para o teste. */
export async function pedirToken(chaves: ChavesDoSerpro, buscar: typeof fetch = fetch, agora: number = Date.now()): Promise<TokenDoSerpro> {
  let resposta: Response;
  try {
    resposta = await buscar(URL_DO_TOKEN, {
      method: "POST",
      headers: {
        Authorization: `Basic ${btoa(`${chaves.consumerKey}:${chaves.consumerSecret}`)}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
      signal: AbortSignal.timeout(20_000),
    });
  } catch (erro) {
    throw new ErroDoSerpro(`Não foi possível falar com o Serpro: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  const dados = (await resposta.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error_description?: string };
  if (resposta.status === 401 || resposta.status === 400) {
    throw new ErroDoSerpro("O Serpro recusou as chaves de acesso. Confira o Consumer Key e o Consumer Secret na Área do Cliente.", resposta.status);
  }
  if (!resposta.ok || !dados.access_token) {
    throw new ErroDoSerpro(`O Serpro não entregou o token (${resposta.status}): ${dados.error_description ?? "sem detalhe"}`, resposta.status);
  }
  const segundos = typeof dados.expires_in === "number" && dados.expires_in > 0 ? dados.expires_in : 3600;
  return { token: dados.access_token, venceEm: agora + segundos * 1000 };
}

/** Uma mensagem do chat, como a API entrega. Só os campos que usamos têm tipo. */
export type MensagemDoChat = {
  chaveMensagem: string;
  texto: string;
  /** Data e hora da mensagem no portal, do jeito que a API mandou (horário de Brasília, sem fuso). */
  dataHora: string;
  /** 8 = solicitação ao participante, 12 = fase recursal, 7 = julgamento de propostas etc. */
  categoria: string | null;
  /** Número do item ("103") ou do grupo ("G1"), quando a mensagem é de um item. */
  identificadorItem: string | null;
  /** 0 = sistema, 1 = fornecedor, 3 = governo. */
  tipoRemetente: string | null;
  /** CNPJ ou CPF de quem deve responder, quando a mensagem tem destinatário. */
  identificadorDestinatario: string | null;
};

function texto(valor: unknown): string | null {
  return typeof valor === "string" && valor.trim() ? valor.trim() : typeof valor === "number" ? String(valor) : null;
}

/** Lê a lista de mensagens, ignorando o que vier sem identificador ou sem data. */
export function lerMensagens(dados: unknown): MensagemDoChat[] {
  if (!Array.isArray(dados)) return [];
  const mensagens: MensagemDoChat[] = [];
  for (const item of dados) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    const chaveMensagem = texto(m.chaveMensagem);
    const dataHora = texto(m.dataHora);
    if (!chaveMensagem || !dataHora) continue;
    mensagens.push({
      chaveMensagem,
      dataHora,
      texto: texto(m.texto) ?? "",
      categoria: texto(m.categoria),
      identificadorItem: texto(m.identificadorItem),
      tipoRemetente: texto(m.tipoRemetente),
      identificadorDestinatario: texto(m.identificadorDestinatario),
    });
  }
  return mensagens;
}

/**
 * Instante da mensagem. A especificação diz que a data vem em UTC ("2026-05-08T14:30:11.271Z"),
 * mas a API de produção manda sem fuso e no horário de Brasília ("2026-12-10 14:30:01.880";
 * conferido em 10/12/2026 com uma sessão aberta às 14:30). Sem indicação de fuso, lemos como
 * horário de Brasília (UTC-3, sem horário de verão desde 2019).
 */
export function instanteDaMensagem(dataHora: string): Date | null {
  const partes = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2}(?:\.\d+)?)(Z|[+-]\d{2}:?\d{2})?$/.exec(dataHora.trim());
  if (!partes) return null;
  const instante = new Date(`${partes[1]}T${partes[2]}${partes[3] ?? "-03:00"}`);
  return Number.isNaN(instante.getTime()) ? null : instante;
}

/**
 * A data no formato que o parâmetro "desde" pede (YYYY-MM-DDThh:mm:ss.sss), no mesmo fuso em que
 * veio. O "desde" inclui a própria mensagem daquele instante (conferido em 10/12/2026): quem
 * acompanha precisa ignorar as mensagens que já viu, pela chaveMensagem.
 */
export function paraODesde(dataHora: string): string | null {
  const partes = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d+))?/.exec(dataHora.trim());
  if (!partes) return null;
  return `${partes[1]}T${partes[2]}.${(partes[3] ?? "").padEnd(3, "0").slice(0, 3)}`;
}

export type ConsultaDoChat = {
  /** Só mensagens a partir deste instante (formato de paraODesde). */
  desde?: string;
  ordem?: "asc" | "desc";
  pagina?: number;
  tamanho?: number;
  /** Consulta o chat de diligências em vez do chat da sessão. */
  diligencias?: boolean;
  /** Quanto esperar pela resposta, em milissegundos (padrão: 20 segundos). */
  prazoMs?: number;
};

export type RespostaDoChat = {
  /** 200, 206 (há mais páginas) ou 404 (compra sem mensagens no filtro, ou inexistente). */
  status: number;
  mensagens: MensagemDoChat[];
  temMais: boolean;
};

/**
 * Uma consulta ao chat de uma compra. As respostas 200, 206 e 404 entram na apuração do Serpro
 * (o contrato cobra por contratação consultada no mês). 401 = token vencido: peça outro.
 */
export async function consultarChat(token: string, chave: string, consulta: ConsultaDoChat = {}, buscar: typeof fetch = fetch): Promise<RespostaDoChat> {
  if (!/^\d{17}$/.test(chave)) throw new ErroDoSerpro(`Chave de compra inválida: ${chave}`);
  const parametros = new URLSearchParams({ ordem: consulta.ordem ?? "asc" });
  if (consulta.desde) parametros.set("desde", consulta.desde);
  if (consulta.pagina !== undefined) parametros.set("page", String(consulta.pagina));
  if (consulta.tamanho !== undefined) parametros.set("size", String(consulta.tamanho));
  const endereco = `${URL_DA_API}/chat/${chave}${consulta.diligencias ? "/diligencias" : ""}?${parametros}`;
  let resposta: Response;
  try {
    resposta = await buscar(endereco, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(consulta.prazoMs ?? 20_000),
    });
  } catch (erro) {
    throw new ErroDoSerpro(`Não foi possível falar com o Serpro: ${erro instanceof Error ? erro.message : String(erro)}`);
  }
  if (resposta.status === 404) return { status: 404, mensagens: [], temMais: false };
  if (resposta.status === 200 || resposta.status === 206) {
    const dados: unknown = await resposta.json().catch(() => null);
    return { status: resposta.status, mensagens: lerMensagens(dados), temMais: resposta.status === 206 };
  }
  const detalhe = (await resposta.text().catch(() => "")).slice(0, 200);
  if (resposta.status === 401) throw new ErroDoSerpro("O Serpro não aceitou o token (vencido ou inválido).", 401);
  if (resposta.status === 403) throw new ErroDoSerpro(`O Serpro negou o acesso (403): as chaves podem não estar ativas para o Integra Compras. ${detalhe}`, 403);
  if (resposta.status === 429) throw new ErroDoSerpro("O Serpro limitou a frequência das consultas (429).", 429);
  throw new ErroDoSerpro(`O Serpro respondeu com erro (${resposta.status}). ${detalhe}`, resposta.status);
}

/** Resumo dos atrasos medidos, em segundos. */
export function resumirAtrasos(atrasos: number[]): { quantidade: number; mediana: number; p90: number; maximo: number } | null {
  if (atrasos.length === 0) return null;
  const ordenados = [...atrasos].sort((a, b) => a - b);
  const em = (fracao: number) => ordenados[Math.min(ordenados.length - 1, Math.ceil(fracao * ordenados.length) - 1)];
  return { quantidade: ordenados.length, mediana: em(0.5), p90: em(0.9), maximo: ordenados[ordenados.length - 1] };
}
