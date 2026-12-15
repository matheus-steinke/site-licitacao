"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { procurarItensDoEdital, procurarProdutos } from "@/app/(app)/quadro/[id]/proposta/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { ItemParaIncluir, PadraoDoGrupo, ProdutoDaProposta } from "@/lib/dados/proposta";
import { formatarMoeda } from "@/lib/formato";
import { cn } from "@/lib/utils";

const ESPERA_DA_BUSCA = 300;
const LIMITE = 30;

type Busca<T> = { carregando: boolean; erro: string | null; resultados: T[] };

type Resposta<T> = { ok: true; resultados: T[] } | { ok: false; erro: string };

/**
 * Busca enquanto a pessoa digita: espera um instante e ignora a resposta de uma busca antiga.
 * A primeira lista (sem texto) carrega ao abrir.
 */
function useBusca<T>(buscar: (texto: string) => Promise<Resposta<T>>) {
  const [estado, setEstado] = useState<Busca<T>>({ carregando: true, erro: null, resultados: [] });
  const controle = useRef<{ pedido: number; espera: ReturnType<typeof setTimeout> | null }>({ pedido: 0, espera: null });
  const buscarAtual = useRef(buscar);
  useEffect(() => {
    buscarAtual.current = buscar;
  });

  const executar = useCallback(async (texto: string) => {
    const numero = ++controle.current.pedido;
    const resposta = await buscarAtual.current(texto);
    if (numero !== controle.current.pedido) return;
    setEstado(
      resposta.ok
        ? { carregando: false, erro: null, resultados: resposta.resultados }
        : { carregando: false, erro: resposta.erro, resultados: [] },
    );
  }, []);

  useEffect(() => {
    const atual = controle.current;
    void executar("");
    return () => {
      atual.pedido++;
      if (atual.espera) clearTimeout(atual.espera);
    };
  }, [executar]);

  function procurar(texto: string) {
    const atual = controle.current;
    if (atual.espera) clearTimeout(atual.espera);
    atual.pedido++;
    setEstado((antes) => ({ ...antes, carregando: true, erro: null }));
    atual.espera = setTimeout(() => void executar(texto), ESPERA_DA_BUSCA);
  }

  return { ...estado, procurar };
}

function CampoDeBusca({ rotulo, exemplo, aoMudar }: { rotulo: string; exemplo: string; aoMudar: (texto: string) => void }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        aria-label={rotulo}
        placeholder={exemplo}
        className="h-9 pl-8"
        autoFocus
        maxLength={200}
        onChange={(evento) => aoMudar(evento.target.value)}
      />
    </div>
  );
}

function Situacao({ carregando, erro, vazio, textoVazio }: { carregando: boolean; erro: string | null; vazio: boolean; textoVazio: string }) {
  if (erro) return <p className="py-6 text-center text-sm text-destructive">{erro}</p>;
  if (carregando && vazio) return <p className="py-6 text-center text-sm text-muted-foreground">Buscando…</p>;
  if (vazio) return <p className="py-6 text-center text-sm text-muted-foreground">{textoVazio}</p>;
  return null;
}

