import { KeyRound, LifeBuoy, LayoutDashboard, Sparkles, TrendingUp, Users, UserCheck, BarChart3, DoorOpen, ListChecks, Megaphone, Target, ShieldAlert, Presentation, Landmark, Scale, ClipboardCheck, CalendarDays, MapPinned, HardHat, FolderOpen, BookOpen, type LucideIcon } from "lucide-react";

import type { Aba } from "@/components/Abas";

/** `oculto`: a tela existe (endereço, busca) mas não aparece na barra lateral; é aberta por outro lugar. Hoje nenhum item usa. */
export interface NavItem { id: string; label: string; icon: LucideIcon; oculto?: boolean }

// Fonte única da navegação: a sidebar (desktop) e o drawer (celular) leem esta lista, numa sequência só (sem títulos de grupo).
// Os ids ficam como eram (o endereço #id não muda); só os nomes e a ordem mudaram.
export const NAV_ITEMS: NavItem[] = [
  { id: "executiva", label: "Visão geral", icon: LayoutDashboard },
  // Alertas voltou para o menu, logo abaixo de Overview, com o número de críticos ao lado (pedido do dono, 24/11/2026); saiu do cabeçalho
  { id: "riscos", label: "Alertas", icon: ShieldAlert },
  { id: "plano", label: "Plano de ação", icon: ListChecks },
  { id: "metas", label: "Metas", icon: Target },
  // Gerencial (decisão do dono, 23/11/2026): junta o antigo Comercial e o antigo Financeiro, sem as abas Resumo
  { id: "gerencial", label: "Gerencial", icon: TrendingUp },
  { id: "alunos", label: "Alunos", icon: Users },
  { id: "catraca", label: "Acessos na catraca", icon: DoorOpen },
  { id: "retencao", label: "Retenção", icon: UserCheck },
  { id: "campanhas", label: "Marketing", icon: Megaphone },
  { id: "benchmark", label: "Ranking da rede", icon: BarChart3 },
];

/** Rodapé do menu, fora da sequência das telas de trabalho: Novidades (com o número das não vistas) e a Central de ajuda. */
export const NAV_RODAPE: NavItem[] = [
  { id: "novidades", label: "Novidades", icon: Sparkles },
  { id: "ajuda", label: "Central de ajuda", icon: LifeBuoy },
];
const USUARIOS: NavItem = { id: "acessos", label: "Usuários", icon: KeyRound };
/** Só aparece para dono, Master e quem o dono liberou. */
const FRANQUEADORA: NavItem = { id: "franqueadora", label: "Franqueadora", icon: Landmark };
/** Arquivos das unidades: dono e Master sempre; quem tem acesso a unidades, com a permissão de acessar documentos. */
const DOCUMENTOS: NavItem = { id: "documentos", label: "Documentos", icon: FolderOpen };
/** Manuais de funcionamento, marca e visual. Todos que entram no Atlas veem; só o dono envia e apaga os arquivos (decisão de 10/12/2026). */
const MANUAIS: NavItem = { id: "manuais", label: "Manuais", icon: BookOpen };
/** Só aparece para o dono e quem ele liberou. */
const QUALIDADE: NavItem = { id: "qualidade", label: "Qualidade", icon: ClipboardCheck };
/** Escala 5x2 da equipe das unidades: dono e Master sempre; quem tem acesso só a unidades, se o dono liberou. */
const ESCALAS: NavItem = { id: "escalas", label: "Gerador de escalas", icon: CalendarDays };
/** Só aparece para quem o dono liberou (e para o dono). */
const RELATORIOS: NavItem = { id: "relatorios", label: "Relatórios", icon: Presentation };
/** Só aparecem para o dono, com o aviso "Em breve": ainda estão sendo planejados. */
const ESTUDOS_DE_PONTO: NavItem = { id: "estudos-de-ponto", label: "Estudos de ponto", icon: MapPinned };
const UNIDADES_EM_OBRA: NavItem = { id: "unidades-em-obra", label: "Unidades em obra", icon: HardHat };
/** Menus e abas reservados ao dono (ainda "Em breve"): ninguém mais os vê nem os acha na busca. */
export const MENUS_SO_DONO = new Set(["unidades-em-obra"]);
/** Dos menus reservados, os que ainda não têm tela (selo "Em breve" na barra lateral). */
export const MENUS_EM_BREVE = new Set<string>([]);
/** Menus recém-liberados (bolinha "Novidade" na barra lateral). Em 10/12/2026 o dono tirou todas e pediu a bolinha só em Manuais. */
export const MENUS_NOVIDADE = new Set<string>(["manuais"]);
export const ABAS_SO_DONO = new Set(["gerencial/despesas"]);
/** Todos os menus que têm endereço (#id). */
export const TODOS_OS_MENUS: NavItem[] = [...NAV_ITEMS, FRANQUEADORA, DOCUMENTOS, MANUAIS, QUALIDADE, ESCALAS, RELATORIOS, ESTUDOS_DE_PONTO, UNIDADES_EM_OBRA, ...NAV_RODAPE, USUARIOS];

