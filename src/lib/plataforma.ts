// Plataforma (portal) em que a disputa acontece, tirada do "link do sistema de origem" que o
// órgão informa ao PNCP. Quando o órgão não informa o link, sobra o nome de quem publicou a
// licitação: onde há uma regra conhecida, a plataforma é deduzida (com "confira no edital");
// onde não há, a tela mostra só "Publicada por X". Sem nenhum dos dois, fica "não informada".

export type PlataformaDaDisputa =
  | {
      /** O órgão informou o link do portal ao PNCP. */
      tipo: "link";
      /** Nome para mostrar: o da plataforma conhecida ou, se não for conhecida, o endereço. */
      nome: string;
      /** Endereço (host) tirado do link, sem "www.". */
      endereco: string;
      /** O endereço está na lista de plataformas conhecidas. */
      conhecida: boolean;
    }
  | {
      /** Sem link: plataforma deduzida de quem publicou no PNCP. Sempre com "confira no edital". */
      tipo: "deduzida";
      nome: string;
      publicadoPor: string;
    }
  | {
      /** Sem link e sem regra: só se sabe quem enviou a licitação ao PNCP. */
      tipo: "publicada_por";
      publicadoPor: string;
    };

/** O aviso que acompanha toda plataforma deduzida. */
export const AVISO_DE_PLATAFORMA_DEDUZIDA = "confira no edital";

/**
 * Plataformas conhecidas, pelo final do endereço. Conferidas nos links das licitações coletadas
 * (dezembro de 2026): juntas cobrem mais de 9 em cada 10 licitações que trazem link.
 */
const CONHECIDAS: ReadonlyArray<readonly [sufixo: string, nome: string]> = [
  ["cnetmobile.estaleiro.serpro.gov.br", "Compras.gov.br"],
  ["comprasgovernamentais.gov.br", "Compras.gov.br"],
  ["comprasnet.gov.br", "Compras.gov.br"],
  ["compras.gov.br", "Compras.gov.br"],
  ["portaldecompraspublicas.com.br", "Portal de Compras Públicas"],
  ["bllcompras.com", "BLL Compras"],
  ["bll.org.br", "BLL Compras"],
  ["bnccompras.com", "BNC Compras"],
  ["licitanet.com.br", "Licitanet"],
  ["licitacoes-e2.bb.com.br", "Licitações-e (Banco do Brasil)"],
  ["licitacoes-e.com.br", "Licitações-e (Banco do Brasil)"],
  ["licitardigital.com.br", "Licitar Digital"],
  ["ammlicita.org.br", "AMM Licita"],
  ["peintegrado.pe.gov.br", "PE Integrado"],
  ["comprasbr.com.br", "ComprasBR"],
  ["compras.mg.gov.br", "Portal de Compras MG"],
  ["pregaobanrisul.com.br", "Pregão Online Banrisul"],
  ["e-compras.am.gov.br", "e-Compras AM"],
  ["licitamaisbrasil.com.br", "Licita Mais Brasil"],
  ["bbmnet.com.br", "BBMNET"],
  ["novobbmnet.com.br", "BBMNET"],
  ["bec.sp.gov.br", "BEC/SP"],
];

/** Tira o endereço (host) de um link, mesmo sem "https://". Null se não der para ler. */
function enderecoDoLink(link: string): string | null {
  const texto = link.trim();
  if (!texto) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(texto) ? texto : `https://${texto}`);
    const host = url.hostname.toLowerCase().replace(/^www\d*\./, "");
    // Precisa parecer um endereço: ter um ponto e nenhum espaço.
    return host.includes(".") && !/\s/.test(host) ? host : null;
  } catch {
    return null;
  }
}

/** Minúsculas, sem acento e com um espaço só, para comparar nomes de quem publicou. */
function semAcento(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Regras para licitações sem link: quem publicou no PNCP (e, se o nome for genérico, o estado)
 * indica a plataforma. São deduções informadas pelo dono do projeto e conferidas nos dados;
 * por isso a tela sempre mostra "confira no edital" junto.
 * - Santa Catarina (11/12/2026): as licitações do Estado (SES, SEA, Fundo Estadual de Saúde)
 *   acontecem, em praticamente todos os casos, no Portal de Compras SC (e-LIC).
 */
const REGRAS_POR_PUBLICADOR: ReadonlyArray<{ publicador: string; uf?: string; plataforma: string }> = [
  { publicador: "secretaria de estado da administracao de santa catarina", plataforma: "Portal de Compras SC (e-LIC)" },
  { publicador: "secretaria de estado da saude", uf: "SC", plataforma: "Portal de Compras SC (e-LIC)" },
];

export type DadosDaPlataforma = {
  /** Link do sistema de origem informado ao PNCP. */
  link?: string | null;
  /** Quem enviou a licitação ao PNCP (só buscado quando não há link). */
  publicadoPor?: string | null;
  uf?: string | null;
};

/**
 * A plataforma da disputa. Pelo link, quando o órgão informou; senão, deduzida de quem publicou
 * (onde há regra) ou só "publicada por". Null = o PNCP não informa nada.
 */
export function plataformaDaDisputa(dados: DadosDaPlataforma): PlataformaDaDisputa | null {
  const endereco = dados.link ? enderecoDoLink(dados.link) : null;
  if (endereco) {
    const achada = CONHECIDAS.find(([sufixo]) => endereco === sufixo || endereco.endsWith(`.${sufixo}`));
    if (achada) return { tipo: "link", nome: achada[1], endereco, conhecida: true };
    // Endereço só com números (IP): não diz nada a quem lê.
    if (/^[\d.]+$/.test(endereco)) return { tipo: "link", nome: "Portal próprio do órgão", endereco, conhecida: false };
    return { tipo: "link", nome: endereco, endereco, conhecida: false };
  }

  const publicadoPor = dados.publicadoPor?.replace(/\s+/g, " ").trim();
  if (!publicadoPor) return null;
  const nome = semAcento(publicadoPor);
  const uf = dados.uf?.trim().toUpperCase();
  const regra = REGRAS_POR_PUBLICADOR.find((r) => r.publicador === nome && (!r.uf || r.uf === uf));
  if (regra) return { tipo: "deduzida", nome: regra.plataforma, publicadoPor };
  return { tipo: "publicada_por", publicadoPor };
}

/** Texto curto da plataforma, para lugares sem espaço para o aviso (ex.: um campo de detalhe). */
export function descreverPlataforma(plataforma: PlataformaDaDisputa | null): string {
  if (!plataforma) return "não informada no PNCP";
  if (plataforma.tipo === "link") return plataforma.nome;
  if (plataforma.tipo === "deduzida") {
    return `${plataforma.nome} (deduzida de quem publicou no PNCP: ${plataforma.publicadoPor}; ${AVISO_DE_PLATAFORMA_DEDUZIDA})`;
  }
  return `não informada no PNCP (publicada por ${plataforma.publicadoPor}; ${AVISO_DE_PLATAFORMA_DEDUZIDA})`;
}
