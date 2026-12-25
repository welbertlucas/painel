// Restaura a lista de usuários a partir de um backup criptografado.
// Uso: BLOB_READ_WRITE_TOKEN=... BACKUP_SENHA=... node scripts/restaurar-usuarios.mjs <AAAA-MM-DD | arquivo.json.enc> [--gravar]
// Com a data, lê o backup do Blob privado; com o arquivo, um backup antigo baixado do GitHub. Sem nada, lista as datas guardadas.
// Sem --gravar só confere o arquivo e mostra o que seria restaurado (não altera nada).
import { readFileSync } from "node:fs";
import { gravarJson, lerJson } from "../server/armazem.js";
import { decifrarBackup } from "../server/backup.js";
import { diasComBackup, lerBackup } from "../server/backupUsuarios.js";

const [arquivo, ...flags] = process.argv.slice(2);
if (!arquivo) { console.log(`Informe a data ou o arquivo. Datas guardadas: ${(await diasComBackup()).join(", ") || "nenhuma"}`); process.exit(1); }
const cifrado = /^\d{4}-\d{2}-\d{2}$/.test(arquivo) ? await lerBackup(arquivo) : JSON.parse(readFileSync(arquivo, "utf8"));
if (!cifrado) throw new Error(`Não há backup de ${arquivo}.`);
const lista = decifrarBackup(cifrado, process.env.BACKUP_SENHA);
if (!Array.isArray(lista) || !lista.some((u) => u.papel === "dono")) throw new Error("Backup inválido: sem lista ou sem dono.");
const atual = (await lerJson("acesso/usuarios.json")) ?? [];
console.log(`Backup: ${lista.length} usuários. Lista atual no servidor: ${atual.length}.`);
if (!flags.includes("--gravar")) { console.log("Nada foi alterado. Rode de novo com --gravar para restaurar."); process.exit(0); }
await gravarJson("acesso/usuarios.json", lista);
console.log("Lista restaurada. O servidor enxerga a mudança em até 1 minuto.");
