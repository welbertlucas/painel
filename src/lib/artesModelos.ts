// Modelos de arte do módulo "Artes e avisos" (Marketing). Cada modelo diz quais campos o gestor preenche e como desenhar (Story 1080x1920).
// Mesmo visual da marca nos quatro: fundo preto/vinho com granulado, títulos condensados em branco e vermelho, etiquetas vermelhas, logo da unidade no pé.
import { ALTURA, LARGURA, FONTES, fundoAviso, MARGEM_ALTA, MARGEM_BAIXA, VERMELHO, ajustarTexto, desenharUnidadeFechada, dobras, faltaPreencher as faltaFechada, fonte, granulado, letras, nomeDoArquivo, nomeNoPe, textoNoPe, quebrarLinhas, quebrarTrechos, AVISO_VAZIO, MOTIVOS, SITUACOES, LIMITES as LIMITES_FECHADA, type AvisoFechada, type Ctx, type Imagens, type Trecho } from "./artes";

export type Valores = Record<string, string | boolean>;
export interface CampoDef { id: string; rotulo: string; tipo: "unidade" | "texto" | "area" | "select" | "check" | "grade"; max?: number; opcoes?: readonly string[]; dica?: string; mostrarSe?: (v: Valores) => boolean; /** Só aparece para quem vê a rede toda (dono e Master). */ soRede?: boolean; /** Só na lista de unidade: lugares que não são unidade (ex.: Escritório), guardados em `id` e só para quem vê a rede toda. */ outros?: { id: string; opcoes: readonly string[] } }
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

