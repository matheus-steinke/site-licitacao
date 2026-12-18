"use client";

import { ArrowLeft, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { ChatDoPregao } from "@/components/monitoramento/chat-do-pregao";
import { SeloDeAlertas } from "@/components/monitoramento/sino-dos-alertas";
import { buttonVariants } from "@/components/ui/button";
import type { LicitacaoMonitorada } from "@/lib/dados/monitoramento";
import {
  descreverMonitoramento,
  grupoDaLicitacao,
  horaDaConferencia,
  lerSituacao,
  ordenarPorAtividade,
  periodoDoSerpro,
  textoDoPeriodo,
  type ConsumoDoMes,
  type GrupoDoMonitoramento,
  type SituacaoDoMonitoramento,
} from "@/lib/monitoramento/chat";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** De quanto em quanto tempo a lista busca a situação de novo. */
const INTERVALO_MS = 20_000;

const GRUPOS: { grupo: GrupoDoMonitoramento; titulo: string }[] = [
  { grupo: "agora", titulo: "Sendo acompanhadas" },
  { grupo: "aguardando", titulo: "Começam no dia da disputa" },
  { grupo: "guardado", titulo: "Paradas, com chat guardado" },
];

const COR_DO_TOM = { ok: "bg-emerald-500", aviso: "bg-amber-500", erro: "bg-destructive", neutro: "bg-muted-foreground/50" } as const;

function Item({ licitacao, agora, consumo, ativa, aoAbrir }: { licitacao: LicitacaoMonitorada; agora: Date; consumo: ConsumoDoMes; ativa: boolean; aoAbrir: () => void }) {
  const s = licitacao.situacao;
  const estado = descreverMonitoramento(s, agora, consumo);
  return (
    <li>
      <button
        type="button"
        onClick={aoAbrir}
        aria-current={ativa ? "true" : undefined}
        data-testid="licitacao-monitorada"
        className={cn(
          "w-full rounded-lg border bg-card p-2.5 text-left outline-none hover:border-primary focus-visible:ring-3 focus-visible:ring-ring/50",
          ativa && "border-primary ring-1 ring-primary",
        )}
      >
        <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium">
            {licitacao.codigo} · {licitacao.uf}
          </span>
          {s.mensagens > 0 ? <span>{s.mensagens === 1 ? "1 mensagem" : `${s.mensagens} mensagens`}</span> : null}
        </div>
        <p className="mt-1 text-sm leading-snug font-semibold break-words">{licitacao.orgao}</p>
        <SeloDeAlertas oportunidadeId={licitacao.id} className="mt-1.5" />
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className={cn("size-2 shrink-0 rounded-full", COR_DO_TOM[estado.tom])} aria-hidden />
          <span className="min-w-0 truncate">
            {estado.titulo}
            {estado.tipo === "acompanhando" && s.conferidoEm ? ` · conferida às ${horaDaConferencia(s.conferidoEm, agora)}` : ""}
          </span>
        </p>
        {s.ultimaMensagemEm ? <p className="mt-0.5 text-xs text-muted-foreground">Última mensagem: {horaDaConferencia(s.ultimaMensagemEm, agora)}</p> : null}
      </button>
    </li>
  );
}

/**
 * O chat ocupa a tela do ponto em que começa até embaixo: a altura é medida, porque o que fica
 * acima dele muda de tamanho (nome do órgão em duas linhas, tela estreita). "licitacao" é a que
 * está aberta: trocando, mede de novo.
 */
function useAlturaAteOFimDaTela(licitacao: string | null) {
  const caixa = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const medir = () => {
      const el = caixa.current;
      if (!el) return;
      // Posição na página, não na janela: rolar a página não muda a altura.
      const topo = el.getBoundingClientRect().top + window.scrollY;
      // 46 px: a borda e o respiro do quadro do chat, mais a margem de baixo da página. Em tela
      // baixa (celular), o chat fica com pelo menos 60% da altura e a página rola um pouco.
      el.style.height = `${Math.round(Math.max(window.innerHeight * 0.6, window.innerHeight - topo - 46))}px`;
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [licitacao]);
  return caixa;
}

/**
 * Tela Monitoramento: a lista das licitações acompanhadas e o chat da escolhida. O título da
 * página ("cabecalho") fica em cima da lista, na coluna da esquerda, para o chat começar no alto
 * da tela e sobrar altura para as mensagens.
 */
export function PainelDoMonitoramento({
  cabecalho,
  licitacoes,
  consumo,
  orgId,
  cnpjDaEmpresa,
  inicial,
}: {
  cabecalho: React.ReactNode;
  licitacoes: LicitacaoMonitorada[];
  consumo: ConsumoDoMes;
  orgId: string;
  cnpjDaEmpresa: string | null;
  /** Licitação que já abre escolhida (vinda do endereço). */
  inicial: string | null;
}) {
  const [supabase] = useState(criarClienteNavegador);
  const [agora, setAgora] = useState(() => new Date());
  const [recentes, setRecentes] = useState<ReadonlyMap<string, SituacaoDoMonitoramento>>(new Map());
  const [escolhida, setEscolhida] = useState<string | null>(inicial);
  // O endereço acompanha a licitação aberta. Quando ele muda com a tela aberta (o sino e o aviso
  // levam para ?id=...), a licitação pedida abre.
  const endereco = useSearchParams();
  const pedido = endereco.get("id");
  // O chat em tela cheia também fica no endereço: o "voltar" do celular fecha a tela cheia.
  const telaCheia = endereco.get("tela") === "cheia";
  /** A tela cheia foi aberta pelo botão (há uma entrada no histórico para voltar)? */
  const abriuAqui = useRef(false);
  const [doEndereco, setDoEndereco] = useState(pedido);
  if (pedido !== doEndereco) {
    setDoEndereco(pedido);
    if (pedido && licitacoes.some((licitacao) => licitacao.id === pedido)) setEscolhida(pedido);
  }

  function escolher(id: string | null) {
    setEscolhida(id);
    window.history.replaceState(null, "", id ? `/monitoramento?id=${id}` : "/monitoramento");
  }

  function abrirTelaCheia(id: string) {
    abriuAqui.current = true;
    window.history.pushState(null, "", `/monitoramento?id=${id}&tela=cheia`);
  }

  function fecharTelaCheia(id: string) {
    if (abriuAqui.current) {
      abriuAqui.current = false;
      window.history.back();
    } else window.history.replaceState(null, "", `/monitoramento?id=${id}`);
  }

  // A situação muda sem a pessoa mexer (o robô confere a cada 15 segundos): busca de novo de tempos em tempos.
  useEffect(() => {
    let ocupado = false;
    const atualizar = async () => {
      if (document.visibilityState !== "visible" || ocupado) return;
      ocupado = true;
      const { data, error } = await supabase.from("monitoramento_situacao").select("*").eq("org_id", orgId).limit(3000);
      ocupado = false;
      if (error) return;
      const mapa = new Map<string, SituacaoDoMonitoramento>();
      for (const linha of data) {
        const situacao = lerSituacao(linha);
        if (situacao) mapa.set(situacao.oportunidadeId, situacao);
      }
      setRecentes(mapa);
      setAgora(new Date());
    };
    const relogio = setInterval(() => void atualizar(), INTERVALO_MS);
    const aoVoltar = () => void atualizar();
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [supabase, orgId]);

  const atuais = licitacoes.map((licitacao) => ({ ...licitacao, situacao: recentes.get(licitacao.id) ?? licitacao.situacao }));
  const porGrupo = GRUPOS.map(({ grupo, titulo }) => ({
    grupo,
    titulo,
    itens: ordenarPorAtividade(atuais.filter((licitacao) => grupoDaLicitacao(licitacao.situacao, agora) === grupo)),
  })).filter((g) => g.itens.length > 0);
  const naLista = porGrupo.reduce((soma, g) => soma + g.itens.length, 0);
  const outrosPortais = atuais.filter((licitacao) => !licitacao.situacao.chaveCompra).length;
  const paradas = atuais.length - naLista - outrosPortais;
  const aberta = atuais.find((licitacao) => licitacao.id === escolhida) ?? null;
  const caixaDoChat = useAlturaAteOFimDaTela(aberta?.id ?? null);

  // Fica em cima da lista de licitações, e não em cima de tudo, para o chat começar mais alto.
  const consumoDoMes = (
    <p className="text-sm text-muted-foreground" data-testid="consumo-do-monitoramento">
      <span className="font-medium text-foreground tabular-nums">
        {consumo.usadas} de {consumo.limite}
      </span>{" "}
      licitações monitoradas neste mês de apuração ({textoDoPeriodo(periodoDoSerpro(agora))}).
    </p>
  );

  return (
    <>
      {naLista === 0 ? (
        <>
          {cabecalho}
          <div className="mb-4">{consumoDoMes}</div>
        </>
      ) : null}

      {naLista === 0 ? (
        <div className="rounded-xl border border-dashed p-6 text-sm">
          <p className="font-medium">Nenhuma licitação sendo acompanhada.</p>
          <p className="mt-1 text-muted-foreground">
            Quando você aprova uma licitação do Compras.gov.br, ela entra no Quadro e o chat do pregão passa a ser conferido a partir do dia da disputa. As
            mensagens aparecem aqui e no cartão do Quadro.
          </p>
        </div>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]">
          <div className={cn("grid gap-4", aberta && "hidden lg:grid")}>
            <div className="-mb-2 *:mb-0">{cabecalho}</div>
            {consumoDoMes}
            <nav aria-label="Licitações monitoradas" className="grid gap-4">
              {porGrupo.map(({ grupo, titulo, itens }) => (
                <section key={grupo} aria-label={titulo}>
                  <h2 className="mb-1.5 text-xs font-medium text-muted-foreground">
                    {titulo} ({itens.length})
                  </h2>
                  <ul className="grid gap-1.5">
                    {itens.map((licitacao) => (
                      <Item
                        key={licitacao.id}
                        licitacao={licitacao}
                        agora={agora}
                        consumo={consumo}
                        ativa={licitacao.id === escolhida}
                        aoAbrir={() => escolher(licitacao.id)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          </div>

          {aberta ? (
            <section className="min-w-0 rounded-xl border p-3 lg:sticky lg:top-4" aria-label={`Chat de ${aberta.orgao}`}>
              <button type="button" onClick={() => escolher(null)} className="mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground lg:hidden">
                <ArrowLeft className="size-4" aria-hidden />
                Voltar para a lista
              </button>
              {/* Em tela larga, o nome e os botões dividem a linha: sobra altura para as mensagens. */}
              <div className="mb-2 flex flex-wrap items-start justify-between gap-2 sm:flex-nowrap">
                <div className="min-w-0">
                  <h2 className="text-base leading-snug font-semibold break-words">{aberta.orgao}</h2>
                  <p className="text-sm text-muted-foreground">
                    {aberta.codigo} · {aberta.municipio ? `${aberta.municipio}/` : ""}
                    {aberta.uf} · {aberta.statusNome}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Link href={`/oportunidades/${aberta.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                    Abrir a licitação
                  </Link>
                  {aberta.linkDoPortal ? (
                    <a href={aberta.linkDoPortal} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
                      Portal da disputa
                      <ExternalLink aria-hidden />
                    </a>
                  ) : null}
                </div>
              </div>
              <div ref={caixaDoChat} className="flex h-[calc(100dvh-14rem)] min-h-[60dvh] flex-col">
                <ChatDoPregao
                  key={aberta.id}
                  oportunidadeId={aberta.id}
                  cnpjDaEmpresa={cnpjDaEmpresa}
                  className="min-h-0 flex-1"
                  telaCheia={{
                    aberta: telaCheia,
                    titulo: `${aberta.codigo} · ${aberta.orgao}`,
                    aoAbrir: () => abrirTelaCheia(aberta.id),
                    aoFechar: () => fecharTelaCheia(aberta.id),
                  }}
                />
              </div>
            </section>
          ) : (
            <p className="hidden rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground lg:block">Escolha uma licitação para ver o chat.</p>
          )}
        </div>
      )}

      {outrosPortais > 0 || paradas > 0 ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Fora desta lista:{" "}
          {[
            outrosPortais > 0 ? `${outrosPortais} de outros portais (por enquanto só o Compras.gov.br é acompanhado)` : null,
            paradas > 0 ? `${paradas} do Compras.gov.br com o monitoramento parado e sem chat guardado` : null,
          ]
            .filter(Boolean)
            .join("; ")}
          . Todas continuam no Quadro, onde cada cartão tem a chave para ligar o monitoramento.
        </p>
      ) : null}
    </>
  );
}
