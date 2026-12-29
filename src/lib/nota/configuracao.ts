// Configuração da nota de um segmento: os termos e os pesos das três camadas da busca.
// O arquivo fica em config/ (ex.: config/busca_urologia.json), para ser ajustado sem mexer no código.

import { z } from "zod";

import { normalizarParaNota } from "./texto";

const termos = z.array(z.string().trim().min(1)).default([]);

const regraDoPdm = z.object({
  /** Pontos que o nome-padrão soma quando aparece (uma vez por nome, não por item). */
  peso: z.number(),
  /** Palavras do descritivo que confirmam o uso no segmento. Sem a lista, o nome já basta. */
  confirma: termos.optional(),
  /** Palavras do descritivo que mostram outro uso (ex.: biliar). O item deixa de contar. */
  exclui: termos.optional(),
  /**
   * Nomes comerciais do mesmo produto ("duplo j" para a endoprótese luminal). Valem em três
   * lugares: confirmam o item que começa pelo nome-padrão; fazem contar o item de texto livre
   * (órgãos estaduais e municipais) que cita o termo em qualquer ponto da descrição; e ligam
   * os produtos do catálogo da empresa ao nome-padrão (produto cujo nome traz o termo).
   */
  comerciais: termos.optional(),
  /**
   * false = o nome e os termos comerciais deste produto não entram na busca do PNCP. Serve para
   * os nomes genéricos ("Capa uso médico", "Cânula instrumental"), que só são do segmento quando
   * o descritivo confirma: buscados, trariam centenas de licitações de outras áreas e gastariam
   * o tempo da rodada. O item continua sendo reconhecido nas licitações achadas por outro termo.
   */
  buscar: z.boolean().optional(),
});

const esquema = z.object({
  segmento: z.string().trim().min(1),
  /** Camada 1: termos do objeto que, sozinhos, já qualificam. */
  objeto_forte: termos,
  /**
   * As palavras inteiras correspondentes, para a busca do PNCP (que não aceita começo de
   * palavra). Não entram na nota: servem para achar os editais.
   */
  objeto_forte_busca: termos,
  /** Camada 1: termos do objeto que ajudam, mas dependem dos itens. */
  objeto_medio: termos,
  /** Camada 2: nomes-padrão (PDM do CATMAT) com que os itens aparecem no PNCP. */
  pdm: z.record(z.string().trim().min(1), regraDoPdm),
  /** Camada 3: termos comerciais procurados no texto do edital. */
  edital_confirma: termos,
  /** Guardados para uso futuro (busca por código); ainda não entram na nota. */
  catmat_semente: termos,
  ncm_semente: termos,
  rebaixar: z.object({
    /** Trecho do benefício do item no PNCP ("Participação exclusiva para ME/EPP"). */
    tipoBeneficioNome_contem: z.string().trim().min(1),
    peso: z.number(),
  }),
  pontuacao: z.object({
    objeto_forte: z.number(),
    objeto_medio: z.number(),
    /**
     * Quanto vale um nome-padrão que veio sem descritivo (só o nome, como nos itens do
     * Compras.gov.br), em relação ao peso cheio: 1 = igual, 0,5 = metade, 0 = não conta.
     * Só vale para os nomes que têm lista "confirma"; os outros já contam pelo nome.
     */
    pdm_sem_descritivo: z.number().min(0).max(1),
    pdms_distintos_minimo: z.number().int().min(1),
    pdms_distintos_bonus: z.number(),
    edital_por_termo: z.number(),
    edital_maximo_de_termos: z.number().int().min(0),
    exclusao_dominante: z.number(),
    /**
     * Licitação pequena em que o segmento é a maior parte: quando pelo menos esta fração dos
     * itens de material é do segmento (confirmados pela regra), a nota fica, no mínimo, na
     * linha de "revisar". 0,5 = metade ou mais. Sem o campo (ou 0), não há esse piso.
     */
    maioria_dos_itens: z.number().min(0).max(1).optional(),
    /**
     * Peso mínimo do nome-padrão para o item contar nesse piso. Serve para deixar de fora os
     * nomes que outras áreas também compram (fio-guia e introdutor percutâneo, na Urologia,
     * aparecem em pregão vascular com o mesmo descritivo). Sem o campo, todo nome conta.
     */
    maioria_peso_minimo: z.number().min(0).optional(),
  }),
  faixas: z.object({ alta: z.number(), revisar: z.number() }).refine((f) => f.alta >= f.revisar, {
    message: "A faixa alta precisa começar acima da faixa revisar.",
  }),
});

