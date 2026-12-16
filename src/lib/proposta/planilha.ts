// Proposta por planilha (Excel/CSV), etapa 13.1. Biblioteca pura (sem banco, sem navegador):
// roda igual no navegador (ler o arquivo), no servidor (conferir e gravar) e nos testes.
//
// A regra é "a planilha manda": ao importar, a proposta passa a ser exatamente o que a
// planilha diz. Em cada linha, a célula preenchida vale por cima de tudo; a célula em branco
// vem do catálogo quando a linha traz o ID do produto, e fica em branco quando não traz.
// A quantidade em branco é a do edital. Linha sem nada preenchido nas colunas da proposta é
// item que fica de fora.

import { normalizarTexto, type Celula } from "../importacao/validacao";
import { lerQuantidade, lerValorDaProposta, type ItemDaProposta } from "./conferir";

/** Colunas que a importação lê. As outras (descrição, estimado, sugestão) são só para a pessoa. */
export type CampoDaPlanilha = "item" | "produto" | "marca" | "modelo" | "quantidade" | "valor" | "minimo";

export type ColunaDaPlanilha = {
  /** null: coluna só informativa, ignorada na importação. */
  campo: CampoDaPlanilha | null;
  titulo: string;
  /** Outros nomes aceitos no cabeçalho (comparados sem acento e sem pontuação). */
  apelidos: string[];
  /** Largura no Excel, em caracteres. */
  largura: number;
};

export const COLUNAS_DA_PLANILHA: ColunaDaPlanilha[] = [
  { campo: "item", titulo: "ITEM", apelidos: ["n item", "no item", "num item", "numero do item", "numero", "item do edital"], largura: 7 },
  { campo: null, titulo: "DESCRIÇÃO NO EDITAL", apelidos: ["descricao", "descricao do item"], largura: 60 },
  { campo: null, titulo: "UNIDADE", apelidos: ["un", "und"], largura: 10 },
  { campo: null, titulo: "QTD. NO EDITAL", apelidos: ["quantidade no edital", "qtd edital"], largura: 14 },
  { campo: null, titulo: "VALOR ESTIMADO", apelidos: ["estimado", "valor unitario estimado"], largura: 15 },
  { campo: null, titulo: "SUGESTÃO DA TRIAGEM", apelidos: ["sugestao", "triagem"], largura: 44 },
  {
    campo: "produto",
    titulo: "ID DO PRODUTO",
    apelidos: ["id", "id produto", "produto id", "codigo", "codigo do produto", "cod produto", "id do catalogo", "id catalogo"],
    largura: 14,
  },
  { campo: "marca", titulo: "MARCA/FABRICANTE", apelidos: ["marca", "fabricante", "marca e fabricante"], largura: 26 },
  { campo: "modelo", titulo: "MODELO/VERSÃO", apelidos: ["modelo", "versao", "modelo e versao", "referencia"], largura: 20 },
  { campo: "quantidade", titulo: "QUANTIDADE OFERTADA", apelidos: ["quantidade", "qtd", "qtde", "qtd ofertada", "qtde ofertada"], largura: 20 },
  {
    campo: "valor",
    titulo: "VALOR UNITÁRIO",
    apelidos: ["valor", "valor unit", "preco", "preco unitario", "preco proposta", "valor proposta", "valor da proposta"],
    largura: 16,
  },
  {
    campo: "minimo",
    titulo: "VALOR FINAL MÍNIMO",
    apelidos: ["valor minimo", "minimo", "lance minimo", "piso", "valor final minimo do item"],
    largura: 20,
  },
];

const TITULO: Record<CampoDaPlanilha, string> = Object.fromEntries(
  COLUNAS_DA_PLANILHA.flatMap((c) => (c.campo ? [[c.campo, c.titulo]] : [])),
) as Record<CampoDaPlanilha, string>;

/** Campos da proposta: pelo menos um preenchido para a linha valer. */
const CAMPOS_DA_PROPOSTA: Exclude<CampoDaPlanilha, "item">[] = ["produto", "marca", "modelo", "quantidade", "valor", "minimo"];

export const LIMITE_DE_LINHAS = 5000;
const LIMITE_DO_TEXTO = 200;
/** Texto maior que isso é cortado antes de ir ao servidor (e a linha acusa o erro do tamanho). */
const CORTE_DA_CELULA = 300;

/** Uma linha da planilha com o que a importação lê, ainda como veio do arquivo. */
export type LinhaDaPlanilha = { linha: number } & Record<CampoDaPlanilha, Celula>;