/** Fundo moderno: preto com luz vermelha nos cantos, faixas de luz em diagonal, o globo vazado, pontos finos e vinheta. */
function fundoModerno(ctx: Ctx, img: Imagens, luz: "dir" | "esq" = "dir") {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = W / LARGURA, lado = luz === "dir" ? 1 : 0;
  ctx.save();
  const base = ctx.createLinearGradient(0, 0, 0, H); base.addColorStop(0, "#130506"); base.addColorStop(0.5, "#0A0708"); base.addColorStop(1, "#060606");
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  // luzes vermelhas nos cantos
  const brilho = (x: number, y: number, r: number, a: number) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(222,34,40,${a})`); g.addColorStop(0.5, `rgba(170,18,24,${a * 0.35})`); g.addColorStop(1, "rgba(120,10,14,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  brilho(W * (lado ? 1.0 : 0.0), H * 0.08, W * 1.15, 0.7);
  brilho(W * (lado ? 0.0 : 1.0), H * 0.95, W * 1.0, 0.55);
  // faixas de luz em diagonal
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.rotate(lado ? -0.62 : 0.62);
  [[-0.55, 0.16, 0.16], [-0.2, 0.07, 0.12], [0.18, 0.22, 0.1], [0.6, 0.05, 0.14]].forEach(([pos, larg, alfa]) => {
    const x = pos * W, w = larg * W, g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, "rgba(230,50,50,0)"); g.addColorStop(0.5, `rgba(230,50,50,${alfa})`); g.addColorStop(1, "rgba(230,50,50,0)");
    ctx.fillStyle = g; ctx.fillRect(x, -H, w, H * 2);
  });
  ctx.restore();
  // globo vazado, grande e discreto
  if (img.globo) {
    const t = document.createElement("canvas"); t.width = 900; t.height = 900;
    const tc = t.getContext("2d");
    if (tc) { tc.drawImage(img.globo, 0, 0, 900, 900); tc.globalCompositeOperation = "source-in"; tc.fillStyle = "#C4141A"; tc.fillRect(0, 0, 900, 900); ctx.globalAlpha = 0.2; const d = W * 1.25; ctx.drawImage(t, lado ? W - d * 0.72 : -d * 0.28, H * 0.5 - d / 2, d, d); ctx.globalAlpha = 1; }
  }
  // pontos finos
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (let y = 40 * k; y < H; y += 42 * k) for (let x = 40 * k; x < W; x += 42 * k) { ctx.beginPath(); ctx.arc(x, y, 1.6 * k, 0, Math.PI * 2); ctx.fill(); }
  // vinheta
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.85); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  granulado(ctx, 0, 0, W, H, 0.09, 11);
  ctx.restore();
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
  } else textoNoPe(ctx, nomeNoPe(unidade), W / 2, base - 30, W - 240);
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
// ---------- modelo: horário de funcionamento ----------
const LINHAS_HORARIO = 4;
function desenharHorario(ctx: Ctx, v: Valores, img: Imagens) {
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundoModerno(ctx, img, "esq");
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
    if (l.hora) { fonte(ctx, 400, 78, FONTES.corpo); const aj = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, l.hora, caixa.w - 120, 1, 78, 40); fonte(ctx, 400, aj.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText((aj.linhas[0] ?? ""), LARGURA / 2, base + 92 + 76 + 8); }
  });
  if (v.mostrarLogo === true) rodape(ctx, img, String(v.unidade ?? ""), ALTURA - MARGEM_BAIXA - 10, 480, 140);
  ctx.restore();
}

// ---------- modelo: vaga (processo seletivo) ----------
/** Nome que sai na arte: o digitado em "outro local" (ex.: Escritório) ou a unidade escolhida. */
const localDaVaga = (v: Valores) => txt(v, "outroLocal", 30) || String(v.unidade ?? "");

/** Crachá pendurado num cordão vermelho, com o mascote Joe e a vaga na etiqueta de baixo. */
function cracha(ctx: Ctx, img: Imagens, cargo: string) {
  const W = ctx.canvas.width;
  const px = W - 200, py = 790, ang = 0.09; // posição e inclinação do cartão
  // ponto do furo do cartão, já no mundo: é aqui que o cordão se prende
  const fx = px - 30 * Math.sin(ang), fy = py + 30 * Math.cos(ang);
  ctx.save();
  // cordão: do alto até o furo do cartão
  const topoX = W - 98, larguraTopo = 150, larguraBase = 130;
  ctx.fillStyle = "#C4141A"; ctx.beginPath(); ctx.moveTo(topoX - larguraTopo / 2, -10); ctx.lineTo(topoX + larguraTopo / 2, -10); ctx.lineTo(fx + larguraBase / 2, fy - 36); ctx.lineTo(fx - larguraBase / 2, fy - 36); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.16)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(topoX - larguraTopo / 2 + 10, -10); ctx.lineTo(fx - larguraBase / 2 + 8, fy - 36); ctx.stroke();
  // logo na vertical, ao longo do cordão
  if (img.logo && img.logoTam) {
    const ax = (topoX + fx) / 2 + 4, ay0 = 70, ay1 = fy - 90, comp = ay1 - ay0, esp = larguraBase - 8;
    const esc = Math.min(comp / img.logoTam.w, esp / img.logoTam.h);
    const lw = img.logoTam.w * esc, lh = img.logoTam.h * esc, ang2 = Math.atan2(fx - topoX, fy);
    ctx.save(); ctx.translate(ax, (ay0 + ay1) / 2); ctx.rotate(-Math.PI / 2 - ang2); ctx.drawImage(img.logo, -lw / 2, -lh / 2, lw, lh); ctx.restore();
  }
  // argola de metal no alto e presilha no furo do cartão
  ctx.strokeStyle = "#C8CBD0"; ctx.lineWidth = 9; ctx.beginPath(); ctx.roundRect(topoX - 32, -34, 64, 70, 14); ctx.stroke();
  ctx.fillStyle = "#9EA3AB"; ctx.beginPath(); ctx.roundRect(fx - 46, fy - 44, 92, 26, 8); ctx.fill();
  ctx.strokeStyle = "#D6D9DE"; ctx.lineWidth = 8; ctx.beginPath(); ctx.ellipse(fx, fy - 4, 20, 30, ang, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
  // cartão branco, levemente inclinado
  ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
  ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 20;
  ctx.fillStyle = "#EEEAE8"; ctx.beginPath(); ctx.roundRect(-175, 0, 350, 540, 30); ctx.fill(); ctx.shadowColor = "transparent";
  ctx.fillStyle = "#14141A"; ctx.beginPath(); ctx.roundRect(-34, 22, 68, 15, 8); ctx.fill();
  // moldura vermelha com o globo e o mascote
  ctx.save(); ctx.beginPath(); ctx.roundRect(-148, 60, 296, 370, 34); ctx.clip();
  const gf = ctx.createLinearGradient(-148, 60, 148, 430); gf.addColorStop(0, "#D3181F"); gf.addColorStop(1, "#A50F15");
  ctx.fillStyle = gf; ctx.fillRect(-148, 60, 296, 370);
  if (img.globo) { ctx.globalAlpha = 0.5; ctx.drawImage(img.globo, -170, 70, 340, 340); ctx.globalAlpha = 1; }
  if (img.joe && img.joeTam) { const h = 380, w = h * (img.joeTam.w / img.joeTam.h); ctx.drawImage(img.joe, -w / 2 + 10, 430 - h, w, h); }
  ctx.restore();
  // etiqueta com a vaga: cabe numa linha ou, se for longa, se divide em duas; nunca passa do cartão
  const rot = cargo.toUpperCase(), larg = 225;
  const medir = (t: string, ts: number) => { fonte(ctx, 800, ts, FONTES.destaque); letras(ctx, 1); return ctx.measureText(t).width; };
  let ts = 36; while (ts > 22 && medir(rot, ts) > larg) ts -= 2;
  let linhas = [rot];
  if (medir(rot, ts) > larg) {
    const pal = rot.split(" "); let melhor = [rot, ""]; let menor = Infinity;
    for (let i = 1; i < pal.length; i += 1) { const l1 = pal.slice(0, i).join(" "), l2 = pal.slice(i).join(" "); const m = Math.max(medir(l1, 22), medir(l2, 22)); if (m < menor) { menor = m; melhor = [l1, l2]; } }
    linhas = melhor.filter(Boolean); ts = 30; while (ts > 12 && Math.max(...linhas.map((l) => medir(l, ts))) > larg) ts -= 1;
  }
  const alt = linhas.length > 1 ? 104 : 76;
  ctx.fillStyle = "#B0141B"; ctx.beginPath(); ctx.roundRect(-135, 430, 270, alt, alt / 2 > 40 ? 40 : alt / 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center";
  linhas.forEach((l, i) => { fonte(ctx, 800, ts, FONTES.destaque); letras(ctx, 1); ctx.fillText(l, 0, 430 + alt / 2 + ts * 0.34 + (i - (linhas.length - 1) / 2) * ts * 1.25); });
  letras(ctx, 0);
  ctx.restore();
}

function desenharVaga(ctx: Ctx, v: Valores, img: Imagens) {
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; letras(ctx, 0);
  fundoModerno(ctx, img, "esq");
  // luz vermelha forte no alto e no pé, como no modelo
  const luz = (x: number, y: number, r: number, a: number) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(226,36,42,${a})`); g.addColorStop(1, "rgba(226,36,42,0)"); ctx.fillStyle = g; ctx.fillRect(0, 0, LARGURA, ALTURA); };
  luz(0, 60, 620, 0.55); luz(0, 1600, 760, 0.6);
  if (img.megafone && img.megafoneTam) { const h = 290, w = h * (img.megafoneTam.w / img.megafoneTam.h); ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 14; ctx.drawImage(img.megafone, 400 - w / 2, 90, w, h); ctx.restore(); }
  const cargo = txt(v, "cargo", 40);
  cracha(ctx, img, cargo);
  const COL = 700;
  let y = 360;
  y = linhaTitulo(ctx, "FAÇA PARTE", VERMELHO, y, { alinhar: "left", x: 60, largura: 690, max: 250, folga: 0.96 });
  y = linhaTitulo(ctx, "DO NOSSO TIME!", "#F4F1EF", y, { alinhar: "left", x: 60, largura: 690, max: 250, folga: 1.0 });
  y += 36;
  etiqueta(ctx, "UNIDADE", 60, y); y += 80 + 12;
  y = linhaTitulo(ctx, localDaVaga(v).toUpperCase(), "#F4F1EF", y, { alinhar: "left", x: 60, largura: 600, max: 150, min: 50, folga: 1.1 });
  // barra "VAGA PARA"
  y += 4;
  ctx.fillStyle = VERMELHO; ctx.beginPath(); ctx.roundRect(30, y, 700, 170, 85); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(95, y + 85, 46, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = VERMELHO; ctx.lineWidth = 11; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(83, y + 63); ctx.lineTo(110, y + 85); ctx.lineTo(83, y + 107); ctx.stroke();
  ctx.textAlign = "center"; fonte(ctx, 700, 38, FONTES.corpo); letras(ctx, 2); ctx.fillStyle = "#fff"; ctx.fillText("VAGA PARA", 420, y + 66); letras(ctx, 0);
  const aj = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, cargo, 540, 1, 82, 40);
  fonte(ctx, 400, aj.tamanho, FONTES.corpo); ctx.fillText(aj.linhas[0] ?? "", 420, y + 140);
  y += 170 + 46;
  const horario = txt(v, "horario", 30);
  if (horario) {
    fonte(ctx, 700, 38, FONTES.corpo); letras(ctx, 3); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText("HORÁRIO", 60, y + 36); letras(ctx, 0); y += 54;
    ctx.strokeStyle = VERMELHO; ctx.lineWidth = 9; ctx.fillStyle = "#1B1B1D"; ctx.beginPath(); ctx.arc(105, y + 48, 44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(105, y + 48); ctx.lineTo(105, y + 22); ctx.moveTo(105, y + 48); ctx.lineTo(127, y + 60); ctx.stroke();
    const a2 = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, horario, 450, 1, 76, 40);
    fonte(ctx, 400, a2.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.fillText(a2.linhas[0] ?? "", 175, y + 48 + a2.tamanho * 0.34);
  }
  // caixa do currículo: larga, mais embaixo e com os textos centralizados
  const cy = 1390, ch = 250;
  ctx.fillStyle = "rgba(14,14,15,0.92)"; ctx.beginPath(); ctx.roundRect(50, cy, 980, ch, 80); ctx.fill();
  ctx.fillStyle = "#F4F1EF"; ctx.beginPath(); ctx.roundRect(84, cy + (ch - 150) / 2, 150, 150, 38); ctx.fill();
  ctx.save(); ctx.translate(159, cy + ch / 2); ctx.rotate(-0.7); ctx.strokeStyle = VERMELHO; ctx.lineWidth = 12; ctx.lineCap = "round";
  ctx.beginPath(); ctx.roundRect(-50, -22, 58, 44, 22); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-8, -22, 58, 44, 22); ctx.stroke(); ctx.restore();
  const tx = (270 + 1000) / 2; // centro da área de texto
  ctx.textAlign = "center"; ctx.fillStyle = VERMELHO;
  { const t = "ENVIE SEU CURRÍCULO:"; let ts = 48; while (ts > 28) { fonte(ctx, 800, ts, FONTES.destaque); letras(ctx, 2); if (ctx.measureText(t).width <= 700) break; ts -= 2; } ctx.fillText(t, tx, cy + ch / 2 - 14); letras(ctx, 0); }
  const a3 = ajustarTexto((s) => (p) => { fonte(ctx, 400, s, FONTES.corpo); return ctx.measureText(p).width; }, txt(v, "contato", 60).toUpperCase(), 700, 1, 56, 28);
  fonte(ctx, 400, a3.tamanho, FONTES.corpo); ctx.fillStyle = "#fff"; ctx.fillText(a3.linhas[0] ?? "", tx, cy + ch / 2 + 58);
  rodape(ctx, img, txt(v, "outroLocal", 30) ? "" : String(v.unidade ?? ""), ALTURA - 100, 600, 160);
  ctx.restore();
}

