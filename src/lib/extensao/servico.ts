// Serviço da extensão do navegador (etapa 13.2). Plano e regras em docs/PROPOSTA-E-DISPUTA.md.
//
// Roda numa Edge Function do Supabase (supabase/functions/extensao). A extensão não fala com o
// banco: ela chama este serviço, que confere o pedido e repassa a uma de quatro funções do banco,
// liberadas só para o serviço:
//   - "ligar":     troca o código de uso único pela chave do navegador (extensao_ligar);
//   - "proposta":  a proposta da empresa para o pregão aberto no portal (extensao_proposta);
//   - "registrar": avisa quais itens a extensão gravou ou conferiu no portal (extensao_registrar);
//   - "desligar":  apaga a chave deste navegador (extensao_desligar_pela_chave).
//
// A função é publicada sem exigir JWT: quem confere é o banco, pelo código ou pela chave.
// Do portal, só passam por aqui o código da compra, que está no endereço da tela, e, em
// "registrar", o número de cada item com o selo que o próprio site deu e um de três sinais
// ("gravado", "conferido" ou "mudou"). Nenhum valor, quantidade, marca ou modelo lido do portal:
// o pedido é remontado campo a campo, e o que vier a mais é descartado.
//
// Este arquivo não usa nada que só exista no Node nem no Deno: recebe o ambiente e o "fetch" de
// quem chama, para rodar na Edge Function e nos testes.

/** Versão mais antiga da extensão que este serviço ainda atende. */
export const VERSAO_MINIMA_DA_EXTENSAO = "0.1.0";

/** O maior pedido é o de "registrar" com 100 itens (uns 7 mil caracteres). */
const TAMANHO_MAXIMO_DO_PEDIDO = 12_000;

/** Quantos itens cabem num pedido de "registrar". O banco confere o mesmo teto. */
export const MAXIMO_DE_ITENS_POR_REGISTRO = 100;

const FORMATO_DA_VERSAO = /^[0-9]{1,4}(\.[0-9]{1,4}){1,3}$/;
const FORMATO_DA_CHAVE = /^lsx_[0-9a-f]{64}$/;
const FORMATO_DA_COMPRA = /^[0-9]{17}$/;
const FORMATO_DO_SELO = /^[0-9a-f]{32}$/;
const SINAIS = ["gravado", "conferido", "mudou"] as const;

/** O que a extensão avisa de um item: o número, o selo que o site deu e o sinal. Mais nada. */
export type ItemRegistrado = { numero: number; selo: string; como: (typeof SINAIS)[number] };

export type Pedido =
  | { acao: "ligar"; codigo: string; nome: string; versao: string }
  | { acao: "proposta"; chave: string; compra: string | null; versao: string }
  | { acao: "registrar"; chave: string; compra: string; itens: ItemRegistrado[]; versao: string }
  | { acao: "desligar"; chave: string; versao: string };

export type PedidoLido = { ok: true; pedido: Pedido } | { ok: false; status: 400 | 401; erro: string };

function texto(valor: unknown, maximo: number): string | null {
  if (typeof valor !== "string") return null;
  const limpo = valor.trim();
  return limpo.length > 0 && limpo.length <= maximo ? limpo : null;
}

/** A chave vem no cabeçalho Authorization ("Bearer lsx_..."), nunca no endereço. */
export function lerChave(autorizacao: string | null): string | null {
  const chave = /^Bearer\s+(\S+)$/i.exec(autorizacao ?? "")?.[1] ?? "";
  return FORMATO_DA_CHAVE.test(chave) ? chave : null;
}

/** Compara "1.2.0" com "1.10.0" número a número. */
export function versaoMenor(a: string, b: string): boolean {
  const partesA = a.split(".").map(Number);
  const partesB = b.split(".").map(Number);
  for (let i = 0; i < Math.max(partesA.length, partesB.length); i++) {
    const diferenca = (partesA[i] ?? 0) - (partesB[i] ?? 0);
    if (diferenca !== 0) return diferenca < 0;
  }
  return false;
}

/** Lê os itens de "registrar". Um item fora do formato invalida o pedido inteiro. */
function lerItensRegistrados(valor: unknown): ItemRegistrado[] | null {
  if (!Array.isArray(valor) || valor.length < 1 || valor.length > MAXIMO_DE_ITENS_POR_REGISTRO) return null;
  const itens: ItemRegistrado[] = [];
  for (const bruto of valor) {
    if (!bruto || typeof bruto !== "object" || Array.isArray(bruto)) return null;
    const { numero, selo, como } = bruto as Record<string, unknown>;
    if (typeof numero !== "number" || !Number.isInteger(numero) || numero < 1 || numero > 999_999) return null;
    if (typeof selo !== "string" || !FORMATO_DO_SELO.test(selo)) return null;
    const sinal = SINAIS.find((s) => s === como);
    if (!sinal) return null;
    // Remontado campo a campo: o que vier a mais no item não segue adiante.
    itens.push({ numero, selo, como: sinal });
  }
  return itens;
}

