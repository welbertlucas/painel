import { useEffect, useRef, useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/components/ChartCard";
import { type DadosManuais, type LogoDaUnidade, type UnidadeLogos, apagarManual, baixarManual, carregarManuais, enviarManual, lerNomeDeLogo, logoDeCapa, logosPorUnidade } from "@/lib/manuais";

const ROTULO_FORMA = { empilhada: "Empilhada", horizontal: "Horizontal" } as const;
const ROTULO_COR = { preta: "preta", branca: "branca" } as const;
const rotulo = (l: LogoDaUnidade) => `${ROTULO_FORMA[l.forma]} ${ROTULO_COR[l.cor]}`;

/** Miniatura: baixa a imagem privada com o login e mostra. A logo branca fica sobre fundo escuro, para aparecer. */
function Miniatura({ logo, unidade }: { logo: LogoDaUnidade; unidade: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    let criada: string | null = null;
    baixarManual(logo.manual)
      .then((b) => { if (vivo) { criada = URL.createObjectURL(b); setUrl(criada); } })
      .catch(() => vivo && setFalhou(true));
    return () => { vivo = false; if (criada) URL.revokeObjectURL(criada); };
  }, [logo.manual]);
  const escuro = logo.cor === "branca";
  return (
    <div className={`flex h-36 items-center justify-center rounded-lg ${escuro ? "bg-zinc-800" : "bg-white ring-1 ring-border"}`}>
      {url ? <img src={url} alt={`Logo da unidade ${unidade}`} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-muted-foreground">{falhou ? "Não carregou" : "Carregando…"}</span>}
    </div>
  );
}

/** Galeria das logos das unidades: qualquer pessoa logada vê e baixa; só o dono envia e apaga. Arquivos no armazenamento privado do Atlas. */
export function LogosUnidadesTab() {
  const [dados, setDados] = useState<DadosManuais | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [andamento, setAndamento] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  const recarregar = async () => setDados(await carregarManuais());
  useEffect(() => {
    let vivo = true;
    carregarManuais().then((d) => vivo && setDados(d)).catch((e: Error) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, []);

  const fazer = async (texto: string, f: () => Promise<void>) => {
    setErro(null); setAndamento(texto);
    try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : "Não consegui agora."); } finally { setAndamento(null); }
  };
  const baixar = (l: LogoDaUnidade) => void fazer("Baixando…", async () => {
    const url = URL.createObjectURL(await baixarManual(l.manual));
    const link = document.createElement("a");
    link.href = url; link.download = l.manual.nome; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  });
  const apagar = (l: LogoDaUnidade) => {
    if (!window.confirm(`Apagar "${l.manual.nome}"? Não dá para desfazer.`)) return;
    void fazer("Apagando…", async () => { await apagarManual(l.manual.id); await recarregar(); });
  };
  const enviar = (arquivos: FileList | null) => {
    if (!arquivos || !dados) return;
    const lista = [...arquivos];
    const fora = lista.filter((f) => !lerNomeDeLogo(f.name));
    if (fora.length > 0) { setErro(`O nome precisa ser "Unidade - empilhada - preta.png" (ou horizontal, branca). Fora do padrão: ${fora.map((f) => f.name).join(", ")}`); if (campo.current) campo.current.value = ""; return; }
    void fazer("Enviando…", async () => {
      for (const [i, f] of lista.entries()) { setAndamento(`Enviando ${i + 1} de ${lista.length}: ${f.name}`); await enviarManual(f, "unidades", dados.limites.parte); }
      await recarregar();
    }).finally(() => { if (campo.current) campo.current.value = ""; });
  };

  const unidades: UnidadeLogos[] = logosPorUnidade(dados?.arquivos ?? []);
  return (
    <section className="space-y-3">
      {erro && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p>}
      <ChartCard title="Logos das unidades" subtitle="Escolha a unidade e baixe a versão que precisa. Só abre quem entra com login." legend={dados?.podeEnviar ? (
        <>
          <input ref={campo} type="file" multiple accept=".png" className="sr-only" aria-label="Escolher logos para enviar" onChange={(e) => enviar(e.target.files)} />
          <Button size="sm" variant="outline" disabled={!!andamento} onClick={() => campo.current?.click()}><Upload className="h-4 w-4" aria-hidden />Enviar logos</Button>
        </>
      ) : undefined}>
        {andamento && <p role="status" className="mb-3 text-sm text-muted-foreground">{andamento}</p>}
        {!dados && !erro && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {dados && unidades.length === 0 && <p className="rounded-xl bg-secondary/40 px-4 py-6 text-sm text-muted-foreground">Nenhuma logo de unidade guardada ainda.</p>}
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {unidades.map((u) => (
            <li key={u.unidade} className="rounded-xl border border-border p-3">
              <Miniatura logo={logoDeCapa(u)} unidade={u.unidade} />
              <p className="mt-2 text-sm font-semibold text-foreground">{u.unidade}</p>
              <ul className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {u.logos.map((l) => (
                  <li key={l.manual.id} className="flex items-center gap-1">
                    <Button size="sm" variant="outline" className="h-auto min-w-0 flex-1 justify-start whitespace-normal py-1.5 text-left" disabled={!!andamento} onClick={() => baixar(l)} title={l.manual.nome}><Download className="h-3.5 w-3.5 shrink-0" aria-hidden /><span>{rotulo(l)}</span></Button>
                    {dados?.podeEnviar && <Button size="sm" variant="ghost" disabled={!!andamento} onClick={() => apagar(l)} aria-label={`Apagar ${l.manual.nome}`}><Trash2 className="h-3.5 w-3.5" aria-hidden /></Button>}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </ChartCard>
    </section>
  );
}