/** Itens do menu para quem está logado: a tela de usuários só aparece para o dono. `comOcultos` serve à busca, que ainda acha as telas fora da barra lateral. */
export const itensDoMenu = (gerirAcessos: boolean, comOcultos = false, relatorios = false, royalties = false, juridico = false, qualidade = false, emBreve: boolean | { estudos?: boolean; obras?: boolean } = false, escalas = false, documentos = false, manuais = false): NavItem[] => {
  const e = emBreve === true ? { estudos: true, obras: true } : emBreve || {};
  const base = comOcultos ? NAV_ITEMS : NAV_ITEMS.filter((i) => !i.oculto);
  return [...base, ...(royalties || juridico ? [FRANQUEADORA] : []), ...(documentos ? [DOCUMENTOS] : []), ...(manuais ? [MANUAIS] : []), ...(qualidade ? [QUALIDADE] : []), ...(escalas ? [ESCALAS] : []), ...(relatorios ? [RELATORIOS] : []), ...(e.estudos ? [ESTUDOS_DE_PONTO] : []), ...(e.obras ? [UNIDADES_EM_OBRA] : []), ...(gerirAcessos ? [USUARIOS] : [])];
};

/** "gerencial/vendas" → "Gerencial › Vendas" (nome do menu e da aba; endereço desconhecido aparece como está). */
export function nomeDaTela(tela: string): string {
  // endereços antigos (ex.: registros de atividade de antes do Gerencial) aparecem com o nome de hoje
  const [menu, aba] = (ENDERECOS_ANTIGOS[tela] ?? tela).split("/");
  const item = TODOS_OS_MENUS.find((i) => i.id === menu);
  const sub = aba ? SUBMENUS[menu]?.find((a) => a.id === aba) : null;
  return item ? (sub ? `${item.label} › ${sub.rotulo}` : item.label) : tela;
}

/** Onde a tela fica, para quem procura. */
export function ondeFica(tela: string): string {
  const nome = nomeDaTela(tela);
  if (NAV_RODAPE.some((i) => i.id === tela.split("/")[0])) return `${nome}, no rodapé do menu`;
  return `Menu › ${nome}`;
}

/** Submenus de cada menu (abas no topo do conteúdo; endereço #menu/aba). */
export const SUBMENUS: Record<string, Aba[]> = {
  manuais: [{ id: "funcionamento", rotulo: "Funcionamento" }, { id: "marca", rotulo: "Marca e visual" }, { id: "unidades", rotulo: "Logos das unidades" }],
  franqueadora: [{ id: "royalties", rotulo: "Royalties" }, { id: "juridico", rotulo: "Jurídico" }, { id: "unidades", rotulo: "Unidades" }],
  gerencial: [
    { id: "vendas", rotulo: "Vendas" }, { id: "oportunidades", rotulo: "Oportunidades" }, { id: "complementares", rotulo: "Receitas complementares" },
    { id: "recebimento", rotulo: "Recebimentos" }, { id: "despesas", rotulo: "Despesas" }, { id: "cobranca", rotulo: "Inadimplência" }, { id: "notas", rotulo: "Notas fiscais" },
  ],
  alunos: [{ id: "base", rotulo: "Tamanho da base" }, { id: "perfil", rotulo: "Perfil" }, { id: "onde-moram", rotulo: "Onde moram" }, { id: "contratos", rotulo: "Contratos" }],
  catraca: [{ id: "frequencia", rotulo: "Frequência" }, { id: "liberacoes", rotulo: "Liberações" }, { id: "outras-unidades", rotulo: "Outras unidades" }],
  retencao: [{ id: "cancelamentos", rotulo: "Cancelamentos" }, { id: "renovacao", rotulo: "Renovação" }, { id: "safras", rotulo: "Safras" }, { id: "satisfacao", rotulo: "Satisfação" }],
  campanhas: [{ id: "campanhas", rotulo: "Campanhas" }, { id: "anuncios", rotulo: "Anúncios" }, { id: "instagram", rotulo: "Instagram" }, { id: "influenciadores", rotulo: "Influenciadores" }, { id: "concorrencia", rotulo: "Concorrência" }, { id: "artes", rotulo: "Artes e avisos" }],
  riscos: [{ id: "mes", rotulo: "Mês em andamento" }, { id: "fechamento", rotulo: "Fechamento do mês anterior" }],
  benchmark: [{ id: "posicao", rotulo: "Posição e destaques" }, { id: "evolucao", rotulo: "Evolução da unidade" }, { id: "comparar", rotulo: "Comparar unidades" }, { id: "tabela", rotulo: "Tabela completa" }],
};

