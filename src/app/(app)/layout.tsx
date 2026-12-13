import Link from "next/link";

import { ConteudoMenu } from "@/components/app/conteudo-menu";
import { MenuMovel } from "@/components/app/menu-movel";
import { MotorDosAlertas, SinoDoUsuario } from "@/components/monitoramento/alertas-do-usuario";
import { Marca } from "@/components/marca";

export default function LayoutApp({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-1">
      <MotorDosAlertas />
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 menu-lateral flex-col gap-4 border-r bg-sidebar p-3 md:flex">
        <div className="flex items-center justify-between gap-1">
          <Link href="/oportunidades" className="min-w-0 px-1.5 py-1">
            <Marca />
          </Link>
          <SinoDoUsuario />
        </div>
        <ConteudoMenu />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-1 border-b bg-background/95 px-2 py-1.5 backdrop-blur md:hidden">
          <MenuMovel>
            <ConteudoMenu />
          </MenuMovel>
          <Link href="/oportunidades">
            <Marca />
          </Link>
          <SinoDoUsuario className="ml-auto" />
        </header>
        {/* Páginas largas (o quadro) marcam data-pagina-larga e ficam sem o limite de largura. */}
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 has-data-pagina-larga:max-w-none md:px-8 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
