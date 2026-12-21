// @vitest-environment happy-dom
// Parte 13.3, entrega 2: a extensão marca o Termo de Aceitação e as declarações de desempate
// pelo padrão da empresa. Tudo em cima da imitação do portal: nenhum teste acessa o
// Compras.gov.br.
import { describe, expect, it } from "vitest";

import { declaracoesNaTela } from "../../../extensao/lib/declaracoes-na-tela.js";
import {
  declaracoesAMarcar,
  FRASES_DE_DESEMPATE,
  lerPadrao,
  linhasDasDeclaracoes,
  marcarDeclaracoes,
  pedidoDeDeclaracoes,
  planejarDeclaracoes,
  portalEsperaDeclaracoes,
  TERMO,
  VERSAO_DO_TERMO,
} from "../../../extensao/lib/declaracoes.js";
import { lerTelaDeProposta } from "../../../extensao/lib/ler-tela.js";
import { agirNaTela } from "../../../extensao/lib/agir-na-tela.js";
import { DECLARACOES_DE_DESEMPATE, TERMO_DE_ACEITACAO, VERSAO_DO_TERMO as VERSAO_NO_SITE } from "../proposta/declaracoes";
import { ligarImitacao, telaDaImitacao, type DeclaracoesDaImitacao, type ManiasDaImitacao } from "./imitacao-do-portal";

const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));
const itens = [
  { numero: 1, nome: "TELA CIRÚRGICA" },
  { numero: 2, nome: "SONDA" },
];
const padrao = { aceitar_termo: true, termo_versao: VERSAO_DO_TERMO, equidade: false, integridade: true, autorizado_nome: "Dona X", autorizado_em: "2026-12-16T18:00:00Z" };

function montar(declaracoes: DeclaracoesDaImitacao, manias: ManiasDaImitacao = {}) {
  document.body.innerHTML = `<div id="portal">${telaDaImitacao(itens, { declaracoes })}</div>`;
  return ligarImitacao(document.getElementById("portal")!, manias);
}
const ler = () => declaracoesNaTela(pedidoDeDeclaracoes("ler")).lido;
const agir = async (pedido: ReturnType<typeof pedidoDeDeclaracoes>) => declaracoesNaTela(pedido);
/** Tempos curtos: a imitação responde em até 200 ms. */
const rapido = { passo: 20, limites: { abrir: 600, marcar: 300, confirmar: 800 } };

describe("o texto do termo", () => {
  it("o texto que a extensão exige é o mesmo que o responsável lê em Configurações", () => {
    expect(VERSAO_DO_TERMO).toBe(VERSAO_NO_SITE);
    expect(TERMO.titulos).toEqual(TERMO_DE_ACEITACAO.map((grupo) => grupo.titulo));
    expect(TERMO.declaracoes).toEqual(TERMO_DE_ACEITACAO.flatMap((grupo) => grupo.declaracoes));
    expect(TERMO.declaracoes).toHaveLength(9);
  });

  it("as frases de desempate são o começo do que Configurações mostra", () => {
    for (const declaracao of DECLARACOES_DE_DESEMPATE) expect(declaracao.resumo.startsWith(FRASES_DE_DESEMPATE[declaracao.campo])).toBe(true);
  });
});

