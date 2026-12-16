"use client";

import { LoaderCircle } from "lucide-react";
import { startTransition, useActionState, useState } from "react";

import { salvarDeclaracoesDaProposta } from "@/app/(app)/configuracoes/actions";
import { MensagemErro, MensagemOk } from "@/components/formulario/mensagens";
import { Button } from "@/components/ui/button";
import type { EstadoFormulario } from "@/lib/estado-formulario";
import {
  DECLARACOES_DE_DESEMPATE,
  ROTULO_DA_RESPOSTA,
  TERMO_DE_ACEITACAO,
  type RespostaDeDesempate,
} from "@/lib/proposta/declaracoes";

export type PadraoDasDeclaracoes = {
  aceitarTermo: boolean;
  equidade: RespostaDeDesempate;
  integridade: RespostaDeDesempate;
};

const CAIXA = "mt-0.5 size-4 shrink-0 rounded border-input accent-primary disabled:opacity-60";
const RESPOSTAS: RespostaDeDesempate[] = ["sim", "nao", "nao_marcar"];

function TextoDoTermo() {
  return (
    <details className="rounded-lg border p-3 text-sm" data-testid="texto-do-termo">
      <summary className="cursor-pointer font-medium">Ler as nove declarações do Termo de Aceitação</summary>
      <div className="mt-3 grid gap-3">
        {TERMO_DE_ACEITACAO.map((grupo) => (
          <div key={grupo.titulo}>
            <p className="font-medium">{grupo.titulo}</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              {grupo.declaracoes.map((texto) => (
                <li key={texto}>{texto}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

/**
 * Resposta padrão da empresa às declarações da tela de proposta do Compras.gov.br. Só o
 * responsável autoriza; cada autorização fica registrada com nome e data.
 */
export function DeclaracoesDaProposta({ ehDono, padrao }: { ehDono: boolean; padrao: PadraoDasDeclaracoes | null }) {
  const [estado, enviar, enviando] = useActionState<EstadoFormulario, FormData>(salvarDeclaracoesDaProposta, {});
  const [aceitarTermo, setAceitarTermo] = useState(padrao?.aceitarTermo ?? false);
  const [respostas, setRespostas] = useState<Record<"equidade" | "integridade", RespostaDeDesempate>>({
    equidade: padrao?.equidade ?? "nao_marcar",
    integridade: padrao?.integridade ?? "nao_marcar",
  });
  const [ciente, setCiente] = useState(false);

  // Depois de salvar, a caixa de autorização volta a ficar em branco: vale para a próxima mudança.
  const [salvoEm, setSalvoEm] = useState<EstadoFormulario | null>(null);
  if (estado.mensagem && estado !== salvoEm) {
    setSalvoEm(estado);
    setCiente(false);
  }

  if (!ehDono) {
    return (
      <div className="flex flex-col gap-3" data-testid="declaracoes-leitura">
        <TextoDoTermo />
        <p className="text-sm text-muted-foreground">
          {padrao
            ? `Termo de Aceitação: ${padrao.aceitarTermo ? "a extensão marca" : "a extensão não marca"}. ${DECLARACOES_DE_DESEMPATE.map(
                (d) => `${d.titulo}: ${ROTULO_DA_RESPOSTA[padrao[d.campo]]}`,
              ).join(". ")}.`
            : "A empresa ainda não definiu um padrão."}{" "}
          Só o responsável pela empresa muda esta configuração.
        </p>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      data-testid="formulario-das-declaracoes"
      // Envio pelo onSubmit, e não por "action": assim o navegador não desfaz as escolhas quando a ação devolve erro.
      onSubmit={(evento) => {
        evento.preventDefault();
        const dados = new FormData(evento.currentTarget);
        startTransition(() => enviar(dados));
      }}
    >
      <TextoDoTermo />
      <label className="flex items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          name="aceitar_termo"
          checked={aceitarTermo}
          onChange={(evento) => setAceitarTermo(evento.target.checked)}
          className={CAIXA}
          data-testid="declaracoes-aceitar-termo"
        />
        <span>
          <span className="font-medium">A extensão pode marcar as nove declarações do Termo de Aceitação e confirmar</span>
          <span className="block text-muted-foreground">Desmarcado, você aceita o termo no portal, como hoje.</span>
        </span>
      </label>

      {DECLARACOES_DE_DESEMPATE.map((declaracao) => (
        <fieldset key={declaracao.campo} className="grid gap-1.5 text-sm">
          <legend className="font-medium">Desempate: {declaracao.titulo}</legend>
          <p className="text-muted-foreground">{declaracao.resumo}</p>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1.5">
            {RESPOSTAS.map((resposta) => (
              <label key={resposta} className="flex items-center gap-2">
                <input
                  type="radio"
                  name={declaracao.campo}
                  value={resposta}
                  checked={respostas[declaracao.campo] === resposta}
                  onChange={() => setRespostas((atual) => ({ ...atual, [declaracao.campo]: resposta }))}
                  className="size-4 accent-primary"
                  data-testid={`declaracoes-${declaracao.campo}-${resposta}`}
                />
                {ROTULO_DA_RESPOSTA[resposta]}
              </label>
            ))}
          </div>
        </fieldset>
      ))}

      <label className="flex items-start gap-2.5 rounded-lg border p-3 text-sm">
        <input
          type="checkbox"
          name="ciente"
          checked={ciente}
          onChange={(evento) => setCiente(evento.target.checked)}
          className={CAIXA}
          data-testid="declaracoes-ciente"
        />
        <span>
          <span className="font-medium">Li as declarações e autorizo este padrão em nome da empresa</span>
          <span className="block text-muted-foreground">
            São declarações legais: a empresa responde por elas em cada licitação. Fica registrado quem autorizou e quando.
          </span>
        </span>
      </label>

      <MensagemErro>{estado.erro}</MensagemErro>
      <MensagemOk>{estado.mensagem}</MensagemOk>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={enviando} aria-busy={enviando}>
          {enviando ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          Salvar e registrar
        </Button>
      </div>
    </form>
  );
}
