import { SectionTitle } from "@/components/SectionTitle";
import { KpiGrid, type KpiContext } from "@/components/kpi/KpiGrid";
import { retencaoSpecs } from "@/components/kpi/tabSpecs";
import { ChurnChart } from "@/components/ChurnChart";
import { RenovacoesChart } from "@/components/RenovacoesChart";
import { MotivosCancelamento } from "@/components/clientes/MotivosCancelamento";
import { CancelPerfilCard } from "@/components/clientes/CancelPerfilCard";
import { CancelPlanosCard } from "@/components/clientes/CancelPlanosCard";
import { SafrasCard } from "@/components/retencao/SafrasCard";
import { safrasMaisRecente } from "@/data/safras";
import { cancelPlanosMaisRecente } from "@/data/cancelPlanos";
import { getAvailableUnits } from "@/data/dashboardData";
import { NaoRenovados } from "@/components/clientes/NaoRenovados";
import { NpsPontosDeContato } from "@/components/retencao/NpsPontosDeContato";
import { Secao } from "@/components/unidades/Secao";
import { Abas, abaAtiva } from "@/components/Abas";
import { SUBMENUS } from "@/components/nav";
import { formatMonthLong, isPartialMonth } from "@/data/periods";

interface Props { ctx: KpiContext; month: string; unit: string | null; aba?: string | null; onAba?: (id: string) => void }

const ABAS_RETENCAO = SUBMENUS.retencao;

const so = (titulos: string[], withReclameAqui: boolean) => retencaoSpecs(withReclameAqui).filter((s) => titulos.includes(s.title));

/** Retenção: por que os alunos ficam e por que saem. Cada assunto traz o indicador e, logo abaixo, o gráfico dele. */
export function RetencaoTab({ ctx, month, unit, aba: pedida = null, onAba = () => {} }: Props) {
  const aba = abaAtiva(ABAS_RETENCAO, pedida);
  const monthLabel = formatMonthLong(month);
  const partial = isPartialMonth(month);
  const unitLabel = unit ?? "Rede";
  const total = ctx.cur.total;
  const planos = aba === "cancelamentos" ? cancelPlanosMaisRecente(unit, getAvailableUnits()) : null;
  return (
    <div className="space-y-10">
      <div className="space-y-3">
        <SectionTitle hint={`${unitLabel} • ${monthLabel}${partial ? " (mês em andamento: valores parciais)" : ""}`}>Retenção</SectionTitle>
        <Abas tela="retencao" titulo="Retenção" abas={ABAS_RETENCAO} ativa={aba} onChange={onAba} />
      </div>

      {aba === "cancelamentos" && <Secao id="rt-cancelamentos" titulo="Cancelamentos" descricao="Quanto da base cancelou no mês (churn), a evolução nos últimos meses, quem cancela (gênero e idade), os motivos informados e quais planos cancelam mais, com o tempo de casa de quem saiu.">
        {/* O número do mês fica no Overview; aqui, a evolução e o detalhe */}
        <ChurnChart selectedUnit={unit} />
        <CancelPerfilCard total={total} monthLabel={monthLabel} partial={partial} unitLabel={unitLabel} />
        <MotivosCancelamento total={total} monthLabel={monthLabel} partial={partial} unitLabel={unitLabel} porTipo={!unit} mostrarPlanos={!planos} />
        {/* Enquanto nenhuma unidade tem a foto (antes da 1ª carga noturna), a lista de planos cancelados continua no cartão de motivos. */}
        {planos && <CancelPlanosCard quadro={planos} unitLabel={unitLabel} porTipo={!unit} />}
      </Secao>}

      {aba === "renovacao" && <Secao id="rt-renovacao" titulo="Renovação" descricao="Dos contratos de prazo fixo que venceram no mês, quantos foram renovados e quais ficaram sem renovar.">
        {/* O número do mês fica no Overview; aqui, a evolução e o detalhe */}
        <RenovacoesChart selectedUnit={unit} />
        <NaoRenovados total={total} monthLabel={monthLabel} partial={partial} unitLabel={unitLabel} porTipo={!unit} />
      </Secao>}

      {aba === "safras" && <Secao id="rt-safras" titulo="Safras" descricao="De quem entrou em cada mês, quantos % seguem na base 1, 2, 3... até 12 meses depois. Mostra em que mês de casa a maioria sai e se uma safra (uma promoção, um mês de campanha) ficou mais ou menos que as outras.">
        <SafrasCard quadro={safrasMaisRecente(unit, getAvailableUnits())} unitLabel={unitLabel} />
      </Secao>}

      {aba === "satisfacao" && <Secao id="rt-satisfacao" titulo="Satisfação" descricao="O que os alunos dizem: NPS (WeHelp), nota do Google e, na rede, nota do Reclame Aqui.">
        <KpiGrid ctx={ctx} specs={so(["NPS", "Nota do Google", "Nota Reclame Aqui"], !unit)} columns="xl:grid-cols-3" />
        <NpsPontosDeContato units={ctx.cur.units} unit={unit} monthLabel={monthLabel} />
      </Secao>}
    </div>
  );
}
