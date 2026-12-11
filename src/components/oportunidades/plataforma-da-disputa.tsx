import { Gavel } from "lucide-react";

import { plataformaDaDisputa } from "@/lib/plataforma";
import { cn } from "@/lib/utils";

/**
 * Plataforma em que a disputa acontece, para o canto dos cartões de Oportunidades e da Busca.
 * Sai do link que o órgão informa ao PNCP; sem link, diz que não foi informada (nunca chuta).
 */
export function PlataformaDaDisputa({ link, className }: { link: string | null; className?: string }) {
  const plataforma = plataformaDaDisputa(link);
  if (!plataforma) {
    return (
      <span
        className={cn("flex items-center gap-1 text-muted-foreground", className)}
        title="O órgão não informou ao PNCP em que portal a disputa acontece. Confira no edital."
        data-testid="plataforma"
      >
        <Gavel className="size-3.5 shrink-0" aria-hidden />
        Plataforma não informada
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
    >
      <Gavel className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="sr-only">Plataforma da disputa: </span>
      <span className="truncate">{plataforma.nome}</span>
    </span>
  );
}
