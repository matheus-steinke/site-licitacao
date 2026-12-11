"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { ligarMonitoramento, mudarLimiteDeMonitoramento } from "@/app/(app)/admin/monitoramento/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Liga e desliga o robô. Ligar pede confirmação, porque passa a gerar cobrança do Serpro. */
export function ChaveDoRobo({ ligado }: { ligado: boolean }) {
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, iniciar] = useTransition();

  function mudar(para: boolean) {
    iniciar(async () => {
      const resultado = await ligarMonitoramento(para);
      setConfirmando(false);
      if (resultado.ok) toast.success(para ? "Robô ligado." : "Robô desligado.");
      else toast.error(resultado.erro);
    });
  }

  if (ligado) {
    return (
      <Button variant="outline" disabled={enviando} onClick={() => mudar(false)}>
        {enviando ? "Desligando…" : "Desligar o robô"}
      </Button>
    );
  }
  if (!confirmando) return <Button onClick={() => setConfirmando(true)}>Ligar o robô</Button>;
  return (
    <div className="grid gap-2 rounded-lg border border-amber-500 bg-amber-50 p-3 text-sm dark:bg-amber-950/40">
      <p>
        Com o robô ligado, cada licitação acompanhada é consultada no Serpro a cada 15 segundos e entra na cobrança do mês (R$ 1,56 por licitação, no contrato
        atual). Confirma?
      </p>
      <div className="flex gap-2">
        <Button disabled={enviando} onClick={() => mudar(true)}>
          {enviando ? "Ligando…" : "Sim, ligar"}
        </Button>
        <Button variant="outline" disabled={enviando} onClick={() => setConfirmando(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}

/** Campo do limite mensal de uma empresa. */
export function LimiteDaEmpresa({ orgId, limite, empresa }: { orgId: string; limite: number; empresa: string }) {
  const [valor, setValor] = useState(String(limite));
  const [enviando, iniciar] = useTransition();
  const numero = /^\d{1,6}$/.test(valor.trim()) ? Number(valor.trim()) : null;

  return (
    <form
      className="flex items-center justify-end gap-2"
      onSubmit={(evento) => {
        evento.preventDefault();
        if (numero === null) return;
        iniciar(async () => {
          const resultado = await mudarLimiteDeMonitoramento({ orgId, limite: numero });
          if (resultado.ok) toast.success(`Limite de ${empresa}: ${numero} por mês.`);
          else toast.error(resultado.erro);
        });
      }}
    >
      <Input
        aria-label={`Limite mensal de ${empresa}`}
        inputMode="numeric"
        value={valor}
        onChange={(evento) => setValor(evento.target.value)}
        aria-invalid={numero === null}
        className="h-8 w-24 text-right tabular-nums"
      />
      <Button type="submit" size="sm" variant="outline" disabled={enviando || numero === null || numero === limite}>
        {enviando ? "Salvando…" : "Salvar"}
      </Button>
    </form>
  );
}
