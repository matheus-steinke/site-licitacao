"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  excluirEtapa,
  excluirStatus,
  ordenarEtapas,
  ordenarStatus,
  salvarEtapa,
  salvarStatus,
  type ResultadoDoEditor,
} from "@/app/(app)/configuracoes/quadro/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ResultadoDoStatus } from "@/lib/quadro/cartoes";
import {
  cartoesDaEtapa,
  descreverPadrao,
  EXPLICACAO_DO_RESULTADO,
  motivoParaNaoApagarStatus,
  RESULTADOS,
  ROTULO_DO_PRAZO,
  ROTULO_DO_RESULTADO,
  TIPOS_DE_PRAZO,
  trocarDeLugar,
  type EtapaConfigurada,
  type StatusConfigurado,
  type TipoDePrazo,
} from "@/lib/quadro/configuracao";
import { cn } from "@/lib/utils";

const CAMPO =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

const licitacoes = (quantas: number) => (quantas === 1 ? "1 licitação" : `${quantas} licitações`);

type Janela =
  | { tipo: "coluna"; etapa: EtapaConfigurada | null }
  | { tipo: "status"; etapaId: string; status: StatusConfigurado | null }
  | { tipo: "apagar-status"; status: StatusConfigurado }
  | { tipo: "apagar-coluna"; etapa: EtapaConfigurada };

type Executar = (acao: () => Promise<ResultadoDoEditor>, mensagem: string) => void;
/** A ordem nova das colunas, ou dos status de uma coluna, mostrada antes de o servidor confirmar. */
type Reordenacao = { etapaId: string | null; ids: string[] };

function reordenar(etapas: EtapaConfigurada[], { etapaId, ids }: Reordenacao): EtapaConfigurada[] {
  const naOrdem = <T extends { id: string }>(lista: T[]) => ids.flatMap((id) => lista.find((item) => item.id === id) ?? []);
  if (etapaId === null) return naOrdem(etapas);
  return etapas.map((etapa) => (etapa.id === etapaId ? { ...etapa, status: naOrdem(etapa.status) } : etapa));
}

function Rodape({ ocupado, rotulo, perigo, desabilitado, aoCancelar }: { ocupado: boolean; rotulo: string; perigo?: boolean; desabilitado?: boolean; aoCancelar: () => void }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" size="lg" onClick={aoCancelar} disabled={ocupado}>
        Cancelar
      </Button>
      <Button type="submit" size="lg" variant={perigo ? "destructive" : "default"} disabled={ocupado || desabilitado}>
        {ocupado ? "Salvando…" : rotulo}
      </Button>
    </DialogFooter>
  );
}

function FormularioDaColuna({ etapa, ocupado, executar, aoCancelar }: { etapa: EtapaConfigurada | null; ocupado: boolean; executar: Executar; aoCancelar: () => void }) {
  const [nome, setNome] = useState(etapa?.nome ?? "");
  return (
    <form
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        executar(() => salvarEtapa({ id: etapa?.id ?? null, nome }), etapa ? "Coluna renomeada." : `Coluna “${nome.trim()}” criada.`);
      }}
    >
      <DialogHeader>
        <DialogTitle>{etapa ? "Renomear a coluna" : "Nova coluna"}</DialogTitle>
        <DialogDescription>
          {etapa ? "O nome aparece no topo da coluna, no quadro." : "A coluna entra no fim do quadro. Depois, crie os status dela."}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="editor-coluna-nome">Nome da coluna</Label>
        <Input id="editor-coluna-nome" value={nome} onChange={(evento) => setNome(evento.target.value)} maxLength={40} required autoFocus />
      </div>
      <Rodape ocupado={ocupado} rotulo={etapa ? "Salvar" : "Criar coluna"} desabilitado={nome.trim() === ""} aoCancelar={aoCancelar} />
    </form>
  );
}

