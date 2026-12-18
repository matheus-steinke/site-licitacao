"use client";

import { Bell, BellRing, Volume2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { CHAVE_DA_PREFERENCIA, marcarAlertasComoVistos } from "@/components/monitoramento/alertas-ao-vivo";
import { EnvioAoClaude } from "@/components/monitoramento/envio-ao-claude";
import { Button, buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ROTULO_DO_NIVEL } from "@/lib/monitoramento/alertas";
import {
  descreverMotivosDoAlerta,
  destinoDoAlerta,
  lerPreferencia,
  PREFERENCIAS_DE_AVISO,
  SEM_ALERTAS,
  textoDaContagem,
  textoDoPrazoDoAlerta,
  type AlertaNaTela,
  type PreferenciaDeAviso,
} from "@/lib/monitoramento/alertas-tela";
import { assinarAlertas, estadoDosAlertas, estadoDosAlertasNoServidor } from "@/lib/monitoramento/central-de-alertas";
import { horaDaConferencia, rotuloDoItem } from "@/lib/monitoramento/chat";
import { liberarSom, somLiberado, tocarSom } from "@/lib/monitoramento/som-do-alerta";
import { criarClienteNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Permissao = "sem-suporte" | NotificationPermission;

function permissaoAtual(): Permissao {
  return typeof Notification === "undefined" ? "sem-suporte" : Notification.permission;
}

/** O selo com a contagem de alertas abertos de um cartão (Quadro e Monitoramento). Some sem alertas. */
export function SeloDeAlertas({ oportunidadeId, className }: { oportunidadeId: string; className?: string }) {
  const contagem = useSyncExternalStore(
    assinarAlertas,
    () => estadoDosAlertas().porOportunidade.get(oportunidadeId) ?? SEM_ALERTAS,
    () => SEM_ALERTAS,
  );
  if (contagem.urgentes === 0 && contagem.importantes === 0) return null;
  const urgente = contagem.urgentes > 0;
  return (
    <span
      data-testid="selo-de-alertas"
      data-nivel={urgente ? "urgente" : "importante"}
      title={`Alertas ainda não vistos: ${textoDaContagem(contagem)}`}
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-px text-xs font-semibold",
        urgente ? "bg-destructive text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100",
        className,
      )}
    >
      <BellRing className="size-3 shrink-0" aria-hidden />
      {textoDaContagem(contagem)}
    </span>
  );
}

function Alerta({ alerta, agora, marcando, aoMarcar, aoAbrir }: { alerta: AlertaNaTela; agora: Date; marcando: boolean; aoMarcar: () => void; aoAbrir: () => void }) {
  const urgente = alerta.nivel === "urgente";
  const prazo = textoDoPrazoDoAlerta(alerta.prazo, agora);
  const item = rotuloDoItem(alerta.item);
  const destino = destinoDoAlerta(alerta);
  return (
    <li
      data-testid="alerta-do-sino"
      data-nivel={alerta.nivel}
      data-origem={alerta.evento === null ? "chat" : "pncp"}
      className={cn("min-w-0 rounded-lg border border-l-4 bg-card p-2.5", urgente ? "border-l-destructive" : "border-l-amber-500")}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span className={cn("rounded-full px-1.5 font-semibold", urgente ? "bg-destructive text-white" : "bg-amber-100 text-amber-900 dark:bg-amber-900/50 dark:text-amber-100")}>
          {ROTULO_DO_NIVEL[alerta.nivel]}
        </span>
        <span className="font-medium text-foreground tabular-nums">{alerta.codigo}</span>
        <time dateTime={alerta.enviadaEm} className="tabular-nums">
          {horaDaConferencia(alerta.enviadaEm, agora)}
        </time>
        {item ? <span>{item}</span> : null}
        {alerta.evento !== null ? <span className="rounded-full border px-1.5">PNCP</span> : null}
      </div>
      <p className="mt-1 text-sm leading-snug font-semibold break-words">{alerta.orgao}</p>
      <p className="mt-1 line-clamp-4 text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">{alerta.texto}</p>
      <p className="mt-1 text-xs text-muted-foreground">Por quê: {descreverMotivosDoAlerta(alerta) || "regra de alerta"}.</p>
      {prazo ? (
        <p className={cn("mt-1 text-xs font-medium", prazo.passou ? "text-muted-foreground" : prazo.perto ? "text-destructive" : "text-foreground")} data-testid="prazo-do-alerta">
          {prazo.texto}. Confira na mensagem.
        </p>
      ) : null}
      {alerta.envio ? <EnvioAoClaude envio={alerta.envio} agora={agora} className="mt-1" /> : null}
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Link href={destino.href} onClick={aoAbrir} className={buttonVariants({ variant: "outline", size: "sm" })}>
          {destino.rotulo}
        </Link>
        <Button type="button" variant="ghost" size="sm" disabled={marcando} onClick={aoMarcar}>
          Marcar como visto
        </Button>
      </div>
    </li>
  );
}

