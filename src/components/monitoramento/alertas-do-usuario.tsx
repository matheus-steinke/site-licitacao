import { Suspense } from "react";

import { AlertasAoVivo } from "@/components/monitoramento/alertas-ao-vivo";
import { SinoDosAlertas } from "@/components/monitoramento/sino-dos-alertas";
import { obterOrganizacao } from "@/lib/organizacao";

// Alerta é coisa de empresa: quem ainda não tem empresa não vê o sino nem busca nada.

async function Motor() {
  return (await obterOrganizacao()) ? <AlertasAoVivo /> : null;
}

async function Sino({ className }: { className?: string }) {
  return (await obterOrganizacao()) ? <SinoDosAlertas className={className} /> : null;
}

/** O motor dos alertas (busca, som, aviso). Uma vez só por página, no layout da área logada. */
export function MotorDosAlertas() {
  return (
    <Suspense fallback={null}>
      <Motor />
    </Suspense>
  );
}

/** O sino dos alertas do chat. Pode aparecer em mais de um lugar (menu lateral e topo do celular). */
export function SinoDoUsuario({ className }: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <Sino className={className} />
    </Suspense>
  );
}
