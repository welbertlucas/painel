import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArtesAvisosTab } from "@/components/tabs/ArtesAvisosTab";
import { ConcorrenciaTab } from "@/components/tabs/ConcorrenciaTab";
import { Abas, abaAtiva } from "@/components/Abas";
import { SUBMENUS } from "@/components/nav";
import { ChipMes, ChipUnidade } from "@/components/DateFilter";
import { SectionTitle } from "@/components/SectionTitle";
import { CampanhasNoAr } from "@/components/CampanhasNoAr";
import { InvestimentoMeta } from "@/components/InvestimentoMeta";
import { CustoPorContatoUnidades } from "@/components/CustoPorContatoUnidades";
import { AlertasMeta } from "@/components/AlertasMeta";
import { EvolucaoMeta } from "@/components/EvolucaoMeta";
import { CampanhasDoMes } from "@/components/CampanhasDoMes";
import { RankingAnuncios } from "@/components/RankingAnuncios";
import { FaixaMeta, UnidadesMeta } from "@/components/marketing/PainelMeta";
import { FaixaAnuncios, ObjetivosCampanhas } from "@/components/marketing/PainelAnuncios";
import { ContatosPorHorario } from "@/components/ContatosPorHorario";
import { INSTITUCIONAL } from "@/data/campanhas";
import { podeGerarArtes, unidadesProprias } from "@/lib/auth";
import { Notice } from "@/components/Notice";
import { formatMonthLong, isPartialMonth } from "@/data/periods";
import { getAvailableMonths, getAvailableUnits } from "@/data/dashboardData";

const TODAS_ABAS_MARKETING = SUBMENUS.campanhas;

/**
 * Marketing: as campanhas no Meta (Facebook e Instagram) e os anúncios, com filtro próprio de unidade (inclui a conta
 * Institucional) e de mês do investimento; e os leads (oportunidades do EVO), que seguem o filtro do topo como as outras telas.
 */
export function CampanhasTab({ initialUnit, onUnitChange, month, aba: pedida = null, onAba = () => {}, instagram, influenciadores }: {
  initialUnit: string | null; onUnitChange?: (unit: string | null) => void; month: string;
  aba?: string | null; onAba?: (id: string) => void; instagram?: ReactNode; influenciadores?: ReactNode;
}) {
  const ABAS_MARKETING = useMemo(() => TODAS_ABAS_MARKETING.filter((a) => a.id !== "artes" || podeGerarArtes()), []);
  const aba = abaAtiva(ABAS_MARKETING, pedida);
  const units = useMemo(() => getAvailableUnits(), []);
  const veInstitucional = unidadesProprias() === null; // quem só vê as próprias unidades não recebe a conta da rede
  const [unit, setUnit] = useState<string | null>(initialUnit);
  const meses = useMemo(() => [...getAvailableMonths()].sort(), []);
  const [mes, setMes] = useState(month);
  // "Institucional" só existe nesta aba: para o resto do painel vale como rede
  useEffect(() => { onUnitChange?.(unit === INSTITUCIONAL ? null : unit); }, [unit, onUnitChange]);
  const dicas: Record<string, string> = {
    campanhas: "Alertas de melhoria das campanhas, quanto se investiu no Meta no mês, o resultado de cada campanha e a evolução mês a mês. A conta Institucional fica separada das unidades",
    anuncios: "Os anúncios que trazem contato mais barato, os horários dos contatos e as campanhas que estão veiculando. A conta Institucional fica separada das unidades",
    instagram: "Seguidores, ritmo de postagem, stories e feed do Instagram das unidades, da unidade escolhida no alto à direita (na rede, todas as contas, inclusive a Institucional)",
    influenciadores: "Os contratos dos influenciadores da rede: o @, a unidade e quanto de stories, feed e reels foi combinado por mês. Segue a unidade escolhida no alto à direita",
    artes: "Escolha o modelo, preencha os campos e baixe a arte pronta para postar ou imprimir. A unidade escolhida vale para todos os modelos",
    concorrencia: "O que as grandes redes estão anunciando no Facebook e no Instagram: inaugurações nas nossas praças, promoções locais com preço e campanhas nacionais. Lido toda terça",
  };
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionTitle hint={dicas[aba]}>Marketing</SectionTitle>
        <Abas tela="campanhas" titulo="Marketing" abas={ABAS_MARKETING} ativa={aba} onChange={onAba} />
        {aba !== "instagram" && aba !== "influenciadores" && aba !== "concorrencia" && aba !== "artes" && <div role="group" aria-label="Filtros do tráfego pago" className="flex flex-wrap items-center gap-2">
          <ChipUnidade id="trafego-unidade" value={unit} units={units} onChange={setUnit} extras={veInstitucional && <option value={INSTITUCIONAL}>Institucional (conta da rede)</option>} />
          {aba === "campanhas" && <ChipMes id="trafego-mes" rotulo="Mês do investimento" value={mes} months={meses} onChange={setMes} />}
        </div>}
      </div>
      {/* Campanhas e Anúncios no mesmo estilo da aba Instagram (pedido do dono, 29/11/2026): faixa de números, cartões, quadros lado a lado */}
      {aba === "campanhas" && <>
        {mes && isPartialMonth(mes) && <Notice discreto><b className="inline-block first-letter:uppercase">{formatMonthLong(mes)}</b> está em andamento: os valores são parciais.</Notice>}
        <FaixaMeta unit={unit} month={mes} />
        <AlertasMeta unit={unit} />
        {!unit && <div id="mkt-unidades" className="scroll-mt-4 empty:hidden"><UnidadesMeta unit={unit} month={mes} /></div>}
        <div className={unit ? "space-y-6" : "grid items-start gap-6 xl:grid-cols-2"}>
          {!unit && <div id="mkt-custo" className="scroll-mt-4 min-w-0"><CustoPorContatoUnidades unit={unit} month={mes} /></div>}
          <div id="mkt-evolucao" className="scroll-mt-4 min-w-0"><EvolucaoMeta unit={unit} month={mes} /></div>
        </div>
        <CampanhasDoMes unit={unit} month={mes} />
        <div id="mkt-detalhes" className="scroll-mt-4"><InvestimentoMeta unit={unit} month={mes} /></div>
      </>}
      {aba === "anuncios" && <>
        <FaixaAnuncios unit={unit} />
        <div id="mkt-galeria" className="scroll-mt-4"><RankingAnuncios unit={unit} /></div>
        <div className="grid items-start gap-6 xl:grid-cols-2">
          <div id="mkt-horario" className="scroll-mt-4 min-w-0"><ContatosPorHorario unit={unit} /></div>
          <div id="mkt-objetivo" className="scroll-mt-4 min-w-0"><ObjetivosCampanhas unit={unit} /></div>
        </div>
        <div id="mkt-no-ar" className="scroll-mt-4"><CampanhasNoAr unit={unit} /></div>
      </>}
      {aba === "instagram" && instagram}
      {aba === "influenciadores" && influenciadores}
      {aba === "concorrencia" && <ConcorrenciaTab />}
      {aba === "artes" && <ArtesAvisosTab />}
    </div>
  );
}
