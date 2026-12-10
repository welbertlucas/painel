// Manuais (menu "Manuais"): brand book, diretrizes da marca, logos e o que mais o dono guardar, em duas abas ("funcionamento" e "marca").
// Quem vê e baixa: qualquer pessoa com login no Atlas. Quem envia e apaga: só o dono. Tudo no Blob privado (`manuais/...`), nunca no repositório
// (que é público). Arquivos grandes (o brand book passa de 10 MB) entram e saem em partes de até 3 MB, porque cada pedido às funções da Vercel
// aceita no máximo 4,5 MB; a tela junta as partes ao baixar.
import { randomUUID } from "node:crypto";
import { apagarCaminho, gravarBytes, gravarJson, lerBytes, lerJson } from "./armazem.js";

const MB = 1024 * 1024;
export const LIMITES = Object.freeze({ parte: 3 * MB, arquivo: 60 * MB, total: 500 * MB, arquivos: 200 });
export const ABAS = ["funcionamento", "marca", "unidades"]; // "unidades" = as logos de cada unidade (galeria), não entram na lista das outras abas
/** Seções de cada aba (o dono escolhe uma por arquivo; sem escolha, o arquivo fica em "Outros"). Mesma lista em src/lib/manuais.ts. */
export const SECOES = Object.freeze({
  funcionamento: ["equipe", "atendimento"],
  marca: ["identidade", "logos", "placas", "redes"],
  unidades: [],
});
const MAX_DESCRICAO = 200;
const INDICE = "manuais/indice.json";
const caminhoDe = (id, parte) => `manuais/arquivos/${id}/${parte}`;

export class ErroManuais extends Error {
  constructor(msg, status = 400) { super(msg); this.status = status; }
}