export type LinhasLidas =
  | { erro: string }
  | {
      linhas: LinhaDaPlanilha[];
      /** Linhas sem nada nas colunas da proposta: o item fica de fora. */
      emBranco: number;
      /** Cabeçalhos que o site não reconheceu (e ignorou). */
      colunasIgnoradas: string[];
    };

function textoDaCelula(valor: Celula | undefined): string {
  if (valor === null || valor === undefined) return "";
  if (typeof valor === "number") return Number.isInteger(valor) ? valor.toFixed(0) : String(valor);
  return valor.replace(/\s+/g, " ").trim();
}

const limpar = (valor: Celula | undefined): Celula => {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const texto = valor.replace(/\s+/g, " ").trim();
  return texto === "" ? null : texto.slice(0, CORTE_DA_CELULA);
};

/**
 * Acha as colunas pelo cabeçalho (a primeira linha com conteúdo) e separa as linhas que valem.
 * Roda no navegador: só o que a importação lê segue para o servidor.
 */
export function lerLinhasDaPlanilha(planilha: Celula[][]): LinhasLidas {
  const indiceDoCabecalho = planilha.findIndex((linha) => linha.some((c) => textoDaCelula(c) !== ""));
  if (indiceDoCabecalho === -1) return { erro: "A planilha está vazia." };

  const indices: Partial<Record<CampoDaPlanilha, number>> = {};
  const colunasIgnoradas: string[] = [];
  planilha[indiceDoCabecalho].forEach((celula, indice) => {
    const original = textoDaCelula(celula);
    const normalizado = normalizarTexto(original);
    if (!normalizado) return;
    const coluna = COLUNAS_DA_PLANILHA.find((c) => normalizarTexto(c.titulo) === normalizado || c.apelidos.includes(normalizado));
    if (!coluna) colunasIgnoradas.push(original);
    else if (coluna.campo && indices[coluna.campo] === undefined) indices[coluna.campo] = indice;
  });

  if (indices.item === undefined) {
    return {
      erro: "Não encontrei a coluna ITEM (o número do item no edital) na primeira linha da planilha. Use o botão “Baixar planilha” para pegar o modelo desta licitação.",
    };
  }
  if (CAMPOS_DA_PROPOSTA.every((campo) => indices[campo] === undefined)) {
    return {
      erro: "Não encontrei nenhuma coluna da proposta. A planilha precisa ter pelo menos a coluna ID DO PRODUTO (ou MARCA/FABRICANTE, MODELO/VERSÃO, QUANTIDADE OFERTADA, VALOR UNITÁRIO, VALOR FINAL MÍNIMO).",
    };
  }

  const linhas: LinhaDaPlanilha[] = [];
  let emBranco = 0;
  for (let i = indiceDoCabecalho + 1; i < planilha.length; i++) {
    const bruta = planilha[i];
    const celula = (campo: CampoDaPlanilha) => (indices[campo] === undefined ? null : limpar(bruta[indices[campo]]));
    const linha: LinhaDaPlanilha = {
      linha: i + 1,
      item: celula("item"),
      produto: celula("produto"),
      marca: celula("marca"),
      modelo: celula("modelo"),
      quantidade: celula("quantidade"),
      valor: celula("valor"),
      minimo: celula("minimo"),
    };
    if (CAMPOS_DA_PROPOSTA.every((campo) => linha[campo] === null)) {
      if (linha.item !== null) emBranco++;
      continue;
    }
    linhas.push(linha);
  }

  if (linhas.length === 0) {
    return {
      erro: "A planilha não tem nenhum item preenchido. Preencha o ID DO PRODUTO (ou os dados da proposta) nas linhas dos itens que entram.",
    };
  }
  if (linhas.length > LIMITE_DE_LINHAS) {
    return { erro: `A planilha tem ${linhas.length.toLocaleString("pt-BR")} itens preenchidos. O limite é ${LIMITE_DE_LINHAS.toLocaleString("pt-BR")}.` };
  }
  return { linhas, emBranco, colunasIgnoradas };
}

/** Produto do catálogo, com o que a planilha puxa dele. */
export type ProdutoDaPlanilha = {
  id: string;
  codigo: string;
  referencia: string;
  nome: string;
  precoProposta: number;
  lanceMinimo: number;
  marca: string | null;
  fabricante: string | null;
};

