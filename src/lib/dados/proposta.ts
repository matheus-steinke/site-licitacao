import "server-only";

import { limparBusca, palavrasDaBusca } from "@/lib/dados/catalogo";
import { numeroComAno, siglaDaModalidade } from "@/lib/integracoes/conteudo";
import type { ItemDaProposta, ItemDoEdital, OrigemDoItem } from "@/lib/proposta/conferir";
import type { ItemDoEditalParaPlanilha, SugestaoDaTriagem } from "@/lib/proposta/planilha";
import { registroDaLinha, type RegistroNoPortal } from "@/lib/proposta/portal";
import { criarClienteServidor } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/tipos";
import { extrairLote } from "@/lib/triagem/lote";

/** Produto do catálogo como a tela da proposta mostra. */
export type ProdutoDaProposta = {
  id: string;
  codigo: string;
  referencia: string;
  nome: string;
  precoProposta: number;
  lanceMinimo: number;
  marca: string | null;
  fabricante: string | null;
};

/** Item do edital que ainda não está na proposta (para incluir). */
export type ItemParaIncluir = {
  numero: number;
  descricao: string;
  quantidade: number | null;
  unidade: string | null;
  valorEstimado: number | null;
  exclusivoMeEpp: boolean;
};

export type PadraoDoGrupo = { valor: number; marca: string; modelo: string | null };

export type DadosDaProposta = {
  licitacao: {
    oportunidadeId: string;
    codigo: string;
    orgao: string;
    uf: string;
    municipio: string | null;
    objeto: string;
    dataDisputa: string | null;
    statusNome: string;
    linkDoPortal: string | null;
  };
  proposta: {
    id: string;
    situacao: "rascunho" | "pronta";
    prontaEm: string | null;
    prontaPor: string | null;
    atualizadoEm: string;
    /** A última planilha que substituiu a proposta. */
    planilha: { em: string; por: string | null; arquivo: string | null } | null;
  } | null;
  itens: ItemDaProposta[];
  /** O que a extensão avisou ter feito no portal, por número do item. */
  noPortal: [number, RegistroNoPortal][];
  /** Sem proposta ainda: quantos itens a triagem casou com o catálogo. */
  sugestoes: { compativeis: number; aVerificar: number };
  /** Os itens da proposta como estão hoje no edital. null: os itens não estão mais guardados. */
  edital: [number, ItemDoEdital][] | null;
  /** Itens do edital que trazem o lote na descrição. */
  lotes: [number, string][];
  /** Os produtos usados na proposta, como estão hoje no catálogo. */
  produtos: ProdutoDaProposta[];
  totalDeItensDoEdital: number;
  empresaMeEpp: boolean;
  padraoDoGrupo: PadraoDoGrupo | null;
};

const PAGINA = 1000;
/** Teto de itens lidos para achar os lotes (licitações com mais itens que isso são raras). */
const MAXIMO_DE_ITENS_COM_LOTE = 5000;

const produtoDaLinha = (
  p: Pick<Tables<"produtos">, "id" | "codigo" | "referencia" | "nome" | "preco_proposta" | "lance_minimo" | "marca" | "fabricante">,
): ProdutoDaProposta => ({
  id: p.id,
  codigo: p.codigo,
  referencia: p.referencia,
  nome: p.nome,
  precoProposta: Number(p.preco_proposta),
  lanceMinimo: Number(p.lance_minimo),
  marca: p.marca,
  fabricante: p.fabricante,
});

const numero = (valor: number | null) => (valor === null ? null : Number(valor));

