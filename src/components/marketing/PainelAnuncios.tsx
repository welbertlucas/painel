// Aba Anúncios no estilo da aba Instagram (pedido do dono, 29/11/2026): faixa de números e resumo por objetivo das campanhas no ar.
import { useEffect, useMemo, useState } from "react";
import { Award, DollarSign, Image, MessageCircle, Radio } from "lucide-react";
import { FaixaKpi, type ItemKpi, rolarPara } from "@/components/FaixaKpi";
import { ChartCard, ChartEmpty, HeadlineStat } from "@/components/ChartCard";
import { anunciosDaUnidade, campanhasDaUnidade, carregarCampanhas, type FotoCampanhas } from "@/data/campanhas";
import { kpisDosAnuncios, porObjetivo } from "@/data/marketingPainel";

const reais = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 }));
const reais2 = (n: number | null) => (n == null ? "—" : n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const int = (n: number) => Math.round(n).toLocaleString("pt-BR");

function useFotoCampanhas() {
  const [foto, setFoto] = useState<FotoCampanhas | null | undefined>(undefined);
  useEffect(() => { let vivo = true; carregarCampanhas().then((f) => vivo && setFoto(f)); return () => { vivo = false; }; }, []);
  return foto;
}

/** Faixa de números da aba Anúncios: campanhas no ar e os 7 dias delas, anúncios dos 30 dias e o contato mais barato. */
export function FaixaAnuncios({ unit }: { unit: string | null }) {
  const foto = useFotoCampanhas();
  const k = useMemo(() => (foto ? kpisDosAnuncios(campanhasDaUnidade(foto.campanhas, unit), anunciosDaUnidade(foto.anuncios, unit)) : null), [foto, unit]);
  if (!foto?.geradoEm || !k) return null;
  const itens: ItemKpi[] = [
    { id: "camp", rotulo: "Campanhas no ar", valor: int(k.campanhas), icone: <Radio className="h-3.5 w-3.5" aria-hidden />, detalhe: `Foto de ${new Date(foto.geradoEm).toLocaleDateString("pt-BR")}`, aoClicar: () => rolarPara("mkt-no-ar"), dicaClique: "Ver as campanhas" },
    { id: "inv", rotulo: "Investido em 7 dias", valor: reais(k.investido7d), icone: <DollarSign className="h-3.5 w-3.5" aria-hidden />, detalhe: "Nas campanhas no ar", aoClicar: () => rolarPara("mkt-objetivo"), dicaClique: "Ver por objetivo" },
    { id: "cont", rotulo: "Contatos em 7 dias", valor: int(k.contatos7d), icone: <MessageCircle className="h-3.5 w-3.5" aria-hidden />, detalhe: k.custo7d != null ? `${reais2(k.custo7d)} por contato` : "Leads e conversas iniciadas", aoClicar: () => rolarPara("mkt-horario"), dicaClique: "Ver os horários" },
    { id: "anuncios", rotulo: "Anúncios com gasto", valor: int(k.anuncios), icone: <Image className="h-3.5 w-3.5" aria-hidden />, detalhe: `${int(k.comContato)} trouxeram contato • 30 dias`, aoClicar: () => rolarPara("mkt-galeria"), dicaClique: "Ver os anúncios" },
    { id: "melhor", rotulo: "Contato mais barato", valor: reais2(k.menorCusto?.valor ?? null), icone: <Award className="h-3.5 w-3.5" aria-hidden />, detalhe: k.menorCusto ? `${k.menorCusto.nome || "Anúncio sem nome"}${!unit && k.menorCusto.unidade ? ` • ${k.menorCusto.unidade}` : ""}` : "Nenhum anúncio com 5 contatos ou mais", aoClicar: () => rolarPara("mkt-galeria"), dicaClique: "Ver o ranking" },
  ];
  return <FaixaKpi itens={itens} rotulo={`Números dos anúncios, ${unit ?? "Rede"}`} />;
}

/** Campanhas no ar por objetivo: quanto cada objetivo gastou em 7 dias e quanto custa o contato. */
export function ObjetivosCampanhas({ unit }: { unit: string | null }) {
  const foto = useFotoCampanhas();
  const grupos = useMemo(() => (foto ? porObjetivo(campanhasDaUnidade(foto.campanhas, unit)) : []), [foto, unit]);
  const titulo = "Por objetivo da campanha";
  const subtitle = <>{unit ?? "Rede"} • campanhas no ar, últimos 7 dias</>;
  if (foto === undefined) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>Carregando…</ChartEmpty></ChartCard>;
  if (!grupos.length) return <ChartCard title={titulo} subtitle={subtitle}><ChartEmpty>Nenhuma campanha no ar.</ChartEmpty></ChartCard>;
  const total = grupos.reduce((s, g) => s + g.gasto, 0);
  const comCusto = grupos.filter((g) => g.custo != null && g.contatos >= 5).sort((a, b) => a.custo! - b.custo!);
  const maior = Math.max(1, ...grupos.map((g) => g.gasto));
  return (
    <ChartCard title={titulo} subtitle={subtitle}
      headline={<div className="grid grid-cols-2 gap-4">
        <HeadlineStat label="Onde vai mais verba" value={grupos[0].rotulo} swatch={<span className="h-2 w-2 rounded-full bg-primary" />} />
        <HeadlineStat label="Contato mais barato" value={comCusto[0]?.rotulo ?? "—"} swatch={<span className="h-2 w-2 rounded-full bg-success" />} />
      </div>}>
      <ul className="space-y-3">
        {grupos.map((g) => (
          <li key={g.objetivo}>
            <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
              <span className="font-medium text-foreground">{g.rotulo} <span className="font-normal text-muted-foreground">· {g.n} {g.n === 1 ? "campanha" : "campanhas"}</span></span>
              <span className="tabular-nums text-muted-foreground"><span className="font-display text-base font-semibold text-foreground">{reais(g.gasto)}</span> · {total > 0 ? `${Math.round((g.gasto / total) * 100)}%` : ""}</span>
            </div>
            <div className="mt-1 h-2.5 rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max((g.gasto / maior) * 100, 2)}%` }} /></div>
            <p className="mt-1 text-xs text-muted-foreground">{g.contatos > 0 ? `${int(g.contatos)} contatos · ${reais2(g.custo)} cada` : "sem contatos (objetivo de alcance, tráfego ou vendas no site)"}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">O objetivo é o escolhido na criação da campanha no Meta. Campanhas de tráfego e de vendas no site nem sempre geram contato: compare o custo por contato só entre as de mensagem e cadastro.</p>
    </ChartCard>
  );
}
