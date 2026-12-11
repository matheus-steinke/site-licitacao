import type { Metadata } from "next";
import { Suspense } from "react";

import { CabecalhoPagina } from "@/components/app/cabecalho-pagina";
import { PainelDoMonitoramento } from "@/components/monitoramento/painel-do-monitoramento";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarMonitoramento } from "@/lib/dados/monitoramento";
import { exigirOrganizacao } from "@/lib/organizacao";

export const metadata: Metadata = { title: "Monitoramento" };

function Carregando() {
  return (
    <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]" aria-busy="true" aria-label="Carregando o monitoramento">
      <div className="grid gap-1.5">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="hidden h-96 lg:block" />
    </div>
  );
}

export default function PaginaMonitoramento({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  return (
    <>
      <CabecalhoPagina
        titulo="Monitoramento"
        descricao="O chat do pregão das licitações aprovadas do Compras.gov.br, com a hora da última conferência de cada uma."
      />
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const [{ org }, { id }] = await Promise.all([exigirOrganizacao(), searchParams]);
  const { licitacoes, consumo } = await carregarMonitoramento(org.id, org.limite_monitoramento);
  const pedido = typeof id === "string" ? id : null;
  const inicial = pedido && licitacoes.some((licitacao) => licitacao.id === pedido) ? pedido : null;
  return <PainelDoMonitoramento licitacoes={licitacoes} consumo={consumo} orgId={org.id} cnpjDaEmpresa={org.cnpj} inicial={inicial} />;
}
