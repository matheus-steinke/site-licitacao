// Plataforma (portal) em que a disputa acontece, tirada do "link do sistema de origem" que o
// órgão informa ao PNCP. Quando o órgão não informa o link, a plataforma fica desconhecida:
// nunca chutamos.

export type PlataformaDaDisputa = {
  /** Nome para mostrar: o da plataforma conhecida ou, se não for conhecida, o endereço. */
  nome: string;
  /** Endereço (host) tirado do link, sem "www.". */
  endereco: string;
  /** O endereço está na lista de plataformas conhecidas. */
  conhecida: boolean;
};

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

/** A plataforma da disputa, pelo link do sistema de origem. Null = o PNCP não informa. */
export function plataformaDaDisputa(link: string | null | undefined): PlataformaDaDisputa | null {
  if (!link) return null;
  const endereco = enderecoDoLink(link);
  if (!endereco) return null;
  const achada = CONHECIDAS.find(([sufixo]) => endereco === sufixo || endereco.endsWith(`.${sufixo}`));
  if (achada) return { nome: achada[1], endereco, conhecida: true };
  // Endereço só com números (IP): não diz nada a quem lê.
  if (/^[\d.]+$/.test(endereco)) return { nome: "Portal próprio do órgão", endereco, conhecida: false };
  return { nome: endereco, endereco, conhecida: false };
}
