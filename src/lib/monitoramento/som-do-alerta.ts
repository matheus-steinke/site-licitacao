// Som do sino, gerado no próprio navegador (sem arquivo de áudio).
// O navegador só deixa tocar depois que a pessoa interage com a página (clique ou tecla):
// `liberarSom` é chamado no primeiro gesto e, a partir daí, o som funciona mesmo com a aba em
// segundo plano.

import type { NivelDoAlerta } from "./alertas";

type Bipe = { em: number; duracao: number; frequencia: number };

// Urgente: três bipes agudos, repetidos. Importante: dois tons curtos e mais graves.
const SONS: Record<NivelDoAlerta, { volume: number; bipes: Bipe[] }> = {
  urgente: {
    volume: 0.28,
    bipes: [
      { em: 0, duracao: 0.16, frequencia: 988 },
      { em: 0.22, duracao: 0.16, frequencia: 988 },
      { em: 0.44, duracao: 0.26, frequencia: 1319 },
      { em: 0.95, duracao: 0.16, frequencia: 988 },
      { em: 1.17, duracao: 0.16, frequencia: 988 },
      { em: 1.39, duracao: 0.26, frequencia: 1319 },
    ],
  },
  importante: {
    volume: 0.16,
    bipes: [
      { em: 0, duracao: 0.14, frequencia: 660 },
      { em: 0.18, duracao: 0.2, frequencia: 880 },
    ],
  },
};

let contexto: AudioContext | null = null;

function criarContexto(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Classe = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Classe) return null;
  try {
    return new Classe();
  } catch {
    return null;
  }
}

/** Chame num gesto da pessoa (clique ou tecla). Devolve se o som ficou liberado. */
export function liberarSom(): boolean {
  contexto ??= criarContexto();
  if (!contexto) return false;
  if (contexto.state === "suspended") void contexto.resume().catch(() => undefined);
  return contexto.state !== "closed";
}

/** O som pode tocar agora? */
export function somLiberado(): boolean {
  return contexto !== null && contexto.state === "running";
}

/** Toca o som do nível. Devolve false se o navegador ainda não liberou o áudio. */
export function tocarSom(nivel: NivelDoAlerta): boolean {
  if (!contexto || contexto.state !== "running") return false;
  const som = SONS[nivel];
  const inicio = contexto.currentTime + 0.02;
  for (const bipe of som.bipes) {
    const oscilador = contexto.createOscillator();
    const ganho = contexto.createGain();
    oscilador.type = "sine";
    oscilador.frequency.value = bipe.frequencia;
    // Sobe e desce rápido, para não estalar.
    ganho.gain.setValueAtTime(0, inicio + bipe.em);
    ganho.gain.linearRampToValueAtTime(som.volume, inicio + bipe.em + 0.015);
    ganho.gain.setValueAtTime(som.volume, inicio + bipe.em + bipe.duracao - 0.03);
    ganho.gain.linearRampToValueAtTime(0, inicio + bipe.em + bipe.duracao);
    oscilador.connect(ganho).connect(contexto.destination);
    oscilador.start(inicio + bipe.em);
    oscilador.stop(inicio + bipe.em + bipe.duracao + 0.02);
  }
  return true;
}
