import { useEffect, useMemo, useRef, useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Pilula } from "@/components/ui/pilula";
import { toast } from "@/hooks/use-toast";
import { Select } from "@/components/ui/select";
import { ALTURA, LARGURA, arteEmPdf, carregarFontes, nomeEmPdf } from "@/lib/artes";
import { DIAS_SEMANA, LINHAS_GRADE, MAX_LINHAS_GRADE, MODELOS, diasDaGrade, lerGrade, linhaGradeVazia, type LinhaGrade, type Valores } from "@/lib/artesModelos";
import { baixarManual, carregarManuais, logosPorUnidade, nomesDaLogoDe, type UnidadeLogos } from "@/lib/manuais";
import { registrarExportacao } from "@/lib/atividade";
import { cn } from "@/lib/utils";
import { unidadesProprias } from "@/lib/auth";

const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();

const campo = "mt-1 h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring";

type LogoPronta = { img: ImageBitmap; w: number; h: number };

/** Tira a margem transparente em volta da logo, para ela ocupar o tamanho que a arte reserva. */
async function recortarMargens(img: ImageBitmap): Promise<LogoPronta> {
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { img, w: img.width, h: img.height };
  ctx.drawImage(img, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) if (data[(y * width + x) * 4 + 3] > 24) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < x0 || y1 < y0) return { img, w: img.width, h: img.height };
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const rec = await createImageBitmap(c, x0, y0, w, h);
  return { img: rec, w, h };
}
const logosBaixadas = new Map<string, Promise<LogoPronta | null>>();

/** A logo branca da unidade (a horizontal, se existir), já pronta para desenhar. Cada logo é baixada uma vez só. */
function logoBranca(u: UnidadeLogos | undefined): Promise<LogoPronta | null> {
  const l = u?.logos.find((x) => x.cor === "branca" && x.forma === "horizontal") ?? u?.logos.find((x) => x.cor === "branca");
  if (!l) return Promise.resolve(null);
  let p = logosBaixadas.get(l.manual.id);
  if (!p) {
    p = baixarManual(l.manual).then(createImageBitmap).then(recortarMargens);
    p.catch(() => logosBaixadas.delete(l.manual.id)); // se falhar, tenta de novo na próxima vez
    logosBaixadas.set(l.manual.id, p);
  }
  return p;
}

