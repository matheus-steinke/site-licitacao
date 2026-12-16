"use client";

import { CircleAlert, Download, FileSpreadsheet, LoaderCircle, TriangleAlert, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import {
  baixarPlanilhaDaProposta,
  conferirPlanilhaDaProposta,
  importarPlanilhaDaProposta,
} from "@/app/(app)/quadro/[id]/proposta/actions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatarMoeda } from "@/lib/formato";
import { ErroDeArquivo, lerPlanilha } from "@/lib/importacao/arquivo";
import {
  emFaixas,
  lerLinhasDaPlanilha,
  ROTULO_DO_DADO_FALTANDO,
  type ConferenciaDaPlanilha,
  type LinhaDaPlanilha,
} from "@/lib/proposta/planilha";

const LIMITE_DO_ARQUIVO = 10 * 1024 * 1024;
const ERROS_NA_TELA = 100;

function baixar(nome: string, conteudo: Blob) {
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  link.click();
  URL.revokeObjectURL(url);
}

const plural = (n: number, um: string, varios: string) => `${n.toLocaleString("pt-BR")} ${n === 1 ? um : varios}`;

type Conferida = {
  arquivo: string;
  linhas: LinhaDaPlanilha[];
  emBranco: number;
  colunasIgnoradas: string[];
  conferencia: ConferenciaDaPlanilha;
};

/** Baixar a planilha da licitação e importar a planilha preenchida (que passa a ser a proposta). */
export function PlanilhaDaProposta({
  oportunidadeId,
  temProposta,
  podeImportar,
  semEdital,
}: {
  oportunidadeId: string;
  temProposta: boolean;
  /** false com a proposta marcada como pronta. */
  podeImportar: boolean;
  /** Os itens do edital não estão mais guardados: não há planilha para montar. */
  semEdital: boolean;
}) {
  const [baixando, setBaixando] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [conferida, setConferida] = useState<Conferida | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  /** Só a resposta do arquivo escolhido por último vale. */
  const pedido = useRef(0);

  async function baixarPlanilha() {
    setBaixando(true);
    try {
      const resposta = await baixarPlanilhaDaProposta(oportunidadeId);
      if (!resposta.ok) {
        toast.error(resposta.erro);
        return;
      }
      const { gerarExcelDaProposta } = await import("@/lib/proposta/planilha-excel");
      baixar(resposta.nome, await gerarExcelDaProposta(resposta.linhas));
    } catch {
      toast.error("Não foi possível baixar a planilha. Tente de novo.");
    } finally {
      setBaixando(false);
    }
  }

  function recomecar() {
    pedido.current++;
    setConferida(null);
    setErro(null);
    setLendo(false);
    if (campo.current) campo.current.value = "";
  }

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    recomecar();
    const meu = pedido.current;
    if (arquivo.size > LIMITE_DO_ARQUIVO) {
      setErro("O arquivo passa de 10 MB.");
      return;
    }
    setLendo(true);
    try {
      const lido = lerLinhasDaPlanilha(await lerPlanilha(arquivo.name, await arquivo.arrayBuffer()));
      if (meu !== pedido.current) return;
      if ("erro" in lido) {
        setErro(lido.erro);
        return;
      }
      const resposta = await conferirPlanilhaDaProposta({ oportunidadeId, linhas: lido.linhas });
      if (meu !== pedido.current) return;
      if (!resposta.ok) setErro(resposta.erro);
      else setConferida({ arquivo: arquivo.name, ...lido, conferencia: resposta.conferencia });
    } catch (falha) {
      if (meu !== pedido.current) return;
      setErro(falha instanceof ErroDeArquivo ? falha.message : "Não consegui ler o arquivo. Tente salvar de novo e importar.");
    } finally {
      if (meu === pedido.current) setLendo(false);
    }
  }

  async function importar() {
    if (!conferida) return;
    setGravando(true);
    try {
      const resposta = await importarPlanilhaDaProposta({
        oportunidadeId,
        linhas: conferida.linhas,
        arquivo: conferida.arquivo.slice(0, 200),
        semAsLinhasComErro: conferida.conferencia.linhasComErro > 0,
      });
      if (!resposta.ok) {
        setErro(resposta.erro);
        setConferida(null);
        return;
      }
      toast.success(`A planilha agora é a proposta: ${plural(resposta.itens, "item", "itens")}. Confira item por item.`);
      setAberto(false);
      recomecar();
    } catch {
      setErro("A importação não foi concluída. Confira sua conexão e tente de novo.");
      setConferida(null);
    } finally {
      setGravando(false);
    }
  }

  const c = conferida?.conferencia;
  const comErro = c ? c.linhas.filter((l) => l.erros.length > 0) : [];

  return (
    <>
      <Button variant="outline" size="sm" disabled={baixando || semEdital} onClick={baixarPlanilha} data-testid="baixar-planilha">
        {baixando ? <LoaderCircle className="animate-spin" aria-hidden /> : <Download aria-hidden />}
        Baixar planilha
      </Button>
      {podeImportar ? (
        <Button variant="outline" size="sm" disabled={semEdital} onClick={() => setAberto(true)} data-testid="importar-planilha">
          <Upload aria-hidden />
          Importar planilha
        </Button>
      ) : null}

      <Dialog
        open={aberto}
        onOpenChange={(abrir) => {
          if (abrir || gravando) return;
          setAberto(false);
          recomecar();
        }}
      >
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl" data-testid="dialogo-da-planilha">
          <DialogHeader>
            <DialogTitle>Importar planilha da proposta</DialogTitle>
            <DialogDescription>
              A planilha manda: o que estiver preenchido nela passa a ser a proposta{temProposta ? ", e o item que não estiver sai" : ""}. Basta o
              número do item e o ID do produto; o resto vem do catálogo. Nada é gravado antes de você conferir, e nada é enviado ao portal.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={campo}
              type="file"
              accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              aria-label="Arquivo da planilha"
              data-testid="arquivo-da-planilha"
              disabled={lendo || gravando}
              onChange={(evento) => void escolher(evento.target.files?.[0])}
            />
            <Button variant={conferida ? "outline" : "default"} size="lg" disabled={lendo || gravando} onClick={() => campo.current?.click()}>
              {lendo ? <LoaderCircle className="animate-spin" aria-hidden /> : <FileSpreadsheet aria-hidden />}
              {lendo ? "Conferindo…" : conferida ? "Escolher outro arquivo" : "Escolher arquivo (.xlsx ou .csv)"}
            </Button>
            {conferida ? <span className="min-w-0 truncate text-sm text-muted-foreground">{conferida.arquivo}</span> : null}
          </div>

          {erro ? (
            <p className="flex items-start gap-1.5 text-sm text-destructive" role="alert" data-testid="erro-da-planilha">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {erro}
            </p>
          ) : null}

          {conferida && c ? (
            <div className="grid gap-3" data-testid="conferencia-da-planilha">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Quadro rotulo="Entram na proposta" valor={c.itens.length} teste="planilha-entram" />
                <Quadro rotulo="Novos" valor={c.novos.length} teste="planilha-novos" />
                <Quadro rotulo="Alterados" valor={c.alterados.length} teste="planilha-alterados" />
                <Quadro rotulo="Saem da proposta" valor={c.saem.length} tom={c.saem.length > 0 ? "aviso" : undefined} teste="planilha-saem" />
              </div>
              <p className="text-sm">
                Valor total da proposta pela planilha: <strong data-testid="planilha-total">{formatarMoeda(c.valorTotal)}</strong>
                {c.iguais.length > 0 ? ` · ${plural(c.iguais.length, "item fica como está", "itens ficam como estão")}` : ""}
              </p>

              {c.saem.length > 0 ? (
                <Aviso teste="planilha-lista-saem">
                  {c.saem.length === 1 ? "Sai da proposta o item" : "Saem da proposta os itens"} {emFaixas(c.saem)} (
                  {c.saem.length === 1 ? "não está preenchido" : "não estão preenchidos"} na planilha). Dá para incluir de novo depois.
                </Aviso>
              ) : null}
              {c.desmarcadosQueSaem.length > 0 ? (
                <p className="text-sm text-muted-foreground">
                  {plural(c.desmarcadosQueSaem.length, "item que estava desmarcado sai", "itens que estavam desmarcados saem")} da lista também (
                  {emFaixas(c.desmarcadosQueSaem)}).
                </p>
              ) : null}

              {comErro.length > 0 ? (
                <div className="grid gap-1.5">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-destructive">
                    <CircleAlert className="size-4 shrink-0" aria-hidden />
                    {plural(comErro.length, "linha com erro não entra", "linhas com erro não entram")}
                  </p>
                  <ul className="max-h-48 divide-y overflow-y-auto rounded-lg border text-sm" data-testid="planilha-erros">
                    {comErro.slice(0, ERROS_NA_TELA).map((l) => (
                      <li key={l.linha} className="flex gap-3 p-2">
                        <span className="w-20 shrink-0 text-muted-foreground tabular-nums">Linha {l.linha}</span>
                        <span className="min-w-0 break-words">{l.erros.join("; ")}</span>
                      </li>
                    ))}
                  </ul>
                  {comErro.length > ERROS_NA_TELA ? (
                    <p className="text-xs text-muted-foreground">
                      Mostrando {ERROS_NA_TELA} de {comErro.length}.
                    </p>
                  ) : null}
                  <p className="text-sm text-muted-foreground">
                    Corrija a planilha e escolha o arquivo de novo, ou importe sem {comErro.length === 1 ? "essa linha" : "essas linhas"}.
                  </p>
                </div>
              ) : null}

              {c.faltando.length > 0 ? (
                <div className="grid gap-1 text-sm" data-testid="planilha-faltando">
                  <p className="flex items-center gap-1.5 font-medium">
                    <TriangleAlert className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
                    Entram com dado faltando (a proposta mostra o que falta e não fica pronta sem ele)
                  </p>
                  <ul className="grid gap-0.5 pl-6 text-muted-foreground">
                    {c.faltando.map(([dado, numeros]) => (
                      <li key={dado}>
                        {ROTULO_DO_DADO_FALTANDO[dado]}: {numeros.length === 1 ? "item" : "itens"} {emFaixas(numeros)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {c.precoDiferenteDoCatalogo.length > 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="planilha-preco-diferente">
                  Preço da planilha diferente do catálogo (vale a planilha): {c.precoDiferenteDoCatalogo.length === 1 ? "item" : "itens"}{" "}
                  {emFaixas(c.precoDiferenteDoCatalogo)}.
                </p>
              ) : null}
              {conferida.emBranco > 0 ? (
                <p className="text-sm text-muted-foreground" data-testid="planilha-em-branco">
                  {plural(conferida.emBranco, "linha sem nada preenchido fica de fora", "linhas sem nada preenchido ficam de fora")}.
                </p>
              ) : null}
              {conferida.colunasIgnoradas.length > 0 ? (
                <p className="text-sm text-muted-foreground">Colunas que o site não usa: {conferida.colunasIgnoradas.slice(0, 10).join(", ")}.</p>
              ) : null}
            </div>
          ) : null}

          {conferida && c ? (
            <DialogFooter>
              <Button size="lg" disabled={gravando || c.itens.length === 0} onClick={() => void importar()} data-testid="confirmar-planilha">
                {gravando ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
                {gravando
                  ? "Gravando…"
                  : c.itens.length === 0
                    ? "Nenhuma linha pode entrar"
                    : comErro.length > 0
                      ? comErro.length === 1
                        ? "Importar sem a linha com erro"
                        : `Importar sem as ${comErro.length.toLocaleString("pt-BR")} linhas com erro`
                      : temProposta
                        ? "Substituir a proposta por esta planilha"
                        : "Criar a proposta com esta planilha"}
              </Button>
            </DialogFooter>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Quadro({ rotulo, valor, tom, teste }: { rotulo: string; valor: number; tom?: "aviso"; teste: string }) {
  return (
    <div className="rounded-lg border p-2.5">
      <p className={`text-xl font-semibold tabular-nums ${tom === "aviso" ? "text-amber-700 dark:text-amber-400" : ""}`} data-testid={teste}>
        {valor.toLocaleString("pt-BR")}
      </p>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
    </div>
  );
}

function Aviso({ children, teste }: { children: React.ReactNode; teste: string }) {
  return (
    <p className="flex items-start gap-1.5 rounded-lg border border-amber-500 bg-amber-50 p-2.5 text-sm dark:bg-amber-950/40" data-testid={teste}>
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
      <span>{children}</span>
    </p>
  );
}
