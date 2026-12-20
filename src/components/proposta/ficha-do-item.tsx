"use client";

import { CircleAlert, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ProdutoDaProposta } from "@/lib/dados/proposta";
import { formatarDataHora, formatarMoeda } from "@/lib/formato";
import { precoParaCampo } from "@/lib/formato-cliente";
import {
  lerQuantidade,
  lerValorDaProposta,
  totalDoItem,
  type Conferencia,
  type ItemDaProposta,
  type ValorLido,
} from "@/lib/proposta/conferir";
import type { RegistroNoPortal } from "@/lib/proposta/portal";
import { cn } from "@/lib/utils";

/** Os campos que a pessoa altera na ficha. */
export type CamposDoItem = Partial<
  Pick<ItemDaProposta, "entra" | "marcaFabricante" | "modelo" | "quantidadeOfertada" | "valorUnitario" | "valorFinalMinimo">
>;

const quantidadeParaCampo = (valor: number | null) =>
  valor === null ? "" : valor.toLocaleString("pt-BR", { maximumFractionDigits: 4 });

function Rotulo({ para, children }: { para: string; children: React.ReactNode }) {
  return (
    <label htmlFor={para} className="text-xs font-medium text-muted-foreground">
      {children}
    </label>
  );
}

/** Campo de texto que salva ao sair (ou no Enter). */
function CampoDeTexto({
  id,
  rotulo,
  valor,
  falta,
  desabilitado,
  aoSalvar,
}: {
  id: string;
  rotulo: string;
  valor: string | null;
  falta: boolean;
  desabilitado: boolean;
  aoSalvar: (valor: string | null) => void;
}) {
  return (
    <div className="grid gap-1">
      <Rotulo para={id}>{rotulo}</Rotulo>
      <Input
        id={id}
        key={valor ?? ""}
        defaultValue={valor ?? ""}
        maxLength={200}
        disabled={desabilitado}
        aria-invalid={falta || undefined}
        className="h-9"
        onKeyDown={(evento) => {
          if (evento.key === "Enter") evento.currentTarget.blur();
        }}
        onBlur={(evento) => {
          const novo = evento.target.value.trim() || null;
          if (novo !== valor) aoSalvar(novo);
        }}
      />
    </div>
  );
}

/** Campo de número (valor em reais ou quantidade). Guarda o erro de digitação até a pessoa corrigir. */
function CampoDeNumero({
  id,
  rotulo,
  valor,
  texto,
  ler,
  falta,
  desabilitado,
  aoSalvar,
}: {
  id: string;
  rotulo: string;
  valor: number | null;
  texto: string;
  ler: (texto: string) => ValorLido;
  falta: boolean;
  desabilitado: boolean;
  aoSalvar: (valor: number | null) => void;
}) {
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="grid content-start gap-1">
      <Rotulo para={id}>{rotulo}</Rotulo>
      <Input
        id={id}
        key={texto}
        defaultValue={texto}
        inputMode="decimal"
        disabled={desabilitado}
        aria-invalid={falta || erro !== null || undefined}
        className="h-9 text-right tabular-nums"
        onKeyDown={(evento) => {
          if (evento.key === "Enter") evento.currentTarget.blur();
        }}
        onBlur={(evento) => {
          const lido = ler(evento.target.value);
          if ("erro" in lido) {
            setErro(lido.erro);
            return;
          }
          setErro(null);
          if (lido.valor !== valor) aoSalvar(lido.valor);
        }}
      />
      {erro ? <p className="text-xs text-destructive">{erro}</p> : null}
    </div>
  );
}

const ROTULO_DA_ORIGEM: Record<string, string> = {
  manual: "Incluído à mão",
  grupo: "Completa o grupo (não fornecemos)",
  planilha: "Veio da planilha",
};