describe("ler as declarações na tela", () => {
  it("termo pendente, sem respostas: o portal avisa que não libera os itens", () => {
    montar({ termo: "pendente" });
    const lido = ler();
    expect(lido.termo).toEqual({ aceito: false, temLink: true });
    expect(lido.aviso).toBe(true);
    expect(lido.dialogo).toBeNull();
    expect(lido.desempate.equidade).toEqual({ resposta: "nenhuma", travado: false, textoConfere: true, aVista: true });
    expect(lido.desempate.integridade).toEqual({ resposta: "nenhuma", travado: false, textoConfere: true, aVista: true });
    expect(portalEsperaDeclaracoes(lido)).toBe(true);
  });

  it("tudo feito: termo aceito, respostas lidas pelo data-test (o value do portal é invertido)", () => {
    montar({ termo: "aceito", equidade: "sim", integridade: "nao" });
    const lido = ler();
    expect(lido.termo.aceito).toBe(true);
    expect(lido.aviso).toBe(false);
    expect(lido.desempate.equidade.resposta).toBe("sim");
    expect(lido.desempate.integridade.resposta).toBe("nao");
    // Na imitação, como no portal, o rádio "Sim" tem value="false".
    expect((document.querySelector('[data-test="btn-declarar-sim-equidade-genero"]') as HTMLInputElement).value).toBe("false");
    expect(portalEsperaDeclaracoes(lido)).toBe(false);
  });

  it("sanfona fechada: as declarações de desempate não estão à vista", () => {
    montar({ termo: "pendente", sanfonaFechada: true });
    expect(ler().desempate.equidade.aVista).toBe(false);
  });

  it("tela sem o bloco das declarações: nada é lido, e nada é dado como pendente", () => {
    document.body.innerHTML = `<div id="portal">${telaDaImitacao(itens)}</div>`;
    const lido = ler();
    expect(lido.termo.aceito).toBeNull();
    expect(lido.desempate.equidade.resposta).toBe("nao_lido");
    expect(portalEsperaDeclaracoes(lido)).toBe(false);
  });

  it("o diálogo aberto: nove caixas e o texto igual ao autorizado", async () => {
    montar({ termo: "pendente" });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo")).ok).toBe(true);
    await espera(150);
    expect(ler().dialogo).toEqual({
      reconhecido: true,
      caixas: 9,
      marcadas: 0,
      travadas: 0,
      confere: true,
      faltam: 0,
      sobra: "",
      temConfirmar: true,
      confirmarApagado: true,
      temFechar: true,
      temMarcarTodas: true,
    });
  });

  it("texto do termo com um parágrafo a mais, ou com uma declaração a menos: não confere", async () => {
    montar({ termo: "pendente", texto: "extra" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    expect(ler().dialogo).toMatchObject({ confere: false, faltam: 0, caixas: 9, sobra: "autorizo ainda o envio de comunicações por e mail" });
    montar({ termo: "pendente", texto: "oito" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    expect(ler().dialogo).toMatchObject({ confere: false, faltam: 1, caixas: 8 });
  });

  it("pontuação, maiúsculas e quebras de linha diferentes não mudam o texto", async () => {
    montar({ termo: "pendente" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    for (const rotulo of document.querySelectorAll(".modal-do-termo label")) {
      rotulo.innerHTML = (rotulo.textContent ?? "").toUpperCase().replace(/, /g, " ,<br>\n ").replace("7º", "7<sup>º</sup>");
    }
    expect(ler().dialogo).toMatchObject({ confere: true, faltam: 0, sobra: "" });
    // Uma palavra trocada, sim.
    const primeiro = document.querySelector(".modal-do-termo label")!;
    primeiro.textContent = (primeiro.textContent ?? "").replace("CONCORDO", "DISCORDO");
    expect(ler().dialogo).toMatchObject({ confere: false, faltam: 1 });
  });

  it("texto do termo alterado no portal: o diálogo não confere e mostra o trecho estranho", async () => {
    montar({ termo: "pendente", texto: "mudou" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    const dialogo = ler().dialogo!;
    expect(dialogo.confere).toBe(false);
    // O texto autorizado está todo lá, mas sobra um trecho que ninguém autorizou.
    expect(dialogo.faltam).toBe(0);
    expect(dialogo.sobra).toBe("e autorizo o uso dos meus dados");
  });
});

describe("agir nas declarações: as travas", () => {
  it("não marca nem confirma um termo com texto diferente", async () => {
    const portal = montar({ termo: "pendente", texto: "extra" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    expect(declaracoesNaTela(pedidoDeDeclaracoes("marcar_termo"))).toMatchObject({ ok: false, motivo: "texto_diferente" });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("marcar_todas"))).toMatchObject({ ok: false, motivo: "texto_diferente" });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("confirmar_termo"))).toMatchObject({ ok: false, motivo: "texto_diferente" });
    expect(portal.cliques).toEqual(["termo:link"]);
  });

  it("não confirma com caixa desmarcada", async () => {
    const portal = montar({ termo: "pendente" });
    declaracoesNaTela(pedidoDeDeclaracoes("abrir_termo"));
    await espera(150);
    expect(declaracoesNaTela(pedidoDeDeclaracoes("confirmar_termo"))).toMatchObject({ ok: false, motivo: "caixas_desmarcadas" });
    expect(portal.cliques).not.toContain("termo:confirmar");
  });

  it("não troca uma resposta de desempate que já está marcada", () => {
    const portal = montar({ termo: "aceito", equidade: "sim" });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "equidade", resposta: "nao" }))).toMatchObject({ ok: false, motivo: "ja_respondida" });
    expect(ler().desempate.equidade.resposta).toBe("sim");
    expect(portal.cliques).toEqual([]);
  });

  it("não marca uma declaração de desempate com outro texto na tela", () => {
    const portal = montar({ termo: "aceito", equidadeMudou: true });
    expect(ler().desempate.equidade.textoConfere).toBe(false);
    expect(ler().desempate.integridade.textoConfere).toBe(true);
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "equidade", resposta: "sim" }))).toMatchObject({ ok: false, motivo: "texto_diferente" });
    expect(portal.cliques).toEqual([]);
  });

  it("não marca o que não está à vista", () => {
    const portal = montar({ termo: "aceito", sanfonaFechada: true });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "integridade", resposta: "sim" }))).toMatchObject({ ok: false, motivo: "escondido" });
    expect(portal.cliques).toEqual([]);
  });

  it("marca pelo data-test: Sim é Sim, mesmo com o value invertido", async () => {
    const portal = montar({ termo: "aceito" });
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "equidade", resposta: "sim" })).ok).toBe(true);
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "integridade", resposta: "nao" })).ok).toBe(true);
    await espera(20);
    expect(portal.declaracoes).toEqual(["equidade:sim", "integridade:nao"]);
    expect(ler().desempate.equidade.resposta).toBe("sim");
    expect(ler().desempate.integridade.resposta).toBe("nao");
  });

  it("pedido estranho não faz nada", () => {
    const portal = montar({ termo: "pendente" });
    // @ts-expect-error pedido fora do formato, de propósito
    expect(declaracoesNaTela({ acao: "apagar" }).ok).toBe(false);
    expect(declaracoesNaTela(pedidoDeDeclaracoes("desempate", { qual: "equidade", resposta: "talvez" })).ok).toBe(false);
    expect(portal.cliques).toEqual([]);
  });
});

