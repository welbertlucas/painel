// PDF dos estudos de ponto (estudo de uma unidade em operação e estudo de pontos novos), no padrão do Estudo de Geomarketing da
// World Gym feito no Canva pelo designer da rede: a mesma capa (imagem da capa, sem o endereço, que é escrito por cima), títulos
// em Saira Condensed Black com o alvo vermelho, texto em Open Sans, números grandes em vermelho, notas em caixa rosada, faixa com
// o veredito e o rodapé "World Gym Brasil | Departamento de Expansão". As fontes (licença livre OFL, Google Fonts) e o jsPDF só
// são baixados quando a pessoa clica em "Exportar PDF". O conteúdo é o mesmo da tela: nada que a pessoa não veja.
import { getUsuario, type Usuario } from "@/lib/auth";
import capaUrl from "@/assets/estudo-pdf/capa-fundo.jpg";
import pinoUrl from "@/assets/estudo-pdf/pino.png";
import sairaUrl from "@/assets/estudo-pdf/SairaCondensed-Black.ttf?url";
import openUrl from "@/assets/estudo-pdf/OpenSans-Regular.ttf?url";
import openNegritoUrl from "@/assets/estudo-pdf/OpenSans-Bold.ttf?url";

/** Altura das fotos de mapa (quadradas) no PDF, em mm: o mesmo tamanho em todos os temas, grande o bastante para ler o mapa. */
export const ALT_FOTO_MAPA = 100;
const VERMELHO: [number, number, number] = [196, 18, 48];
const TEXTO: [number, number, number] = [27, 33, 48];
const CINZA: [number, number, number] = [120, 124, 132];
const CINZA_CAPA: [number, number, number] = [85, 85, 85];
const LINHA: [number, number, number] = [228, 231, 236];
const ROSA: [number, number, number] = [253, 242, 243];
const ROSA_BORDA: [number, number, number] = [240, 196, 202];
const VERDE: [number, number, number] = [18, 122, 58];
const LARANJA: [number, number, number] = [180, 100, 10];

type Tom = "bom" | "atencao" | "ruim";
/** Imagem do mapa (data URL) com a legenda embaixo. */
export interface Figura { dados: string | null; legenda?: string }
export interface Numero { rotulo: string; valor: string; nota?: string }
export interface Secao {
  titulo: string; linhas: { texto: string; valor?: string; tom?: "bom" | "ruim" | "neutro" }[]; paragrafo?: string; nota?: string;
  /** Mapa da seção, logo abaixo do título. */
  foto?: Figura;
  /** Começa numa página nova (como cada tema do estudo do Canva). */
  novaPagina?: boolean;
  /** Altura máxima do mapa da seção, em mm (padrão 120). */
  altFoto?: number;
  /** Legenda de cores do mapa (quadradinho colorido + texto). */
  legenda?: { cor: string; texto: string }[];
  /** Números de destaque da seção (como na página principal). */
  destaques?: { valor: string; rotulo: string }[];
  /** Análise escrita (texto corrido e justificado, como no estudo do Canva), logo abaixo do título. */
  texto?: string[];
  /** Itens com marcador, depois do texto. */
  lista?: string[];
  /** Faixa vermelha logo abaixo do título (ex.: a recomendação da conclusão). */
  faixa?: string;
  /** Gráfico da seção (rosca com legenda ou barras horizontais). */
  grafico?: Grafico;
  /** Outros gráficos da seção, depois do primeiro (ex.: barras dos cenários e rosca da composição das vendas). */
  graficos?: Grafico[];
  /** Tabela compacta; `blocos` divide as linhas em colunas lado a lado para economizar espaço. */
  /** ajustar: corta as linhas que não cabem na página atual (com o parágrafo da seção), para a tabela não continuar sozinha na página
   *  seguinte; "{n}" no parágrafo vira o número de linhas mostradas. */
  tabela?: { colunas: string[]; linhas: string[][]; larguras?: number[]; blocos?: number; ajustar?: boolean };
}
export type Grafico =
  | { tipo: "rosca"; titulo?: string; fatias: { rotulo: string; valor: number; cor: string }[]; centro?: string; rotuloCentro?: string }
  | { tipo: "barras"; titulo?: string; itens: { rotulo: string; valor: number; texto: string; destaque?: boolean }[] }
  /** Quadro de calor (ex.: dias × horas do horário de pico): cor mais forte = valor mais alto do quadro; `nota` vai embaixo, em cinza. */
  | { tipo: "quadro"; titulo?: string; linhas: string[]; colunas: string[]; valores: number[][]; nota?: string };