/** A ficha de um item da proposta, com os mesmos campos que o portal pede. */
export function FichaDoItem({
  item,
  lote,
  produto,
  conferencias,
  noPortal,
  somenteLeitura,
  salvando,
  aoSalvar,
  aoTirar,
  aoEscolherProduto,
  aoAtualizarPeloCatalogo,
  aoAtualizarPeloEdital,
}: {
  item: ItemDaProposta;
  lote: string | null;
  produto: ProdutoDaProposta | undefined;
  conferencias: Conferencia[];
  /** O último aviso da extensão sobre este item no portal, se houver. */
  noPortal?: RegistroNoPortal;
  somenteLeitura: boolean;
  salvando: boolean;
  aoSalvar: (campos: CamposDoItem) => void;
  aoTirar: () => void;
  aoEscolherProduto: () => void;
  aoAtualizarPeloCatalogo: () => void;
  aoAtualizarPeloEdital: () => void;
}) {
  const parado = somenteLeitura || salvando;
  const tem = (tipo: Conferencia["tipo"]) => conferencias.some((c) => c.tipo === tipo);
  const erros = conferencias.filter((c) => c.gravidade === "erro");
  const avisos = conferencias.filter((c) => c.gravidade === "aviso");
  const total = totalDoItem(item);
  const base = `item-${item.numero}`;

  return (
    <article
      data-testid={base}
      data-entra={item.entra}
      className={cn(
        "rounded-xl border bg-card p-4",
        item.entra && erros.length > 0 && "border-destructive/60",
        !item.entra && "bg-muted/40",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={item.entra}
            disabled={parado}
            data-testid={`${base}-entra`}
            onChange={(evento) => aoSalvar({ entra: evento.target.checked })}
          />
          Item {item.numero}
        </label>
        <span className={cn("text-xs", item.entra ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
          {item.entra ? "Entra na proposta" : "Fora da proposta"}
        </span>
        {lote ? <Badge variant="outline">Lote {lote}</Badge> : null}
        {item.nivel === "compativel" ? <Badge variant="secondary">Compatível</Badge> : null}
        {item.nivel === "verificar" ? <Badge variant="outline">A verificar</Badge> : null}
        {ROTULO_DA_ORIGEM[item.origem] ? <Badge variant="outline">{ROTULO_DA_ORIGEM[item.origem]}</Badge> : null}
        {item.exclusivoMeEpp ? <Badge variant="outline">Exclusivo ME/EPP</Badge> : null}
        {item.entra && noPortal ? (
          <Badge
            variant={noPortal.situacao === "confere" ? "secondary" : "outline"}
            className={cn(
              // O texto traz data e nome: no celular precisa quebrar de linha.
              "h-auto max-w-full shrink text-left whitespace-normal",
              noPortal.situacao !== "confere" && "border-amber-500 text-amber-800 dark:text-amber-300",
            )}
            data-testid={`${base}-no-portal`}
            data-situacao={noPortal.situacao}
          >
            {noPortal.situacao === "confere"
              ? `No portal: ${noPortal.como === "conferido" ? "conferido" : "gravado"} em ${formatarDataHora(noPortal.em)}${noPortal.pessoa ? ` (${noPortal.pessoa})` : ""}`
              : noPortal.situacao === "proposta_mudou"
                ? "Mudou aqui depois do cadastro no portal"
                : `Mudou no portal (visto em ${formatarDataHora(noPortal.em)})`}
          </Badge>
        ) : null}
        <span className="ml-auto flex items-center gap-2">
          {salvando ? <span className="text-xs text-muted-foreground">Salvando…</span> : null}
          {somenteLeitura ? null : (
            <Button variant="ghost" size="sm" disabled={parado} onClick={aoTirar} data-testid={`${base}-tirar`}>
              <Trash2 aria-hidden />
              Tirar da proposta
            </Button>
          )}
        </span>
      </div>

      <p className="mt-2 text-sm break-words">{item.descricao}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        No edital: {item.quantidade === null ? "quantidade não informada" : `${quantidadeParaCampo(item.quantidade)} ${item.unidade ?? ""}`.trim()}
        {" · "}
        {item.valorEstimado !== null && item.valorEstimado > 0
          ? `estimado ${formatarMoeda(item.valorEstimado)} por unidade`
          : "sem valor estimado (confira no edital)"}
      </p>

      {!somenteLeitura && tem("edital_mudou") ? (
        <Button variant="outline" size="sm" className="mt-2" disabled={parado} onClick={aoAtualizarPeloEdital} data-testid={`${base}-pelo-edital`}>
          <RefreshCw aria-hidden />
          Atualizar pelo edital
        </Button>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Produto:</span>
        {produto ? (
          <span className="min-w-0 break-words">
            <span className="font-medium">{produto.codigo}</span> · {produto.nome}
          </span>
        ) : (
          <span className="text-muted-foreground">
            {item.origem === "grupo" ? "nenhum (item que a empresa não fornece)" : "nenhum do catálogo"}
          </span>
        )}
        {somenteLeitura ? null : (
          <Button variant="outline" size="sm" disabled={parado} onClick={aoEscolherProduto} data-testid={`${base}-produto`}>
            {produto ? "Trocar" : "Escolher produto"}
          </Button>
        )}
        {!somenteLeitura && tem("catalogo_mudou") ? (
          <Button variant="outline" size="sm" disabled={parado} onClick={aoAtualizarPeloCatalogo}>
            <RefreshCw aria-hidden />
            Atualizar pelo catálogo
          </Button>
        ) : null}
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_7.5rem_9rem_9rem_9rem]">
        <CampoDeTexto
          id={`${base}-marca`}
          rotulo="Marca/Fabricante"
          valor={item.marcaFabricante}
          falta={tem("sem_marca")}
          desabilitado={parado}
          aoSalvar={(valor) => aoSalvar({ marcaFabricante: valor })}
        />
        <CampoDeTexto
          id={`${base}-modelo`}
          rotulo="Modelo/Versão"
          valor={item.modelo}
          falta={tem("sem_modelo")}
          desabilitado={parado}
          aoSalvar={(valor) => aoSalvar({ modelo: valor })}
        />
        <CampoDeNumero
          id={`${base}-quantidade`}
          rotulo="Quantidade ofertada"
          valor={item.quantidadeOfertada}
          texto={quantidadeParaCampo(item.quantidadeOfertada)}
          ler={lerQuantidade}
          falta={tem("sem_quantidade")}
          desabilitado={parado}
          aoSalvar={(valor) => aoSalvar({ quantidadeOfertada: valor })}
        />
        <CampoDeNumero
          id={`${base}-valor`}
          rotulo="Valor unitário (R$)"
          valor={item.valorUnitario}
          texto={precoParaCampo(item.valorUnitario)}
          ler={lerValorDaProposta}
          falta={tem("sem_valor")}
          desabilitado={parado}
          aoSalvar={(valor) => aoSalvar({ valorUnitario: valor })}
        />
        <CampoDeNumero
          id={`${base}-minimo`}
          rotulo="Valor final mínimo (R$)"
          valor={item.valorFinalMinimo}
          texto={precoParaCampo(item.valorFinalMinimo)}
          ler={lerValorDaProposta}
          falta={tem("piso_acima_do_valor")}
          desabilitado={parado}
          aoSalvar={(valor) => aoSalvar({ valorFinalMinimo: valor })}
        />
        <div className="grid content-start gap-1">
          <span className="text-xs font-medium text-muted-foreground">Total do item</span>
          <span className="flex h-9 items-center justify-end text-sm font-medium tabular-nums" data-testid={`${base}-total`}>
            {item.entra && total > 0 ? formatarMoeda(total) : "—"}
          </span>
        </div>
      </div>

      {erros.length > 0 || avisos.length > 0 ? (
        <ul className="mt-3 grid gap-1 text-sm" data-testid={`${base}-conferencias`}>
          {erros.map((c) => (
            <li key={c.tipo} className="flex items-start gap-1.5 text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {c.texto}
            </li>
          ))}
          {avisos.map((c) => (
            <li key={c.tipo} className="flex items-start gap-1.5 text-amber-700 dark:text-amber-400">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {c.texto}
            </li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