type Cliente = ReturnType<typeof criarClienteNavegador>;

/** Diz se o alerta urgente dispara a tarefa do Claude da empresa (etapa 11.3). Busca uma vez, ao abrir o painel. */
function TarefaDoClaude({ supabase, aoAbrir }: { supabase: Cliente; aoAbrir: () => void }) {
  const [situacao, setSituacao] = useState<"buscando" | "ligada" | "desligada" | "sem-tarefa" | "falha">("buscando");
  useEffect(() => {
    let vale = true;
    void supabase
      .from("claude_tarefas")
      .select("ligado")
      .maybeSingle()
      .then(({ data, error }) => {
        if (vale) setSituacao(error ? "falha" : !data ? "sem-tarefa" : data.ligado ? "ligada" : "desligada");
      });
    return () => {
      vale = false;
    };
  }, [supabase]);
  if (situacao === "buscando" || situacao === "falha") return null;
  return (
    <p className="text-xs text-muted-foreground" data-testid="tarefa-do-claude-no-sino" data-situacao={situacao}>
      {situacao === "ligada"
        ? "Alerta urgente dispara a tarefa do Claude da empresa."
        : situacao === "desligada"
          ? "O disparo da tarefa do Claude está desligado."
          : "A tarefa do Claude não está configurada: o alerta urgente avisa só aqui no site."}{" "}
      <Link href="/configuracoes#tarefa-do-claude" onClick={aoAbrir} className="font-medium text-foreground underline underline-offset-2">
        {situacao === "sem-tarefa" ? "Configurar" : "Ver em Configurações"}
      </Link>
    </p>
  );
}