/** Marketing > Artes e avisos: o gestor escolhe o modelo, preenche os campos e baixa a arte pronta (sem editor). */
export function ArtesAvisosTab() {
  const [unidades, setUnidades] = useState<UnidadeLogos[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [modeloId, setModeloId] = useState(MODELOS[0].id);
  const modelo = MODELOS.find((m) => m.id === modeloId) ?? MODELOS[0];
  const [valores, setValores] = useState<Record<string, Valores>>(() => Object.fromEntries(MODELOS.map((m) => [m.id, m.inicial])));
  const v = valores[modelo.id];
  const [visiveis, setVisiveis] = useState(4); // blocos de horário mostrados na grade (os preenchidos aparecem sempre)
  const [formatos, setFormatos] = useState<Record<string, string>>({});
  const formato = modelo.formatos?.find((f) => f.id === formatos[modelo.id]) ?? modelo.formatos?.[0];
  const largura = formato?.w ?? LARGURA, altura = formato?.h ?? ALTURA;
  const [logo, setLogo] = useState<{ img: ImageBitmap; w: number; h: number } | null>(null);
  const [globo, setGlobo] = useState<HTMLImageElement | null>(null);
  const [fundoGrade, setFundoGrade] = useState<HTMLImageElement | null>(null);
  const [fundoCardapio, setFundoCardapio] = useState<HTMLImageElement | null>(null);
  const [joe, setJoe] = useState<HTMLImageElement | null>(null);
  const [mega, setMega] = useState<HTMLImageElement | null>(null);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let vivo = true;
    carregarManuais().then((d) => { if (vivo) setUnidades(logosPorUnidade(d.arquivos)); }).catch((e: Error) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setGlobo(i); i.src = `${import.meta.env.BASE_URL}globo-wg.png`; }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setFundoGrade(i); i.src = `${import.meta.env.BASE_URL}fundo-grade.jpg`; }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setFundoCardapio(i); i.src = `${import.meta.env.BASE_URL}fundo-cardapio.jpg`; }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setJoe(i); i.src = `${import.meta.env.BASE_URL}joe-wg.png`; }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setMega(i); i.src = `${import.meta.env.BASE_URL}megafone-3d.png`; }, []);

  // Quem tem acesso só a algumas unidades usa só essas; a primeira já vem escolhida. Dono e Master veem todas.
  const proprias = unidadesProprias();
  const lista = useMemo(() => {
    if (!unidades) return null;
    if (proprias === null) return unidades;
    const meus = new Set(proprias.flatMap(nomesDaLogoDe)); // o nome da logo nos Manuais nem sempre é igual ao do acesso
    return unidades.filter((u) => meus.has(semAcento(u.unidade)));
  }, [unidades, proprias]);
  // Com a lista pronta, já baixa as logos em segundo plano (duas por vez) para a prévia aparecer na hora ao escolher a unidade.
  useEffect(() => {
    if (!lista) return;
    let vivo = true;
    const fila = [...lista];
    const trabalhador = async () => { for (let u = fila.shift(); u && vivo; u = fila.shift()) await logoBranca(u).catch(() => null); };
    void trabalhador(); void trabalhador();
    return () => { vivo = false; };
  }, [lista]);
  const unica = proprias !== null && lista?.length === 1;
  const unidade = String(v.unidade ?? "");
  useEffect(() => {
    if (!lista || proprias === null || !lista.length) return;
    setValores((t) => {
      let mudou = false;
      const novo = { ...t };
      for (const m of MODELOS) {
        if (m.campos.some((c) => c.tipo === "unidade") && !lista.some((u) => u.unidade === String(t[m.id].unidade ?? ""))) { novo[m.id] = { ...t[m.id], unidade: lista[0].unidade }; mudou = true; }
      }
      return mudou ? novo : t;
    });
  }, [lista, proprias]);
  const daUnidade = useMemo(() => unidades?.find((u) => u.unidade === unidade), [unidades, unidade]);
  useEffect(() => {
    let vivo = true;
    setLogo(null);
    logoBranca(daUnidade).then((l) => vivo && setLogo(l)).catch(() => vivo && setLogo(null));
    return () => { vivo = false; };
  }, [daUnidade]);

  // Redesenha a prévia a cada mudança.
  useEffect(() => {
    const c = tela.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    let vivo = true;
    void carregarFontes().then(() => { if (vivo) modelo.desenhar(ctx, v, { logo: logo?.img ?? null, logoTam: logo ? { w: logo.w, h: logo.h } : undefined, globo, joe, joeTam: joe ? { w: joe.naturalWidth, h: joe.naturalHeight } : undefined, megafone: mega, megafoneTam: mega ? { w: mega.naturalWidth, h: mega.naturalHeight } : undefined, fundoGrade, fundoCardapio }); });
    return () => { vivo = false; };
  }, [modelo, v, logo, globo, joe, mega, fundoGrade, fundoCardapio, largura, altura]);

  const falta = modelo.falta(v);
  // A unidade vale para todos os modelos: escolher uma vez já deixa a logo certa em cada um.
  const mudar = (id: string, valor: string | boolean) => setValores((t) => id === "unidade"
    ? Object.fromEntries(MODELOS.map((m) => [m.id, m.campos.some((c) => c.tipo === "unidade") ? { ...t[m.id], unidade: valor, ...("outroLocal" in t[m.id] ? { outroLocal: "" } : {}) } : t[m.id]]))
    : { ...t, [modelo.id]: { ...t[modelo.id], [id]: valor } });
  const baixar = async (tipo: "png" | "pdf") => {
    const c = tela.current;
    if (!c) return;
    const png = modelo.arquivo(v, formato?.id);
    try {
      const b = tipo === "pdf" ? await arteEmPdf(c) : await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/png"));
      if (!b) throw new Error("arte vazia");
      const url = URL.createObjectURL(b);
      const a = document.createElement("a"); a.href = url; a.download = tipo === "pdf" ? nomeEmPdf(png) : png; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      registrarExportacao("artes", { unidade });
      toast({ title: "Arte baixada", description: a.download });
    } catch {
      toast({ title: "Não foi possível baixar a arte", description: "Tente de novo em instantes." });
    }
  };

  return (
    <section className="space-y-3">
      {erro && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p>}
      <div role="group" aria-label="Modelo da arte" className="flex flex-wrap gap-2">
        {MODELOS.map((m) => <Pilula key={m.id} ativo={m.id === modelo.id} tamanho="md" onClick={() => setModeloId(m.id)}>{m.titulo}</Pilula>)}
      </div>
      <div className="card-surface p-5 sm:p-6 min-w-0">
        <p className="mb-4 text-sm text-muted-foreground">{modelo.descricao}</p>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]">
          <div className="space-y-4">
            {modelo.formatos && modelo.formatos.length > 1 && (
              <div role="group" aria-label="Formato" className="flex flex-wrap gap-2">
                {modelo.formatos.map((f) => <Pilula key={f.id} ativo={f.id === formato?.id} onClick={() => setFormatos((t) => ({ ...t, [modelo.id]: f.id }))}>{f.rotulo}</Pilula>)}
              </div>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
            {modelo.campos.filter((c) => (!c.mostrarSe || c.mostrarSe(v)) && (!c.soRede || proprias === null)).map((c) => {
              if (c.tipo === "grade") {
                const linhas = lerGrade(v[c.id]);
                const dias = diasDaGrade(v);
                const ultimo = linhas.reduce((u, l, i) => (l.hora || l.aulas.some(Boolean) || l.profs.some(Boolean) ? i : u), -1);
                const mostrar = Math.min(linhas.length, Math.max(visiveis, ultimo + 1));
                const guardar = (novas: LinhaGrade[]) => mudar(c.id, JSON.stringify(novas));
                const salvar = (i: number, campoL: "hora" | "aulas" | "profs", d: number | null, texto: string) =>
                  guardar(linhas.map((l, j) => (j !== i ? l : campoL === "hora" ? { ...l, hora: texto } : { ...l, [campoL]: l[campoL].map((a, k) => (k === d ? texto : a)) })));
                const inp = "h-9 w-full rounded-lg border border-input bg-white px-2 text-sm";
                return (
                  <div key={c.id} className="space-y-3 sm:col-span-2">
                    <p className="text-xs text-muted-foreground">{c.rotulo}</p>
                    {linhas.slice(0, mostrar).map((l, i) => (
                      <div key={i} className="rounded-xl border border-border bg-secondary/30 p-3">
                        <div className="mb-2 flex items-center gap-2">
                          <input aria-label={`Horário do bloco ${i + 1}`} className={`${inp} w-28 font-medium`} maxLength={10} placeholder="Ex.: 07h" value={l.hora} onChange={(e) => salvar(i, "hora", null, e.target.value)} />
                          {mostrar > 1 && (
                            <Button type="button" variant="ghost" size="sm" className="ml-auto h-8 text-muted-foreground" onClick={() => { guardar(linhas.filter((_, j) => j !== i)); setVisiveis(Math.max(1, mostrar - 1)); }}>
                              <Trash2 className="h-4 w-4" aria-hidden />Remover horário
                            </Button>
                          )}
                        </div>
                        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${dias.length}, minmax(7rem, 1fr))` }}>
                          {dias.map((d) => { const di = DIAS_SEMANA.indexOf(d); return (
                            <div key={d} className="space-y-1">
                              <p className="text-[11px] font-medium text-muted-foreground">{d}</p>
                              <input aria-label={`${d}, aula, bloco ${i + 1}`} className={inp} maxLength={28} placeholder="Aula" value={l.aulas[di]} onChange={(e) => salvar(i, "aulas", di, e.target.value)} />
                              <input aria-label={`${d}, professor, bloco ${i + 1}`} className={inp} maxLength={22} placeholder="Professor" value={l.profs[di]} onChange={(e) => salvar(i, "profs", di, e.target.value)} />
                            </div>
                          ); })}
                        </div>
                      </div>
                    ))}
                    {mostrar < MAX_LINHAS_GRADE && (
                      <Button type="button" variant="outline" onClick={() => { if (mostrar >= linhas.length) guardar([...linhas, linhaGradeVazia()]); setVisiveis(mostrar + 1); }}>Adicionar horário</Button>
                    )}
                  </div>
                );
              }
              if (c.tipo === "check") return (
                <label key={c.id} className="flex items-center gap-2 text-sm text-foreground sm:col-span-2">
                  <input type="checkbox" checked={v[c.id] === true} onChange={(e) => mudar(c.id, e.target.checked)} />{c.rotulo}
                </label>
              );
              const outroEscolhido = c.outros && proprias === null ? String(v[c.outros.id] ?? "") : "";
              return (
                <label key={c.id} className={cn("block text-xs text-muted-foreground", (c.tipo === "area" || (c.tipo === "texto" && (c.max ?? 0) > 30)) && "sm:col-span-2")}>{c.rotulo}
                  {c.tipo === "unidade" && (
                    <Select className="mt-1" value={outroEscolhido || unidade} onChange={(e) => (c.outros && proprias === null && c.outros.opcoes.includes(e.target.value) ? mudar(c.outros.id, e.target.value) : (c.outros && mudar(c.outros.id, ""), mudar("unidade", e.target.value)))} disabled={!lista || unica}>
                      <option value="">{lista ? (lista.length ? "Escolha a unidade" : "Nenhuma unidade sua tem logo nos Manuais") : "Carregando…"}</option>
                      {lista?.map((u) => <option key={u.unidade} value={u.unidade}>{u.unidade}</option>)}
                      {proprias === null && c.outros?.opcoes.map((o) => <option key={o} value={o}>{o}</option>)}
                    </Select>
                  )}
                  {c.tipo === "select" && (
                    <Select className="mt-1" value={String(v[c.id] ?? "")} onChange={(e) => mudar(c.id, e.target.value)}>{c.opcoes?.map((o) => <option key={o} value={o}>{o || "Nenhum (usar a unidade)"}</option>)}</Select>
                  )}
                  {c.tipo === "texto" && <input className={campo} maxLength={c.max} placeholder={c.dica} value={String(v[c.id] ?? "")} onChange={(e) => mudar(c.id, e.target.value)} />}
                  {c.tipo === "area" && <textarea className={`${campo} h-32 py-2`} maxLength={c.max} placeholder={c.dica} value={String(v[c.id] ?? "")} onChange={(e) => mudar(c.id, e.target.value)} />}
                </label>
              );
            })}
            </div>
            {unidade && !logo && unidades && <p className="text-xs text-muted-foreground">Buscando a logo da unidade; se não vier, a arte sai só com o nome</p>}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button disabled={!!falta} onClick={() => void baixar("pdf")}><Download className="h-4 w-4" aria-hidden />Baixar PDF</Button>
              <Button variant="outline" disabled={!!falta} onClick={() => void baixar("png")}><Download className="h-4 w-4" aria-hidden />Baixar PNG</Button>
              {falta && <span role="status" className="text-xs text-muted-foreground">{falta}</span>}
            </div>
          </div>
          <figure className="min-w-0 lg:sticky lg:top-4 lg:self-start">
            <div className="rounded-2xl bg-secondary/50 p-4">
              <canvas ref={tela} width={largura} height={altura} aria-label="Prévia da arte" className="mx-auto block h-auto max-h-[calc(100vh-12rem)] w-auto max-w-full rounded-lg shadow-sm" />
            </div>
            <figcaption className="mt-2 text-center text-xs text-muted-foreground tabular-nums">{formato ? formato.rotulo : `Story (${LARGURA} × ${ALTURA})`} · a arte não é editável: para mudar, altere os campos</figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}