/** "Marca / Fabricante", como a proposta preenche a partir do catálogo. */
export function marcaDoProduto(produto: Pick<ProdutoDaPlanilha, "marca" | "fabricante">): string | null {
  const partes = [produto.marca, produto.fabricante].map((p) => (p ?? "").trim()).filter(Boolean);
  return partes.length > 0 ? partes.join(" / ") : null;
}

export type ContextoDaPlanilha = {
  /** Itens do edital, por número. */
  edital: ReadonlyMap<number, { quantidade: number | null }>;
  /** O catálogo da empresa. */
  produtos: readonly ProdutoDaPlanilha[];
  /** A proposta de hoje (vazia quando ainda não existe). */
  proposta: readonly ItemDaProposta[];
};

/** O item como a planilha manda gravar. */
export type ItemDaPlanilha = {
  numero: number;
  produtoId: string | null;
  marcaFabricante: string | null;
  modelo: string | null;
  quantidadeOfertada: number | null;
  valorUnitario: number | null;
  valorFinalMinimo: number | null;
};

export type DadoFaltando = "quantidade" | "valor" | "marca" | "modelo" | "piso_acima_do_valor";

export const ROTULO_DO_DADO_FALTANDO: Record<DadoFaltando, string> = {
  quantidade: "Sem quantidade",
  valor: "Sem valor unitário",
  marca: "Sem marca/fabricante",
  modelo: "Sem modelo/versão",
  piso_acima_do_valor: "Valor final mínimo acima do valor unitário",
};

export type LinhaConferida = {
  linha: number;
  numero: number | null;
  /** Com erro a linha não entra. */
  erros: string[];
  /** "001 · Cateter duplo J…" quando a linha traz um ID do catálogo. */
  produto: string | null;
};

export type ConferenciaDaPlanilha = {
  /** Uma por linha preenchida da planilha, na ordem do arquivo. */
  linhas: LinhaConferida[];
  /** Os itens que entram (linhas sem erro), por número. */
  itens: ItemDaPlanilha[];
  linhasComErro: number;
  /** Entram e não estavam na proposta (ou estavam desmarcados). */
  novos: number[];
  /** Já estavam na proposta e mudam. */
  alterados: number[];
  /** Já estavam e ficam como estão. */
  iguais: number[];
  /** Estavam marcados para entrar e não vêm na planilha: saem. */
  saem: number[];
  /** Estavam na proposta, desmarcados, e não vêm na planilha: saem da lista também. */
  desmarcadosQueSaem: number[];
  /** Itens que entram com dado faltando: a proposta mostra o que falta e não fica pronta sem ele. */
  faltando: [DadoFaltando, number[]][];
  /** Itens em que a planilha traz preço diferente do catálogo (vale a planilha). */
  precoDiferenteDoCatalogo: number[];
  valorTotal: number;
};

type Lido<T> = { valor: T } | { erro: string };

function lerItem(celula: Celula): Lido<number> {
  if (celula === null) return { erro: "ITEM em branco" };
  if (typeof celula === "number") {
    return Number.isInteger(celula) && celula >= 1 && celula <= 1_000_000
      ? { valor: celula }
      : { erro: `ITEM: "${textoDaCelula(celula)}" não é um número de item` };
  }
  const texto = celula.trim();
  if (/^\d{1,7}$/.test(texto) && Number(texto) >= 1 && Number(texto) <= 1_000_000) return { valor: Number(texto) };
  return { erro: `ITEM: "${texto}" não é um número de item` };
}

function lerNumero(celula: Celula, campo: "quantidade" | "valor" | "minimo"): Lido<number | null> {
  if (celula === null) return { valor: null };
  const titulo = TITULO[campo];
  const quantidade = campo === "quantidade";
  if (typeof celula === "number") {
    if (celula < 0) return { erro: `${titulo} não pode ser negativo` };
    if (quantidade && celula === 0) return { erro: `${titulo} precisa ser maior que zero` };
    if (celula >= (quantidade ? 1e14 : 1e10)) return { erro: `${titulo} alto demais` };
    return { valor: Math.round(celula * 10000) / 10000 };
  }
  const texto = celula.trim();
  if (texto.startsWith("-")) return { erro: `${titulo} não pode ser negativo` };
  if (quantidade && /^0+([.,]0+)?$/.test(texto)) return { erro: `${titulo} precisa ser maior que zero` };
  const lido = quantidade ? lerQuantidade(texto) : lerValorDaProposta(texto);
  if ("erro" in lido) return { erro: `${titulo}: não entendi "${texto}" (escreva assim: ${quantidade ? "1.500 ou 2,5" : "1.234,56"})` };
  return { valor: lido.valor };
}

