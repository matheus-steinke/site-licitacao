"use client";

import { ExternalLink, FolderOpen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ChatDoPregao } from "@/components/monitoramento/chat-do-pregao";
import { LinhaDoTempoDoCartao } from "@/components/quadro/linha-do-tempo";
import type { CamposEditaveis } from "@/components/quadro/quadro";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { SITUACOES } from "@/lib/licitacao";
import { formatarDataHora, formatarDiaSemana, formatarMoeda } from "@/lib/formato";
import { precoParaCampo } from "@/lib/formato-cliente";
import {
  diaCompleto,
  estadoDoPrazo,
  lerValorEmReais,
  mostraDadosDaAta,
  opcoesDeAdiamento,
  type CartaoDoQuadro,
  type EtapaDoQuadro,
  type PessoaDaEmpresa,
} from "@/lib/quadro/cartoes";
import { cn } from "@/lib/utils";

const CAMPO =
  "h-9 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

function Rotulo({ para, children }: { para: string; children: React.ReactNode }) {
  return (
    <label htmlFor={para} className="text-xs font-medium text-muted-foreground">
      {children}
    </label>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  if (!children) return null;
  return (
    <>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}

const DATAS_DA_ATA = [
  { campo: "ataAssinatura", id: "painel-ata-assinatura", rotulo: "Assinatura da ata", salvo: "Assinatura da ata", apagado: "Data de assinatura apagada." },
  { campo: "ataRenovacao", id: "painel-ata-renovacao", rotulo: "Renovação da ata", salvo: "Renovação da ata", apagado: "Data de renovação apagada." },
  { campo: "ataVigencia", id: "painel-ata-vigencia", rotulo: "Ata vigente até", salvo: "Ata vigente até", apagado: "Data de vigência apagada." },
] as const;

/** Valor ganho, em reais. Guarda o erro de digitação até a pessoa corrigir. */
function CampoDeValor({ valor, salvando, aoSalvar }: { valor: number | null; salvando: boolean; aoSalvar: (valor: number | null) => void }) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="grid gap-1">
      <Rotulo para="painel-valor-ganho">Valor ganho (R$)</Rotulo>
      <Input
        id="painel-valor-ganho"
        inputMode="decimal"
        defaultValue={precoParaCampo(valor)}
        disabled={salvando}
        placeholder="0,00"
        aria-invalid={erro !== null}
        aria-describedby={erro ? "painel-valor-ganho-erro" : undefined}
        className="h-9"
        onKeyDown={(evento) => {
          if (evento.key === "Enter") evento.currentTarget.blur();
        }}
        onBlur={(evento) => {
          const lido = lerValorEmReais(evento.target.value);
          if ("erro" in lido) {
            setErro(lido.erro);
            return;
          }
          setErro(null);
          if (lido.valor !== valor) aoSalvar(lido.valor);
        }}
      />
      {erro ? (
        <p id="painel-valor-ganho-erro" className="text-xs text-destructive">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

/** Painel lateral do cartão: muda status, responsável, próxima ação, prazo, valor ganho, datas da ata e observações, e mostra o chat do pregão e a licitação. */
export function PainelDoCartao({
  cartao,
  etapas,
  pessoas,
  cnpjDaEmpresa,
  hoje,
  salvando,
  aoFechar,
  aoMover,
  aoEditar,
}: {
  cartao: CartaoDoQuadro | null;
  etapas: EtapaDoQuadro[];
  pessoas: PessoaDaEmpresa[];
  cnpjDaEmpresa: string | null;
  hoje: string;
  salvando: boolean;
  aoFechar: () => void;
  aoMover: (statusId: string) => void;
  aoEditar: (campos: CamposEditaveis, mensagem: string) => void;
}) {
  const vencido = cartao ? estadoDoPrazo(cartao.prazoAcao, hoje) === "vencido" : false;
  return (
    <Sheet open={cartao !== null} onOpenChange={(aberto) => (aberto ? null : aoFechar())}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-md" data-testid="painel-do-cartao">
        {cartao ? (
          <>
            <SheetHeader className="pr-12">
              <SheetTitle className="text-base leading-snug">{cartao.orgao}</SheetTitle>
              <SheetDescription>
                {cartao.codigo} · {cartao.municipio ? `${cartao.municipio}/` : ""}
                {cartao.uf}
              </SheetDescription>
            </SheetHeader>

            <div className="grid gap-3 px-4 pb-4">
              <div className="grid gap-1">
                <Rotulo para="painel-status">{salvando ? "Salvando…" : "Status"}</Rotulo>
                <select
                  id="painel-status"
                  className={CAMPO}
                  value={cartao.statusId}
                  disabled={salvando}
                  onChange={(evento) => aoMover(evento.target.value)}
                >
                  {etapas
                    .filter((etapa) => etapa.status.length > 0)
                    .map((etapa) => (
                      <optgroup key={etapa.id} label={etapa.nome}>
                        {etapa.status.map((status) => (
                          <option key={status.id} value={status.id}>
                            {status.nome}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                </select>
              </div>

              <div className="grid gap-1">
                <Rotulo para="painel-responsavel">Responsável</Rotulo>
                <select
                  id="painel-responsavel"
                  className={CAMPO}
                  value={cartao.responsavelId ?? ""}
                  disabled={salvando}
                  onChange={(evento) => {
                    const id = evento.target.value || null;
                    const nome = pessoas.find((pessoa) => pessoa.id === id)?.nome;
                    aoEditar({ responsavelId: id }, nome ? `Responsável: ${nome}.` : "Cartão sem responsável.");
                  }}
                >
                  <option value="">Sem responsável</option>
                  {pessoas.map((pessoa) => (
                    <option key={pessoa.id} value={pessoa.id}>
                      {pessoa.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-1">
                <Rotulo para="painel-acao">Próxima ação</Rotulo>
                <Input
                  id="painel-acao"
                  key={`${cartao.id}:${cartao.proximaAcao ?? ""}`}
                  defaultValue={cartao.proximaAcao ?? ""}
                  maxLength={500}
                  disabled={salvando}
                  placeholder="O que falta fazer"
                  className="h-9"
                  onKeyDown={(evento) => {
                    if (evento.key === "Enter") evento.currentTarget.blur();
                  }}
                  onBlur={(evento) => {
                    const nova = evento.target.value.trim() || null;
                    if (nova !== cartao.proximaAcao) aoEditar({ proximaAcao: nova }, nova ? "Próxima ação salva." : "Próxima ação apagada.");
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1">
                  <Rotulo para="painel-prazo">Prazo da ação{vencido ? " (vencido)" : ""}</Rotulo>
                  <input
                    id="painel-prazo"
                    type="date"
                    key={`${cartao.id}:${cartao.prazoAcao ?? ""}`}
                    defaultValue={cartao.prazoAcao ?? ""}
                    disabled={salvando}
                    className={cn(CAMPO, vencido && "border-destructive text-destructive")}
                    onBlur={(evento) => {
                      const novo = evento.target.value || null;
                      if (novo !== cartao.prazoAcao) aoEditar({ prazoAcao: novo }, novo ? `Prazo: ${diaCompleto(novo)}.` : "Cartão sem prazo.");
                    }}
                  />
                </div>
                <div className="grid gap-1">
                  <Rotulo para="painel-adiar">Adiar o prazo</Rotulo>
                  <select
                    id="painel-adiar"
                    className={CAMPO}
                    value=""
                    disabled={salvando}
                    onChange={(evento) => {
                      const dia = evento.target.value;
                      if (dia) aoEditar({ prazoAcao: dia }, `Prazo: ${diaCompleto(dia)}.`);
                    }}
                  >
                    <option value="">Escolher…</option>
                    {opcoesDeAdiamento(cartao.prazoAcao, hoje).map((opcao) => (
                      <option key={opcao.dias} value={opcao.dia}>
                        {opcao.rotulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {mostraDadosDaAta(cartao) ? (
                <fieldset className="grid grid-cols-2 gap-2 border-t pt-3" data-testid="dados-da-ata">
                  <legend className="sr-only">Valor ganho e ata</legend>
                  <CampoDeValor
                    key={`${cartao.id}:${cartao.valorGanho ?? ""}`}
                    valor={cartao.valorGanho}
                    salvando={salvando}
                    aoSalvar={(valor) => aoEditar({ valorGanho: valor }, valor === null ? "Valor ganho apagado." : `Valor ganho: ${formatarMoeda(valor)}.`)}
                  />
                  {DATAS_DA_ATA.map(({ campo, id, rotulo, salvo, apagado }) => (
                    <div key={campo} className="grid gap-1">
                      <Rotulo para={id}>{rotulo}</Rotulo>
                      <input
                        id={id}
                        type="date"
                        key={`${cartao.id}:${cartao[campo] ?? ""}`}
                        defaultValue={cartao[campo] ?? ""}
                        disabled={salvando}
                        className={CAMPO}
                        onBlur={(evento) => {
                          const nova = evento.target.value || null;
                          if (nova !== cartao[campo]) aoEditar({ [campo]: nova }, nova ? `${salvo}: ${diaCompleto(nova)}.` : apagado);
                        }}
                      />
                    </div>
                  ))}
                </fieldset>
              ) : null}

              <div className="grid gap-1">
                <Rotulo para="painel-observacoes">Observações</Rotulo>
                <Textarea
                  id="painel-observacoes"
                  key={`${cartao.id}:${cartao.observacoes ?? ""}`}
                  defaultValue={cartao.observacoes ?? ""}
                  maxLength={4000}
                  rows={3}
                  disabled={salvando}
                  placeholder="Anotações sobre esta licitação"
                  onBlur={(evento) => {
                    const novas = evento.target.value.trim() || null;
                    if (novas !== cartao.observacoes) aoEditar({ observacoes: novas }, novas ? "Observações salvas." : "Observações apagadas.");
                  }}
                />
              </div>
            </div>

            <section className="border-t px-4 py-4" aria-labelledby="painel-proposta-titulo" data-testid="painel-proposta">
              <h3 id="painel-proposta-titulo" className="mb-2 text-xs font-medium text-muted-foreground">
                Proposta
              </h3>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm">
                  {cartao.proposta ? (
                    <>
                      <span className="font-medium">{cartao.proposta.situacao === "pronta" ? "Pronta" : "Rascunho"}</span>
                      {" · "}
                      {cartao.proposta.itens === 1 ? "1 item" : `${cartao.proposta.itens} itens`}
                      {cartao.proposta.itens > 0 ? ` · ${formatarMoeda(cartao.proposta.valorTotal)}` : ""}
                    </>
                  ) : (
                    <span className="text-muted-foreground">Ainda não preparada.</span>
                  )}
                  {cartao.proposta?.noPortal ? (
                    <span className="mt-0.5 block text-muted-foreground" data-testid="painel-proposta-no-portal">
                      No portal, pela extensão: {cartao.proposta.noPortal.conferem} de {cartao.proposta.itens}{" "}
                      {cartao.proposta.itens === 1 ? "item" : "itens"}
                      {cartao.proposta.noPortal.comAviso > 0
                        ? ` · ${cartao.proposta.noPortal.comAviso} ${cartao.proposta.noPortal.comAviso === 1 ? "pede" : "pedem"} atenção`
                        : ""}
                    </span>
                  ) : null}
                </p>
                <Link href={`/quadro/${cartao.id}/proposta`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  {cartao.proposta ? "Abrir proposta" : "Preparar proposta"}
                </Link>
              </div>
            </section>

            <section className="border-t px-4 py-4" aria-labelledby="painel-chat-titulo">
              <h3 id="painel-chat-titulo" className="mb-2 text-xs font-medium text-muted-foreground">
                Chat do pregão
              </h3>
              <ChatDoPregao
                key={cartao.id}
                oportunidadeId={cartao.id}
                cnpjDaEmpresa={cnpjDaEmpresa}
                className="max-h-[80dvh]"
                telaCheia={{ link: `/monitoramento?id=${cartao.id}&tela=cheia` }}
              />
            </section>

            <section className="border-t px-4 py-4" aria-labelledby="painel-linha-titulo">
              <h3 id="painel-linha-titulo" className="mb-2 text-xs font-medium text-muted-foreground">
                Linha do tempo no PNCP
              </h3>
              <LinhaDoTempoDoCartao key={cartao.id} oportunidadeId={cartao.id} cnpjDaEmpresa={cnpjDaEmpresa} />
            </section>

            <dl className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 border-t px-4 py-4 text-sm">
              <Dado rotulo="Disputa">
                {cartao.dataDisputa ? `${formatarDiaSemana(cartao.dataDisputa)} ${formatarDataHora(cartao.dataDisputa)}` : null}
              </Dado>
              <Dado rotulo="Modalidade">{cartao.modalidade}</Dado>
              <Dado rotulo="Situação no PNCP">{cartao.situacaoId !== 1 ? (SITUACOES[cartao.situacaoId] ?? "Alterada") : null}</Dado>
              <Dado rotulo="Itens compatíveis">{cartao.itensCompativeis > 0 ? String(cartao.itensCompativeis) : null}</Dado>
              <Dado rotulo="Objeto">{cartao.objeto}</Dado>
              <Dado rotulo="Controle PNCP">{cartao.controlePncp}</Dado>
            </dl>

            <div className="mt-auto flex flex-wrap gap-2 border-t px-4 py-4">
              <Link href={`/oportunidades/${cartao.id}`} className={buttonVariants({ size: "lg" })}>
                Abrir a licitação
              </Link>
              {cartao.linkDaPasta ? (
                <a href={cartao.linkDaPasta} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  <FolderOpen aria-hidden />
                  Pasta no Drive
                </a>
              ) : null}
              {cartao.linkDoPortal ? (
                <a href={cartao.linkDoPortal} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Portal da disputa
                  <ExternalLink aria-hidden />
                </a>
              ) : null}
              {cartao.linkPncp ? (
                <a href={cartao.linkPncp} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
                  Ver no PNCP
                  <ExternalLink aria-hidden />
                </a>
              ) : null}
            </div>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
