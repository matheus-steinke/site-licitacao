import type { Metadata } from "next";
import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { CabecalhoPagina } from "@/components/app/cabecalho-pagina";
import { EditorDoQuadro } from "@/components/quadro/editor-do-quadro";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarConfiguracaoDoQuadro } from "@/lib/dados/quadro";
import { exigirOrganizacao } from "@/lib/organizacao";

export const metadata: Metadata = { title: "Colunas do quadro" };

function Carregando() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Carregando as colunas do quadro">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-44 w-full" />
      ))}
    </div>
  );
}

export default function PaginaColunasDoQuadro() {
  return (
    <>
      <CabecalhoPagina
        titulo="Colunas do quadro"
        descricao="As colunas do quadro de licitações e os status de cada uma. Toda licitação aprovada está sempre em um status, e todo status em uma coluna."
      >
        <Link href="/quadro" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <ArrowLeft aria-hidden />
          Voltar ao quadro
        </Link>
      </CabecalhoPagina>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

async function Conteudo() {
  const { org, ehDono } = await exigirOrganizacao();
  const etapas = await carregarConfiguracaoDoQuadro(org.id);
  return (
    <div className="flex flex-col gap-5">
      {ehDono ? null : (
        <Alert>
          <Lock aria-hidden />
          <AlertDescription>Só o responsável pela empresa pode alterar as colunas e os status. Você pode consultá-los.</AlertDescription>
        </Alert>
      )}
      <EditorDoQuadro etapas={etapas} podeEditar={ehDono} />
    </div>
  );
}