function FormularioDoStatus({
  etapas,
  etapaId: etapaInicial,
  status,
  ocupado,
  executar,
  aoCancelar,
}: {
  etapas: EtapaConfigurada[];
  etapaId: string;
  status: StatusConfigurado | null;
  ocupado: boolean;
  executar: Executar;
  aoCancelar: () => void;
}) {
  const [nome, setNome] = useState(status?.nome ?? "");
  const [etapaId, setEtapaId] = useState(etapaInicial);
  const [resultado, setResultado] = useState<ResultadoDoStatus>(status?.resultado ?? "andamento");
  const [inicial, setInicial] = useState(status?.inicial ?? false);
  const [acao, setAcao] = useState(status?.acaoPadrao ?? "");
  const [prazoTipo, setPrazoTipo] = useState<TipoDePrazo | "">(status?.prazoTipo ?? "");
  const [prazoDias, setPrazoDias] = useState(status?.prazoDias ? String(status.prazoDias) : "");
  const jaEraInicial = status?.inicial ?? false;
  const dias = Number(prazoDias);
  const prazoValido = prazoTipo === "" || (Number.isInteger(dias) && dias >= 1 && dias <= 365);

  return (
    <form
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        executar(
          () =>
            salvarStatus({
              id: status?.id ?? null,
              etapaId,
              nome,
              resultado,
              inicial: inicial && resultado === "andamento",
              acaoPadrao: acao.trim() || null,
              prazoTipo: prazoTipo || null,
              prazoDias: prazoTipo ? dias : null,
            }),
          status ? "Status salvo." : `Status “${nome.trim()}” criado.`,
        );
      }}
    >
      <DialogHeader>
        <DialogTitle>{status ? "Editar o status" : "Novo status"}</DialogTitle>
        <DialogDescription>O status é o que aparece no cartão da licitação, dentro da coluna.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor="editor-status-nome">Nome do status</Label>
        <Input id="editor-status-nome" value={nome} onChange={(evento) => setNome(evento.target.value)} maxLength={60} required autoFocus={!status} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="editor-status-coluna">Coluna</Label>
          <select id="editor-status-coluna" className={CAMPO} value={etapaId} onChange={(evento) => setEtapaId(evento.target.value)}>
            {etapas.map((etapa) => (
              <option key={etapa.id} value={etapa.id}>
                {etapa.nome}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="editor-status-resultado">O que significa</Label>
          <select
            id="editor-status-resultado"
            className={CAMPO}
            value={resultado}
            disabled={jaEraInicial}
            onChange={(evento) => setResultado(evento.target.value as ResultadoDoStatus)}
          >
            {RESULTADOS.map((r) => (
              <option key={r} value={r}>
                {ROTULO_DO_RESULTADO[r]}
              </option>
            ))}
          </select>
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-2">{EXPLICACAO_DO_RESULTADO[resultado]}</p>
      </div>

      <label className={cn("flex items-start gap-2 text-sm", (jaEraInicial || resultado !== "andamento") && "text-muted-foreground")}>
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-primary"
          checked={inicial && resultado === "andamento"}
          disabled={jaEraInicial || resultado !== "andamento"}
          onChange={(evento) => setInicial(evento.target.checked)}
        />
        <span>
          Status inicial: a licitação aprovada entra aqui.
          <span className="block text-xs text-muted-foreground">
            {jaEraInicial
              ? "Para trocar, marque outro status como inicial."
              : resultado !== "andamento"
                ? "Só um status em andamento pode ser o inicial."
                : "Só existe um; ao marcar este, o atual deixa de ser."}
          </span>
        </span>
      </label>

      <div className="grid gap-1.5">
        <Label htmlFor="editor-status-acao">Próxima ação padrão (opcional)</Label>
        <Input
          id="editor-status-acao"
          value={acao}
          onChange={(evento) => setAcao(evento.target.value)}
          maxLength={200}
          placeholder="O que fazer quando a licitação chega aqui"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_7rem]">
        <div className="grid gap-1.5">
          <Label htmlFor="editor-status-prazo">Prazo padrão da ação</Label>
          <select id="editor-status-prazo" className={CAMPO} value={prazoTipo} onChange={(evento) => setPrazoTipo(evento.target.value as TipoDePrazo | "")}>
            <option value="">Sem prazo padrão</option>
            {TIPOS_DE_PRAZO.map((tipo) => (
              <option key={tipo} value={tipo}>
                {ROTULO_DO_PRAZO[tipo]}
              </option>
            ))}
          </select>
        </div>
        {prazoTipo ? (
          <div className="grid gap-1.5">
            <Label htmlFor="editor-status-dias">Dias</Label>
            <Input
              id="editor-status-dias"
              type="number"
              inputMode="numeric"
              min={1}
              max={365}
              step={1}
              required
              value={prazoDias}
              onChange={(evento) => setPrazoDias(evento.target.value)}
              className="h-9"
            />
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground sm:col-span-2">
          Dias úteis pulam sábado e domingo; feriados não entram na conta.
          {status && status.cartoes > 0
            ? ` ${status.cartoes === 1 ? "A licitação que já está" : `As ${status.cartoes} licitações que já estão`} neste status ${status.cartoes === 1 ? "mantém" : "mantêm"} o prazo atual; a regra nova vale para as próximas.`
            : ""}
        </p>
      </div>

      <Rodape ocupado={ocupado} rotulo={status ? "Salvar" : "Criar status"} desabilitado={nome.trim() === "" || !prazoValido} aoCancelar={aoCancelar} />
    </form>
  );
}

function ApagarStatus({
  etapas,
  status,
  ocupado,
  executar,
  aoCancelar,
}: {
  etapas: EtapaConfigurada[];
  status: StatusConfigurado;
  ocupado: boolean;
  executar: Executar;
  aoCancelar: () => void;
}) {
  const [destino, setDestino] = useState("");
  const motivo = motivoParaNaoApagarStatus(etapas, status);
  if (motivo) {
    return (
      <div className="grid gap-4">
        <DialogHeader>
          <DialogTitle>“{status.nome}” não pode ser apagado</DialogTitle>
          <DialogDescription>{motivo}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button type="button" size="lg" onClick={aoCancelar}>
            Entendi
          </Button>
        </DialogFooter>
      </div>
    );
  }
  const temLicitacoes = status.cartoes > 0;
  return (
    <form
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        executar(() => excluirStatus({ id: status.id, destino: destino || null }), `Status “${status.nome}” apagado.`);
      }}
    >
      <DialogHeader>
        <DialogTitle>Apagar o status “{status.nome}”?</DialogTitle>
        <DialogDescription>
          {temLicitacoes
            ? `Este status tem ${licitacoes(status.cartoes)}. Escolha para qual status ${status.cartoes === 1 ? "ela vai" : "elas vão"}: nenhuma licitação fica sem etapa.`
            : "Nenhuma licitação está neste status. Ele some do quadro."}
        </DialogDescription>
      </DialogHeader>
      {temLicitacoes ? (
        <div className="grid gap-1.5">
          <Label htmlFor="editor-destino-status">Mover as licitações para</Label>
          <select id="editor-destino-status" className={CAMPO} value={destino} onChange={(evento) => setDestino(evento.target.value)} required>
            <option value="">Escolher…</option>
            {etapas
              .filter((etapa) => etapa.status.some((s) => s.id !== status.id))
              .map((etapa) => (
                <optgroup key={etapa.id} label={etapa.nome}>
                  {etapa.status
                    .filter((s) => s.id !== status.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nome}
                      </option>
                    ))}
                </optgroup>
              ))}
          </select>
          <p className="text-xs text-muted-foreground">Elas recebem a próxima ação e o prazo padrão do status escolhido.</p>
        </div>
      ) : null}
      <Rodape ocupado={ocupado} rotulo={temLicitacoes ? "Mover e apagar" : "Apagar"} perigo desabilitado={temLicitacoes && !destino} aoCancelar={aoCancelar} />
    </form>
  );
}

