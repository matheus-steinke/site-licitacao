// Validação do Integra Compras (Serpro), passo 11.0 de docs/MONITORAMENTO.md. Não grava nada no
// banco: só consulta o chat de algumas licitações do Compras.gov e mostra o que chegou.
//   pnpm validar-serpro --chaves 03010005000192026            confere as chaves de acesso e
//                                                             mostra a última mensagem do chat
//   pnpm validar-serpro --chaves <a>,<b> --minutos 120        acompanha por 2 horas e mede o
//                                                             atraso de cada mensagem nova
//   --intervalo 10      segundos entre as consultas de cada licitação (mínimo 5)
//   --diligencias       consulta também o chat de diligências (uma vez, no começo)
//
// A chave da compra é o número no fim do link do Compras.gov ("compra=..."): UASG (6 dígitos) +
// modalidade (2) + número (5) + ano (4).
//
// Custo: o contrato cobra por licitação consultada no mês (R$ 1,56 na primeira faixa), por isso
// o limite de 5 licitações por rodada. O total de consultas feitas aparece no fim, para conferir
// com o extrato na Área do Cliente do Serpro.
//
// Usa SERPRO_CONSUMER_KEY e SERPRO_CONSUMER_SECRET (segredos). Nunca mostra as chaves nem o token.

import {
  chavesDoSerpro,
  consultarChat,
  ErroDoSerpro,
  instanteDaMensagem,
  paraODesde,
  pedirToken,
  resumirAtrasos,
  type MensagemDoChat,
  type TokenDoSerpro,
} from "../src/lib/monitoramento/serpro";

const MAXIMO_DE_LICITACOES = 5;
const MAXIMO_DE_PAGINAS = 5;

function argumento(nome: string): string | undefined {
  const posicao = process.argv.indexOf(`--${nome}`);
  return posicao >= 0 ? process.argv[posicao + 1] : undefined;
}
const opcao = (nome: string) => process.argv.includes(`--${nome}`);

const emBrasilia = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" });
const esperar = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

const REMETENTE: Record<string, string> = { "0": "sistema", "1": "fornecedor", "3": "governo" };

function descrever(mensagem: MensagemDoChat): string {
  const partes = [
    `categoria ${mensagem.categoria ?? "?"}`,
    REMETENTE[mensagem.tipoRemetente ?? ""] ?? `remetente ${mensagem.tipoRemetente ?? "?"}`,
    mensagem.identificadorItem ? `item ${mensagem.identificadorItem}` : null,
    mensagem.identificadorDestinatario ? "com destinatário" : null,
  ].filter(Boolean);
  const texto = mensagem.texto.replace(/\s+/g, " ").slice(0, 110);
  return `${partes.join(", ")}: "${texto}${mensagem.texto.length > 110 ? "…" : ""}"`;
}