const itemDaLinha = (l: Tables<"proposta_itens">): ItemDaProposta => ({
  numero: l.numero_item,
  descricao: l.descricao,
  quantidade: numero(l.quantidade),
  unidade: l.unidade,
  valorEstimado: numero(l.valor_estimado),
  exclusivoMeEpp: l.exclusivo_me_epp,
  origem: l.origem as OrigemDoItem,
  nivel: l.nivel as ItemDaProposta["nivel"],
  produtoId: l.produto_id,
  catalogoPreco: numero(l.catalogo_preco),
  catalogoLanceMinimo: numero(l.catalogo_lance_minimo),
  entra: l.entra,
  marcaFabricante: l.marca_fabricante,
  modelo: l.modelo,
  quantidadeOfertada: numero(l.quantidade_ofertada),
  valorUnitario: numero(l.valor_unitario),
  valorFinalMinimo: numero(l.valor_final_minimo),
});

const COLUNAS_DO_PRODUTO = "id, codigo, referencia, nome, preco_proposta, lance_minimo, marca, fabricante";

/**
 * Tudo o que a página da proposta mostra. null quando a licitação não está no quadro da
 * empresa (não foi aprovada, não existe ou é de outra empresa: o RLS não deixa ver).
 */
export async function carregarProposta(
  org: Pick<Tables<"organizacoes">, "id" | "porte" | "proposta_grupo_valor" | "proposta_grupo_marca" | "proposta_grupo_modelo">,
  oportunidadeId: string,
): Promise<DadosDaProposta | null> {
  const supabase = await criarClienteServidor();
  const [cartao, proposta, sugeridos] = await Promise.all([
    supabase
      .from("quadro_cartoes")
      .select("id, compra_id, status_nome, modalidade_nome, numero_compra, ano, orgao_nome, uf, municipio, objeto, data_disputa, link_sistema_origem")
      .eq("org_id", org.id)
      .eq("id", oportunidadeId)
      .maybeSingle(),
    supabase
      .from("propostas")
      .select("id, situacao, pronta_em, pronta_por, atualizado_em, planilha_em, planilha_por, planilha_arquivo")
      .eq("org_id", org.id).eq("oportunidade_id", oportunidadeId).maybeSingle(),
    supabase.from("oportunidade_itens").select("nivel").eq("org_id", org.id).eq("oportunidade_id", oportunidadeId),
  ]);
  const erro = cartao.error ?? proposta.error ?? sugeridos.error;
  if (erro) throw new Error(`Falha ao carregar a proposta: ${erro.message}`);
  const c = cartao.data;
  if (!c?.id || !c.compra_id) return null;
  const compraId = c.compra_id;

  const [compra, linhas, total, avisos] = await Promise.all([
    supabase.from("compras").select("itens_removidos_em").eq("id", compraId).maybeSingle(),
    proposta.data
      ? supabase.from("proposta_itens").select("*").eq("proposta_id", proposta.data.id).order("numero_item").limit(5000)
      : Promise.resolve({ data: [] as Tables<"proposta_itens">[], error: null }),
    supabase.from("compra_itens").select("id", { count: "exact", head: true }).eq("compra_id", compraId),
    proposta.data
      ? supabase
          .from("proposta_no_portal")
          .select("numero_item, situacao, como, criado_em, pessoa_nome")
          .eq("org_id", org.id)
          .eq("proposta_id", proposta.data.id)
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const erro2 = compra.error ?? linhas.error ?? total.error ?? avisos.error;
  if (erro2) throw new Error(`Falha ao carregar os itens da proposta: ${erro2.message}`);

  const itens = (linhas.data ?? []).map(itemDaLinha);
  const numeros = itens.map((item) => item.numero);
  const produtoIds = [...new Set(itens.flatMap((item) => (item.produtoId ? [item.produtoId] : [])))];
  const editalGuardado = !compra.data?.itens_removidos_em && (total.count ?? 0) > 0;

  const pessoas = [...new Set([proposta.data?.pronta_por, proposta.data?.planilha_por].flatMap((id) => (id ? [id] : [])))];
  const [atuais, produtos, membros] = await Promise.all([
    editalGuardado && numeros.length > 0
      ? supabase
          .from("compra_itens")
          .select("numero_item, descricao, quantidade, valor_unitario_estimado")
          .eq("compra_id", compraId)
          .in("numero_item", numeros)
          .limit(5000)
      : Promise.resolve({ data: [], error: null }),
    produtoIds.length > 0
      ? supabase.from("produtos").select(COLUNAS_DO_PRODUTO).eq("org_id", org.id).in("id", produtoIds)
      : Promise.resolve({ data: [], error: null }),
    pessoas.length > 0
      ? supabase.from("membros").select("user_id, nome, email").eq("org_id", org.id).in("user_id", pessoas)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const erro3 = atuais.error ?? produtos.error ?? membros.error;
  if (erro3) throw new Error(`Falha ao conferir a proposta: ${erro3.message}`);
  const nomeDe = (userId: string | null) => {
    const membro = userId ? (membros.data ?? []).find((m) => m.user_id === userId) : undefined;
    return membro ? (membro.nome ?? membro.email) : null;
  };

  // Lotes: só os itens cuja descrição começa por "lote", "grupo" ou parêntese/colchete.
  const lotes: [number, string][] = [];
  if (editalGuardado && proposta.data) {
    for (let inicio = 0; inicio < MAXIMO_DE_ITENS_COM_LOTE; inicio += PAGINA) {
      const { data, error } = await supabase
        .from("compra_itens")
        .select("numero_item, descricao")
        .eq("compra_id", compraId)
        .or('descricao.ilike.lote*,descricao.ilike.grupo*,descricao.ilike."(*",descricao.ilike."[*"')
        .order("numero_item")
        .range(inicio, inicio + PAGINA - 1);
      if (error) throw new Error(`Falha ao ler os lotes do edital: ${error.message}`);
      for (const linha of data) {
        const lote = extrairLote(linha.descricao);
        if (lote) lotes.push([linha.numero_item, lote]);
      }
      if (data.length < PAGINA) break;
    }
  }

  const modalidade = c.modalidade_nome ?? "";
  return {
    licitacao: {
      oportunidadeId: c.id,
      codigo: `${siglaDaModalidade(modalidade)} ${numeroComAno(c.numero_compra, c.ano ?? new Date().getFullYear(), "/")}`,
      orgao: c.orgao_nome ?? "Órgão não informado",
      uf: c.uf ?? "",
      municipio: c.municipio,
      objeto: c.objeto ?? "",
      dataDisputa: c.data_disputa,
      statusNome: c.status_nome ?? "",
      linkDoPortal: c.link_sistema_origem,
    },
    proposta: proposta.data
      ? {
          id: proposta.data.id,
          situacao: proposta.data.situacao === "pronta" ? "pronta" : "rascunho",
          prontaEm: proposta.data.pronta_em,
          prontaPor: nomeDe(proposta.data.pronta_por),
          atualizadoEm: proposta.data.atualizado_em,
          planilha: proposta.data.planilha_em
            ? { em: proposta.data.planilha_em, por: nomeDe(proposta.data.planilha_por), arquivo: proposta.data.planilha_arquivo }
            : null,
        }
      : null,
    itens,
    noPortal: (avisos.data ?? []).flatMap((linha) => {
      const registro = registroDaLinha(linha);
      return registro ? [registro] : [];
    }),
    sugestoes: {
      compativeis: (sugeridos.data ?? []).filter((s) => s.nivel === "compativel").length,
      aVerificar: (sugeridos.data ?? []).filter((s) => s.nivel === "verificar").length,
    },
    edital: editalGuardado
      ? (atuais.data ?? []).map((l) => [
          l.numero_item,
          { descricao: l.descricao, quantidade: numero(l.quantidade), valorEstimado: numero(l.valor_unitario_estimado) },
        ])
      : null,
    lotes,
    produtos: (produtos.data ?? []).map(produtoDaLinha),
    totalDeItensDoEdital: total.count ?? 0,
    empresaMeEpp: org.porte === "me_epp",
    padraoDoGrupo:
      org.proposta_grupo_valor !== null && org.proposta_grupo_marca !== null
        ? { valor: Number(org.proposta_grupo_valor), marca: org.proposta_grupo_marca, modelo: org.proposta_grupo_modelo }
        : null,
  };
}

/** O que a planilha da proposta precisa: o edital inteiro, o catálogo inteiro e a proposta de hoje. */
export type DadosParaPlanilha = {
  /** "PE 90012/2026". */
  codigo: string;
  edital: ItemDoEditalParaPlanilha[];
  /** Só quando pedido (para a planilha de baixar). */
  sugestoes: SugestaoDaTriagem[];
  proposta: { id: string; situacao: "rascunho" | "pronta" } | null;
  itens: ItemDaProposta[];
  produtos: ProdutoDaProposta[];
  empresaMeEpp: boolean;
};

/** Teto de páginas de 1.000 linhas ao ler o edital ou o catálogo inteiros. */
const MAXIMO_DE_PAGINAS = 50;

/**
 * Carrega o edital, o catálogo e a proposta para baixar ou importar a planilha.
 * null quando a licitação não está no quadro da empresa.
 */
export async function carregarParaPlanilha(
  org: Pick<Tables<"organizacoes">, "id" | "porte">,
  oportunidadeId: string,
  opcoes: { comSugestoes: boolean },
): Promise<DadosParaPlanilha | null> {
  const supabase = await criarClienteServidor();
  const [cartao, proposta] = await Promise.all([
    supabase
      .from("quadro_cartoes")
      .select("id, compra_id, modalidade_nome, numero_compra, ano")
      .eq("org_id", org.id)
      .eq("id", oportunidadeId)
      .maybeSingle(),
    supabase.from("propostas").select("id, situacao").eq("org_id", org.id).eq("oportunidade_id", oportunidadeId).maybeSingle(),
  ]);
  const erro = cartao.error ?? proposta.error;
  if (erro) throw new Error(`Falha ao carregar a licitação: ${erro.message}`);
  const c = cartao.data;
  if (!c?.id || !c.compra_id) return null;
  const compraId = c.compra_id;

  const lerEdital = async () => {
    const itens: (ItemDoEditalParaPlanilha & { id: string })[] = [];
    for (let pagina = 0; pagina < MAXIMO_DE_PAGINAS; pagina++) {
      const { data, error } = await supabase
        .from("compra_itens")
        .select("id, numero_item, descricao, unidade, quantidade, valor_unitario_estimado, exclusivo_me_epp")
        .eq("compra_id", compraId)
        .order("numero_item")
        .range(pagina * PAGINA, (pagina + 1) * PAGINA - 1);
      if (error) throw new Error(`Falha ao ler os itens do edital: ${error.message}`);
      for (const l of data) {
        itens.push({
          id: l.id,
          numero: l.numero_item,
          descricao: l.descricao,
          unidade: l.unidade,
          quantidade: numero(l.quantidade),
          valorEstimado: numero(l.valor_unitario_estimado),
          exclusivoMeEpp: l.exclusivo_me_epp,
        });
      }
      if (data.length < PAGINA) break;
    }
    return itens;
  };
  const lerCatalogo = async () => {
    const produtos: ProdutoDaProposta[] = [];
    for (let pagina = 0; pagina < MAXIMO_DE_PAGINAS; pagina++) {
      const { data, error } = await supabase
        .from("produtos")
        .select(COLUNAS_DO_PRODUTO)
        .eq("org_id", org.id)
        .order("codigo")
        .range(pagina * PAGINA, (pagina + 1) * PAGINA - 1);
      if (error) throw new Error(`Falha ao ler o catálogo: ${error.message}`);
      produtos.push(...data.map(produtoDaLinha));
      if (data.length < PAGINA) break;
    }
    return produtos;
  };
  const lerSugestoes = async () => {
    if (!opcoes.comSugestoes) return [];
    const { data, error } = await supabase
      .from("oportunidade_itens")
      .select("item_id, nivel, produto_id")
      .eq("org_id", org.id)
      .eq("oportunidade_id", oportunidadeId)
      .limit(5000);
    if (error) throw new Error(`Falha ao ler as sugestões da triagem: ${error.message}`);
    return data;
  };
  const lerProposta = async () => {
    if (!proposta.data) return [];
    const { data, error } = await supabase.from("proposta_itens").select("*").eq("proposta_id", proposta.data.id).order("numero_item").limit(5000);
    if (error) throw new Error(`Falha ao ler a proposta: ${error.message}`);
    return data.map(itemDaLinha);
  };

  const [compra, edital, produtos, sugeridos, itens] = await Promise.all([
    supabase.from("compras").select("itens_removidos_em").eq("id", compraId).maybeSingle(),
    lerEdital(),
    lerCatalogo(),
    lerSugestoes(),
    lerProposta(),
  ]);
  if (compra.error) throw new Error(`Falha ao carregar a licitação: ${compra.error.message}`);

  const numeroDoItem = new Map(edital.map((item) => [item.id, item.numero]));
  return {
    codigo: `${siglaDaModalidade(c.modalidade_nome ?? "")} ${numeroComAno(c.numero_compra, c.ano ?? new Date().getFullYear(), "/")}`,
    // Depois da retenção os itens do edital somem: a planilha não tem de onde sair.
    edital: compra.data?.itens_removidos_em
      ? []
      : edital.map((item) => ({
          numero: item.numero,
          descricao: item.descricao,
          unidade: item.unidade,
          quantidade: item.quantidade,
          valorEstimado: item.valorEstimado,
          exclusivoMeEpp: item.exclusivoMeEpp,
        })),
    sugestoes: sugeridos.flatMap((s) => {
      const n = numeroDoItem.get(s.item_id);
      return n === undefined ? [] : [{ numero: n, nivel: s.nivel === "compativel" ? ("compativel" as const) : ("verificar" as const), produtoId: s.produto_id }];
    }),
    proposta: proposta.data ? { id: proposta.data.id, situacao: proposta.data.situacao === "pronta" ? "pronta" : "rascunho" } : null,
    itens,
    produtos,
    empresaMeEpp: org.porte === "me_epp",
  };
}

const RESULTADOS_DA_BUSCA = 30;

/** Itens do edital que ainda não estão na proposta, pelo número ou por um trecho da descrição. */
export async function buscarItensDoEdital(orgId: string, propostaId: string, busca: string): Promise<ItemParaIncluir[]> {
  const supabase = await criarClienteServidor();
  const { data: proposta, error } = await supabase
    .from("propostas")
    .select("id, oportunidade_id")
    .eq("org_id", orgId)
    .eq("id", propostaId)
    .maybeSingle();
  if (error) throw new Error(`Falha ao carregar a proposta: ${error.message}`);
  if (!proposta) return [];
  const [oportunidade, jaNaProposta] = await Promise.all([
    supabase.from("oportunidades").select("compra_id").eq("org_id", orgId).eq("id", proposta.oportunidade_id).maybeSingle(),
    supabase.from("proposta_itens").select("numero_item").eq("proposta_id", propostaId).limit(5000),
  ]);
  if (oportunidade.error ?? jaNaProposta.error) {
    throw new Error(`Falha ao buscar itens do edital: ${(oportunidade.error ?? jaNaProposta.error)?.message}`);
  }
  if (!oportunidade.data) return [];

  let consulta = supabase
    .from("compra_itens")
    .select("numero_item, descricao, quantidade, unidade, valor_unitario_estimado, exclusivo_me_epp")
    .eq("compra_id", oportunidade.data.compra_id);
  const texto = limparBusca(busca);
  if (/^\d{1,6}$/.test(texto)) consulta = consulta.eq("numero_item", Number(texto));
  else for (const palavra of texto.split(" ").filter(Boolean).slice(0, 6)) consulta = consulta.ilike("descricao", `%${palavra}%`);
  const fora = (jaNaProposta.data ?? []).map((l) => l.numero_item);
  if (fora.length > 0) consulta = consulta.not("numero_item", "in", `(${fora.join(",")})`);

  const itens = await consulta.order("numero_item").limit(RESULTADOS_DA_BUSCA);
  if (itens.error) throw new Error(`Falha ao buscar itens do edital: ${itens.error.message}`);
  return itens.data.map((l) => ({
    numero: l.numero_item,
    descricao: l.descricao,
    quantidade: numero(l.quantidade),
    unidade: l.unidade,
    valorEstimado: numero(l.valor_unitario_estimado),
    exclusivoMeEpp: l.exclusivo_me_epp,
  }));
}

/** Produtos do catálogo da empresa, pela busca (ID, referência, nome ou marca). */
export async function buscarProdutosParaProposta(orgId: string, busca: string): Promise<ProdutoDaProposta[]> {
  const supabase = await criarClienteServidor();
  let consulta = supabase.from("produtos").select(COLUNAS_DO_PRODUTO).eq("org_id", orgId);
  for (const palavra of palavrasDaBusca(limparBusca(busca))) consulta = consulta.like("busca", `%${palavra}%`);
  const { data, error } = await consulta.order("codigo").limit(RESULTADOS_DA_BUSCA);
  if (error) throw new Error(`Falha ao buscar produtos: ${error.message}`);
  return data.map(produtoDaLinha);
}

/** Resumo das propostas da empresa, por oportunidade (para o cartão do quadro). */
export type ResumoDaProposta = {
  situacao: "rascunho" | "pronta";
  itens: number;
  valorTotal: number;
  /** O que a extensão avisou: itens que conferem com a proposta de hoje e itens que pedem atenção. null sem nenhum aviso. */
  noPortal: { conferem: number; comAviso: number } | null;
};

/** Teto de páginas de 1.000 avisos lidos para o quadro. */
const MAXIMO_DE_PAGINAS_DE_AVISOS = 10;

export async function resumosDasPropostas(orgId: string): Promise<Map<string, ResumoDaProposta>> {
  const supabase = await criarClienteServidor();
  const { data, error } = await supabase
    .from("propostas_resumo")
    .select("id, oportunidade_id, situacao, itens_que_entram, valor_total")
    .eq("org_id", orgId)
    .limit(5000);
  if (error) throw new Error(`Falha ao carregar as propostas: ${error.message}`);

  // Um aviso por item que a extensão já cadastrou: conta por proposta.
  const noPortal = new Map<string, { conferem: number; comAviso: number }>();
  if (data.length > 0) {
    for (let pagina = 0; pagina < MAXIMO_DE_PAGINAS_DE_AVISOS; pagina++) {
      const avisos = await supabase
        .from("proposta_no_portal")
        .select("proposta_id, numero_item, situacao")
        .eq("org_id", orgId)
        .order("proposta_id")
        .order("numero_item")
        .range(pagina * PAGINA, (pagina + 1) * PAGINA - 1);
      if (avisos.error) throw new Error(`Falha ao carregar o cadastro no portal: ${avisos.error.message}`);
      for (const aviso of avisos.data) {
        if (!aviso.proposta_id || aviso.situacao === "fora") continue;
        const conta = noPortal.get(aviso.proposta_id) ?? { conferem: 0, comAviso: 0 };
        if (aviso.situacao === "confere") conta.conferem += 1;
        else conta.comAviso += 1;
        noPortal.set(aviso.proposta_id, conta);
      }
      if (avisos.data.length < PAGINA) break;
    }
  }

  return new Map(
    data.flatMap((l) =>
      l.oportunidade_id
        ? [
            [
              l.oportunidade_id,
              {
                situacao: l.situacao === "pronta" ? "pronta" : "rascunho",
                itens: l.itens_que_entram ?? 0,
                valorTotal: Number(l.valor_total ?? 0),
                noPortal: (l.id ? noPortal.get(l.id) : undefined) ?? null,
              },
            ] as const,
          ]
        : [],
    ),
  );
}