/** Endereços de antes da reorganização do menu (links salvos): para onde cada um foi. */
const ENDERECOS_ANTIGOS: Record<string, string> = {
  mapa: "alunos/onde-moram",
  "alunos/frequencia": "catraca/frequencia",
  "campanhas/leads": "gerencial/oportunidades",
  // Comercial e Financeiro viraram Gerencial (23/11/2026); as abas Resumo foram para Vendas e Recebimentos
  comercial: "gerencial/vendas",
  "comercial/resumo": "gerencial/vendas",
  "comercial/vendas": "gerencial/vendas",
  "comercial/oportunidades": "gerencial/oportunidades",
  "comercial/complementares": "gerencial/complementares",
  financeiro: "gerencial/recebimento",
  "financeiro/resumo": "gerencial/recebimento",
  "financeiro/recebimento": "gerencial/recebimento",
  "financeiro/despesas": "gerencial/despesas",
  "financeiro/cobranca": "gerencial/cobranca",
  "financeiro/notas": "gerencial/notas",
  // Royalties e Jurídico viraram abas do menu Franqueadora (25/11/2026)
  royalties: "franqueadora/royalties",
  juridico: "franqueadora/juridico",
  unidades: "benchmark/posicao",
  "benchmark/contratos": "alunos/contratos",
};
export const enderecoAtual = (endereco: string) => ENDERECOS_ANTIGOS[endereco] ?? endereco;

/** Palavras que levam a cada menu ou aba na busca do menu (o que tem nos cards dela). */
const PALAVRAS: Record<string, string> = {
  executiva: "visao executiva resumo geral rede painel principal inicio desde ontem o que mudou ontem melhorou piorou",
  gerencial: "comercial financeiro gerencial",
  "gerencial/vendas": "desconto dado descontos quem da desconto comercial vendas por dia projecao fechamento calendario contratos vendidos mais vendidos planos vendedores ranking quem vendeu novos contratos cancelamentos vendas online conversao saldo de clientes total de vendas",
  "gerencial/complementares": "diarias personal brinquedoteca kids wg plus pro+ camisetas coqueteleiras produtos",
  plano: "plano de acao o que fazer bussola gestor tarefas copiar whatsapp equipe socios prioridades",
  metas: "meta bronze prata ouro atingimento",
  "gerencial/recebimento": "financeiro faturamento projecao recebimento pagamentos dos clientes receita adimplentes ticket medio formas de pagamento pix cartao credito debito bandeiras gateways adquirente multas taxas ajustes",
  "gerencial/cobranca": "inadimplencia cobrancas recusadas cartao recusado saldo devedor divida devendo inadimplencia por genero idade perfil quem deve ainda vem treinar ultimo acesso catraca sumindo parou cobrar balcao",
  "gerencial/notas": "notas fiscais nf nfs-e nfse iss emissao",
  "alunos/base": "alunos ativos base fluxo novos retornos saidas permanencia ltv suspensos projecao base projetada fim do mes previsao",
  "alunos/perfil": "genero idade perfil",
  "alunos/onde-moram": "mapa dos alunos bairros onde moram endereco localizacao",
  "alunos/contratos": "contratos ativos especiais vip personal local rede plano tipo de contrato",
  catraca: "controle de acesso entradas check-in",
  "catraca/frequencia": "frequencia entradas horarios mapa de calor dias ultimo acesso sumidos vezes por semana nao veio",
  "catraca/liberacoes": "liberacoes manuais entrada manual recepcao visitante sem pagamento fraude",
  "catraca/outras-unidades": "outra unidade treinam em outra fluxo entre unidades",
  "retencao/cancelamentos": "churn cancelamentos motivos quem cancela planos tempo de casa",
  "retencao/renovacao": "renovacao a vencer nao renovados",
  "retencao/safras": "safras safra coorte retencao por mes de entrada quantos ficam",
  "retencao/satisfacao": "nps google reclame aqui satisfacao notas avaliacao",
  "benchmark/posicao": "benchmark ranking posicao destaques comparar unidades melhorou piorou pdf imprimir exportar",
  "benchmark/evolucao": "evolucao da unidade faturamento recebimento inadimplencia churn renovacao novos contratos linha mes a mes raio x",
  "benchmark/comparar": "comparar duas unidades lado a lado indicador a indicador",
  "benchmark/tabela": "tabela completa todas as unidades indicadores",
  campanhas: "trafego pago meta facebook instagram",
  "campanhas/campanhas": "investimento alertas evolucao cac pixel compras",
  "campanhas/anuncios": "anuncios contato mais barato horarios dos contatos campanhas no ar veiculando",
  "gerencial/oportunidades": "oportunidades leads origem perfil prospects cadastros consultor tempo converter conversao unidade",
  "campanhas/instagram": "instagram feed stories posts seguidores redes sociais perfil postagem",
  "campanhas/influenciadores": "influenciadores influencer parceiros contrato stories feed reels instagram arroba combinado entregas",
  "campanhas/concorrencia": "concorrencia concorrentes anuncios promocoes smart fit bluefit panobianco selfit skyfit bio ritmo inauguracao preco biblioteca de anuncios",
  riscos: "alertas riscos recomendacoes atencao critico",
  "riscos/mes": "alertas do mes atual em andamento pendencias ritmo cobrar cartao detratores renovacao projecao",
  "riscos/fechamento": "fechamento mes anterior fechado o que aconteceu hipoteses comparativo anual",
  ajuda: "ajuda central duvidas como usar perguntas frequentes glossario o que significa senha tutorial manual",
  novidades: "novidades o que mudou novo melhoria atualizacoes lancamentos",
  royalties: "royalties taxa fixa recebimentos marca franquia devedores inadimplencia saldo devedor matriz situacao",
  juridico: "juridico processos acoes judiciais extrajudiciais procon tribunal advogado valor da causa contencioso risco",
  manuais: "manuais manual funcionamento marca visual identidade visual padrao guia como funciona",
  "manuais/funcionamento": "manual de funcionamento operacao rotina processos como funciona a unidade",
  "manuais/unidades": "logos das unidades logomarca cada unidade academia world gym arniqueiras ceilandia gama itapoa luziania metropole novo gama planaltina ponte alta riacho fundo samambaia santa maria sobradinho sao sebastiao aguas lindas asa norte baixar png",
  "campanhas/artes": "artes e avisos aviso unidade fechada falta de luz horario de funcionamento treinamento confraternizacao grade de aulas processo seletivo story cartaz designer imagem comunicado",
  "manuais/marca": "manual da marca e visual brand book logo tom de voz posicionamento identidade visual cores fontes logotipo aplicacao padroes",
  documentos: "documentos arquivos pastas contrato social contratos locacao alvara licenca cnpj pdf anexo baixar enviar",
  escalas: "gerador de escalas escala 5x2 folga folgas equipe recepcao servicos gerais jornada turno feriado colaboradores pdf excel",
  qualidade: "qualidade checklist visita vistoria limpeza uniforme organizacao padrao unidade auditoria nota fotos roteiro",
  "estudos-de-ponto": "estudos de ponto geomarketing geolocalizacao onde abrir nova unidade concorrentes regiao praca",
  "unidades-em-obra": "unidades em obra construcao obras inauguracao nova unidade cronograma",
  "gerencial/despesas": "despesas contas a pagar contas pagas custos gastos fornecedores financeiro f360",
  relatorios: "relatorio apresentacao pptx powerpoint slides exportar baixar report operacional",
  acessos: "usuarios senha permissoes login niveis quem entra no painel",
};

