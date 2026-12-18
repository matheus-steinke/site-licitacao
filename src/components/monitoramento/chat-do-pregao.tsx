"use client";

import { CheckCheck, ListFilter, Maximize2, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";

import { definirMonitoramento } from "@/app/(app)/monitoramento/actions";
import { marcarAlertasComoVistos } from "@/components/monitoramento/alertas-ao-vivo";
import { EnvioAoClaude } from "@/components/monitoramento/envio-ao-claude";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { descreverMotivos, ROTULO_DO_NIVEL, type NivelDoAlerta } from "@/lib/monitoramento/alertas";
import { lerPrazoDoAlerta, textoDoPrazoDoAlerta, type PrazoNaTela } from "@/lib/monitoramento/alertas-tela";
import { lerEnvio, type EnvioNaTela } from "@/lib/monitoramento/claude-tela";
import {
  agruparPorDia,
  condicoesDoFiltro,
  descreverFiltro,
  descreverMonitoramento,
  doMaisNovoParaOMaisAntigo,
  filtroAtivo,
  juntarMensagens,
  lerItens,
  lerSituacao,
  MODOS,
  paraAEmpresa,
  periodoDoSerpro,
  rotuloDoItem,
  rotuloDoRemetente,
  SEM_FILTRO,
  type CondicoesDoFiltro,
  type ConsumoDoMes,
  type EstadoDoMonitoramento,
  type FiltroDoChat,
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

/** O alerta que o robô gerou para uma mensagem (etapa 11.2). */
type AlertaDoChat = { id: number; nivel: NivelDoAlerta; motivos: string[]; palavras: string[]; prazo: PrazoNaTela | null; visto: boolean; envio: EnvioNaTela | null };

// "envio" é o disparo da tarefa do Claude que levou o alerta (etapa 11.3), quando houve.
const COLUNAS_DO_ALERTA =
  "id, mensagem_id, nivel, motivos, palavras, prazo_tipo, prazo_em, prazo_trecho, visto_em, envio:claude_envios(situacao, criado_em, concluido_em, sessao_url, erro)";

function Mensagem({
  mensagem,
  daEmpresa,
  alerta,
  agora,
  aoMarcarVisto,
}: {
  mensagem: MensagemNaTela & { hora: string };
  daEmpresa: boolean;
  alerta: AlertaDoChat | null;
  agora: Date;
  aoMarcarVisto: (id: number) => void;
}) {
  const item = rotuloDoItem(mensagem.item);
  const urgente = alerta?.nivel === "urgente";
  const prazo = alerta ? textoDoPrazoDoAlerta(alerta.prazo, agora) : null;
  return (
    <li
      data-testid="mensagem-do-chat"
      data-alerta={alerta ? alerta.nivel : undefined}
      className={cn(
        "min-w-0 rounded-lg border px-2.5 py-2 text-sm",
        urgente
          ? "border-destructive bg-red-50 dark:bg-red-950/40"
          : daEmpresa || alerta
            ? "border-amber-500 bg-amber-50 dark:bg-amber-950/40"
            : mensagem.tipoRemetente === 1
              ? "bg-muted/50"
              : "bg-card",
      )}
    >
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{rotuloDoRemetente(mensagem.tipoRemetente)}</span>
        <time dateTime={mensagem.enviadaEm} className="tabular-nums">
          {mensagem.hora}
        </time>
        {item ? <span>{item}</span> : null}
        {mensagem.origem === "diligencia" ? <span className="rounded-full bg-secondary px-1.5 text-secondary-foreground">Diligência</span> : null}
        {alerta ? (
          <span className={cn("rounded-full px-1.5 font-semibold text-white", urgente ? "bg-destructive" : "bg-amber-500")}>{ROTULO_DO_NIVEL[alerta.nivel]}</span>
        ) : null}
        {daEmpresa ? (
          <span className="rounded-full bg-amber-500 px-1.5 font-semibold text-white">Para a sua empresa</span>
        ) : mensagem.temDestinatario ? (
          <span>Dirigida a um participante</span>
        ) : null}
      </div>
      {/* Link ou código comprido, sem espaço, quebra de linha em vez de alargar a lista. */}
      <p className="mt-1 [overflow-wrap:anywhere] whitespace-pre-wrap">{mensagem.texto}</p>
      {alerta ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-current/10 pt-1.5 text-xs text-muted-foreground" data-testid="alerta-da-mensagem">
          <p className="min-w-0 flex-1">
            Alerta: {descreverMotivos(alerta.motivos, alerta.palavras) || "regra de alerta"}.
            {prazo ? (
              <span className={cn("font-medium", prazo.passou ? "" : prazo.perto ? "text-destructive" : "text-foreground")}> {prazo.texto}. Confira na mensagem.</span>
            ) : null}
          </p>
          {alerta.visto ? (
            <span>Visto</span>
          ) : (
            <Button type="button" variant="outline" size="xs" onClick={() => aoMarcarVisto(alerta.id)}>
              Marcar como visto
            </Button>
          )}
          {alerta.envio ? <EnvioAoClaude envio={alerta.envio} agora={agora} className="basis-full" /> : null}
        </div>
      ) : null}
    </li>
  );
}

type Cliente = ReturnType<typeof criarClienteNavegador>;

/** A consulta às mensagens de uma licitação, já com o filtro. A contagem é a do filtro inteiro. */
function consultarMensagens(supabase: Cliente, compraId: string, condicoes: CondicoesDoFiltro) {
  let consulta = supabase.from("chat_mensagens").select(COLUNAS, { count: "exact" }).eq("compra_id", compraId);
  for (const ou of condicoes.ou) consulta = consulta.or(ou);
  if (condicoes.destinatario) consulta = consulta.eq("destinatario", condicoes.destinatario);
  if (condicoes.busca) consulta = consulta.ilike("texto", condicoes.busca);
  return consulta;
}

/** O filtro escolhido fica guardado no navegador, por licitação (menos a busca por texto). */
function chaveDoFiltro(oportunidadeId: string): string {
  return `licita:filtro-do-chat:${oportunidadeId}`;
}

function filtroGuardado(oportunidadeId: string): FiltroDoChat {
  if (typeof window === "undefined") return SEM_FILTRO;
  try {
    const dados: unknown = JSON.parse(window.localStorage.getItem(chaveDoFiltro(oportunidadeId)) ?? "null");
    if (!dados || typeof dados !== "object") return SEM_FILTRO;
    const d = dados as Record<string, unknown>;
    return {
      modo: d.modo === "empresa" || d.modo === "itens" ? d.modo : "todas",
      itens: Array.isArray(d.itens) ? lerItens(d.itens.filter((i) => typeof i === "string").join(",")) : [],
      semFornecedores: d.semFornecedores === true,
      busca: "",
    };
  } catch {
    return SEM_FILTRO;
  }
}

function guardarFiltro(oportunidadeId: string, filtro: FiltroDoChat) {
  try {
    const guardar = filtro.modo !== "todas" || filtro.itens.length > 0 || filtro.semFornecedores;
    if (guardar) window.localStorage.setItem(chaveDoFiltro(oportunidadeId), JSON.stringify({ modo: filtro.modo, itens: filtro.itens, semFornecedores: filtro.semFornecedores }));
    else window.localStorage.removeItem(chaveDoFiltro(oportunidadeId));
  } catch {
    // Navegador sem armazenamento: o filtro vale só enquanto a tela está aberta.
  }
}

const MODOS_DO_FILTRO: { valor: FiltroDoChat["modo"]; rotulo: string }[] = [
  { valor: "todas", rotulo: "Todas" },
  { valor: "empresa", rotulo: "Para a minha empresa" },
  { valor: "itens", rotulo: "Por item" },
];

/**
 * Filtro do chat: por destinatário, por item, sem fornecedores e por texto. Fica recolhido atrás
 * do botão "Filtrar"; com filtro valendo, a linha de resumo aparece sempre. Para sobrar altura
 * para as mensagens, a situação do monitoramento ("inicio") e os outros botões ("acoes") dividem
 * a linha com o botão "Filtrar".
 */
function Filtros({
  filtro,
  aoMudar,
  itensDoCatalogo,
  mostrando,
  total,
  inicio,
  acoes,
}: {
  filtro: FiltroDoChat;
  aoMudar: (mudanca: Partial<FiltroDoChat>) => void;
  itensDoCatalogo: string[];
  mostrando: number | null;
  total: number;
  inicio: ReactNode;
  acoes?: ReactNode;
}) {
  const ativo = filtroAtivo(filtro);
  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState(() => filtro.itens.join(", "));
  const [busca, setBusca] = useState(filtro.busca);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (espera.current) clearTimeout(espera.current);
    },
    [],
  );

  /** O que é digitado vale depois de uma pausa, para não consultar o banco a cada tecla. */
  function depois(mudanca: Partial<FiltroDoChat>) {
    if (espera.current) clearTimeout(espera.current);
    espera.current = setTimeout(() => aoMudar(mudanca), 500);
  }

  function escolherModo(modo: FiltroDoChat["modo"]) {
    if (espera.current) clearTimeout(espera.current);
    if (modo !== "itens") {
      aoMudar({ modo, busca });
      return;
    }
    // Primeira vez no "Por item": começa pelos itens que casaram com o catálogo.
    let lidos = lerItens(itens);
    if (lidos.length === 0 && itensDoCatalogo.length > 0) {
      lidos = itensDoCatalogo;
      setItens(lidos.join(", "));
    }
    aoMudar({ modo, itens: lidos, busca });
  }

  function limpar() {
    if (espera.current) clearTimeout(espera.current);
    setItens("");
    setBusca("");
    aoMudar(SEM_FILTRO);
  }

  return (
    <div className="grid gap-2" data-testid="filtros-do-chat">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-44">{inicio}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button type="button" variant={ativo ? "secondary" : "outline"} size="sm" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
            <ListFilter aria-hidden />
            {ativo ? "Filtro ligado" : "Filtrar"}
          </Button>
          {acoes}
        </div>
      </div>
      {ativo ? (
        <p className="text-xs text-muted-foreground" data-testid="resumo-do-filtro" role="status">
          {mostrando === null ? "Filtrando…" : `Mostrando ${mostrando} de ${total} ${total === 1 ? "mensagem" : "mensagens"}`}: {descreverFiltro(filtro)}.{" "}
          <button type="button" className="font-medium text-foreground underline underline-offset-2" onClick={limpar}>
            Limpar filtro
          </button>
        </p>
      ) : null}

      {aberto ? (
        <div className="grid gap-2 rounded-lg border p-2">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Quais mensagens mostrar">
            {MODOS_DO_FILTRO.map((modo) => (
              <Button
                key={modo.valor}
                type="button"
                size="sm"
                variant={filtro.modo === modo.valor ? "default" : "outline"}
                aria-pressed={filtro.modo === modo.valor}
                onClick={() => escolherModo(modo.valor)}
              >
                {modo.rotulo}
              </Button>
            ))}
          </div>

          {filtro.modo === "itens" ? (
            <div className="grid gap-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Input
                  className="w-48"
                  inputMode="text"
                  aria-label="Itens do filtro"
                  placeholder="Itens: 3, 7, 12 ou G1"
                  value={itens}
                  onChange={(evento) => {
                    setItens(evento.target.value);
                    depois({ modo: "itens", itens: lerItens(evento.target.value) });
                  }}
                />
                {itensDoCatalogo.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (espera.current) clearTimeout(espera.current);
                      setItens(itensDoCatalogo.join(", "));
                      aoMudar({ modo: "itens", itens: itensDoCatalogo, busca });
                    }}
                  >
                    Itens do meu catálogo ({itensDoCatalogo.length})
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                Junto com os itens aparecem as mensagens gerais (sem item) e as dirigidas à sua empresa. Em disputa por grupo, use o grupo (G1).
              </p>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <Input
              type="search"
              className="min-w-40 flex-1"
              aria-label="Buscar no texto das mensagens"
              placeholder="Buscar no texto"
              value={busca}
              onChange={(evento) => {
                setBusca(evento.target.value);
                depois({ busca: evento.target.value });
              }}
            />
            <label className="flex items-center gap-1.5 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={filtro.semFornecedores} onChange={(evento) => aoMudar({ semFornecedores: evento.target.checked, busca })} />
              Ocultar fornecedores
            </label>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * O botão "Tela cheia" do chat. Na tela Monitoramento o chat se abre por cima da página; quem
 * manda é a tela (o endereço guarda se está aberta, para o "voltar" do celular fechar). No cartão
 * do Quadro, que é um painel por cima da página, o botão é um link para a tela Monitoramento.
 */
export type TelaCheiaDoChat = { link: string } | { aberta: boolean; titulo: string; aoAbrir: () => void; aoFechar: () => void };

/**
 * Chat do pregão de uma licitação aprovada: mostra o que o robô gravou, a hora da última
 * conferência e a chave do cartão (automático, ligado, desligado). Lê direto do banco, com a
 * sessão da pessoa (o RLS só entrega o chat de quem tem a licitação no quadro), a cada 10 segundos
 * enquanto a aba está visível. As mensagens mais novas ficam em cima.
 * Use com key={oportunidadeId}, para o estado recomeçar quando a licitação muda.
 */
export function ChatDoPregao({
  oportunidadeId,
  cnpjDaEmpresa,
  className,
  telaCheia,
}: {
  oportunidadeId: string;
  cnpjDaEmpresa: string | null;
  className?: string;
  telaCheia?: TelaCheiaDoChat;
}) {
  const [supabase] = useState(criarClienteNavegador);
  const [situacao, setSituacao] = useState<SituacaoDoMonitoramento | null>(null);
  const [consumo, setConsumo] = useState<ConsumoDoMes | null>(null);
  const [mensagens, setMensagens] = useState<MensagemNaTela[]>([]);
  const [carregado, setCarregado] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [buscandoAntigas, setBuscandoAntigas] = useState(false);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const [filtro, setFiltro] = useState(() => filtroGuardado(oportunidadeId));
  /** Quantas mensagens passam no filtro (ou quantas existem, sem filtro). */
  const [doFiltro, setDoFiltro] = useState<number | null>(null);
  const [itensDoCatalogo, setItensDoCatalogo] = useState<string[]>([]);
  /** Os alertas desta licitação, pela mensagem que gerou cada um. */
  const [alertas, setAlertas] = useState<ReadonlyMap<number, AlertaDoChat>>(new Map());

  const maiorId = useRef(0);
  /** Muda a cada troca de filtro: resposta de uma consulta com o filtro antigo é descartada. */
  const geracao = useRef(0);
  const ocupado = useRef<number | null>(null);
  const lista = useRef<HTMLDivElement>(null);
  /** A pessoa está no começo da lista (onde chegam as novas) ou desceu para ler as antigas? */
  const noTopo = useRef(true);
  /** A mensagem mais nova e a altura da lista no desenho anterior, para segurar a leitura no lugar. */
  const desenhoAnterior = useRef({ maisNova: 0, altura: 0 });

  const atualizar = useCallback(async () => {
    const minha = geracao.current;
    if (ocupado.current === minha) return;
    ocupado.current = minha;
    try {
      const { data: linha, error } = await supabase.from("monitoramento_situacao").select("*").eq("oportunidade_id", oportunidadeId).maybeSingle();
      if (error) throw new Error(error.message);
      if (minha !== geracao.current) return;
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

      // Os alertas da licitação (os vistos também: a marca fica na mensagem). Se falhar, o chat segue sem eles.
      if (nova.chaveCompra && nova.mensagens > 0) {
        const { data: doBanco, error: erroDosAlertas } = await supabase
          .from("chat_alertas")
          .select(COLUNAS_DO_ALERTA)
          .eq("compra_id", nova.compraId)
          .not("mensagem_id", "is", null)
          .order("id", { ascending: false })
          .limit(500);
        if (minha !== geracao.current) return;
        if (erroDosAlertas) console.error("[chat do pregão] alertas:", erroDosAlertas.message);
        else {
          const mapa = new Map<number, AlertaDoChat>();
          for (const a of doBanco) {
            if (a.mensagem_id === null || (a.nivel !== "urgente" && a.nivel !== "importante")) continue;
            mapa.set(a.mensagem_id, {
              id: a.id,
              nivel: a.nivel,
              motivos: a.motivos,
              palavras: a.palavras,
              prazo: lerPrazoDoAlerta(a.prazo_tipo, a.prazo_em, a.prazo_trecho),
              visto: a.visto_em !== null,
              envio: a.envio ? lerEnvio(a.envio.situacao, a.envio.concluido_em ?? a.envio.criado_em, a.envio.sessao_url, a.envio.erro) : null,
            });
          }
          setAlertas(mapa);
        }
      }

      const condicoes = condicoesDoFiltro(filtro, cnpjDaEmpresa);
      if (nova.chaveCompra && condicoes.vazio) setDoFiltro(0);
      if (nova.chaveCompra && !condicoes.vazio) {
        const consulta = consultarMensagens(supabase, nova.compraId, condicoes);
        const primeira = maiorId.current === 0;
        const {
          data: linhas,
          error: erroDoChat,
          count,
        } = primeira
          ? await consulta.order("enviada_em", { ascending: false }).order("id", { ascending: false }).limit(MENSAGENS_POR_VEZ)
          : await consulta.gt("id", maiorId.current).order("id").limit(500);
        if (erroDoChat) throw new Error(erroDoChat.message);
        if (minha !== geracao.current) return;
        if (primeira) setDoFiltro(count ?? linhas.length);
        else if (linhas.length > 0) setDoFiltro((atual) => (atual === null ? null : atual + (count ?? linhas.length)));
        if (linhas.length > 0) {
          maiorId.current = Math.max(maiorId.current, ...linhas.map((l) => l.id));
          setMensagens((atuais) => juntarMensagens(atuais, linhas.map(paraATela)));
        }
      }
      setFalha(null);
    } catch (erro) {
      console.error("[chat do pregão]", erro);
      if (minha === geracao.current) setFalha("Não foi possível buscar o chat agora. A tela tenta de novo sozinha.");
    } finally {
      if (ocupado.current === minha) ocupado.current = null;
      setCarregado(true);
    }
  }, [supabase, oportunidadeId, filtro, cnpjDaEmpresa]);

  /** Troca o filtro: esvazia a lista e busca de novo no banco, já filtrado. */
  function mudarFiltro(mudanca: Partial<FiltroDoChat>) {
    const novo = { ...filtro, ...mudanca };
    geracao.current += 1;
    maiorId.current = 0;
    noTopo.current = true;
    setMensagens([]);
    setDoFiltro(null);
    setFiltro(novo);
    guardarFiltro(oportunidadeId, novo);
  }

  // Os itens da licitação que casaram com o catálogo da empresa: sugestão para o filtro por item.
  useEffect(() => {
    let vale = true;
    void supabase
      .from("oportunidade_itens")
      .select("nivel, compra_itens(numero_item)")
      .eq("oportunidade_id", oportunidadeId)
      .eq("nivel", "compativel")
      .then(({ data }) => {
        if (!vale || !data) return;
        const numeros = data.flatMap((linha) => (linha.compra_itens ? [linha.compra_itens.numero_item] : []));
        setItensDoCatalogo(lerItens([...new Set(numeros)].sort((a, b) => a - b).join(",")));
      });
    return () => {
      vale = false;
    };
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

  // A mensagem nova entra em cima. Quem está no começo da lista continua vendo a mais nova; quem
  // desceu para ler as antigas fica onde estava (a lista compensa a altura do que entrou).
  const maisNova = mensagens.length > 0 ? mensagens[mensagens.length - 1].id : 0;
  useLayoutEffect(() => {
    const caixa = lista.current;
    const anterior = desenhoAnterior.current;
    if (!caixa) {
      desenhoAnterior.current = { maisNova: 0, altura: 0 };
      return;
    }
    if (maisNova !== anterior.maisNova) {
      if (noTopo.current || anterior.maisNova === 0) caixa.scrollTop = 0;
      else caixa.scrollTop += caixa.scrollHeight - anterior.altura;
    }
    desenhoAnterior.current = { maisNova, altura: caixa.scrollHeight };
  });

  // Em tela cheia: Esc fecha, e a página de trás não rola junto com a lista.
  const expandido = telaCheia !== undefined && "aberta" in telaCheia && telaCheia.aberta;
  const fecharTelaCheia = telaCheia !== undefined && "aoFechar" in telaCheia ? telaCheia.aoFechar : null;
  useEffect(() => {
    if (!expandido || !fecharTelaCheia) return;
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") fecharTelaCheia();
    };
    const raiz = document.documentElement;
    const antes = raiz.style.overflow;
    raiz.style.overflow = "hidden";
    document.addEventListener("keydown", aoTeclar);
    return () => {
      raiz.style.overflow = antes;
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [expandido, fecharTelaCheia]);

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

  async function marcarVisto(id: number) {
    const ok = await marcarAlertasComoVistos(supabase, [id]);
    if (!ok) {
      toast.error("Não foi possível marcar como visto. Tente de novo.");
      return;
    }
    setAlertas((atuais) => new Map([...atuais].map(([mensagemId, alerta]) => [mensagemId, alerta.id === id ? { ...alerta, visto: true } : alerta])));
  }

  /** Marca como vistos todos os alertas do chat desta licitação, com ou sem filtro na tela. */
  async function marcarTodasComoVistas() {
    const ids = [...alertas.values()].filter((alerta) => !alerta.visto).map((alerta) => alerta.id);
    if (ids.length === 0) return;
    setMarcandoTodas(true);
    const ok = await marcarAlertasComoVistos(supabase, ids);
    setMarcandoTodas(false);
    if (!ok) {
      toast.error("Não foi possível marcar como vistas. Tente de novo.");
      return;
    }
    const marcados = new Set(ids);
    setAlertas((atuais) => new Map([...atuais].map(([mensagemId, alerta]) => [mensagemId, marcados.has(alerta.id) ? { ...alerta, visto: true } : alerta])));
    toast.success(ids.length === 1 ? "1 mensagem marcada como vista." : `${ids.length} mensagens marcadas como vistas.`);
  }

  async function buscarAntigas() {
    if (!situacao || mensagens.length === 0) return;
    setBuscandoAntigas(true);
    const minha = geracao.current;
    const { data: linhas, error } = await consultarMensagens(supabase, situacao.compraId, condicoesDoFiltro(filtro, cnpjDaEmpresa))
      .lte("enviada_em", mensagens[0].enviadaEm)
      .order("enviada_em", { ascending: false })
      .order("id", { ascending: false })
      .limit(MENSAGENS_POR_VEZ + 50);
    setBuscandoAntigas(false);
    if (error) {
      toast.error("Não foi possível buscar as mensagens anteriores.");
      return;
    }
    if (minha !== geracao.current) return;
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

  const agora = new Date();
  const dias = doMaisNovoParaOMaisAntigo(agruparPorDia(mensagens, agora));
  const porVer = [...alertas.values()].filter((alerta) => !alerta.visto).length;
  const filtrando = filtroAtivo(filtro);
  const faltam = Math.max(0, (doFiltro ?? (filtrando ? 0 : situacao.mensagens)) - mensagens.length);

  const situacaoNaTela = <Situacao situacao={situacao} consumo={consumo} />;
  const rotuloDaTelaCheia = (
    <>
      <Maximize2 aria-hidden />
      Tela cheia
    </>
  );
  const botaoDeTelaCheia =
    !telaCheia || expandido ? null : "link" in telaCheia ? (
      <Link href={telaCheia.link} className={buttonVariants({ variant: "outline", size: "sm" })} title="Ver o chat em tela cheia" data-testid="expandir-chat">
        {rotuloDaTelaCheia}
      </Link>
    ) : (
      <Button type="button" variant="outline" size="sm" title="Ver o chat em tela cheia" onClick={telaCheia.aoAbrir} data-testid="expandir-chat">
        {rotuloDaTelaCheia}
      </Button>
    );
  // Em tela cheia a chave "Monitorar" sai da linha: o espaço é das mensagens.
  const chaveDeMonitorar = situacao.chaveCompra && !expandido ? (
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
  ) : null;

  return (
    <div
      className={cn("flex min-h-0 flex-col gap-2", expandido ? "fixed inset-0 z-50 bg-background p-3" : className)}
      data-testid="chat-do-pregao"
      data-tela-cheia={expandido ? "sim" : undefined}
    >
      {expandido && telaCheia && "titulo" in telaCheia ? (
        <div className="flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">{telaCheia.titulo}</p>
          <Button type="button" variant="outline" size="sm" onClick={telaCheia.aoFechar} data-testid="fechar-tela-cheia">
            <X aria-hidden />
            Fechar tela cheia
          </Button>
        </div>
      ) : null}

      {situacao.chaveCompra && (situacao.mensagens > 0 || filtrando) ? (
        <Filtros
          filtro={filtro}
          aoMudar={mudarFiltro}
          itensDoCatalogo={itensDoCatalogo}
          mostrando={doFiltro}
          total={situacao.mensagens}
          inicio={situacaoNaTela}
          acoes={
            <>
              {botaoDeTelaCheia}
              {porVer > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={marcandoTodas}
                  title="Marcar todas as mensagens como vistas"
                  onClick={() => void marcarTodasComoVistas()}
                  data-testid="marcar-todas-como-vistas"
                >
                  <CheckCheck aria-hidden />
                  {marcandoTodas ? (
                    "Marcando…"
                  ) : (
                    // No celular o nome encurta, para os botões caberem em menos linhas.
                    <span>
                      Marcar todas<span className="max-sm:sr-only"> como vistas</span> ({porVer})
                    </span>
                  )}
                </Button>
              ) : null}
              {chaveDeMonitorar}
            </>
          }
        />
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          {situacaoNaTela}
          {chaveDeMonitorar}
        </div>
      )}

      {falha ? <p className="text-xs text-destructive">{falha}</p> : null}

      {situacao.chaveCompra ? (
        mensagens.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground" data-testid="chat-vazio">
            {filtrando
              ? doFiltro === null
                ? "Filtrando…"
                : situacao.mensagens === 1
                  ? "A mensagem guardada não passa neste filtro."
                  : `Nenhuma das ${situacao.mensagens} mensagens guardadas passa neste filtro.`
              : situacao.conferidoEm
                ? "Nenhuma mensagem recebida do chat até a última conferência."
                : "As mensagens do chat aparecem aqui depois da primeira conferência."}
          </p>
        ) : (
          <div
            ref={lista}
            onScroll={(evento) => {
              const caixa = evento.currentTarget;
              noTopo.current = caixa.scrollTop < 40;
            }}
            // A lista cuida sozinha de segurar a leitura no lugar quando entra mensagem em cima.
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border bg-muted/30 p-2 [overflow-anchor:none]"
            tabIndex={0}
            role="log"
            aria-label="Mensagens do chat do pregão, da mais nova para a mais antiga"
            data-testid="lista-do-chat"
          >
            {dias.map((dia) => (
              <section key={dia.dia} aria-label={dia.rotulo}>
                <h4 className="sticky top-0 z-10 mx-auto my-1.5 w-fit rounded-full border bg-background px-2.5 py-0.5 text-xs text-muted-foreground">{dia.rotulo}</h4>
                {/* grid-cols-1: a coluna nunca passa da largura da lista, por mais comprida que seja uma palavra. */}
                <ol className="grid grid-cols-1 gap-1.5">
                  {dia.mensagens.map((mensagem) => (
                    <Mensagem
                      key={mensagem.id}
                      mensagem={mensagem}
                      daEmpresa={paraAEmpresa(mensagem, cnpjDaEmpresa)}
                      alerta={alertas.get(mensagem.id) ?? null}
                      agora={agora}
                      aoMarcarVisto={(id) => void marcarVisto(id)}
                    />
                  ))}
                </ol>
              </section>
            ))}
            {faltam > 0 ? (
              <div className="mt-2 text-center">
                <Button variant="outline" size="sm" disabled={buscandoAntigas} onClick={() => void buscarAntigas()}>
                  {buscandoAntigas ? "Buscando…" : `Ver mensagens anteriores (${faltam})`}
                </Button>
              </div>
            ) : null}
          </div>
        )
      ) : null}
    </div>
  );
}
