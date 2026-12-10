// Modelos de arte do módulo "Artes e avisos" (Marketing). Cada modelo diz quais campos o gestor preenche e como desenhar (Story 1080x1920).
// Mesmo visual da marca nos quatro: fundo preto/vinho com granulado, títulos condensados em branco e vermelho, etiquetas vermelhas, logo da unidade no pé.
import { ALTURA, LARGURA, FONTES, fundoAviso, MARGEM_ALTA, MARGEM_BAIXA, VERMELHO, ajustarTexto, desenharUnidadeFechada, dobras, faltaPreencher as faltaFechada, fonte, granulado, letras, nomeDoArquivo, quebrarLinhas, quebrarTrechos, AVISO_VAZIO, MOTIVOS, SITUACOES, LIMITES as LIMITES_FECHADA, type AvisoFechada, type Ctx, type Imagens, type Trecho } from "./artes";

export type Valores = Record<string, string | boolean>;
export interface CampoDef { id: string; rotulo: string; tipo: "unidade" | "texto" | "area" | "select" | "check" | "grade"; max?: number; opcoes?: readonly string[]; dica?: string; mostrarSe?: (v: Valores) => boolean; /** Só aparece para quem vê a rede toda (dono e Master). */ soRede?: boolean }
export interface ModeloDef {
  id: string; titulo: string; descricao: string; campos: CampoDef[]; inicial: Valores;
  falta: (v: Valores) => string | null; desenhar: (ctx: Ctx, v: Valores, img: Imagens) => void; arquivo: (v: Valores, formato?: string) => string;
  /** Tamanhos em que a arte pode ser baixada; sem isso, Story 1080 × 1920. O primeiro é o inicial. */
  formatos?: readonly { id: string; rotulo: string; w: number; h: number }[];
}

const txt = (v: Valores, id: string, max = 200) => String(v[id] ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, max);

/** "No dia *13/12* não abrimos" -> trechos, com o que está entre asteriscos em negrito. */
export function trechosDeTexto(texto: string): Trecho[] {
  return texto.split("*").map((t, i) => ({ t, forte: i % 2 === 1 })).filter((x) => x.t.length > 0);
}
/** Parágrafos (separados por linha em branco ou Enter), cada um com seus trechos. No máximo 5. */
export function paragrafosDe(texto: string): Trecho[][] {
  return texto.split(/\n+/).map((p) => p.replace(/[ \t]+/g, " ").trim()).filter(Boolean).slice(0, 5).map(trechosDeTexto);
}

