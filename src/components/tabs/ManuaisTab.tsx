import { useEffect, useRef, useState } from "react";
import { Download, Eye, FileText, Pencil, Search, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/components/ChartCard";
import { type AbaLista, type DadosManuais, type Manual, EXTENSOES_MANUAIS, MAX_DESCRICAO, SECOES, agruparPorSecao, apagarManual, baixarManual, carregarManuais, editarManual, enviarManual, tamanhoLegivel } from "@/lib/manuais";

const dia = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
const TITULOS: Record<AbaLista, { titulo: string; vazio: string }> = {
  funcionamento: { titulo: "Manuais de funcionamento", vazio: "Nenhum manual de funcionamento guardado ainda." },
  marca: { titulo: "Marca e visual", vazio: "Nenhum material de marca e visual guardado ainda." },
};
/** Sem acento e sem diferença de maiúscula: "logo" acha "Logos", "ceilandia" acha "Ceilândia". */
export const normalizar = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const podeVer = (m: Manual) => m.tipo === "application/pdf" || m.tipo.startsWith("image/");

/**
 * Manuais da World Gym (funcionamento, marca e visual). Qualquer pessoa com login abre e baixa; só o dono envia e apaga.
 * Os arquivos ficam no armazenamento privado do Atlas, nunca no repositório (que é público).
 */
export function ManuaisTab({ aba }: { aba: AbaLista }) {
  const [dados, setDados] = useState<DadosManuais | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [andamento, setAndamento] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<{ id: string; secao: string; descricao: string } | null>(null);
  const [vendo, setVendo] = useState<{ m: Manual; url: string } | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  const recarregar = async () => setDados(await carregarManuais());
  useEffect(() => {
    let vivo = true;
    carregarManuais().then((d) => vivo && setDados(d)).catch((e: Error) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, []);
  useEffect(() => () => { if (vendo) URL.revokeObjectURL(vendo.url); }, [vendo]);

  const fazer = async (texto: string, f: () => Promise<void>) => {
    setErro(null); setAndamento(texto);
    try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : "Não consegui agora."); } finally { setAndamento(null); }
  };
  const passo = (texto: string) => (feitas: number, total: number) => setAndamento(total > 1 ? `${texto} (${feitas} de ${total})` : texto);
  const ver = (m: Manual) => void fazer("Abrindo…", async () => setVendo({ m, url: URL.createObjectURL(await baixarManual(m, passo("Abrindo…"))) }));
  const baixar = (m: Manual) => void fazer("Baixando…", async () => {
    const url = URL.createObjectURL(await baixarManual(m, passo("Baixando…")));
    const link = document.createElement("a");
    link.href = url; link.download = m.nome; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  });
  const apagar = (m: Manual) => {
    if (!window.confirm(`Apagar "${m.nome}"? Não dá para desfazer.`)) return;
    void fazer("Apagando…", async () => { await apagarManual(m.id); await recarregar(); });
  };
  const salvar = () => {
    if (!editando) return;
    const e = editando;
    void fazer("Salvando…", async () => { await editarManual(e.id, e.secao, e.descricao); setEditando(null); await recarregar(); });
  };
  const enviar = (arquivos: FileList | null) => {
    if (!arquivos || !dados) return;
    const lista = [...arquivos];
    void fazer("Enviando…", async () => {
      for (const f of lista) { await enviarManual(f, aba, dados.limites.parte, passo(`Enviando ${f.name}`)); }
      await recarregar();
    }).finally(() => { if (campo.current) campo.current.value = ""; });
  };

  const { titulo, vazio } = TITULOS[aba];
  const termo = normalizar(busca);
  const acha = (m: Manual) => !termo || normalizar(`${m.nome} ${m.descricao ?? ""}`).includes(termo);
  const todos = (dados?.arquivos ?? []).filter((m) => m.aba !== "unidades");
  const lista = todos.filter((m) => m.aba === aba && acha(m)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const naOutraAba = termo ? todos.filter((m) => m.aba !== aba && acha(m)).length : 0;
  const nomeOutraAba = aba === "marca" ? "Funcionamento" : "Marca e visual";
  return (
    <section className="space-y-3">
      {erro && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{erro}</p>}
      <ChartCard title={titulo} subtitle="Arquivos guardados no Atlas: só abre quem entra com login." legend={dados?.podeEnviar ? (
        <>
          <input ref={campo} type="file" multiple accept={EXTENSOES_MANUAIS} className="sr-only" aria-label="Escolher arquivos para enviar" onChange={(e) => enviar(e.target.files)} />
          <Button size="sm" variant="outline" disabled={!!andamento} onClick={() => campo.current?.click()}><Upload className="h-4 w-4" aria-hidden />Enviar arquivo</Button>
        </>
      ) : undefined}>
        {andamento && <p role="status" className="mb-3 text-sm text-muted-foreground">{andamento}</p>}
        {!dados && !erro && <p className="text-sm text-muted-foreground">Carregando…</p>}
        {dados && todos.length > 0 && (
          <label className="relative mb-3 block">
            <span className="sr-only">Pesquisar pelo nome do arquivo</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Pesquisar pelo nome do arquivo" className="h-9 w-full rounded-md border border-border bg-background pl-9 pr-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
        )}
        {dados && lista.length === 0 && (
          <p className="rounded-xl bg-secondary/40 px-4 py-6 text-sm text-muted-foreground">
            {termo ? `Nenhum arquivo com "${busca.trim()}" nesta aba.${naOutraAba > 0 ? ` Há ${naOutraAba} em ${nomeOutraAba}.` : ""}` : vazio}
          </p>
        )}
        {termo && lista.length > 0 && naOutraAba > 0 && <p className="mb-2 text-xs text-muted-foreground">Também há {naOutraAba} em {nomeOutraAba}.</p>}
        {agruparPorSecao(lista, aba).map((g) => (
          <div key={g.id} className="mb-4 last:mb-0">
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.rotulo} <span className="font-normal">({g.arquivos.length})</span></h3>
            <ul className="divide-y divide-border">
              {g.arquivos.map((m) => (
                <li key={m.id} className="py-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground" title={m.nome}>{m.nome}</p>
                      {m.descricao && <p className="text-sm text-muted-foreground">{m.descricao}</p>}
                      <p className="text-xs text-muted-foreground">{tamanhoLegivel(m.tamanho)} · enviado em {dia(m.enviadoEm)}</p>
                    </div>
                    {podeVer(m) && <Button size="sm" variant="outline" disabled={!!andamento} onClick={() => ver(m)}><Eye className="h-4 w-4" aria-hidden />Abrir</Button>}
                    <Button size="sm" variant="outline" disabled={!!andamento} onClick={() => baixar(m)}><Download className="h-4 w-4" aria-hidden />Baixar</Button>
                    {dados?.podeEnviar && <Button size="sm" variant="ghost" disabled={!!andamento} onClick={() => setEditando({ id: m.id, secao: m.secao ?? "", descricao: m.descricao ?? "" })} aria-label={`Editar ${m.nome}`}><Pencil className="h-4 w-4" aria-hidden /></Button>}
                    {dados?.podeEnviar && <Button size="sm" variant="ghost" disabled={!!andamento} onClick={() => apagar(m)} aria-label={`Apagar ${m.nome}`}><Trash2 className="h-4 w-4" aria-hidden /></Button>}
                  </div>
                  {editando?.id === m.id && (
                    <div className="mt-3 grid gap-2 rounded-lg bg-secondary/40 p-3 sm:grid-cols-[14rem_1fr_auto]">
                      <label className="text-xs text-muted-foreground">Seção
                        <select value={editando.secao} onChange={(e) => setEditando({ ...editando, secao: e.target.value })} className="mt-1 h-9 w-full rounded-md border border-border bg-background px-2 text-sm text-foreground">
                          <option value="">Outros</option>
                          {SECOES[aba].map((s) => <option key={s.id} value={s.id}>{s.rotulo}</option>)}
                        </select>
                      </label>
                      <label className="text-xs text-muted-foreground">Descrição (uma linha)
                        <input value={editando.descricao} maxLength={MAX_DESCRICAO} onChange={(e) => setEditando({ ...editando, descricao: e.target.value })} className="mt-1 h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground" />
                      </label>
                      <div className="flex items-end gap-2">
                        <Button size="sm" disabled={!!andamento} onClick={salvar}>Salvar</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditando(null)}>Cancelar</Button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </ChartCard>
      {vendo && (
        <div className="fixed inset-0 z-[3000] flex items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-label={vendo.m.nome}>
          <div className="flex h-[92vh] w-full max-w-4xl flex-col rounded-xl border border-border bg-white p-3 shadow-xl">
            <div className="flex items-center gap-2 pb-2">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">{vendo.m.nome}</p>
              <Button variant="outline" onClick={() => baixar(vendo.m)}>Baixar</Button>
              <Button variant="ghost" onClick={() => setVendo(null)}>Fechar</Button>
            </div>
            {vendo.m.tipo.startsWith("image/")
              ? <div className="min-h-0 flex-1 overflow-auto"><img src={vendo.url} alt={vendo.m.nome} className="mx-auto max-w-full" /></div>
              : <iframe src={vendo.url} title={vendo.m.nome} className="min-h-0 w-full flex-1 rounded-md border border-border" />}
          </div>
        </div>
      )}
    </section>
  );
}