/** Confere o formato do pedido. Não consulta nada. */
export function lerPedido(corpo: unknown, autorizacao: string | null): PedidoLido {
  if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return { ok: false, status: 400, erro: "Pedido inválido." };
  const campos = corpo as Record<string, unknown>;
  const versao = texto(campos.versao, 20);
  if (!versao || !FORMATO_DA_VERSAO.test(versao)) return { ok: false, status: 400, erro: "Pedido sem a versão da extensão." };

  if (campos.acao === "ligar") {
    const codigo = texto(campos.codigo, 40);
    if (!codigo) return { ok: false, status: 400, erro: "Informe o código de ligação." };
    return { ok: true, pedido: { acao: "ligar", codigo, nome: texto(campos.nome, 200) ?? "", versao } };
  }
  if (campos.acao === "proposta" || campos.acao === "desligar" || campos.acao === "registrar") {
    const chave = lerChave(autorizacao);
    if (!chave) return { ok: false, status: 401, erro: "Navegador não ligado." };
    if (campos.acao === "desligar") return { ok: true, pedido: { acao: "desligar", chave, versao } };
    if (campos.acao === "registrar") {
      if (typeof campos.compra !== "string" || !FORMATO_DA_COMPRA.test(campos.compra)) return { ok: false, status: 400, erro: "Registro sem o código da compra." };
      const itens = lerItensRegistrados(campos.itens);
      if (!itens) return { ok: false, status: 400, erro: "Registro com itens fora do formato." };
      return { ok: true, pedido: { acao: "registrar", chave, compra: campos.compra, itens, versao } };
    }
    // Endereço sem o código da compra não é erro: o banco responde "sem_codigo".
    const compra = typeof campos.compra === "string" && FORMATO_DA_COMPRA.test(campos.compra) ? campos.compra : null;
    return { ok: true, pedido: { acao: "proposta", chave, compra, versao } };
  }
  return { ok: false, status: 400, erro: "Ação desconhecida." };
}

function responder(status: number, corpo: unknown): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

export type OpcoesDoServico = { buscar?: typeof fetch };

/**
 * Monta o atendimento da Edge Function. "ler" devolve as variáveis do ambiente
 * (SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY, que o Supabase põe sozinho).
 */
export function criarServicoDaExtensao(ler: (nome: string) => string | undefined, opcoes: OpcoesDoServico = {}): (req: Request) => Promise<Response> {
  const buscar = opcoes.buscar ?? fetch;

  async function banco(funcao: string, corpo: unknown): Promise<unknown> {
    const chave = ler("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const resposta = await buscar(`${(ler("SUPABASE_URL") ?? "").replace(/\/+$/, "")}/rest/v1/rpc/${funcao}`, {
      method: "POST",
      headers: { apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    // O texto do erro do banco fica no registro da função; não leva código nem chave.
    if (!resposta.ok) throw new Error(`O banco respondeu ${resposta.status} em ${funcao}.`);
    return resposta.json();
  }

  return async function atender(req: Request): Promise<Response> {
    if (req.method !== "POST") return responder(405, { ok: false, erro: "Método não aceito." });
    if (!ler("SUPABASE_URL") || !ler("SUPABASE_SERVICE_ROLE_KEY")) return responder(500, { ok: false, erro: "O serviço está sem acesso ao banco." });

    let corpo: unknown;
    try {
      const bruto = await req.text();
      if (bruto.length > TAMANHO_MAXIMO_DO_PEDIDO) return responder(413, { ok: false, erro: "Pedido grande demais." });
      corpo = JSON.parse(bruto);
    } catch {
      return responder(400, { ok: false, erro: "Pedido inválido." });
    }

    const lido = lerPedido(corpo, req.headers.get("authorization"));
    if (!lido.ok) return responder(lido.status, { ok: false, erro: lido.erro });
    const pedido = lido.pedido;
    if (versaoMenor(pedido.versao, VERSAO_MINIMA_DA_EXTENSAO)) {
      return responder(200, { ok: false, motivo: "versao", minima: VERSAO_MINIMA_DA_EXTENSAO });
    }

    try {
      if (pedido.acao === "ligar") {
        return responder(200, await banco("extensao_ligar", { p_codigo: pedido.codigo, p_nome: pedido.nome, p_versao: pedido.versao }));
      }
      if (pedido.acao === "desligar") {
        return responder(200, await banco("extensao_desligar_pela_chave", { p_chave: pedido.chave }));
      }
      if (pedido.acao === "registrar") {
        return responder(
          200,
          await banco("extensao_registrar", { p_chave: pedido.chave, p_codigo_compra: pedido.compra, p_itens: pedido.itens, p_versao: pedido.versao }),
        );
      }
      return responder(200, await banco("extensao_proposta", { p_chave: pedido.chave, p_codigo_compra: pedido.compra, p_versao: pedido.versao }));
    } catch (erro) {
      console.error("[extensao]", pedido.acao, erro instanceof Error ? erro.message : "erro desconhecido");
      return responder(502, { ok: false, motivo: "indisponivel" });
    }
  };
}
