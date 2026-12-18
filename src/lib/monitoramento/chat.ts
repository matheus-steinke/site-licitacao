// Regras de tela do monitoramento do chat: situação de cada licitação, textos e mensagens.
// Sem banco e sem React: serve às telas e aos testes. A regra do que é monitorado mora no banco
// (view monitoramento_situacao); aqui só se explica o resultado para a pessoa.

import { FUSO } from "../app";

export type ModoDeMonitorar = "automatico" | "ligado" | "desligado";

export const MODOS: { valor: ModoDeMonitorar; rotulo: string }[] = [
  { valor: "automatico", rotulo: "Automático" },
  { valor: "ligado", rotulo: "Ligado" },
  { valor: "desligado", rotulo: "Desligado" },
];

/** Uma linha de monitoramento_situacao, já sem os nulos de view. */
export type SituacaoDoMonitoramento = {
  oportunidadeId: string;
  orgId: string;
  compraId: string;
  monitorar: ModoDeMonitorar;
  /** Chave da compra no Compras.gov.br; null = outro portal. */
  chaveCompra: string | null;
  dataDisputa: string | null;
  /** A regra manda conferir agora. */
  ativo: boolean;
  /** Já conta no limite do mês: o robô está conferindo. */
  noPeriodo: boolean;
  conferidoEm: string | null;
  tentadoEm: string | null;
  erro: string | null;
  mensagens: number;
  ultimaMensagemEm: string | null;
};

type LinhaDaSituacao = {
  oportunidade_id: string | null;
  org_id: string | null;
  compra_id: string | null;
  monitorar: string | null;
  chave_compra: string | null;
  data_disputa: string | null;
  ativo: boolean | null;
  no_periodo: boolean | null;
  conferido_em: string | null;
  tentado_em: string | null;
  erro: string | null;
  mensagens: number | null;
  ultima_mensagem_em: string | null;
};

export function lerSituacao(linha: LinhaDaSituacao): SituacaoDoMonitoramento | null {
  if (!linha.oportunidade_id || !linha.org_id || !linha.compra_id) return null;
  return {
    oportunidadeId: linha.oportunidade_id,
    orgId: linha.org_id,
    compraId: linha.compra_id,
    monitorar: linha.monitorar === "ligado" || linha.monitorar === "desligado" ? linha.monitorar : "automatico",
    chaveCompra: linha.chave_compra,
    dataDisputa: linha.data_disputa,
    ativo: linha.ativo === true,
    noPeriodo: linha.no_periodo === true,
    conferidoEm: linha.conferido_em,
    tentadoEm: linha.tentado_em,
    erro: linha.erro,
    mensagens: linha.mensagens ?? 0,
    ultimaMensagemEm: linha.ultima_mensagem_em,
  };
}

const partesEmBrasilia = new Intl.DateTimeFormat("en-GB", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  weekday: "short",
  hourCycle: "h23",
});

