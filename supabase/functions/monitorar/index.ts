// Edge Function "monitorar": o robô do monitoramento do chat (etapa 11.1).
// Quem chama é o agendador do banco (pg_cron + pg_net), a cada 15 segundos, com o passe no
// cabeçalho "x-passe". Por isso a função é publicada sem exigir JWT: quem confere é o banco.
// A lógica está em src/lib/monitoramento/robo.ts, que os testes do projeto cobrem.
//
// Segredos (Supabase > Edge Functions > Secrets): SERPRO_CONSUMER_KEY e SERPRO_CONSUMER_SECRET.
// SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY o Supabase põe sozinho.
import { criarRobo } from "../../../src/lib/monitoramento/robo.ts";

declare const Deno: {
  env: { get(nome: string): string | undefined };
  serve(atender: (req: Request) => Response | Promise<Response>): unknown;
};

Deno.serve(criarRobo((nome) => Deno.env.get(nome)));
