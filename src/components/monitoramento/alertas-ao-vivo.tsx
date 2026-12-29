"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { COLUNAS_DO_ALERTA, lerAlerta, lerPreferencia, oQueAvisar, textoDoAviso, tituloDaAba, type AlertaNaTela } from "@/lib/monitoramento/alertas-tela";
import {
  atualizarAlertas,
  estadoDosAlertas,
  receberAlertas,
  registrarBuscaDosAlertas,
  registrarFalhaDosAlertas,
  tirarAlertas,
} from "@/lib/monitoramento/central-de-alertas";
import { liberarSom, tocarSom } from "@/lib/monitoramento/som-do-alerta";
import { criarClienteNavegador } from "@/lib/supabase/client";

/** De quanto em quanto tempo o site busca os alertas que o robô gravou. */
const INTERVALO_MS = 10_000;
/** O sino mostra os 100 alertas abertos mais novos. */
const MAXIMO = 100;

/** O maior alerta já anunciado neste navegador (cada alerta toca uma vez só). */
export const CHAVE_DO_ULTIMO_AVISADO = "licita:alertas:ultimo-avisado";
/** O que avisa com som e notificação: "tudo", "urgentes" ou "nada". */
export const CHAVE_DA_PREFERENCIA = "licita:alertas:aviso";

// Se o navegador não deixa guardar nada, o que já tocou fica só na memória.
let avisadoNaMemoria = 0;

function ultimoAvisado(): number {
  try {
    const guardado = Number(window.localStorage.getItem(CHAVE_DO_ULTIMO_AVISADO));
    return Math.max(avisadoNaMemoria, Number.isSafeInteger(guardado) && guardado > 0 ? guardado : 0);
  } catch {
    return avisadoNaMemoria;
  }
}

function guardarUltimoAvisado(id: number) {
  avisadoNaMemoria = Math.max(avisadoNaMemoria, id);
  try {
    window.localStorage.setItem(CHAVE_DO_ULTIMO_AVISADO, String(avisadoNaMemoria));
  } catch {
    // Sem armazenamento: vale a memória desta aba.
  }
}

function preferenciaGuardada() {
  try {
    return lerPreferencia(window.localStorage.getItem(CHAVE_DA_PREFERENCIA));
  } catch {
    return lerPreferencia(null);
  }
}

type Cliente = ReturnType<typeof criarClienteNavegador>;

/** Marca alertas como vistos (vale para a empresa toda) e tira do sino na hora. */
export async function marcarAlertasComoVistos(supabase: Cliente, ids: number[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const { error } = await supabase.rpc("alertas_marcar_vistos", { p_ids: ids });
  if (error) {
    console.error("[alertas] marcar como visto:", error.message);
    return false;
  }
  tirarAlertas(ids);
  void atualizarAlertas();
  return true;
}

/**
 * O motor dos alertas, uma vez por página (fica no layout da área logada): busca os alertas
 * abertos da empresa a cada 10 segundos, abastece a central (sino, selos e chat leem de lá) e,
 * quando chega um alerta novo, toca o som, mostra o aviso na tela e a notificação do navegador.
 * Busca também com a aba em segundo plano, para o som tocar com o site minimizado (o navegador
 * pode espaçar essas buscas para até 1 minuto).
 */
export function AlertasAoVivo() {
  const [supabase] = useState(criarClienteNavegador);
  const router = useRouter();

  useEffect(() => {
    let vivo = true;
    let ocupado = false;

    const anunciar = (alertas: AlertaNaTela[], agora: Date) => {
      const antes = ultimoAvisado();
      const aviso = oQueAvisar(alertas, antes, preferenciaGuardada(), agora);
      if (aviso.ultimo > antes) guardarUltimoAvisado(aviso.ultimo);
      if (aviso.novos.length === 0 || !aviso.som) return;

      tocarSom(aviso.som);
      const texto = textoDoAviso(aviso.novos, agora);
      const destino = texto.destino.href;
      const urgente = aviso.som === "urgente";
      (urgente ? toast.error : toast.warning)(texto.titulo, {
        description: texto.corpo,
        duration: urgente ? 60_000 : 15_000,
        // A pessoa fecha o aviso assim que ler; o alerta continua no sino.
        closeButton: true,
        action: { label: texto.destino.rotulo, onClick: () => router.push(destino) },
      });
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        try {
          const notificacao = new Notification(texto.titulo, { body: texto.corpo, tag: `licita-alerta-${aviso.ultimo}`, requireInteraction: urgente });
          notificacao.onclick = () => {
            window.focus();
            router.push(destino);
            notificacao.close();
          };
        } catch {
          // Alguns navegadores (celular) só aceitam notificação por service worker: fica o som e o aviso na tela.
        }
      }
    };

    const buscar = async () => {
      if (ocupado) return;
      ocupado = true;
      try {
        const { data, error } = await supabase.from("chat_alertas_lista").select(COLUNAS_DO_ALERTA).is("visto_em", null).order("id", { ascending: false }).limit(MAXIMO);
        if (!vivo) return;
        if (error) {
          registrarFalhaDosAlertas();
          return;
        }
        const alertas = data.flatMap((linha) => {
          const alerta = lerAlerta(linha);
          return alerta ? [alerta] : [];
        });
        const agora = new Date();
        receberAlertas(alertas, agora);
        anunciar(alertas, agora);
      } catch {
        if (vivo) registrarFalhaDosAlertas();
      } finally {
        ocupado = false;
        // O Next troca o título a cada página: o contador volta para a frente na busca seguinte.
        if (vivo) document.title = tituloDaAba(document.title, estadoDosAlertas().total.urgentes);
      }
    };

    registrarBuscaDosAlertas(buscar);
    void buscar();
    const relogio = setInterval(() => void buscar(), INTERVALO_MS);
    const aoVoltar = () => {
      if (document.visibilityState === "visible") void buscar();
    };
    const aoGesto = () => {
      liberarSom();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("online", aoVoltar);
    window.addEventListener("pointerdown", aoGesto);
    window.addEventListener("keydown", aoGesto);
    return () => {
      vivo = false;
      registrarBuscaDosAlertas(null);
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("online", aoVoltar);
      window.removeEventListener("pointerdown", aoGesto);
      window.removeEventListener("keydown", aoGesto);
      document.title = tituloDaAba(document.title, 0);
    };
  }, [supabase, router]);

  return null;
}
