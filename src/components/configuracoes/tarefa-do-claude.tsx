"use client";

import { LoaderCircle, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { pedirTesteDoClaude, removerTarefaDoClaude, salvarTarefaDoClaude } from "@/app/(app)/configuracoes/actions";
import { BotaoEnviar } from "@/components/formulario/botao-enviar";
import { MensagemErro, MensagemOk } from "@/components/formulario/mensagens";
import { EnvioAoClaude } from "@/components/monitoramento/envio-ao-claude";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { EstadoFormulario } from "@/lib/estado-formulario";
import { codigoDaTarefa, lerEnvio, type EnvioNaTela } from "@/lib/monitoramento/claude-tela";
import { criarClienteNavegador } from "@/lib/supabase/client";

export type TarefaGuardada = { endereco: string; ligado: boolean; chaveEm: string };

const CAIXA = "mt-0.5 size-4 shrink-0 rounded border-input accent-primary disabled:opacity-60";
const ESPERA_DO_TESTE_MS = 90_000;

/** Acompanha o envio de teste até o robô dizer o que aconteceu. */
function useTeste() {
  const [supabase] = useState(criarClienteNavegador);
  const [envio, setEnvio] = useState<EnvioNaTela | null>(null);
  const [agora, setAgora] = useState<Date | null>(null);
  const [esperando, setEsperando] = useState(false);
  const relogio = useRef<ReturnType<typeof setInterval> | null>(null);
  const router = useRouter();

  function parar() {
    if (relogio.current) clearInterval(relogio.current);
    relogio.current = null;
    setEsperando(false);
  }
  useEffect(() => () => void (relogio.current && clearInterval(relogio.current)), []);

  async function pedir() {
    if (esperando) return;
    setEsperando(true);
    setEnvio(null);
    const pedido = await pedirTesteDoClaude();
    if (!pedido.ok) {
      parar();
      toast.error(pedido.erro);
      return;
    }
    const inicio = Date.now();
    setAgora(new Date());
    setEnvio({ situacao: "pendente", em: null, sessaoUrl: null, erro: null });
    relogio.current = setInterval(async () => {
      const { data } = await supabase.from("claude_envios").select("situacao, criado_em, concluido_em, sessao_url, erro").eq("id", pedido.envioId).maybeSingle();
      const lido = data ? lerEnvio(data.situacao, data.concluido_em ?? data.criado_em, data.sessao_url, data.erro) : null;
      if (lido && lido.situacao !== "pendente") {
        parar();
        setAgora(new Date());
        setEnvio(lido);
        router.refresh();
      } else if (Date.now() - inicio > ESPERA_DO_TESTE_MS) {
        parar();
        setEnvio({ situacao: "falhou", em: null, sessaoUrl: null, erro: "o robô não respondeu em um minuto e meio. Recarregue a página daqui a pouco para ver o resultado." });
        router.refresh();
      }
    }, 2_000);
  }

  return { envio, agora, esperando, pedir };
}

/**
 * Configuração da tarefa agendada do Claude que os alertas urgentes disparam. A chave é escrita
 * aqui e vai para a área fechada do banco: depois de salva, não aparece mais em tela nenhuma.
 */
export function TarefaDoClaude({ ehDono, tarefa }: { ehDono: boolean; tarefa: TarefaGuardada | null }) {
  const [estado, enviar] = useActionState<EstadoFormulario, FormData>(salvarTarefaDoClaude, {});
  const [endereco, setEndereco] = useState(tarefa?.endereco ?? "");
  const [chave, setChave] = useState("");
  const [ligado, setLigado] = useState(tarefa?.ligado ?? true);
  const [removendo, iniciarRemocao] = useTransition();
  const teste = useTeste();

  // Depois de salvar, a chave some do campo: ela já está guardada.
  const [salvoEm, setSalvoEm] = useState<EstadoFormulario | null>(null);
  if (estado.mensagem && estado !== salvoEm) {
    setSalvoEm(estado);
    setChave("");
  }

  function remover() {
    if (!window.confirm("Remover a tarefa do Claude? O endereço e a chave são apagados, e os alertas urgentes voltam a avisar só no site.")) return;
    iniciarRemocao(async () => {
      const r = await removerTarefaDoClaude();
      if (r.ok) {
        setEndereco("");
        setChave("");
        setLigado(true);
        toast.success(r.mensagem);
      } else toast.error(r.erro);
    });
  }

  if (!ehDono) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="tarefa-do-claude-leitura">
        {tarefa
          ? `A empresa tem uma tarefa do Claude configurada (${codigoDaTarefa(tarefa.endereco)}), com o disparo ${tarefa.ligado ? "ligado" : "desligado"}.`
          : "A empresa ainda não configurou uma tarefa do Claude."}{" "}
        Só o responsável pela empresa muda esta configuração.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <form action={enviar} className="flex flex-col gap-4" data-testid="formulario-da-tarefa-do-claude">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="claude-endereco">Endereço de disparo</Label>
          <Input
            id="claude-endereco"
            name="endereco"
            value={endereco}
            onChange={(evento) => setEndereco(evento.target.value)}
            maxLength={300}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://api.anthropic.com/v1/claude_code/routines/trig_…/fire"
            data-testid="claude-endereco"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="claude-chave">Chave de disparo</Label>
          <Input
            id="claude-chave"
            name="chave"
            type="password"
            value={chave}
            onChange={(evento) => setChave(evento.target.value)}
            maxLength={600}
            autoComplete="off"
            spellCheck={false}
            placeholder={tarefa ? "Guardada. Preencha só para trocar." : "Cole a chave gerada na tela da tarefa"}
            data-testid="claude-chave"
          />
          <p className="text-xs text-muted-foreground">
            A chave fica guardada em área fechada do banco e não volta a aparecer aqui. Ela só serve para disparar esta tarefa. Se precisar trocar, gere outra na tela
            da tarefa no Claude.
          </p>
        </div>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="ligado" checked={ligado} onChange={(evento) => setLigado(evento.target.checked)} className={CAIXA} data-testid="claude-ligado" />
          <span>
            <span className="font-medium">Disparar a tarefa quando chegar um alerta urgente</span>
            <span className="block text-muted-foreground">Desligado, os alertas urgentes avisam só no site. O teste funciona dos dois jeitos.</span>
          </span>
        </label>
        <MensagemErro>{estado.erro}</MensagemErro>
        <MensagemOk>{estado.mensagem}</MensagemOk>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {tarefa ? (
              <>
                <Button type="button" variant="outline" size="sm" disabled={teste.esperando} aria-busy={teste.esperando} onClick={() => void teste.pedir()} data-testid="claude-testar">
                  {teste.esperando ? <LoaderCircle className="animate-spin" aria-hidden /> : <Send aria-hidden />}
                  {teste.esperando ? "Enviando o teste…" : "Enviar teste"}
                </Button>
                <Button type="button" variant="ghost" size="sm" disabled={removendo} onClick={remover} data-testid="claude-remover">
                  <Trash2 aria-hidden />
                  Remover
                </Button>
              </>
            ) : null}
          </div>
          <BotaoEnviar size="lg">Salvar tarefa</BotaoEnviar>
        </div>
      </form>
      {teste.envio && teste.agora ? (
        <div className="rounded-lg border p-2.5" role="status" data-testid="resultado-do-teste">
          <p className="text-sm font-medium">Teste</p>
          <EnvioAoClaude envio={teste.envio} agora={teste.agora} className="mt-1" />
          {teste.envio.situacao === "enviado" ? (
            <p className="mt-1 text-xs text-muted-foreground">O Claude abriu uma sessão nova com o texto do teste. O teste não leva mensagem de nenhum pregão.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