async function principal() {
  const chaves = chavesDoSerpro();
  if (!chaves) {
    console.error("Defina SERPRO_CONSUMER_KEY e SERPRO_CONSUMER_SECRET (as chaves ficam na Área do Cliente do Serpro, em Chaves de Acesso).");
    process.exitCode = 1;
    return;
  }
  const compras = [...new Set((argumento("chaves") ?? "").split(",").map((c) => c.trim()).filter(Boolean))];
  if (compras.length === 0 || compras.some((c) => !/^\d{17}$/.test(c))) {
    console.error("Informe --chaves com uma ou mais chaves de compra de 17 dígitos, separadas por vírgula.");
    process.exitCode = 1;
    return;
  }
  if (compras.length > MAXIMO_DE_LICITACOES) {
    console.error(`No máximo ${MAXIMO_DE_LICITACOES} licitações por rodada (cada uma é cobrada pelo Serpro).`);
    process.exitCode = 1;
    return;
  }
  const minutos = Math.min(Math.max(Number(argumento("minutos") ?? 0) || 0, 0), 330);
  const intervalo = Math.max(Number(argumento("intervalo") ?? 10) || 10, 5);

  const consultas: Record<string, number> = {};
  const temposDeResposta: number[] = [];
  const atrasos: number[] = [];
  let erros = 0;
  let limitado = false;
  let token: TokenDoSerpro = await pedirToken(chaves);
  console.log(`Chaves de acesso aceitas pelo Serpro (token válido por ${Math.round((token.venceEm - Date.now()) / 60000)} minutos).`);

  /** Uma consulta, renovando o token quando vence. Conta o que o Serpro apura (200, 206 e 404). */
  async function consultar(compra: string, consulta: Parameters<typeof consultarChat>[2]) {
    if (Date.now() > token.venceEm - 60_000) token = await pedirToken(chaves!);
    const inicio = Date.now();
    try {
      const resposta = await consultarChat(token.token, compra, consulta);
      temposDeResposta.push(Date.now() - inicio);
      consultas[resposta.status] = (consultas[resposta.status] ?? 0) + 1;
      return resposta;
    } catch (erro) {
      if (erro instanceof ErroDoSerpro && erro.status === 401) {
        token = await pedirToken(chaves!);
        const resposta = await consultarChat(token.token, compra, consulta);
        consultas[resposta.status] = (consultas[resposta.status] ?? 0) + 1;
        return resposta;
      }
      throw erro;
    }
  }

  // Começo: a última mensagem de cada licitação, para acompanhar só o que vier depois.
  const desde = new Map<string, string | undefined>();
  const vistas = new Set<string>();
  for (const compra of compras) {
    const ultima = await consultar(compra, { ordem: "desc", tamanho: 1 });
    const mensagem = ultima.mensagens[0];
    if (mensagem) {
      vistas.add(mensagem.chaveMensagem);
      desde.set(compra, paraODesde(mensagem.dataHora) ?? undefined);
      console.log(`${compra}: resposta ${ultima.status}; última mensagem em ${mensagem.dataHora} (como veio da API); ${descrever(mensagem)}`);
    } else {
      desde.set(compra, undefined);
      console.log(`${compra}: resposta ${ultima.status}; nenhuma mensagem no chat ainda (ou a licitação não existe no Compras.gov).`);
    }
    if (opcao("diligencias")) {
      const diligencias = await consultar(compra, { ordem: "desc", tamanho: 1, diligencias: true });
      console.log(`${compra}: diligências, resposta ${diligencias.status}${diligencias.mensagens[0] ? `; última em ${diligencias.mensagens[0].dataHora}; ${descrever(diligencias.mensagens[0])}` : "; nenhuma"}`);
    }
  }

  if (minutos > 0) {
    console.log(`Acompanhando ${compras.length} licitação(ões) por ${minutos} minutos, uma consulta a cada ${intervalo} segundos.`);
    const fim = Date.now() + minutos * 60_000;
    let espera = intervalo * 1000;
    while (Date.now() < fim) {
      const voltaEm = Date.now() + espera;
      for (const compra of compras) {
        try {
          // O "desde" fica o mesmo enquanto as páginas são lidas; só muda para a próxima volta.
          const desdeDaVolta = desde.get(compra);
          for (let pagina = 0; pagina < MAXIMO_DE_PAGINAS; pagina++) {
            const resposta = await consultar(compra, { ordem: "asc", desde: desdeDaVolta, tamanho: 100, pagina });
            const recebidaEm = new Date();
            for (const mensagem of resposta.mensagens) {
              if (vistas.has(mensagem.chaveMensagem)) continue;
              vistas.add(mensagem.chaveMensagem);
              const instante = instanteDaMensagem(mensagem.dataHora);
              const atraso = instante ? (recebidaEm.getTime() - instante.getTime()) / 1000 : null;
              if (atraso !== null) atrasos.push(atraso);
              console.log(
                `${emBrasilia.format(recebidaEm)} ${compra}: mensagem de ${mensagem.dataHora}, atraso ${atraso === null ? "?" : `${atraso.toFixed(1)} s`}; ${descrever(mensagem)}`,
              );
            }
            const ultima = resposta.mensagens.at(-1);
            if (ultima) desde.set(compra, paraODesde(ultima.dataHora) ?? desde.get(compra));
            if (!resposta.temMais) break;
          }
        } catch (erro) {
          erros++;
          const status = erro instanceof ErroDoSerpro ? erro.status : undefined;
          console.log(`${emBrasilia.format(new Date())} ${compra}: erro na consulta: ${erro instanceof Error ? erro.message : String(erro)}`);
          if (status === 429 && !limitado) {
            limitado = true;
            espera *= 2;
            console.log(`O Serpro limitou a frequência: passando para uma consulta a cada ${espera / 1000} segundos.`);
          }
          if (status === 403) throw erro;
        }
      }
      await esperar(Math.max(voltaEm - Date.now(), 0));
    }
  }

  console.log("---");
  console.log(`Licitações consultadas: ${compras.length} (${compras.join(", ")}).`);
  console.log(`Consultas feitas, por resposta: ${Object.entries(consultas).map(([status, total]) => `${status} = ${total}`).join("; ") || "nenhuma"}. Erros: ${erros}.`);
  const resposta = resumirAtrasos(temposDeResposta.map((ms) => ms / 1000));
  if (resposta) console.log(`Tempo de resposta da API: mediana ${resposta.mediana.toFixed(2)} s, máximo ${resposta.maximo.toFixed(2)} s.`);
  if (minutos > 0) {
    const resumo = resumirAtrasos(atrasos);
    if (!resumo) {
      console.log("Nenhuma mensagem nova chegou no período: não deu para medir o atraso. Repita durante uma sessão em andamento.");
    } else {
      console.log(
        `Atraso entre a hora da mensagem no portal e a chegada aqui (${resumo.quantidade} mensagens; inclui até ${intervalo} s do intervalo entre consultas): ` +
          `mediana ${resumo.mediana.toFixed(1)} s, 90% até ${resumo.p90.toFixed(1)} s, máximo ${resumo.maximo.toFixed(1)} s.`,
      );
      if (Math.abs(Math.abs(resumo.mediana) - 10_800) < 600) {
        console.log("Atenção: o atraso está perto de 3 horas, sinal de que o fuso da data mudou (lemos como horário de Brasília). Confira as datas acima.");
      }
    }
    if (limitado) console.log("O Serpro limitou a frequência das consultas durante o teste (resposta 429).");
  }
}

principal().catch((erro) => {
  console.error(erro instanceof Error ? erro.message : String(erro));
  process.exitCode = 1;
});