// ---------- modelo: horário especial (feriado) ----------
/** Despertador vermelho e branco, desenhado: duas campainhas, corpo, mostrador com ponteiros e pés. */
function despertador(ctx: Ctx, cx: number, cy: number, r: number) {
  ctx.save(); ctx.translate(cx, cy);
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 30; ctx.shadowOffsetY = 16;
  // pés
  ctx.strokeStyle = "#8E8E93"; ctx.lineWidth = r * 0.1; ctx.lineCap = "round";
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * r * 0.6, r * 0.8); ctx.lineTo(d * r * 0.78, r * 1.12); ctx.stroke(); }
  // campainhas
  for (const d of [-1, 1]) {
    ctx.save(); ctx.rotate(d * 0.75); ctx.translate(0, -r * 1.0);
    const g = ctx.createRadialGradient(-r * 0.1, -r * 0.1, r * 0.05, 0, 0, r * 0.36); g.addColorStop(0, "#F0484C"); g.addColorStop(1, "#A9121A");
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r * 0.4, r * 0.3, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }
  // corpo
  const gc = ctx.createLinearGradient(-r, -r, r, r); gc.addColorStop(0, "#E8383D"); gc.addColorStop(1, "#8E0C11");
  ctx.fillStyle = gc; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowColor = "transparent";
  // mostrador
  const gm = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r * 0.82); gm.addColorStop(0, "#F4F2F0"); gm.addColorStop(1, "#BDBCBC");
  ctx.fillStyle = gm; ctx.beginPath(); ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#555"; ctx.lineWidth = r * 0.03; ctx.lineCap = "round";
  for (let i = 0; i < 12; i += 1) { const a = (Math.PI / 6) * i; ctx.beginPath(); ctx.moveTo(Math.sin(a) * r * 0.66, -Math.cos(a) * r * 0.66); ctx.lineTo(Math.sin(a) * r * 0.74, -Math.cos(a) * r * 0.74); ctx.stroke(); }
  // ponteiros (2h00)
  ctx.strokeStyle = "#B0141B"; ctx.lineWidth = r * 0.06;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -r * 0.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.sin(Math.PI / 3) * r * 0.42, -Math.cos(Math.PI / 3) * r * 0.42); ctx.stroke();
  ctx.fillStyle = "#B0141B"; ctx.beginPath(); ctx.arc(0, 0, r * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function desenharHorarioEspecial(ctx: Ctx, v: Valores, img: Imagens) {
  const Wc = ctx.canvas.width, Hc = ctx.canvas.height, k = Wc / LARGURA, story = Hc / Wc > 1.5, W = LARGURA;
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  fundoModerno(ctx, img, "dir");
  ctx.save(); ctx.scale(k, k); // o desenho é feito em 1080 de largura e escalado para o formato
  ctx.save(); ctx.translate(0, story ? 55 : -170); // ajusta o conjunto à altura do formato
  // título: "HORÁRIO DE" em vermelho largo e "FUNCIONAMENTO" branco condensado
  let t1 = 92; while (t1 > 40) { fonte(ctx, 900, t1, FONTES.titulo); if (ctx.measureText("HORÁRIO DE").width <= 780) break; t1 -= 2; }
  ctx.fillStyle = VERMELHO; ctx.fillText("HORÁRIO DE", W / 2, 560);
  let y = linhaTitulo(ctx, "FUNCIONAMENTO", "#F4F1EF", 575, { x: W / 2, largura: 900, max: 210, min: 90, folga: 1.0 });
  // etiqueta com a ocasião
  const ocasiao = txt(v, "ocasiao", 50);
  if (ocasiao) {
    fonte(ctx, 400, 40, FONTES.corpo); const w = Math.min(900, ctx.measureText(ocasiao).width + 110), h = 88;
    ctx.fillStyle = VERMELHO; ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, y + 30, w, h, h / 2); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(ocasiao, W / 2, y + 30 + h / 2 + 14);
    y += 30 + h;
  }
  // painel branco com o horário e o despertador por cima
  const py = y + 215, ph = 330, px = 110, pw = W - 220;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.55)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 20;
  const gp = ctx.createLinearGradient(0, py, 0, py + ph); gp.addColorStop(0, "#F2F2F2"); gp.addColorStop(1, "#D9D9DB");
  ctx.fillStyle = gp; ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 56); ctx.fill(); ctx.restore();
  ctx.fillStyle = "#FBFBFB"; ctx.beginPath(); ctx.roundRect(px + 36, py + 70, pw - 72, 170, 40); ctx.fill();
  ctx.fillStyle = "#BDBDC0"; ctx.beginPath(); ctx.roundRect(px + pw / 2 - 190, py + ph - 60, 380, 20, 10); ctx.fill();
  const hora = txt(v, "horario", 24);
  let ts = 120; while (ts > 40) { fonte(ctx, 900, ts, FONTES.titulo); letras(ctx, -2); if (ctx.measureText(hora).width <= pw - 150) break; ts -= 2; }
  ctx.fillStyle = VERMELHO; ctx.fillText(hora, W / 2, py + 70 + 85 + ts * 0.36); letras(ctx, 0);
  despertador(ctx, W / 2, py - 30, 118);
  ctx.restore();
  ctx.restore();
  rodape(ctx, img, String(v.unidade ?? ""), story ? Hc - (MARGEM_BAIXA - 20) * k : Hc - 90 * k, 620 * k, (story ? 180 : 150) * k);
  ctx.restore();
}

