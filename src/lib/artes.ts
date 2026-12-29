// Artes e avisos (Marketing): desenha no navegador a arte de um aviso (hoje: "Unidade fechada", formato Story 1080x1920) a partir de poucos campos.
// Visual copiado do modelo de aviso da marca (cartão vermelho com etiqueta "AVISO" sobre fundo preto); fontes parecidas do Google Fonts.
// O desenho é fixo; quem usa só preenche o texto. Nada daqui vai para o servidor: a imagem nasce e é baixada no próprio computador.

export const LARGURA = 1080;
export const ALTURA = 1920;
/** O Instagram cobre o alto e o pé do Story com a interface: o conteúdo importante fica longe dessas faixas. */
export const MARGEM_ALTA = 250;
export const MARGEM_BAIXA = 270;

export const MOTIVOS = ["Falta de energia elétrica", "Falta de água", "Manutenção", "Problema técnico", "Outro motivo"] as const;
export const SITUACOES = ["permanece fechada", "está fechada hoje", "ficará fechada"] as const;
export const LIMITES = { motivoOutro: 60, local: 60, previsao: 50 } as const;

export interface AvisoFechada { unidade: string; motivo: (typeof MOTIVOS)[number]; motivoOutro: string; local: string; situacao: (typeof SITUACOES)[number]; previsao: string; convidarOutras: boolean }
export const AVISO_VAZIO: Omit<AvisoFechada, "unidade"> = { motivo: "Falta de energia elétrica", motivoOutro: "", local: "", situacao: "permanece fechada", previsao: "", convidarOutras: true };

const limpar = (t: string, max: number) => t.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
export const motivoDoAviso = (a: Pick<AvisoFechada, "motivo" | "motivoOutro">) => (a.motivo === "Outro motivo" ? limpar(a.motivoOutro, LIMITES.motivoOutro) : a.motivo);
/** Falta algo obrigatório? Devolve o aviso para a pessoa (ou null se pode gerar). */
export function faltaPreencher(a: AvisoFechada): string | null {
  if (!a.unidade) return "Escolha a unidade";
  if (!motivoDoAviso(a)) return "Escreva o motivo";
  return null;
}

/** Pedaço de texto; `forte` sai em negrito. */
export interface Trecho { t: string; forte?: boolean }
const PEDIDO_DESCULPAS = "Pedimos desculpas pelo transtorno e agradecemos a compreensão!";
const CONVITE = "Alunos e personal trainers externos dessa unidade são muito bem-vindos para continuar suas atividades nas demais unidades da nossa rede.";

/** Os textos do aviso, na ordem em que aparecem: o comunicado (com destaques), o convite às outras unidades (opcional) e o pedido de desculpas. */
export function textosDoAviso(a: AvisoFechada): { comunicado: Trecho[]; convite: string | null; desculpas: string } {
  const motivo = motivoDoAviso(a);
  const m = motivo ? motivo.charAt(0).toLowerCase() + motivo.slice(1) : "";
  const local = limpar(a.local, LIMITES.local);
  const previsao = limpar(a.previsao, LIMITES.previsao);
  return {
    comunicado: [
      { t: `Informamos que devido a ${m}${local ? ` ${local}` : ""}, a unidade ` },
      { t: a.unidade, forte: true },
      { t: " " },
      { t: `${a.situacao} ${previsao ? `com previsão de retorno ${previsao}` : "sem previsão de retorno"}.`, forte: true },
    ],
    convite: a.convidarOutras ? CONVITE : null,
    desculpas: PEDIDO_DESCULPAS,
  };
}

export type Medir = (texto: string) => number;

