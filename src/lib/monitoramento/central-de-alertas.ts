// Central dos alertas no navegador: um lugar só guarda os alertas abertos da empresa, e o sino,
// o selo dos cartões e o chat leem daqui. Quem abastece é o componente AlertasAoVivo (um por
// página), que busca no banco de tempos em tempos.

import { contarAlertas, contarPorOportunidade, SEM_ALERTAS, type AlertaNaTela, type ContagemDeAlertas } from "./alertas-tela";

export type EstadoDosAlertas = {
  /** Já houve uma busca que deu certo. */
  carregado: boolean;
  /** Alertas abertos, do mais novo para o mais antigo. */
  alertas: readonly AlertaNaTela[];
  total: ContagemDeAlertas;
  porOportunidade: ReadonlyMap<string, ContagemDeAlertas>;
  /** Hora da última busca que deu certo. */
  conferidoEm: Date | null;
  /** A última busca falhou (a tela tenta de novo sozinha). */
  falha: boolean;
};

export const ESTADO_INICIAL: EstadoDosAlertas = {
  carregado: false,
  alertas: [],
  total: SEM_ALERTAS,
  porOportunidade: new Map(),
  conferidoEm: null,
  falha: false,
};

let estado = ESTADO_INICIAL;
const ouvintes = new Set<() => void>();
let buscar: (() => Promise<void>) | null = null;

function avisar() {
  for (const ouvinte of ouvintes) ouvinte();
}

/** Para o useSyncExternalStore. */
export function assinarAlertas(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  return () => ouvintes.delete(ouvinte);
}

export function estadoDosAlertas(): EstadoDosAlertas {
  return estado;
}

export function estadoDosAlertasNoServidor(): EstadoDosAlertas {
  return ESTADO_INICIAL;
}

/** Chega uma lista nova do banco. */
export function receberAlertas(alertas: AlertaNaTela[], agora: Date) {
  estado = {
    carregado: true,
    alertas,
    total: contarAlertas(alertas),
    porOportunidade: contarPorOportunidade(alertas),
    conferidoEm: agora,
    falha: false,
  };
  avisar();
}

export function registrarFalhaDosAlertas() {
  if (estado.falha) return;
  estado = { ...estado, falha: true };
  avisar();
}

/** Tira da lista, na hora, os alertas que a pessoa marcou como vistos (null = todos). */
export function tirarAlertas(ids: readonly number[] | null) {
  const restantes = ids === null ? [] : estado.alertas.filter((alerta) => !ids.includes(alerta.id));
  estado = { ...estado, alertas: restantes, total: contarAlertas(restantes), porOportunidade: contarPorOportunidade(restantes) };
  avisar();
}

/** O AlertasAoVivo registra aqui a busca, para outros componentes pedirem uma atualização. */
export function registrarBuscaDosAlertas(funcao: (() => Promise<void>) | null) {
  buscar = funcao;
}

export function atualizarAlertas(): Promise<void> {
  return buscar ? buscar() : Promise.resolve();
}
