// Copia a lista de usuários (acesso/usuarios.json do Blob) para um backup criptografado no próprio Blob privado (backup/usuarios/AAAA-MM-DD.json).
// Uso: BLOB_READ_WRITE_TOKEN=... BACKUP_SENHA=... node scripts/backup-usuarios.mjs
// Recusa lista vazia ou sem dono: um backup assim esconderia o problema em vez de proteger.
import { fazerBackup } from "../server/backupUsuarios.js";

const { usuarios, apagados } = await fazerBackup(new Date().toISOString().slice(0, 10), process.env.BACKUP_SENHA);
console.log(`Backup gravado e conferido (${usuarios} usuários); ${apagados} vencido(s) apagado(s).`);