/** Altura do quadro de calor no PDF, em mm (a conta da página usa a mesma). */
const CEL_QUADRO = 6;
const alturaQuadro = (g: Extract<Grafico, { tipo: "quadro" }>) => (g.titulo ? 8 : 2) + 5 + g.linhas.length * CEL_QUADRO + (g.nota ? 7 : 2) + 2;
export interface PaginaDoEstudo {
  titulo: string; subtitulo: string;
  /** Faixa colorida com o veredito (estudo de ponto novo). */
  faixa?: { texto: string; tom: Tom };
  /** Números de destaque: grandes, em vermelho, com o rótulo embaixo. */
  destaques?: { valor: string; rotulo: string }[];
  frase?: string; tomFrase?: Tom;
  /** Mapa da página (logo depois da faixa). */
  foto?: Figura;
  /** Análise escrita, lista, destaque (caixa rosada) e gráfico logo depois dos destaques. */
  texto?: string[]; lista?: string[]; destaque?: string; grafico?: Grafico;
  numeros: Numero[]; secoes: Secao[];
}
export interface ConteudoPdf {
  arquivo: string; cabecalho: string;
  /** Mapa da primeira página (mantido para os estudos que não usam `foto` por página). */
  foto: string | null; legendaFoto?: string;
  /** Capa: `linha` ao lado do pino ("Avaliação de Ponto" / "Estudo da Unidade") e o subtítulo em vermelho (endereço ou unidade). */
  capa?: { titulo: string; linha: string; subtitulo: string };
  paginas: PaginaDoEstudo[];
  /** Tabela de comparação (estudo de vários pontos): cabeçalho e linhas. */
  comparacao?: { colunas: string[]; linhas: string[][] };
  /** Mapa com todos os pontos, na página da comparação. */
  fotoComparacao?: Figura;
  /** Últimas páginas: fotos de rua (Street View) de cada lugar, a primeira grande e as outras em fila; `nota` vai embaixo. */
  fotosDaRegiao?: { titulo: string; subtitulo?: string; fotos: Figura[]; nota: string }[];
}

/**
 * Texto de célula de tabela que não cabe na coluna leva reticências, sem invadir a coluna ao lado (pedido do dono, 30/11/2026: nomes de
 * academia passavam por cima da nota). O final entre parênteses sem números, como "(rede)", é mantido. Número nunca é cortado.
 */
export function cortarParaCaber(s: string, larg: number, medir: (x: string) => number): string {
  if (medir(s) <= larg || /^[\d.,%\s\u2212\u2014-]*$/.test(s)) return s;
  const fimEntre = / \([^()\d]+\)$/.exec(s)?.[0] ?? "";
  let base = s.slice(0, s.length - fimEntre.length).trimEnd();
  while (base.length > 1 && medir(`${base}…${fimEntre}`) > larg) base = base.slice(0, -1).trimEnd();
  return `${base}…${fimEntre}`;
}

async function comoDados(url: string): Promise<string | null> {
  if (typeof fetch === "undefined" || typeof FileReader === "undefined") return null;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise<string>((ok, falha) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => falha(r.error); r.readAsDataURL(blob); });
  } catch { return null; }
}
const base64 = (dataUrl: string | null) => (dataUrl ? dataUrl.slice(dataUrl.indexOf(",") + 1) : null);

/**
 * Quem vai na marca d'água do PDF: o e-mail de quem exporta. Só o dono sai sem marca, inclusive quando está em "ver como"
 * (decisão do dono, 16/12/2026). Sem e-mail (acesso antigo, por senha única) não há o que identificar.
 */
export const marcaDoPdf = (u: Pick<Usuario, "email" | "papel" | "papelReal"> | null) => (!u?.email || u.papel === "dono" || u.papelReal === "dono" ? null : u.email);

