import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { ContatosPorHorario } from "@/components/ContatosPorHorario";
import { INSTITUCIONAL } from "@/data/campanhas";
import { unidadesProprias } from "@/lib/auth";
import { getAvailableMonths, getAvailableUnits } from "@/data/dashboardData";

const ABAS_MARKETING = SUBMENUS.campanhas;

/**
 * Marketing: as campanhas no Meta (Facebook e Instagram) e os anúncios, com filtro próprio de unidade (inclui a conta
 * Institucional) e de mês do investimento; e os leads (oportunidades do EVO), que seguem o filtro do topo como as outras telas.
 */
export function CampanhasTab({ initialUnit, onUnitChange, month, aba: pedida = null, onAba = () => {}, instagram, influenciadores }: {
  initialUnit: string | null; onUnitChange?: (unit: string | null) => void; month: string;
  aba?: string | null; onAba?: (id: string) => void; instagram?: ReactNode; influenciadores?: ReactNode;
}) {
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
    concorrencia: "O que as grandes redes estão anunciando no Facebook e no Instagram: inaugurações nas nossas praças, promoções locais com preço e campanhas nacionais. Lido toda terça",
  };
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionTitle hint={dicas[aba]}>Marketing</SectionTitle>
        <Abas tela="campanhas" titulo="Marketing" abas={ABAS_MARKETING} ativa={aba} onChange={onAba} />
        {aba !== "instagram" && aba !== "influenciadores" && aba !== "concorrencia" && <div role="group" aria-label="Filtros do tráfego pago" className="flex flex-wrap items-center gap-2">
          <ChipUnidade id="trafego-unidade" value={unit} units={units} onChange={setUnit} extras={veInstitucional && <option value={INSTITUCIONAL}>Institucional (conta da rede)</option>} />
          {aba === "campanhas" && <ChipMes id="trafego-mes" rotulo="Mês do investimento" value={mes} months={meses} onChange={setMes} />}
        </div>}
      </div>
      {aba === "campanhas" && <>
        <AlertasMeta unit={unit} />
        <InvestimentoMeta unit={unit} month={mes} />
        <CustoPorContatoUnidades unit={unit} month={mes} />
        <CampanhasDoMes unit={unit} month={mes} />
        <EvolucaoMeta unit={unit} month={mes} />
      </>}
      {aba === "anuncios" && <>
        <RankingAnuncios unit={unit} />
        <ContatosPorHorario unit={unit} />
        <CampanhasNoAr unit={unit} />
      </>}
      {aba === "instagram" && instagram}
      {aba === "influenciadores" && influenciadores}
      {aba === "concorrencia" && <ConcorrenciaTab />}
    </div>
  );
}
