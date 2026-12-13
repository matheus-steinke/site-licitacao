import { Bot } from "lucide-react";

import { textoDoEnvio, type EnvioNaTela } from "@/lib/monitoramento/claude-tela";
import { cn } from "@/lib/utils";

/** Uma linha com a situação do envio de um alerta à tarefa do Claude, e o link da sessão quando há. */
export function EnvioAoClaude({ envio, agora, className }: { envio: EnvioNaTela; agora: Date; className?: string }) {
  const { texto, tom } = textoDoEnvio(envio, agora);
  return (
    <p
      data-testid="envio-ao-claude"
      data-situacao={envio.situacao}
      className={cn("flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs", tom === "erro" ? "text-destructive" : "text-muted-foreground", className)}
    >
      <Bot className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 break-words">{texto}</span>
      {envio.sessaoUrl ? (
        <a href={envio.sessaoUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-2">
          Abrir a sessão no Claude
        </a>
      ) : null}
    </p>
  );
}
