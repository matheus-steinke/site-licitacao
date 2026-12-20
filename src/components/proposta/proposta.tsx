"use client";

import { CircleAlert, CircleCheck, ExternalLink, Lock, LockOpen, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  atualizarItemPeloEdital,
  incluirItensNaProposta,
  marcarProposta,
  prepararProposta,
  salvarItemDaProposta,
  tirarItemDaProposta,
  type ResultadoDaProposta,
} from "@/app/(app)/quadro/[id]/proposta/actions";
import { EscolherProduto, IncluirItens, type ModoDeInclusao } from "@/components/proposta/dialogos";
import { FichaDoItem, type CamposDoItem } from "@/components/proposta/ficha-do-item";
import { PlanilhaDaProposta } from "@/components/proposta/planilha";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DadosDaProposta } from "@/lib/dados/proposta";
import { formatarDataHora, formatarDiaSemana, formatarMoeda } from "@/lib/formato";
import { conferirProposta, type ContextoDaProposta, type GrupoIncompleto, type ItemDaProposta } from "@/lib/proposta/conferir";
import { ehDoComprasGov, listarItens, resumirNoPortal, type ResumoNoPortal } from "@/lib/proposta/portal";
import { extrairLote } from "@/lib/triagem/lote";
import { cn } from "@/lib/utils";

type Mudanca = { tipo: "campos"; numero: number; campos: CamposDoItem } | { tipo: "tirar"; numero: number };

const lista = (numeros: number[]) => numeros.join(", ");
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Numero({ rotulo, valor, detalhe, teste }: { rotulo: string; valor: string; detalhe?: string; teste?: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="text-lg font-semibold tabular-nums" data-testid={teste}>
        {valor}
      </dd>
      {detalhe ? <dd className="text-xs text-muted-foreground">{detalhe}</dd> : null}
    </div>
  );
}

