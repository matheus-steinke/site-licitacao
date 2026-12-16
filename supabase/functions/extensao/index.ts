// Edge Function "extensao": o serviço que a extensão do navegador chama (etapa 13.2).
// A extensão não tem chave do banco: manda o código de ligação ou a chave do próprio navegador,
// e quem confere é o banco. Por isso a função é publicada sem exigir JWT.
// A lógica está em src/lib/extensao/servico.ts, que os testes do projeto cobrem.
//
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase põe sozinho. Não há outros segredos.
import { criarServicoDaExtensao } from "../../../src/lib/extensao/servico.ts";

declare const Deno: {
  env: { get(nome: string): string | undefined };
  serve(atender: (req: Request) => Response | Promise<Response>): unknown;
};

Deno.serve(criarServicoDaExtensao((nome) => Deno.env.get(nome)));
