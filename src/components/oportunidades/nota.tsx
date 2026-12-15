import { Gauge } from "lucide-react";

import { explicarNota, formatarNota, ROTULO_DA_FAIXA, type NotaGravada } from "@/lib/nota/explicar";
import type { Faixa } from "@/lib/nota/nota";
import { cn } from "@/lib/utils";

const ESTILO: Record<Faixa, string> = {
  alta: "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200",
  revisar: "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200",
  descartar: "border-border bg-muted text-muted-foreground",
};

/**
 * "Nota 64 · alta": o quanto a licitação é do segmento da empresa (objeto, itens e edital).
 * Na lista só aparece quando a nota é alta ou revisar; a nota baixa fica para o detalhe.
 */
export function SeloDaNota({ nota, faixa, sempre = false }: { nota: number | null; faixa: Faixa | null; sempre?: boolean }) {
  if (nota === null || faixa === null) return null;
  if (faixa === "descartar" && !sempre) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium tabular-nums", ESTILO[faixa])}
      data-testid="selo-da-nota"
      title="Nota do segmento: o quanto esta licitação é do seu segmento, pelo objeto, pelos itens e pelo edital"
    >
      <Gauge className="size-3 shrink-0" aria-hidden />
      Nota {formatarNota(nota)} · {ROTULO_DA_FAIXA[faixa]}
    </span>
  );
}

function Pontos({ valor }: { valor: number | null }) {
  if (valor === null) return <span className="text-muted-foreground">—</span>;
  const texto = `${valor > 0 ? "+" : valor < 0 ? "−" : ""}${formatarNota(Math.abs(valor))}`;
  return (
    <span className={cn("font-medium", valor > 0 ? "text-emerald-700 dark:text-emerald-400" : valor < 0 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")}>
      {texto}
    </span>
  );
}

/** De onde veio cada ponto da nota. Não afirma nada sobre o edital além do que a leitura achou. */
export function ExplicacaoDaNota({ nota, segmento }: { nota: NotaGravada; segmento: string | null }) {
  const linhas = explicarNota(nota);
  return (
    <section aria-labelledby="titulo-nota" className="mb-6 rounded-xl border p-4" data-testid="explicacao-da-nota">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="titulo-nota" className="font-medium">
          Nota do segmento{segmento ? ` ${segmento}` : ""}
        </h2>
        <SeloDaNota nota={nota.nota} faixa={nota.faixa} sempre />
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Mede o quanto a licitação é do seu segmento, não se há um item que você vende.
        {nota.faixas ? ` Alta: ${formatarNota(nota.faixas.alta)} ou mais. Revisar: de ${formatarNota(nota.faixas.revisar)} a ${formatarNota(nota.faixas.alta)}.` : ""}
        {nota.faixa === "descartar" ? " Com nota baixa, a licitação aparece aqui pelos itens do seu catálogo." : ""}
      </p>
      <ul className="mt-3 divide-y text-sm">
        {linhas.map((linha, indice) => (
          <li key={indice} className="flex gap-3 py-2">
            <span className="w-12 shrink-0 text-right tabular-nums">
              <Pontos valor={linha.pontos} />
            </span>
            <span className="min-w-0">
              {linha.texto}
              {linha.detalhe ? <span className="block text-xs break-words text-muted-foreground">{linha.detalhe}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
