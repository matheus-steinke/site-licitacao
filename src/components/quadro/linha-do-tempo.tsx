"use client";

import { Ban, CalendarClock, ExternalLink, FileText, PencilLine, Trophy, TriangleAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { formatarDataHora } from "@/lib/formato";
import {
  COLUNAS_DO_EVENTO,
  lerEvento,
  montarLinhaDoTempo,
  textoDaConferencia,
  textoDoItem,
  tituloDaLinha,
  type Acompanhamento,
  type EventoDoPncp,
  type LinhaDoTempo,
} from "@/lib/monitoramento/linha-do-tempo";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** O PNCP é conferido a cada 2 horas: a tela busca de novo de tempos em tempos. */
const INTERVALO_MS = 5 * 60_000;
/** Quantas linhas aparecem antes do "Mostrar tudo". */
const PRIMEIRAS = 6;

type Dados = { eventos: EventoDoPncp[]; acompanhamento: Acompanhamento | null; itensDoCatalogo: Set<number> };

const ICONE = { data: CalendarClock, situacao: TriangleAlert, arquivo: FileText, resultado: Trophy, sem_vencedor: Ban, corrigido: PencilLine } as const;

function Selo({ children, tom }: { children: React.ReactNode; tom: "catalogo" | "empresa" | "neutro" }) {
  return (
    <span
      className={cn(
        "rounded-full px-1.5 text-[0.7rem] font-semibold whitespace-nowrap",
        tom === "empresa" ? "bg-emerald-600 text-white" : tom === "catalogo" ? "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100" : "border text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

function Detalhe({ linha }: { linha: LinhaDoTempo }) {
  if (linha.tipo === "resultado") {
    return (
      <details className="mt-1 text-sm" data-testid="itens-do-resultado">
        <summary className="cursor-pointer text-xs font-medium text-muted-foreground underline underline-offset-2">Ver os itens, os vencedores e os valores</summary>
        <ul className="mt-1.5 grid grid-cols-1 gap-1.5">
          {linha.itens.map((item, indice) => (
            <li
              key={`${item.numero}:${indice}`}
              data-testid="item-do-resultado"
              data-catalogo={item.doCatalogo}
              data-empresa={item.daEmpresa}
              className={cn("rounded-md border p-2", item.daEmpresa ? "border-emerald-600/60 bg-emerald-50 dark:bg-emerald-950/30" : item.doCatalogo ? "border-amber-500/60 bg-amber-50 dark:bg-amber-950/20" : "")}
            >
              <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                <span className="font-semibold tabular-nums">Item {item.numero}</span>
                {item.daEmpresa ? <Selo tom="empresa">Sua empresa venceu</Selo> : null}
                {item.doCatalogo ? <Selo tom="catalogo">Do seu catálogo</Selo> : null}
                {item.cancelado ? <Selo tom="neutro">Resultado cancelado</Selo> : null}
              </p>
              {item.descricao ? <p className="mt-0.5 line-clamp-2 text-xs break-words text-muted-foreground">{item.descricao}</p> : null}
              <p className={cn("mt-0.5 text-sm break-words", item.cancelado && "line-through")}>{textoDoItem(item)}</p>
              {item.cancelado && item.motivoDoCancelamento ? <p className="text-xs text-muted-foreground">Motivo: {item.motivoDoCancelamento}</p> : null}
            </li>
          ))}
        </ul>
      </details>
    );
  }
  if (linha.tipo === "sem_vencedor") {
    return (
      <ul className="mt-1 grid grid-cols-1 gap-0.5 text-xs text-muted-foreground">
        {linha.itens.map((item) => (
          <li key={item.numero} className="break-words">
            <span className="font-medium text-foreground tabular-nums">Item {item.numero}</span> · {item.situacao}
            {item.doCatalogo ? " · do seu catálogo" : ""}
            {item.descricao ? ` · ${item.descricao}` : ""}
          </li>
        ))}
      </ul>
    );
  }
  if (linha.tipo === "corrigido") {
    return (
      <p className="mt-0.5 text-xs break-words text-muted-foreground">
        {linha.justificativa ? `Justificativa do órgão: ${linha.justificativa}` : "O órgão não informou a justificativa."}
      </p>
    );
  }
  if (linha.tipo === "arquivo") {
    return (
      <>
        {linha.justificativa ? <p className="mt-0.5 text-xs break-words text-muted-foreground">Justificativa do órgão: {linha.justificativa}</p> : null}
        {linha.url ? (
          <a href={linha.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium underline underline-offset-2">
            Abrir o arquivo no PNCP
            <ExternalLink className="size-3" aria-hidden />
          </a>
        ) : null}
      </>
    );
  }
  return null;
}

/**
 * Linha do tempo do cartão: o que o PNCP registrou sobre a licitação (data, situação, arquivos,
 * resultado dos itens), já resumido. Mostra sempre quando o PNCP foi conferido pela última vez.
 */
export function LinhaDoTempoDoCartao({ oportunidadeId, cnpjDaEmpresa }: { oportunidadeId: string; cnpjDaEmpresa: string | null }) {
  const [supabase] = useState(criarClienteNavegador);
  const [dados, setDados] = useState<Dados | null>(null);
  const [falha, setFalha] = useState(false);
  const [tudo, setTudo] = useState(false);

  useEffect(() => {
    let vale = true;
    const buscar = async () => {
      if (document.visibilityState !== "visible") return;
      const { data: cartao, error: erroDoCartao } = await supabase.from("oportunidades").select("compra_id").eq("id", oportunidadeId).maybeSingle();
      if (!vale) return;
      if (erroDoCartao || !cartao) {
        setFalha(true);
        return;
      }
      const [eventos, acompanhamento, itens] = await Promise.all([
        supabase.from("compra_eventos").select(COLUNAS_DO_EVENTO).eq("compra_id", cartao.compra_id).order("ocorrido_em", { ascending: false }).limit(1000),
        supabase.from("compra_acompanhamento").select("conferido_em, tentado_em, erro, primeira_em").eq("compra_id", cartao.compra_id).maybeSingle(),
        supabase.from("oportunidade_itens").select("nivel, compra_itens(numero_item)").eq("oportunidade_id", oportunidadeId).eq("nivel", "compativel"),
      ]);
      if (!vale) return;
      if (eventos.error || acompanhamento.error) {
        setFalha(true);
        return;
      }
      setFalha(false);
      setDados({
        eventos: eventos.data.flatMap((linha) => {
          const evento = lerEvento(linha);
          return evento ? [evento] : [];
        }),
        acompanhamento: acompanhamento.data
          ? { conferidoEm: acompanhamento.data.conferido_em, tentadoEm: acompanhamento.data.tentado_em, erro: acompanhamento.data.erro, primeiraEm: acompanhamento.data.primeira_em }
          : null,
        // Se a lista de itens falhar, a linha do tempo aparece sem o destaque do catálogo.
        itensDoCatalogo: new Set((itens.data ?? []).flatMap((linha) => (linha.compra_itens ? [linha.compra_itens.numero_item] : []))),
      });
    };
    void buscar();
    const relogio = setInterval(() => void buscar(), INTERVALO_MS);
    return () => {
      vale = false;
      clearInterval(relogio);
    };
  }, [supabase, oportunidadeId]);

  const linhas = useMemo(() => (dados ? montarLinhaDoTempo(dados.eventos, { itensDoCatalogo: dados.itensDoCatalogo, cnpj: cnpjDaEmpresa }) : []), [dados, cnpjDaEmpresa]);

  if (!dados) {
    return falha ? (
      <p className="text-sm text-destructive">Não foi possível buscar a linha do tempo agora. A tela tenta de novo sozinha.</p>
    ) : (
      <p className="text-sm text-muted-foreground" aria-busy="true">
        Buscando a linha do tempo…
      </p>
    );
  }

  const conferencia = textoDaConferencia(dados.acompanhamento, linhas.length, (instante) => formatarDataHora(instante));
  const visiveis = tudo ? linhas : linhas.slice(0, PRIMEIRAS);

  return (
    <div className="grid gap-2" data-testid="linha-do-tempo">
      <p className={cn("text-xs", conferencia.tom === "aviso" ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")} data-testid="conferencia-do-pncp" role="status">
        {conferencia.texto}
        {falha ? " Não foi possível atualizar agora; a tela tenta de novo sozinha." : ""}
      </p>
      {linhas.length > 0 ? (
        <ol className="grid grid-cols-1 gap-2">
          {visiveis.map((linha) => {
            const Icone = ICONE[linha.tipo];
            return (
              <li key={linha.chave} data-testid="linha-do-evento" data-tipo={linha.tipo} data-inicial={linha.inicial} className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2">
                <Icone className={cn("mt-0.5 size-4", linha.tipo === "resultado" && linha.daEmpresa > 0 ? "text-emerald-600" : "text-muted-foreground")} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm leading-snug font-medium break-words">{tituloDaLinha(linha)}</p>
                  <p className="text-xs text-muted-foreground">
                    <time dateTime={linha.quando} className="tabular-nums">
                      {formatarDataHora(linha.quando)}
                    </time>
                    {linha.inicial ? " · já estava no PNCP quando o acompanhamento começou" : ""}
                  </p>
                  <Detalhe linha={linha} />
                </div>
              </li>
            );
          })}
        </ol>
      ) : null}
      {linhas.length > PRIMEIRAS ? (
        <Button type="button" variant="ghost" size="sm" className="justify-self-start" onClick={() => setTudo(!tudo)}>
          {tudo ? "Mostrar menos" : `Mostrar tudo (${linhas.length})`}
        </Button>
      ) : null}
      <p className="text-xs text-muted-foreground">Dados públicos do PNCP, conferidos a cada 2 horas. O site não move o cartão sozinho.</p>
    </div>
  );
}