export type ConfiguracaoBruta = z.infer<typeof esquema>;

export type RegraDoPdm = {
  nome: string;
  peso: number;
  confirma: string[] | null;
  exclui: string[];
  comerciais: string[];
  /** false = fora da busca do PNCP (nome genérico demais). */
  buscar: boolean;
};

/** A configuração pronta para comparar: tudo em minúsculas e sem acento. */
export type ConfiguracaoDaNota = {
  segmento: string;
  objetoForte: string[];
  /** Palavras inteiras para a busca do PNCP, como foram escritas (com acento). */
  objetoForteBusca: string[];
  objetoMedio: string[];
  /** Do nome mais comprido para o mais curto: "cateter balao" antes de um eventual "cateter". */
  pdms: RegraDoPdm[];
  editalConfirma: string[];
  beneficioQueRebaixa: string;
  pesoDoRebaixamento: number;
  pontuacao: ConfiguracaoBruta["pontuacao"];
  faixas: ConfiguracaoBruta["faixas"];
};

const mensagensEmPortugues = z.locales.pt().localeError;

const limpar = (lista: string[]) => [...new Set(lista.map(normalizarParaNota).filter(Boolean))];

/** Valida o JSON da configuração e devolve os termos já normalizados. Erro com a lista do que está errado. */
export function lerConfiguracaoDaNota(json: unknown): ConfiguracaoDaNota {
  // As mensagens saem em português: quem edita a regra em Admin > Segmentos lê o erro na tela.
  const lido = esquema.safeParse(json, { error: mensagensEmPortugues });
  if (!lido.success) {
    const problemas = lido.error.issues.map(
      (i) => `${i.path.join(".") || "(raiz)"}: ${i.message.replace('um valor "undefined"', "nada (o campo está faltando)")}`,
    );
    throw new Error(`Configuração da nota inválida. ${problemas.join("; ")}`);
  }
  const c = lido.data;
  const pdms = Object.entries(c.pdm)
    .map(([nome, regra]) => ({
      nome: normalizarParaNota(nome),
      peso: regra.peso,
      confirma: regra.confirma && regra.confirma.length > 0 ? limpar(regra.confirma) : null,
      exclui: limpar(regra.exclui ?? []),
      comerciais: limpar(regra.comerciais ?? []),
      buscar: regra.buscar !== false,
    }))
    .filter((regra) => regra.nome)
    .sort((a, b) => b.nome.length - a.nome.length);
  return {
    segmento: c.segmento,
    objetoForte: limpar(c.objeto_forte),
    objetoForteBusca: [...new Set(c.objeto_forte_busca)],
    objetoMedio: limpar(c.objeto_medio),
    pdms,
    editalConfirma: limpar(c.edital_confirma),
    beneficioQueRebaixa: normalizarParaNota(c.rebaixar.tipoBeneficioNome_contem),
    pesoDoRebaixamento: c.rebaixar.peso,
    pontuacao: c.pontuacao,
    faixas: c.faixas,
  };
}

/**
 * O que procurar no PNCP para achar os editais do segmento: os nomes-padrão, as palavras
 * inteiras do objeto e os termos comerciais com mais de uma palavra. A busca do PNCP só acha
 * palavra inteira, então começo de palavra ("nefrostom") e nome com barra ("probe p/ ...") ficam
 * de fora; termo comercial de uma palavra só ("basket", "amplatz") também, porque traz muita
 * licitação de outra área. Quem quiser buscar um deles põe nas palavras-chave do segmento.
 */
export function termosDeDescoberta(config: ConfiguracaoDaNota): string[] {
  const termos = [
    ...config.objetoForteBusca,
    ...config.pdms.filter((pdm) => pdm.buscar && !pdm.nome.includes("/")).map((pdm) => pdm.nome),
    ...config.pdms.filter((pdm) => pdm.buscar).flatMap((pdm) => pdm.comerciais.filter((termo) => /\s/.test(termo) && !termo.includes("/"))),
  ];
  return [...new Set(termos.map((termo) => termo.trim()).filter(Boolean))];
}