// ---------- modelo: grade de aulas coletivas ----------
export const DIAS_SEMANA = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"] as const;
export const LINHAS_GRADE = 8;
export const MAX_LINHAS_GRADE = 14;
export interface LinhaGrade { hora: string; aulas: string[]; profs: string[] }
const limpar = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
export const linhaGradeVazia = (): LinhaGrade => ({ hora: "", aulas: DIAS_SEMANA.map(() => ""), profs: DIAS_SEMANA.map(() => "") });
export const GRADE_VAZIA = JSON.stringify(Array.from({ length: LINHAS_GRADE }, linhaGradeVazia));

/** Lê a grade guardada nos campos (texto JSON). Entrada estragada vira grade vazia; textos são limpos e cortados.
 *  Tem sempre ao menos 8 horários e no máximo 14. */
export function lerGrade(bruto: unknown): LinhaGrade[] {
  let dados: unknown = [];
  try { dados = JSON.parse(String(bruto ?? "[]")); } catch { dados = []; }
  const lista = Array.isArray(dados) ? dados : [];
  const total = Math.min(MAX_LINHAS_GRADE, Math.max(LINHAS_GRADE, lista.length));
  return Array.from({ length: total }, (_, i) => {
    const l = (lista[i] ?? {}) as { hora?: unknown; aulas?: unknown; profs?: unknown };
    const aulas = Array.isArray(l.aulas) ? l.aulas : [], profs = Array.isArray(l.profs) ? l.profs : [];
    return { hora: limpar(l.hora, 10), aulas: DIAS_SEMANA.map((_, d) => limpar(aulas[d], 28)), profs: DIAS_SEMANA.map((_, d) => limpar(profs[d], 22)) };
  });
}
export const diasDaGrade = (v: Valores) => DIAS_SEMANA.filter((_, i) => i < 5 || (i === 5 && v.sabado === true) || (i === 6 && v.domingo === true));
const linhasUsadas = (v: Valores) => lerGrade(v.grade).filter((l) => l.hora || l.aulas.some(Boolean) || l.profs.some(Boolean));

export const FORMATOS_GRADE = [{ id: "a4", rotulo: "Cartaz A4 horizontal (1754 × 1240)", w: 1754, h: 1240 }] as const;
const NOME_DIA: Record<string, string> = { Segunda: "Segunda-feira", Terça: "Terça-feira", Quarta: "Quarta-feira", Quinta: "Quinta-feira", Sexta: "Sexta-feira", Sábado: "Sábado", Domingo: "Domingo" };

