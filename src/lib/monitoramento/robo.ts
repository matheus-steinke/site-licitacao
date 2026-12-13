// Robô do monitoramento: uma rodada de consulta ao chat das licitações acompanhadas.
// Plano e regras em docs/MONITORAMENTO.md.
//
// Roda numa Edge Function do Supabase (supabase/functions/monitorar), chamada pelo agendador do
// banco a cada 15 segundos. Em cada chamada:
//   1. pede ao banco a lista do que conferir (monitoramento_rodada_iniciar), que confere o passe
//      do agendador, se o robô está ligado e o limite de cada empresa;
//   2. consulta o Serpro, várias licitações ao mesmo tempo, só o que é novo;
//   3. devolve tudo de uma vez (monitoramento_rodada_gravar);
//   4. passa as mensagens novas pelas regras de alerta de cada empresa que acompanha a licitação
//      (monitoramento_alertas_pendentes e monitoramento_alertas_gravar; regras em alertas.ts);
//   5. dispara a tarefa do Claude das empresas que têm alerta urgente novo (claude.ts).
//
// Com o cabeçalho "x-so: envios" (teste pedido pelo dono, ou envio que ficou esperando) a função
// só faz o passo 5: nenhuma licitação é consultada.
//
// Este arquivo não usa nada que só exista no Node nem no Deno: recebe o ambiente e o "fetch" de
// quem chama, para rodar na Edge Function e nos testes.

import { classificarFila } from "./alertas.ts";
import { enviarAoClaude, type ResumoDoClaude } from "./claude.ts";
import {
  chavesDoSerpro,
  consultarChat,
  ErroDoSerpro,
  instanteDaMensagem,
  paraODesde,
  pedirToken,
  type ChavesDoSerpro,
  type MensagemDoChat,
  type TokenDoSerpro,
} from "./serpro.ts";

/** Uma licitação a conferir, como monitoramento_rodada_iniciar devolve. */
export type CompraDaRodada = {
  compra_id: string;
  chave: string;
  desde: string | null;
  diligencias: boolean;
  desde_diligencias: string | null;
};

/** Uma mensagem no formato que monitoramento_rodada_gravar espera. */
export type MensagemGravada = {
  chave: string;
  texto: string;
  /** Data e hora com fuso (ISO). */
  em: string;
  categoria: number | null;
  remetente: number | null;
  item: string | null;
  /** CNPJ do destinatário. "PF" quando é uma pessoa física: o CPF não sai daqui. */
  destinatario: string | null;
};

export type ParteDoResultado = { ok: true; desde: string | null; mensagens: MensagemGravada[] } | { ok: false; erro: string };

export type ResultadoDaCompra = {
  compra_id: string;
  /** Consultas respondidas pelo Serpro (as que entram na apuração dele). */
  consultas: number;
  chat: ParteDoResultado;
  diligencias?: ParteDoResultado;
};

const PAGINAS_POR_RODADA = 5;
const MENSAGENS_POR_PAGINA = 100;

function inteiroPequeno(valor: string | null): number | null {
  return valor !== null && /^-?\d{1,4}$/.test(valor) ? Number(valor) : null;
}