describe("o plano das declarações", () => {
  const plano = (p: Parameters<typeof planejarDeclaracoes>[0], d: DeclaracoesDaImitacao) => {
    montar(d);
    return planejarDeclaracoes(p, ler());
  };

  it("padrão completo e tela em branco: marca as três", () => {
    const p = plano(padrao, { termo: "pendente" });
    expect(p.termo.estado).toBe("marcar");
    expect(p.equidade).toEqual({ estado: "marcar", noPortal: null, quer: "nao" });
    expect(p.integridade).toEqual({ estado: "marcar", noPortal: null, quer: "sim" });
    expect(declaracoesAMarcar(p)).toEqual(["termo", "equidade", "integridade"]);
    expect(declaracoesAMarcar(p, (qual) => qual === "termo")).toEqual(["equidade", "integridade"]);
  });

  it("sem padrão: não marca nada", () => {
    const p = plano(null, { termo: "pendente" });
    expect([p.termo.estado, p.equidade.estado, p.integridade.estado]).toEqual(["sem_padrao", "sem_padrao", "sem_padrao"]);
    expect(declaracoesAMarcar(p)).toEqual([]);
  });

  it("padrão que não autoriza o termo e deixa uma declaração com a pessoa", () => {
    const p = plano({ ...padrao, aceitar_termo: false, equidade: null }, { termo: "pendente" });
    expect(p.termo.estado).toBe("nao_autorizado");
    expect(p.equidade.estado).toBe("nao_marca");
    expect(declaracoesAMarcar(p)).toEqual(["integridade"]);
  });

  it("autorização dada para outra versão do termo: não aceita", () => {
    expect(plano({ ...padrao, termo_versao: "2025-01-01" }, { termo: "pendente" }).termo.estado).toBe("outra_versao");
  });

  it("já marcado no portal: igual ao padrão, diferente dele, ou sem padrão para comparar", () => {
    const p = plano(padrao, { termo: "aceito", equidade: "nao", integridade: "nao" });
    expect(p.termo.estado).toBe("aceito");
    expect(p.equidade.estado).toBe("igual");
    expect(p.integridade).toEqual({ estado: "diferente", noPortal: "nao", quer: "sim" });
    expect(declaracoesAMarcar(p)).toEqual([]);
    expect(plano({ ...padrao, equidade: null }, { termo: "aceito", equidade: "sim", integridade: "sim" }).equidade.estado).toBe("ja_marcado");
  });

  it("texto da declaração mudou na tela: não marca", () => {
    expect(plano(padrao, { termo: "aceito", equidadeMudou: true }).equidade.estado).toBe("texto_diferente");
  });

  it("o padrão que vem do site é conferido antes de usar", () => {
    expect(lerPadrao(padrao)).toEqual(padrao);
    expect(lerPadrao({ aceitar_termo: true, termo_versao: VERSAO_DO_TERMO, equidade: null, integridade: null })).toMatchObject({ equidade: null, integridade: null, autorizado_nome: null });
    expect(lerPadrao(null)).toBeNull();
    expect(lerPadrao({ aceitar_termo: "sim", termo_versao: VERSAO_DO_TERMO })).toBeNull();
    expect(lerPadrao({ aceitar_termo: true, termo_versao: VERSAO_DO_TERMO, equidade: "sim" })).toBeNull();
  });
});

