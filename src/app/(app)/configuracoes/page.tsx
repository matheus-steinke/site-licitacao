import type { Metadata } from "next";
import { Clock, Columns3, Download, Lock, MailWarning, Trash2, UserRound } from "lucide-react";
import Link from "next/link";

import { CabecalhoPagina } from "@/components/app/cabecalho-pagina";
import { DeclaracoesDaProposta } from "@/components/configuracoes/declaracoes-da-proposta";
import { ExcluirConta } from "@/components/configuracoes/excluir-conta";
import { ExtensaoDoNavegador } from "@/components/configuracoes/extensao";
import { BotaoEmailDeTeste, FormularioNotificacoes } from "@/components/configuracoes/notificacoes";
import { TarefaDoClaude } from "@/components/configuracoes/tarefa-do-claude";
import { BotaoEnviar } from "@/components/formulario/botao-enviar";
import { FormularioAcao } from "@/components/formulario/formulario-acao";
import { EnvioAoClaude } from "@/components/monitoramento/envio-ao-claude";
import { CamposEmpresa } from "@/components/organizacao/campos-empresa";
import { SeletorSegmentos } from "@/components/organizacao/seletor-segmentos";
import { SeletorUfs } from "@/components/organizacao/seletor-ufs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { codigoDaLicitacao } from "@/lib/codigo-da-licitacao";
import { emailConfigurado } from "@/lib/email/app";
import { formatarData, formatarDataHora } from "@/lib/formato";
import { precoParaCampo } from "@/lib/formato-cliente";
import { DECLARACOES_DE_DESEMPATE, respostaDoBanco, ROTULO_DA_RESPOSTA } from "@/lib/proposta/declaracoes";
import { MAXIMO_DE_PALAVRAS, TAMANHO_DA_PALAVRA } from "@/lib/monitoramento/alertas-tela";
import { lerEnvio } from "@/lib/monitoramento/claude-tela";
import {
  exigirOrganizacao,
  listarSegmentosAtivos,
  listarSegmentosDaOrganizacao,
} from "@/lib/organizacao";
import { criarClienteServidor } from "@/lib/supabase/server";

import {
  atualizarEmpresa,
  atualizarLimitesDaTriagem,
  atualizarPadraoDaProposta,
  atualizarPalavrasDeAlerta,
  atualizarSegmentos,
  atualizarUfs,
  cancelarConvite,
  removerMembro,
} from "./actions";
import manifestoDaExtensao from "../../../../extensao/manifest.json";
import { FormularioConvite } from "./formulario-convite";

export const metadata: Metadata = { title: "Configurações" };