function lerTexto(celula: Celula, campo: "marca" | "modelo"): Lido<string | null> {
  const texto = textoDaCelula(celula);
  if (texto === "") return { valor: null };
  if (texto.length > LIMITE_DO_TEXTO) return { erro: `${TITULO[campo]} com mais de ${LIMITE_DO_TEXTO} caracteres` };
  return { valor: texto };
}

/** "001" e "1" são o mesmo ID quando o Excel transforma o código em número. */
const chaveFrouxa = (codigo: string) => {
  const texto = codigo.trim().toLowerCase();
  return /^\d+$/.test(texto) ? texto.replace(/^0+(?=\d)/, "") : texto;
};

function indexarProdutos(produtos: readonly ProdutoDaPlanilha[]) {
  const exato = new Map<string, ProdutoDaPlanilha>();
  const frouxo = new Map<string, ProdutoDaPlanilha[]>();
  for (const produto of produtos) {
    exato.set(produto.codigo.trim(), produto);
    const chave = chaveFrouxa(produto.codigo);
    frouxo.set(chave, [...(frouxo.get(chave) ?? []), produto]);
  }
  return (texto: string): Lido<ProdutoDaPlanilha> => {
    const direto = exato.get(texto);
    if (direto) return { valor: direto };
    const parecidos = frouxo.get(chaveFrouxa(texto)) ?? [];
    if (parecidos.length === 1) return { valor: parecidos[0] };
    if (parecidos.length > 1) {
      return { erro: `ID DO PRODUTO "${texto}" serve para mais de um produto do catálogo (${parecidos.map((p) => p.codigo).join(", ")}): escreva o ID exato` };
    }
    return { erro: `ID DO PRODUTO "${texto}" não está no catálogo` };
  };
}

const mesmoTexto = (a: string | null, b: string | null) => (a ?? "").trim() === (b ?? "").trim();
const mesmoNumero = (a: number | null, b: number | null) => (a ?? null) === (b ?? null);

function dadosFaltando(item: ItemDaPlanilha): DadoFaltando[] {
  const faltam: DadoFaltando[] = [];
  if (item.quantidadeOfertada === null) faltam.push("quantidade");
  if (item.valorUnitario === null || item.valorUnitario <= 0) faltam.push("valor");
  if (item.marcaFabricante === null) faltam.push("marca");
  if (item.modelo === null) faltam.push("modelo");
  if (item.valorFinalMinimo !== null && item.valorUnitario !== null && item.valorFinalMinimo > item.valorUnitario) {
    faltam.push("piso_acima_do_valor");
  }
  return faltam;
}

const ORDEM_DOS_DADOS: DadoFaltando[] = ["quantidade", "valor", "marca", "modelo", "piso_acima_do_valor"];
const crescente = (a: number, b: number) => a - b;