function desenharGrade(ctx: Ctx, v: Valores, img: Imagens) {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = W / 1754;
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  if (img.fundoGrade) ctx.drawImage(img.fundoGrade, 0, 0, W, H); else fundoModerno(ctx, img, "dir");
  // título: "AULAS" leve e "COLETIVAS" pesado, como no modelo
  fonte(ctx, 300, 70 * k, FONTES.corpo); (ctx as unknown as { letterSpacing: string }).letterSpacing = `${6 * k}px`; ctx.fillStyle = "#F4F1EF"; ctx.fillText("AULAS", W / 2, 105 * k);
  fonte(ctx, 900, 86 * k, FONTES.titulo); letras(ctx, 0); ctx.fillText("COLETIVAS", W / 2, 195 * k);
  // logo da unidade, pequena no canto
  if (img.logo && img.logoTam) {
    const esc = Math.min(330 * k / img.logoTam.w, 100 * k / img.logoTam.h), w = img.logoTam.w * esc, h = img.logoTam.h * esc;
    ctx.drawImage(img.logo, 60 * k, 70 * k + (100 * k - h) / 2, w, h);
  } else if (v.unidade) { ctx.textAlign = "left"; textoNoPe(ctx, nomeNoPe(String(v.unidade)), 60 * k + 200 * k, 130 * k, 400 * k, 34 * k); ctx.textAlign = "center"; }
  // tabela
  const dias = diasDaGrade(v), linhas = linhasUsadas(v);
  const x0 = 70 * k, largTab = W - 140 * k, colHora = 170 * k, colDia = (largTab - colHora) / dias.length;
  const topo = 250 * k, altCab = 60 * k;
  const fimTab = H - 55 * k;
  const alturaLinha = Math.min(115 * k, (fimTab - topo - altCab) / linhas.length);
  const ls = (px: number) => { (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(px * 0.04).toFixed(1)}px`; };
  /** Maior letra em que nenhuma palavra se parte no meio e o texto cabe em até `maxLin` linhas. */
  const ajustar = (texto: string, peso: number, max: number, larg: number, maxLin: number) => {
    const T = texto.toUpperCase(), minimo = Math.max(8, 9 * k);
    const mede = (t: number) => (p: string) => { fonte(ctx, peso, t, FONTES.corpo); ls(t); return ctx.measureText(p).width; };
    for (let t = max; t >= minimo; t -= 1) { const l = quebrarLinhas(mede(t), T, larg); if (l.length <= maxLin && l.join(" ") === T) return { t, l }; }
    return { t: minimo, l: quebrarLinhas(mede(minimo), T, larg).slice(0, maxLin) };
  };
  const escrever = (l: string[], t: number, peso: number, cx: number, y0: number, cor: string) => { fonte(ctx, peso, t, FONTES.corpo); ls(t); ctx.fillStyle = cor; l.forEach((x, i) => ctx.fillText(x, cx, y0 + i * t * 1.15)); ls(0); };
  const xis = (cx: number, cy: number, r: number) => { ctx.save(); ctx.strokeStyle = "#fff"; ctx.lineWidth = r * 0.42; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); ctx.restore(); };
  // cabeçalho
  escrever(["HORÁRIO"], 26 * k, 700, x0 + colHora / 2, topo + altCab / 2 + 9 * k, "#fff");
  dias.forEach((d, i) => escrever([NOME_DIA[d].toUpperCase()], 25 * k, 700, x0 + colHora + i * colDia + colDia / 2, topo + altCab / 2 + 9 * k, "#fff"));
  // linhas: preto, sem fundo, vermelho, sem fundo...
  linhas.forEach((l, r) => {
    const y = topo + altCab + r * alturaLinha;
    const tipo = r % 4;
    if (tipo === 0) { ctx.fillStyle = "rgba(0,0,0,0.9)"; ctx.fillRect(x0, y, largTab, alturaLinha); }
    else if (tipo === 2) { ctx.fillStyle = "#B50D13"; ctx.fillRect(x0, y, largTab, alturaLinha); }
    else { ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.fillRect(x0, y, largTab, alturaLinha); }
    const h = ajustar(l.hora || " ", 700, 40 * k, colHora - 20 * k, 1);
    escrever(h.l, h.t, 700, x0 + colHora / 2, y + alturaLinha / 2 + h.t * 0.34, "#fff");
    dias.forEach((d, i) => {
      const di = DIAS_SEMANA.indexOf(d), x = x0 + colHora + i * colDia, cx = x + colDia / 2;
      const aulas = l.aulas[di].split("/").map((t) => t.trim()).filter(Boolean).slice(0, 2), profs = l.profs[di].split("/").map((t) => t.trim());
      if (aulas.length === 0 && !l.profs[di]) { xis(cx, y + alturaLinha / 2, Math.min(alturaLinha, colDia) * 0.16); return; }
      const parte = alturaLinha / Math.max(1, aulas.length), larg = colDia - 26 * k;
      (aulas.length ? aulas : [""]).forEach((txtAula, j) => {
        const prof = profs[j] ?? "";
        const a = txtAula ? ajustar(txtAula, 700, (aulas.length > 1 ? 21 : 32) * k, larg, prof || aulas.length > 1 ? 2 : 3) : null;
        const p = prof ? ajustar(prof, 500, Math.min((aulas.length > 1 ? 16 : 21) * k, a ? a.t * 0.8 : 21 * k), larg, 1) : null;
        const hA = a ? a.l.length * a.t * 1.15 : 0, hP = p ? p.t * 1.15 + (a ? 5 * k : 0) : 0, y0 = y + j * parte + parte / 2 - (hA + hP) / 2;
        if (a) escrever(a.l, a.t, 700, cx, y0 + a.t * 0.88, "#fff");
        if (p) escrever(p.l, p.t, 500, cx, y0 + hA + (a ? 5 * k : 0) + p.t * 0.88, "rgba(255,255,255,0.82)");
        if (aulas.length > 1 && j === 0) { ctx.fillStyle = "rgba(255,255,255,0.7)"; ctx.fillRect(x + 28 * k, y + parte, colDia - 56 * k, 1.5 * k); }
      });
    });
  });
  // divisórias brancas entre os dias
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  for (let i = 0; i < dias.length; i += 1) ctx.fillRect(x0 + colHora + i * colDia - 1.5 * k, topo, 3 * k, altCab + linhas.length * alturaLinha);
  ctx.restore();
}

// ---------- modelo: aviso em cartão (texto livre; A4 ou Story) ----------
export const ESTILOS_AVISO = ["Aviso (cartão vermelho)", "Atenção (ícone de alerta)"] as const;
export const FORMATOS_AVISO = [{ id: "a4", rotulo: "Cartaz A4 (1240 × 1754)", w: 1240, h: 1754 }, { id: "story", rotulo: "Story (1080 × 1920)", w: 1080, h: 1920 }] as const;

function desenharAviso(ctx: Ctx, v: Valores, img: Imagens) {
  const W = ctx.canvas.width, H = ctx.canvas.height, k = W / LARGURA, story = H / W > 1.5;
  const atencao = v.estilo === ESTILOS_AVISO[1];
  ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "center"; letras(ctx, 0);
  if (atencao) fundoModerno(ctx, img, "dir"); else fundoAviso(ctx, img, W, H);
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
    const alt = 250 * k; // espaço da logo no pé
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
    fonte(ctx, 900, 78 * k, FONTES.titulo); letras(ctx, 1 * k); ctx.fillStyle = "#fff"; ctx.fillText("ATENÇÃO!", cx0, ey + eh / 2 + 28 * k); letras(ctx, 0);
    escreverParagrafos(ctx, texto, { topo: ey + eh + 30 * k, limite: fy + fh - alt, largura: fw - 170 * k, tamMax: 58 * k, tamMin: 30 * k, espaco: 46 * k, cx: W / 2 });
    logo(fy + fh - 50 * k);
  }
  ctx.restore();
}

// ---------- modelo: cardápio de planos ----------
const VERMELHO_CARDAPIO = "#D0161B";
/** WG REDE tem preço padrão na rede: não é campo, só muda aqui. */
export const PRECO_REDE = "189,90";
/** Faixas aprovadas para os itens que variam por unidade. */
export const FAIXA_LOCAL = { min: 129.9, max: 159.9 } as const;
export const FAIXA_DIARIA = { min: 30, max: 50 } as const;
const FORMATOS_CARDAPIO = [{ id: "a4", rotulo: "A4 (2480 × 3508)", w: 2480, h: 3508 }] as const;

/** "R$ 129,90", "129.90" ou "30" -> 129.9 / 30; o que não for preço vira null. */
export function lerPreco(t: string): number | null {
  const m = /^(?:R\$)?\s*(\d{1,4})(?:[.,](\d{2}))?$/i.exec(t.trim());
  return m ? Number(`${m[1]}.${m[2] ?? "00"}`) : null;
}
const reais = (n: number) => n.toFixed(2).replace(".", ",");
function faltaNoCardapio(v: Valores): string | null {
  if (!v.unidade) return "Escolha a unidade";
  if (/\bpro\b/i.test(String(v.unidade))) return "As unidades PRO usam outra tabela de preços"; // decisão do dono, 29/12/2026
  const easy = lerPreco(txt(v, "easy", 10)), local = lerPreco(txt(v, "local", 10)), diaria = lerPreco(txt(v, "diaria", 10));
  if (!easy) return "Escreva o preço do WG EASY (ex.: 199,90)";
  if (local === null || local < FAIXA_LOCAL.min || local > FAIXA_LOCAL.max) return `O WG LOCAL vai de R$ ${reais(FAIXA_LOCAL.min)} a R$ ${reais(FAIXA_LOCAL.max)}`;
  if (diaria === null || diaria < FAIXA_DIARIA.min || diaria > FAIXA_DIARIA.max) return `A diária vai de R$ ${reais(FAIXA_DIARIA.min)} a R$ ${reais(FAIXA_DIARIA.max)}`;
  if (!txt(v, "horaSemana", 20) || !txt(v, "horaSabado", 20) || !txt(v, "horaDomingo", 20)) return "Preencha os horários de funcionamento";
  return null;
}

function desenharCardapio(ctx: Ctx, v: Valores, img: Imagens) {
  const W = 1240, H = 1754, M = 78, larg = W - 2 * M, k = ctx.canvas.width / W;
  const F = FONTES.cardapio;
  ctx.save(); ctx.scale(k, k); ctx.textBaseline = "alphabetic"; letras(ctx, 0);
  ctx.fillStyle = "#050505"; ctx.fillRect(0, 0, W, H);
  if (img.fundoCardapio) ctx.drawImage(img.fundoCardapio, 0, 0, W, H);
  const planos = [
    { nome: "WG EASY", preco: txt(v, "easy", 10), destaque: true, itens: ["Treine somente na unidade de origem", "Recorrente cartão de crédito", "Sem taxa de matrícula e anuidade", "Sem fidelidade"] },
    { nome: "WG REDE", preco: PRECO_REDE, destaque: false, itens: ["Treine em outras unidades (exceto World Gym PRO e Natação)", "Recorrente cartão de crédito", "Sem taxa de matrícula e anuidade", "Fidelidade de 12 meses"] },
    { nome: "WG LOCAL", preco: txt(v, "local", 10), destaque: false, itens: ["Treine somente na unidade de origem", "Pagamento diretamente na unidade", "Sem taxa de matrícula e anuidade", "Fidelidade de 12 meses"] },
  ];
  let y = 545;
  const alt = 244;
  for (const p of planos) {
    ctx.save();
    if (p.destaque) { ctx.shadowColor = "rgba(208,22,27,0.35)"; ctx.shadowBlur = 44 * k; ctx.shadowOffsetY = 20 * k; }
    ctx.fillStyle = p.destaque ? VERMELHO_CARDAPIO : "#fff"; ctx.beginPath(); ctx.roundRect(M, y, larg, alt, 30); ctx.fill(); ctx.restore();
    if (p.destaque) {
      fonte(ctx, 800, 17, F); letras(ctx, 1.5); const w = ctx.measureText("SEM FIDELIDADE").width + 40;
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.roundRect(M + larg - 40 - w, y - 18, w, 37, 18.5); ctx.fill();
      ctx.fillStyle = "#0a0a0a"; ctx.textAlign = "center"; ctx.fillText("SEM FIDELIDADE", M + larg - 40 - w / 2, y + 7); letras(ctx, 0);
    }
    // etiqueta com o nome do plano
    ctx.fillStyle = p.destaque ? "#fff" : "#0a0a0a"; ctx.beginPath(); ctx.roundRect(M + 40, y + 28, 360, 58, 12); ctx.fill();
    fonte(ctx, 800, 38, F); ctx.fillStyle = p.destaque ? "#0a0a0a" : "#fff"; ctx.textAlign = "center"; ctx.fillText(p.nome, M + 220, y + 71);
    // preço: "R$" e centavos pequenos, reais grandes
    const n = lerPreco(p.preco);
    const [inteiro, centavos] = n === null ? ["--", "--"] : reais(n).split(",");
    ctx.textAlign = "left"; ctx.fillStyle = p.destaque ? "#fff" : VERMELHO_CARDAPIO;
    const base = y + 199; let x = M + 40;
    fonte(ctx, 800, 40, F); ctx.fillText("R$", x, base); x += ctx.measureText("R$").width + 8;
    let tam = 124; const larguraDoInteiro = () => { fonte(ctx, 800, tam, F); letras(ctx, -3); return ctx.measureText(inteiro).width; };
    while (tam > 60 && larguraDoInteiro() > 260) tam -= 4;
    const li = larguraDoInteiro(); ctx.fillText(inteiro, x, base); x += li; letras(ctx, 0);
    fonte(ctx, 800, 40, F); ctx.fillText(`,${centavos}`, x, base);
    // vantagens
    const medir = (t: string) => { fonte(ctx, 500, 22, F); return ctx.measureText(t).width; };
    const itens = p.itens.map((t) => quebrarLinhas(medir, t, 508));
    const total = itens.reduce((s, l) => s + l.length * 29, 0) + 12 * (itens.length - 1);
    let yi = y + (alt - total) / 2; const xi = M + 496;
    for (const linhas of itens) {
      ctx.fillStyle = p.destaque ? "#fff" : VERMELHO_CARDAPIO; ctx.beginPath(); ctx.arc(xi + 12, yi + 14, 12, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = p.destaque ? VERMELHO_CARDAPIO : "#fff"; ctx.lineWidth = 2.6; ctx.lineCap = "round"; ctx.lineJoin = "round";
      ctx.beginPath(); ctx.moveTo(xi + 6, yi + 14); ctx.lineTo(xi + 18, yi + 14); ctx.moveTo(xi + 13, yi + 9); ctx.lineTo(xi + 18, yi + 14); ctx.lineTo(xi + 13, yi + 19); ctx.stroke();
      fonte(ctx, 500, 22, F); ctx.fillStyle = p.destaque ? "#fff" : "#0a0a0a"; ctx.textAlign = "left";
      linhas.forEach((l, i) => ctx.fillText(l, xi + 40, yi + 22 + i * 29));
      yi += linhas.length * 29 + 12;
    }
    y += alt + 24;
  }
  // diária
  const nd = lerPreco(txt(v, "diaria", 10));
  const rotulo = `DIÁRIA - R$${nd === null ? "--" : reais(nd)}`;
  fonte(ctx, 800, 34, F); const wd = ctx.measureText(rotulo).width + 144;
  ctx.fillStyle = VERMELHO_CARDAPIO; ctx.beginPath(); ctx.roundRect(W / 2 - wd / 2, y + 2, wd, 62, 10); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.fillText(rotulo, W / 2, y + 45);
  y += 96;
  // funcionamento
  const horas = `Seg a sex: ${txt(v, "horaSemana", 20)}  •  Sáb: ${txt(v, "horaSabado", 20)}  •  Dom e feriados: ${txt(v, "horaDomingo", 20)}`;
  let th = 19; while (th > 13) { fonte(ctx, 500, th, F); if (ctx.measureText(horas).width <= larg - 70) break; th -= 1; }
  fonte(ctx, 500, th, F); const wh = ctx.measureText(horas).width, x0 = W / 2 - (wh + 62) / 2;
  ctx.textAlign = "left"; ctx.fillStyle = "#e6e6e6"; ctx.fillText(horas, x0 + 62, y + 44);
  fonte(ctx, 800, 20, F); letras(ctx, 1); ctx.fillStyle = "#fff"; ctx.fillText("FUNCIONAMENTO", x0 + 62, y + 17); letras(ctx, 0);
  ctx.strokeStyle = VERMELHO_CARDAPIO; ctx.lineWidth = 3.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.arc(x0 + 22, y + 25, 18.5, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0 + 22, y + 14); ctx.lineTo(x0 + 22, y + 25); ctx.lineTo(x0 + 29, y + 30); ctx.stroke();
  // logo da unidade no pé
  const baseLogo = H - 56;
  if (img.logo && img.logoTam) {
    const esc = Math.min(480 / img.logoTam.w, 150 / img.logoTam.h), w = img.logoTam.w * esc, h = img.logoTam.h * esc;
    ctx.drawImage(img.logo, (W - w) / 2, baseLogo - h, w, h);
  } else textoNoPe(ctx, nomeNoPe(String(v.unidade ?? "")), W / 2, baseLogo - 30, W - 240);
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
    id: "aviso", titulo: "Aviso", descricao: "Comunicado de texto livre: energia de volta, obras, regras da academia. Sai em A4 ou Story.",
    campos: [
      campoUnidade,
      { id: "estilo", rotulo: "Estilo", tipo: "select", opcoes: ESTILOS_AVISO },
      { id: "texto", rotulo: `Texto do aviso (até ${LIMITE_TEXTO} letras)`, tipo: "area", max: LIMITE_TEXTO, dica: "Escreva o aviso. Use *asteriscos* para pôr em negrito e Enter para separar os parágrafos." },
    ],
    inicial: { unidade: "", estilo: ESTILOS_AVISO[0], texto: "" },
    falta: (v) => (!v.unidade ? "Escolha a unidade" : !txt(v, "texto", LIMITE_TEXTO) ? "Escreva o texto do aviso" : null),
    desenhar: desenharAviso,
    arquivo: (v, formato) => nomeArq("aviso")(v).replace("-story.png", `-${formato ?? "a4"}.png`),
    formatos: FORMATOS_AVISO,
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
    falta: (v) => (!v.unidade ? "Escolha a unidade" : !(txt(v, "dia1", 40) && txt(v, "hora1", 30)) ? "Preencha ao menos a primeira faixa (dias e horário)" : null),
    desenhar: desenharHorario, arquivo: nomeArq("horario-de-funcionamento"),
  },
  {
    id: "horarioEspecial", titulo: "Horário especial (feriado)", descricao: "Um único horário para uma data especial, como feriado ou dia de evento.",
    campos: [
      campoUnidade,
      { id: "ocasiao", rotulo: "Ocasião (opcional)", tipo: "texto", max: 50, dica: "Ex.: 30 de novembro - Dia do Evangélico" },
      { id: "horario", rotulo: "Horário", tipo: "texto", max: 24, dica: "Ex.: 08h às 13h" },
    ],
    inicial: { unidade: "", ocasiao: "", horario: "" },
    falta: (v) => (!v.unidade ? "Escolha a unidade" : !txt(v, "horario", 24) ? "Escreva o horário" : null),
    desenhar: desenharHorarioEspecial,
    arquivo: (v, formato) => nomeArq("horario-especial")(v).replace("-story.png", `-${formato ?? "a4"}.png`),
    formatos: FORMATOS_AVISO,
  },
  {
    id: "vaga", titulo: "Vaga (processo seletivo)", descricao: "Chamada para uma vaga, com cargo, horário e como enviar o currículo.",
    campos: [
      { ...campoUnidade, outros: { id: "outroLocal", opcoes: ["Escritório"] } }, // o Escritório fica na própria lista de unidade (dono e Master)
      { id: "cargo", rotulo: "Vaga para", tipo: "texto", max: 40, dica: "Ex.: Professor" },
      { id: "horario", rotulo: "Horário (opcional)", tipo: "texto", max: 30, dica: "Ex.: 18:00 às 22:00" },
      { id: "contato", rotulo: "Como enviar o currículo", tipo: "texto", max: 60, dica: "E-mail ou WhatsApp" },
    ],
    inicial: { unidade: "", outroLocal: "", cargo: "", horario: "", contato: "" },
    falta: (v) => (!localDaVaga(v) ? "Escolha a unidade ou o local" : !txt(v, "cargo", 40) ? "Diga para qual vaga" : !txt(v, "contato", 60) ? "Diga como enviar o currículo" : null),
    desenhar: desenharVaga, arquivo: (v) => nomeArq("vaga")({ ...v, unidade: localDaVaga(v) }),
  },
  {
    id: "grade", titulo: "Grade de aulas", descricao: "Tabela semanal das aulas coletivas, com horários nas linhas e dias nas colunas.",
    campos: [
      campoUnidade,
      { id: "sabado", rotulo: "Incluir sábado", tipo: "check" },
      { id: "domingo", rotulo: "Incluir domingo", tipo: "check" },
      { id: "grade", rotulo: "Grade (um horário por bloco; em cada dia escreva a aula e, se quiser, o professor; deixe vazio onde não há aula e sai um X; para duas aulas no mesmo horário, separe com /)", tipo: "grade" },
    ],
    inicial: { unidade: "", sabado: false, domingo: false, grade: GRADE_VAZIA },
    falta: (v) => (!v.unidade ? "Escolha a unidade" : linhasUsadas(v).length === 0 ? "Preencha ao menos um horário da grade" : null),
    desenhar: desenharGrade,
    arquivo: (v) => nomeArq("grade-de-aulas")(v).replace("-story.png", "-a4.png"),
    formatos: FORMATOS_GRADE,
  },
  {
    id: "cardapio", titulo: "Cardápio de planos", descricao: `Cardápio com os preços da unidade, em A4. O WG REDE (R$ ${PRECO_REDE}) é padrão na rede. Não vale para as unidades PRO, que usam outra tabela.`,
    campos: [
      campoUnidade,
      { id: "easy", rotulo: "WG EASY (R$)", tipo: "texto", max: 10, dica: "Ex.: 199,90" },
      { id: "local", rotulo: `WG LOCAL (de R$ ${reais(FAIXA_LOCAL.min)} a R$ ${reais(FAIXA_LOCAL.max)})`, tipo: "texto", max: 10, dica: "Ex.: 159,90" },
      { id: "diaria", rotulo: `Diária (de R$ ${reais(FAIXA_DIARIA.min)} a R$ ${reais(FAIXA_DIARIA.max)})`, tipo: "texto", max: 10, dica: "Ex.: 30,00" },
      { id: "horaSemana", rotulo: "Horário de segunda a sexta", tipo: "texto", max: 20, dica: "Ex.: 05h às 23h" },
      { id: "horaSabado", rotulo: "Horário de sábado", tipo: "texto", max: 20, dica: "Ex.: 08h às 17h" },
      { id: "horaDomingo", rotulo: "Horário de domingo e feriados", tipo: "texto", max: 20, dica: "Ex.: 08h às 13h" },
    ],
    inicial: { unidade: "", easy: "199,90", local: "159,90", diaria: "30,00", horaSemana: "05h às 23h", horaSabado: "08h às 17h", horaDomingo: "08h às 13h" },
    falta: faltaNoCardapio, desenhar: desenharCardapio,
    arquivo: (v) => nomeArq("cardapio-de-planos")(v).replace("-story.png", "-a4.png"),
    formatos: FORMATOS_CARDAPIO,
  },
];
