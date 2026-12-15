// Mede a nota de um segmento em editais abertos do PNCP, para ajustar a configuração
// (config/busca_<segmento>.json). Não lê nem grava nada no banco: só consulta o PNCP.
//   pnpm nota:amostra                         amostra com a configuração da urologia
//   pnpm nota:amostra --config config/x.json  outra configuração
//   pnpm nota:amostra --saida pasta           onde gravar (padrão: .nota-amostra, fora do git)
//   pnpm nota:amostra --editais 60            quantos editais ler por inteiro (os de nota mais alta)
// Passos: busca os termos da configuração no PNCP (recebendo proposta), baixa os itens de
// cada edital achado, calcula a nota pelas camadas 1 e 2, e lê o texto do edital (camada 3)
// só dos primeiros da lista. O resultado fica em <saida>/amostra.json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { lerConfiguracaoDaNota, termosDeDescoberta } from "../src/lib/nota/configuracao";
import { calcularNota, type ItemParaNota, type NotaDaLicitacao } from "../src/lib/nota/nota";
import { criarDownload } from "./edital-leitura";
import { textoDoEditalNoPncp } from "./nota-edital";
import { criarClientePncp, type ItemBusca } from "./pncp";

const MODALIDADES = [6, 8];
const PAGINAS_POR_TERMO = 3;

function argumento(nome: string, padrao: string): string {
  const posicao = process.argv.indexOf(`--${nome}`);
  return posicao >= 0 && process.argv[posicao + 1] ? process.argv[posicao + 1] : padrao;
}

type Candidata = {
  controle: string;
  cnpj: string;
  ano: number;
  sequencial: number;
  orgao: string | null;
  unidade: string | null;
  uf: string | null;
  objeto: string | null;
  /** Termos da busca que trouxeram o edital. */
  achadaPor: string[];
};

export type LinhaDaAmostra = Candidata & {
  itens: ItemParaNota[];
  editalLido: boolean;
  nota: NotaDaLicitacao;
};