/** Confere as linhas da planilha contra o edital, o catálogo e a proposta de hoje. */
export function conferirPlanilha(linhas: readonly LinhaDaPlanilha[], contexto: ContextoDaPlanilha): ConferenciaDaPlanilha {
  const acharProduto = indexarProdutos(contexto.produtos);
  const conferidas: (LinhaConferida & { item?: ItemDaPlanilha; precoDiferente?: boolean })[] = [];

  for (const l of linhas) {
    const erros: string[] = [];
    const guardar = <T>(lido: Lido<T>): T | undefined => {
      if ("erro" in lido) {
        erros.push(lido.erro);
        return undefined;
      }
      return lido.valor;
    };

    const numero = guardar(lerItem(l.item)) ?? null;
    const itemDoEdital = numero === null ? undefined : contexto.edital.get(numero);
    if (numero !== null && !itemDoEdital) erros.push(`O item ${numero} não existe no edital`);

    const idDoProduto = textoDaCelula(l.produto);
    const produto = idDoProduto === "" ? null : (guardar(acharProduto(idDoProduto)) ?? null);
    const marca = guardar(lerTexto(l.marca, "marca"));
    const modelo = guardar(lerTexto(l.modelo, "modelo"));
    const quantidade = guardar(lerNumero(l.quantidade, "quantidade"));
    const valor = guardar(lerNumero(l.valor, "valor"));
    const minimo = guardar(lerNumero(l.minimo, "minimo"));

    const conferida: (typeof conferidas)[number] = {
      linha: l.linha,
      numero,
      erros,
      produto: produto ? `${produto.codigo} · ${produto.nome}` : null,
    };
    if (erros.length === 0 && numero !== null && itemDoEdital) {
      const doEdital = itemDoEdital.quantidade !== null && itemDoEdital.quantidade > 0 ? itemDoEdital.quantidade : null;
      conferida.item = {
        numero,
        produtoId: produto?.id ?? null,
        // A célula preenchida manda; em branco, vem do catálogo (quando a linha tem o ID).
        marcaFabricante: marca ?? (produto ? marcaDoProduto(produto) : null),
        modelo: modelo ?? produto?.referencia ?? null,
        quantidadeOfertada: quantidade ?? doEdital,
        valorUnitario: valor ?? produto?.precoProposta ?? null,
        valorFinalMinimo: minimo ?? produto?.lanceMinimo ?? null,
      };
      conferida.precoDiferente =
        produto !== null &&
        ((valor !== null && valor !== undefined && valor !== produto.precoProposta) ||
          (minimo !== null && minimo !== undefined && minimo !== produto.lanceMinimo));
    }
    conferidas.push(conferida);
  }

  // Item repetido: nenhuma das linhas entra, para não gravar a errada.
  const porNumero = new Map<number, typeof conferidas>();
  for (const linha of conferidas) {
    if (linha.numero === null) continue;
    porNumero.set(linha.numero, [...(porNumero.get(linha.numero) ?? []), linha]);
  }
  for (const grupo of porNumero.values()) {
    if (grupo.length < 2) continue;
    for (const linha of grupo) {
      const outras = grupo.filter((g) => g !== linha).map((g) => g.linha);
      linha.erros.push(`ITEM repetido (também na linha ${outras.join(", ")})`);
      delete linha.item;
    }
  }

  const validas = conferidas.filter((l) => l.item).sort((a, b) => a.item!.numero - b.item!.numero);
  const itens = validas.map((l) => l.item!);
  const naPlanilha = new Set(itens.map((item) => item.numero));
  const deHoje = new Map(contexto.proposta.map((item) => [item.numero, item]));

  const novos: number[] = [];
  const alterados: number[] = [];
  const iguais: number[] = [];
  const faltando = new Map<DadoFaltando, number[]>();
  let valorTotal = 0;
  for (const item of itens) {
    const antes = deHoje.get(item.numero);
    if (!antes || !antes.entra) novos.push(item.numero);
    else if (
      antes.produtoId === item.produtoId &&
      mesmoTexto(antes.marcaFabricante, item.marcaFabricante) &&
      mesmoTexto(antes.modelo, item.modelo) &&
      mesmoNumero(antes.quantidadeOfertada, item.quantidadeOfertada) &&
      mesmoNumero(antes.valorUnitario, item.valorUnitario) &&
      mesmoNumero(antes.valorFinalMinimo, item.valorFinalMinimo)
    ) {
      iguais.push(item.numero);
    } else {
      alterados.push(item.numero);
    }
    for (const dado of dadosFaltando(item)) faltando.set(dado, [...(faltando.get(dado) ?? []), item.numero]);
    valorTotal += (item.quantidadeOfertada ?? 0) * (item.valorUnitario ?? 0);
  }

  const saem: number[] = [];
  const desmarcadosQueSaem: number[] = [];
  for (const antes of contexto.proposta) {
    if (naPlanilha.has(antes.numero)) continue;
    (antes.entra ? saem : desmarcadosQueSaem).push(antes.numero);
  }

  return {
    linhas: conferidas.map(({ linha, numero, erros, produto }) => ({ linha, numero, erros, produto })),
    itens,
    linhasComErro: conferidas.filter((l) => l.erros.length > 0).length,
    novos,
    alterados,
    iguais,
    saem: saem.sort(crescente),
    desmarcadosQueSaem: desmarcadosQueSaem.sort(crescente),
    faltando: ORDEM_DOS_DADOS.flatMap((dado) => (faltando.has(dado) ? [[dado, faltando.get(dado)!] as [DadoFaltando, number[]]] : [])),
    precoDiferenteDoCatalogo: validas.filter((l) => l.precoDiferente).map((l) => l.item!.numero),
    valorTotal,
  };
}

// ---------------------------------------------------------------------------
// A planilha para baixar: todos os itens do edital, com as colunas da proposta já
// preenchidas nos itens que entram.
// ---------------------------------------------------------------------------

export type ItemDoEditalParaPlanilha = {
  numero: number;
  descricao: string;
  unidade: string | null;
  quantidade: number | null;
  valorEstimado: number | null;
  exclusivoMeEpp: boolean;
};

