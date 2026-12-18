import type { Metadata } from "next";
import { Suspense } from "react";

import { CabecalhoPagina } from "@/components/app/cabecalho-pagina";
import { PainelDoMonitoramento } from "@/components/monitoramento/painel-do-monitoramento";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarMonitoramento } from "@/lib/dados/monitoramento";
import { exigirOrganizacao } from "@/lib/organizacao";

export const metadata: Metadata = { title: "Monitoramento" };

const cabecalho = (
  <CabecalhoPagina titulo="Monitoramento" descricao="O chat do pregão das licitações aprovadas do Compras.gov.br, com a hora da última conferência de cada uma." />
);

// O título fica na coluna da esquerda, como na tela pronta (ali o chat começa no alto da tela).
function Carregando() {
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] 2xl:grid-cols-[20rem_minmax(0,1fr)]" aria-busy="true" aria-label="Carregando o monitoramento">
      <div className="grid gap-1.5">
        <div className="*:mb-2">{cabecalho}</div>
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
    // data-pagina-larga: o layout tira o limite de largura, para o chat ocupar a tela.
    <div data-pagina-larga>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  const [{ org }, { id }] = await Promise.all([exigirOrganizacao(), searchParams]);
  const { licitacoes, consumo } = await carregarMonitoramento(org.id, org.limite_monitoramento);
  const pedido = typeof id === "string" ? id : null;
  const inicial = pedido && licitacoes.some((licitacao) => licitacao.id === pedido) ? pedido : null;
  return <PainelDoMonitoramento cabecalho={cabecalho} licitacoes={licitacoes} consumo={consumo} orgId={org.id} cnpjDaEmpresa={org.cnpj} inicial={inicial} />;
}
