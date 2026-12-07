// Grava no Blob os vídeos da central de ajuda: node --env-file=.env.local scripts/ajuda-videos.mjs <arquivo.mp4> <nome>
// Só vídeo gravado na cópia de teste, com dados fictícios (todos os níveis de acesso veem o mesmo vídeo).
import { readFile } from "node:fs/promises";
import { saveVideoAjuda } from "../server/store.js";

const [arquivo, nome] = process.argv.slice(2);
if (!arquivo || !/^[a-z0-9-]{1,40}$/.test(nome ?? "")) { console.error("uso: scripts/ajuda-videos.mjs <arquivo.mp4> <nome-em-minusculas>"); process.exit(1); }
await saveVideoAjuda(nome, await readFile(arquivo));
console.log(`gravado: ${nome}`);