/** Som e notificação: as escolhas valem para este navegador. */
function Preferencias() {
  const [preferencia, setPreferencia] = useState<PreferenciaDeAviso>("tudo");
  const [permissao, setPermissao] = useState<Permissao>("default");
  const [liberado, setLiberado] = useState(false);

  // O que está guardado no navegador só existe depois de a tela montar.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lê o navegador uma vez, ao abrir o painel
    setPermissao(permissaoAtual());
    setLiberado(liberarSom() && somLiberado());
    try {
      setPreferencia(lerPreferencia(window.localStorage.getItem(CHAVE_DA_PREFERENCIA)));
    } catch {
      // Sem armazenamento: fica o padrão.
    }
  }, []);

  function escolher(valor: PreferenciaDeAviso) {
    setPreferencia(valor);
    try {
      window.localStorage.setItem(CHAVE_DA_PREFERENCIA, valor);
    } catch {
      toast.error("Este navegador não deixou guardar a escolha. Ela vale até você fechar a página.");
    }
  }

  function testar() {
    liberarSom();
    // O navegador leva um instante para liberar o áudio depois do clique.
    setTimeout(() => {
      const tocou = tocarSom("urgente");
      setLiberado(tocou);
      if (!tocou) toast.error("O navegador não liberou o som. Confira se o site não está silenciado na aba.");
    }, 150);
  }

  async function pedirPermissao() {
    if (typeof Notification === "undefined") return;
    try {
      setPermissao(await Notification.requestPermission());
    } catch {
      setPermissao(permissaoAtual());
    }
  }

  return (
    <section aria-label="Som e notificação" className="grid gap-2 rounded-lg border p-2.5 text-sm">
      <label className="grid gap-1">
        <span className="text-xs font-medium text-muted-foreground">Avisar com som e notificação</span>
        <select
          className="h-8 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          value={preferencia}
          onChange={(evento) => escolher(lerPreferencia(evento.target.value))}
          data-testid="preferencia-de-aviso"
        >
          {PREFERENCIAS_DE_AVISO.map((opcao) => (
            <option key={opcao.valor} value={opcao.valor}>
              {opcao.rotulo}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Button type="button" variant="outline" size="sm" onClick={testar}>
          <Volume2 aria-hidden />
          Testar o som
        </Button>
        {permissao === "default" ? (
          <Button type="button" variant="outline" size="sm" onClick={() => void pedirPermissao()}>
            Ativar notificações do navegador
          </Button>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground" data-testid="situacao-do-aviso">
        {liberado ? "Som liberado nesta página." : "O navegador só libera o som depois do primeiro clique na página."}{" "}
        {permissao === "granted"
          ? "Notificações do navegador ativadas."
          : permissao === "denied"
            ? "As notificações estão bloqueadas neste navegador: libere no cadeado ao lado do endereço do site."
            : permissao === "sem-suporte"
              ? "Este navegador não tem notificações."
              : "As notificações do navegador ainda não foram ativadas."}{" "}
        Para ouvir os alertas, deixe o site aberto em uma aba.
      </p>
    </section>
  );
}

/**
 * O sino: mostra quantos alertas (do chat do pregão e do PNCP) estão abertos e abre a lista, com
 * o porquê de cada um, o prazo lido na mensagem e o caminho para o chat ou para o cartão. Lê da central (quem busca é o AlertasAoVivo).
 */
export function SinoDosAlertas({ className }: { className?: string }) {
  const estado = useSyncExternalStore(assinarAlertas, estadoDosAlertas, estadoDosAlertasNoServidor);
  const [supabase] = useState(criarClienteNavegador);
  const [aberto, setAberto] = useState(false);
  const [marcando, setMarcando] = useState(false);

  const { urgentes, importantes } = estado.total;
  const abertos = urgentes + importantes;
  const contagem = textoDaContagem(estado.total);
  // O relógio da lista é a hora da última busca: muda a cada 10 segundos, junto com os dados.
  const agora = estado.conferidoEm ?? new Date(0);

  async function marcar(ids: number[]) {
    setMarcando(true);
    const ok = await marcarAlertasComoVistos(supabase, ids);
    setMarcando(false);
    if (!ok) toast.error("Não foi possível marcar como visto. Tente de novo.");
  }

  return (
    <Sheet open={aberto} onOpenChange={setAberto}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon-lg"
            className={cn("relative", className)}
            aria-label={abertos > 0 ? `Alertas: ${contagem}` : "Alertas"}
            title="Alertas"
            data-testid="sino"
            data-urgentes={urgentes}
            data-importantes={importantes}
          />
        }
      >
        {urgentes > 0 ? <BellRing className="text-destructive" aria-hidden /> : <Bell aria-hidden />}
        {abertos > 0 ? (
          <span
            aria-hidden
            className={cn(
              "absolute -top-0.5 -right-0.5 min-w-4.5 rounded-full px-1 text-center text-[0.7rem] leading-4.5 font-bold tabular-nums",
              urgentes > 0 ? "bg-destructive text-white" : "bg-amber-500 text-white",
            )}
          >
            {abertos > 99 ? "99+" : abertos}
          </span>
        ) : null}
      </SheetTrigger>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md" data-testid="painel-dos-alertas">
        <SheetHeader className="border-b pr-12">
          <SheetTitle>Alertas</SheetTitle>
          <SheetDescription>
            Mensagens do chat do pregão e novidades do PNCP que pedem atenção. Urgente: é com a sua empresa. Importante: vale saber (pregoeiro, sessão, recurso,
            suspensão, item do seu catálogo, palavra-chave; no PNCP, mudança de data ou de situação, arquivo novo e resultado de item do seu catálogo).
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3">
          <Preferencias />
          <TarefaDoClaude supabase={supabase} aoAbrir={() => setAberto(false)} />

          {estado.falha ? <p className="text-xs text-destructive">Não foi possível buscar os alertas agora. A tela tenta de novo sozinha.</p> : null}

          {!estado.carregado ? (
            <p className="text-sm text-muted-foreground" aria-busy="true">
              Buscando os alertas…
            </p>
          ) : abertos === 0 ? (
            <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground" data-testid="sem-alertas">
              Nenhum alerta aberto até a última busca{estado.conferidoEm ? `, às ${horaDaConferencia(estado.conferidoEm, estado.conferidoEm)}` : ""}. Os alertas saem das
              mensagens que o robô recebe do chat das licitações monitoradas e das novidades do PNCP nas licitações do Quadro.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium" role="status">
                  {contagem}
                  {abertos >= 100 ? " (os 100 mais novos)" : ""}
                </p>
                <Button type="button" variant="outline" size="sm" disabled={marcando} onClick={() => void marcar(estado.alertas.map((a) => a.id))}>
                  Marcar todos como vistos
                </Button>
              </div>
              <ol className="grid grid-cols-1 gap-2">
                {estado.alertas.map((alerta) => (
                  <Alerta key={alerta.id} alerta={alerta} agora={agora} marcando={marcando} aoMarcar={() => void marcar([alerta.id])} aoAbrir={() => setAberto(false)} />
                ))}
              </ol>
              <p className="text-xs text-muted-foreground">
                Última busca às {estado.conferidoEm ? horaDaConferencia(estado.conferidoEm, estado.conferidoEm) : "…"}. Marcar como visto vale para toda a empresa. O prazo é
                lido do texto da mensagem: confira sempre no chat.
              </p>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