describe("marcar as declarações do começo ao fim", () => {
  it("aceita o termo e marca as duas declarações, pelo padrão; os itens passam a abrir", async () => {
    const portal = montar({ termo: "pendente" });
    // Antes: o portal não abre item.
    agirNaTela({ acao: "abrir", numero: 1 });
    expect(lerTelaDeProposta().cartoes[0].aberto).toBe(false);

    const comecou: string[] = [];
    const { desfechos, lido } = await marcarDeclaracoes({ agir, padrao, aoComecar: (qual: string) => comecou.push(qual), ...rapido });
    expect(desfechos).toEqual({ termo: { tipo: "feito" }, equidade: { tipo: "feito", resposta: "nao" }, integridade: { tipo: "feito", resposta: "sim" } });
    expect(comecou).toEqual(["termo", "equidade", "integridade"]);
    expect(portal.declaracoes).toEqual(["termo:aberto", "termo:aceito", "equidade:nao", "integridade:sim"]);
    expect(lido?.termo.aceito).toBe(true);
    expect(lido?.aviso).toBe(false);
    expect(lido?.dialogo).toBeNull();
    // Nove caixas, um Confirmar, e nada de fechar ou de marcar todas.
    expect(portal.cliques.filter((c) => c === "termo:caixa")).toHaveLength(9);
    expect(portal.cliques.filter((c) => c === "termo:confirmar")).toHaveLength(1);

    agirNaTela({ acao: "abrir", numero: 1 });
    expect(lerTelaDeProposta().cartoes[0].aberto).toBe(true);
  });

  it("texto do termo diferente: não aceita, fecha o diálogo e diz o que não reconheceu", async () => {
    const portal = montar({ termo: "pendente", texto: "mudou" });
    const { desfechos, lido } = await marcarDeclaracoes({ agir, padrao: { ...padrao, equidade: null, integridade: null }, ...rapido });
    expect(desfechos.termo).toMatchObject({ tipo: "pendente", motivo: "texto_diferente" });
    expect((desfechos.termo as { detalhe: string }).detalhe).toContain("autorizo o uso dos meus dados");
    expect(portal.declaracoes).toEqual(["termo:aberto"]);
    expect(portal.cliques).toEqual(["termo:link", "termo:fechar"]);
    expect(lido?.termo.aceito).toBe(false);
    expect(lido?.dialogo).toBeNull();
  });

  it("diálogo com uma caixa a menos: não aceita", async () => {
    const portal = montar({ termo: "pendente", texto: "oito" });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, pular: (qual: string) => qual !== "termo", ...rapido });
    expect(desfechos.termo).toMatchObject({ tipo: "pendente", motivo: "texto_diferente" });
    expect(portal.cliques).not.toContain("termo:confirmar");
  });

  it("caixas que não aceitam o clique uma a uma: usa o Marcar todas do diálogo", async () => {
    const portal = montar({ termo: "pendente" }, { caixasTeimosas: true });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, pular: (qual: string) => qual !== "termo", ...rapido });
    expect(desfechos.termo).toEqual({ tipo: "feito" });
    expect(portal.cliques).toContain("termo:marcar-todas");
    expect(portal.declaracoes).toContain("termo:aceito");
  });

  it("o portal não confirma o aceite: fica pendente, sem dizer que aceitou", async () => {
    const portal = montar({ termo: "pendente" }, { termoNaoConfirma: true });
    const { desfechos, lido } = await marcarDeclaracoes({ agir, padrao, pular: (qual: string) => qual !== "termo", ...rapido });
    expect(desfechos.termo).toMatchObject({ tipo: "pendente", motivo: "nao_confirmou" });
    expect(lido?.termo.aceito).toBe(false);
    expect(portal.declaracoes).not.toContain("termo:aceito");
  });

  it("padrão não autoriza o termo: não abre o diálogo", async () => {
    const portal = montar({ termo: "pendente" });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao: { ...padrao, aceitar_termo: false }, ...rapido });
    expect(desfechos.termo).toBeUndefined();
    expect(portal.cliques).not.toContain("termo:link");
    // As de desempate, autorizadas, são marcadas.
    expect(portal.declaracoes).toEqual(["equidade:nao", "integridade:sim"]);
  });

  it("sem padrão: não toca em nada", async () => {
    const portal = montar({ termo: "pendente" });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao: null, ...rapido });
    expect(desfechos).toEqual({});
    expect(portal.cliques).toEqual([]);
  });

  it("resposta já marcada e diferente do padrão: não troca", async () => {
    const portal = montar({ termo: "aceito", equidade: "sim", integridade: "nao" });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, ...rapido });
    expect(desfechos).toEqual({});
    expect(portal.cliques).toEqual([]);
    expect(ler().desempate.equidade.resposta).toBe("sim");
  });

  it("sanfona fechada: abre a sanfona e marca", async () => {
    const portal = montar({ termo: "aceito", sanfonaFechada: true });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, ...rapido });
    expect(desfechos).toEqual({ equidade: { tipo: "feito", resposta: "nao" }, integridade: { tipo: "feito", resposta: "sim" } });
    expect(portal.cliques[0]).toBe("sanfona");
  });

  it("o portal não aceita a resposta: fica pendente e a outra é marcada", async () => {
    const portal = montar({ termo: "aceito" }, { desempateSurdo: ["equidade"] });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, ...rapido });
    expect(desfechos.equidade).toMatchObject({ tipo: "pendente", motivo: "nao_confirmou" });
    expect(desfechos.integridade).toEqual({ tipo: "feito", resposta: "sim" });
    expect(portal.declaracoes).toEqual(["integridade:sim"]);
  });

  it("o que ficou pendente não é tentado de novo sozinho", async () => {
    const portal = montar({ termo: "pendente" });
    const { desfechos } = await marcarDeclaracoes({ agir, padrao, pular: (qual: string) => qual === "termo", ...rapido });
    expect(desfechos.termo).toBeUndefined();
    expect(portal.cliques).not.toContain("termo:link");
  });
});

