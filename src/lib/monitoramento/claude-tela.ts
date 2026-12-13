// A tarefa do Claude na tela (etapa 11.3): o que Configurações, o sino e o chat mostram sobre o
// envio de um alerta urgente. Só leitura e textos, sem rede.

import { horaDaConferencia } from "./chat";
import { ENDERECO_DA_TAREFA } from "./claude";

export type SituacaoDoEnvio = "pendente" | "enviado" | "falhou" | "limite";

/** O envio de um alerta (ou de um teste) à tarefa do Claude. */
export type EnvioNaTela = {
  situacao: SituacaoDoEnvio;
  /** Quando terminou; enquanto espera, quando entrou na fila. */
  em: string | null;
  /** A sessão que o Claude abriu. Só quem é dono da conta do Claude consegue abrir. */
  sessaoUrl: string | null;
  erro: string | null;
};

const SESSAO_DO_CLAUDE = /^https:\/\/claude\.ai\/[A-Za-z0-9/_-]{1,200}$/;

function ehSituacao(valor: string | null | undefined): valor is SituacaoDoEnvio {
  return valor === "pendente" || valor === "enviado" || valor === "falhou" || valor === "limite";
}

/** Lê as colunas do envio. null = o alerta não foi enviado (não é urgente, ou a empresa não usa). */
export function lerEnvio(situacao: string | null | undefined, em: string | null | undefined, sessaoUrl: string | null | undefined, erro: string | null | undefined): EnvioNaTela | null {
  if (!ehSituacao(situacao)) return null;
  return {
    situacao,
    em: em ?? null,
    // O endereço vira link: só vale se for mesmo do Claude.
    sessaoUrl: situacao === "enviado" && sessaoUrl && SESSAO_DO_CLAUDE.test(sessaoUrl) ? sessaoUrl : null,
    erro: erro?.trim() ? erro.trim() : null,
  };
}

export type TextoDoEnvio = { texto: string; tom: "ok" | "erro" | "andamento" };

/** "Enviado ao Claude às 14:02:10", "Envio ao Claude falhou: …", "Enviando ao Claude…". */
export function textoDoEnvio(envio: EnvioNaTela, agora: Date): TextoDoEnvio {
  const hora = envio.em ? horaDaConferencia(envio.em, agora) : null;
  if (envio.situacao === "enviado") return { texto: hora ? `Enviado ao Claude às ${hora}` : "Enviado ao Claude", tom: "ok" };
  if (envio.situacao === "pendente") return { texto: "Enviando ao Claude…", tom: "andamento" };
  if (envio.situacao === "limite") return { texto: `Não enviado ao Claude: ${envio.erro ?? "limite de disparos por hora."}`, tom: "erro" };
  return { texto: `Envio ao Claude falhou: ${envio.erro ?? "não foi possível enviar."}`, tom: "erro" };
}

export type TarefaLida = { erro: string } | { endereco: string; chave: string | null };

/**
 * Confere o que o dono digitou em Configurações. A chave pode ficar em branco quando já há uma
 * guardada e o endereço não mudou.
 */
export function lerTarefa(endereco: string, chave: string, guardada: { endereco: string } | null): TarefaLida {
  const limpo = endereco.trim();
  if (!limpo) return { erro: "Informe o endereço de disparo da tarefa." };
  if (!ENDERECO_DA_TAREFA.test(limpo)) {
    return { erro: "Endereço inválido. Copie o endereço de disparo que aparece na tela da tarefa no Claude: ele começa com https://api.anthropic.com/ e termina com /fire." };
  }
  const chaveLimpa = chave.trim();
  if (chaveLimpa && (chaveLimpa.length < 20 || chaveLimpa.length > 500 || /\s/.test(chaveLimpa))) return { erro: "Chave inválida. Copie a chave inteira, sem espaços." };
  if (!chaveLimpa && (!guardada || guardada.endereco !== limpo)) {
    return { erro: guardada ? "Ao trocar o endereço, informe a chave de disparo da nova tarefa." : "Informe a chave de disparo da tarefa." };
  }
  return { endereco: limpo, chave: chaveLimpa || null };
}

/** "trig_01AB…WXYZ": o bastante para reconhecer a tarefa sem ocupar a linha toda. */
export function codigoDaTarefa(endereco: string): string {
  const codigo = /\/routines\/([A-Za-z0-9_-]+)\/fire$/.exec(endereco)?.[1] ?? "";
  return codigo.length > 16 ? `${codigo.slice(0, 9)}…${codigo.slice(-4)}` : codigo;
}
