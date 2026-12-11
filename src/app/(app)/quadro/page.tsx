import type { Metadata } from "next";
import { Settings2 } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { CabecalhoPagina } from "@/components/app/cabecalho-pagina";
import { Quadro } from "@/components/quadro/quadro";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarQuadro } from "@/lib/dados/quadro";
import { exigirOrganizacao } from "@/lib/organizacao";

export const metadata: Metadata = { title: "Quadro" };

function Carregando() {
  return (
    <div className="flex gap-3 overflow-hidden" aria-busy="true" aria-label="Carregando o quadro">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-96 w-68 shrink-0" />
      ))}
    </div>
  );
}

export default function PaginaQuadro() {
  return (
    // data-pagina-larga: o layout tira o limite de largura, para as colunas ocuparem a tela.
    <div data-pagina-larga>
      <CabecalhoPagina
        titulo="Quadro"
        descricao="As licitações que a sua empresa aprovou, da proposta à ata. Arraste o cartão para mudar de etapa."
      >
        <Link href="/configuracoes/quadro" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <Settings2 aria-hidden />
          Colunas e status
        </Link>
      </CabecalhoPagina>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const { org } = await exigirOrganizacao();
  const { etapas, cartoes, pessoas } = await carregarQuadro(org.id);
  return <Quadro etapas={etapas} cartoes={cartoes} pessoas={pessoas} cnpjDaEmpresa={org.cnpj} />;
}
