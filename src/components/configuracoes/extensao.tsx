"use client";

import { Copy, KeyRound, LoaderCircle, Unplug } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { desligarExtensao, gerarCodigoDaExtensao } from "@/app/(app)/configuracoes/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export type NavegadorLigado = {
  id: string;
  nome: string;
  versao: string | null;
  quem: string;
  ligadoEm: string;
  ultimoUso: string | null;
  /** Foi a pessoa logada que ligou. */
  meu: boolean;
};

type CodigoNaTela = { codigo: string; venceEm: number; ligadosAoGerar: number };

function relogio(segundos: number): string {
  const s = Math.max(0, segundos);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Liga a extensão do navegador à empresa por um código (etapa 13.2). O código aparece uma vez,
 * vale 10 minutos e serve para um navegador só. A senha do gov.br nunca passa por aqui.
 */
export function ExtensaoDoNavegador({ navegadores, ehDono }: { navegadores: NavegadorLigado[]; ehDono: boolean }) {
  const router = useRouter();
  const [codigo, setCodigo] = useState<CodigoNaTela | null>(null);
  const [resta, setResta] = useState(0);
  const [gerando, iniciarGeracao] = useTransition();
  const [desligando, setDesligando] = useState<string | null>(null);

  // Enquanto o código está na tela: conta o tempo e procura o navegador novo na lista.
  useEffect(() => {
    if (!codigo) return;
    const tique = setInterval(() => {
      const segundos = Math.round((codigo.venceEm - Date.now()) / 1000);
      setResta(segundos);
      if (segundos <= 0) setCodigo(null);
      else if (segundos % 5 === 0) router.refresh();
    }, 1000);
    return () => clearInterval(tique);
  }, [codigo, router]);

  // O navegador entrou na lista: o código já foi usado.
  const [avisado, setAvisado] = useState<CodigoNaTela | null>(null);
  if (codigo && navegadores.length > codigo.ligadosAoGerar && avisado !== codigo) {
    setAvisado(codigo);
    setCodigo(null);
    toast.success("Navegador ligado.");
  }

  function gerar() {
    iniciarGeracao(async () => {
      const r = await gerarCodigoDaExtensao();
      if (!r.ok) {
        toast.error(r.erro);
        return;
      }
      setResta(r.validoPorSegundos);
      setCodigo({ codigo: r.codigo, venceEm: Date.now() + r.validoPorSegundos * 1000, ligadosAoGerar: navegadores.length });
    });
  }

  async function copiar() {
    if (!codigo) return;
    try {
      await navigator.clipboard.writeText(codigo.codigo);
      toast.success("Código copiado.");
    } catch {
      toast.error("Não foi possível copiar. Digite o código na extensão.");
    }
  }

  async function desligar(navegador: NavegadorLigado) {
    if (!window.confirm(`Desligar "${navegador.nome}"? A extensão desse navegador deixa de receber a proposta. Para voltar, é só ligar de novo com outro código.`)) return;
    setDesligando(navegador.id);
    const r = await desligarExtensao(navegador.id);
    setDesligando(null);
    if (r.ok) toast.success(r.mensagem);
    else toast.error(r.erro);
  }

  return (
    <div className="flex flex-col gap-4">
      {codigo ? (
        <div className="rounded-lg border p-4" role="status" data-testid="codigo-da-extensao">
          <p className="text-sm text-muted-foreground">Digite este código na extensão:</p>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <span className="font-mono text-3xl font-semibold tracking-widest" data-testid="codigo-da-extensao-valor">
              {codigo.codigo}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={() => void copiar()}>
              <Copy aria-hidden />
              Copiar
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground" data-testid="codigo-da-extensao-tempo">
            Vale por {relogio(resta)} e serve para um navegador só. Depois de usado, ele some daqui.
          </p>
        </div>
      ) : (
        <div>
          <Button type="button" variant="outline" disabled={gerando} aria-busy={gerando} onClick={gerar} data-testid="gerar-codigo-da-extensao">
            {gerando ? <LoaderCircle className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
            Gerar código de ligação
          </Button>
        </div>
      )}

      <div>
        <p className="text-sm font-medium">Navegadores ligados</p>
        {navegadores.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground" data-testid="sem-navegadores">
            Nenhum navegador ligado.
          </p>
        ) : (
          <ul className="mt-2 grid gap-2" data-testid="navegadores-ligados">
            {navegadores.map((n) => (
              <li key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-2.5 text-sm" data-testid="navegador-ligado">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    <span className="break-words">{n.nome}</span>
                    {n.meu ? <Badge variant="secondary">ligado por você</Badge> : null}
                    {n.versao ? <span className="text-xs font-normal text-muted-foreground">versão {n.versao}</span> : null}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Ligado por {n.quem} em {n.ligadoEm}. {n.ultimoUso ? `Último uso: ${n.ultimoUso}.` : "Ainda não usado."}
                  </p>
                </div>
                {n.meu || ehDono ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={desligando === n.id}
                    onClick={() => void desligar(n)}
                    data-testid="desligar-navegador"
                  >
                    <Unplug aria-hidden />
                    Desligar
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