export type SugestaoDaTriagem = { numero: number; nivel: "compativel" | "verificar"; produtoId: string };

export type LinhaParaBaixar = {
  numero: number;
  descricao: string;
  unidade: string | null;
  quantidade: number | null;
  valorEstimado: number | null;
  sugestao: string | null;
  produto: string | null;
  marcaFabricante: string | null;
  modelo: string | null;
  quantidadeOfertada: number | null;
  valorUnitario: number | null;
  valorFinalMinimo: number | null;
};

/**
 * As linhas da planilha para baixar.
 * - Com proposta: os itens marcados para entrar vêm com tudo o que a proposta tem hoje
 *   (importar a planilha de volta, sem mexer, deixa a proposta como está).
 * - Sem proposta: os itens que a triagem confirmou (e a empresa pode disputar) vêm só com o
 *   ID do produto; o resto é puxado do catálogo na importação.
 */
export function montarLinhasParaBaixar(dados: {
  edital: readonly ItemDoEditalParaPlanilha[];
  sugestoes: readonly SugestaoDaTriagem[];
  /** null: ainda não há proposta. */
  proposta: readonly ItemDaProposta[] | null;
  produtos: readonly ProdutoDaPlanilha[];
  empresaMeEpp: boolean;
}): LinhaParaBaixar[] {
  const produtos = new Map(dados.produtos.map((p) => [p.id, p]));
  const sugestoes = new Map(dados.sugestoes.map((s) => [s.numero, s]));
  const daProposta = new Map((dados.proposta ?? []).map((item) => [item.numero, item]));

  return [...dados.edital]
    .sort((a, b) => a.numero - b.numero)
    .map((item) => {
      const sugestao = sugestoes.get(item.numero);
      const sugerido = sugestao ? produtos.get(sugestao.produtoId) : undefined;
      const naoPodeDisputar = item.exclusivoMeEpp && !dados.empresaMeEpp;
      const textoDaSugestao = [
        sugestao && sugerido ? `${sugestao.nivel === "compativel" ? "Compatível" : "A verificar"}: ${sugerido.codigo} · ${sugerido.nome}` : null,
        naoPodeDisputar ? "Item exclusivo ME/EPP" : null,
      ]
        .filter(Boolean)
        .join(" — ");

      const linha: LinhaParaBaixar = {
        numero: item.numero,
        descricao: item.descricao,
        unidade: item.unidade,
        quantidade: item.quantidade,
        valorEstimado: item.valorEstimado,
        sugestao: textoDaSugestao || null,
        produto: null,
        marcaFabricante: null,
        modelo: null,
        quantidadeOfertada: null,
        valorUnitario: null,
        valorFinalMinimo: null,
      };

      if (dados.proposta) {
        const atual = daProposta.get(item.numero);
        if (atual?.entra) {
          linha.produto = atual.produtoId ? (produtos.get(atual.produtoId)?.codigo ?? null) : null;
          linha.marcaFabricante = atual.marcaFabricante;
          linha.modelo = atual.modelo;
          linha.quantidadeOfertada = atual.quantidadeOfertada;
          linha.valorUnitario = atual.valorUnitario;
          linha.valorFinalMinimo = atual.valorFinalMinimo;
        }
      } else if (sugestao?.nivel === "compativel" && sugerido && !naoPodeDisputar) {
        linha.produto = sugerido.codigo;
      }
      return linha;
    });
}

/** Nome do arquivo: "proposta-PE-90012-2026.xlsx". */
export function nomeDoArquivoDaPlanilha(codigoDaLicitacao: string): string {
  const limpo = normalizarTexto(codigoDaLicitacao).replace(/\s+/g, "-").toUpperCase();
  return `proposta-${limpo || "licitacao"}.xlsx`;
}

/** Lista de números em faixas: [1, 2, 3, 5, 8, 9] → "1–3, 5, 8, 9". */
export function emFaixas(numeros: readonly number[]): string {
  const ordenados = [...new Set(numeros)].sort((a, b) => a - b);
  const partes: string[] = [];
  for (let i = 0; i < ordenados.length; i++) {
    let fim = i;
    while (fim + 1 < ordenados.length && ordenados[fim + 1] === ordenados[fim] + 1) fim++;
    if (fim - i >= 2) {
      partes.push(`${ordenados[i]}–${ordenados[fim]}`);
      i = fim;
    } else {
      partes.push(String(ordenados[i]));
    }
  }
  return partes.join(", ");
}
