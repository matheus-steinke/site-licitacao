// Atualiza src/lib/supabase/tipos.ts a partir dos tipos gerados pelo Supabase
// (generate_typescript_types), mantendo o formato do arquivo do repositório: sem
// "ComputedFields", com Json simples e, nas funções que já existiam, a entrada antiga
// (onde argumentos aceitam nulo).
// Uso: node scripts/juntar-tipos.mjs <gerado.ts> <tipos-atual.ts> <saida.ts>
import fs from "node:fs";
const [, , geradoPath, antigoPath, saidaPath] = process.argv;
const cabecalho = "// Gerado pelo Supabase (generate_typescript_types) e ajustado por scripts/juntar-tipos.mjs.\n// Não editar à mão: gere de novo depois de cada migration.\n";
let g = fs.readFileSync(geradoPath, "utf8").replace(/^(\/\/.*\n)+/, "").replace(/^ *ComputedFields: never\n/gm, "").replace(/NonNullable<Json>/g, "Json");
const antigo = fs.readFileSync(antigoPath, "utf8");
g = cabecalho + g;
function blocos(texto, secao) {
  const ini = texto.indexOf(`\n    ${secao}: {\n`);
  const fim = texto.indexOf("\n    }\n", ini);
  const corpo = texto.slice(ini + `\n    ${secao}: {\n`.length, fim + 1);
  const mapa = new Map();
  let nome = null;
  for (const linha of corpo.split("\n").slice(0, -1)) {
    const m = /^      ([a-z_0-9]+): /.exec(linha);
    if (m) { nome = m[1]; if (mapa.has(nome)) throw new Error("repetida: " + nome); mapa.set(nome, ""); }
    mapa.set(nome, mapa.get(nome) + linha + "\n");
  }
  return { ini: ini + `\n    ${secao}: {\n`.length, fim: fim + 1, mapa };
}
const fa = blocos(antigo, "Functions");
const fg = blocos(g, "Functions");
let corpo = "";
const novas = [];
for (const [nome, bloco] of fg.mapa) {
  if (fa.mapa.has(nome)) corpo += fa.mapa.get(nome);
  else { corpo += bloco; novas.push(nome); }
}
const sumiram = [...fa.mapa.keys()].filter((n) => !fg.mapa.has(n));
g = g.slice(0, fg.ini) + corpo + g.slice(fg.fim);
fs.writeFileSync(saidaPath, g);
console.log("funções novas:", novas.join(", "));
console.log("funções que sumiram:", sumiram.join(", ") || "nenhuma");
for (const [nome, bloco] of fg.mapa) if (fa.mapa.has(nome) && fa.mapa.get(nome) !== bloco) console.log("mantida a antiga:", nome);