/** Escolhe um produto do catálogo para um item da proposta. */
export function EscolherProduto({
  item,
  temProduto,
  aoEscolher,
  aoFechar,
}: {
  item: { numero: number; descricao: string } | null;
  temProduto: boolean;
  aoEscolher: (produtoId: string | null) => void;
  aoFechar: () => void;
}) {
  return (
    <Dialog open={item !== null} onOpenChange={(aberto) => (aberto ? undefined : aoFechar())}>
      <DialogContent className="sm:max-w-2xl">
        {item ? <ConteudoDosProdutos key={item.numero} item={item} temProduto={temProduto} aoEscolher={aoEscolher} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ConteudoDosProdutos({
  item,
  temProduto,
  aoEscolher,
}: {
  item: { numero: number; descricao: string };
  temProduto: boolean;
  aoEscolher: (produtoId: string | null) => void;
}) {
  const busca = useBusca<ProdutoDaProposta>(async (texto) => {
    const resposta = await procurarProdutos(texto);
    return resposta.ok ? { ok: true, resultados: resposta.produtos } : resposta;
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle>Produto para o item {item.numero}</DialogTitle>
        <DialogDescription className="line-clamp-3">{item.descricao}</DialogDescription>
      </DialogHeader>
      <CampoDeBusca rotulo="Buscar no catálogo" exemplo="ID, referência, nome ou marca" aoMudar={(texto) => busca.procurar(texto)} />
      <div className={cn("max-h-80 overflow-y-auto rounded-lg border", busca.carregando && "opacity-60")} data-testid="produtos-encontrados">
        <Situacao carregando={busca.carregando} erro={busca.erro} vazio={busca.resultados.length === 0} textoVazio="Nenhum produto encontrado no catálogo." />
        <ul className="divide-y">
          {busca.resultados.map((produto) => (
            <li key={produto.id}>
              <button
                type="button"
                className="grid w-full gap-0.5 px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                onClick={() => aoEscolher(produto.id)}
              >
                <span className="break-words">
                  <span className="font-medium">{produto.codigo}</span> · {produto.nome}
                </span>
                <span className="text-xs text-muted-foreground">
                  Ref. {produto.referencia} · preço {formatarMoeda(produto.precoProposta)} · lance mínimo {formatarMoeda(produto.lanceMinimo)}
                  {produto.marca || produto.fabricante
                    ? ` · ${[produto.marca, produto.fabricante].filter(Boolean).join(" / ")}`
                    : " · sem marca e fabricante no catálogo"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {busca.resultados.length >= LIMITE ? (
        <p className="text-xs text-muted-foreground">Mostrando os {LIMITE} primeiros. Escreva mais para achar o produto.</p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Ao escolher, a marca, o modelo (a referência), o valor e o valor final mínimo deste item passam a ser os do catálogo.
      </p>
      {temProduto ? (
        <DialogFooter>
          <Button variant="outline" onClick={() => aoEscolher(null)}>
            Deixar sem produto do catálogo
          </Button>
        </DialogFooter>
      ) : null}
    </>
  );
}

export type ModoDeInclusao = "em_branco" | "padrao_do_grupo";

/** Inclui na proposta itens do edital que a triagem não trouxe. */
export function IncluirItens({
  aberto,
  propostaId,
  padraoDoGrupo,
  ehDono,
  aoIncluir,
  aoFechar,
}: {
  aberto: boolean;
  propostaId: string;
  padraoDoGrupo: PadraoDoGrupo | null;
  ehDono: boolean;
  aoIncluir: (numeros: number[], modo: ModoDeInclusao) => void;
  aoFechar: () => void;
}) {
  return (
    <Dialog open={aberto} onOpenChange={(novo) => (novo ? undefined : aoFechar())}>
      <DialogContent className="sm:max-w-2xl">
        {aberto ? <ConteudoDosItens propostaId={propostaId} padraoDoGrupo={padraoDoGrupo} ehDono={ehDono} aoIncluir={aoIncluir} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ConteudoDosItens({
  propostaId,
  padraoDoGrupo,
  ehDono,
  aoIncluir,
}: {
  propostaId: string;
  padraoDoGrupo: PadraoDoGrupo | null;
  ehDono: boolean;
  aoIncluir: (numeros: number[], modo: ModoDeInclusao) => void;
}) {
  const busca = useBusca<ItemParaIncluir>(async (texto) => {
    const resposta = await procurarItensDoEdital({ propostaId, texto });
    return resposta.ok ? { ok: true, resultados: resposta.itens } : resposta;
  });
  const [escolhidos, setEscolhidos] = useState<Set<number>>(new Set());
  const alternar = (numero: number) =>
    setEscolhidos((antes) => {
      const depois = new Set(antes);
      if (depois.has(numero)) depois.delete(numero);
      else depois.add(numero);
      return depois;
    });
  const numeros = [...escolhidos].sort((a, b) => a - b);

  return (
    <>
      <DialogHeader>
        <DialogTitle>Incluir item do edital</DialogTitle>
        <DialogDescription>Itens do edital que ainda não estão na proposta. Marque os que quer incluir.</DialogDescription>
      </DialogHeader>
      <CampoDeBusca rotulo="Buscar item do edital" exemplo="Número do item ou um trecho da descrição" aoMudar={(texto) => busca.procurar(texto)} />
      <div className={cn("max-h-72 overflow-y-auto rounded-lg border", busca.carregando && "opacity-60")} data-testid="itens-encontrados">
        <Situacao
          carregando={busca.carregando}
          erro={busca.erro}
          vazio={busca.resultados.length === 0}
          textoVazio="Nenhum item do edital fora da proposta com essa busca."
        />
        <ul className="divide-y">
          {busca.resultados.map((item) => (
            <li key={item.numero}>
              <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm hover:bg-muted">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                  checked={escolhidos.has(item.numero)}
                  onChange={() => alternar(item.numero)}
                />
                <span className="grid min-w-0 gap-0.5">
                  <span className="break-words">
                    <span className="font-medium">Item {item.numero}</span> · {item.descricao}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {item.quantidade === null
                      ? "Quantidade não informada"
                      : `${item.quantidade.toLocaleString("pt-BR", { maximumFractionDigits: 4 })} ${item.unidade ?? ""}`.trim()}
                    {item.valorEstimado !== null && item.valorEstimado > 0 ? ` · estimado ${formatarMoeda(item.valorEstimado)}` : " · sem valor estimado"}
                    {item.exclusivoMeEpp ? " · exclusivo ME/EPP" : ""}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      {busca.resultados.length >= LIMITE ? (
        <p className="text-xs text-muted-foreground">Mostrando os {LIMITE} primeiros. Busque pelo número ou por um trecho para achar os outros.</p>
      ) : null}
      <p className="text-xs text-muted-foreground" data-testid="padrao-do-grupo">
        {padraoDoGrupo
          ? `Padrão para item que a empresa não fornece: ${formatarMoeda(padraoDoGrupo.valor)}, marca ${padraoDoGrupo.marca}${padraoDoGrupo.modelo ? `, modelo ${padraoDoGrupo.modelo}` : ""}.`
          : ehDono
            ? "Para incluir item que a empresa não fornece (completar um grupo), defina antes o valor e a marca padrão em Configurações."
            : "Para incluir item que a empresa não fornece (completar um grupo), o dono da empresa precisa definir o valor e a marca padrão em Configurações."}
      </p>
      <DialogFooter>
        <Button
          variant="outline"
          disabled={numeros.length === 0 || !padraoDoGrupo}
          onClick={() => aoIncluir(numeros, "padrao_do_grupo")}
          data-testid="incluir-com-padrao"
        >
          Incluir como item que não fornecemos
        </Button>
        <Button disabled={numeros.length === 0} onClick={() => aoIncluir(numeros, "em_branco")} data-testid="incluir-em-branco">
          {numeros.length > 1 ? `Incluir ${numeros.length} itens` : "Incluir"} para escolher o produto
        </Button>
      </DialogFooter>
    </>
  );
}