async function principal() {
  const caminhoDaConfig = argumento("config", "config/busca_urologia.json");
  const pasta = argumento("saida", ".nota-amostra");
  const editais = Number(argumento("editais", "60"));
  const bruto = JSON.parse(readFileSync(caminhoDaConfig, "utf8")) as {
    pdm: Record<string, unknown>;
    edital_confirma: string[];
    objeto_medio: string[];
  };
  const config = lerConfiguracaoDaNota(bruto);
  mkdirSync(join(pasta, "itens"), { recursive: true });
  mkdirSync(join(pasta, "editais"), { recursive: true });

  // A busca do PNCP procura palavras inteiras: os começos de palavra da camada 1 ("urolog")
  // não servem. Entram os nomes-padrão, os termos comerciais e os termos médios do objeto.
  const termos = [...new Set([...termosDeDescoberta(config), ...Object.keys(bruto.pdm), ...bruto.edital_confirma, ...bruto.objeto_medio])];

  const falhas: string[] = [];
  const pncp = criarClientePncp({ pausaMs: 300, aoFalhar: (f) => f.definitiva && falhas.push(`${f.url}: ${f.mensagem}`) });
  const candidatas = new Map<string, Candidata>();
  for (const termo of termos) {
    let achados = 0;
    for (let pagina = 1; pagina <= PAGINAS_POR_TERMO; pagina++) {
      let itens: ItemBusca[] = [];
      try {
        itens = (await pncp.buscar(termo, pagina, MODALIDADES))?.items ?? [];
      } catch {
        break;
      }
      for (const item of itens) {
        achados++;
        const existente = candidatas.get(item.numero_controle_pncp);
        if (existente) {
          if (!existente.achadaPor.includes(termo)) existente.achadaPor.push(termo);
          continue;
        }
        candidatas.set(item.numero_controle_pncp, {
          controle: item.numero_controle_pncp,
          cnpj: item.orgao_cnpj,
          ano: Number(item.ano),
          sequencial: Number(item.numero_sequencial),
          orgao: item.orgao_nome,
          unidade: item.unidade_nome,
          uf: item.uf,
          objeto: item.description,
          achadaPor: [termo],
        });
      }
      if (itens.length < 100) break;
    }
    console.log(`busca "${termo}": ${achados} edital(is); ${candidatas.size} distintos até aqui`);
  }

  const arquivoDe = (subpasta: string, controle: string) => join(pasta, subpasta, `${controle.replace(/[^0-9a-z]+/gi, "_")}.json`);

  const linhas: LinhaDaAmostra[] = [];
  let feitas = 0;
  for (const candidata of candidatas.values()) {
    const guardado = arquivoDe("itens", candidata.controle);
    let itens: ItemParaNota[];
    if (existsSync(guardado)) {
      itens = JSON.parse(readFileSync(guardado, "utf8")) as ItemParaNota[];
    } else {
      try {
        const lidos = await pncp.itens(candidata.cnpj, candidata.ano, candidata.sequencial);
        itens = lidos.map((i) => ({
          numero: i.numeroItem,
          descricao: i.descricao ?? "",
          beneficio: i.tipoBeneficioNome ?? null,
          servico: i.materialOuServico === "S",
        }));
        writeFileSync(guardado, JSON.stringify(itens));
      } catch {
        continue;
      }
    }
    linhas.push({ ...candidata, itens, editalLido: false, nota: calcularNota(config, { objeto: candidata.objeto, itens, textoDoEdital: null }) });
    if (++feitas % 50 === 0) console.log(`itens: ${feitas} de ${candidatas.size}`);
  }

  // Camada 3 só para os primeiros: baixar e ler o edital é a parte cara.
  linhas.sort((a, b) => b.nota.nota - a.nota.nota);
  const baixar = criarDownload({});
  for (const linha of linhas.slice(0, editais)) {
    const guardado = arquivoDe("editais", linha.controle);
    let texto: string | null = null;
    if (existsSync(guardado)) {
      texto = (JSON.parse(readFileSync(guardado, "utf8")) as { texto: string | null }).texto;
    } else {
      try {
        texto = await textoDoEditalNoPncp(pncp, baixar, linha);
      } catch {
        texto = null;
      }
      writeFileSync(guardado, JSON.stringify({ texto }));
    }
    linha.editalLido = texto !== null;
    linha.nota = calcularNota(config, { objeto: linha.objeto, itens: linha.itens, textoDoEdital: texto });
  }
  linhas.sort((a, b) => b.nota.nota - a.nota.nota);

  writeFileSync(join(pasta, "amostra.json"), JSON.stringify(linhas));
  const conta = { alta: 0, revisar: 0, descartar: 0 };
  for (const linha of linhas) conta[linha.nota.faixa]++;
  console.log(`\n${linhas.length} editais abertos na amostra: ${conta.alta} alta, ${conta.revisar} revisar, ${conta.descartar} descartar.`);
  if (falhas.length > 0) console.log(`${falhas.length} chamada(s) ao PNCP falharam de vez.`);
  console.log(`Resultado em ${join(pasta, "amostra.json")}. Os ${Math.min(30, linhas.length)} de nota mais alta:\n`);
  for (const linha of linhas.slice(0, 30)) {
    const pdms = linha.nota.pdms.filter((pdm) => pdm.pontos > 0).map((pdm) => pdm.nome);
    console.log(
      `${String(linha.nota.nota).padStart(5)} ${linha.nota.faixa.padEnd(9)} ${linha.controle} ${linha.uf ?? "--"} | ${(linha.objeto ?? "").replace(/\s+/g, " ").slice(0, 90)} | ${pdms.join(", ")}`,
    );
  }
}

principal().catch((erro) => {
  console.error(erro);
  process.exitCode = 1;
});
