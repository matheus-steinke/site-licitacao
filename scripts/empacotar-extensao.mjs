// Empacota a pasta extensao/ no arquivo que o site oferece para baixar em
// Configurações > Extensão do navegador: public/extensao/licita-saude-extensao.zip.
// Roda antes do build ("pnpm build") e sozinho com "pnpm extensao:empacotar".
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { zipSync } from "fflate";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const origem = join(raiz, "extensao");
const destino = join(raiz, "public", "extensao", "licita-saude-extensao.zip");

/** Todos os arquivos da pasta, em ordem, para o zip sair sempre igual. */
function listar(pasta) {
  return readdirSync(pasta)
    .sort()
    .flatMap((nome) => {
      const caminho = join(pasta, nome);
      return statSync(caminho).isDirectory() ? listar(caminho) : [caminho];
    });
}

const versao = JSON.parse(readFileSync(join(origem, "manifest.json"), "utf8")).version;
// Tudo dentro de uma pasta com nome claro: é ela que a pessoa escolhe em "Carregar sem compactação".
const pasta = "licita-saude-extensao";
const arquivos = {};
for (const caminho of listar(origem)) {
  const nome = relative(origem, caminho).split(sep).join("/");
  // Data fixa: o mesmo conteúdo gera o mesmo arquivo.
  arquivos[`${pasta}/${nome}`] = [new Uint8Array(readFileSync(caminho)), { mtime: new Date("2026-01-01T12:00:00Z") }];
}

mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, zipSync(arquivos, { level: 9 }));
console.log(`Extensão ${versao} empacotada: ${Object.keys(arquivos).length} arquivos em ${relative(raiz, destino)}`);