function emBrasilia(instante: Date) {
  const p = Object.fromEntries(partesEmBrasilia.formatToParts(instante).map((parte) => [parte.type, parte.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}:${p.second}`, semana: p.weekday };
}

/** "09:12:05" se for de hoje; senão "10/12 09:12:05". */
export function horaDaConferencia(instante: string | Date, agora: Date): string {
  const quando = emBrasilia(typeof instante === "string" ? new Date(instante) : instante);
  if (quando.dia === emBrasilia(agora).dia) return quando.hora;
  return `${quando.dia.slice(8, 10)}/${quando.dia.slice(5, 7)} ${quando.hora}`;
}

/** "agora mesmo", "há 12 segundos", "há 3 minutos", "há 2 horas", "há 4 dias". */
export function haQuantoTempo(instante: string | Date, agora: Date): string {
  const segundos = Math.max(0, Math.round((agora.getTime() - (typeof instante === "string" ? new Date(instante) : instante).getTime()) / 1000));
  if (segundos < 5) return "agora mesmo";
  if (segundos < 60) return `há ${segundos} segundos`;
  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return minutos === 1 ? "há 1 minuto" : `há ${minutos} minutos`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return horas === 1 ? "há 1 hora" : `há ${horas} horas`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "há 1 dia" : `há ${dias} dias`;
}

/** Dia útil, das 7h30 às 19h30 (Brasília): o robô confere a cada 15 segundos. Fora disso, a cada 5 minutos. */
export function horarioDePregao(agora: Date): boolean {
  const { hora, semana } = emBrasilia(agora);
  return semana !== "Sat" && semana !== "Sun" && hora >= "07:30:00" && hora < "19:30:00";
}

/** A última conferência está mais velha do que o ritmo do robô explica? */
export function conferenciaAtrasada(conferidoEm: string, agora: Date): boolean {
  const idade = agora.getTime() - new Date(conferidoEm).getTime();
  return idade > (horarioDePregao(agora) ? 90_000 : 7 * 60_000);
}

/** Mês de apuração do Serpro: do dia 21 ao dia 20 (Brasília). Datas como AAAA-MM-DD. */
export function periodoDoSerpro(agora: Date): { inicio: string; fim: string } {
  const hoje = emBrasilia(agora).dia;
  let ano = Number(hoje.slice(0, 4));
  let mes = Number(hoje.slice(5, 7));
  if (Number(hoje.slice(8, 10)) < 21) {
    mes -= 1;
    if (mes === 0) {
      mes = 12;
      ano -= 1;
    }
  }
  const proximoAno = mes === 12 ? ano + 1 : ano;
  const proximoMes = mes === 12 ? 1 : mes + 1;
  const dois = (n: number) => String(n).padStart(2, "0");
  return { inicio: `${ano}-${dois(mes)}-21`, fim: `${proximoAno}-${dois(proximoMes)}-20` };
}

const diaMes = (dia: string) => `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
/** "21/11 a 20/12" */
export function textoDoPeriodo(periodo: { inicio: string; fim: string }): string {
  return `${diaMes(periodo.inicio)} a ${diaMes(periodo.fim)}`;
}

export type ConsumoDoMes = { usadas: number; limite: number };

export type EstadoDoMonitoramento = {
  tipo: "outro_portal" | "desligado" | "aguardando_disputa" | "sem_data" | "encerrado" | "fora_do_limite" | "na_fila" | "erro" | "acompanhando";
  titulo: string;
  detalhe: string;
  tom: "ok" | "aviso" | "erro" | "neutro";
};

/**
 * Explica em que pé está o monitoramento de uma licitação. Nunca diz que "não há novidades":
 * diz quando foi a última conferência.
 */
export function descreverMonitoramento(s: SituacaoDoMonitoramento, agora: Date, consumo?: ConsumoDoMes | null): EstadoDoMonitoramento {
  if (!s.chaveCompra) {
    return {
      tipo: "outro_portal",
      titulo: "Chat não acompanhado",
      detalhe: "Esta licitação não é do Compras.gov.br. Por enquanto, só o chat do Compras.gov.br é acompanhado.",
      tom: "neutro",
    };
  }
  if (s.monitorar === "desligado") {
    return { tipo: "desligado", titulo: "Monitoramento desligado", detalhe: "O chat desta licitação não está sendo conferido.", tom: "neutro" };
  }
  if (!s.ativo) {
    if (!s.dataDisputa) {
      return {
        tipo: "sem_data",
        titulo: "Sem data de disputa",
        detalhe: "O PNCP não informa a data da disputa. Para conferir o chat mesmo assim, escolha “Ligado”.",
        tom: "neutro",
      };
    }
    const disputa = emBrasilia(new Date(s.dataDisputa)).dia;
    if (disputa > emBrasilia(agora).dia) {
      return {
        tipo: "aguardando_disputa",
        titulo: "Começa no dia da disputa",
        detalhe: `O chat passa a ser conferido em ${diaMes(disputa)}/${disputa.slice(0, 4)}. Para começar antes, escolha “Ligado”.`,
        tom: "neutro",
      };
    }
    return {
      tipo: "encerrado",
      titulo: "Monitoramento encerrado",
      detalhe: "O cartão saiu de andamento há mais de 28 dias. Para voltar a conferir o chat, escolha “Ligado”.",
      tom: "neutro",
    };
  }
  if (!s.noPeriodo) {
    if (consumo && consumo.usadas >= consumo.limite) {
      return {
        tipo: "fora_do_limite",
        titulo: "Fora do limite do mês",
        detalhe: `A empresa já usou as ${consumo.limite} licitações monitoradas deste mês de apuração (${textoDoPeriodo(periodoDoSerpro(agora))}). Esta entra quando o mês virar ou se o limite aumentar.`,
        tom: "aviso",
      };
    }
    return { tipo: "na_fila", titulo: "Ainda não conferida", detalhe: "O robô ainda não fez a primeira conferência do chat desta licitação.", tom: "aviso" };
  }
  const falhou = s.erro !== null && (s.conferidoEm === null || (s.tentadoEm !== null && s.tentadoEm > s.conferidoEm));
  if (falhou) {
    const quando = s.tentadoEm ? ` às ${horaDaConferencia(s.tentadoEm, agora)}` : "";
    const ultima = s.conferidoEm
      ? `A última conferência que deu certo foi às ${horaDaConferencia(s.conferidoEm, agora)} (${haQuantoTempo(s.conferidoEm, agora)}).`
      : "Ainda não houve conferência que deu certo.";
    return { tipo: "erro", titulo: "A última conferência falhou", detalhe: `Tentativa${quando}: ${s.erro} ${ultima}`, tom: "erro" };
  }
  if (!s.conferidoEm) {
    return { tipo: "na_fila", titulo: "Ainda não conferida", detalhe: "O robô ainda não fez a primeira conferência do chat desta licitação.", tom: "aviso" };
  }
  const atrasada = conferenciaAtrasada(s.conferidoEm, agora);
  return {
    tipo: "acompanhando",
    titulo: atrasada ? "Conferência atrasada" : "Acompanhando o chat",
    detalhe: `Última conferência às ${horaDaConferencia(s.conferidoEm, agora)} (${haQuantoTempo(s.conferidoEm, agora)}).`,
    tom: atrasada ? "aviso" : "ok",
  };
}

export type GrupoDoMonitoramento = "agora" | "aguardando" | "guardado";

/**
 * Em que parte da tela Monitoramento a licitação entra: sendo conferida agora, esperando o dia da
 * disputa, ou parada mas com chat guardado. null = não entra na lista (outro portal, ou parada e
 * sem nenhuma mensagem).
 */
export function grupoDaLicitacao(s: SituacaoDoMonitoramento, agora: Date): GrupoDoMonitoramento | null {
  if (!s.chaveCompra) return null;
  if (s.ativo) return "agora";
  if (s.monitorar !== "desligado" && descreverMonitoramento(s, agora).tipo === "aguardando_disputa") return "aguardando";
  return s.mensagens > 0 ? "guardado" : null;
}

/** Ordem dentro do grupo: a mensagem mais recente primeiro; sem mensagem, a disputa mais próxima. */
export function ordenarPorAtividade<T extends { situacao: SituacaoDoMonitoramento }>(lista: T[]): T[] {
  return [...lista].sort((a, b) => {
    const ma = a.situacao.ultimaMensagemEm ?? "";
    const mb = b.situacao.ultimaMensagemEm ?? "";
    if (ma !== mb) return ma > mb ? -1 : 1;
    const da = a.situacao.dataDisputa ?? "9999";
    const db = b.situacao.dataDisputa ?? "9999";
    return da < db ? -1 : da > db ? 1 : 0;
  });
}

export type MensagemNaTela = {
  id: number;
  origem: "sessao" | "diligencia";
  /** ISO, com fuso. */
  enviadaEm: string;
  texto: string;
  categoria: number | null;
  /** 0 = sistema, 1 = fornecedor, 3 = governo. */
  tipoRemetente: number | null;
  item: string | null;
  /** CNPJ do destinatário, quando é empresa. */
  destinatario: string | null;
  temDestinatario: boolean;
};

export function rotuloDoRemetente(tipo: number | null): string {
  if (tipo === 3) return "Pregoeiro";
  if (tipo === 1) return "Fornecedor";
  if (tipo === 0) return "Sistema";
  return "Portal";
}

/** "Item 103" ou "Grupo G1". */
export function rotuloDoItem(item: string | null): string | null {
  if (!item) return null;
  return /^g/i.test(item) ? `Grupo ${item.toUpperCase()}` : `Item ${item}`;
}

/** A mensagem foi dirigida ao CNPJ da empresa? */
export function paraAEmpresa(mensagem: MensagemNaTela, cnpj: string | null | undefined): boolean {
  return Boolean(cnpj) && mensagem.destinatario !== null && mensagem.destinatario === (cnpj ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
}

/** Junta mensagens novas às que já estão na tela, sem repetir, na ordem em que foram enviadas. */
export function juntarMensagens(atuais: MensagemNaTela[], novas: MensagemNaTela[]): MensagemNaTela[] {
  if (novas.length === 0) return atuais;
  const porId = new Map(atuais.map((m) => [m.id, m]));
  for (const nova of novas) porId.set(nova.id, nova);
  return [...porId.values()].sort((a, b) => (a.enviadaEm < b.enviadaEm ? -1 : a.enviadaEm > b.enviadaEm ? 1 : a.id - b.id));
}

const SEMANA: Record<string, string> = { Mon: "segunda", Tue: "terça", Wed: "quarta", Thu: "quinta", Fri: "sexta", Sat: "sábado", Sun: "domingo" };

export type DiaDeMensagens = { dia: string; rotulo: string; mensagens: (MensagemNaTela & { hora: string })[] };

/** Separa as mensagens (já em ordem) por dia, com a hora de cada uma em Brasília. */
export function agruparPorDia(mensagens: MensagemNaTela[], agora: Date): DiaDeMensagens[] {
  const hoje = emBrasilia(agora).dia;
  const dias: DiaDeMensagens[] = [];
  for (const mensagem of mensagens) {
    const quando = emBrasilia(new Date(mensagem.enviadaEm));
    let grupo = dias[dias.length - 1];
    if (!grupo || grupo.dia !== quando.dia) {
      const data = `${diaMes(quando.dia)}/${quando.dia.slice(0, 4)}`;
      grupo = { dia: quando.dia, rotulo: quando.dia === hoje ? `Hoje, ${data}` : `${SEMANA[quando.semana] ?? ""}, ${data}`, mensagens: [] };
      dias.push(grupo);
    }
    grupo.mensagens.push({ ...mensagem, hora: quando.hora });
  }
  return dias;
}

/** A mesma separação por dia, com o mais novo em cima: é a ordem em que o chat aparece na tela. */
export function doMaisNovoParaOMaisAntigo(dias: DiaDeMensagens[]): DiaDeMensagens[] {
  return dias.map((dia) => ({ ...dia, mensagens: [...dia.mensagens].reverse() })).reverse();
}

// ---------------------------------------------------------------------------
// Filtro do chat
// ---------------------------------------------------------------------------

/**
 * O que a pessoa escolheu ver no chat. Em pregão com muitos itens o chat tem centenas de
 * mensagens; o filtro é aplicado na consulta ao banco, não só no que já está na tela.
 */
export type FiltroDoChat = {
  /** todas; só as dirigidas ao CNPJ da empresa; ou as dos itens escolhidos. */
  modo: "todas" | "empresa" | "itens";
  /** Itens ("3") e grupos ("G1") escolhidos, já normalizados por lerItens. Só vale no modo "itens". */
  itens: string[];
  /** Esconde as mensagens escritas por fornecedores. */
  semFornecedores: boolean;
  /** Trecho procurado no texto da mensagem. */
  busca: string;
};

export const SEM_FILTRO: FiltroDoChat = { modo: "todas", itens: [], semFornecedores: false, busca: "" };

const MAXIMO_DE_ITENS = 200;

/** Lê "3, 07; 12 g1" como ["3", "7", "12", "G1"]: sem repetir, sem zeros à esquerda, grupos em maiúscula. */
export function lerItens(texto: string): string[] {
  const itens: string[] = [];
  for (const pedaco of texto.split(/[^0-9A-Za-z]+/)) {
    // Número do item ("103") ou grupo ("G1"); o resto ("item", "e") é ignorado.
    if (!/^\d{1,6}$/.test(pedaco) && !/^[A-Za-z]{1,2}\d{1,5}$/.test(pedaco)) continue;
    const item = /^\d+$/.test(pedaco) ? String(Number(pedaco)) : pedaco.toUpperCase();
    if (!itens.includes(item)) itens.push(item);
    if (itens.length >= MAXIMO_DE_ITENS) break;
  }
  return itens;
}

function buscaDoFiltro(filtro: FiltroDoChat): string {
  const busca = filtro.busca.trim();
  return busca.length >= 2 ? busca.slice(0, 80) : "";
}

/** Há algum filtro valendo? (Modo "itens" sem nenhum item escolhido não filtra nada.) */
export function filtroAtivo(filtro: FiltroDoChat): boolean {
  return filtro.modo === "empresa" || (filtro.modo === "itens" && filtro.itens.length > 0) || filtro.semFornecedores || buscaDoFiltro(filtro) !== "";
}

export type CondicoesDoFiltro = {
  /** Grupos "ou" do PostgREST; todos precisam valer. */
  ou: string[];
  /** Só as mensagens com este CNPJ destinatário. */
  destinatario: string | null;
  /** Padrão do "ilike" no texto. */
  busca: string | null;
  /** O filtro não pode dar resultado (pede as mensagens da empresa e não há CNPJ). */
  vazio: boolean;
};

/**
 * Traduz o filtro para as condições da consulta em chat_mensagens.
 * No modo "itens" entram também as mensagens gerais (sem item) e as dirigidas à empresa: um aviso
 * de suspensão ou uma convocação não podem sumir porque o filtro é de outro item.
 */
export function condicoesDoFiltro(filtro: FiltroDoChat, cnpjDaEmpresa: string | null | undefined): CondicoesDoFiltro {
  const cnpj = (cnpjDaEmpresa ?? "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  const temCnpj = cnpj.length === 14;
  const condicoes: CondicoesDoFiltro = { ou: [], destinatario: null, busca: null, vazio: false };
  if (filtro.modo === "empresa") {
    if (temCnpj) condicoes.destinatario = cnpj;
    else condicoes.vazio = true;
  }
  const itens = filtro.modo === "itens" ? lerItens(filtro.itens.join(",")) : [];
  if (itens.length > 0) {
    condicoes.ou.push(`item.in.(${itens.join(",")}),item.is.null${temCnpj ? `,destinatario.eq.${cnpj}` : ""}`);
  }
  if (filtro.semFornecedores) condicoes.ou.push("tipo_remetente.is.null,tipo_remetente.neq.1");
  const busca = buscaDoFiltro(filtro);
  if (busca) condicoes.busca = `%${busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  return condicoes;
}

function emLista(itens: string[]): string {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

/** O filtro em palavras, para a linha "Mostrando 12 de 340 mensagens: ...". */
export function descreverFiltro(filtro: FiltroDoChat): string {
  const partes: string[] = [];
  if (filtro.modo === "empresa") partes.push("só as dirigidas à sua empresa");
  if (filtro.modo === "itens" && filtro.itens.length > 0) {
    const mostrados = filtro.itens.length > 8 ? [...filtro.itens.slice(0, 8), `mais ${filtro.itens.length - 8}`] : filtro.itens;
    partes.push(`${filtro.itens.length === 1 ? "item" : "itens"} ${emLista(mostrados)}, as mensagens gerais e as dirigidas à sua empresa`);
  }
  if (filtro.semFornecedores) partes.push("sem as de fornecedores");
  const busca = buscaDoFiltro(filtro);
  if (busca) partes.push(`com o texto “${busca}”`);
  return partes.join("; ");
}
