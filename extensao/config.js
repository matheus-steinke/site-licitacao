// Endereços que a extensão usa. Não há segredo aqui: a chave de cada navegador nasce na
// ligação e fica guardada só no próprio navegador.
// Para apontar para outro ambiente, troque estes dois endereços e o de "host_permissions"
// no manifest.json.

/** Serviço da extensão (Edge Function do Supabase). */
export const SERVICO = "https://zfcciahosdzgtihdgsbo.supabase.co/functions/v1/extensao";

/** O site, para os links "abrir no Licita Saúde". */
export const SITE = "https://site-licitacao.vercel.app";
