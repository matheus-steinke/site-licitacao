"use client";

import { AlarmClock, Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { moverCartao, atualizarCartao } from "@/app/(app)/quadro/actions";
import { SeloDeAlertas } from "@/components/monitoramento/sino-dos-alertas";
import { PainelDoCartao } from "@/components/quadro/painel-do-cartao";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  contarVencidas,
  destinoNaColuna,
  diaDe,
  distribuir,
  filtrar,
  primeiroNome,
  SEM_FILTROS,
  textoDaDisputa,
  textoDoPrazo,
  type CartaoDoQuadro,
  type EtapaDoQuadro,
  type Filtros,
  type PessoaDaEmpresa,
  type StatusDoQuadro,
} from "@/lib/quadro/cartoes";
import { cn } from "@/lib/utils";

const semCentavos = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const CAMPO =
  "h-9 rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

type Mudanca = { id: string; campos: Partial<CartaoDoQuadro> };
export type CamposEditaveis = Partial<
  Pick<CartaoDoQuadro, "proximaAcao" | "prazoAcao" | "responsavelId" | "valorGanho" | "ataAssinatura" | "ataRenovacao" | "ataVigencia" | "observacoes">
>;

function Cartao({
  cartao,
  agora,
  hoje,
  salvando,
  aoAbrir,
  aoArrastar,
  aoSoltar,
}: {
  cartao: CartaoDoQuadro;
  agora: Date;
  hoje: string;
  salvando: boolean;
  aoAbrir: () => void;
  aoArrastar: () => void;
  aoSoltar: () => void;
}) {
  const disputa = textoDaDisputa(cartao.dataDisputa, agora);
  const prazo = textoDoPrazo(cartao.prazoAcao, hoje);
  const responsavel = primeiroNome(cartao.responsavelNome);
  return (
    <article
      data-testid="cartao"
      data-cartao={cartao.id}
      draggable={!salvando}
      role="button"
      tabIndex={0}
      aria-label={`${cartao.orgao}, ${cartao.statusNome}`}
      aria-busy={salvando}
      onClick={aoAbrir}
      onKeyDown={(evento) => {
        if (evento.key === "Enter" || evento.key === " ") {
          evento.preventDefault();
          aoAbrir();
        }
      }}
      onDragStart={(evento) => {
        evento.dataTransfer.effectAllowed = "move";
        evento.dataTransfer.setData("text/plain", cartao.id);
        aoArrastar();
      }}
      onDragEnd={aoSoltar}
      className={cn(
        "min-w-0 cursor-grab rounded-lg border border-l-4 bg-card p-2.5 text-left shadow-xs outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50",
        prazo?.estado === "vencido" && "border-l-destructive",
        prazo?.estado === "hoje" && "border-l-amber-500",
        salvando && "cursor-progress opacity-60",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-xs text-muted-foreground tabular-nums">
        <span className="font-medium">{cartao.codigo}</span>
        <span className={cn(disputa.perto && "font-semibold text-amber-700 dark:text-amber-400")}>{disputa.texto}</span>
      </div>
      <h3 className="mt-1 text-sm leading-snug font-semibold break-words">{cartao.orgao}</h3>
      <p className="mt-1.5 inline-block rounded-full bg-secondary px-2 py-px text-xs text-secondary-foreground">
        {salvando ? `Salvando: ${cartao.statusNome}` : cartao.statusNome}
      </p>
      <SeloDeAlertas oportunidadeId={cartao.id} className="mt-1.5 ml-1" />
      {cartao.proximaAcao ? (
        <p className="mt-1.5 truncate text-[0.8rem] text-muted-foreground" title={cartao.proximaAcao}>
          {cartao.proximaAcao}
        </p>
      ) : null}
      {prazo || responsavel || cartao.valorGanho ? (
        <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-xs text-muted-foreground">
          {prazo ? (
            <span
              className={cn(
                prazo.estado === "vencido" && "font-semibold text-destructive",
                prazo.estado === "hoje" && "font-semibold text-amber-700 dark:text-amber-400",
              )}
            >
              {prazo.texto}
            </span>
          ) : null}
          {responsavel ? <span>{responsavel}</span> : null}
          {cartao.valorGanho ? <span className="ml-auto text-foreground tabular-nums">{semCentavos.format(cartao.valorGanho)}</span> : null}
        </div>
      ) : null}
    </article>
  );
}

/**
 * O quadro das licitações aprovadas: uma coluna por etapa, cartões arrastáveis, filtros e o
 * painel do cartão. Toda mudança é gravada na hora; a tela mostra o resultado antes de o
 * servidor confirmar e volta atrás se ele recusar.
 */
export function Quadro({
  etapas,
  cartoes: doServidor,
  pessoas,
  cnpjDaEmpresa,
}: {
  etapas: EtapaDoQuadro[];
  cartoes: CartaoDoQuadro[];
  pessoas: PessoaDaEmpresa[];
  cnpjDaEmpresa: string | null;
}) {
  const router = useRouter();
  const [cartoes, aplicar] = useOptimistic(doServidor, (estado, mudanca: Mudanca) =>
    estado.map((cartao) => (cartao.id === mudanca.id ? { ...cartao, ...mudanca.campos } : cartao)),
  );
  const [, iniciar] = useTransition();
  const [salvando, setSalvando] = useState<ReadonlySet<string>>(new Set());
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  // O sino leva para /quadro?cartao=...: o cartão pedido abre (também com o Quadro já aberto).
  const pedido = useSearchParams().get("cartao");
  const [doEndereco, setDoEndereco] = useState<string | null>(null);
  if (pedido !== doEndereco) {
    setDoEndereco(pedido);
    if (pedido && cartoes.some((cartao) => cartao.id === pedido)) setAberto(pedido);
  }
  const [escolha, setEscolha] = useState<{ cartaoId: string; etapaId: string } | null>(null);
  const [agora, setAgora] = useState(() => new Date());
  const hoje = diaDe(agora);

  // Para o "Desfazer" e para o arrasto lerem o estado mais recente sem recriar funções.
  const atuais = useRef(cartoes);
  const ocupado = useRef(false);
  useEffect(() => {
    atuais.current = cartoes;
    ocupado.current = salvando.size > 0 || arrastando !== null;
  });

  // Outra pessoa da empresa pode ter mexido: busca de novo a cada minuto e ao voltar à aba.
  useEffect(() => {
    const atualizar = () => {
      if (document.visibilityState !== "visible" || ocupado.current) return;
      setAgora(new Date());
      router.refresh();
    };
    const relogio = setInterval(atualizar, 60_000);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [router]);

  const statusPorId = useMemo(() => {
    const mapa = new Map<string, StatusDoQuadro & { etapaId: string }>();
    for (const etapa of etapas) for (const status of etapa.status) mapa.set(status.id, { ...status, etapaId: etapa.id });
    return mapa;
  }, [etapas]);

  const visiveis = useMemo(() => filtrar(cartoes, filtros, hoje), [cartoes, filtros, hoje]);
  const colunas = useMemo(() => distribuir(etapas, visiveis, agora), [etapas, visiveis, agora]);
  const vencidas = useMemo(() => contarVencidas(cartoes, hoje), [cartoes, hoje]);
  const comFiltro = filtros.busca.trim() !== "" || filtros.responsavelId !== "" || filtros.soVencidas;
  const cartaoAberto = aberto ? (cartoes.find((cartao) => cartao.id === aberto) ?? null) : null;

  const marcar = (id: string, ativo: boolean) =>
    setSalvando((antes) => {
      const depois = new Set(antes);
      if (ativo) depois.add(id);
      else depois.delete(id);
      return depois;
    });

  function mover(cartaoId: string, statusId: string, restaurar?: { proximaAcao: string | null; prazoAcao: string | null }) {
    const cartao = atuais.current.find((c) => c.id === cartaoId);
    const destino = statusPorId.get(statusId);
    if (!cartao || !destino || cartao.statusId === statusId || salvando.has(cartaoId)) return;
    const antes = { statusId: cartao.statusId, proximaAcao: cartao.proximaAcao, prazoAcao: cartao.prazoAcao };
    marcar(cartaoId, true);
    iniciar(async () => {
      // Ao trocar de status o banco aplica a ação padrão e recalcula o prazo. Enquanto a
      // resposta não chega, a tela já mostra a ação nova e deixa o prazo em branco.
      aplicar({
        id: cartaoId,
        campos: {
          statusId,
          statusNome: destino.nome,
          etapaId: destino.etapaId,
          resultado: destino.resultado,
          ...(restaurar ?? { proximaAcao: destino.acaoPadrao, prazoAcao: null }),
        },
      });
      const resultado = await moverCartao({ id: cartaoId, statusId, restaurar });
      marcar(cartaoId, false);
      if (!resultado.ok) {
        toast.error(resultado.erro);
        return;
      }
      toast.success(
        `${cartao.orgao}: agora em “${destino.nome}”.`,
        restaurar
          ? undefined
          : { action: { label: "Desfazer", onClick: () => mover(cartaoId, antes.statusId, { proximaAcao: antes.proximaAcao, prazoAcao: antes.prazoAcao }) } },
      );
    });
  }

  function editar(cartaoId: string, campos: CamposEditaveis, mensagem: string) {
    if (salvando.has(cartaoId)) return;
    const pessoa = campos.responsavelId === undefined ? undefined : (pessoas.find((p) => p.id === campos.responsavelId)?.nome ?? null);
    marcar(cartaoId, true);
    iniciar(async () => {
      aplicar({ id: cartaoId, campos: pessoa === undefined ? campos : { ...campos, responsavelNome: pessoa } });
      const resultado = await atualizarCartao({ id: cartaoId, campos });
      marcar(cartaoId, false);
      if (resultado.ok) toast.success(mensagem);
      else toast.error(resultado.erro);
    });
  }

  function soltar(etapa: EtapaDoQuadro) {
    const id = arrastando;
    setArrastando(null);
    setSobre(null);
    const cartao = id ? atuais.current.find((c) => c.id === id) : null;
    if (!cartao) return;
    const destino = destinoNaColuna(cartao, etapa);
    if (destino.tipo === "mover") mover(cartao.id, destino.statusId);
    else if (destino.tipo === "escolher") setEscolha({ cartaoId: cartao.id, etapaId: etapa.id });
    else if (etapa.status.length === 0) toast.error(`A coluna “${etapa.nome}” ainda não tem nenhum status.`);
  }

  const etapaDaEscolha = escolha ? etapas.find((etapa) => etapa.id === escolha.etapaId) : null;
  const cartaoDaEscolha = escolha ? cartoes.find((cartao) => cartao.id === escolha.cartaoId) : null;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="filtros-do-quadro">
        <div className="relative min-w-40 flex-1 sm:max-w-64">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={filtros.busca}
            onChange={(evento) => setFiltros({ ...filtros, busca: evento.target.value })}
            placeholder="Buscar órgão ou número"
            aria-label="Buscar órgão ou número"
            className="h-9 pl-8"
          />
        </div>
        <select
          value={filtros.responsavelId}
          onChange={(evento) => setFiltros({ ...filtros, responsavelId: evento.target.value })}
          aria-label="Filtrar por responsável"
          className={cn(CAMPO, "max-w-full")}
        >
          <option value="">Todos os responsáveis</option>
          {pessoas.map((pessoa) => (
            <option key={pessoa.id} value={pessoa.id}>
              {pessoa.nome}
            </option>
          ))}
        </select>
        <Button
          type="button"
          variant={filtros.soVencidas ? "default" : "outline"}
          size="lg"
          aria-pressed={filtros.soVencidas}
          onClick={() => setFiltros({ ...filtros, soVencidas: !filtros.soVencidas })}
        >
          <AlarmClock aria-hidden />
          Ações vencidas ou de hoje ({vencidas})
        </Button>
        <span className="ml-auto text-sm text-muted-foreground" aria-live="polite" data-testid="total-do-quadro">
          {comFiltro ? `${visiveis.length} de ${cartoes.length}` : cartoes.length} {cartoes.length === 1 ? "licitação" : "licitações"}
        </span>
      </div>

      {cartoes.length === 0 ? (
        <p className="mb-3 rounded-xl border border-dashed p-4 text-sm text-muted-foreground" data-testid="quadro-vazio">
          O quadro mostra as licitações que a sua empresa aprovou. Aprove uma oportunidade e ela aparece na primeira coluna.
        </p>
      ) : null}

      <div
        className="-mx-4 flex h-[calc(100dvh-17rem)] min-h-96 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 md:mx-0 md:h-[calc(100dvh-12rem)] md:snap-none md:px-0"
        aria-label="Quadro de licitações"
        data-testid="quadro"
      >
        {etapas.map((etapa) => {
          const lista = colunas.get(etapa.id) ?? [];
          const ganho = lista.reduce((soma, cartao) => soma + (cartao.valorGanho ?? 0), 0);
          const resumo = ganho > 0 ? `${semCentavos.format(ganho)} ganhos` : etapa.status.map((status) => status.nome).join(", ") || "Nenhum status nesta coluna";
          return (
            <section
              key={etapa.id}
              aria-label={etapa.nome}
              data-testid="coluna"
              data-coluna={etapa.nome}
              onDragOver={(evento) => {
                if (!arrastando) return;
                evento.preventDefault();
                evento.dataTransfer.dropEffect = "move";
                if (sobre !== etapa.id) setSobre(etapa.id);
              }}
              onDragLeave={(evento) => {
                if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setSobre((atual) => (atual === etapa.id ? null : atual));
              }}
              onDrop={(evento) => {
                evento.preventDefault();
                soltar(etapa);
              }}
              className={cn(
                "flex min-h-0 w-[86%] max-w-80 shrink-0 snap-start flex-col rounded-xl border-2 border-transparent bg-muted transition-colors md:w-68",
                sobre === etapa.id && "border-dashed border-primary bg-accent",
              )}
            >
              <header className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-2 px-3 pt-2.5 pb-2">
                <h2 className="text-[0.95rem] leading-tight font-semibold break-words">{etapa.nome}</h2>
                <span className="text-[0.95rem] font-semibold text-muted-foreground tabular-nums" data-testid="contador-da-coluna">
                  {lista.length}
                </span>
                <span className="col-span-2 truncate text-xs text-muted-foreground" title={resumo}>
                  {resumo}
                </span>
              </header>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2.5">
                {lista.length === 0 ? (
                  <p className="px-1.5 py-2 text-[0.8rem] text-muted-foreground">
                    {comFiltro ? "Nenhuma licitação com este filtro." : "Arraste uma licitação para cá."}
                  </p>
                ) : null}
                {lista.map((cartao) => (
                  <Cartao
                    key={cartao.id}
                    cartao={cartao}
                    agora={agora}
                    hoje={hoje}
                    salvando={salvando.has(cartao.id)}
                    aoAbrir={() => setAberto(cartao.id)}
                    aoArrastar={() => setArrastando(cartao.id)}
                    aoSoltar={() => {
                      setArrastando(null);
                      setSobre(null);
                    }}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <Dialog open={escolha !== null} onOpenChange={(estaAberto) => (estaAberto ? null : setEscolha(null))}>
        <DialogContent data-testid="escolha-de-status">
          <DialogHeader>
            <DialogTitle>Mover para “{etapaDaEscolha?.nome}”</DialogTitle>
            <DialogDescription>Escolha o status de {cartaoDaEscolha?.orgao ?? "esta licitação"} nesta coluna.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {(etapaDaEscolha?.status ?? []).map((status) => (
              <Button
                key={status.id}
                type="button"
                variant="outline"
                size="lg"
                className="h-auto justify-start py-2 text-left whitespace-normal"
                onClick={() => {
                  if (escolha) mover(escolha.cartaoId, status.id);
                  setEscolha(null);
                }}
              >
                {status.nome}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <PainelDoCartao
        cartao={cartaoAberto}
        etapas={etapas}
        pessoas={pessoas}
        cnpjDaEmpresa={cnpjDaEmpresa}
        hoje={hoje}
        salvando={cartaoAberto ? salvando.has(cartaoAberto.id) : false}
        aoFechar={() => {
          setAberto(null);
          // Tira o ?cartao= do endereço, para o mesmo alerta poder abrir o cartão de novo.
          if (pedido) window.history.replaceState(null, "", "/quadro");
        }}
        aoMover={(statusId) => (cartaoAberto ? mover(cartaoAberto.id, statusId) : undefined)}
        aoEditar={(campos, mensagem) => (cartaoAberto ? editar(cartaoAberto.id, campos, mensagem) : undefined)}
      />
    </>
  );
}
