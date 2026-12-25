// Backup diário da lista de usuários no Blob PRIVADO, criptografado (server/backup.js).
import { apagarCaminho, gravarJson, lerJson, listarCaminhos } from "./armazem.js";
import { cifrarBackup, decifrarBackup } from "./backup.js";

const PASTA = "backup/usuarios/";
export const DIAS_GUARDADOS = 90;
const caminho = (dia) => `${PASTA}${dia}.json`;
const diaDe = (c) => c.match(/^backup\/usuarios\/(\d{4}-\d{2}-\d{2})\.json$/)?.[1] ?? null;

/** Dias com backup guardado, do mais antigo ao mais novo. */
export const diasComBackup = async () => (await listarCaminhos(PASTA)).map(diaDe).filter(Boolean).sort();
export const lerBackup = (dia) => lerJson(caminho(dia));

/** Grava o backup do dia, lê de volta e confere que abre; só depois apaga os vencidos. Recusa lista vazia ou sem dono. */
export async function fazerBackup(dia, senha) {
  const lista = await lerJson("acesso/usuarios.json");
  if (!Array.isArray(lista) || lista.length === 0) throw new Error("Lista de usuários vazia ou ausente: backup NÃO criado.");
  if (!lista.some((u) => u.papel === "dono")) throw new Error("A lista não tem o dono: backup NÃO criado.");
  await gravarJson(caminho(dia), cifrarBackup(lista, senha));
  const conferido = decifrarBackup(await lerBackup(dia), senha);
  if (JSON.stringify(conferido) !== JSON.stringify(lista)) throw new Error("O backup gravado não confere com a lista.");
  const limite = new Date(Date.parse(`${dia}T00:00:00Z`) - DIAS_GUARDADOS * 864e5).toISOString().slice(0, 10);
  const vencidos = (await diasComBackup()).filter((d) => d < limite);
  for (const d of vencidos) await apagarCaminho(caminho(d));
  return { usuarios: lista.length, apagados: vencidos.length };
}
