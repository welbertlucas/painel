import { Abertura, seguirComAbeturaAzul } from "@/components/Abertura";
import { type ComponentType, lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { RevenueChart } from "@/components/RevenueChart";
import { MarcaDagua } from "@/components/MarcaDagua";
import { Kairos } from "@/components/Kairos";
import { registrarTela } from "@/lib/atividade";
import { FaturamentoProjecao } from "@/components/FaturamentoProjecao";
import { VendasPorDia } from "@/components/VendasPorDia";
import { Abas, abaAtiva } from "@/components/Abas";
import { SaldoDevedorCard } from "@/components/SaldoDevedor";
import { NotasFiscaisCard } from "@/components/NotasFiscais";
import NovosContratosChart from "@/components/NovosContratosChart";
import { VendasOnlineChart } from "@/components/VendasOnlineChart";
import InadimplenciaChart from "@/components/InadimplenciaChart";
import { BotaoUnidade, DateFilter } from "@/components/DateFilter";
import { ComparisonCard } from "@/components/ComparisonCard";
import { TrocarSenha } from "@/components/TrocarSenha";
import { useNovidadesNaoVistas } from "@/lib/novidadesVistas";
import { PerfilExAlunos } from "@/components/PerfilExAlunos";
import { PerfilOportunidades } from "@/components/PerfilOportunidades";
import { OrigemOportunidades } from "@/components/OrigemOportunidades";
import { TempoParaConverter } from "@/components/TempoParaConverter";
import { ConsultoresConversao } from "@/components/ConsultoresConversao";
import { VendedoresVendas } from "@/components/VendedoresVendas";
import { DescontoDado } from "@/components/DescontoDado";
import { OportunidadesPorUnidade } from "@/components/OportunidadesPorUnidade";
import { ContratosVendidos, ProdutosVendidos, TaxasCobradas, VouchersUsados } from "@/components/ContratosVendidos";
import { BandeirasCartao, FormasPagamento, GatewaysCartao } from "@/components/FormasPagamento";
import { TaxaCartaoPorUnidade } from "@/components/TaxaCartaoPorUnidade";
import { CartaoAReceber } from "@/components/CartaoAReceber";
import { hojeBR } from "@/data/influenciadores";
import { InadPerfilCard } from "@/components/clientes/CancelPerfilCard";
import { InadAcessoCard } from "@/components/clientes/InadAcessoCard";
import { quadroInadAcesso } from "@/data/inadAcesso";
import { AvisoVerComo, VerComo } from "@/components/VerComo";
import { ColegasOnline } from "@/components/ColegasOnline";
import { CobrancasRecusa, historicoRecuperacao } from "@/components/CobrancasRecusa";
import { PlanoAcaoTab } from "@/components/tabs/PlanoAcaoTab";
import { UnitNavProvider } from "@/components/UnitLink";
import { ABAS_SO_DONO, enderecoAtual, SUBMENUS, TODOS_OS_MENUS } from "@/components/nav";
import { EmBreve } from "@/components/EmBreve";
import { ObrasTab } from "@/components/tabs/ObrasTab";
import { FichasTab } from "@/components/tabs/FichasTab";
import { DocumentosTab } from "@/components/tabs/DocumentosTab";
import { ManuaisTab } from "@/components/tabs/ManuaisTab";
import { LogosUnidadesTab } from "@/components/tabs/LogosUnidadesTab";
import { SectionTitle } from "@/components/SectionTitle";
import { ExecutivaTab } from "@/components/tabs/ExecutivaTab";
import { KpiGrid, type KpiContext } from "@/components/kpi/KpiGrid";
import { KpiGaugeCard } from "@/components/executiva/KpiGaugeCard";
import { comercialSpecs, financeiroSpecs, receitaComplementarSpec, retencaoSpecs } from "@/components/kpi/tabSpecs";
import { viewFor } from "@/data/kpiView";
import { computeAlerts, sameMonthLastYear } from "@/data/alerts";
import { computeAlertasVigentes } from "@/data/alertasVigentes";
import { AlertasVigentesLista } from "@/components/AlertasVigentes";
import { computeUnitDeltas } from "@/data/unitMetrics";
import { metasData, metasRede, syncMetasFromSheets } from "@/data/metas";
import { formatMonthLong, getLastClosedMonth, getMonthToOpen, isPartialMonth } from "@/data/periods";
import {
  getLatestData, getDataByMonth, getDataByMonthRede, comparePeriods, dashboardData, dashboardDataRede,
  getUnitData, syncDashboardDataFromSheets, evoAtualizadoEm, receitaComplementar,
} from "@/data/dashboardData";
import { Button } from "@/components/ui/button";
import { Sidebar, MobileDrawer } from "@/components/Sidebar";
import { Notice } from "@/components/Notice";
import { DonutList } from "@/components/DonutList";
import { RefreshCw, LogOut, Menu } from "lucide-react";
import { brlCurto } from "@/components/kpi/tabSpecs";
import { cn } from "@/lib/utils";
import { ehDono, temSessao, getUsuario, podeAtualizar, podeGerarRelatorios, podeGerirAcessos, podeVerComo, podeCompararTaxasCartao, podePreencherChecklist, podeVerObras, podeVerJuridico, podeVerQualidade, podeVerEscalas, podeVerDocumentos, podeVerRoyalties, sair, unidadesProprias } from "@/lib/auth";
import { toast } from "@/hooks/use-toast";

// Telas que não abrem de cara: o código delas só é baixado quando a pessoa entra nelas (o site abre mais rápido).
// Se o Atlas foi publicado de novo com a página aberta, o arquivo antigo da tela some: recarrega uma vez para pegar a versão nova.
const RECARREGOU = "atlas-recarregou-tela";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function telaSobDemanda<K extends string, M extends Record<K, ComponentType<any>>>(carregar: () => Promise<M>, nome: K) {
  return lazy<M[K]>(async () => {
    try {
      const m = await carregar();
      try { sessionStorage.removeItem(RECARREGOU); } catch { /* sem armazenamento */ }
      return { default: m[nome] };
    } catch (e) {
      let ja = false;
      try { ja = sessionStorage.getItem(RECARREGOU) === "1"; sessionStorage.setItem(RECARREGOU, "1"); } catch { ja = true; }
      if (!ja) { window.location.reload(); return new Promise<never>(() => {}); }
      throw e;
    }
  });
}
const CampanhasTab = telaSobDemanda(() => import("@/components/tabs/CampanhasTab"), "CampanhasTab");
const InstagramTab = telaSobDemanda(() => import("@/components/tabs/InstagramTab"), "InstagramTab");
const InfluenciadoresTab = telaSobDemanda(() => import("@/components/tabs/InfluenciadoresTab"), "InfluenciadoresTab");
const AlunosTab = telaSobDemanda(() => import("@/components/tabs/AlunosTab"), "AlunosTab");
const RetencaoTab = telaSobDemanda(() => import("@/components/tabs/RetencaoTab"), "RetencaoTab");
const BenchmarkTab = telaSobDemanda(() => import("@/components/tabs/BenchmarkTab"), "BenchmarkTab");
const CatracaTab = telaSobDemanda(() => import("@/components/tabs/CatracaTab"), "CatracaTab");
const RiscosTab = telaSobDemanda(() => import("@/components/tabs/RiscosTab"), "RiscosTab");
const MetasTab = telaSobDemanda(() => import("@/components/tabs/MetasTab"), "MetasTab");
const AcessosTab = telaSobDemanda(() => import("@/components/tabs/AcessosTab"), "AcessosTab");
const RelatoriosTab = telaSobDemanda(() => import("@/components/tabs/RelatoriosTab"), "RelatoriosTab");
const RoyaltiesTab = telaSobDemanda(() => import("@/components/tabs/RoyaltiesTab"), "RoyaltiesTab");
const JuridicoTab = telaSobDemanda(() => import("@/components/tabs/JuridicoTab"), "JuridicoTab");
const QualidadeTab = telaSobDemanda(() => import("@/components/tabs/QualidadeTab"), "QualidadeTab");
const GeradorDeEscalas = lazy(() => import("@/escalas/GeradorDeEscalas"));
const EstudosPontoTab = telaSobDemanda(() => import("@/components/tabs/EstudosPontoTab"), "EstudosPontoTab");
const AjudaTab = telaSobDemanda(() => import("@/components/tabs/AjudaTab"), "AjudaTab");
const NovidadesTab = telaSobDemanda(() => import("@/components/tabs/AjudaTab"), "NovidadesTab");

/** Intervalo da atualização automática dos dados (planilha e metas). */
const AUTO_REFRESH_MS = 5 * 60 * 1000;

/** Aba guardada no endereço (#id), se for uma aba que existe. "acessos" só abre para o dono (a tela confere de novo). */
const ABAS = new Set(TODOS_OS_MENUS.map((n) => n.id));
const ABAS_GERENCIAL = SUBMENUS.gerencial;
function abaDoEndereco(): string | null {
  try {
    const id = enderecoAtual(decodeURIComponent(window.location.hash.slice(1))).split("/")[0];
    return ABAS.has(id) ? id : null;
  } catch {
    return null;
  }
}
/** Submenu guardado no endereço (#gerencial/notas → "notas"); cada tela confere se a aba existe. */
function subDoEndereco(): string | null {
  try {
    return enderecoAtual(decodeURIComponent(window.location.hash.slice(1))).split("/")[1] || null;
  } catch {
    return null;
  }
}

const Index = () => {
  const [selectedMonth, setSelectedMonth] = useState("");
  const [compareMonth, setCompareMonth] = useState<string | null>(null);
  // Perfil de uma unidade só: a unidade já vem escolhida (não existe "rede" para essa pessoa).
  const [selectedUnit, setSelectedUnit] = useState<string | null>(() => { const p = unidadesProprias(); return p?.length === 1 ? p[0] : null; });
  /** Unidade aberta pelos links de nome; a página de detalhe começa nela. */
  // Marketing (Campanhas e Anúncios) tem seletor de unidade próprio e avisa a unidade escolhida, para o cabeçalho acompanhar.
  const [unidadeDaAba, setUnidadeDaAba] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  // A aba fica no endereço (#campanhas, #financeiro...): recarregar a página volta para ela, o link leva direto e o "voltar" do navegador funciona.
  const [activeTab, setActiveTab] = useState(() => abaDoEndereco() ?? "executiva");
  const [trocandoSenha, setTrocandoSenha] = useState(false);
  const [subAba, setSubAba] = useState<string | null>(() => subDoEndereco());
  /** Telas com filtro próprio no lugar do filtro do topo: Campanhas e Anúncios. */
  const abaMarketing = activeTab === "campanhas" ? abaAtiva(SUBMENUS.campanhas, subAba) : null;
  const seletorProprio = abaMarketing !== null && abaMarketing !== "instagram" && abaMarketing !== "artes";
  /** Telas que não dependem do mês (o Instagram mostra o que está guardado, pelos últimos dias). */
  const semMes = abaMarketing === "instagram" || abaMarketing === "artes";
  useEffect(() => {
    const aoVoltar = () => { setActiveTab(abaDoEndereco() ?? "executiva"); setSubAba(subDoEndereco()); };
    window.addEventListener("popstate", aoVoltar);
    return () => window.removeEventListener("popstate", aoVoltar);
  }, []);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  /** Novidades não vistas: bolinha no botão do menu do celular (no menu, o número fica em "Novidades"). */
  const novidadesNovas = useNovidadesNaoVistas();
  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try { return localStorage.getItem("wg-sidebar-collapsed") === "1"; } catch { return false; }
  });
  const toggleSidebar = () => setSidebarCollapsed((c) => {
    try { localStorage.setItem("wg-sidebar-collapsed", c ? "0" : "1"); } catch { /* armazenamento indisponível */ }
    return !c;
  });
  const mainRef = useRef<HTMLElement>(null);
  /** Abre um menu (`id`) ou um submenu dele (`id/aba`, ex.: "gerencial/notas"). */
  const changeTab = (id: string) => {
    const [tela, sub] = enderecoAtual(id).split("/");
    // clicou no menu em que já está: avisa a tela (os Estudos de ponto voltam para a lista de estudos)
    if (tela === activeTab) window.dispatchEvent(new CustomEvent("atlas:mesmo-menu", { detail: tela }));
    setActiveTab(tela);
    setSubAba(sub ?? null);
    try { if (window.location.hash !== `#${enderecoAtual(id)}`) window.history.pushState(null, "", `#${enderecoAtual(id)}`); } catch { /* navegador sem histórico: segue sem guardar */ }
    mainRef.current?.scrollIntoView({ block: "start" });
  };
  // Abrir uma unidade compara períodos: no mês em andamento quase tudo está parcial ou sem dado,
  // então o mês passa para o último mês fechado (dá para voltar pelo filtro).
  const openUnit = (name: string) => {
    const fechado = getLastClosedMonth(dashboardData.map((d) => d.month));
    setSelectedMonth((cur) => (fechado && isPartialMonth(cur) ? fechado : cur));
    setSelectedUnit(name); // a unidade vai para o filtro do topo: o mesmo filtro vale em todas as abas
    changeTab("benchmark/posicao");
  };
  const [, forceTick] = useState(0);

  /** `keepSelection`: atualização automática, que não troca o mês que o usuário está olhando. */
  const refresh = async (silent = false, keepSelection = false) => {
    setSyncing(true);
    const [res] = await Promise.all([syncDashboardDataFromSheets(), syncMetasFromSheets()]);
    setSyncing(false);
    if (res.ok) {
      setLoadedAt(new Date());
      // Ao entrar, abre no mês atual (parcial, em andamento); se o mês atual ainda não tem dados, no mais recente que existe.
      const abre = getMonthToOpen(dashboardData.map((d) => d.month)) ?? getLatestData().month;
      setSelectedMonth((cur) => (keepSelection && cur ? cur : abre));
      forceTick((n) => n + 1);
      if (!silent) toast({ title: "Dados atualizados", description: `${res.count} meses carregados.` });
    } else if (!silent) {
      toast({ title: "Falha ao atualizar", description: res.error, variant: "destructive" });
    }
  };

  useEffect(() => {
    refresh(true);
    // Acompanhamento em tempo real: recarrega a planilha a cada 5 minutos, só com a aba visível.
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh(true, true);
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fullMonthData = (selectedMonth ? getDataByMonth(selectedMonth) : null) || getLatestData();
  // O painel apareceu: a tela de carregar volta a seguir a regra normal (clara para quem tem sessão).
  useEffect(() => { if (fullMonthData.month) seguirComAbeturaAzul(false); }, [fullMonthData.month]);
  const unitData = selectedUnit ? getUnitData(fullMonthData.month, selectedUnit) : null;


  // O Overview segue o filtro de unidade como as outras telas: sem filtro, a rede (ou, no perfil de unidades, a soma das unidades da pessoa);
  // com uma unidade, só ela. É o único lugar dos números principais do mês; as abas mostram o detalhe. O Benchmark mostra sempre todas.
  const soAsProprias = unidadesProprias();
  const semFiltroDeUnidade = false;
  /** Telas sem mês nem unidade: Usuários, Novidades e Central de ajuda. */
  const semFiltros = activeTab === "acessos" || activeTab === "relatorios" || activeTab === "franqueadora" || activeTab === "documentos" || activeTab === "manuais" || activeTab === "qualidade" || activeTab === "escalas" || activeTab === "estudos-de-ponto" || activeTab === "unidades-em-obra" || activeTab === "ajuda" || activeTab === "novidades";
  const comBotaoDeUnidade = !semFiltroDeUnidade && !seletorProprio && !semFiltros;
  const comparison = compareMonth ? comparePeriods(fullMonthData.month, compareMonth, semFiltroDeUnidade || activeTab === "benchmark" ? null : selectedUnit) : null;

  const months = dashboardData.map((d) => d.month);
  const evalMonth = getLastClosedMonth(months);
  // Perfil de unidades: o "total" é a soma das unidades da pessoa, então nem a meta da rede (TOTAL) nem os
  // alertas "da rede" valem (comparavam R$ milhões da rede com a soma de uma ou duas unidades).
  const alerts = soAsProprias
    ? computeAlerts(dashboardData, metasData.filter((m) => m.unit !== "TOTAL")).filter((a) => a.unit !== "Rede")
    : computeAlerts(dashboardData, metasData);
  // Alertas do mês em andamento (o que fazer agora): base do Plano de ação, do Overview e do número ao lado de "Alertas" no menu.
  const vigentes = computeAlertasVigentes(dashboardData, soAsProprias ? metasData.filter((m) => m.unit !== "TOTAL") : metasData, { atualizadoEm: evoAtualizadoEm, incluirRede: !soAsProprias });
  const criticosDoMes = vigentes.alertas.filter((a) => a.severity === "critical").length;
  // A Visão Executiva e o Benchmark olham a rede inteira (para quem tem acesso só a algumas unidades, as outras vêm com o nome escondido).
  const monthsRede = dashboardDataRede.map((d) => d.month);
  const evalMonthRede = getLastClosedMonth(monthsRede);
  const evalIdxRede = evalMonthRede ? monthsRede.indexOf(evalMonthRede) : -1;
  const unitDeltasRede = evalIdxRede > 0 ? computeUnitDeltas(dashboardDataRede[evalIdxRede], dashboardDataRede[evalIdxRede - 1]) : [];
  const redeMonthData = getDataByMonthRede(fullMonthData.month) ?? fullMonthData;
  const selIdxRede = monthsRede.indexOf(redeMonthData.month);
  const redePrevMonthData = selIdxRede > 0 ? dashboardDataRede[selIdxRede - 1] : undefined;
  const selIdx = months.indexOf(fullMonthData.month);
  const prevMonthData = selIdx > 0 ? dashboardData[selIdx - 1] : undefined;
  const partialSelected = isPartialMonth(fullMonthData.month);
  // Indicadores em meia-lua: rede ou unidade selecionada, sempre comparados ao mês anterior (e ao mesmo mês do ano anterior se fechado).
  const kpiUnit = selectedUnit && unitData ? selectedUnit : null;
  const kpiCtx: KpiContext = {
    cur: viewFor(fullMonthData.month, kpiUnit) ?? fullMonthData,
    // Com um mês de comparação marcado, os velocímetros mostram só ele (qualquer mês/ano); sem marcação, mês anterior e mesmo mês do ano anterior.
    prev: viewFor(compareMonth ?? prevMonthData?.month, kpiUnit),
    ly: partialSelected || compareMonth ? undefined : viewFor(sameMonthLastYear(fullMonthData.month), kpiUnit),
    partial: partialSelected,
  };
  // Receitas complementares da rede ou da unidade selecionada (com Brinquedoteca, WG Plus e Pro+).
  const rc = kpiCtx.cur.total;

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(value);


  const parseMonth = (value: string) => {
    const [y, m] = value.split("-").map(Number);
    return new Date(y, (m || 1) - 1, 1);
  };

  const formatDate = (month: string) => {
    if (!month) return "";
    const date = parseMonth(month);
    return date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  };

  // Registro de atividade: a tela aberta (com a unidade e o mês que a pessoa está vendo) é anotada no servidor, no máximo a cada 5 minutos por combinação.
  const mesVisto = fullMonthData.month;
  useEffect(() => { if (mesVisto) registrarTela(subAba ? `${activeTab}/${subAba}` : activeTab, { unidade: selectedUnit, mes: mesVisto }); }, [activeTab, subAba, selectedUnit, mesVisto]);

  if (!fullMonthData.month) return <Abertura mensagem="Carregando os resultados da rede" />;

  return (
    <UnitNavProvider value={openUnit}>
    <div className="min-h-screen bg-background lg:flex">
      <MarcaDagua />
      <Kairos onAbrirTela={changeTab} />
      <Sidebar
        active={activeTab}
        onChange={changeTab}
        criticalCount={criticosDoMes}
        collapsed={sidebarCollapsed}
        onToggleCollapsed={toggleSidebar}
      />
      {trocandoSenha && <TrocarSenha onFeito={() => setTrocandoSenha(false)} onCancelar={() => setTrocandoSenha(false)} />}
      <MobileDrawer open={drawerOpen} onClose={closeDrawer} active={activeTab} onChange={changeTab} criticalCount={criticosDoMes} />

      <div className="flex-1 min-w-0">
        <div role="note" className="flex items-center justify-center gap-2 border-b border-border px-3 py-1.5 text-center text-xs text-muted-foreground sm:text-sm">
          <span className="rounded-full bg-primary px-2 py-px text-[11px] font-bold text-primary-foreground">Beta</span>
          <span>Você está usando uma versão beta do Atlas: ela continua evoluindo e pode ter ajustes e pequenas falhas.</span>
        </div>
        <header className="border-b border-border sticky top-0 z-40 bg-white/85 backdrop-blur-md">
          <div className="px-3 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={novidadesNovas > 0 ? "Abrir menu de navegação (há novidades)" : "Abrir menu de navegação"}
                aria-haspopup="dialog"
                className="relative lg:hidden rounded-xl p-2 -ml-1 text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Menu className="w-5 h-5" aria-hidden />
                {novidadesNovas > 0 && <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-primary" aria-hidden />}
              </button>
            </div>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {loadedAt && (
              <p
                className="hidden xl:block text-xs text-muted-foreground tabular-nums"
                title="Primeira hora: quando este navegador buscou os dados. EVO atualizado: última vez que a rotina leu o EVO (faturamento, recebimento e inadimplência). Não indica a última edição da planilha."
              >
                Dados carregados às {loadedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                {evoAtualizadoEm && <> · EVO atualizado em {new Date(evoAtualizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</>}
              </p>
            )}
            {/* Unidade ou rede: um botão só, no canto do cabeçalho, para todas as telas que filtram por unidade. */}
            {comBotaoDeUnidade && <BotaoUnidade id="filtro-unidade" className="hidden sm:flex" value={selectedUnit} onChange={setSelectedUnit} />}
            <ColegasOnline />
            <VerComo className="hidden xl:flex" />
            {getUsuario() && !getUsuario()!.legado && (
              <button
                type="button"
                onClick={() => setTrocandoSenha(true)}
                className="hidden md:block max-w-[14rem] truncate rounded text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                title={`${getUsuario()!.email} · clique para trocar a senha`}
                aria-label={`${getUsuario()!.nome}: trocar senha`}
              >
                {getUsuario()!.nome}
              </button>
            )}
            {podeAtualizar() && (
              <button
                type="button"
                onClick={() => refresh(false)}
                disabled={syncing}
                aria-label={syncing ? "Atualizando da planilha" : "Atualizar da planilha"}
                title={`${syncing ? "Atualizando da planilha…" : "Atualizar da planilha"}${loadedAt ? ` · dados carregados às ${loadedAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}${evoAtualizadoEm ? ` · EVO atualizado em ${new Date(evoAtualizadoEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}` : ""}`}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm transition-colors hover:border-foreground/25 hover:text-foreground disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} aria-hidden />
              </button>
            )}
            {temSessao() && (
              <Button variant="ghost" size="sm" onClick={sair} aria-label="Sair" className="shrink-0 text-xs font-medium">
                <LogOut className="w-4 h-4" aria-hidden />
                <span className="hidden sm:inline">Sair</span>
              </Button>
            )}
            </div>
          </div>
          <AvisoVerComo />
          {/* Celular e tablet: o botão de unidade (celular) e o "Ver como" (só o dono; no computador ele fica no cabeçalho) vão para uma linha própria, para não espremer o título. */}
          {(comBotaoDeUnidade || podeVerComo()) && (
            <div className={cn("flex items-center gap-2 px-3 pb-3 xl:hidden", !podeVerComo() && "sm:hidden")}>
              {comBotaoDeUnidade && (
                <div className="min-w-0 flex-1 sm:hidden">
                  <BotaoUnidade id="filtro-unidade-celular" className="w-full max-w-none" value={selectedUnit} onChange={setSelectedUnit} />
                </div>
              )}
              <VerComo className="ml-auto shrink-0" />
            </div>
          )}
        </header>

        <main ref={mainRef} className="px-3 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-5 sm:space-y-8 max-w-[1600px] scroll-mt-20">
        {/* Filtros */}
        {!seletorProprio && !semMes && !semFiltros && <DateFilter
          selectedMonth={fullMonthData.month}
          compareMonth={compareMonth}
          onMonthChange={setSelectedMonth}
          onCompareMonthChange={setCompareMonth}
        />}

        <Suspense fallback={<p className="py-10 text-center text-sm text-muted-foreground">Carregando a tela…</p>}>
        {/* Comparativo */}
        {comparison && !seletorProprio && !semMes && !semFiltros && (
          <section>
            <SectionTitle>Comparativo de períodos</SectionTitle>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
              <ComparisonCard title="Faturamento" value1={comparison.faturamento.month1} value2={comparison.faturamento.month2} diff={comparison.faturamento.diff} month1={comparison.month1} month2={comparison.month2} format="currency" />
              <ComparisonCard title="Ticket Médio" value1={comparison.ticketMedio.month1} value2={comparison.ticketMedio.month2} diff={comparison.ticketMedio.diff} month1={comparison.month1} month2={comparison.month2} format="currency" />
              <ComparisonCard title="Adimplentes" value1={comparison.adimplentes.month1} value2={comparison.adimplentes.month2} diff={comparison.adimplentes.diff} month1={comparison.month1} month2={comparison.month2} format="number" />
              <ComparisonCard title="Taxa de Churn" value1={comparison.churn.month1.toFixed(1)} value2={comparison.churn.month2.toFixed(1)} diff={comparison.churn.diff} month1={comparison.month1} month2={comparison.month2} format="percentage" invertColors />
              <ComparisonCard title="Conversão de cadastros" value1={comparison.icv.month1.toFixed(1)} value2={comparison.icv.month2.toFixed(1)} diff={comparison.icv.diff} month1={comparison.month1} month2={comparison.month2} format="percentage" />
              <ComparisonCard title="Vendas Online" value1={comparison.vendasOnline.month1} value2={comparison.vendasOnline.month2} diff={comparison.vendasOnline.diff} month1={comparison.month1} month2={comparison.month2} format="currency" />
              <ComparisonCard title="Novos Contratos" value1={comparison.novosContratos.month1} value2={comparison.novosContratos.month2} diff={comparison.novosContratos.diff} month1={comparison.month1} month2={comparison.month2} format="number" />
              <ComparisonCard title="Saldo de contratos" value1={comparison.saldoClientes.month1} value2={comparison.saldoClientes.month2} diff={comparison.saldoClientes.diff} month1={comparison.month1} month2={comparison.month2} format="number" />
              <ComparisonCard title="Taxa de Inadimplência" value1={comparison.inadimplenciaPerc.month1.toFixed(1)} value2={comparison.inadimplenciaPerc.month2.toFixed(1)} diff={comparison.inadimplenciaPerc.diff} month1={comparison.month1} month2={comparison.month2} format="percentage" invertColors />
              <ComparisonCard title="Taxa de Renovação" value1={comparison.renovacoes.month1.toFixed(1)} value2={comparison.renovacoes.month2.toFixed(1)} diff={comparison.renovacoes.diff} month1={comparison.month1} month2={comparison.month2} format="percentage" />
            </div>
          </section>
        )}

        {partialSelected && activeTab !== "executiva" && activeTab !== "metas" && !seletorProprio && !semMes && !semFiltros && (
          <Notice discreto><b className="inline-block first-letter:uppercase">{formatDate(fullMonthData.month)}</b> está em andamento: os valores são parciais.</Notice>
        )}

        {activeTab === "executiva" && (
          <ExecutivaTab
            {...(kpiUnit
              ? { month: viewFor(fullMonthData.month, kpiUnit) ?? fullMonthData, prev: viewFor(compareMonth ?? prevMonthData?.month, kpiUnit), metas: metasData, serie: dashboardData.map((m) => viewFor(m.month, kpiUnit)).filter((m): m is NonNullable<typeof m> => !!m), unidades: [kpiUnit] }
              : soAsProprias
              ? { month: fullMonthData, prev: compareMonth ? getDataByMonth(compareMonth) ?? prevMonthData : prevMonthData, metas: metasData, serie: dashboardData, unidades: soAsProprias }
              : { month: redeMonthData, prev: compareMonth ? getDataByMonthRede(compareMonth) ?? redePrevMonthData : redePrevMonthData, metas: metasRede, serie: dashboardDataRede })}
            comparaMesEscolhido={!!compareMonth}
            onOpenMetas={() => changeTab("metas")}
          />
        )}

        {activeTab === "gerencial" && (() => {
          // Gerencial: o antigo Comercial e o antigo Financeiro num menu só (decisão do dono, 23/11/2026). A aba Despesas ("Em breve") é só do dono.
          const abasGerencial = ehDono() ? ABAS_GERENCIAL : ABAS_GERENCIAL.filter((a) => !ABAS_SO_DONO.has(`gerencial/${a.id}`));
          const aba = abaAtiva(abasGerencial, subAba);
          const mes = formatMonthLong(fullMonthData.month), quem = selectedUnit ?? "Rede";
          return (
          <section>
            <SectionTitle>Gerencial</SectionTitle>
            <Abas tela="gerencial" titulo="Gerencial" abas={abasGerencial} ativa={aba} onChange={(s) => changeTab(`gerencial/${s}`)} />
            {aba === "vendas" && (<>
              <div className="mb-8"><KpiGrid ctx={kpiCtx} specs={comercialSpecs} /></div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                <NovosContratosChart selectedUnit={selectedUnit} />
                <VendasOnlineChart selectedUnit={selectedUnit} />
              </div>
              <div className="mb-6"><VendasPorDia total={kpiCtx.cur.total} month={fullMonthData.month} partial={partialSelected} unit={selectedUnit} atualizadoEm={evoAtualizadoEm} metas={metasData} /></div>
              <div className="mb-6"><ContratosVendidos total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} porFamilia={!selectedUnit} /></div>
              <div className="mb-6"><VouchersUsados total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} /></div>
              <div className="mb-6"><DescontoDado total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} /></div>
              <div className="mb-6"><VendedoresVendas total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} /></div>
            </>)}
            {aba === "oportunidades" && (<>
              <div className="mb-6"><OrigemOportunidades total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} /></div>
              <div className="mb-6"><PerfilOportunidades total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} /></div>
              <div className="mb-6"><PerfilExAlunos total={kpiCtx.cur.total} monthLabel={mes} unitLabel={quem} /></div>
              <div className="mb-6 grid grid-cols-1 gap-6 xl:grid-cols-2">
                <TempoParaConverter total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} />
                <ConsultoresConversao total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} />
              </div>
              {!selectedUnit && <div className="mb-6"><OportunidadesPorUnidade units={getDataByMonth(fullMonthData.month)?.units ?? []} monthLabel={mes} partial={partialSelected} /></div>}
            </>)}
            {aba === "complementares" && (<>
              <SectionTitle hint={selectedUnit ? `Soma das receitas complementares de ${selectedUnit}` : "Soma das receitas complementares da rede; escolha uma unidade no filtro para ver só ela"}>Receitas complementares</SectionTitle>
              <div className="mb-6"><KpiGrid ctx={kpiCtx} specs={[receitaComplementarSpec]} columns="xl:grid-cols-4" /></div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              <DonutList
                title="Receitas complementares"
                subtitle="Participação de cada receita na soma"
                center={{ value: brlCurto(receitaComplementar(rc)), caption: "soma" }}
                empty="Sem receitas complementares lançadas neste mês."
                items={[
                  { label: "Diárias", value: rc.diarias, color: "hsl(222 25% 22%)", valueText: formatCurrency(rc.diarias) },
                  { label: "Taxa de personal", value: rc.personal, color: "hsl(350 83% 42%)", valueText: formatCurrency(rc.personal) },
                  { label: "Brinquedoteca", value: rc.kids ?? 0, color: "hsl(222 14% 40%)", valueText: formatCurrency(rc.kids ?? 0) },
                  { label: "WG Plus", value: rc.plus ?? 0, color: "hsl(222 12% 55%)", valueText: formatCurrency(rc.plus ?? 0) },
                  { label: "Pro+", value: rc.proMais ?? 0, color: "hsl(222 12% 68%)", valueText: formatCurrency(rc.proMais ?? 0) },
                  { label: "Camisetas", value: rc.camisetas, color: "hsl(222 14% 52%)", valueText: formatCurrency(rc.camisetas) },
                  { label: "Coqueteleiras", value: rc.coqueteleiras, color: "hsl(220 14% 78%)", valueText: formatCurrency(rc.coqueteleiras) },
                ].sort((a, b) => b.value - a.value)}
              />
                <ProdutosVendidos total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} />
              </div>
            </>)}
            {aba === "despesas" && <EmBreve titulo="Despesas" descricao="Contas a pagar, contas pagas e gráficos de despesas, vindos da integração com o sistema financeiro." />}
            {aba === "recebimento" && (<>
              {/* Faturamento, pagamentos e inadimplência ficam no Overview; aqui só o que é do financeiro (ticket e adimplentes) */}
              <div className="mb-6"><KpiGrid ctx={kpiCtx} specs={[...financeiroSpecs, ...retencaoSpecs(false).filter((s) => s.title === "Adimplentes")]} columns="lg:grid-cols-3">
                {/* Velocímetro de despesas: só o dono vê, e só ganha número quando a integração (contas a pagar) existir */}
                {ehDono() && <KpiGaugeCard title="Despesas" value="—" fill={0} marker={null} tone="neutral" details={[{ text: "Em breve: vem da integração de contas a pagar", tone: "neutral" }]} />}
              </KpiGrid></div>
              <div className="mb-6"><FaturamentoProjecao total={kpiCtx.cur.total} month={fullMonthData.month} partial={partialSelected} unit={selectedUnit} atualizadoEm={evoAtualizadoEm} /></div>
              <div className="grid grid-cols-1 gap-6 mb-10">
                <RevenueChart selectedUnit={selectedUnit} />
              </div>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-10">
                {partialSelected && <div className="xl:col-span-2"><CartaoAReceber total={kpiCtx.cur.total} units={fullMonthData.units} month={fullMonthData.month} hoje={hojeBR()} unitLabel={quem} porUnidade={!selectedUnit} /></div>}
                <FormasPagamento total={kpiCtx.cur.total} monthLabel={mes} unitLabel={quem} />
                <BandeirasCartao total={kpiCtx.cur.total} monthLabel={mes} unitLabel={quem} />
                <GatewaysCartao total={kpiCtx.cur.total} monthLabel={mes} unitLabel={quem} />
                <TaxasCobradas total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} />
                {podeCompararTaxasCartao() && !selectedUnit && <div className="xl:col-span-2"><TaxaCartaoPorUnidade units={fullMonthData.units} monthLabel={mes} /></div>}
              </div>
            </>)}
            {aba === "cobranca" && (
              <div className="grid grid-cols-1 gap-6 mb-10">
                <InadimplenciaChart selectedUnit={selectedUnit} />
                <CobrancasRecusa total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem}
                  historico={historicoRecuperacao(dashboardData.map((m) => ({ month: m.month, c: selectedUnit ? getUnitData(m.month, selectedUnit)?.cobrancasCoorte : m.total.cobrancasCoorte })), fullMonthData.month, hojeBR())} />
                <SaldoDevedorCard total={kpiCtx.cur.total} month={fullMonthData.month} monthLabel={mes} partial={partialSelected} unit={selectedUnit} />
                <InadPerfilCard total={kpiCtx.cur.total} monthLabel={mes} partial={partialSelected} unitLabel={quem} />
                <InadAcessoCard quadro={quadroInadAcesso(fullMonthData, selectedUnit)} monthLabel={mes} unitLabel={quem} partial={partialSelected} />
              </div>
            )}
            {aba === "notas" && (
              <div className="grid grid-cols-1 gap-6 mb-10">
                <NotasFiscaisCard total={kpiCtx.cur.total} month={fullMonthData.month} monthLabel={mes} partial={partialSelected} unit={selectedUnit} />
              </div>
            )}
          </section>
          );
        })()}

        {activeTab === "alunos" && <AlunosTab ctx={kpiCtx} month={fullMonthData.month} unit={kpiUnit} aba={subAba} onAba={(s) => changeTab(`alunos/${s}`)} />}

        {activeTab === "catraca" && <CatracaTab ctx={kpiCtx} month={fullMonthData.month} unit={kpiUnit} aba={subAba} onAba={(s) => changeTab(`catraca/${s}`)} />}

        {activeTab === "retencao" && <RetencaoTab ctx={kpiCtx} month={fullMonthData.month} unit={kpiUnit} aba={subAba} onAba={(s) => changeTab(`retencao/${s}`)} />}

        {activeTab === "benchmark" && (
          <BenchmarkTab
            selectedMonth={fullMonthData.month}
            evalMonth={evalMonthRede}
            prevEvalMonth={evalIdxRede > 0 ? dashboardDataRede[evalIdxRede - 1].month : null}
            deltas={unitDeltasRede}
            unit={selectedUnit}
            aba={subAba}
            onAba={(s) => changeTab(`benchmark/${s}`)}
          />
        )}


        {activeTab === "campanhas" && (
          <CampanhasTab
            initialUnit={selectedUnit}
            onUnitChange={setUnidadeDaAba}
            month={fullMonthData.month}
            aba={subAba}
            onAba={(s) => changeTab(`campanhas/${s}`)}
            instagram={<InstagramTab unit={selectedUnit} />}
            influenciadores={<InfluenciadoresTab unit={selectedUnit} />}
          />
        )}

        {activeTab === "metas" && <MetasTab data={dashboardData} metas={metasData} month={fullMonthData.month} unit={selectedUnit} atualizadoEm={evoAtualizadoEm} />}

        {activeTab === "plano" && <PlanoAcaoTab res={vigentes} unit={selectedUnit} atualizadoEm={evoAtualizadoEm} unidades={dashboardData.find((d) => d.month === vigentes.month)?.units.map((u) => u.name) ?? []} onAbrirTela={changeTab} onOpenAlertas={() => changeTab("riscos/mes")} />}

        {activeTab === "riscos" && (() => {
          const aba = abaAtiva(SUBMENUS.riscos, subAba);
          return (
            <section>
              <Abas tela="riscos" titulo="Alertas" abas={SUBMENUS.riscos} ativa={aba} onChange={(s) => changeTab(`riscos/${s}`)} />
              {aba === "mes"
                ? <div className="space-y-4"><SectionTitle>{vigentes.month ? `Alertas de ${formatMonthLong(vigentes.month)}` : "Alertas do mês em andamento"}</SectionTitle><AlertasVigentesLista res={vigentes} unit={selectedUnit} onAbrirTela={changeTab} /></div>
                : <RiscosTab alerts={alerts} evalMonth={evalMonth} unit={selectedUnit} />}
            </section>
          );
        })()}

        {activeTab === "acessos" && podeGerirAcessos() && <AcessosTab />}

        {activeTab === "franqueadora" && (podeVerRoyalties() || podeVerJuridico()) && (() => {
          const abasF = SUBMENUS.franqueadora.filter((a) => (a.id === "royalties" ? podeVerRoyalties() : a.id === "juridico" ? podeVerJuridico() : ehDono()));
          const aba = abaAtiva(abasF, subAba);
          return (
            <section className="space-y-4">
              <SectionTitle level="page">Franqueadora</SectionTitle>
              {abasF.length > 1 && <Abas tela="franqueadora" titulo="Franqueadora" abas={abasF} ativa={aba} onChange={(s) => changeTab(`franqueadora/${s}`)} />}
              {aba === "royalties" ? <RoyaltiesTab semTitulo /> : aba === "juridico" ? <JuridicoTab semTitulo /> : <FichasTab />}
            </section>
          );
        })()}

        {activeTab === "documentos" && podeVerDocumentos() && <DocumentosTab />}

        {activeTab === "manuais" && (() => {
          const aba = abaAtiva(SUBMENUS.manuais, subAba);
          return (
            <section className="space-y-4">
              <SectionTitle level="page">Manuais</SectionTitle>
              <Abas tela="manuais" titulo="Manuais" abas={SUBMENUS.manuais} ativa={aba} onChange={(s) => changeTab(`manuais/${s}`)} />
              {aba === "unidades" ? <LogosUnidadesTab /> : <ManuaisTab aba={aba as "funcionamento" | "marca"} />}
            </section>
          );
        })()}

        {activeTab === "qualidade" && (podeVerQualidade() || podePreencherChecklist()) && <QualidadeTab />}

        {activeTab === "escalas" && podeVerEscalas() && <Suspense fallback={<p className="text-sm text-muted-foreground">Carregando…</p>}><GeradorDeEscalas /></Suspense>}
        {activeTab === "estudos-de-ponto" && <EstudosPontoTab />}

        {activeTab === "unidades-em-obra" && (ehDono() || podeVerObras()) && <ObrasTab />}

        {activeTab === "relatorios" && podeGerarRelatorios() && <RelatoriosTab dados={dashboardData} atualizadoEm={evoAtualizadoEm} metas={metasData} vigentes={vigentes} />}

        {activeTab === "novidades" && <NovidadesTab onAbrirTela={changeTab} />}
        {activeTab === "ajuda" && <AjudaTab aba={subAba} onAba={(id) => changeTab(id ? `ajuda/${id}` : "ajuda")} onAbrirTela={changeTab} />}
        </Suspense>
        </main>
      </div>
    </div>
    </UnitNavProvider>
  );
};

export default Index;
