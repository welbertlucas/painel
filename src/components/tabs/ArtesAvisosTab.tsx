import { useEffect, useMemo, useRef, useState } from "react";
import { Download } from "lucide-react";
import { ChartCard } from "@/components/ChartCard";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ALTURA, LARGURA, carregarFontes } from "@/lib/artes";
import { DIAS_SEMANA, LINHAS_GRADE, MAX_LINHAS_GRADE, MODELOS, diasDaGrade, lerGrade, linhaGradeVazia, type LinhaGrade, type Valores } from "@/lib/artesModelos";
import { baixarManual, carregarManuais, logosPorUnidade, type UnidadeLogos } from "@/lib/manuais";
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
  const [formatos, setFormatos] = useState<Record<string, string>>({});
  const formato = modelo.formatos?.find((f) => f.id === formatos[modelo.id]) ?? modelo.formatos?.[0];
  const largura = formato?.w ?? LARGURA, altura = formato?.h ?? ALTURA;
  const [logo, setLogo] = useState<{ img: ImageBitmap; w: number; h: number } | null>(null);
  const [globo, setGlobo] = useState<HTMLImageElement | null>(null);
  const [fundoGrade, setFundoGrade] = useState<HTMLImageElement | null>(null);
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
  useEffect(() => { const i = new Image(); i.onload = () => setJoe(i); i.src = `${import.meta.env.BASE_URL}joe-wg.png`; }, []);
  useEffect(() => { const i = new Image(); i.onload = () => setMega(i); i.src = `${import.meta.env.BASE_URL}megafone-3d.png`; }, []);

  // Quem tem acesso só a algumas unidades usa só essas; a primeira já vem escolhida. Dono e Master veem todas.
  const proprias = unidadesProprias();
  const lista = useMemo(() => {
    if (!unidades) return null;
    if (proprias === null) return unidades;
    const meus = new Set(proprias.map(semAcento));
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
    void carregarFontes().then(() => { if (vivo) modelo.desenhar(ctx, v, { logo: logo?.img ?? null, logoTam: logo ? { w: logo.w, h: logo.h } : undefined, globo, joe, joeTam: joe ? { w: joe.naturalWidth, h: joe.naturalHeight } : undefined, megafone: mega, megafoneTam: mega ? { w: mega.naturalWidth, h: mega.naturalHeight } : undefined, fundoGrade }); });
    return () => { vivo = false; };
  }, [modelo, v, logo, globo, joe, mega, fundoGrade, largura, altura]);

  const falta = modelo.falta(v);
  // A unidade vale para todos os modelos: escolher uma vez já deixa a logo certa em cada um.
  const mudar = (id: string, valor: string | boolean) => setValores((t) => id === "unidade"
    ? Object.fromEntries(MODELOS.map((m) => [m.id, m.campos.some((c) => c.tipo === "unidade") ? { ...t[m.id], unidade: valor } : t[m.id]]))
    : { ...t, [modelo.id]: { ...t[modelo.id], [id]: valor } });
  const baixar = () => {
    tela.current?.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement("a"); a.href = url; a.download = modelo.arquivo(v, formato?.id); a.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
      registrarExportacao("artes", { unidade });
    }, "image/png");
  };

  return (
    <section className="space-y-3">
      {erro && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p>}
      <div role="group" aria-label="Modelo da arte" className="flex flex-wrap gap-2">
        {MODELOS.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === modelo.id} onClick={() => setModeloId(m.id)}
            className={cn("rounded-full border px-4 py-1.5 text-sm transition-colors", m.id === modelo.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white text-foreground hover:bg-secondary")}>{m.titulo}</button>
        ))}
      </div>
      <ChartCard title={modelo.titulo} subtitle={`${modelo.descricao} Baixe a arte pronta (${formato ? formato.rotulo : "Story, 1080 × 1920"}); ela não é editável: para mudar, altere os campos.`}>
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <div className="space-y-3">
            {modelo.formatos && modelo.formatos.length > 1 && (
              <div role="group" aria-label="Formato" className="flex flex-wrap gap-2">
                {modelo.formatos.map((f) => (
                  <button key={f.id} type="button" aria-pressed={f.id === formato?.id} onClick={() => setFormatos((t) => ({ ...t, [modelo.id]: f.id }))}
                    className={cn("rounded-full border px-3 py-1 text-xs transition-colors", f.id === formato?.id ? "border-primary bg-primary text-primary-foreground" : "border-border bg-white text-foreground hover:bg-secondary")}>{f.rotulo}</button>
                ))}
              </div>
            )}
            {modelo.campos.filter((c) => (!c.mostrarSe || c.mostrarSe(v)) && (!c.soRede || proprias === null)).map((c) => {
              if (c.tipo === "grade") {
                const linhas = lerGrade(v[c.id]);
                const dias = diasDaGrade(v);
                const guardar = (novas: LinhaGrade[]) => mudar(c.id, JSON.stringify(novas));
                const salvar = (i: number, campoL: "hora" | "aulas" | "profs", d: number | null, texto: string) =>
                  guardar(linhas.map((l, j) => (j !== i ? l : campoL === "hora" ? { ...l, hora: texto } : { ...l, [campoL]: l[campoL].map((a, k) => (k === d ? texto : a)) })));
                const inp = "h-9 w-full rounded-lg border border-input bg-white px-2 text-sm";
                return (
                  <div key={c.id} className="space-y-2">
                    <p className="text-xs text-muted-foreground">{c.rotulo}</p>
                    {linhas.map((l, i) => (
                      <div key={i} className="rounded-xl border border-border bg-secondary/30 p-3">
                        <div className="mb-2 flex items-center gap-2">
                          <input aria-label={`Horário do bloco ${i + 1}`} className={`${inp} w-28 font-medium`} maxLength={10} placeholder="Ex.: 07h" value={l.hora} onChange={(e) => salvar(i, "hora", null, e.target.value)} />
                          {linhas.length > LINHAS_GRADE && (
                            <button type="button" className="text-xs text-muted-foreground underline" onClick={() => guardar(linhas.filter((_, j) => j !== i))}>Remover este horário</button>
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
                    {linhas.length < MAX_LINHAS_GRADE && (
                      <Button type="button" variant="outline" onClick={() => guardar([...linhas, linhaGradeVazia()])}>Adicionar horário</Button>
                    )}
                  </div>
                );
              }
              if (c.tipo === "check") return (
                <label key={c.id} className="flex items-center gap-2 text-sm text-foreground">
                  <input type="checkbox" checked={v[c.id] === true} onChange={(e) => mudar(c.id, e.target.checked)} />{c.rotulo}
                </label>
              );
              return (
                <label key={c.id} className="block text-xs text-muted-foreground">{c.rotulo}
                  {c.tipo === "unidade" && (
                    <Select className="mt-1" value={unidade} onChange={(e) => mudar("unidade", e.target.value)} disabled={!lista || unica}>
                      <option value="">{lista ? (lista.length ? "Escolha a unidade" : "Nenhuma unidade sua tem logo nos Manuais") : "Carregando…"}</option>
                      {lista?.map((u) => <option key={u.unidade} value={u.unidade}>{u.unidade}</option>)}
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
            {unidade && !logo && unidades && <p className="text-xs text-muted-foreground">Carregando a logo da unidade… se não aparecer, a arte sai só com o nome.</p>}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button disabled={!!falta} onClick={baixar}><Download className="h-4 w-4" aria-hidden />Baixar PNG</Button>
              {falta && <span className="text-xs text-muted-foreground">{falta}</span>}
            </div>
          </div>
          <div>
            <canvas ref={tela} width={largura} height={altura} aria-label="Prévia da arte" className="w-full max-w-[20rem] rounded-xl border border-border" />
          </div>
        </div>
      </ChartCard>
    </section>
  );
}
