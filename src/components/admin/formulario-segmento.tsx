"use client";

import { useActionState, useState } from "react";

import { excluirSegmento, salvarSegmento } from "@/app/(app)/admin/segmentos/actions";
import { BotaoEnviar } from "@/components/formulario/botao-enviar";
import { MensagemErro, MensagemOk } from "@/components/formulario/mensagens";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { EstadoFormulario } from "@/lib/estado-formulario";
import { lerConfiguracaoDaNota } from "@/lib/nota/configuracao";
import { lerTermos } from "@/lib/termos";

type Segmento = {
  id: string;
  nome: string;
  ordem: number;
  ativo: boolean;
  palavras_chave: string[];
  sinonimos: string[];
  exclusoes: string[];
  /** A regra de produtos do segmento (JSON), quando há. */
  regra_nota?: unknown;
};

/** Confere a regra enquanto a pessoa edita: diz o que entendeu ou o que está errado. */
function conferirRegra(texto: string): { ok: boolean; mensagem: string } {
  if (texto.trim() === "") {
    return { ok: true, mensagem: "Sem regra de produtos: o segmento vale só pelas palavras-chave acima." };
  }
  let json: unknown;
  try {
    json = JSON.parse(texto);
  } catch (erro) {
    return { ok: false, mensagem: `O texto não é um JSON válido: ${erro instanceof Error ? erro.message : "erro de formato"}.` };
  }
  try {
    const regra = lerConfiguracaoDaNota(json);
    return {
      ok: true,
      mensagem: `Regra válida: ${regra.pdms.length} nomes de produto, ${regra.objetoForte.length} termos fortes de objeto, ${regra.editalConfirma.length} termos procurados no edital. Alta a partir de ${regra.faixas.alta}, revisar a partir de ${regra.faixas.revisar}.`,
    };
  } catch (erro) {
    return { ok: false, mensagem: erro instanceof Error ? erro.message : "Regra inválida." };
  }
}

function CampoTermos({
  nome,
  rotulo,
  ajuda,
  valor,
  aoMudar,
  linhas,
}: {
  nome: string;
  rotulo: string;
  ajuda: string;
  valor: string;
  aoMudar: (v: string) => void;
  linhas: number;
}) {
  const total = lerTermos(valor).length;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={nome}>{rotulo}</Label>
        <span className="text-xs text-muted-foreground tabular-nums">
          {total} {total === 1 ? "termo" : "termos"}
        </span>
      </div>
      <Textarea
        id={nome}
        name={nome}
        value={valor}
        onChange={(e) => aoMudar(e.target.value)}
        rows={linhas}
        spellCheck={false}
        aria-describedby={`${nome}-ajuda`}
        className="font-mono text-sm"
      />
      <p id={`${nome}-ajuda`} className="text-xs text-muted-foreground">
        {ajuda}
      </p>
    </div>
  );
}