describe("o que o painel diz das declarações", () => {
  const quando = () => "16/12/2026 15:00";
  it("antes de marcar: diz o que vai fazer e por ordem de quem", () => {
    montar({ termo: "pendente" });
    const linhas = linhasDasDeclaracoes(planejarDeclaracoes(padrao, ler()), { padrao, quando });
    expect(linhas.map((l) => l.estado)).toEqual(["marcar", "marcar", "marcar"]);
    expect(linhas[0].texto).toBe("Termo de Aceitação: a extensão vai aceitar, pelo padrão autorizado por Dona X em 16/12/2026 15:00.");
    expect(linhas[1].texto).toContain("vai marcar Não");
    expect(linhas[2].texto).toContain("vai marcar Sim");
  });

  it("depois: diz quem marcou e, quando difere do padrão, que não troca", () => {
    montar({ termo: "aceito", equidade: "nao", integridade: "nao" });
    const linhas = linhasDasDeclaracoes(planejarDeclaracoes(padrao, ler()), { padrao, quando, registros: { termo: { em: "x" }, equidade: { em: "x", resposta: "nao" } } });
    expect(linhas[0]).toMatchObject({ estado: "aceito", tom: "ok" });
    expect(linhas[0].texto).toContain("aceito pela extensão em 16/12/2026 15:00");
    expect(linhas[1].texto).toContain("Não no portal, marcado pela extensão");
    expect(linhas[2]).toMatchObject({ estado: "diferente", tom: "atencao" });
    expect(linhas[2].texto).toContain("no portal está Não, e o padrão da empresa é Sim. A extensão não troca resposta já marcada");
  });

  it("sem padrão e pendências: manda marcar no portal, com o motivo", () => {
    montar({ termo: "pendente" });
    const semPadrao = linhasDasDeclaracoes(planejarDeclaracoes(null, ler()), { padrao: null });
    expect(semPadrao.every((l) => l.tom === "atencao" && /ainda não definiu o padrão/.test(l.texto))).toBe(true);
    const comPendencia = linhasDasDeclaracoes(planejarDeclaracoes(padrao, ler()), { padrao, pendentes: { termo: { motivo: "texto_diferente", detalhe: "trecho" } } });
    expect(comPendencia[0]).toMatchObject({ estado: "pendente", tom: "ruim" });
    expect(comPendencia[0].texto).toBe("Termo de Aceitação: a extensão não marcou, porque o texto na tela não é o que a empresa autorizou (trecho). Marque no portal.");
  });
});