/** Converte a mensagem da API para o formato do banco. null = sem data legível. */
export function paraGravar(mensagem: MensagemDoChat): MensagemGravada | null {
  const instante = instanteDaMensagem(mensagem.dataHora);
  if (!instante) return null;
  const destinatario = (mensagem.identificadorDestinatario ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  return {
    chave: mensagem.chaveMensagem,
    texto: mensagem.texto,
    em: instante.toISOString(),
    categoria: inteiroPequeno(mensagem.categoria),
    remetente: inteiroPequeno(mensagem.tipoRemetente),
    item: mensagem.identificadorItem,
    destinatario: destinatario.length === 14 ? destinatario : destinatario ? "PF" : null,
  };
}

function mensagemDoErro(erro: unknown): string {
  return (erro instanceof Error ? erro.message : String(erro)).slice(0, 300);
}

type Limites = { buscar: typeof fetch; prazoDaConsultaMs: number };

/**
 * Lê o que há de novo num dos chats de uma licitação. O "desde" fica o mesmo enquanto as páginas
 * são lidas; o novo ponto de partida é a hora da última mensagem recebida (a API inclui de novo
 * essa mensagem na próxima consulta, e o banco ignora a repetida).
 * Token recusado (401) não é tratado aqui: sobe para quem chamou pedir outro.
 */
async function consultarParte(
  token: string,
  chave: string,
  desde: string | null,
  diligencias: boolean,
  limites: Limites,
): Promise<{ parte: ParteDoResultado; consultas: number }> {
  const mensagens: MensagemGravada[] = [];
  let consultas = 0;
  let ultima: string | null = null;
  try {
    for (let pagina = 0; pagina < PAGINAS_POR_RODADA; pagina++) {
      const resposta = await consultarChat(
        token,
        chave,
        { ordem: "asc", desde: desde ?? undefined, pagina, tamanho: MENSAGENS_POR_PAGINA, diligencias, prazoMs: limites.prazoDaConsultaMs },
        limites.buscar,
      );
      consultas++;
      for (const mensagem of resposta.mensagens) {
        const pronta = paraGravar(mensagem);
        if (!pronta) continue;
        mensagens.push(pronta);
        ultima = mensagem.dataHora;
      }
      if (!resposta.temMais) break;
    }
  } catch (erro) {
    if (erro instanceof ErroDoSerpro && erro.status === 401) throw erro;
    // Se alguma página já chegou, aproveita: a próxima rodada continua da última mensagem.
    if (mensagens.length === 0) return { parte: { ok: false, erro: mensagemDoErro(erro) }, consultas };
  }
  return { parte: { ok: true, desde: ultima ? paraODesde(ultima) : null, mensagens }, consultas };
}

async function conferirCompra(token: string, compra: CompraDaRodada, limites: Limites): Promise<ResultadoDaCompra> {
  const chat = await consultarParte(token, compra.chave, compra.desde, false, limites);
  const resultado: ResultadoDaCompra = { compra_id: compra.compra_id, consultas: chat.consultas, chat: chat.parte };
  // Diligências só quando o chat da sessão respondeu: se o Serpro está fora, não insiste.
  if (compra.diligencias && chat.parte.ok) {
    const diligencias = await consultarParte(token, compra.chave, compra.desde_diligencias, true, limites);
    resultado.consultas += diligencias.consultas;
    resultado.diligencias = diligencias.parte;
  }
  return resultado;
}

function falha(compra: CompraDaRodada, erro: string): ResultadoDaCompra {
  return { compra_id: compra.compra_id, consultas: 0, chat: { ok: false, erro } };
}

/** Entrega o token do Serpro; com `renovar`, pede outro (o atual foi recusado). */
export type FonteDoToken = (renovar?: boolean) => Promise<string>;

/**
 * Guarda o token na memória e pede outro quando está para vencer ou foi recusado. Várias
 * consultas ao mesmo tempo esperam o mesmo pedido.
 */
export function criarFonteDoToken(chaves: ChavesDoSerpro, buscar: typeof fetch = fetch, agora: () => number = Date.now): FonteDoToken {
  let atual: TokenDoSerpro | null = null;
  let pedidoEm = 0;
  let pedido: Promise<TokenDoSerpro> | null = null;
  return async (renovar = false) => {
    const recente = agora() - pedidoEm < 5_000;
    const serve = atual !== null && atual.venceEm - agora() > 60_000 && (!renovar || recente);
    if (serve && atual) return atual.token;
    if (!pedido) {
      pedido = pedirToken(chaves, buscar, agora()).finally(() => {
        pedido = null;
      });
    }
    atual = await pedido;
    pedidoEm = agora();
    return atual.token;
  };
}

export type OpcoesDaRodada = {
  buscar?: typeof fetch;
  /** Quantas licitações consultar ao mesmo tempo. */
  paralelas?: number;
  /** Depois deste tempo a rodada não começa licitações novas; as que sobraram ficam para a próxima. */
  prazoDaRodadaMs?: number;
  prazoDaConsultaMs?: number;
  agora?: () => number;
};

/** Consulta o Serpro para as licitações da rodada. Devolve só as que chegaram a ser consultadas. */
export async function conferirCompras(compras: CompraDaRodada[], token: FonteDoToken, opcoes: OpcoesDaRodada = {}): Promise<ResultadoDaCompra[]> {
  const agora = opcoes.agora ?? Date.now;
  const limites: Limites = { buscar: opcoes.buscar ?? fetch, prazoDaConsultaMs: opcoes.prazoDaConsultaMs ?? 5_000 };
  const fim = agora() + (opcoes.prazoDaRodadaMs ?? 9_000);

  let primeiro: string;
  try {
    primeiro = await token();
  } catch (erro) {
    return compras.map((compra) => falha(compra, mensagemDoErro(erro)));
  }

  const resultados: ResultadoDaCompra[] = [];
  let proxima = 0;
  async function trabalhar() {
    let meu = primeiro;
    while (proxima < compras.length && agora() < fim) {
      const compra = compras[proxima++];
      try {
        try {
          resultados.push(await conferirCompra(meu, compra, limites));
        } catch (erro) {
          if (!(erro instanceof ErroDoSerpro) || erro.status !== 401) throw erro;
          meu = await token(true);
          resultados.push(await conferirCompra(meu, compra, limites));
        }
      } catch (erro) {
        resultados.push(falha(compra, mensagemDoErro(erro)));
      }
    }
  }
  const paralelas = Math.max(1, Math.min(opcoes.paralelas ?? 12, compras.length));
  await Promise.all(Array.from({ length: paralelas }, trabalhar));
  return resultados;
}

function lerCompras(dados: unknown): CompraDaRodada[] {
  if (!Array.isArray(dados)) return [];
  const compras: CompraDaRodada[] = [];
  for (const item of dados) {
    if (!item || typeof item !== "object") continue;
    const c = item as Record<string, unknown>;
    if (typeof c.compra_id !== "string" || typeof c.chave !== "string" || !/^\d{17}$/.test(c.chave)) continue;
    compras.push({
      compra_id: c.compra_id,
      chave: c.chave,
      desde: typeof c.desde === "string" && c.desde ? c.desde : null,
      diligencias: c.diligencias === true,
      desde_diligencias: typeof c.desde_diligencias === "string" && c.desde_diligencias ? c.desde_diligencias : null,
    });
  }
  return compras;
}

function responder(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), { status, headers: { "Content-Type": "application/json" } });
}