function ApagarColuna({
  etapas,
  etapa,
  ocupado,
  executar,
  aoCancelar,
}: {
  etapas: EtapaConfigurada[];
  etapa: EtapaConfigurada;
  ocupado: boolean;
  executar: Executar;
  aoCancelar: () => void;
}) {
  const [destino, setDestino] = useState("");
  const outras = etapas.filter((e) => e.id !== etapa.id);
  const temStatus = etapa.status.length > 0;
  const cartoes = cartoesDaEtapa(etapa);
  return (
    <form
      className="grid gap-4"
      onSubmit={(evento) => {
        evento.preventDefault();
        executar(() => excluirEtapa({ id: etapa.id, destino: destino || null }), `Coluna “${etapa.nome}” apagada.`);
      }}
    >
      <DialogHeader>
        <DialogTitle>Apagar a coluna “{etapa.nome}”?</DialogTitle>
        <DialogDescription>
          {temStatus
            ? `Esta coluna tem ${etapa.status.length === 1 ? "1 status" : `${etapa.status.length} status`}${cartoes > 0 ? `, com ${licitacoes(cartoes)}` : ""}. Escolha a coluna que vai recebê-los: os status e as licitações continuam no quadro.`
            : "A coluna está vazia. Ela some do quadro."}
        </DialogDescription>
      </DialogHeader>
      {temStatus ? (
        <div className="grid gap-1.5">
          <Label htmlFor="editor-destino-coluna">Mover os status para</Label>
          <select id="editor-destino-coluna" className={CAMPO} value={destino} onChange={(evento) => setDestino(evento.target.value)} required>
            <option value="">Escolher…</option>
            {outras.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <Rodape ocupado={ocupado} rotulo={temStatus ? "Mover e apagar" : "Apagar"} perigo desabilitado={temStatus && !destino} aoCancelar={aoCancelar} />
    </form>
  );
}

function Setas({ nome, primeiro, ultimo, ocupado, aoMover }: { nome: string; primeiro: boolean; ultimo: boolean; ocupado: boolean; aoMover: (passo: -1 | 1) => void }) {
  return (
    <div className="flex shrink-0">
      <Button type="button" variant="ghost" size="icon-sm" disabled={ocupado || primeiro} onClick={() => aoMover(-1)} aria-label={`Subir ${nome}`} title="Subir">
        <ArrowUp aria-hidden />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" disabled={ocupado || ultimo} onClick={() => aoMover(1)} aria-label={`Descer ${nome}`} title="Descer">
        <ArrowDown aria-hidden />
      </Button>
    </div>
  );
}

/**
 * Editor do quadro: colunas e, dentro delas, os status. Cada mudança é gravada na hora pelo
 * banco, que recusa o que deixaria uma licitação sem etapa. Quem não é o responsável pela
 * empresa só consulta.
 */
export function EditorDoQuadro({ etapas: doServidor, podeEditar }: { etapas: EtapaConfigurada[]; podeEditar: boolean }) {
  const [ocupado, iniciar] = useTransition();
  const [janela, setJanela] = useState<Janela | null>(null);
  // As setas mudam a ordem na hora; se o servidor recusar, a lista volta ao que era.
  const [etapas, mostrarOrdem] = useOptimistic(doServidor, reordenar);

  const naJanela: Executar = (acao, mensagem) =>
    iniciar(async () => {
      const resultado = await acao();
      if (!resultado.ok) {
        toast.error(resultado.erro);
        return;
      }
      toast.success(mensagem);
      setJanela(null);
    });
  const mudarOrdem = (ordem: Reordenacao, acao: () => Promise<ResultadoDoEditor>) =>
    iniciar(async () => {
      mostrarOrdem(ordem);
      const resultado = await acao();
      if (!resultado.ok) toast.error(resultado.erro);
    });
  const fechar = () => setJanela(null);
  // Uma chave por janela aberta, para o formulário começar sempre com os dados certos.
  const chave = janela
    ? `${janela.tipo}:${"etapa" in janela ? (janela.etapa?.id ?? "nova") : ""}:${"status" in janela ? (janela.status?.id ?? "novo") : ""}:${"etapaId" in janela ? janela.etapaId : ""}`
    : "";

  return (
    <>
      <ol className="flex flex-col gap-4" data-testid="editor-do-quadro">
        {etapas.map((etapa, posicao) => {
          const cartoes = cartoesDaEtapa(etapa);
          return (
            <li key={etapa.id} className="rounded-xl border bg-card" data-testid="coluna-do-editor" data-coluna={etapa.nome}>
              <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b px-3 py-2.5">
                {podeEditar ? (
                  <Setas
                    nome={`a coluna ${etapa.nome}`}
                    primeiro={posicao === 0}
                    ultimo={posicao === etapas.length - 1}
                    ocupado={ocupado}
                    aoMover={(passo) => {
                      const nova = trocarDeLugar(etapas, posicao, passo);
                      if (!nova) return;
                      const ids = nova.map((e) => e.id);
                      mudarOrdem({ etapaId: null, ids }, () => ordenarEtapas({ ids }));
                    }}
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <h2 className="font-semibold break-words">{etapa.nome}</h2>
                  <p className="text-xs text-muted-foreground">
                    {etapa.status.length === 1 ? "1 status" : `${etapa.status.length} status`} · {licitacoes(cartoes)}
                  </p>
                </div>
                {podeEditar ? (
                  <div className="flex shrink-0 gap-1">
                    <Button type="button" variant="outline" size="sm" disabled={ocupado} onClick={() => setJanela({ tipo: "coluna", etapa })} aria-label={`Renomear a coluna ${etapa.nome}`}>
                      <Pencil aria-hidden />
                      Renomear
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={ocupado || (etapas.length === 1 && etapa.status.length > 0)}
                      onClick={() => setJanela({ tipo: "apagar-coluna", etapa })}
                      aria-label={`Apagar a coluna ${etapa.nome}`}
                      title={etapas.length === 1 && etapa.status.length > 0 ? "Crie outra coluna antes de apagar esta" : "Apagar a coluna"}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                ) : null}
              </header>

              {etapa.status.length === 0 ? (
                <p className="px-3 py-3 text-sm text-muted-foreground">Nenhum status nesta coluna: ela aparece vazia no quadro e não recebe licitações.</p>
              ) : (
                <ul className="divide-y">
                  {etapa.status.map((status, indice) => {
                    const padrao = descreverPadrao(status);
                    return (
                      <li key={status.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2" data-testid="status-do-editor" data-status={status.nome}>
                        {podeEditar ? (
                          <Setas
                            nome={`o status ${status.nome}`}
                            primeiro={indice === 0}
                            ultimo={indice === etapa.status.length - 1}
                            ocupado={ocupado}
                            aoMover={(passo) => {
                              const nova = trocarDeLugar(etapa.status, indice, passo);
                              if (!nova) return;
                              const ids = nova.map((s) => s.id);
                              mudarOrdem({ etapaId: etapa.id, ids }, () => ordenarStatus({ etapaId: etapa.id, ids }));
                            }}
                          />
                        ) : null}
                        <div className="min-w-0 flex-1 basis-48">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
                            <span className="break-words">{status.nome}</span>
                            {status.inicial ? <Badge>Inicial</Badge> : null}
                            {status.resultado !== "andamento" ? <Badge variant="secondary">{ROTULO_DO_RESULTADO[status.resultado]}</Badge> : null}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {padrao ?? "Sem ação nem prazo padrão"}
                            {status.cartoes > 0 ? ` · ${licitacoes(status.cartoes)}` : ""}
                          </p>
                        </div>
                        {podeEditar ? (
                          <div className="flex shrink-0 gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              disabled={ocupado}
                              onClick={() => setJanela({ tipo: "status", etapaId: etapa.id, status })}
                              aria-label={`Editar o status ${status.nome}`}
                              title="Editar"
                            >
                              <Pencil aria-hidden />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              disabled={ocupado}
                              onClick={() => setJanela({ tipo: "apagar-status", status })}
                              aria-label={`Apagar o status ${status.nome}`}
                              title="Apagar"
                            >
                              <Trash2 aria-hidden />
                            </Button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}

              {podeEditar ? (
                <div className="border-t px-3 py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={ocupado}
                    onClick={() => setJanela({ tipo: "status", etapaId: etapa.id, status: null })}
                    aria-label={`Novo status na coluna ${etapa.nome}`}
                  >
                    <Plus aria-hidden />
                    Novo status
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>

      {podeEditar ? (
        <div className="mt-4">
          <Button type="button" variant="outline" size="lg" disabled={ocupado} onClick={() => setJanela({ tipo: "coluna", etapa: null })}>
            <Plus aria-hidden />
            Nova coluna
          </Button>
        </div>
      ) : null}

      <Dialog open={janela !== null} onOpenChange={(aberta) => (aberta || ocupado ? null : fechar())}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg" data-testid="janela-do-editor">
          {janela?.tipo === "coluna" ? <FormularioDaColuna key={chave} etapa={janela.etapa} ocupado={ocupado} executar={naJanela} aoCancelar={fechar} /> : null}
          {janela?.tipo === "status" ? (
            <FormularioDoStatus key={chave} etapas={etapas} etapaId={janela.etapaId} status={janela.status} ocupado={ocupado} executar={naJanela} aoCancelar={fechar} />
          ) : null}
          {janela?.tipo === "apagar-status" ? (
            <ApagarStatus key={chave} etapas={etapas} status={janela.status} ocupado={ocupado} executar={naJanela} aoCancelar={fechar} />
          ) : null}
          {janela?.tipo === "apagar-coluna" ? (
            <ApagarColuna key={chave} etapas={etapas} etapa={janela.etapa} ocupado={ocupado} executar={naJanela} aoCancelar={fechar} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
