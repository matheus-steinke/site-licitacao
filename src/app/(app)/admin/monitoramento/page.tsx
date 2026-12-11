import type { Metadata } from "next";

import { ChaveDoRobo, LimiteDaEmpresa } from "@/components/admin/monitoramento";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exigirAdmin } from "@/lib/auth";
import { formatarMoeda } from "@/lib/formato";
import { haQuantoTempo, horaDaConferencia, periodoDoSerpro, textoDoPeriodo } from "@/lib/monitoramento/chat";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Monitoramento · Admin" };

/** Preço por licitação consultada no mês, na primeira faixa do contrato com o Serpro (até 2.000). */
const PRECO_POR_LICITACAO = 1.56;

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-2xl font-semibold tabular-nums">{valor}</p>
      <p className="text-xs text-muted-foreground">{rotulo}</p>
    </div>
  );
}

export default async function PaginaMonitoramentoAdmin() {
  await exigirAdmin();
  const supabase = await criarClienteServidor();
  const agora = new Date();
  const periodo = periodoDoSerpro(agora);

  const [config, consultadas, conferidas, empresas, usadas] = await Promise.all([
    supabase.from("monitoramento_config").select("ligado, url_do_robo, rodada_em, rodada_ok_em, rodada_resumo").maybeSingle(),
    supabase.from("serpro_consumo").select("chave_compra, consultas, primeira_em, ultima_em").eq("periodo", periodo.inicio).order("consultas", { ascending: false }).limit(2000),
    supabase
      .from("monitoramento_compras")
      .select("compra_id, chave_compra, conferido_em, tentado_em, erro, erros_seguidos, mensagens, ultima_mensagem_em")
      .order("tentado_em", { ascending: false, nullsFirst: false })
      .limit(100),
    supabase.from("organizacoes").select("id, razao_social, limite_monitoramento").order("razao_social"),
    supabase.from("monitoramento_consumo").select("org_id").eq("periodo", periodo.inicio).limit(10000),
  ]);
  const erro = config.error ?? consultadas.error ?? conferidas.error ?? empresas.error ?? usadas.error;
  if (erro) throw new Error(`Falha ao carregar o monitoramento: ${erro.message}`);
  const linhasDoSerpro = consultadas.data ?? [];
  const linhasConferidas = conferidas.data ?? [];
  const linhasDeEmpresas = empresas.data ?? [];

  const ligado = config.data?.ligado === true;
  const resumo = (config.data?.rodada_resumo ?? null) as { compras?: number; novas?: number; erros?: number } | null;
  const licitacoes = linhasDoSerpro.length;
  const consultas = linhasDoSerpro.reduce((soma, linha) => soma + linha.consultas, 0);
  const usadasPorEmpresa = new Map<string, number>();
  for (const linha of usadas.data ?? []) usadasPorEmpresa.set(linha.org_id, (usadasPorEmpresa.get(linha.org_id) ?? 0) + 1);
  const comErro = linhasConferidas.filter((linha) => linha.erro !== null).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <section aria-labelledby="robo-titulo" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="robo-titulo" className="text-base font-semibold">
            Robô do chat (Compras.gov.br)
          </h2>
          <Badge variant={ligado ? "default" : "outline"} data-testid="robo-estado">
            {ligado ? "Ligado" : "Desligado"}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {config.data?.rodada_ok_em
            ? `Última rodada concluída às ${horaDaConferencia(config.data.rodada_ok_em, agora)} (${haQuantoTempo(config.data.rodada_ok_em, agora)})${
                resumo ? `: ${resumo.compras ?? 0} licitações conferidas, ${resumo.novas ?? 0} mensagens novas, ${resumo.erros ?? 0} erros` : ""
              }.`
            : "Nenhuma rodada concluída até agora."}{" "}
          Em dia útil, das 7h30 às 19h30, o robô confere a cada 15 segundos; fora disso, a cada 5 minutos. Sem nenhuma licitação a conferir, ele não roda.
        </p>
        {config.data?.url_do_robo ? null : (
          <p className="text-sm text-destructive">O endereço da função do robô ainda não foi configurado no banco: ligado ou não, ele não roda.</p>
        )}
        <div>
          <ChaveDoRobo ligado={ligado} />
        </div>
      </section>

      <section aria-labelledby="serpro-titulo" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h2 id="serpro-titulo" className="text-base font-semibold">
          Consumo do Serpro no mês de apuração ({textoDoPeriodo(periodo)})
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Numero valor={licitacoes.toLocaleString("pt-BR")} rotulo="Licitações consultadas (é o que o Serpro cobra)" />
          <Numero valor={formatarMoeda(licitacoes * PRECO_POR_LICITACAO)} rotulo="Custo estimado, a R$ 1,56 por licitação" />
          <Numero valor={consultas.toLocaleString("pt-BR")} rotulo="Consultas feitas" />
        </div>
        <p className="text-xs text-muted-foreground">
          Conta só o que o robô consultou. As medições feitas pela ferramenta de validação (GitHub Actions) não entram aqui. Confira com o extrato da Área do
          Cliente do Serpro.
        </p>
      </section>

      <section aria-labelledby="empresas-titulo" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h2 id="empresas-titulo" className="text-base font-semibold">
          Limite por empresa
        </h2>
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead className="text-right">Monitoradas no mês</TableHead>
                <TableHead className="text-right">Limite por mês</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhasDeEmpresas.map((empresa) => (
                <TableRow key={empresa.id}>
                  <TableCell className="font-medium">{empresa.razao_social}</TableCell>
                  <TableCell className="text-right tabular-nums">{usadasPorEmpresa.get(empresa.id) ?? 0}</TableCell>
                  <TableCell>
                    <LimiteDaEmpresa key={`${empresa.id}:${empresa.limite_monitoramento}`} orgId={empresa.id} limite={empresa.limite_monitoramento} empresa={empresa.razao_social} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      <section aria-labelledby="conferidas-titulo" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h2 id="conferidas-titulo" className="text-base font-semibold">
          Licitações conferidas
        </h2>
        {linhasConferidas.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">O robô ainda não conferiu nenhuma licitação.</p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              As {linhasConferidas.length} tentadas mais recentemente{comErro > 0 ? `; ${comErro} com erro na última tentativa` : ""}.
            </p>
            <div className="rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chave da compra</TableHead>
                    <TableHead>Última conferência</TableHead>
                    <TableHead className="text-right">Mensagens</TableHead>
                    <TableHead>Última mensagem</TableHead>
                    <TableHead>Erro</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {linhasConferidas.map((linha) => (
                    <TableRow key={linha.compra_id}>
                      <TableCell className="tabular-nums">{linha.chave_compra}</TableCell>
                      <TableCell className="tabular-nums">{linha.conferido_em ? horaDaConferencia(linha.conferido_em, agora) : "—"}</TableCell>
                      <TableCell className="text-right tabular-nums">{linha.mensagens}</TableCell>
                      <TableCell className="tabular-nums">{linha.ultima_mensagem_em ? horaDaConferencia(linha.ultima_mensagem_em, agora) : "—"}</TableCell>
                      <TableCell className="max-w-80 whitespace-normal text-destructive">
                        {linha.erro ? `${linha.erro}${linha.erros_seguidos > 1 ? ` (${linha.erros_seguidos} seguidos)` : ""}` : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