export interface ItemDeBusca { destino: string; rotulo: string; menu: string; palavras: string }

/** Tudo o que a busca do menu encontra: cada menu e cada aba, com o nome do menu de cima. */
export function itensDeBusca(itens: NavItem[], dono = false): ItemDeBusca[] {
  return itens.flatMap((m) => [
    { destino: m.id, rotulo: m.label, menu: m.label, palavras: PALAVRAS[m.id] ?? "" },
    ...(SUBMENUS[m.id] ?? []).filter((a) => dono || !ABAS_SO_DONO.has(`${m.id}/${a.id}`)).map((a) => ({ destino: `${m.id}/${a.id}`, rotulo: a.rotulo, menu: m.label, palavras: PALAVRAS[`${m.id}/${a.id}`] ?? "" })),
  ]);
}

/** Sem acento e em minúsculas, para a busca. */
export const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Resultados da busca: todas as palavras digitadas precisam aparecer; o que bate no nome vem primeiro. Até 8. */
export function buscarNoMenu(itens: ItemDeBusca[], consulta: string): ItemDeBusca[] {
  const termos = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (!termos.length) return [];
  return itens
    .map((i) => {
      const nome = normalizar(`${i.menu} ${i.rotulo}`);
      const tudo = `${nome} ${normalizar(i.palavras)}`;
      return { i, ok: termos.every((t) => tudo.includes(t)), pontos: termos.filter((t) => nome.includes(t)).length + (i.destino.includes("/") ? 0 : 0.5) };
    })
    .filter((r) => r.ok)
    .sort((a, b) => b.pontos - a.pontos)
    .map((r) => r.i)
    .slice(0, 8);
}