// ---------- peças comuns ----------
function fundo(ctx: Ctx, tipo: "preto" | "vinho", brilho: "esq" | "dir" | "nenhum" = "nenhum") {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.fillStyle = tipo === "vinho" ? "#0E0405" : "#0A0A0A"; ctx.fillRect(0, 0, W, H);
  if (tipo === "vinho") {
    const g = ctx.createRadialGradient(W / 2, 760, 80, W / 2, 860, 1250);
    g.addColorStop(0, "#5A1014"); g.addColorStop(0.55, "#2A080A"); g.addColorStop(1, "#0C0304");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (brilho !== "nenhum") {
    const x = brilho === "esq" ? 0 : W;
    const g = ctx.createRadialGradient(x, 1000, 0, x, 1000, 900);
    g.addColorStop(0, "rgba(196,20,26,0.55)"); g.addColorStop(1, "rgba(196,20,26,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.save(); ctx.globalAlpha = 0.5; dobras(ctx, 0, 0, W, H, 77); ctx.restore();
  granulado(ctx, 0, 0, W, H, 0.10, 11);
}

/** Linha de título numa fonte condensada, no maior tamanho que cabe (entre max e min). Devolve a base da linha seguinte. */
function linhaTitulo(ctx: Ctx, texto: string, cor: string, y: number, o: { x?: number; largura?: number; max: number; min?: number; alinhar?: "center" | "left"; inclinar?: number; folga?: number }) {
  const largura = o.largura ?? 900;
  let tam = o.max;
  const min = o.min ?? 60;
  while (tam > min) { fonte(ctx, 400, tam, FONTES.condensada); if (ctx.measureText(texto).width <= largura) break; tam -= 2; }
  fonte(ctx, 400, tam, FONTES.condensada);
  ctx.fillStyle = cor; ctx.textAlign = o.alinhar ?? "center";
  const x = o.x ?? (o.alinhar === "left" ? 90 : LARGURA / 2);
  const base = y + tam * 0.86;
  if (o.inclinar) { ctx.save(); ctx.translate(x, base); ctx.transform(1, 0, -o.inclinar, 1, 0, 0); ctx.fillText(texto, 0, 0); ctx.restore(); } else ctx.fillText(texto, x, base);
  return y + tam * (o.folga ?? 1.0);
}

function etiqueta(ctx: Ctx, texto: string, x: number, y: number, tam = 40, altura = 80) {
  fonte(ctx, 700, tam, FONTES.corpo); letras(ctx, 3);
  const w = ctx.measureText(texto).width + 90;
  ctx.fillStyle = VERMELHO; ctx.beginPath(); ctx.roundRect(x, y, w, altura, altura / 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(texto, x + 45, y + altura / 2 + tam * 0.35); letras(ctx, 0);
  return w;
}

/** Logo (horizontal, branca) centrada, com a base em `base`; sem logo, o nome da unidade. */
function rodape(ctx: Ctx, img: Imagens, unidade: string, base: number, maxW = 600, maxH = 170) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.textAlign = "center";
  if (img.logo && img.logoTam) {
    const esc = Math.min(maxW / img.logoTam.w, maxH / img.logoTam.h);
    const w = img.logoTam.w * esc, h = img.logoTam.h * esc;
    ctx.drawImage(img.logo, (W - w) / 2, base - h, w, h);
  } else if (!unidade && img.globo) {
    // sem unidade (ex.: escritório): marca da rede, com o globo
    fonte(ctx, 400, 120, FONTES.condensada); const t = "WORLD GYM"; const tw = ctx.measureText(t).width; const g = 124;
    ctx.drawImage(img.globo, W / 2 - (tw + g + 20) / 2, base - g, g, g); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(t, W / 2 - (tw + g + 20) / 2 + g + 20, base - 18); ctx.textAlign = "center";
  } else { fonte(ctx, 800, 56, FONTES.destaque); ctx.fillStyle = "#fff"; ctx.fillText(`WORLD GYM ${unidade.toUpperCase()}`, W / 2, base - 30); }
}

/** Parágrafos centrados: começa em `tamMax` e diminui até caber entre `topo` e `limite`. Devolve o fim do texto. */
function escreverParagrafos(ctx: Ctx, paragrafos: Trecho[][], o: { topo: number; limite: number; largura: number; tamMax: number; tamMin: number; espaco?: number; cx?: number }) {
  const peso = (f: boolean) => (f ? 600 : 400);
  const med = (tam: number) => (p: string, f: boolean) => { fonte(ctx, peso(f), tam, FONTES.corpo); return ctx.measureText(p).width; };
  const esp = (tam: number) => (f: boolean) => { fonte(ctx, peso(f), tam, FONTES.corpo); return ctx.measureText(" ").width; };
  const gap = o.espaco ?? 50;
  const plano = (tam: number) => {
    const blocos = paragrafos.map((p) => quebrarTrechos(med(tam), esp(tam), p, o.largura));
    const fim = o.topo + blocos.reduce((s, b) => s + b.length * tam * 1.3, 0) + gap * Math.max(0, blocos.length - 1);
    return { blocos, fim };
  };
  let tam = o.tamMax, pl = plano(tam);
  while (pl.fim > o.limite && tam > o.tamMin) { tam -= 2; pl = plano(tam); }
  let y = o.topo;
  ctx.textAlign = "left";
  pl.blocos.forEach((bloco, bi) => {
    if (bi) y += gap;
    for (const l of bloco) {
      y += tam * 1.3;
      const m = med(tam), e = esp(tam);
      const total = l.reduce((s, w, i) => s + m(w.t, w.forte) + (i && !w.colar ? e(w.forte) : 0), 0);
      let x = (o.cx ?? LARGURA / 2) - total / 2;
      l.forEach((w, i) => { if (i && !w.colar) x += e(w.forte); fonte(ctx, peso(w.forte), tam, FONTES.corpo); ctx.fillStyle = w.forte ? "#FFFFFF" : "#EFD9D6"; ctx.fillText(w.t, x, y); x += m(w.t, w.forte); });
    }
  });
  ctx.textAlign = "center";
  return y;
}

// ---------- modelo: aviso importante ----------
const LIMITE_TEXTO = 420;
function desenharImportante(ctx: Ctx, v: Valores, img: Imagens) {
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundo(ctx, "vinho");
  // triângulo de alerta (desenhado, sem imagem 3D)
  const cx = LARGURA / 2, cy = 400;
  ctx.save(); ctx.lineJoin = "round"; ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 20;
  const gr = ctx.createLinearGradient(cx - 150, cy - 150, cx + 150, cy + 150); gr.addColorStop(0, "#E4564D"); gr.addColorStop(1, "#A9121A");
  ctx.fillStyle = gr; ctx.strokeStyle = gr; ctx.lineWidth = 60;
  ctx.beginPath(); ctx.moveTo(cx, cy - 135); ctx.lineTo(cx + 150, cy + 105); ctx.lineTo(cx - 150, cy + 105); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.fillStyle = "#F4F1EF"; ctx.beginPath(); ctx.roundRect(cx - 17, cy - 80, 34, 120, 17); ctx.fill(); ctx.beginPath(); ctx.arc(cx, cy + 72, 20, 0, Math.PI * 2); ctx.fill();
  // título
  fonte(ctx, 300, 170, FONTES.corpo); letras(ctx, 2); ctx.fillStyle = "#F4F1EF"; ctx.fillText("AVISO", LARGURA / 2, 740); letras(ctx, 0);
  linhaTitulo(ctx, "IMPORTANTE", "#EDEDED", 760, { largura: 900, max: 220, inclinar: 0.2 });
  // texto
  escreverParagrafos(ctx, paragrafosDe(String(v.texto ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").slice(0, LIMITE_TEXTO)), { topo: 1010, limite: 1520, largura: 860, tamMax: 54, tamMin: 34 });
  rodape(ctx, img, String(v.unidade ?? ""), ALTURA - MARGEM_BAIXA - 20, 560, 160);
  ctx.restore();
}

// ---------- modelo: horário de funcionamento ----------
const LINHAS_HORARIO = 4;
function desenharHorario(ctx: Ctx, v: Valores, img: Imagens) {
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundo(ctx, "preto", "esq");
  let y = MARGEM_ALTA + 40;
  y = linhaTitulo(ctx, "HORÁRIO DE", "#F4F1EF", y, { max: 190, largura: 900, folga: 0.98 });
  y = linhaTitulo(ctx, "FUNCIONAMENTO", VERMELHO, y, { max: 190, largura: 900, folga: 1.0 });
  const linhas = Array.from({ length: LINHAS_HORARIO }, (_, i) => ({ dia: txt(v, `dia${i + 1}`, 40), hora: txt(v, `hora${i + 1}`, 30) })).filter((l) => l.dia || l.hora);
  const caixa = { x: 100, w: LARGURA - 200 };
  const topo = y + 70;
  const alturaLinha = Math.min(255, (ALTURA - MARGEM_BAIXA - (v.mostrarLogo === true ? 230 : 60) - topo - 90) / Math.max(1, linhas.length));
  const alt = linhas.length * alturaLinha + 90;
  ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.roundRect(caixa.x, topo, caixa.w, alt, 70); ctx.fill();
  ctx.strokeStyle = VERMELHO; ctx.lineWidth = 6; ctx.stroke();
  linhas.forEach((l, i) => {
    const base = topo + 45 + i * alturaLinha;
    if (l.dia) linhaTitulo(ctx, l.dia.toUpperCase(), "#F4F1EF", base, { largura: caixa.w - 120, max: 92, min: 50 });
    if (l.hora) { fonte(ctx, 400, 78, FONTES.corpo); const aj = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, l.hora, caixa.w - 120, 1, 78, 40); fonte(ctx, 400, aj.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(aj.linhas[0], LARGURA / 2, base + 92 + 76 + 8); }
  });
  // traços vermelhos no canto de baixo (decoração)
  ctx.save(); ctx.fillStyle = VERMELHO; ctx.globalAlpha = 0.9;
  for (const [dx, dy, w] of [[560, 1790, 520], [700, 1850, 420]]) { ctx.beginPath(); ctx.moveTo(dx, dy + 70); ctx.lineTo(dx + 90, dy); ctx.lineTo(dx + w, dy - 40); ctx.lineTo(dx + w - 60, dy + 30); ctx.closePath(); ctx.fill(); }
  ctx.restore();
  if (v.mostrarLogo === true) rodape(ctx, img, String(v.unidade ?? ""), ALTURA - MARGEM_BAIXA - 10, 480, 140);
  ctx.restore();
}

// ---------- modelo: vaga (processo seletivo) ----------
/** Nome que sai na arte: o digitado em "outro local" (ex.: Escritório) ou a unidade escolhida. */
const localDaVaga = (v: Valores) => txt(v, "outroLocal", 30) || String(v.unidade ?? "");

/** Crachá com cordão, desenhado (sem imagem): faixa vermelha, cartão branco, globo vermelho e etiqueta. */
function cracha(ctx: Ctx, img: Imagens, cx: number, topo: number) {
  ctx.save();
  // cordão
  ctx.fillStyle = "#C4141A"; ctx.beginPath(); ctx.moveTo(cx + 30, 0); ctx.lineTo(cx + 120, 0); ctx.lineTo(cx + 100, topo + 40); ctx.lineTo(cx + 20, topo + 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)"; fonte(ctx, 400, 54, FONTES.condensada); ctx.save(); ctx.translate(cx + 94, 120); ctx.rotate(Math.PI / 2); ctx.textAlign = "left"; ctx.fillText("WORLD GYM", 0, 0); ctx.restore();
  // cartão
  ctx.translate(cx, topo + 120); ctx.rotate(-0.1);
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14;
  ctx.fillStyle = "#EEEAE8"; ctx.beginPath(); ctx.roundRect(-165, 0, 330, 470, 26); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.fillStyle = "#111"; ctx.beginPath(); ctx.roundRect(-30, 24, 60, 14, 7); ctx.fill();
  ctx.fillStyle = "#C4141A"; ctx.beginPath(); ctx.roundRect(-140, 60, 280, 330, 30); ctx.fill();
  if (img.globo) { ctx.globalAlpha = 0.55; ctx.drawImage(img.globo, -125, 90, 250, 250); ctx.globalAlpha = 1; }
  ctx.fillStyle = "#EEEAE8"; ctx.beginPath(); ctx.roundRect(-110, 400, 220, 46, 23); ctx.fill();
  ctx.fillStyle = "#C4141A"; fonte(ctx, 800, 26, FONTES.destaque); ctx.textAlign = "center"; letras(ctx, 2); ctx.fillText("WORLD GYM", 0, 432); letras(ctx, 0);
  ctx.restore();
}

function desenharVaga(ctx: Ctx, v: Valores, img: Imagens) {
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; letras(ctx, 0);
  fundo(ctx, "preto", "esq");
  const g = ctx.createRadialGradient(LARGURA, ALTURA, 0, LARGURA, ALTURA, 900); g.addColorStop(0, "rgba(196,20,26,0.5)"); g.addColorStop(1, "rgba(196,20,26,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, LARGURA, ALTURA);
  cracha(ctx, img, 855, 560);
  const COL = 640; // o texto fica na coluna da esquerda; a direita é do crachá
  let y = MARGEM_ALTA + 20;
  y = linhaTitulo(ctx, "FAÇA PARTE", VERMELHO, y, { alinhar: "left", x: 70, largura: COL + 40, max: 200, folga: 0.98 });
  y = linhaTitulo(ctx, "DO NOSSO TIME!", "#F4F1EF", y, { alinhar: "left", x: 70, largura: COL + 40, max: 200, folga: 1.0 });
  y += 40;
  etiqueta(ctx, "UNIDADE", 70, y); y += 80 + 14;
  y = linhaTitulo(ctx, localDaVaga(v).toUpperCase(), VERMELHO, y, { alinhar: "left", x: 70, largura: COL - 60, max: 150, min: 70, folga: 1.1 });
  // barra "VAGA PARA"
  y += 4;
  ctx.fillStyle = VERMELHO; ctx.beginPath(); ctx.roundRect(40, y, 690, 170, 85); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(105, y + 85, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = VERMELHO; ctx.lineWidth = 11; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(93, y + 63); ctx.lineTo(120, y + 85); ctx.lineTo(93, y + 107); ctx.stroke();
  ctx.textAlign = "center"; fonte(ctx, 700, 38, FONTES.corpo); letras(ctx, 2); ctx.fillStyle = "#fff"; ctx.fillText("VAGA PARA", 430, y + 66); letras(ctx, 0);
  const aj = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, txt(v, "cargo", 40), 540, 1, 82, 40);
  fonte(ctx, 400, aj.tamanho, FONTES.corpo); ctx.fillText(aj.linhas[0], 430, y + 140);
  y += 170 + 46;
  const horario = txt(v, "horario", 30);
  if (horario) {
    fonte(ctx, 700, 38, FONTES.corpo); letras(ctx, 3); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText("HORÁRIO", 70, y + 36); letras(ctx, 0); y += 54;
    ctx.strokeStyle = VERMELHO; ctx.lineWidth = 9; ctx.fillStyle = "#1B1B1D"; ctx.beginPath(); ctx.arc(115, y + 48, 44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(115, y + 48); ctx.lineTo(115, y + 22); ctx.moveTo(115, y + 48); ctx.lineTo(137, y + 60); ctx.stroke();
    const a2 = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, horario, 500, 1, 76, 40);
    fonte(ctx, 400, a2.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(a2.linhas[0], 185, y + 48 + a2.tamanho * 0.34);
  }
  // caixa do currículo
  const cy = 1370;
  ctx.fillStyle = "rgba(14,14,15,0.92)"; ctx.beginPath(); ctx.roundRect(60, cy, 960, 200, 70); ctx.fill();
  ctx.fillStyle = "#F4F1EF"; ctx.beginPath(); ctx.roundRect(88, cy + 32, 136, 136, 34); ctx.fill();
  // ícone de corrente
  ctx.save(); ctx.translate(156, cy + 100); ctx.rotate(-0.7); ctx.strokeStyle = VERMELHO; ctx.lineWidth = 11; ctx.lineCap = "round";
  ctx.beginPath(); ctx.roundRect(-46, -20, 54, 40, 20); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-8, -20, 54, 40, 20); ctx.stroke(); ctx.restore();
  ctx.textAlign = "left"; ctx.fillStyle = VERMELHO;
  { const t = "ENVIE SEU CURRÍCULO:"; let ts = 46; while (ts > 28) { fonte(ctx, 800, ts, FONTES.destaque); letras(ctx, 2); if (ctx.measureText(t).width <= 730) break; ts -= 2; } ctx.fillText(t, 250, cy + 82); letras(ctx, 0); }
  const a3 = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, txt(v, "contato", 60).toUpperCase(), 730, 1, 54, 28);
  fonte(ctx, 400, a3.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.fillText(a3.linhas[0], 250, cy + 150);
  rodape(ctx, img, txt(v, "outroLocal", 30) ? "" : String(v.unidade ?? ""), ALTURA - MARGEM_BAIXA + 20, 520, 150);
  ctx.restore();
}

// ---------- modelo: grade de aulas coletivas ----------
export const DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
export const LINHAS_GRADE = 8;
export interface LinhaGrade { hora: string; aulas: string[] }
export const GRADE_VAZIA = JSON.stringify(Array.from({ length: LINHAS_GRADE }, () => ({ hora: "", aulas: DIAS_SEMANA.map(() => "") })));

/** Lê a grade guardada nos campos (texto JSON). Entrada estragada vira grade vazia; textos são limpos e cortados. */
export function lerGrade(bruto: unknown): LinhaGrade[] {
  let dados: unknown = [];
  try { dados = JSON.parse(String(bruto ?? "[]")); } catch { dados = []; }
  const lista = Array.isArray(dados) ? dados : [];
  return Array.from({ length: LINHAS_GRADE }, (_, i) => {
    const l = (lista[i] ?? {}) as { hora?: unknown; aulas?: unknown };
    const aulas = Array.isArray(l.aulas) ? l.aulas : [];
    return { hora: String(l.hora ?? "").replace(/\s+/g, " ").trim().slice(0, 10), aulas: DIAS_SEMANA.map((_, d) => String(aulas[d] ?? "").replace(/\s+/g, " ").trim().slice(0, 28)) };
  });
}
export const diasDaGrade = (v: Valores) => DIAS_SEMANA.filter((_, i) => i < 5 || (i === 5 && v.sabado === true) || (i === 6 && v.domingo === true));
const linhasUsadas = (v: Valores) => lerGrade(v.grade).filter((l) => l.hora || l.aulas.some(Boolean));

export const FORMATOS_GRADE = [{ id: "a4", rotulo: "Cartaz A4 (1240 × 1754)", w: 1240, h: 1754 }, { id: "story", rotulo: "Story (1080 × 1920)", w: 1080, h: 1920 }] as const;

function desenharGrade(ctx: Ctx, v: Valores, img: Imagens) {
  const W = ctx.canvas.width, H = ctx.canvas.height, story = H / W > 1.5;
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundo(ctx, "preto", "esq");
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.45); g.addColorStop(0, "rgba(160,16,22,0.65)"); g.addColorStop(1, "rgba(160,16,22,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const k = W / 1080;
  let y = (story ? MARGEM_ALTA : 110 * k) + 10;
  // título: "AULAS COLETIVAS" (largo) e a unidade bem grande
  let tam = 84 * k; fonte(ctx, 900, tam, FONTES.titulo);
  while (ctx.measureText("AULAS COLETIVAS").width > W - 160 * k && tam > 30) { tam -= 2; fonte(ctx, 900, tam, FONTES.titulo); }
  ctx.fillStyle = "#F4F1EF"; ctx.fillText("AULAS COLETIVAS", W / 2, y + tam * 0.8); y += tam * 1.05;
  y = linhaTitulo(ctx, String(v.unidade ?? "").toUpperCase(), "#F4F1EF", y + 6 * k, { largura: W - 240 * k, max: 230 * k, min: 90 * k, folga: 1.05 });
  // tabela
  const dias = diasDaGrade(v), linhas = linhasUsadas(v);
  const nota = txt(v, "observacao", 70);
  const x0 = 40 * k, largTab = W - 80 * k, colHora = 140 * k, colDia = (largTab - colHora) / dias.length;
  const topo = y + 40 * k;
  const fundoRodape = (story ? MARGEM_BAIXA : 90 * k) + 190 * k + (nota ? 70 * k : 0);
  const alturaLinha = Math.min(130 * k, (H - fundoRodape - topo) / (linhas.length + 0.7));
  const altCab = alturaLinha * 0.7;
  const gradV = (x: number, yy: number, w: number, h: number) => { const gg = ctx.createLinearGradient(x, yy, x + w, yy); gg.addColorStop(0, "#8E0C11"); gg.addColorStop(1, "#D0161C"); return gg; };
  const celula = (x: number, yy: number, w: number, h: number, texto: string, cor: string, fundoCel: string | CanvasGradient, peso: number, max: number) => {
    ctx.fillStyle = fundoCel; ctx.fillRect(x + 1.5, yy + 1.5, w - 3, h - 3);
    if (!texto) return;
    // maior letra em que nenhuma palavra se parte no meio e o texto cabe em até 3 linhas
    const larg = w - 14 * k, minimo = Math.max(8, 9 * k);
    const mede = (s: number) => (p: string) => { fonte(ctx, peso, s, FONTES.corpo); (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(s * 0.06).toFixed(1)}px`; return ctx.measureText(p).width; };
    let aj = { tamanho: minimo, linhas: quebrarLinhas(mede(minimo), texto.toUpperCase(), larg) };
    for (let t = max; t >= minimo; t -= 1) {
      const m = mede(t); const ls = quebrarLinhas(m, texto.toUpperCase(), larg);
      if (ls.length <= 3 && ls.join(" ") === texto.toUpperCase()) { aj = { tamanho: t, linhas: ls }; break; } // se juntar as linhas não der o texto original, uma palavra foi partida
    }
    fonte(ctx, peso, aj.tamanho, FONTES.corpo); (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(aj.tamanho * 0.06).toFixed(1)}px`; ctx.fillStyle = cor; ctx.textAlign = "center";
    const alt = aj.linhas.length * aj.tamanho * 1.22; let ty = yy + h / 2 - alt / 2 + aj.tamanho * 0.95;
    for (const l of aj.linhas) { ctx.fillText(l, x + w / 2 + aj.tamanho * 0.06, ty); ty += aj.tamanho * 1.22; }
    (ctx as unknown as { letterSpacing: string }).letterSpacing = "0px";
  };
  ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fillRect(x0 - 2, topo - 2, largTab + 4, altCab + 4);
  celula(x0, topo, colHora, altCab, "Horário", "#fff", gradV(x0, topo, colHora, altCab), 700, 30 * k);
  dias.forEach((d, i) => celula(x0 + colHora + i * colDia, topo, colDia, altCab, d, "#fff", gradV(x0 + colHora + i * colDia, topo, colDia, altCab), 700, 26 * k));
  let yy = topo + altCab + 10 * k;
  linhas.forEach((l, r) => {
    celula(x0, yy, colHora, alturaLinha, l.hora, "#fff", gradV(x0, yy, colHora, alturaLinha), 600, 30 * k);
    const preto = r % 2 === 0;
    dias.forEach((_, i) => celula(x0 + colHora + i * colDia, yy, colDia, alturaLinha, l.aulas[i], preto ? "#fff" : "#000", preto ? "#050505" : "#F4F4F4", 600, 28 * k));
    yy += alturaLinha;
  });
  if (nota) { ctx.textAlign = "left"; fonte(ctx, 600, 32 * k, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.fillText(nota, x0 + 6 * k, yy + 56 * k); ctx.textAlign = "center"; }
  rodape(ctx, img, String(v.unidade ?? ""), H - (story ? MARGEM_BAIXA : 90 * k) + 10 * k, 560 * k, 170 * k);
  ctx.restore();
}

// ---------- modelo: aviso em cartão (texto livre; A4 ou Story) ----------
export const ESTILOS_AVISO = ["Aviso (cartão vermelho)", "Atenção (ícone de alerta)"] as const;
export const FORMATOS_AVISO = [{ id: "a4", rotulo: "Cartaz A4 (1240 × 1754)", w: 1240, h: 1754 }, { id: "story", rotulo: "Story (1080 × 1920)", w: 1080, h: 1920 }] as const;

function desenharAviso(ctx: Ctx, v: Valores, img: Imagens) {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = W / LARGURA, story = H / W > 1.5;
  const atencao = v.estilo === ESTILOS_AVISO[1];
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundoAviso(ctx, img, W, H);
  const texto = paragrafosDe(String(v.texto ?? "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").slice(0, LIMITE_TEXTO));
  const logo = (base: number) => rodape(ctx, img, String(v.unidade ?? ""), base, 620 * k, 190 * k);
  if (!atencao) {
    const cx = 110 * k * (W > 1100 && !story ? 1.25 : 1), cw = W - 2 * cx;
    const cy = (story ? 245 : 170) * k, ch = H - cy - (story ? 240 : 150) * k, r = 72 * k;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 50 * k; ctx.shadowOffsetY = 18 * k;
    const g = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch); g.addColorStop(0, "#B8131A"); g.addColorStop(0.55, "#C6161C"); g.addColorStop(1, "#8E0C11");
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.fill(); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); ctx.clip(); dobras(ctx, cx, cy, cw, ch, 5); granulado(ctx, cx, cy, cw, ch, 0.14, 23); ctx.restore();
    const px = cx + 38 * k, py = cy + 26 * k, pw = cw - 76 * k, ph = 172 * k;
    ctx.fillStyle = "#EDEDED"; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, ph / 2); ctx.fill();
    fonte(ctx, 900, 150 * k, FONTES.titulo); letras(ctx, -4 * k); ctx.fillStyle = VERMELHO; ctx.fillText("AVISO", W / 2, py + ph / 2 + 52 * k); letras(ctx, 0);
    escreverParagrafos(ctx, texto, { topo: py + ph + 60 * k, limite: cy + ch - 60 * k - 190 * k - 40 * k, largura: cw - 170 * k, tamMax: 62 * k, tamMin: 30 * k, espaco: 50 * k, cx: W / 2 });
    logo(cy + ch - 60 * k);
  } else {
    const m = 60 * k, fx = m, fy = m, fw = W - 2 * m, fh = H - 2 * m, fr = 70 * k;
    ctx.save(); ctx.strokeStyle = "rgba(196,20,26,0.7)"; ctx.lineWidth = 3 * k; ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, fr); ctx.stroke(); ctx.restore();
    // rodapé vermelho com a logo, dentro da moldura
    const alt = 290 * k;
    ctx.save(); ctx.beginPath(); ctx.roundRect(fx, fy, fw, fh, fr); ctx.clip();
    const gb = ctx.createLinearGradient(0, fy + fh - alt, 0, fy + fh); gb.addColorStop(0, "#D0463C"); gb.addColorStop(1, "#BF2E27");
    ctx.fillStyle = gb; ctx.fillRect(fx, fy + fh - alt, fw, alt); ctx.restore();
    // moeda de alerta
    const cx0 = W / 2, rr = 150 * k, cy0 = fy + 40 * k + rr;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 40 * k; ctx.shadowOffsetY = 16 * k;
    const gm = ctx.createRadialGradient(cx0 - rr * 0.3, cy0 - rr * 0.4, rr * 0.1, cx0, cy0, rr); gm.addColorStop(0, "#F0705F"); gm.addColorStop(1, "#C23227");
    ctx.fillStyle = gm; ctx.beginPath(); ctx.arc(cx0, cy0, rr, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.25)"; ctx.lineWidth = 6 * k; ctx.beginPath(); ctx.arc(cx0, cy0, rr * 0.82, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(cx0 - 20 * k, cy0 - rr * 0.55, 40 * k, rr * 0.72, 20 * k); ctx.fill(); ctx.beginPath(); ctx.arc(cx0, cy0 + rr * 0.42, 22 * k, 0, Math.PI * 2); ctx.fill();
    // etiqueta "ATENÇÃO!"
    const ey = cy0 + rr - 30 * k, ew = 560 * k, eh = 130 * k;
    ctx.fillStyle = "#D43A30"; ctx.beginPath(); ctx.roundRect(cx0 - ew / 2, ey, ew, eh, 26 * k); ctx.fill();
    fonte(ctx, 900, 78 * k, FONTES.titulo); letras(ctx, -2 * k); ctx.fillStyle = "#fff"; ctx.fillText("ATENÇÃO!", cx0, ey + eh / 2 + 28 * k); letras(ctx, 0);
    escreverParagrafos(ctx, texto, { topo: ey + eh + 30 * k, limite: fy + fh - alt - 30 * k, largura: fw - 170 * k, tamMax: 58 * k, tamMin: 30 * k, espaco: 46 * k, cx: W / 2 });
    logo(fy + fh - (alt - 190 * k) / 2 - 8 * k);
  }
  ctx.restore();
}

// ---------- registro ----------
const campoUnidade: CampoDef = { id: "unidade", rotulo: "Unidade", tipo: "unidade" };
const nomeArq = (prefixo: string) => (v: Valores) => nomeDoArquivo({ unidade: String(v.unidade ?? "") }).replace("aviso-unidade-fechada", prefixo);

export const MODELOS: ModeloDef[] = [
  {
    id: "fechada", titulo: "Unidade fechada", descricao: "Aviso de fechamento (falta de energia, manutenção…), com convite para treinar em outras unidades.",
    campos: [
      campoUnidade,
      { id: "motivo", rotulo: "Motivo", tipo: "select", opcoes: MOTIVOS },
      { id: "motivoOutro", rotulo: "Escreva o motivo", tipo: "texto", max: LIMITES_FECHADA.motivoOutro, mostrarSe: (v) => v.motivo === "Outro motivo" },
      { id: "local", rotulo: "Onde (opcional)", tipo: "texto", max: LIMITES_FECHADA.local, dica: "Ex.: na quadra 511 Norte" },
      { id: "situacao", rotulo: "Situação", tipo: "select", opcoes: SITUACOES },
      { id: "previsao", rotulo: "Previsão de retorno (deixe vazio se não houver)", tipo: "texto", max: LIMITES_FECHADA.previsao, dica: "Ex.: amanhã, 11/12, às 6h" },
      { id: "convidarOutras", rotulo: "Convidar os alunos a treinar nas outras unidades", tipo: "check" },
    ],
    inicial: { unidade: "", ...AVISO_VAZIO },
    falta: (v) => faltaFechada(v as unknown as AvisoFechada),
    desenhar: (ctx, v, img) => desenharUnidadeFechada(ctx, { ...(v as unknown as AvisoFechada), unidade: String(v.unidade || "Unidade") }, img),
    arquivo: (v) => nomeDoArquivo({ unidade: String(v.unidade ?? "") }),
  },
  {
    id: "aviso", titulo: "Aviso em cartão", descricao: "Comunicado de texto livre: energia de volta, obras, regras da academia. Sai em A4 ou Story.",
    campos: [
      campoUnidade,
      { id: "estilo", rotulo: "Estilo", tipo: "select", opcoes: ESTILOS_AVISO },
      { id: "texto", rotulo: `Texto do aviso (até ${LIMITE_TEXTO} letras)`, tipo: "area", max: LIMITE_TEXTO, dica: "Escreva o aviso. Use *asteriscos* para pôr em negrito e Enter para separar os parágrafos." },
    ],
    inicial: { unidade: "", estilo: ESTILOS_AVISO[0], texto: "" },
    falta: (v) => (!v.unidade ? "Escolha a unidade." : !txt(v, "texto", LIMITE_TEXTO) ? "Escreva o texto do aviso." : null),
    desenhar: desenharAviso,
    arquivo: (v, formato) => nomeArq("aviso")(v).replace("-story.png", `-${formato ?? "a4"}.png`),
    formatos: FORMATOS_AVISO,
  },
  {
    id: "importante", titulo: "Aviso importante", descricao: "Texto livre para confraternização, treinamento, manutenção ou qualquer comunicado.",
    campos: [
      campoUnidade,
      { id: "texto", rotulo: `Texto do aviso (até ${LIMITE_TEXTO} letras)`, tipo: "area", max: LIMITE_TEXTO, dica: "Escreva o aviso. Use *asteriscos* para pôr em negrito e Enter para separar os parágrafos." },
    ],
    inicial: { unidade: "", texto: "" },
    falta: (v) => (!v.unidade ? "Escolha a unidade." : !txt(v, "texto", LIMITE_TEXTO) ? "Escreva o texto do aviso." : null),
    desenhar: desenharImportante, arquivo: nomeArq("aviso-importante"),
  },
  {
    id: "horario", titulo: "Horário de funcionamento", descricao: "Até quatro faixas de dias e horários.",
    campos: [
      campoUnidade,
      ...Array.from({ length: LINHAS_HORARIO }).flatMap((_, i): CampoDef[] => [
        { id: `dia${i + 1}`, rotulo: `Dias (faixa ${i + 1}${i ? ", opcional" : ""})`, tipo: "texto", max: 40, dica: i === 0 ? "Ex.: Segunda a sexta" : i === 1 ? "Ex.: Sábado e feriados" : "" },
        { id: `hora${i + 1}`, rotulo: `Horário (faixa ${i + 1})`, tipo: "texto", max: 30, dica: i === 0 ? "Ex.: 05h às 00h" : "" },
      ]),
      { id: "mostrarLogo", rotulo: "Mostrar a logo da unidade no pé", tipo: "check" },
    ],
    inicial: { unidade: "", dia1: "", hora1: "", dia2: "", hora2: "", dia3: "", hora3: "", dia4: "", hora4: "", mostrarLogo: true },
    falta: (v) => (!v.unidade ? "Escolha a unidade." : !(txt(v, "dia1", 40) && txt(v, "hora1", 30)) ? "Preencha ao menos a primeira faixa (dias e horário)." : null),
    desenhar: desenharHorario, arquivo: nomeArq("horario-de-funcionamento"),
  },
  {
    id: "vaga", titulo: "Vaga (processo seletivo)", descricao: "Chamada para uma vaga, com cargo, horário e como enviar o currículo.",
    campos: [
      campoUnidade,
      { id: "outroLocal", rotulo: "Local (opcional)", tipo: "select", opcoes: ["", "Escritório"], soRede: true },
      { id: "cargo", rotulo: "Vaga para", tipo: "texto", max: 40, dica: "Ex.: Professor" },
      { id: "horario", rotulo: "Horário (opcional)", tipo: "texto", max: 30, dica: "Ex.: 18:00 às 22:00" },
      { id: "contato", rotulo: "Como enviar o currículo", tipo: "texto", max: 60, dica: "E-mail ou WhatsApp" },
    ],
    inicial: { unidade: "", outroLocal: "", cargo: "", horario: "", contato: "" },
    falta: (v) => (!localDaVaga(v) ? "Escolha a unidade ou o local." : !txt(v, "cargo", 40) ? "Diga para qual vaga." : !txt(v, "contato", 60) ? "Diga como enviar o currículo." : null),
    desenhar: desenharVaga, arquivo: (v) => nomeArq("vaga")({ ...v, unidade: localDaVaga(v) }),
  },
  {
    id: "grade", titulo: "Grade de aulas", descricao: "Tabela semanal das aulas coletivas, com horários nas linhas e dias nas colunas.",
    campos: [
      campoUnidade,
      { id: "sabado", rotulo: "Incluir sábado", tipo: "check" },
      { id: "domingo", rotulo: "Incluir domingo", tipo: "check" },
      { id: "grade", rotulo: "Grade (um horário por linha; deixe vazio onde não há aula)", tipo: "grade" },
      { id: "observacao", rotulo: "Observação (opcional)", tipo: "texto", max: 70, dica: "Ex.: *Será necessário marcação" },
    ],
    inicial: { unidade: "", sabado: false, domingo: false, grade: GRADE_VAZIA, observacao: "" },
    falta: (v) => (!v.unidade ? "Escolha a unidade." : linhasUsadas(v).length === 0 ? "Preencha ao menos um horário da grade." : null),
    desenhar: desenharGrade,
    arquivo: (v, formato) => nomeArq("grade-de-aulas")(v).replace("-story.png", `-${formato ?? "a4"}.png`),
    formatos: FORMATOS_GRADE,
  },
];