async function Usuarios({
  orgId,
  usuarioId,
  ehDono,
}: {
  orgId: string;
  usuarioId: string;
  ehDono: boolean;
}) {
  const supabase = await criarClienteServidor();
  const [{ data: membros }, { data: convites }] = await Promise.all([
    supabase
      .from("membros")
      .select("user_id, nome, email, papel, criado_em")
      .eq("org_id", orgId)
      .order("criado_em"),
    // O RLS só devolve convites para o dono.
    supabase
      .from("convites")
      .select("id, email, expira_em")
      .eq("org_id", orgId)
      .is("aceito_em", null)
      .order("criado_em", { ascending: false }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <ul className="flex flex-col divide-y rounded-lg border">
        {(membros ?? []).map((membro) => (
          <li key={membro.user_id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
            <UserRound className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">
                {membro.nome ?? membro.email}
                {membro.user_id === usuarioId ? (
                  <span className="font-normal text-muted-foreground"> (você)</span>
                ) : null}
              </p>
              <p className="truncate text-xs text-muted-foreground">{membro.email}</p>
            </div>
            <Badge variant={membro.papel === "dono" ? "default" : "secondary"}>
              {membro.papel === "dono" ? "Responsável" : "Membro"}
            </Badge>
            {ehDono && membro.user_id !== usuarioId ? (
              <form action={removerMembro}>
                <input type="hidden" name="usuario" value={membro.user_id} />
                <BotaoEnviar
                  variant="ghost"
                  size="icon"
                  aria-label={`Remover ${membro.nome ?? membro.email}`}
                  title="Remover da empresa"
                >
                  <Trash2 aria-hidden />
                </BotaoEnviar>
              </form>
            ) : null}
          </li>
        ))}
      </ul>

      {ehDono ? (
        <>
          <FormularioConvite />
          {convites?.length ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm font-medium">Convites pendentes</p>
              <ul className="flex flex-col divide-y rounded-lg border">
                {convites.map((convite) => (
                  <li key={convite.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                    <Clock className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{convite.email}</p>
                      <p className="text-xs text-muted-foreground">
                        Vale até {formatarData(convite.expira_em)}
                      </p>
                    </div>
                    <form action={cancelarConvite}>
                      <input type="hidden" name="convite" value={convite.id} />
                      <BotaoEnviar variant="ghost" size="sm">
                        Cancelar
                      </BotaoEnviar>
                    </form>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

type UltimoEnvio = { status: string; destinatarios: number; oportunidades: number; erro: string | null; atualizado_em: string };

function descreverUltimoEnvio(envio: UltimoEnvio | null): string {
  if (!envio) return "Nenhum e-mail diário foi enviado ainda.";
  const quando = formatarDataHora(envio.atualizado_em);
  if (envio.status === "enviado") {
    const oportunidades = envio.oportunidades === 1 ? "1 oportunidade nova" : `${envio.oportunidades} oportunidades novas`;
    const pessoas = envio.destinatarios === 1 ? "1 pessoa" : `${envio.destinatarios} pessoas`;
    return `Último envio: ${quando}, com ${oportunidades}, para ${pessoas}.`;
  }
  if (envio.status === "vazio") return `Última verificação: ${quando}. Não havia oportunidade nova, então nada foi enviado.`;
  return `A última tentativa de envio (${quando}) falhou. ${envio.erro ?? ""} O sistema tenta de novo na hora seguinte.`;
}

async function Notificacoes({
  orgId,
  usuarioId,
  ehDono,
  ligado,
  hora,
}: {
  orgId: string;
  usuarioId: string;
  ehDono: boolean;
  ligado: boolean;
  hora: number;
}) {
  const supabase = await criarClienteServidor();
  const [{ data: eu }, { data: envio }] = await Promise.all([
    supabase.from("membros").select("recebe_email_diario").eq("org_id", orgId).eq("user_id", usuarioId).maybeSingle(),
    supabase
      .from("email_envios")
      .select("status, destinatarios, oportunidades, erro, atualizado_em")
      .eq("org_id", orgId)
      .eq("tipo", "diario")
      .order("dia", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const configurado = emailConfigurado();

  return (
    <div className="flex flex-col gap-5">
      {configurado ? null : (
        <Alert>
          <MailWarning aria-hidden />
          <AlertDescription>
            O envio de e-mails ainda não foi configurado neste servidor (falta a chave do Resend). As
            preferências abaixo ficam salvas e passam a valer quando ele for configurado.
          </AlertDescription>
        </Alert>
      )}
      <FormularioNotificacoes ehDono={ehDono} ligado={ligado} hora={hora} receber={eu?.recebe_email_diario ?? true} />
      <div className="flex flex-col gap-3 border-t pt-4">
        <p className="text-sm text-muted-foreground">{descreverUltimoEnvio(envio)}</p>
        {configurado ? (
          <div>
            <BotaoEmailDeTeste />
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** A tarefa agendada do Claude que os alertas urgentes disparam (etapa 11.3) e os últimos envios. */
async function CartaoDaTarefaDoClaude({ orgId, ehDono }: { orgId: string; ehDono: boolean }) {
  const supabase = await criarClienteServidor();
  const [{ data: tarefa }, { data: envios }] = await Promise.all([
    supabase.from("claude_tarefas").select("endereco, ligado, chave_em").eq("org_id", orgId).maybeSingle(),
    supabase
      .from("claude_envios")
      .select("id, tipo, situacao, criado_em, concluido_em, sessao_url, erro, mensagens, contexto, compra:compras(modalidade_nome, numero_compra, ano)")
      .eq("org_id", orgId)
      .order("id", { ascending: false })
      .limit(8),
  ]);
  const agora = new Date();
  return (
    <Card id="tarefa-do-claude" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Tarefa do Claude</CardTitle>
        <CardDescription>
          Quando chega um alerta urgente do chat, o site dispara uma tarefa agendada na sua conta do Claude, que abre uma sessão e começa a preparar a resposta. Vai
          a mensagem do alerta e, como contexto, as mensagens urgentes do mesmo pregão já enviadas nas últimas 24 horas (nunca o chat inteiro, nem CPF), e cada
          envio fica registrado aqui. O Claude não envia nada no portal: a resposta continua sendo sua.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {ehDono ? (
          <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            <li>
              No Claude, abra a tarefa em{" "}
              <a href="https://claude.ai/code/routines" target="_blank" rel="noopener noreferrer" className="font-medium text-foreground underline underline-offset-2">
                claude.ai/code/routines
              </a>{" "}
              e escolha editar.
            </li>
            <li>Na linha do gatilho, clique em + e escolha API. Aparecem o endereço de disparo e o botão para gerar a chave.</li>
            <li>Gere a chave e copie na hora: ela aparece uma vez só.</li>
            <li>Cole o endereço e a chave abaixo, salve e clique em Enviar teste.</li>
          </ol>
        ) : null}
        <TarefaDoClaude ehDono={ehDono} tarefa={tarefa ? { endereco: tarefa.endereco, ligado: tarefa.ligado, chaveEm: tarefa.chave_em } : null} />
        {tarefa && ehDono ? <p className="text-xs text-muted-foreground">Chave guardada em {formatarDataHora(tarefa.chave_em)}.</p> : null}
        <div className="flex flex-col gap-2 border-t pt-4">
          <h3 className="text-sm font-medium">Últimos envios</h3>
          {envios && envios.length > 0 ? (
            <ul className="grid gap-2" data-testid="envios-ao-claude">
              {envios.map((e) => {
                const envio = lerEnvio(e.situacao, e.concluido_em ?? e.criado_em, e.sessao_url, e.erro);
                return (
                  <li key={e.id} className="rounded-lg border p-2.5 text-sm" data-testid="envio-registrado" data-tipo={e.tipo}>
                    <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {e.tipo === "teste" ? "Teste" : e.compra ? codigoDaLicitacao(e.compra.modalidade_nome, e.compra.numero_compra, e.compra.ano) : "Alerta urgente"}
                      </span>
                      <time dateTime={e.criado_em} className="tabular-nums">
                        {formatarDataHora(e.criado_em)}
                      </time>
                      {e.tipo === "alerta" && e.mensagens.length > 0 ? (
                        <span data-testid="mensagens-do-envio">
                          {e.mensagens.length === 1 ? "1 mensagem nova" : `${e.mensagens.length} mensagens novas`}
                          {e.contexto.length > 0 ? ` + ${e.contexto.length} de contexto` : ""}
                        </span>
                      ) : null}
                    </p>
                    {envio ? <EnvioAoClaude envio={envio} agora={agora} className="mt-1" /> : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">Nenhum envio até agora.</p>
          )}
          <p className="text-xs text-muted-foreground">
            Só os alertas urgentes disparam a tarefa, uma vez cada, com até 20 disparos por hora. O site espera 45 segundos antes de disparar, para as mensagens
            em sequência irem juntas, e manda como contexto até 8 mensagens urgentes do mesmo pregão que já tinham sido enviadas. O link da sessão abre para quem
            é dono da conta do Claude.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

/** Padrão da empresa para as declarações da tela de proposta do portal, e quem autorizou (etapa 13.2). */
async function CartaoDasDeclaracoes({ orgId, ehDono }: { orgId: string; ehDono: boolean }) {
  const supabase = await criarClienteServidor();
  const [{ data: padrao }, { data: registro }] = await Promise.all([
    supabase.from("proposta_declaracoes").select("aceitar_termo, equidade, integridade, autorizado_nome, autorizado_em").eq("org_id", orgId).maybeSingle(),
    supabase
      .from("proposta_declaracoes_historico")
      .select("id, aceitar_termo, equidade, integridade, autorizado_nome, autorizado_em")
      .eq("org_id", orgId)
      .order("id", { ascending: false })
      .limit(5),
  ]);
  return (
    <Card id="declaracoes-da-proposta" className="scroll-mt-20">
      <CardHeader>
        <CardTitle>Proposta: declarações no Compras.gov.br</CardTitle>
        <CardDescription>
          Para cadastrar a proposta, o portal pede o Termo de Aceitação e duas declarações de desempate. Defina aqui a resposta padrão da empresa. Com a
          proposta marcada como pronta, a extensão do navegador (versão 0.5.0 em diante) marca seguindo este padrão antes de cadastrar os itens. Ela não troca
          resposta que já esteja marcada no portal e, se o texto do termo no portal for diferente do autorizado aqui, não marca e avisa.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <DeclaracoesDaProposta
          ehDono={ehDono}
          padrao={
            padrao
              ? { aceitarTermo: padrao.aceitar_termo, equidade: respostaDoBanco(padrao.equidade), integridade: respostaDoBanco(padrao.integridade) }
              : null
          }
        />
        {registro && registro.length > 0 ? (
          <div>
            <p className="text-sm font-medium">Registro das autorizações</p>
            <ul className="mt-2 grid gap-1.5 text-sm text-muted-foreground" data-testid="registro-das-declaracoes">
              {registro.map((r) => (
                <li key={r.id} data-testid="declaracao-registrada">
                  <span className="font-medium text-foreground">{formatarDataHora(r.autorizado_em)}</span>, por {r.autorizado_nome ?? "pessoa que saiu da empresa"}: Termo
                  de Aceitação {r.aceitar_termo ? "marcado pela extensão" : "não marcado pela extensão"};{" "}
                  {DECLARACOES_DE_DESEMPATE.map((d) => `${d.titulo.toLowerCase()}: ${ROTULO_DA_RESPOSTA[respostaDoBanco(r[d.campo])].toLowerCase()}`).join("; ")}.
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/** Navegadores com a extensão ligada à empresa (etapa 13.2). */
async function CartaoDaExtensao({ orgId, usuarioId, ehDono }: { orgId: string; usuarioId: string; ehDono: boolean }) {
  const supabase = await criarClienteServidor();
  const [{ data: ligacoes }, { data: membros }] = await Promise.all([
    supabase
      .from("extensao_ligacoes")
      .select("id, user_id, nome, versao, criado_em, ultimo_uso_em")
      .eq("org_id", orgId)
      .is("desligado_em", null)
      .order("criado_em", { ascending: false })
      .limit(50),
    supabase.from("membros").select("user_id, nome, email").eq("org_id", orgId),
  ]);
  const nomeDe = new Map((membros ?? []).map((m) => [m.user_id, m.nome?.trim() || m.email]));
  return (
    <Card id="extensao" className="scroll-mt-20">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Extensão do navegador <Badge variant="secondary">versão {manifestoDaExtensao.version}</Badge>
        </CardTitle>
        <CardDescription>
          A extensão para Chrome e Edge mostra, ao lado do pregão aberto no Compras.gov.br, a proposta que você preparou aqui, e confere com o que está na tela do
          portal. Com a proposta marcada como pronta, ela cadastra os itens no portal e avisa o site de quais itens gravou ou conferiu (só o número do item,
          sem nenhum valor lido do portal). Na sala de disputa (versão 0.6.0 em diante), ela só lê a tela e mostra, por item, o melhor valor, o seu valor, se
          você está ganhando ou perdendo e o piso definido na proposta; não dá lances e não envia ao site nada do que leu. Ela se liga à empresa por um código,
          nunca pela senha do gov.br.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <div>
            <a
              href="/extensao/licita-saude-extensao.zip"
              download
              className={buttonVariants({ variant: "outline", size: "lg" })}
              data-testid="baixar-extensao"
            >
              <Download aria-hidden />
              Baixar a extensão
            </a>
          </div>
          <details className="rounded-lg border p-3 text-sm" data-testid="como-instalar-a-extensao">
            <summary className="cursor-pointer font-medium">Como instalar (uma vez em cada computador)</summary>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-muted-foreground">
              <li>
                Baixe o arquivo e descompacte (botão direito, “Extrair tudo”). Guarde a pasta <span className="font-mono">licita-saude-extensao</span> em um lugar
                que você não vá apagar, como Documentos.
              </li>
              <li>
                No Chrome, abra <span className="font-mono">chrome://extensions</span> (no Edge, <span className="font-mono">edge://extensions</span>) e ligue o
                “Modo do desenvolvedor”.
              </li>
              <li>Clique em “Carregar sem compactação” e escolha a pasta que você descompactou.</li>
              <li>Fixe o ícone do Licita Saúde na barra do navegador (ícone de quebra-cabeça) e clique nele: o painel abre ao lado da página.</li>
              <li>Aqui embaixo, gere o código de ligação e digite no painel.</li>
            </ol>
            <p className="mt-3 text-muted-foreground">
              Para atualizar: baixe de novo, troque a pasta pela nova e, na página de extensões, clique em recarregar. O navegador pode avisar que há uma
              extensão em modo de desenvolvedor; é o esperado enquanto ela não está na loja.
            </p>
          </details>
        </div>
        <ExtensaoDoNavegador
          ehDono={ehDono}
          navegadores={(ligacoes ?? []).map((l) => ({
            id: l.id,
            nome: l.nome,
            versao: l.versao,
            quem: nomeDe.get(l.user_id) ?? "pessoa da empresa",
            ligadoEm: formatarDataHora(l.criado_em),
            ultimoUso: l.ultimo_uso_em ? formatarDataHora(l.ultimo_uso_em) : null,
            meu: l.user_id === usuarioId,
          }))}
        />
      </CardContent>
    </Card>
  );
}

async function CartaoExcluirConta({ orgId, empresa, ehDono }: { orgId: string; empresa: string; ehDono: boolean }) {
  const supabase = await criarClienteServidor();
  const { count } = await supabase.from("membros").select("user_id", { count: "exact", head: true }).eq("org_id", orgId);
  return <ExcluirConta ehDono={ehDono} empresa={empresa} outrasPessoas={Math.max(0, (count ?? 1) - 1)} />;
}

export default async function PaginaConfiguracoes() {
  const { usuario, org, ehDono } = await exigirOrganizacao();
  const [segmentos, segmentosDaOrg] = await Promise.all([
    listarSegmentosAtivos(),
    listarSegmentosDaOrganizacao(org.id),
  ]);

  return (
    <>
      <CabecalhoPagina
        titulo="Configurações"
        descricao="Dados da empresa, estados atendidos, segmentos, triagem, quadro e usuários."
      />

      <div className="flex flex-col gap-5">
        {ehDono ? null : (
          <Alert>
            <Lock aria-hidden />
            <AlertDescription>
              Só o responsável pela empresa pode alterar estas configurações. Você pode
              consultá-las.
            </AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Empresa</CardTitle>
            <CardDescription>
              O porte define como tratamos os itens exclusivos para ME/EPP.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao acao={atualizarEmpresa} rotulo="Salvar empresa" somenteLeitura={!ehDono}>
              <CamposEmpresa
                razaoSocial={org.razao_social}
                cnpj={org.cnpj}
                porte={org.porte}
                desabilitado={!ehDono}
              />
            </FormularioAcao>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estados atendidos</CardTitle>
            <CardDescription>
              Só mostramos licitações dos estados em que a sua empresa entrega.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao acao={atualizarUfs} rotulo="Salvar estados" somenteLeitura={!ehDono}>
              <SeletorUfs selecionadas={org.ufs} desabilitado={!ehDono} />
            </FormularioAcao>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Segmentos de interesse</CardTitle>
            <CardDescription>As áreas da saúde em que a sua empresa atua.</CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao
              acao={atualizarSegmentos}
              rotulo="Salvar segmentos"
              somenteLeitura={!ehDono}
            >
              <SeletorSegmentos
                segmentos={segmentos}
                selecionados={segmentosDaOrg}
                desabilitado={!ehDono}
              />
            </FormularioAcao>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Triagem</CardTitle>
            <CardDescription>
              Cada item de licitação recebe um score de 0 a 100 ao ser comparado com um produto do seu
              catálogo: palavras do nome, palavras-chave e medidas. Os limites abaixo dizem quando o
              item entra como compatível e quando entra só para você verificar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao acao={atualizarLimitesDaTriagem} rotulo="Salvar limites" somenteLeitura={!ehDono}>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="limite-compativel">Compatível a partir de</Label>
                  <Input
                    id="limite-compativel"
                    name="compativel"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    step={1}
                    required
                    defaultValue={org.score_compativel}
                    disabled={!ehDono}
                    className="max-w-32"
                  />
                  <p className="text-xs text-muted-foreground">Padrão: 60. Medida diferente nunca entra como compatível.</p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="limite-verificar">Verificar a partir de</Label>
                  <Input
                    id="limite-verificar"
                    name="verificar"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100}
                    step={1}
                    required
                    defaultValue={org.score_verificar}
                    disabled={!ehDono}
                    className="max-w-32"
                  />
                  <p className="text-xs text-muted-foreground">Padrão: 50. Abaixo disso o item não aparece.</p>
                </div>
              </div>
            </FormularioAcao>
          </CardContent>
        </Card>

        <Card id="proposta" className="scroll-mt-20">
          <CardHeader>
            <CardTitle>Proposta: completar o grupo</CardTitle>
            <CardDescription>
              Quando o julgamento é por grupo (lote), o portal exige proposta para todos os itens do grupo, mesmo os que a sua empresa não
              fornece. Defina aqui o valor e a marca que entram nesses itens. Na proposta, eles aparecem como “Completa o grupo” e o valor
              final mínimo fica igual ao valor, para não haver lance neles.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao acao={atualizarPadraoDaProposta} rotulo="Salvar padrão" somenteLeitura={!ehDono}>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="grupo-valor">Valor unitário padrão (R$)</Label>
                  <Input
                    id="grupo-valor"
                    name="valor"
                    inputMode="decimal"
                    maxLength={20}
                    defaultValue={precoParaCampo(org.proposta_grupo_valor === null ? null : Number(org.proposta_grupo_valor))}
                    disabled={!ehDono}
                    placeholder="1.000.000,00"
                    data-testid="grupo-valor"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="grupo-marca">Marca/Fabricante</Label>
                  <Input
                    id="grupo-marca"
                    name="marca"
                    maxLength={200}
                    defaultValue={org.proposta_grupo_marca ?? ""}
                    disabled={!ehDono}
                    data-testid="grupo-marca"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="grupo-modelo">Modelo/Versão</Label>
                  <Input
                    id="grupo-modelo"
                    name="modelo"
                    maxLength={200}
                    defaultValue={org.proposta_grupo_modelo ?? ""}
                    disabled={!ehDono}
                    data-testid="grupo-modelo"
                  />
                  <p className="text-xs text-muted-foreground">Em branco: repete a marca.</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Sem padrão definido, o botão “Completar o grupo” não aparece. Deixe os três campos em branco para apagar.
              </p>
            </FormularioAcao>
          </CardContent>
        </Card>

        <CartaoDasDeclaracoes orgId={org.id} ehDono={ehDono} />

        <CartaoDaExtensao orgId={org.id} usuarioId={usuario.id} ehDono={ehDono} />

        <Card>
          <CardHeader>
            <CardTitle>Alertas do chat</CardTitle>
            <CardDescription>
              O sino avisa quando uma mensagem do chat do pregão é com a sua empresa (urgente) ou vale saber (importante: aviso do pregoeiro, sessão, recurso,
              suspensão, item do seu catálogo). Aqui você acrescenta palavras suas: mensagem com uma delas vira alerta importante.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <FormularioAcao acao={atualizarPalavrasDeAlerta} rotulo="Salvar palavras-chave" somenteLeitura={!ehDono}>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="alerta-palavras">Palavras-chave</Label>
                <Textarea
                  id="alerta-palavras"
                  name="palavras"
                  rows={4}
                  maxLength={2000}
                  defaultValue={org.alerta_palavras.join("\n")}
                  disabled={!ehDono}
                  placeholder={"Uma por linha. Exemplos:\namostra\ncatálogo\nmarca da sua empresa"}
                  data-testid="alerta-palavras"
                />
                <p className="text-xs text-muted-foreground">
                  Uma palavra ou expressão por linha (ou separadas por vírgula), com {TAMANHO_DA_PALAVRA.minimo} letras ou mais, até {MAXIMO_DE_PALAVRAS}. Maiúsculas e
                  acentos não fazem diferença. O som e a notificação são escolhidos no sino, em cada navegador.
                </p>
              </div>
            </FormularioAcao>
          </CardContent>
        </Card>

        <CartaoDaTarefaDoClaude orgId={org.id} ehDono={ehDono} />

        <Card>
          <CardHeader>
            <CardTitle>Quadro de licitações</CardTitle>
            <CardDescription>
              As colunas do quadro, os status de cada uma e a próxima ação e o prazo que a licitação recebe ao entrar
              em um status.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/configuracoes/quadro" className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Columns3 aria-hidden />
              {ehDono ? "Editar colunas e status" : "Ver colunas e status"}
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Usuários</CardTitle>
            <CardDescription>Quem tem acesso aos dados da empresa neste app.</CardDescription>
          </CardHeader>
          <CardContent>
            <Usuarios orgId={org.id} usuarioId={usuario.id} ehDono={ehDono} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Notificações</CardTitle>
            <CardDescription>O e-mail diário com as oportunidades novas da empresa.</CardDescription>
          </CardHeader>
          <CardContent>
            <Notificacoes
              orgId={org.id}
              usuarioId={usuario.id}
              ehDono={ehDono}
              ligado={org.email_diario}
              hora={org.email_diario_hora}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Excluir conta</CardTitle>
            <CardDescription>
              Você pode apagar os seus dados deste app a qualquer momento (Lei Geral de Proteção de Dados).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CartaoExcluirConta orgId={org.id} empresa={org.razao_social} ehDono={ehDono} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
