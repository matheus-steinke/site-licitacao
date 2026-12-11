"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { definirMonitoramento } from "@/app/(app)/monitoramento/actions";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  agruparPorDia,
  descreverMonitoramento,
  juntarMensagens,
  lerSituacao,
  MODOS,
  paraAEmpresa,
  periodoDoSerpro,
  rotuloDoItem,
  rotuloDoRemetente,
  type ConsumoDoMes,
  type EstadoDoMonitoramento,
  type MensagemNaTela,
  type ModoDeMonitorar,
  type SituacaoDoMonitoramento,
} from "@/lib/monitoramento/chat";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** De quanto em quanto tempo a tela busca o que o robô gravou. */
const INTERVALO_MS = 10_000;
const MENSAGENS_POR_VEZ = 200;
const COLUNAS = "id, origem, enviada_em, texto, categoria, tipo_remetente, item, destinatario, tem_destinatario";

type Linha = {
  id: number;
  origem: string;
  enviada_em: string;
  texto: string;
  categoria: number | null;
  tipo_remetente: number | null;
  item: string | null;
  destinatario: string | null;
  tem_destinatario: boolean;
};

function paraATela(linha: Linha): MensagemNaTela {
  return {
    id: linha.id,
    origem: linha.origem === "diligencia" ? "diligencia" : "sessao",
    enviadaEm: linha.enviada_em,
    texto: linha.texto,
    categoria: linha.categoria,
    tipoRemetente: linha.tipo_remetente,
    item: linha.item,
    destinatario: linha.destinatario,
    temDestinatario: linha.tem_destinatario,
  };
}

const COR_DO_TOM: Record<EstadoDoMonitoramento["tom"], string> = {
  ok: "bg-emerald-500",
  aviso: "bg-amber-500",
  erro: "bg-destructive",
  neutro: "bg-muted-foreground/50",
};

/** A situação muda com o relógio ("há 8 segundos"): este pedaço se redesenha sozinho a cada segundo. */
function Situacao({ situacao, consumo }: { situacao: SituacaoDoMonitoramento; consumo: ConsumoDoMes | null }) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const relogio = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(relogio);
  }, []);
  const estado = descreverMonitoramento(situacao, agora, consumo);
  return (
    <div className="flex min-w-0 items-start gap-2" data-testid="situacao-do-monitoramento" data-estado={estado.tipo}>
      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", COR_DO_TOM[estado.tom])} aria-hidden />
      <div className="min-w-0">
        <p className="text-sm font-medium">{estado.titulo}</p>
        <p className={cn("text-xs break-words", estado.tom === "erro" ? "text-destructive" : "text-muted-foreground")} role="status">
          {estado.detalhe}
        </p>
      </div>
    </div>
  );
}

function Mensagem({ mensagem, daEmpresa }: { mensagem: MensagemNaTela & { hora: string }; daEmpresa: boolean }) {
  const item = rotuloDoItem(mensagem.item);
  return (
    <li
      data-testid="mensagem-do-chat"
      className={cn(
        "rounded-lg border px-2.5 py-2 text-sm",
        daEmpresa ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40" : mensagem.tipoRemetente === 1 ? "bg-muted/50" : "bg-card",
      )}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{rotuloDoRemetente(mensagem.tipoRemetente)}</span>
        <time dateTime={mensagem.enviadaEm} className="tabular-nums">
          {mensagem.hora}
        </time>
        {item ? <span>{item}</span> : null}
        {mensagem.origem === "diligencia" ? <span className="rounded-full bg-secondary px-1.5 text-secondary-foreground">Diligência</span> : null}
        {daEmpresa ? (
          <span className="rounded-full bg-amber-500 px-1.5 font-semibold text-white">Para a sua empresa</span>
        ) : mensagem.temDestinatario ? (
          <span>Dirigida a um participante</span>
        ) : null}
      </div>
      <p className="mt-1 break-words whitespace-pre-wrap">{mensagem.texto}</p>
    </li>
  );
}