/** Criação (sem `segmento`) ou edição de um segmento. Campos controlados. */
export function FormularioSegmento({ segmento }: { segmento?: Segmento }) {
  const [estado, salvar] = useActionState<EstadoFormulario, FormData>(salvarSegmento, {});
  const [estadoExcluir, excluir] = useActionState<EstadoFormulario, FormData>(excluirSegmento, {});

  const [nome, setNome] = useState(segmento?.nome ?? "");
  const [ordem, setOrdem] = useState(String(segmento?.ordem ?? 0));
  const [ativo, setAtivo] = useState(segmento?.ativo ?? true);
  const [palavras, setPalavras] = useState((segmento?.palavras_chave ?? []).join("\n"));
  const [sinonimos, setSinonimos] = useState((segmento?.sinonimos ?? []).join("\n"));
  const [exclusoes, setExclusoes] = useState((segmento?.exclusoes ?? []).join("\n"));
  const [regra, setRegra] = useState(segmento?.regra_nota ? JSON.stringify(segmento.regra_nota, null, 2) : "");
  const conferencia = conferirRegra(regra);

  return (
    <div className="flex flex-col gap-6">
      <form action={salvar} className="flex flex-col gap-5">
        {segmento ? <input type="hidden" name="id" value={segmento.id} /> : null}

        <div className="grid gap-4 sm:grid-cols-[1fr_7rem]">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="nome">Nome</Label>
            <Input
              id="nome"
              name="nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={120}
              required
              className="h-10"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ordem">Ordem</Label>
            <Input
              id="ordem"
              name="ordem"
              type="number"
              min={0}
              step={1}
              value={ordem}
              onChange={(e) => setOrdem(e.target.value)}
              className="h-10"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            name="ativo"
            checked={ativo}
            onChange={(e) => setAtivo(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-primary"
          />
          <span>
            <span className="block font-medium">Ativo</span>
            <span className="block text-muted-foreground">
              Segmentos inativos somem da escolha dos clientes e não são buscados no PNCP.
            </span>
          </span>
        </label>

        <CampoTermos
          nome="palavras_chave"
          rotulo="Palavras-chave"
          ajuda="Um termo por linha. São buscados no PNCP e usados para casar itens com o segmento."
          valor={palavras}
          aoMudar={setPalavras}
          linhas={10}
        />
        <CampoTermos
          nome="sinonimos"
          rotulo="Sinônimos e abreviações"
          ajuda="Um termo por linha. Casam itens com o segmento, mas não são buscados no PNCP."
          valor={sinonimos}
          aoMudar={setSinonimos}
          linhas={6}
        />
        <CampoTermos
          nome="exclusoes"
          rotulo="Termos de exclusão"
          ajuda="Um termo por linha. Se aparecer no item, ele não casa com este segmento."
          valor={exclusoes}
          aoMudar={setExclusoes}
          linhas={4}
        />

        <div className="flex flex-col gap-1.5 rounded-lg border p-4">
          <Label htmlFor="regra_nota">Regra de produtos (avançado)</Label>
          <p id="regra_nota-ajuda" className="text-xs text-muted-foreground">
            Opcional, em JSON. Não há mais nota nem linha de corte: a licitação entra nas Oportunidades pelo
            segmento quando um item cita uma palavra-chave acima. A regra acrescenta os nomes de produto dos
            itens (com o que confirma e o que exclui), os termos fortes do objeto e o dicionário que liga o
            catálogo ao nome-padrão; nos segmentos com regra, item de serviço não conta. Os pesos, as faixas e
            os termos de edital do arquivo continuam aceitos, mas não são usados. O modelo está em{" "}
            <code>config/busca_urologia.json</code>. Ao salvar uma mudança, o coletor classifica as licitações
            de novo e as empresas do segmento são comparadas de novo nas próximas rodadas.
          </p>
          <Textarea
            id="regra_nota"
            name="regra_nota"
            value={regra}
            onChange={(e) => setRegra(e.target.value)}
            rows={regra ? 18 : 3}
            spellCheck={false}
            aria-describedby="regra_nota-ajuda regra_nota-conferencia"
            aria-invalid={conferencia.ok ? undefined : true}
            className="font-mono text-xs"
          />
          <p
            id="regra_nota-conferencia"
            data-testid="conferencia-da-regra"
            className={conferencia.ok ? "text-xs text-muted-foreground" : "text-xs text-destructive"}
          >
            {conferencia.mensagem}
          </p>
        </div>

        <MensagemErro>{estado.erro}</MensagemErro>
        <MensagemOk>{estado.mensagem}</MensagemOk>
        <div className="flex justify-end">
          <BotaoEnviar size="lg">{segmento ? "Salvar segmento" : "Criar segmento"}</BotaoEnviar>
        </div>
      </form>

      {segmento ? (
        <form
          action={excluir}
          className="flex flex-col gap-3 rounded-lg border border-destructive/30 p-4"
          onSubmit={(evento) => {
            if (!window.confirm(`Excluir o segmento "${segmento.nome}"? Esta ação não tem volta.`)) {
              evento.preventDefault();
            }
          }}
        >
          <input type="hidden" name="id" value={segmento.id} />
          <div>
            <p className="text-sm font-medium">Excluir segmento</p>
            <p className="text-sm text-muted-foreground">
              Só é possível excluir segmentos que nenhuma organização escolheu. Para os demais,
              desmarque “Ativo”.
            </p>
          </div>
          <MensagemErro>{estadoExcluir.erro}</MensagemErro>
          <div>
            <BotaoEnviar variant="destructive">Excluir</BotaoEnviar>
          </div>
        </form>
      ) : null}
    </div>
  );
}