export type OpcoesDoRobo = OpcoesDaRodada & {
  /** Máximo de licitações por rodada. */
  maximo?: number;
};

const MENSAGENS_POR_LOTE_DE_ALERTAS = 200;
const LOTES_DE_ALERTAS_POR_RODADA = 3;

export type ResumoDosAlertas = { mensagens: number; alertas: number } | { erro: string };

/**
 * Passa pelas regras as mensagens que ainda estão na fila e grava os alertas. O que não couber
 * nesta rodada fica para a próxima: a mensagem só sai da fila depois de gravada.
 */
export async function gerarAlertas(banco: (funcao: string, corpo: unknown) => Promise<unknown>): Promise<ResumoDosAlertas> {
  const resumo = { mensagens: 0, alertas: 0 };
  for (let lote = 0; lote < LOTES_DE_ALERTAS_POR_RODADA; lote++) {
    const fila = classificarFila(await banco("monitoramento_alertas_pendentes", { p_maximo: MENSAGENS_POR_LOTE_DE_ALERTAS }));
    if (fila.mensagens.length === 0) break;
    const gravado = (await banco("monitoramento_alertas_gravar", { p_classificadas: fila })) as { mensagens?: unknown; alertas?: unknown } | null;
    resumo.mensagens += typeof gravado?.mensagens === "number" ? gravado.mensagens : 0;
    resumo.alertas += typeof gravado?.alertas === "number" ? gravado.alertas : 0;
    if (fila.mensagens.length < MENSAGENS_POR_LOTE_DE_ALERTAS) break;
  }
  return resumo;
}

/**
 * Monta o atendimento da Edge Function. `ler` devolve uma variável de ambiente:
 * SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (o Supabase põe sozinho) e SERPRO_CONSUMER_KEY e
 * SERPRO_CONSUMER_SECRET (segredos guardados pelo dono do projeto).
 */