/** A proposta de uma licitação do Quadro: preparar, conferir item a item e marcar como pronta. */
export function Proposta({ dados, ehDono }: { dados: DadosDaProposta; ehDono: boolean }) {
  const { licitacao, proposta } = dados;
  const [itens, aplicar] = useOptimistic(dados.itens, (atuais: ItemDaProposta[], mudanca: Mudanca) =>
    mudanca.tipo === "tirar"
      ? atuais.filter((item) => item.numero !== mudanca.numero)
      : atuais.map((item) => (item.numero === mudanca.numero ? { ...item, ...mudanca.campos } : item)),
  );
  const pronta = proposta?.situacao === "pronta";
  const [, iniciar] = useTransition();
  const [salvando, setSalvando] = useState<Set<number>>(new Set());
  const [ocupado, setOcupado] = useState(false);
  const [produtoPara, setProdutoPara] = useState<number | null>(null);
  const [incluindo, setIncluindo] = useState(false);

  const contexto = useMemo<ContextoDaProposta>(
    () => ({
      empresaMeEpp: dados.empresaMeEpp,
      edital: dados.edital ? new Map(dados.edital) : null,
      produtos: new Map(dados.produtos.map((produto) => [produto.id, produto])),
      lotes: new Map(dados.lotes),
    }),
    [dados],
  );
  const produtos = useMemo(() => new Map(dados.produtos.map((produto) => [produto.id, produto])), [dados.produtos]);
  const conferencia = useMemo(() => conferirProposta(itens, contexto), [itens, contexto]);
  const noPortal = useMemo(() => new Map(dados.noPortal), [dados.noPortal]);
  const resumoNoPortal = useMemo(() => resumirNoPortal(itens, noPortal), [itens, noPortal]);

  const itemDoProduto = produtoPara === null ? null : (itens.find((item) => item.numero === produtoPara) ?? null);

  const marcar = (numero: number, ativo: boolean) =>
    setSalvando((antes) => {
      const depois = new Set(antes);
      if (ativo) depois.add(numero);
      else depois.delete(numero);
      return depois;
    });

  /** Alteração de um item: a tela muda na hora e volta atrás se o banco recusar. */
  function noItem(numero: number, mudanca: Mudanca | null, acao: () => Promise<ResultadoDaProposta>, sucesso?: string) {
    marcar(numero, true);
    iniciar(async () => {
      if (mudanca) aplicar(mudanca);
      const resultado = await acao();
      marcar(numero, false);
      if (!resultado.ok) toast.error(resultado.erro);
      else if (sucesso) toast.success(sucesso);
    });
  }

  /** Ação na proposta inteira (preparar, incluir, marcar como pronta). */
  function naProposta(acao: () => Promise<ResultadoDaProposta>, sucesso: string, depois?: () => void) {
    setOcupado(true);
    iniciar(async () => {
      const resultado = await acao();
      setOcupado(false);
      if (!resultado.ok) {
        toast.error(resultado.erro);
        return;
      }
      toast.success(sucesso);
      depois?.();
    });
  }

  function incluir(numeros: number[], modo: ModoDeInclusao) {
    if (!proposta) return;
    naProposta(
      () => incluirItensNaProposta({ propostaId: proposta.id, numeros, padraoDoGrupo: modo === "padrao_do_grupo" }),
      numeros.length === 1 ? `Item ${numeros[0]} incluído na proposta.` : `${numeros.length} itens incluídos na proposta.`,
      () => setIncluindo(false),
    );
  }

  const cabecalho = (
    <header className="mb-5">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">Proposta · {licitacao.codigo}</h1>
        {proposta ? (
          <Badge variant={pronta ? "default" : "outline"} data-testid="situacao-da-proposta">
            {pronta ? "Pronta" : "Rascunho"}
          </Badge>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        {licitacao.orgao}
        {licitacao.municipio || licitacao.uf ? ` · ${[licitacao.municipio, licitacao.uf].filter(Boolean).join("/")}` : ""}
        {licitacao.dataDisputa ? ` · disputa ${formatarDiaSemana(licitacao.dataDisputa)} ${formatarDataHora(licitacao.dataDisputa)}` : ""}
        {licitacao.statusNome ? ` · no quadro: ${licitacao.statusNome}` : ""}
      </p>
      <p className="mt-2 line-clamp-3 text-sm">{licitacao.objeto}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Link href={`/oportunidades/${licitacao.oportunidadeId}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
          Abrir a licitação
        </Link>
        {licitacao.linkDoPortal ? (
          <a href={licitacao.linkDoPortal} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Portal da disputa
            <ExternalLink aria-hidden />
          </a>
        ) : null}
        <PlanilhaDaProposta
          oportunidadeId={licitacao.oportunidadeId}
          temProposta={proposta !== null}
          podeImportar={!pronta}
          semEdital={dados.edital === null}
        />
      </div>
    </header>
  );

  if (!proposta) {
    const { compativeis, aVerificar } = dados.sugestoes;
    return (
      <>
        {cabecalho}
        <section className="rounded-xl border bg-card p-5" data-testid="sem-proposta">
          <h2 className="text-base font-medium">Ainda não há proposta para esta licitação</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {compativeis + aVerificar === 0
              ? "A triagem não casou nenhum item deste edital com o seu catálogo. Você pode preparar a proposta mesmo assim e incluir os itens à mão."
              : `A triagem casou ${plural(compativeis, "item compatível", "itens compatíveis")} com o seu catálogo${
                  aVerificar > 0 ? ` e ${plural(aVerificar, "item a verificar", "itens a verificar")}` : ""
                }. Os compatíveis entram marcados, com o preço e o lance mínimo do catálogo; os a verificar entram desmarcados, para você conferir no edital.`}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Prefere planilha? Use “Baixar planilha” aqui em cima, preencha o ID do produto nos itens que entram e traga de volta com “Importar
            planilha”.
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            A proposta fica guardada aqui no site, para a sua equipe conferir. Nada é enviado ao portal.
          </p>
          <Button
            className="mt-4"
            size="lg"
            disabled={ocupado}
            data-testid="preparar-proposta"
            onClick={() => naProposta(() => prepararProposta(licitacao.oportunidadeId), "Proposta preparada. Confira item por item.")}
          >
            {ocupado ? "Preparando…" : "Preparar proposta"}
          </Button>
        </section>
      </>
    );
  }

  const semEdital = dados.edital === null;

  // Marcar como pronta (ou reabrir): aparece no resumo, em cima, e de novo depois do último
  // item, para quem preenche a lista em sequência não precisar voltar ao topo.
  const acoesDaProposta = (sufixo: "" | "-embaixo") =>
    pronta ? (
      <>
        <p className="flex items-center gap-1.5 text-sm">
          <Lock className="size-4 shrink-0" aria-hidden />
          Marcada como pronta em {formatarDataHora(proposta.prontaEm)}
          {proposta.prontaPor ? ` por ${proposta.prontaPor}` : ""}. Para alterar, reabra.
        </p>
        <Button
          variant="outline"
          size="lg"
          disabled={ocupado}
          data-testid={`reabrir-proposta${sufixo}`}
          onClick={() => naProposta(() => marcarProposta({ propostaId: proposta.id, pronta: false }), "Proposta reaberta para alterar.")}
        >
          <LockOpen aria-hidden />
          Reabrir para alterar
        </Button>
      </>
    ) : (
      <>
        <Button
          size="lg"
          disabled={ocupado || salvando.size > 0 || conferencia.impedimento !== null}
          data-testid={`marcar-pronta${sufixo}`}
          onClick={() => naProposta(() => marcarProposta({ propostaId: proposta.id, pronta: true }), "Proposta marcada como pronta.")}
        >
          Marcar como pronta
        </Button>
        <p className="text-sm text-muted-foreground" data-testid={`impedimento${sufixo}`}>
          {conferencia.impedimento ?? "Tudo preenchido. Marque como pronta depois de conferir os valores e os pontos de atenção."}
        </p>
      </>
    );

  return (
    <>
      {cabecalho}

      <section className="mb-4 rounded-xl border bg-card p-4" aria-label="Resumo da proposta">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Numero
            rotulo="Itens que entram"
            valor={`${conferencia.itensQueEntram} de ${itens.length}`}
            detalhe={dados.totalDeItensDoEdital > 0 ? `O edital tem ${plural(dados.totalDeItensDoEdital, "item", "itens")}.` : undefined}
            teste="itens-que-entram"
          />
          <Numero rotulo="Valor total da proposta" valor={formatarMoeda(conferencia.valorTotal)} teste="valor-total" />
          <Numero
            rotulo="Total pelo valor final mínimo"
            valor={formatarMoeda(conferencia.valorMinimo)}
            detalhe="Item sem valor final mínimo conta pelo valor unitário."
            teste="valor-minimo"
          />
          <div className="grid content-start gap-1 text-sm">
            <dt className="text-xs text-muted-foreground">Conferência</dt>
            <dd className="flex items-center gap-1.5">
              {conferencia.itensComErro.length > 0 ? (
                <>
                  <CircleAlert className="size-4 shrink-0 text-destructive" aria-hidden />
                  <span data-testid="resumo-erros">
                    Faltam dados em {plural(conferencia.itensComErro.length, "item", "itens")} ({lista(conferencia.itensComErro)})
                  </span>
                </>
              ) : (
                <>
                  <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />
                  <span data-testid="resumo-erros">Nenhum dado faltando</span>
                </>
              )}
            </dd>
            <dd className="flex items-center gap-1.5 text-muted-foreground">
              <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
              {conferencia.avisos === 0 ? "Nenhum ponto de atenção" : plural(conferencia.avisos, "ponto de atenção", "pontos de atenção")}
            </dd>
          </div>
        </dl>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t pt-4">{acoesDaProposta("")}</div>
      </section>

      {noPortal.size > 0 || (pronta && ehDoComprasGov(licitacao.linkDoPortal)) ? <NoPortal resumo={resumoNoPortal} /> : null}

      {proposta.planilha ? (
        <p className="mb-2 text-sm text-muted-foreground" data-testid="ultima-planilha">
          Última planilha importada: {proposta.planilha.arquivo ?? "sem nome"}, em {formatarDataHora(proposta.planilha.em)}
          {proposta.planilha.por ? `, por ${proposta.planilha.por}` : ""}.
        </p>
      ) : null}
      <p className="mb-4 text-sm text-muted-foreground">
        A proposta fica guardada aqui no site: o site não envia nada ao portal. No Compras.gov.br, quem leva os itens ao portal é a extensão
        do navegador, depois que a proposta é marcada como pronta. O PNCP não informa os grupos (lotes) do edital; o site só reconhece o grupo
        quando a descrição do item começa pelo lote. Confira no edital se algum item faz parte de um grupo.
      </p>

      {conferencia.grupos.map((grupo) => (
        <GrupoPelaMetade
          key={grupo.lote}
          grupo={grupo}
          dados={dados}
          ehDono={ehDono}
          parado={pronta || ocupado}
          aoCompletar={() => incluir(grupo.faltam, "padrao_do_grupo")}
        />
      ))}

      {itens.length === 0 ? (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground" data-testid="proposta-vazia">
          Nenhum item na proposta. {semEdital ? "" : "Use “Incluir item do edital” para começar."}
        </p>
      ) : (
        <div className="grid gap-3">
          {itens.map((item) => (
            <FichaDoItem
              key={item.numero}
              item={item}
              lote={contexto.lotes.get(item.numero) ?? extrairLote(item.descricao)}
              produto={item.produtoId ? produtos.get(item.produtoId) : undefined}
              conferencias={conferencia.porItem.get(item.numero) ?? []}
              noPortal={noPortal.get(item.numero)}
              somenteLeitura={pronta}
              salvando={salvando.has(item.numero)}
              aoSalvar={(campos) =>
                noItem(item.numero, { tipo: "campos", numero: item.numero, campos }, () =>
                  salvarItemDaProposta({ propostaId: proposta.id, numero: item.numero, campos }),
                )
              }
              aoTirar={() =>
                noItem(
                  item.numero,
                  { tipo: "tirar", numero: item.numero },
                  () => tirarItemDaProposta({ propostaId: proposta.id, numero: item.numero }),
                  `Item ${item.numero} saiu da proposta. Dá para incluir de novo.`,
                )
              }
              aoAtualizarPeloEdital={() =>
                noItem(
                  item.numero,
                  null,
                  () => atualizarItemPeloEdital({ propostaId: proposta.id, numero: item.numero }),
                  `Item ${item.numero} atualizado pelo edital. Confira a quantidade e os valores.`,
                )
              }
              aoEscolherProduto={() => setProdutoPara(item.numero)}
              aoAtualizarPeloCatalogo={() => {
                const produtoId = item.produtoId;
                if (!produtoId) return;
                noItem(
                  item.numero,
                  null,
                  () => salvarItemDaProposta({ propostaId: proposta.id, numero: item.numero, campos: { produtoId } }),
                  `Item ${item.numero} atualizado pelo catálogo.`,
                );
              }}
            />
          ))}
        </div>
      )}

      {pronta ? null : (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" size="lg" disabled={ocupado || semEdital} onClick={() => setIncluindo(true)} data-testid="incluir-item">
            <Plus aria-hidden />
            Incluir item do edital
          </Button>
          {semEdital ? (
            <p className="text-sm text-muted-foreground">
              Os itens deste edital não estão mais guardados no site, então não dá para incluir outros itens nem conferir se o edital mudou.
            </p>
          ) : null}
        </div>
      )}

      {itens.length > 0 ? (
        <section className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-5" data-testid="acoes-embaixo">
          {acoesDaProposta("-embaixo")}
        </section>
      ) : null}

      <EscolherProduto
        item={itemDoProduto ? { numero: itemDoProduto.numero, descricao: itemDoProduto.descricao } : null}
        temProduto={Boolean(itemDoProduto?.produtoId)}
        aoFechar={() => setProdutoPara(null)}
        aoEscolher={(produtoId) => {
          if (!itemDoProduto) return;
          const numero = itemDoProduto.numero;
          setProdutoPara(null);
          noItem(
            numero,
            null,
            () => salvarItemDaProposta({ propostaId: proposta.id, numero, campos: { produtoId } }),
            produtoId ? `Item ${numero}: dados trazidos do catálogo.` : `Item ${numero} sem produto do catálogo.`,
          );
        }}
      />
      <IncluirItens
        aberto={incluindo}
        propostaId={proposta.id}
        padraoDoGrupo={dados.padraoDoGrupo}
        ehDono={ehDono}
        aoIncluir={incluir}
        aoFechar={() => setIncluindo(false)}
      />
    </>
  );
}

/**
 * O que a extensão avisou ter feito no Compras.gov.br. O site só sabe o que a extensão viu com a
 * tela do portal aberta: o texto diz o fato e a hora, não o estado do portal agora.
 */
function NoPortal({ resumo }: { resumo: ResumoNoPortal }) {
  const completo = resumo.entram > 0 && resumo.conferem === resumo.entram;
  const atencao = resumo.propostaMudou.length + resumo.mudouNoPortal.length > 0;
  const item = (n: number) => (n === 1 ? "O item" : "Os itens");
  return (
    <section
      className={cn("mb-4 rounded-xl border bg-card p-4 text-sm", atencao && "border-amber-500")}
      aria-labelledby="no-portal-titulo"
      data-testid="no-portal"
    >
      <h2 id="no-portal-titulo" className="text-xs font-medium text-muted-foreground">
        No portal, pela extensão
      </h2>
      <p className="mt-1 flex items-center gap-1.5">
        {completo ? <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden /> : null}
        <span>
          <span className="text-lg font-semibold tabular-nums" data-testid="no-portal-conta">
            {resumo.conferem} de {resumo.entram}
          </span>{" "}
          {resumo.entram === 1 ? "item da proposta gravado ou conferido" : "itens da proposta gravados ou conferidos"} no Compras.gov.br.
        </span>
      </p>
      {resumo.ultimo ? (
        <p className="mt-1 text-muted-foreground" data-testid="no-portal-ultimo">
          Último registro: {formatarDataHora(resumo.ultimo.em)}
          {resumo.ultimo.pessoa ? `, no navegador de ${resumo.ultimo.pessoa}` : ""}.
        </p>
      ) : (
        <p className="mt-1 text-muted-foreground">
          A extensão ainda não avisou nenhum item. Com a proposta pronta, abra a tela “Cadastrar proposta” do pregão no portal com a extensão
          ligada.
        </p>
      )}
      {atencao || (resumo.ultimo && resumo.semRegistro.length > 0) ? (
        <ul className="mt-2 grid gap-1">
          {resumo.mudouNoPortal.length > 0 ? (
            <li className="flex items-start gap-1.5" data-testid="no-portal-mudou-no-portal">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
              <span>
                {item(resumo.mudouNoPortal.length)} {listarItens(resumo.mudouNoPortal)}: a extensão viu que o que está salvo no portal deixou
                de ser o da proposta. Confira no portal.
              </span>
            </li>
          ) : null}
          {resumo.propostaMudou.length > 0 ? (
            <li className="flex items-start gap-1.5" data-testid="no-portal-proposta-mudou">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
              <span>
                {item(resumo.propostaMudou.length)} {listarItens(resumo.propostaMudou)}: a proposta mudou aqui no site depois do cadastro. Falta
                levar de novo ao portal.
              </span>
            </li>
          ) : null}
          {resumo.ultimo && resumo.semRegistro.length > 0 ? (
            <li className="text-muted-foreground" data-testid="no-portal-sem-registro">
              Ainda sem registro da extensão: {resumo.semRegistro.length === 1 ? "item" : "itens"} {listarItens(resumo.semRegistro)}.
            </li>
          ) : null}
        </ul>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        O site mostra o que a extensão viu na hora em que a tela do portal estava aberta, sem guardar nenhum valor lido de lá. O que for
        alterado direto no portal depois só aparece aqui quando a extensão abrir a tela de novo. Antes da disputa, confira no portal.
      </p>
    </section>
  );
}

/** Aviso de grupo em que a proposta entra com só uma parte dos itens (o portal exige o grupo inteiro). */
function GrupoPelaMetade({
  grupo,
  dados,
  ehDono,
  parado,
  aoCompletar,
}: {
  grupo: GrupoIncompleto;
  dados: DadosDaProposta;
  ehDono: boolean;
  parado: boolean;
  aoCompletar: () => void;
}) {
  const padrao = dados.padraoDoGrupo;
  return (
    <div
      className="mb-3 grid gap-2 rounded-lg border border-amber-500 bg-amber-50 p-3 text-sm dark:bg-amber-950/40"
      data-testid={`grupo-${grupo.lote}`}
    >
      <p className="flex items-start gap-1.5 font-medium">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
        Lote {grupo.lote}: a proposta entra com só uma parte dos itens. Quando o julgamento é por grupo, o portal exige todos.
      </p>
      {grupo.desmarcados.length > 0 ? (
        <p>
          {grupo.desmarcados.length === 1 ? "O item" : "Os itens"} {lista(grupo.desmarcados)}{" "}
          {grupo.desmarcados.length === 1 ? "está na proposta, mas desmarcado" : "estão na proposta, mas desmarcados"}: marque para entrar.
        </p>
      ) : null}
      {grupo.faltam.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>
            {grupo.faltam.length === 1 ? "Falta o item" : "Faltam os itens"} {lista(grupo.faltam)}.
          </span>
          {padrao ? (
            <Button variant="outline" size="sm" disabled={parado} onClick={aoCompletar} data-testid={`completar-grupo-${grupo.lote}`}>
              Completar o grupo ({formatarMoeda(padrao.valor)} · {padrao.marca})
            </Button>
          ) : ehDono ? (
            <Link href="/configuracoes#proposta" className="font-medium underline underline-offset-4">
              Defina em Configurações o valor e a marca padrão para completar o grupo
            </Link>
          ) : (
            <span>Para completar com um clique, o dono da empresa precisa definir o valor e a marca padrão em Configurações.</span>
          )}
        </div>
      ) : null}
    </div>
  );
}