/** Quebra o texto em linhas que cabem em `largura`. Palavra maior que a linha é cortada no meio. */
export function quebrarLinhas(medir: Medir, texto: string, largura: number): string[] {
  const linhas: string[] = [];
  let atual = "";
  for (const palavra of texto.split(" ").filter(Boolean)) {
    let p = palavra;
    while (medir(p) > largura && p.length > 1) { // palavra sozinha maior que a linha
      let n = p.length - 1;
      while (n > 1 && medir(p.slice(0, n)) > largura) n -= 1;
      if (atual) { linhas.push(atual); atual = ""; }
      linhas.push(p.slice(0, n)); p = p.slice(n);
    }
    const tenta = atual ? `${atual} ${p}` : p;
    if (medir(tenta) <= largura) atual = tenta; else { if (atual) linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/** Palavra de um texto com destaque; `colar` = vem grudada na anterior (sem espaço), como a vírgula depois de um trecho em negrito. */
export interface Palavra { t: string; forte: boolean; colar?: boolean }

/** Quebra trechos (com negrito) em linhas: cada linha é a lista de palavras com o estilo de cada uma. */
export function quebrarTrechos(medir: (palavra: string, forte: boolean) => number, espaco: (forte: boolean) => number, trechos: Trecho[], largura: number): Palavra[][] {
  const palavras: Palavra[] = [];
  let anteriorTerminaEmEspaco = true;
  for (const tr of trechos) {
    const partes = tr.t.split(/\s+/);
    const comecaEspaco = /^\s/.test(tr.t);
    partes.forEach((t, i) => {
      if (!t) return;
      const primeiraDoTrecho = palavras.length === 0 || partes.slice(0, i).every((x) => !x);
      palavras.push({ t, forte: tr.forte === true, colar: primeiraDoTrecho && palavras.length > 0 && !anteriorTerminaEmEspaco && !comecaEspaco });
    });
    anteriorTerminaEmEspaco = /\s$/.test(tr.t);
  }
  const linhas: Palavra[][] = [];
  let atual: Palavra[] = [];
  let w = 0;
  for (const p of palavras) {
    const pw = medir(p.t, p.forte);
    const acrescimo = atual.length ? (p.colar ? 0 : espaco(p.forte)) + pw : pw;
    if (atual.length && w + acrescimo > largura && !p.colar) { linhas.push(atual); atual = [p]; w = pw; } else { atual.push(p); w += acrescimo; }
  }
  if (atual.length) linhas.push(atual);
  return linhas;
}

/** Maior tamanho de letra (entre `max` e `min`) em que o texto cabe em `maxLinhas` linhas; se nem no mínimo cabe, corta com reticências. */
export function ajustarTexto(medirCom: (tamanho: number) => Medir, texto: string, largura: number, maxLinhas: number, max: number, min: number): { tamanho: number; linhas: string[] } {
  for (let t = max; t >= min; t -= 2) {
    const linhas = quebrarLinhas(medirCom(t), texto, largura);
    if (linhas.length <= maxLinhas) return { tamanho: t, linhas };
  }
  const medir = medirCom(min);
  const linhas = quebrarLinhas(medir, texto, largura).slice(0, maxLinhas);
  let ultima = linhas[linhas.length - 1] ?? "";
  while (ultima.length > 1 && medir(`${ultima}…`) > largura) ultima = ultima.slice(0, -1);
  linhas[linhas.length - 1] = `${ultima}…`;
  return { tamanho: min, linhas };
}

export const FONTES = { titulo: "Unbounded", corpo: "Outfit", destaque: "Syne", condensada: "Anton", cardapio: "Poppins" } as const;
export async function carregarFontes() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.all([`900 100px ${FONTES.titulo}`, `300 40px ${FONTES.corpo}`, `600 40px ${FONTES.corpo}`, `800 40px ${FONTES.destaque}`, `400 100px ${FONTES.condensada}`, `700 40px ${FONTES.corpo}`, `500 22px ${FONTES.cardapio}`, `800 40px ${FONTES.cardapio}`].map((f) => document.fonts.load(f).catch(() => [])));
}

export const VERMELHO = "#C4141A";
const VERMELHO_ESCURO = "#8E0C11";
const CARTAO = { x: 110, y: 245, w: 860, h: 1435, r: 72 };

export type Ctx = CanvasRenderingContext2D;
export const letras = (ctx: Ctx, px: number) => { (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px}px`; };
export const fonte = (ctx: Ctx, peso: number, tamanho: number, familia: string) => { ctx.font = `${peso} ${tamanho}px "${familia}", sans-serif`; };

/** Números "aleatórios" sempre iguais: a mesma arte sai igual toda vez. */
export function sorteio(semente: number) { let a = semente; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Granulado fino sobre a área (efeito de papel/pôster). */
export function granulado(ctx: Ctx, x: number, y: number, w: number, h: number, forca: number, semente: number) {
  const rnd = sorteio(semente);
  const n = Math.round((w * h) / 90);
  for (let i = 0; i < n; i += 1) {
    const claro = rnd() > 0.5;
    ctx.fillStyle = claro ? `rgba(255,255,255,${forca * rnd()})` : `rgba(0,0,0,${forca * 1.6 * rnd()})`;
    ctx.fillRect(x + rnd() * w, y + rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.6);
  }
}

/** Dobras do papel amassado: riscos finos, claros e escuros. */
export function dobras(ctx: Ctx, x: number, y: number, w: number, h: number, semente: number) {
  const rnd = sorteio(semente);
  ctx.lineCap = "round";
  for (let i = 0; i < 34; i += 1) {
    let px = x + rnd() * w, py = y + rnd() * h;
    const ang = rnd() * Math.PI, passo = 40 + rnd() * 90, n = 3 + Math.floor(rnd() * 5);
    ctx.beginPath(); ctx.moveTo(px, py);
    let a = ang;
    for (let k = 0; k < n; k += 1) { a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * passo; py += Math.sin(a) * passo; ctx.lineTo(px, py); }
    ctx.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${0.04 + rnd() * 0.07})` : `rgba(0,0,0,${0.08 + rnd() * 0.12})`;
    ctx.lineWidth = 1 + rnd() * 2.4; ctx.stroke();
  }
}

export interface Imagens { logo: CanvasImageSource | null; logoTam?: { w: number; h: number }; globo?: CanvasImageSource | null; /** O mascote Joe (gorila), para o crachá da vaga. */ joe?: CanvasImageSource | null; joeTam?: { w: number; h: number }; /** Megafone 3D (recorte do modelo de vaga). */ megafone?: CanvasImageSource | null; megafoneTam?: { w: number; h: number }; /** Fundo da grade de aulas (foto escura de academia com vermelho). */ fundoGrade?: CanvasImageSource | null; /** Fundo do cardápio de planos, já com o título. */ fundoCardapio?: CanvasImageSource | null }

/** Desenha o aviso "Unidade fechada" no canvas (1080x1920). `logo` é a logo horizontal branca da unidade (ou null: usa só o nome). */
/** Fundo dos avisos: preto com granulado, o globo bem escuro em vermelho. */
export function fundoAviso(ctx: Ctx, img: Imagens, W: number, H: number) {
  const k = W / LARGURA;
  ctx.save(); ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#0A0A0A"; ctx.fillRect(0, 0, W, H);
  if (img.globo) {
    const g = document.createElement("canvas"); g.width = 900; g.height = 900;
    const gc = g.getContext("2d");
    if (gc) {
      gc.drawImage(img.globo, 0, 0, 900, 900); gc.globalCompositeOperation = "source-in"; gc.fillStyle = "#B3141A"; gc.fillRect(0, 0, 900, 900);
      ctx.globalAlpha = 0.28; ctx.drawImage(g, -170 * k, -120 * k, 900 * k, 900 * k); ctx.globalAlpha = 1;
    }
  }
  ctx.textAlign = "center";
  granulado(ctx, 0, 0, W, H, 0.10, 11);
  ctx.restore();
}

export function desenharUnidadeFechada(ctx: Ctx, a: AvisoFechada, img: Imagens) {
  const { x: cx, y: cy, w: cw, h: ch, r } = CARTAO;
  ctx.save();
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);

  fundoAviso(ctx, img, LARGURA, ALTURA);

  // cartão vermelho
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 18;
  const grad = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch); grad.addColorStop(0, "#B8131A"); grad.addColorStop(0.55, "#C6161C"); grad.addColorStop(1, VERMELHO_ESCURO);
  ctx.fillStyle = grad; ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.fill(); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.clip();
  dobras(ctx, cx, cy, cw, ch, 5); granulado(ctx, cx, cy, cw, ch, 0.14, 23); ctx.restore();

  // etiqueta branca com "AVISO"
  const px = cx + 38, py = cy + 26, pw = cw - 76, ph = 172;
  ctx.fillStyle = "#EDEDED"; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, ph / 2); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.roundRect(px, py, pw, ph, ph / 2); ctx.clip(); dobras(ctx, px, py, pw, ph, 9); granulado(ctx, px, py, pw, ph, 0.10, 31); ctx.restore();
  fonte(ctx, 900, 150, FONTES.titulo); letras(ctx, -4); ctx.fillStyle = "#C4141A"; ctx.fillText("AVISO", LARGURA / 2, py + ph / 2 + 52); letras(ctx, 0);

  // texto: começa grande e diminui até caber entre a etiqueta e a logo
  const t = textosDoAviso(a);
  const larguraTexto = cw - 170;
  const topo = py + ph + 50;
  const limite = cy + ch - 60 - 190 - 30; // acima da logo
  const peso = (forte: boolean) => (forte ? 600 : 400);
  const medirRico = (tam: number) => (p: string, forte: boolean) => { fonte(ctx, peso(forte), tam, FONTES.corpo); return ctx.measureText(p).width; };
  const espacoRico = (tam: number) => (forte: boolean) => { fonte(ctx, peso(forte), tam, FONTES.corpo); return ctx.measureText(" ").width; };
  const simples = (texto: string, tam: number, w: number, familia: string) => quebrarLinhas((p) => { fonte(ctx, w, tam, familia); return ctx.measureText(p).width; }, texto, larguraTexto);
  let tam = 58;
  const plano = (tm: number) => {
    const com = quebrarTrechos(medirRico(tm), espacoRico(tm), t.comunicado, larguraTexto);
    const tc = Math.round(tm * 0.92), td = Math.round(tm * 0.96);
    const conv = t.convite ? simples(t.convite, tc, 400, FONTES.corpo) : [];
    const desc = simples(t.desculpas, td, 800, FONTES.destaque);
    const fim = topo + com.length * tm * 1.28 + (conv.length ? 50 + conv.length * tc * 1.28 : 0) + 56 + desc.length * td * 1.3;
    return { com, conv, desc, tc, td, fim };
  };
  let p = plano(tam);
  while (p.fim > limite && tam > 32) { tam -= 2; p = plano(tam); }
  let y = topo;
  ctx.textAlign = "left";
  for (const l of p.com) {
    y += tam * 1.28;
    const med = medirRico(tam), esp = espacoRico(tam);
    const total = l.reduce((sum, w, i) => sum + med(w.t, w.forte) + (i && !w.colar ? esp(w.forte) : 0), 0);
    let x = LARGURA / 2 - total / 2;
    l.forEach((w, i) => { if (i && !w.colar) x += esp(w.forte); fonte(ctx, peso(w.forte), tam, FONTES.corpo); ctx.fillStyle = w.forte ? "#FFFFFF" : "#F6E3E1"; ctx.fillText(w.t, x, y); x += med(w.t, w.forte); });
  }
  ctx.textAlign = "center";
  if (p.conv.length) { y += 50; fonte(ctx, 400, p.tc, FONTES.corpo); ctx.fillStyle = "#EBC9C6"; for (const l of p.conv) { y += p.tc * 1.28; ctx.fillText(l, LARGURA / 2, y); } }
  y += 56; fonte(ctx, 800, p.td, FONTES.destaque); ctx.fillStyle = "#E4E0DF";
  for (const l of p.desc) { y += p.td * 1.3; ctx.fillText(l, LARGURA / 2, y); }

  // logo da unidade no pé do cartão
  const baseLogo = cy + ch - 60;
  if (img.logo && img.logoTam) {
    const esc = Math.min(620 / img.logoTam.w, 190 / img.logoTam.h);
    const w = img.logoTam.w * esc, h = img.logoTam.h * esc;
    ctx.drawImage(img.logo, (LARGURA - w) / 2, baseLogo - h, w, h);
  } else textoNoPe(ctx, nomeNoPe(a.unidade), LARGURA / 2, baseLogo - 30, LARGURA - 240);
  ctx.restore();
}