/**
 * Chat do pregão de uma licitação aprovada: mostra o que o robô gravou, a hora da última
 * conferência e a chave do cartão (automático, ligado, desligado). Lê direto do banco, com a
 * sessão da pessoa (o RLS só entrega o chat de quem tem a licitação no quadro), a cada 10 segundos
 * enquanto a aba está visível.
 * Use com key={oportunidadeId}, para o estado recomeçar quando a licitação muda.
 */
export function ChatDoPregao({ oportunidadeId, cnpjDaEmpresa, className }: { oportunidadeId: string; cnpjDaEmpresa: string | null; className?: string }) {
  const [supabase] = useState(criarClienteNavegador);
  const [situacao, setSituacao] = useState<SituacaoDoMonitoramento | null>(null);
  const [consumo, setConsumo] = useState<ConsumoDoMes | null>(null);
  const [mensagens, setMensagens] = useState<MensagemNaTela[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [buscandoAntigas, setBuscandoAntigas] = useState(false);

  const maiorId = useRef(0);
  const ocupado = useRef(false);
  const lista = useRef<HTMLDivElement>(null);
  const noFim = useRef(true);

  const atualizar = useCallback(async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      const { data: linha, error } = await supabase.from("monitoramento_situacao").select("*").eq("oportunidade_id", oportunidadeId).maybeSingle();
      if (error) throw new Error(error.message);
      const nova = linha ? lerSituacao(linha) : null;
      setSituacao(nova);
      if (!nova) return;

      // Ativa mas ainda fora do mês: descobre se foi o limite da empresa.
      if (nova.ativo && !nova.noPeriodo) {
        const [usadas, empresa] = await Promise.all([
          supabase
            .from("monitoramento_consumo")
            .select("chave_compra", { count: "exact", head: true })
            .eq("org_id", nova.orgId)
            .eq("periodo", periodoDoSerpro(new Date()).inicio),
          supabase.from("organizacoes").select("limite_monitoramento").eq("id", nova.orgId).maybeSingle(),
        ]);
        if (!usadas.error && !empresa.error && empresa.data) setConsumo({ usadas: usadas.count ?? 0, limite: empresa.data.limite_monitoramento });
      }

      if (nova.chaveCompra) {
        const consulta = supabase.from("chat_mensagens").select(COLUNAS).eq("compra_id", nova.compraId);
        const { data: linhas, error: erroDoChat } =
          maiorId.current === 0
            ? await consulta.order("enviada_em", { ascending: false }).order("id", { ascending: false }).limit(MENSAGENS_POR_VEZ)
            : await consulta.gt("id", maiorId.current).order("id").limit(500);
        if (erroDoChat) throw new Error(erroDoChat.message);
        if (linhas.length > 0) {
          maiorId.current = Math.max(maiorId.current, ...linhas.map((l) => l.id));
          setMensagens((atuais) => juntarMensagens(atuais, linhas.map(paraATela)));
        }
      }
      setFalha(null);
    } catch (erro) {
      console.error("[chat do pregão]", erro);
      setFalha("Não foi possível buscar o chat agora. A tela tenta de novo sozinha.");
    } finally {
      ocupado.current = false;
      setCarregado(true);
    }
  }, [supabase, oportunidadeId]);

  useEffect(() => {
    const seVisivel = () => {
      if (document.visibilityState === "visible") void atualizar();
    };
    seVisivel();
    const relogio = setInterval(seVisivel, INTERVALO_MS);
    document.addEventListener("visibilitychange", seVisivel);
    return () => {
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", seVisivel);
    };
  }, [atualizar]);

  // Mensagem nova desce a lista, a não ser que a pessoa tenha subido para ler as antigas.
  const ultimaId = mensagens.length > 0 ? mensagens[mensagens.length - 1].id : 0;
  useEffect(() => {
    const caixa = lista.current;
    if (caixa && noFim.current) caixa.scrollTop = caixa.scrollHeight;
  }, [ultimaId]);

  async function mudarModo(modo: ModoDeMonitorar) {
    setSalvando(true);
    const resultado = await definirMonitoramento({ id: oportunidadeId, modo });
    setSalvando(false);
    if (!resultado.ok) {
      toast.error(resultado.erro);
      return;
    }
    toast.success(modo === "ligado" ? "Monitoramento ligado neste cartão." : modo === "desligado" ? "Monitoramento desligado neste cartão." : "Monitoramento no automático.");
    void atualizar();
  }

  async function buscarAntigas() {
    if (!situacao || mensagens.length === 0) return;
    setBuscandoAntigas(true);
    noFim.current = false;
    const { data: linhas, error } = await supabase
      .from("chat_mensagens")
      .select(COLUNAS)
      .eq("compra_id", situacao.compraId)
      .lte("enviada_em", mensagens[0].enviadaEm)
      .order("enviada_em", { ascending: false })
      .order("id", { ascending: false })
      .limit(MENSAGENS_POR_VEZ + 50);
    setBuscandoAntigas(false);
    if (error) {
      toast.error("Não foi possível buscar as mensagens anteriores.");
      return;
    }
    setMensagens((atuais) => juntarMensagens(atuais, linhas.map(paraATela)));
  }

  if (!carregado) {
    return (
      <div className={cn("grid gap-2", className)} aria-busy="true" aria-label="Carregando o chat">
        <Skeleton className="h-10" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (!situacao) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        {falha ?? "O chat só é acompanhado nas licitações aprovadas, que estão no Quadro."}
      </p>
    );
  }

  const dias = agruparPorDia(mensagens, new Date());
  const faltam = Math.max(0, situacao.mensagens - mensagens.length);

  return (
    <div className={cn("flex min-h-0 flex-col gap-3", className)} data-testid="chat-do-pregao">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <Situacao situacao={situacao} consumo={consumo} />
        {situacao.chaveCompra ? (
          <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
            Monitorar
            <select
              className="h-8 rounded-lg border border-input bg-background px-2 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
              value={situacao.monitorar}
              disabled={salvando}
              onChange={(evento) => void mudarModo(evento.target.value as ModoDeMonitorar)}
            >
              {MODOS.map((modo) => (
                <option key={modo.valor} value={modo.valor}>
                  {modo.rotulo}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      {falha ? <p className="text-xs text-destructive">{falha}</p> : null}

      {situacao.chaveCompra ? (
        mensagens.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            {situacao.conferidoEm
              ? "Nenhuma mensagem recebida do chat até a última conferência."
              : "As mensagens do chat aparecem aqui depois da primeira conferência."}
          </p>
        ) : (
          <div
            ref={lista}
            onScroll={(evento) => {
              const caixa = evento.currentTarget;
              noFim.current = caixa.scrollHeight - caixa.scrollTop - caixa.clientHeight < 40;
            }}
            className="min-h-0 flex-1 overflow-y-auto rounded-lg border bg-muted/30 p-2"
            tabIndex={0}
            role="log"
            aria-label="Mensagens do chat do pregão"
          >
            {faltam > 0 ? (
              <div className="mb-2 text-center">
                <Button variant="outline" size="sm" disabled={buscandoAntigas} onClick={() => void buscarAntigas()}>
                  {buscandoAntigas ? "Buscando…" : `Ver mensagens anteriores (${faltam})`}
                </Button>
              </div>
            ) : null}
            {dias.map((dia) => (
              <section key={dia.dia} aria-label={dia.rotulo}>
                <h4 className="sticky top-0 z-10 mx-auto my-1.5 w-fit rounded-full border bg-background px-2.5 py-0.5 text-xs text-muted-foreground">{dia.rotulo}</h4>
                <ol className="grid gap-1.5">
                  {dia.mensagens.map((mensagem) => (
                    <Mensagem key={mensagem.id} mensagem={mensagem} daEmpresa={paraAEmpresa(mensagem, cnpjDaEmpresa)} />
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
