import { Gavel } from "lucide-react";

import { AVISO_DE_PLATAFORMA_DEDUZIDA, plataformaDaDisputa, type DadosDaPlataforma } from "@/lib/plataforma";
import { cn } from "@/lib/utils";

/**
 * Plataforma em que a disputa acontece, para o canto dos cartões de Oportunidades e da Busca.
 * - Com o link informado ao PNCP: o nome da plataforma (ou o endereço, se não for conhecida).
 * - Sem link, com regra por quem publicou: a plataforma deduzida e o aviso "confira no edital".
 * - Sem link e sem regra: "Publicada por X". Sem nada: "Plataforma não informada".
 * O sistema nunca chuta: toda dedução vem marcada.
 */
export function PlataformaDaDisputa({ className, ...dados }: DadosDaPlataforma & { className?: string }) {
  const plataforma = plataformaDaDisputa(dados);
  const icone = <Gavel className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />;

  if (!plataforma) {
    return (
      <span
        className={cn("flex items-center gap-1 text-muted-foreground", className)}
        title="O órgão não informou ao PNCP em que portal a disputa acontece. Confira no edital."
        data-testid="plataforma"
        data-plataforma="nao_informada"
      >
        {icone}
        Plataforma não informada
      </span>
    );
  }

  if (plataforma.tipo === "publicada_por") {
    return (
      <span
        className={cn("flex min-w-0 items-center gap-1 text-muted-foreground", className)}
        title={`O órgão não informou ao PNCP o portal da disputa. Quem enviou a licitação ao PNCP foi ${plataforma.publicadoPor}, que nem sempre é onde a disputa acontece. Confira no edital.`}
        data-testid="plataforma"
        data-plataforma="publicada_por"
      >
        {icone}
        <span className="truncate">Publicada por {plataforma.publicadoPor}</span>
      </span>
    );
  }

  if (plataforma.tipo === "deduzida") {
    return (
      <span
        className={cn("flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5", className)}
        title={`Plataforma deduzida de quem publicou a licitação no PNCP (${plataforma.publicadoPor}). O órgão não informou o portal da disputa: confira no edital.`}
        data-testid="plataforma"
        data-plataforma="deduzida"
      >
        <span className="flex min-w-0 items-center gap-1 font-medium">
          {icone}
          <span className="sr-only">Plataforma da disputa, deduzida: </span>
          <span className="truncate">{plataforma.nome}</span>
        </span>
        <span className="text-xs text-muted-foreground">{AVISO_DE_PLATAFORMA_DEDUZIDA}</span>
      </span>
    );
  }

  return (
    <span
      className={cn("flex min-w-0 items-center gap-1 font-medium", className)}
      title={
        plataforma.conhecida
          ? `Plataforma da disputa: ${plataforma.nome}`
          : `Endereço do portal da disputa informado ao PNCP: ${plataforma.endereco}`
      }
      data-testid="plataforma"
      data-plataforma="link"
    >
      {icone}
      <span className="sr-only">Plataforma da disputa: </span>
      <span className="truncate">{plataforma.nome}</span>
    </span>
  );
}