/** Texto do pé da arte quando não há logo. A unidade ainda não escolhida chega como "Unidade": nesse caso fica só a marca. */
export const nomeNoPe = (unidade: string) => (unidade && unidade !== "Unidade" ? `WORLD GYM ${unidade.toUpperCase()}` : "WORLD GYM");
/** Escreve o texto centrado em `x`, diminuindo a letra até caber em `maxW`. */
export function textoNoPe(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, maxW: number, tam = 56) {
  let t = tam; fonte(ctx, 800, t, FONTES.destaque);
  while (t > 20 && ctx.measureText(texto).width > maxW) { t -= 2; fonte(ctx, 800, t, FONTES.destaque); }
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(texto, x, y);
}

export const nomeDoArquivo = (a: Pick<AvisoFechada, "unidade">) => `aviso-unidade-fechada-${a.unidade.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-story.png`;

/** Página do PDF em milímetros: folha A4 (em pé ou deitada) quando a arte tem essa proporção; senão (Story), 108 mm de largura na proporção da arte. */
export function paginaDoPdf(w: number, h: number): { w: number; h: number } {
  const lado = Math.max(w, h) / Math.min(w, h);
  if (Math.abs(lado - 297 / 210) < 0.01) return w > h ? { w: 297, h: 210 } : { w: 210, h: 297 };
  return { w: 108, h: (108 * h) / w };
}
export const nomeEmPdf = (png: string) => png.replace(/\.png$/i, ".pdf");
/** A arte inteira numa página só, sem margem. O jsPDF só é baixado quando alguém pede o PDF. */
export async function arteEmPdf(tela: HTMLCanvasElement): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const p = paginaDoPdf(tela.width, tela.height);
  const doc = new jsPDF({ unit: "mm", format: [p.w, p.h], orientation: p.w > p.h ? "landscape" : "portrait", compress: true });
  doc.addImage(tela.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, p.w, p.h);
  return doc.output("blob");
}