export async function gerarPdfDoEstudo(conteudo: ConteudoPdf, saida: "baixar" | "blob" = "baixar"): Promise<Blob | void> {
  const c: ConteudoPdf = conteudo;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const L = 18, R = 192, W = R - L, FIM = 272;
  let y = 0;
  const hoje = new Date().toLocaleDateString("pt-BR");
  const cor = (t?: string): [number, number, number] => (t === "bom" ? VERDE : t === "ruim" ? VERMELHO : t === "atencao" ? LARANJA : TEXTO);

  // fontes do Canva; se não carregarem, o PDF sai com a Helvetica (sem quebrar a exportação)
  const [capa, pino, saira, open, openNegrito] = await Promise.all([comoDados(capaUrl), comoDados(pinoUrl), comoDados(sairaUrl), comoDados(openUrl), comoDados(openNegritoUrl)]);
  let TIT = "helvetica", CORPO = "helvetica";
  try {
    if (saira) { doc.addFileToVFS("Saira.ttf", base64(saira)!); doc.addFont("Saira.ttf", "Saira", "normal"); TIT = "Saira"; }
    if (open && openNegrito) {
      doc.addFileToVFS("OpenSans.ttf", base64(open)!); doc.addFont("OpenSans.ttf", "OpenSans", "normal");
      doc.addFileToVFS("OpenSansB.ttf", base64(openNegrito)!); doc.addFont("OpenSansB.ttf", "OpenSans", "bold");
      CORPO = "OpenSans";
    }
  } catch { TIT = "helvetica"; CORPO = "helvetica"; }
  // a Helvetica do PDF não tem o sinal de menos tipográfico (−); a Open Sans tem, mas o hífen funciona nas duas
  const t = (s: string) => s.replace(/−/g, "-");
  const fonte = (tipo: "tit" | "corpo" | "negrito", tam: number) => { doc.setFont(tipo === "tit" ? TIT : CORPO, tipo === "negrito" ? "bold" : tipo === "tit" && TIT === "helvetica" ? "bold" : "normal"); doc.setFontSize(tam); };

  const rodape = () => {
    doc.setDrawColor(190, 190, 190); doc.setLineWidth(0.3); doc.line(L, 281, R, 281); doc.setLineWidth(0.2);
    fonte("corpo", 8.5); doc.setTextColor(150, 150, 150);
    doc.text("World Gym Brasil | Departamento de Expansão", L + 2, 288);
  };
  const topo = () => { y = 22; };
  const novaPagina = () => { doc.addPage(); topo(); };
  const cabe = (h: number) => { if (y + h > FIM) novaPagina(); };
  // alvo vermelho (como o ícone dos títulos do Canva) + título condensado
  const titulo = (s: string, tam = 22) => {
    cabe(18);
    const cx = L + 3.2, cy = y + 1.2;
    doc.setDrawColor(...VERMELHO); doc.setFillColor(...VERMELHO);
    doc.setLineWidth(0.9); doc.circle(cx, cy, 3, "S"); doc.setLineWidth(0.6); doc.circle(cx, cy, 1.7, "S"); doc.circle(cx, cy, 0.55, "F"); doc.setLineWidth(0.2);
    // título longo (o endereço do ponto) diminui um pouco e, se ainda não couber, quebra em linhas: nunca sai cortado na margem
    let tm = tam; fonte("tit", tm);
    while (tm > tam * 0.8 && doc.getTextWidth(t(s)) > R - L - 9) { tm -= 1; fonte("tit", tm); }
    const ls = doc.splitTextToSize(t(s), R - L - 9) as string[], lh = tm * 0.42;
    doc.setTextColor(10, 10, 10); doc.text(ls, L + 9, y + 3.6, { lineHeightFactor: 1.15 });
    y += 11 + (ls.length - 1) * lh;
  };
  const nota = (s: string) => {
    fonte("corpo", 9.5);
    const ls = doc.splitTextToSize(t(s), W - 6); const h = ls.length * 4.6 + 4; cabe(h + 2);
    doc.setFillColor(...ROSA); doc.setDrawColor(...ROSA_BORDA); doc.rect(L, y, W, h, "FD");
    doc.setTextColor(...TEXTO); doc.text(ls, L + 3, y + 5); y += h + 4;
  };
  // imagem sem distorcer: ocupa a largura e, se for alta demais, diminui mantendo a proporção (centralizada)
  const medida = (f: Figura | undefined, altMax: number) => {
    if (!f?.dados) return { w: 0, h: 0 };
    let w = W, h = W * 0.6;
    try { const p = doc.getImageProperties(f.dados); h = (W * p.height) / p.width; } catch { /* mantém 0,6 */ }
    if (h > altMax) { w = (w * altMax) / h; h = altMax; }
    return { w, h };
  };
  const figura = (f: Figura | undefined, altMax = 120) => {
    if (!f?.dados) return;
    const { w, h } = medida(f, altMax);
    cabe(h + (f.legenda ? 9 : 4));
    const x = L + (W - w) / 2;
    doc.addImage(f.dados, f.dados.startsWith("data:image/png") ? "PNG" : "JPEG", x, y, w, h, undefined, "FAST");
    doc.setDrawColor(...VERMELHO); doc.setLineWidth(0.5); doc.rect(x, y, w, h); doc.setLineWidth(0.2); y += h + 2;
    if (f.legenda) { fonte("corpo", 8); doc.setTextColor(...CINZA); const ls = doc.splitTextToSize(t(f.legenda), W); doc.text(ls, L, y + 3); y += ls.length * 3.6 + 3; }
    y += 3;
  };

  const destaques = (ds?: { valor: string; rotulo: string }[]) => {
    if (!ds?.length) return;
    const n = ds.length, lw = W / n; cabe(30);
    ds.forEach((d, j) => {
      const cx = L + lw * j + lw / 2;
      doc.setDrawColor(...ROSA_BORDA); doc.setFillColor(255, 255, 255); doc.rect(L + lw * j + 1.5, y, lw - 3, 27, "FD");
      fonte("tit", 28); doc.setTextColor(...VERMELHO); doc.text(t(d.valor), cx, y + 12.5, { align: "center" });
      fonte("corpo", 8.5); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(t(d.rotulo), lw - 8), cx, y + 18.5, { align: "center" });
    });
    y += 31;
  };
  // legenda de cores em duas colunas
  const legenda = (itens?: { cor: string; texto: string }[]) => {
    if (!itens?.length) return;
    const metade = Math.ceil(itens.length / 2); cabe(metade * 5.5 + 3);
    itens.forEach((it, k) => {
      const col = k < metade ? 0 : 1, lin = k < metade ? k : k - metade, x = L + col * (W / 2), yy = y + lin * 5.5;
      const hex = it.cor.replace("#", ""), rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      doc.setFillColor(...rgb); doc.rect(x, yy, 3.6, 3.6, "F");
      fonte("corpo", 8.8); doc.setTextColor(...TEXTO); doc.text(t(it.texto), x + 5.5, yy + 3);
    });
    y += metade * 5.5 + 3;
  };

  const rgb = (hex: string) => { const h = hex.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number]; };
  // análise escrita: texto corrido e justificado, sem caixa (padrão do Canva); a caixa rosada fica só para o destaque (nota)
  const textoAnalise = (ps?: string[]) => {
    if (!ps?.length) return;
    const lh = 4.7;
    ps.forEach((p, i) => {
      fonte("corpo", 9.8);
      const ls = doc.splitTextToSize(t(p), W) as string[];
      ls.forEach((l, k) => {
        if (y + lh > FIM) novaPagina();
        fonte("corpo", 9.8); doc.setTextColor(...TEXTO);
        doc.text(l, L, y + 3.6, k === ls.length - 1 ? undefined : { align: "justify", maxWidth: W });
        y += lh;
      });
      y += i < ps.length - 1 ? 2.6 : 3.5;
    });
  };
  // lista com marcador (como no Objetivo e na Metodologia do Canva)
  const lista = (itens?: string[]) => {
    if (!itens?.length) return;
    for (const it of itens) {
      fonte("corpo", 9.8);
      const ls = doc.splitTextToSize(t(it), W - 7) as string[];
      cabe(ls.length * 4.7 + 1);
      doc.setFillColor(...TEXTO); doc.circle(L + 2, y + 2.4, 0.8, "F");
      doc.setTextColor(...TEXTO); doc.text(ls, L + 6, y + 3.6); y += ls.length * 4.7 + 1;
    }
    y += 3;
  };
  // faixa vermelha com o texto em caixa alta (como a da Conclusão do Canva)
  const faixaVermelha = (txt?: string) => {
    if (!txt) return;
    cabe(12);
    doc.setFillColor(...VERMELHO); doc.rect(L, y, W, 8.5, "F");
    fonte("negrito", 9.5); doc.setTextColor(255, 255, 255); doc.text(t(txt).toUpperCase(), L + 3, y + 5.7); y += 12;
  };
  // gráfico de rosca (fatias em polígonos) com a legenda e o percentual ao lado
  const rosca = (g: Extract<Grafico, { tipo: "rosca" }>) => {
    const total = g.fatias.reduce((a, f) => a + Math.max(0, f.valor), 0);
    if (!total) return;
    const alto = Math.max(56, g.fatias.length * 7 + 10);
    cabe(alto + (g.titulo ? 7 : 0));
    if (g.titulo) { fonte("negrito", 10); doc.setTextColor(...TEXTO); doc.text(t(g.titulo), L, y + 3.5); y += 7; }
    const cx = L + 30, cy = y + alto / 2, ro = 26, ri = 15.5;
    let a0 = -Math.PI / 2;
    for (const f of g.fatias) {
      if (f.valor <= 0) continue;
      const a1 = a0 + (f.valor / total) * Math.PI * 2, n = Math.max(4, Math.ceil(((a1 - a0) / (Math.PI * 2)) * 90));
      const pts: [number, number][] = [];
      for (let k = 0; k <= n; k++) { const a = a0 + ((a1 - a0) * k) / n; pts.push([cx + ro * Math.cos(a), cy + ro * Math.sin(a)]); }
      for (let k = n; k >= 0; k--) { const a = a0 + ((a1 - a0) * k) / n; pts.push([cx + ri * Math.cos(a), cy + ri * Math.sin(a)]); }
      const rel = pts.slice(1).map((p, k) => [p[0] - pts[k][0], p[1] - pts[k][1]]);
      doc.setFillColor(...rgb(f.cor)); doc.setDrawColor(255, 255, 255); doc.setLineWidth(0.5);
      doc.lines(rel, pts[0][0], pts[0][1], [1, 1], "FD", true);
      a0 = a1;
    }
    doc.setLineWidth(0.2);
    if (g.centro) { fonte("tit", 15); doc.setTextColor(...TEXTO); doc.text(t(g.centro), cx, cy + 1.5, { align: "center" }); }
    if (g.rotuloCentro) { fonte("corpo", 7); doc.setTextColor(...CINZA); doc.text(t(g.rotuloCentro), cx, cy + 6, { align: "center" }); }
    // legenda
    const lx = L + 66, passo = 7, ly0 = cy - ((g.fatias.length - 1) * passo) / 2;
    g.fatias.forEach((f, k) => {
      const yy = ly0 + k * passo;
      doc.setFillColor(...rgb(f.cor)); doc.circle(lx + 1.8, yy - 1.2, 1.8, "F");
      fonte("corpo", 9.5); doc.setTextColor(...TEXTO); doc.text(t(f.rotulo), lx + 6, yy);
      fonte("negrito", 9.5); doc.text(`${((f.valor / total) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`, R, yy, { align: "right" });
    });
    y += alto + 3;
  };
  // barras horizontais com o valor escrito na ponta
  const barras = (g0: Extract<Grafico, { tipo: "barras" }>) => {
    const g = { ...g0, itens: g0.itens.filter((i) => Number.isFinite(i.valor) && i.valor >= 0) };
    if (!g.itens.length) return;
    const mx = Math.max(...g.itens.map((i) => i.valor), 1e-9), h = 6.2, gap = 2.4;
    cabe(g.itens.length * (h + gap) + (g.titulo ? 9 : 3));
    if (g.titulo) { fonte("negrito", 10); doc.setTextColor(...TEXTO); doc.text(t(g.titulo), L, y + 3.5); y += 8; }
    const lx = L + 42, lw = W - 42 - 30;
    for (const it of g.itens) {
      fonte("corpo", 9); doc.setTextColor(...TEXTO); doc.text(t(it.rotulo), L, y + h - 1.6);
      doc.setFillColor(...(it.destaque ? VERMELHO : ([214, 217, 224] as [number, number, number]))); doc.rect(lx, y, Math.max(0.6, (it.valor / mx) * lw), h, "F");
      fonte(it.destaque ? "negrito" : "corpo", 9); doc.text(t(it.texto), lx + (it.valor / mx) * lw + 2, y + h - 1.6);
      y += h + gap;
    }
    y += 2;
  };
  // quadro de calor: uma linha por dia, uma coluna por hora; do branco ao vermelho da marca pelo valor (relativo ao maior do quadro)
  const quadro = (g: Extract<Grafico, { tipo: "quadro" }>) => {
    if (!g.linhas.length || !g.colunas.length) return;
    cabe(alturaQuadro(g));
    if (g.titulo) { fonte("negrito", 10); doc.setTextColor(...TEXTO); doc.text(t(g.titulo), L, y + 3.5); y += 8; } else y += 2;
    const lw = 12, cw = (W - lw) / g.colunas.length, mx = Math.max(1e-9, ...g.valores.flat().filter(Number.isFinite));
    fonte("corpo", 7); doc.setTextColor(...CINZA);
    g.colunas.forEach((c, j) => { if (c) doc.text(t(c), L + lw + j * cw + cw / 2, y + 3, { align: "center" }); });
    y += 5;
    g.linhas.forEach((rot, i) => {
      fonte("corpo", 8); doc.setTextColor(...TEXTO); doc.text(t(rot), L, y + CEL_QUADRO - 1.8);
      g.colunas.forEach((_, j) => {
        const v = Math.max(0, Math.min(1, (g.valores[i]?.[j] ?? 0) / mx));
        const cor = [0, 1, 2].map((k) => Math.round(255 + (VERMELHO[k] - 255) * v)) as [number, number, number];
        doc.setFillColor(...(v > 0 ? cor : ([246, 246, 248] as [number, number, number]))); doc.rect(L + lw + j * cw + 0.25, y + 0.25, cw - 0.5, CEL_QUADRO - 0.5, "F");
      });
      y += CEL_QUADRO;
    });
    if (g.nota) { fonte("corpo", 7.5); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(t(g.nota), W)[0], L, y + 4); y += 7; } else y += 2;
    y += 2;
  };
  // tabela compacta (em blocos lado a lado)
  const tabela = (tb: NonNullable<Secao["tabela"]>) => {
    const blocos = Math.max(1, tb.blocos ?? 1), gapB = 6, bw = (W - gapB * (blocos - 1)) / blocos;
    const fr = tb.larguras ?? tb.colunas.map(() => 1), soma = fr.reduce((a, b) => a + b, 0), cw = fr.map((x) => (x / soma) * bw);
    const porBloco = Math.ceil(tb.linhas.length / blocos), hl = 5.2;
    // a última coluna vai à direita só quando é número (km, %, contagem)
    const numerica = tb.linhas.length > 0 && tb.linhas.every((l) => /^[\d.,%\s\u2212-]*$/.test(l[l.length - 1] ?? ""));
    const caber = (s: string, larg: number) => cortarParaCaber(s, larg, (x) => doc.getTextWidth(x));
    const cab = () => {
      for (let b = 0; b < blocos; b++) {
        const x0 = L + b * (bw + gapB);
        doc.setFillColor(...VERMELHO); doc.rect(x0, y, bw, 6.4, "F");
        doc.setTextColor(255, 255, 255);
        let x = x0; tb.colunas.forEach((c, j) => {
          const dir = numerica && j === tb.colunas.length - 1 && j > 0;
          // título largo demais para a coluna fica com letra menor, sem encostar no título ao lado
          fonte("negrito", 8); const larg = doc.getTextWidth(t(c)), espaco = cw[j] - 3;
          if (larg > espaco) fonte("negrito", Math.max(6, (8 * espaco) / larg));
          doc.text(t(c), dir ? x + cw[j] - 1.5 : x + 1.5, y + 4.4, dir ? { align: "right" } : undefined); x += cw[j];
        });
      }
      y += 7.4;
    };
    let i = 0;
    while (i < porBloco) {
      const cabem = Math.max(1, Math.floor((FIM - y - 8) / hl));
      // começa a tabela só se couberem 3 linhas, ou todas as que faltam quando são menos de 3 (a tabela de 1 linha da Canibalização ia
      // sozinha para a página seguinte: o mapa encolhe para a reserva de 1 linha, e aqui se exigia espaço para 3)
      if (cabem < Math.min(3, porBloco - i)) { novaPagina(); continue; }
      cab();
      const fim = Math.min(porBloco, i + cabem);
      for (let r = i; r < fim; r++) {
        for (let b = 0; b < blocos; b++) {
          const linha = tb.linhas[b * porBloco + r];
          if (!linha) continue;
          const x0 = L + b * (bw + gapB);
          if (r % 2) { doc.setFillColor(248, 249, 251); doc.rect(x0, y - 0.2, bw, hl, "F"); }
          fonte("corpo", 8); doc.setTextColor(...TEXTO);
          let x = x0;
          linha.forEach((c, j) => {
            const dir = numerica && j === linha.length - 1 && j > 0;
            const txt = dir ? t(c) : caber(t(c), cw[j] - 3);
            doc.text(txt, dir ? x + cw[j] - 1.5 : x + 1.5, y + 3.5, dir ? { align: "right" } : undefined); x += cw[j];
          });
        }
        y += hl;
      }
      i = fim;
      if (i < porBloco) novaPagina();
    }
    y += 3;
  };

  // capa: a imagem da capa do Canva e, por cima, o pino + tipo do estudo e o subtítulo em vermelho
  const temCapa = Boolean(c.capa);
  if (c.capa) {
    if (capa) doc.addImage(capa, "JPEG", 0, 0, 210, 297, undefined, "FAST");
    else { fonte("tit", 40); doc.setTextColor(10, 10, 10); doc.text("Estudo de Geomarketing", 105, 66, { align: "center" }); doc.setFillColor(...VERMELHO); doc.rect(90, 77, 30, 1, "F"); }
    fonte("corpo", 25); doc.setTextColor(...CINZA_CAPA);
    const linha = t(c.capa.linha), lw = doc.getTextWidth(linha), pw = pino ? 9.5 : 0, gap = pino ? 2.5 : 0;
    const x0 = 105 - (lw + pw + gap) / 2;
    if (pino) doc.addImage(pino, "PNG", x0, 92.5, pw, pw * (106 / 87), undefined, "FAST");
    doc.text(linha, x0 + pw + gap, 103.5);
    fonte("negrito", 13.5); doc.setTextColor(...VERMELHO);
    doc.text(doc.splitTextToSize(t(c.capa.subtitulo), 170), 105, 116, { align: "center" });
    fonte("corpo", 9.5); doc.setTextColor(...CINZA); doc.text(hoje, 105, 147, { align: "center" });
    novaPagina();
  } else topo();

  for (let i = 0; i < c.paginas.length; i++) {
    const p = c.paginas[i];
    if (i > 0) novaPagina();
    titulo(p.titulo, 26);
    if (p.subtitulo) { fonte("corpo", 10); doc.setTextColor(...CINZA); doc.text(t(p.subtitulo), L, y); y += 7; } else y += 2;
    if (p.faixa) {
      const fundo = p.faixa.tom === "bom" ? VERDE : p.faixa.tom === "atencao" ? LARANJA : VERMELHO;
      doc.setFillColor(...fundo); doc.rect(L, y, W, 9, "F");
      fonte("negrito", 10); doc.setTextColor(255, 255, 255); doc.text(t(p.faixa.texto).toUpperCase(), L + 3, y + 6); y += 13;
    }
    figura(p.foto ?? (i === 0 && c.foto ? { dados: c.foto, legenda: c.legendaFoto } : undefined), ALT_FOTO_MAPA);
    destaques(p.destaques);
    if (p.frase) nota(p.frase);
    textoAnalise(p.texto);
    lista(p.lista);
    if (p.destaque) nota(p.destaque);
    if (p.grafico?.tipo === "rosca") rosca(p.grafico); else if (p.grafico?.tipo === "barras") barras(p.grafico); else if (p.grafico?.tipo === "quadro") quadro(p.grafico);
    const n = p.numeros, larg = (W - 3 * 3) / 4;
    for (let k = 0; k < n.length; k += 4) {
      cabe(20);
      n.slice(k, k + 4).forEach((x, j) => {
        const bx = L + j * (larg + 3);
        doc.setDrawColor(...LINHA); doc.setFillColor(248, 249, 251); doc.roundedRect(bx, y, larg, 18, 2, 2, "FD");
        fonte("corpo", 7.5); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(t(x.rotulo), larg - 4)[0], bx + 2.5, y + 5);
        fonte("negrito", 12); doc.setTextColor(...TEXTO); doc.text(t(x.valor), bx + 2.5, y + 11.5);
        if (x.nota) { fonte("corpo", 7); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(t(x.nota), larg - 4)[0], bx + 2.5, y + 15.5); }
      });
      y += 22;
    }
    for (const s of p.secoes) {
      if (s.novaPagina) novaPagina(); else y += 3;
      // título não fica sozinho no pé da página: precisa caber junto com o mapa (ou com a primeira linha)
      cabe(14 + (s.foto?.dados ? medida(s.foto, s.altFoto ?? ALT_FOTO_MAPA).h + 9 : 10));
      if (s.titulo) titulo(s.titulo);
      faixaVermelha(s.faixa);
      textoAnalise(s.texto);
      lista(s.lista);
      // o mapa diminui o necessário para os números, o gráfico e a tabela da seção caberem na mesma página (pedido do dono, 23/11/2026: o gráfico
      // de Domicílios ia sozinho para a página seguinte); nunca abaixo de 80 mm
      const todosGraficos = [s.grafico, ...(s.graficos ?? [])].filter((g): g is Grafico => !!g);
      const alturaGrafico = (g: Grafico) => (g.tipo === "rosca" ? Math.max(56, g.fatias.length * 7 + 10) + 3 + (g.titulo ? 7 : 0) : g.tipo === "quadro" ? alturaQuadro(g) : g.itens.length * 8.6 + 2 + (g.titulo ? 9 : 3));
      fonte("corpo", 8.5);
      const altParagrafo = s.paragrafo ? (doc.splitTextToSize(t(s.paragrafo), W) as string[]).length * 4 + 2 : 0;
      const depois = altParagrafo + (s.destaques?.length ? 31 : 0) + (s.legenda?.length ? Math.ceil(s.legenda.length / 2) * 5.5 + 3 : 0)
        + todosGraficos.reduce((a, g) => a + alturaGrafico(g), 0)
        // a tabela da seção também fica na mesma página (Base de Clientes: a tabela de bairros ia sozinha para a página seguinte)
        + (s.tabela ? 7.4 + Math.ceil(s.tabela.linhas.length / Math.max(1, s.tabela.blocos ?? 1)) * 5.2 + 3 : 0);
      // altura real da legenda do mapa (uma ou mais linhas), mais uma folga de 4 mm: com a estimativa fixa de 12 mm, a rosca ia para a página seguinte
      // quando a legenda tinha duas linhas (visto no PDF de Domicílios, 24/11/2026)
      const altLegendaFoto = s.foto?.legenda ? (fonte("corpo", 8), (doc.splitTextToSize(t(s.foto.legenda), W) as string[]).length * 3.6 + 8) : 7;
      const cabeAte = FIM - y - depois - altLegendaFoto - 4;
      figura(s.foto, depois && cabeAte >= 70 ? Math.min(s.altFoto ?? ALT_FOTO_MAPA, cabeAte) : s.altFoto ?? ALT_FOTO_MAPA);
      legenda(s.legenda);
      destaques(s.destaques);
      for (const g of todosGraficos) { if (g.tipo === "rosca") rosca(g); else if (g.tipo === "quadro") quadro(g); else barras(g); }
      let paragrafo = s.paragrafo;
      if (s.tabela?.ajustar && (s.tabela.blocos ?? 1) === 1) {
        const cabem = Math.max(5, Math.floor((FIM - y - 7.4 - 3 - altParagrafo - 1) / 5.2));
        const linhas = s.tabela.linhas.slice(0, cabem);
        tabela({ ...s.tabela, linhas });
        paragrafo = paragrafo?.replace("{n}", linhas.length.toLocaleString("pt-BR"));
      } else if (s.tabela) tabela(s.tabela);
      fonte("corpo", 9.5);
      for (const l of s.linhas) {
        const ls = doc.splitTextToSize(t(l.texto), l.valor ? W - 45 : W);
        cabe(ls.length * 4.8 + 2);
        fonte("corpo", 9.5); doc.setTextColor(...cor(l.tom)); doc.text(ls, L, y + 3.6);
        if (l.valor) { fonte("negrito", 9.5); doc.setTextColor(...TEXTO); doc.text(t(l.valor), R, y + 3.6, { align: "right" }); }
        y += ls.length * 4.8 + 1; doc.setDrawColor(...LINHA); doc.line(L, y, R, y); y += 1;
      }
      if (paragrafo) {
        fonte("corpo", 8.5); doc.setTextColor(...CINZA);
        // a nota da seção fica na mesma página da tabela (pedido do dono, 30/11/2026: a nota de Modalidades Procuradas ia sozinha para a
        // página seguinte): pode descer até perto da linha do rodapé e, se ainda faltar espaço, usa letra um pouco menor
        const LIMITE_NOTA = 279;
        let lh = 4, ls = doc.splitTextToSize(t(paragrafo), W) as string[];
        if (y + ls.length * lh + 2 > LIMITE_NOTA) { fonte("corpo", 7.5); lh = 3.4; ls = doc.splitTextToSize(t(paragrafo), W) as string[]; }
        if (y + ls.length * lh + 2 > LIMITE_NOTA) { novaPagina(); fonte("corpo", 8.5); lh = 4; ls = doc.splitTextToSize(t(paragrafo), W) as string[]; }
        doc.setTextColor(...CINZA); doc.text(ls, L, y + 3.5); y += ls.length * lh + 2;
      }
      if (s.nota) { y += 2; nota(s.nota); }
    }
  }
  if (c.comparacao) {
    novaPagina(); titulo("Comparação dos pontos");
    figura(c.fotoComparacao, ALT_FOTO_MAPA);
    const cols = c.comparacao.colunas, lw = W / cols.length;
    doc.setFillColor(...VERMELHO); doc.rect(L, y, W, 8, "F");
    fonte("negrito", 8.5); doc.setTextColor(255, 255, 255);
    cols.forEach((s, j) => doc.text(doc.splitTextToSize(t(s), lw - 2)[0], L + j * lw + 1.5, y + 5.4)); y += 10;
    fonte("corpo", 9); doc.setTextColor(...TEXTO);
    for (const linha of c.comparacao.linhas) {
      const alturas = linha.map((s) => doc.splitTextToSize(t(s), lw - 2).length);
      const h = Math.max(...alturas) * 4.4 + 2; cabe(h);
      fonte("corpo", 9); doc.setTextColor(...TEXTO);
      linha.forEach((s, j) => doc.text(doc.splitTextToSize(t(s), lw - 2), L + j * lw + 1.5, y + 3.5));
      y += h; doc.setDrawColor(...LINHA); doc.line(L, y, R, y); y += 1;
    }
  }
  // fotos da região: a primeira grande (de frente para o lugar) e as outras lado a lado, cada uma com a legenda embaixo
  for (const fr of c.fotosDaRegiao ?? []) {
    novaPagina(); titulo(fr.titulo, 26);
    if (fr.subtitulo) { fonte("corpo", 10); doc.setTextColor(...CINZA); doc.text(t(fr.subtitulo), L, y); y += 7; } else y += 2;
    const [primeira, ...outras] = fr.fotos.filter((f) => f.dados);
    if (primeira) figura(primeira, 112);
    if (outras.length) {
      const gap = 4, n = Math.min(3, outras.length), w = (W - gap * (n - 1)) / n, h = w * 0.625;
      cabe(h + 10);
      outras.slice(0, 3).forEach((f, j) => {
        const x = L + j * (w + gap);
        doc.addImage(f.dados!, "JPEG", x, y, w, h, undefined, "FAST");
        doc.setDrawColor(...VERMELHO); doc.setLineWidth(0.5); doc.rect(x, y, w, h); doc.setLineWidth(0.2);
        if (f.legenda) { fonte("corpo", 8); doc.setTextColor(...CINZA); doc.text(doc.splitTextToSize(t(f.legenda), w), x, y + h + 4); }
      });
      y += h + 10;
    }
    nota(fr.nota);
  }
  // rodapé e número da página (a capa do Canva já tem o rodapé dela e não leva número)
  const total = doc.getNumberOfPages(), primeira = temCapa ? 2 : 1;
  for (let i = primeira; i <= total; i++) {
    doc.setPage(i); rodape();
    fonte("corpo", 8.5); doc.setTextColor(150, 150, 150); doc.text(`${i - primeira + 1} de ${total - primeira + 1}`, R, 288, { align: "right" });
  }
  const email = marcaDoPdf(getUsuario());
  if (email) {
    const agora = new Date(), dia = agora.toLocaleDateString("pt-BR"), hora = agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    for (let i = 1; i <= doc.getNumberOfPages(); i++) {
      doc.setPage(i);
      fonte("corpo", 8); doc.setTextColor(120, 124, 132);
      const linha = `Exportado por ${email} em ${dia} às ${hora}`, larg = doc.getTextWidth(linha);
      // fundo branco: na capa a linha cai em cima da imagem
      doc.setFillColor(255, 255, 255); doc.rect(105 - larg / 2 - 2, 290.3, larg + 4, 4.4, "F");
      doc.text(linha, 105, 293.5, { align: "center" });
      doc.saveGraphicsState();
      doc.setGState(doc.GState({ opacity: 0.16 })); fonte("negrito", 11); doc.setTextColor(60, 60, 60);
      const meio = `${email} · ${dia} ${hora}`, m = doc.getTextWidth(meio) / 2, a = (35 * Math.PI) / 180;
      doc.text(meio, 105 - m * Math.cos(a), 148.5 + m * Math.sin(a), { angle: 35 });
      doc.restoreGraphicsState();
    }
  }
  if (saida === "blob") return doc.output("blob");
  doc.save(c.arquivo);
}

/** Nome de arquivo legível, o mesmo do estudo ("Unidade Jataí 3.pdf"): só tira o que o sistema de arquivos não aceita. */
export const nomeLegivelDoArquivo = (nome: string, padrao = "estudo-de-ponto") => {
  const limpo = nome.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "-").replace(/\s+/g, " ").replace(/^[\s.-]+|[\s.-]+$/g, "").slice(0, 80).trim();
  return `${limpo || padrao}.pdf`;
};
/** Nome de arquivo sem acento nem espaço. */
export const nomeDoArquivo = (base: string) => `${base.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/(^-|-$)/g, "").toLowerCase()}.pdf`;
