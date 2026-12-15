import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Proposta } from "@/components/proposta/proposta";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarProposta } from "@/lib/dados/proposta";
import { exigirOrganizacao } from "@/lib/organizacao";

export const metadata: Metadata = { title: "Proposta" };

function Carregando() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando a proposta">
      <Skeleton className="h-7 w-80 max-w-full" />
      <Skeleton className="h-4 w-56" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

/** O link de volta aparece na hora; a proposta chega em seguida. */
export default function PaginaProposta({ params }: { params: Promise<{ id: string }> }) {
  return (
    // data-pagina-larga: a ficha de cada item tem muitos campos lado a lado.
    <div data-pagina-larga className="mx-auto w-full max-w-7xl">
      <Link href="/quadro" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        Quadro
      </Link>
      <Suspense fallback={<Carregando />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: Promise<{ id: string }> }) {
  const { org, ehDono } = await exigirOrganizacao();
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const dados = await carregarProposta(org, id.data);
  if (!dados) notFound();
  return <Proposta dados={dados} ehDono={ehDono} />;
}