export function criarRobo(ler: (nome: string) => string | undefined, opcoes: OpcoesDoRobo = {}): (req: Request) => Promise<Response> {
  const buscar = opcoes.buscar ?? fetch;
  let fonte: { de: string; token: FonteDoToken } | null = null;

  async function banco(funcao: string, corpo: unknown): Promise<unknown> {
    const chave = ler("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const resposta = await buscar(`${(ler("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/rest/v1/rpc/${funcao}`, {
      method: "POST",
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resposta.ok) {
      throw new Error(`O banco respondeu ${resposta.status} em ${funcao}: ${(await resposta.text().catch(() => "")).slice(0, 200)}`);
    }
    return resposta.json();
  }

  /** As chaves do Serpro estão guardadas e o Serpro as aceita? Não consulta nenhuma licitação. */
  async function conferirChaves(): Promise<{ situacao: "ok" | "faltando" | "recusadas" | "erro"; detalhe?: string }> {
    const chaves = chavesDoSerpro({ SERPRO_CONSUMER_KEY: ler("SERPRO_CONSUMER_KEY"), SERPRO_CONSUMER_SECRET: ler("SERPRO_CONSUMER_SECRET") });
    if (!chaves) return { situacao: "faltando" };
    try {
      await pedirToken(chaves, buscar);
      return { situacao: "ok" };
    } catch (erro) {
      const recusadas = erro instanceof ErroDoSerpro && (erro.status === 400 || erro.status === 401);
      return { situacao: recusadas ? "recusadas" : "erro", detalhe: mensagemDoErro(erro) };
    }
  }

  return async function atender(req: Request): Promise<Response> {
    if (req.method !== "POST") return responder(405, { erro: "Método não aceito." });
    // Quem chama é o agendador do banco, que manda o passe. O banco é quem confere.
    const passe = req.headers.get("x-passe") ?? "";
    if (passe.length < 32 || passe.length > 200) return responder(401, { erro: "Sem passe." });
    if (!ler("SUPABASE_URL") || !ler("SUPABASE_SERVICE_ROLE_KEY")) return responder(500, { erro: "A função está sem acesso ao banco." });

    // Os envios ao Claude. Uma falha aqui não derruba a rodada: o envio continua na fila.
    async function cuidarDosEnvios(): Promise<ResumoDoClaude> {
      try {
        return await enviarAoClaude(banco, passe, buscar, opcoes.agora);
      } catch (erro) {
        console.error(`Envios ao Claude falharam: ${mensagemDoErro(erro)}`);
        return { erro: "Os envios ao Claude falharam." };
      }
    }

    // Só os envios: quem confere o passe é claude_envios_pendentes.
    if (req.headers.get("x-so") === "envios") {
      const claude = await cuidarDosEnvios();
      if ("motivo" in claude) return responder(401, { rodar: false, motivo: "passe" });
      return responder(200, { rodar: false, motivo: "envios", claude });
    }

    try {
      const inicio = (await banco("monitoramento_rodada_iniciar", { p_passe: passe, p_maximo: opcoes.maximo ?? 60 })) as {
        rodar?: boolean;
        motivo?: string;
        compras?: unknown;
      };
      if (inicio?.rodar !== true) {
        const motivo = inicio?.motivo ?? "desconhecido";
        if (motivo === "passe") return responder(401, { rodar: false, motivo });
        // Com o passe certo e sem rodada (robô desligado), dá para conferir as chaves do Serpro:
        // só pede o token, que não entra na cobrança.
        if (req.headers.get("x-conferir") === "chaves") return responder(200, { rodar: false, motivo, chaves: await conferirChaves() });
        return responder(200, { rodar: false, motivo });
      }
      const compras = lerCompras(inicio.compras);

      let resultados: ResultadoDaCompra[] = [];
      if (compras.length > 0) {
        const chaves = chavesDoSerpro({ SERPRO_CONSUMER_KEY: ler("SERPRO_CONSUMER_KEY"), SERPRO_CONSUMER_SECRET: ler("SERPRO_CONSUMER_SECRET") });
        if (!chaves) {
          resultados = compras.map((compra) => falha(compra, "As chaves do Serpro não estão guardadas no Supabase."));
        } else {
          // O token fica na memória entre as chamadas; se as chaves mudarem, começa de novo.
          if (!fonte || fonte.de !== chaves.consumerKey) {
            fonte = { de: chaves.consumerKey, token: criarFonteDoToken(chaves, buscar, opcoes.agora) };
          }
          resultados = await conferirCompras(compras, fonte.token, { ...opcoes, buscar });
        }
      }
      const resumo = await banco("monitoramento_rodada_gravar", { p_resultados: resultados });
      // Os alertas vêm depois de o chat estar guardado: se esta parte falhar, a rodada vale e as
      // mensagens continuam na fila para a próxima.
      let alertas: ResumoDosAlertas;
      try {
        alertas = await gerarAlertas(banco);
      } catch (erro) {
        console.error(`Alertas da rodada falharam: ${mensagemDoErro(erro)}`);
        alertas = { erro: "Os alertas falharam." };
      }
      // Por último, os alertas urgentes novos disparam a tarefa do Claude de cada empresa.
      const claude = await cuidarDosEnvios();
      return responder(200, { rodar: true, resumo, alertas, claude });
    } catch (erro) {
      console.error(`Rodada do monitoramento falhou: ${mensagemDoErro(erro)}`);
      return responder(500, { erro: "A rodada falhou." });
    }
  };
}