/** Só estes tipos entram; o começo do arquivo precisa bater com a extensão (um executável renomeado não passa). */
const ZIP = [0x50, 0x4b, 0x03, 0x04];
export const TIPOS = {
  pdf: { mime: "application/pdf", assinatura: [0x25, 0x50, 0x44, 0x46] },
  jpg: { mime: "image/jpeg", assinatura: [0xff, 0xd8, 0xff] },
  jpeg: { mime: "image/jpeg", assinatura: [0xff, 0xd8, 0xff] },
  png: { mime: "image/png", assinatura: [0x89, 0x50, 0x4e, 0x47] },
  zip: { mime: "application/zip", assinatura: ZIP },
  docx: { mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", assinatura: ZIP },
  pptx: { mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", assinatura: ZIP },
};
const extensaoDe = (nome) => (nome.includes(".") ? nome.split(".").pop().toLowerCase() : "");
const comeca = (bytes, assinatura) => assinatura.every((b, i) => bytes[i] === b);

function limparNome(nome) {
  const n = String(nome ?? "").replace(/[\u0000-\u001f\u007f‪-‮⁦-⁩]/g, "").replace(/[\\/]/g, "-").replace(/\s+/g, " ").trim();
  if (!n || n === "." || n === "..") throw new ErroManuais("informe o nome do arquivo");
  if (n.length > 120) throw new ErroManuais("o nome pode ter até 120 letras");
  return n;
}

const ID = /^[0-9a-f-]{36}$/;
async function lerIndice() {
  const d = await lerJson(INDICE);
  return { arquivos: Array.isArray(d?.arquivos) ? d.arquivos : [] };
}

/** Lista para qualquer pessoa logada. */
export async function lerManuais(sessao) {
  if (!sessao) throw new ErroManuais("sem permissão", 403);
  const { arquivos } = await lerIndice();
  return { arquivos, limites: LIMITES, podeEnviar: sessao.papel === "dono" };
}

/**
 * Recebe uma parte do arquivo. `parte` começa em 0; `partes` é o total. O arquivo só entra na lista quando a última parte chega.
 * O `id` é criado pela tela no primeiro envio (um UUID) e repetido nas partes seguintes.
 */
export async function enviarParte(sessao, { id, parte, partes, nome, aba }, bytes, { agora = new Date() } = {}) {
  if (sessao?.papel !== "dono") throw new ErroManuais("só o dono envia manuais", 403);
  if (!ID.test(String(id))) throw new ErroManuais("envio inválido");
  if (!ABAS.includes(aba)) throw new ErroManuais("aba inválida");
  if (!Number.isInteger(parte) || !Number.isInteger(partes) || parte < 0 || partes < 1 || parte >= partes || partes * LIMITES.parte > LIMITES.arquivo + LIMITES.parte) throw new ErroManuais("envio inválido");
  const n = limparNome(nome);
  const tipo = TIPOS[extensaoDe(n)];
  if (!tipo) throw new ErroManuais("só entram PDF, imagem (JPG ou PNG), ZIP, Word (.docx) e PowerPoint (.pptx)");
  if (!Buffer.isBuffer(bytes) || bytes.length === 0) throw new ErroManuais("o arquivo chegou vazio; tente de novo");
  if (bytes.length > LIMITES.parte) throw new ErroManuais("parte grande demais", 413);
  if (parte < partes - 1 && bytes.length !== LIMITES.parte) throw new ErroManuais("envio inválido");
  if (parte === 0 && !comeca(bytes, tipo.assinatura)) throw new ErroManuais("o conteúdo não é do tipo que o nome diz");
  const indice = await lerIndice();
  if (indice.arquivos.some((a) => a.id === id)) throw new ErroManuais("esse arquivo já foi enviado", 409);
  if (parte === 0) {
    if (indice.arquivos.length >= LIMITES.arquivos) throw new ErroManuais(`cabem até ${LIMITES.arquivos} arquivos`);
    if (indice.arquivos.reduce((t, a) => t + a.tamanho, 0) + (partes - 1) * LIMITES.parte + bytes.length > LIMITES.total) throw new ErroManuais("o espaço dos manuais acabou", 413);
  }
  await gravarBytes(caminhoDe(id, parte), bytes, "application/octet-stream");
  if (parte < partes - 1) return null;
  // Última parte: confere que todas chegaram e registra o arquivo.
  let tamanho = 0;
  for (let p = 0; p < partes; p += 1) {
    const b = p === parte ? bytes : await lerBytes(caminhoDe(id, p));
    if (!b) throw new ErroManuais(`faltou a parte ${p + 1}; envie de novo`);
    tamanho += b.length;
  }
  if (tamanho > LIMITES.arquivo) {
    for (let p = 0; p < partes; p += 1) await apagarCaminho(caminhoDe(id, p));
    throw new ErroManuais(`cada arquivo pode ter até ${LIMITES.arquivo / MB} MB`, 413);
  }
  const arquivo = { id, nome: n, aba, tamanho, partes, tipo: tipo.mime, enviadoPor: sessao.nome, enviadoEm: agora.toISOString() };
  const fresco = await lerIndice();
  await gravarJson(INDICE, { arquivos: [...fresco.arquivos, arquivo] });
  return arquivo;
}

/** Uma parte do arquivo, para qualquer pessoa logada. */
export async function baixarParte(sessao, { id, parte }) {
  if (!sessao) throw new ErroManuais("sem permissão", 403);
  const p = Number(parte);
  const arquivo = (await lerIndice()).arquivos.find((a) => a.id === id);
  if (!arquivo || !Number.isInteger(p) || p < 0 || p >= arquivo.partes) throw new ErroManuais("arquivo não encontrado", 404);
  const bytes = await lerBytes(caminhoDe(id, p));
  if (!bytes) throw new ErroManuais("arquivo não encontrado", 404);
  return { bytes };
}

/** Só o dono: muda a seção e a descrição de um arquivo que já está guardado. Seção vazia = "Outros". */
export async function editarManual(sessao, { id, secao, descricao }) {
  if (sessao?.papel !== "dono") throw new ErroManuais("só o dono edita manuais", 403);
  const indice = await lerIndice();
  const arquivo = indice.arquivos.find((a) => a.id === id);
  if (!arquivo) throw new ErroManuais("não encontrado", 404);
  const sec = secao == null || secao === "" ? "" : String(secao);
  if (sec && !SECOES[arquivo.aba].includes(sec)) throw new ErroManuais("seção inválida");
  const desc = String(descricao ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (desc.length > MAX_DESCRICAO) throw new ErroManuais(`a descrição pode ter até ${MAX_DESCRICAO} letras`);
  const novo = { ...arquivo, secao: sec, descricao: desc };
  await gravarJson(INDICE, { arquivos: indice.arquivos.map((a) => (a.id === id ? novo : a)) });
  return novo;
}

/** Só o dono. */
export async function apagarManual(sessao, { id }) {
  if (sessao?.papel !== "dono") throw new ErroManuais("só o dono apaga manuais", 403);
  const indice = await lerIndice();
  const arquivo = indice.arquivos.find((a) => a.id === id);
  if (!arquivo) throw new ErroManuais("não encontrado", 404);
  await gravarJson(INDICE, { arquivos: indice.arquivos.filter((a) => a.id !== id) });
  for (let p = 0; p < arquivo.partes; p += 1) await apagarCaminho(caminhoDe(id, p));
}
