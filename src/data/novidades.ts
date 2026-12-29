// Novidades do Atlas (tela "Novidades", no rodapé do menu, com o número das não vistas). Cada uma diz para quem é: "todos" ou só o "dono".
// O que é controle do dono não aparece para os outros usuários, nem como novidade nem como explicação.
// Para incluir uma: a mais nova no topo, id único e estável (o "visto" guarda os ids).
// Formato: título "Tela: o que mudou"; o texto começa pelo problema da academia e depois diz o que mudou.
// `artigo` liga ao artigo da Central de ajuda ("Saiba mais"); `tela` abre o lugar ("Ver na tela").

/** "obras": só quem cadastra e muda as obras (dono e Master). "documentos": só quem vê o menu Documentos. "escalas": só quem vê o menu Gerador de escalas (dono, Master e quem o dono liberou). "royalties": só quem vê a aba Royalties, do menu Franqueadora, (dono, Master e quem o dono liberou); "juridico": só quem vê a aba Jurídico, do menu Franqueadora, (dono e quem ele liberou); "dono": só o dono. */
export type Publico = "todos" | "dono" | "royalties" | "juridico" | "qualidade" | "escalas" | "franqueadora" | "documentos" | "obras";
export type TipoNovidade = "novo" | "melhoria";

export interface Novidade {
  id: string;
  /** AAAA-MM-DD */
  data: string;
  tipo: TipoNovidade;
  titulo: string;
  texto: string;
  /** Tela que o botão "Ver na tela" abre (#menu ou #menu/aba). */
  tela?: string;
  /** Artigo da Central de ajuda que o "Saiba mais" abre. */
  artigo?: string;
  publico: Publico;
  autora: string;
}

export const AUTORA = "Ana Júlia";

export const NOVIDADES: Novidade[] = [
  {
    id: "2026-12-29-recebimento-data-evo", data: "2026-12-29", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/recebimentos", artigo: "tela-gerencial",
    titulo: "Gerencial: Pagamentos dos clientes igual ao EVO",
    texto: "O valor não batia com o Contas a receber do EVO. Agora os Pagamentos dos clientes contam o dinheiro que cai no mês (a Data de recebimento do EVO), sem o que foi pago com crédito do aluno. Lançamentos sem aluno, como transferências entre contas da empresa, ficam de fora. No cartão de crédito, o que entra num mês foi quase todo pago no mês anterior. Os meses passados foram recalculados do mesmo jeito.",
  },
  {
    id: "2026-12-28-perfil-ex-alunos", data: "2026-12-28", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/oportunidades", artigo: "tela-gerencial",
    titulo: "Gerencial: quem são os ex-alunos",
    texto: "Para trazer alguém de volta, ajuda saber quem saiu. A aba Oportunidades ganhou o card Perfil dos ex-alunos, com gênero e idade de quem saiu nos últimos 12 meses, comparados com os alunos ativos. Os números aparecem a partir da próxima carga da madrugada.",
  },
  {
    id: "2026-12-28-recuperacao-inadimplencia", data: "2026-12-28", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/cobranca", artigo: "tela-gerencial",
    titulo: "Gerencial: quanto da inadimplência volta, mês a mês",
    texto: "Quando uma dívida antiga era paga, ela aparecia no mês do pagamento e misturava os meses. Agora cada dívida conta no mês em que venceu, o card Cobranças com falha mostra também quanto do valor foi recuperado e a evolução dos últimos 6 meses. Por isso os números do card mudaram.",
  },
  {
    id: "2026-12-28-equipe-por-planilha", data: "2026-12-28", tipo: "novo", publico: "escalas", autora: AUTORA, tela: "escalas", artigo: "escalas-equipe-regras",
    titulo: "Gerador de escalas: equipe por planilha",
    texto: "Cadastrar a equipe uma pessoa por vez toma tempo. Agora dá para baixar um modelo de Excel no card Equipe por planilha (ou em Equipe e regras da unidade), preencher e subir. O Atlas mostra o que vai entrar e mudar antes de gravar, e a escala é gerada com as mesmas regras de sempre.",
  },
  {
    id: "2026-12-23-kairos-ia", data: "2026-12-23", tipo: "novo", publico: "todos", autora: AUTORA, tela: "ajuda",
    titulo: "Kairós responde sobre os números",
    texto: "O Kairós só explicava como usar o Atlas. Agora também responde perguntas como o faturamento do mês ou o ranking de inadimplência, com os mesmos totais das telas e dentro do que cada pessoa pode ver. Ele usa IA (Claude, da Anthropic): a pergunta e os totais consultados vão para lá, então não escreva nomes nem dados de alunos. São até 30 perguntas por pessoa por dia. Confira na tela o que for decidir.",
  },
  {
    id: "2026-12-23-ltv-por-plano", data: "2026-12-23", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "retencao/cancelamentos", artigo: "tela-retencao",
    titulo: "Cancelamentos: LTV por plano",
    texto: "O cartão de cancelamento por plano ganhou a coluna LTV: a mensalidade de tabela do plano vezes os meses de casa de quem cancelou nos últimos 12 meses. Serve para comparar quais planos deixam mais valor. Não é o que cada aluno pagou, e é uma conta diferente do LTV da aba Tamanho da base. Os valores aparecem depois da próxima carga da noite.",
  },
  {
    id: "2026-12-19-desconto-dado", data: "2026-12-19", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/vendas", artigo: "tela-gerencial",
    titulo: "Vendas: desconto dado",
    texto: "Dava para ver só o desconto dos vouchers, e não o quanto a unidade abre mão do preço cheio. A aba Vendas agora traz o desconto dado em todos os contratos vendidos no mês: o valor em reais, a porcentagem do preço cheio, em quais planos foi dado e quais colaboradores mais dão desconto (quem fez ao menos 10 contratos no mês). Cada unidade vê os nomes só da própria equipe. No Ranking da rede, a coluna Desconto mostra quais unidades mais descontam.",
  },
  {
    id: "2026-12-07-escalas-video", data: "2026-12-07", tipo: "novo", publico: "escalas", autora: AUTORA, tela: "ajuda",
    titulo: "Vídeo: como gerar a escala do mês",
    texto: "A Central de ajuda ganhou um vídeo de 3 minutos com o passo a passo do Gerador de escalas: onde fica, criar a escala, os quatro passos, conferir os conflitos e confirmar a versão final. Está no artigo Como montar a escala do mês, na seção Gerador de escalas.",
  },
  {
    id: "2026-12-07-escalas-jornada-8h", data: "2026-12-07", tipo: "melhoria", publico: "escalas", autora: AUTORA, tela: "escalas",
    titulo: "Gerador de escalas: jornada de 8h a partir de dezembro",
    texto: "A Emenda Constitucional 141/2026 limita a jornada a 8h por dia. As escalas de dezembro de 2026 em diante saem com no máximo 8h por dia e 42h por semana; a partir de dezembro de 2027, 40h por semana. Turnos cadastrados com 8h24 são encurtados sozinhos. Quem já gerou a escala de dezembro precisa regerar: Mais ações, Regerar escala, Regerar tudo.",
  },
  {
    id: "2026-12-04-colegas-online", data: "2026-12-04", tipo: "novo", publico: "dono", autora: AUTORA, tela: "executiva",
    titulo: "Quem está usando o Atlas agora",
    texto: "No topo do painel, ao lado do Ver como, aparecem as iniciais de quem está usando o Atlas. Clicando, a lista mostra o nome, a unidade (ou Master) e há quantos minutos a pessoa abriu ou trocou de tela. Vem do registro de atividades, sem gravar nada novo, e conta quem mexeu no Atlas nos últimos 15 minutos. Só você vê.",
  },
  {
    id: "2026-12-04-desde-ontem", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "executiva",
    titulo: "Overview: o que mudou desde ontem",
    texto: "No mês em andamento, o Overview mostra no topo o que mudou desde ontem: inadimplência, alunos ativos, cartões recusados em aberto e renovação, com o valor de ontem, o de hoje e se melhorou ou piorou. Nos cartões de faturamento, pagamentos, vendas online, churn e conversão, uma linha diz quanto entrou no dia. A comparação começa a aparecer depois da carga desta madrugada; alunos ativos e faturamento entram a partir do segundo dia.",
  },
  {
    id: "2026-12-04-inad-acesso", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/cobranca",
    titulo: "Inadimplência: quem deve e ainda vem treinar",
    texto: "A aba Inadimplência ganhou um cartão que separa os alunos devendo pelo último acesso na catraca: quem ainda vem (até 15 dias), quem está sumindo (16 a 60) e quem parou (mais de 60 ou nunca veio). Quem ainda vem dá para cobrar no balcão, na próxima visita; quem parou precisa de negociação antes que vire cancelamento. Na rede, a lista mostra quantos devem e ainda vêm em cada unidade.",
  },
  {
    id: "2026-12-04-base-projetada", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "alunos/base",
    titulo: "Alunos: com quantos alunos o mês deve fechar",
    texto: "No mês em andamento, Alunos › Tamanho da base ganhou a Base de alunos projetada. Ela parte dos ativos de hoje, soma os novos e retornos e tira os cancelamentos e vencimentos esperados até o fim do mês, repetindo o que aconteceu nos mesmos dias dos 3 meses anteriores. Embaixo, a mesma conta feita nos 6 meses passados mostra quanto ela costuma errar, e a faixa em cima usa esse erro.",
  },
  {
    id: "2026-12-04-safras", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "retencao/safras",
    titulo: "Retenção: quantos dos que entraram ficam (safras)",
    texto: "A Retenção ganhou a aba Safras. Para cada mês de entrada, ela mostra quantos alunos entraram e quantos % seguiam na base no fim do próprio mês e 1, 2, 3... até 12 meses depois. Em cima, a média de quem segue depois de 3, 6 e 12 meses. Dá para ver em que mês de casa a maioria sai e se a turma de uma promoção ficou mais ou menos que as outras. Diária e aula experimental não contam como entrada.",
  },
  {
    id: "2026-12-04-frequencia-semanal", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "catraca/frequencia",
    titulo: "Catraca: quantas vezes por semana os alunos vêm",
    texto: "Em Acessos na catraca > Frequência, o cartão \"Frequência semanal dos alunos\" divide os alunos ativos do mês em quatro grupos: não veio, até 2 vezes por semana, 3 a 4 e 5 ou mais, com a média de visitas por semana de quem veio. Na rede, as unidades aparecem pela parcela que não veio. Quem entrou ou saiu no meio do mês é medido só pelos dias em que esteve ativo. Nos primeiros dias do mês aparece o mês anterior.",
  },
  {
    id: "2026-12-04-cancelamento-por-plano", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "retencao/cancelamentos",
    titulo: "Retenção: quais planos cancelam mais",
    texto: "O plano com mais alunos sempre tem mais cancelamentos, então contar não basta. Em Retenção > Cancelamentos, o cartão \"Cancelamento por plano\" mostra, nos últimos 12 meses fechados, a taxa de cancelamento por mês de cada plano (a mesma conta do churn) e há quanto tempo era aluno quem cancelou. Na unidade aparecem os planos pelo nome; na rede, os tipos de contrato. A lista de planos cancelados saiu do cartão de motivos, que ficou só com os motivos do mês.",
  },
  {
    id: "2026-12-04-novos-sem-acesso", data: "2026-12-04", tipo: "novo", publico: "todos", autora: AUTORA, tela: "riscos/mes",
    titulo: "Alertas: alunos novos que ainda não vieram",
    texto: "Quem se matricula e não aparece nas primeiras semanas costuma cancelar cedo. O Mês em andamento ganhou o alerta \"Alunos novos que ainda não vieram\": alunos que se matricularam pela primeira vez há 7 a 45 dias e ainda não passaram na catraca. Ele aparece quando a unidade tem 5 ou mais alunos nessa situação, entra no Plano de ação e no e-mail diário. Quem volta depois de ter saído não conta, porque já conhece a academia.",
  },
  {
    id: "2026-12-04-acerto-previsao", data: "2026-12-04", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/recebimento",
    titulo: "Gerencial: quanto a previsão de faturamento acertou",
    texto: "A previsão \"deve fechar o mês em\" só ajuda se der para confiar nela. Embaixo dela, agora aparece uma tabela com os últimos 6 meses fechados: o que a previsão diria no dia 14 e no dia 21, quanto o mês fechou e a diferença, para mais ou para menos. A previsão de cada mês é refeita com a mesma conta de hoje.",
  },
  {
    id: "2026-12-02-kairos", data: "2026-12-02", tipo: "novo", publico: "todos", autora: AUTORA, artigo: "kairos",
    titulo: "Kairós, o assistente do Atlas",
    texto: "O botão vermelho no canto de baixo da tela abre o Kairós. Escreva sua dúvida, como \"onde vejo as vendas de diárias?\" ou \"por que o faturamento é diferente do EVO?\", e ele responde com o trecho da Central de ajuda sobre o assunto, com um botão que leva direto à tela certa. Quando não souber, ele avisa e anota a pergunta para a ajuda ser completada.",
  },
  {
    id: "2026-11-26-servicos-concorrentes", data: "2026-11-26", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "estudos-de-ponto", artigo: "estudos-de-ponto-unidade",
    titulo: "Estudos de ponto: horários e serviços das academias concorrentes",
    texto: "Embaixo da lista das academias concorrentes, o botão Ver horários e serviços mostra quem abre 24 horas e no domingo, o horário da área, a nota das avaliações e as modalidades que foi possível encontrar pelo nome e pelo site de cada academia, como cross, lutas, dança, pilates, piscina e Wellhub. Quando nada é encontrado, aparece \"não foi possível encontrar outras modalidades\". O PDF do estudo ganhou uma página com esses dados.",
  },
  {
    id: "2026-11-26-estudos-sem-censo", data: "2026-11-26", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "estudos-de-ponto",
    titulo: "Estudos de ponto: aviso de estudo sem dados da região, tempo do pedido dos dados e Master vendo todos os estudos",
    texto: "Em cidades onde o Atlas ainda não tem os dados de população, a venda prevista sai só do tamanho do imóvel, e dois imóveis do mesmo tamanho davam o mesmo valor sem explicação. Agora o card do estudo mostra \"Sem dados da região\", e na aba Estudo o aviso e o botão Buscar os dados desta cidade ficam em destaque, logo acima do parecer. Depois do pedido, uma barra mostra o tempo desde o pedido e o horário previsto (uns 20 minutos), mesmo saindo e voltando ao estudo. O Master passa a ver os estudos de todos, mesmo quando também faz estudos; edita e apaga só os próprios. E quando o PDF não consegue ser gerado, aparece a mensagem com o motivo ao lado do botão, em vez de não acontecer nada.",
  },
  {
    id: "2026-11-26-obras-fases-tarefas", data: "2026-11-26", tipo: "novo", publico: "obras", autora: AUTORA, tela: "unidades-em-obra", artigo: "obras-fases-tarefas",
    titulo: "Unidades em obra: fases e tarefas da implantação",
    texto: "Cada obra agora pode ter o roteiro completo da implantação, com as fases e tarefas do modelo da unidade (Low Cost, Prime, Pro ou Pro / Recovery). Em cada tarefa você marca o responsável, o início e o fim, e a caixa de concluída. Os filtros mostram as pendentes e as atrasadas. As fases e tarefas substituem os antigos marcos: a situação, o percentual e a inauguração prevista (pela tarefa Data de abertura) saem delas. O Master também cadastra e muda as obras.",
  },
  {
    id: "2026-11-25-documentos", data: "2026-11-25", tipo: "novo", publico: "documentos", autora: AUTORA, tela: "documentos", artigo: "documentos-o-que-e",
    titulo: "Documentos: os arquivos de cada unidade num lugar só",
    texto: "Contrato social, contrato de locação, alvarás e outros papéis da unidade ficavam espalhados em e-mails e computadores. Agora o menu Documentos guarda tudo por unidade, em pastas que você mesmo cria. Dá para enviar, ver e baixar PDF, imagem, Word e Excel, até 4 MB por arquivo e 50 MB por unidade. Cada arquivo mostra quem enviou e quando.",
  },
  {
    id: "2026-11-25-churn-nao-renovados", data: "2026-11-25", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "executiva", artigo: "indicador-churn",
    titulo: "Overview: o churn ganhou a linha \"Com não renovados\"",
    texto: "O churn do Atlas conta só quem cancelou, e o painel do EVO mostra um número maior, porque conta também os contratos que venceram e não foram renovados. Por isso os dois não batiam. Agora o cartão de Churn tem, abaixo do número, a linha \"Com não renovados\", que soma as duas coisas e fica no mesmo patamar do EVO. O número principal e os alertas continuam como eram.",
  },
  {
    id: "2026-11-25-onde-moram-calor", data: "2026-11-25", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "alunos/onde-moram", artigo: "tela-alunos",
    titulo: "Alunos › Onde moram: mapa de calor pelo CEP",
    texto: "O mapa mostrava uma bolha por bairro, no centro dele, e a bolha podia cair longe de onde os alunos realmente moram. Agora ele é um mapa de calor feito a partir do CEP dos alunos: as manchas mais quentes são onde moram mais alunos, para os ativos, para quem saiu nos últimos 12 meses e para os dois juntos. Só a contagem por região é guardada, nunca o endereço de ninguém. A lista dos bairros continua ao lado, e o mapa tem Street View e zoom.",
  },
  {
    id: "2026-11-26-status-rede-mapa", data: "2026-11-26", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "estudos-de-ponto", artigo: "dono-unidades-em-obra",
    titulo: "Mapa da rede: obras e pontos em estudo ao lado das unidades",
    texto: "O Mapa da rede, nos Estudos de ponto, agora mostra o que está a caminho além das unidades em operação: as obras em andamento (pino laranja, com o próximo marco, o atraso e a inauguração prevista) e os pontos em estudo, em análise e aprovados. Dois botões no alto do mapa escondem ou mostram cada grupo, com a contagem. Para a obra aparecer, informe o endereço dela na janela da obra e clique em Achar no mapa. Clicar num ponto em estudo abre o estudo.",
  },
  {
    id: "2026-11-26-fichas-unidades", data: "2026-11-26", tipo: "novo", publico: "dono", autora: AUTORA, tela: "franqueadora/unidades", artigo: "dono-fichas-unidades",
    titulo: "Ficha da unidade: aluguel e contrato de cada unidade",
    texto: "No menu Franqueadora há uma aba nova, Unidades, só sua. Cada unidade tem um card com o m², o modelo e a abertura (que já estavam nas premissas), mais o que faltava: o aluguel mensal e a data de fim do contrato de locação. O card mostra o aluguel por m² e quanto ele pesa nas vendas, e avisa quando o contrato vence em até 6 meses. No alto, a mediana do aluguel por m² de cada modelo: é o número que corrige o aluguel real no payback dos Estudos de ponto.",
  },
  {
    id: "2026-11-25-unidades-em-obra", data: "2026-11-25", tipo: "novo", publico: "dono", autora: AUTORA, tela: "unidades-em-obra", artigo: "dono-unidades-em-obra",
    titulo: "Unidades em obra: do contrato do ponto à inauguração",
    texto: "O menu Unidades em obra deixou de ser \"Em breve\". Cada unidade em construção vira um card com o percentual de marcos concluídos, o próximo marco, a inauguração prevista e um selo de atraso. Os marcos de partida são contrato do ponto, projeto, alvará, início e fim da obra, equipamentos, vistoria e inauguração; você muda, apaga e acrescenta em cada obra, com a data prevista e a data real. No alto, quatro números: em obra, atrasadas, inauguram em 90 dias e já inauguradas.",
  },
  {
    id: "2026-11-25-franqueadora", data: "2026-11-25", tipo: "melhoria", publico: "franqueadora", autora: AUTORA, tela: "franqueadora", artigo: "franqueadora-o-que-e",
    titulo: "Franqueadora: Royalties e Jurídico num menu só",
    texto: "Royalties e Jurídico eram dois menus lado a lado, e os dois tratam da relação da marca com as unidades. Agora existe o menu Franqueadora, e os dois viraram abas dele: Royalties, com os recebimentos da marca, e Jurídico, com os processos da rede. Cada pessoa vê só as abas que já tinha liberadas. O conteúdo é o mesmo de antes, e os links salvos de Royalties e de Jurídico continuam abrindo a aba certa.",
  },
  {
    id: "2026-11-25-estudos-unidade", data: "2026-11-25", tipo: "novo", publico: "todos", autora: AUTORA, tela: "estudos-de-ponto", artigo: "estudos-de-ponto-unidade",
    titulo: "Estudos de ponto: o estudo da sua unidade",
    texto: "Saber de onde vêm os alunos e onde há gente que a unidade ainda não alcança ajuda a decidir onde panfletar, onde fazer parceria e onde anunciar. No menu Estudos de ponto, quem tem acesso a unidades abre o mapa e o estudo da própria unidade: de onde vêm os alunos (com as zonas de captação), a lacuna entre quem mora perto e quem é aluno, as camadas de dados da região (população, idade, renda, consumo e comércio), as academias concorrentes e a sobreposição com as outras unidades. O botão Exportar PDF gera o estudo pronto para guardar ou mandar.",
  },
  {
    id: "2026-11-25-escala-livre", data: "2026-11-25", tipo: "novo", publico: "escalas", autora: AUTORA, tela: "escalas", artigo: "escalas-livre",
    titulo: "Gerador de escalas: escala livre",
    texto: "Nem toda semana cabe nas regras do 5x2, e o gerador não deixava mexer em tudo. Agora, em Modelos de escala (ou em Nova escala, no campo Começar com), há a escala livre: o sistema monta só a grade, com todos de segunda a sexta no horário cadastrado, e você troca qualquer dia e qualquer horário, sem regra de folga, cobertura, turno ou descanso. A única trava é o limite de 42 horas por semana para cada pessoa (30 horas para estagiários, pela Lei do Estágio).",
  },
  {
    id: "2026-11-25-gerador-escalas", data: "2026-11-25", tipo: "novo", publico: "escalas", autora: AUTORA, tela: "escalas", artigo: "escalas-o-que-e",
    titulo: "Gerador de escalas: a escala 5x2 da equipe agora é um menu do Atlas",
    texto: "Montar a escala mensal da equipe da unidade exigia entrar num site à parte, com outro login. Agora o Gerador de escalas é um menu do Atlas: você escolhe a unidade, cria a escala do mês (ou usa um modelo pronto), o sistema distribui folgas e turnos, mostra os conflitos e deixa ajustar à mão. Dá para ver o histórico de versões, confirmar a versão final e baixar o PDF e o Excel. As escalas e as equipes que já estavam no site antigo foram trazidas para cá.",
  },
  {
    id: "2026-11-23-previsao-faturamento", data: "2026-11-23", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/recebimento", artigo: "tela-gerencial",
    titulo: "Gerencial: previsão de faturamento em duas linhas",
    texto: "A previsão misturava o que estava lançado no EVO com o que ainda seria vendido e não batia com o cartão Faturamento. Agora são duas linhas: vendido até agora, o mesmo número do cartão, e quanto o mês deve fechar, pela curva de vendas dos 3 meses anteriores até o mesmo dia. A mesma previsão aparece em Metas.",
  },
  {
    id: "2026-11-23-menu-gerencial", data: "2026-11-23", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/vendas", artigo: "tela-gerencial",
    titulo: "Gerencial: Comercial e Financeiro num menu só",
    texto: "Os números de venda e de dinheiro ficavam em dois menus, cada um com uma aba Resumo, e era fácil se perder entre eles. Agora tudo fica no menu Gerencial: Vendas, Oportunidades, Receitas complementares, Recebimentos, Inadimplência e Notas fiscais. O que estava nos Resumos foi para Vendas (contratos, cancelamentos e vendas online) e para Recebimentos (ticket médio, adimplentes e a previsão de faturamento). Links salvos dos menus antigos continuam abrindo o lugar certo.",
  },
  {
    id: "2026-11-20-planos-de-acao", data: "2026-11-20", tipo: "novo", publico: "qualidade", autora: AUTORA, tela: "qualidade", artigo: "qualidade-como-usar",
    titulo: "Qualidade: plano de ação para cada item não conforme",
    texto: "Na visita da franqueadora, todo item não conforme agora pede um plano de ação: o que será feito e até quando. A unidade vê os planos dela, corrige e marca como feito (com foto, se quiser), e quem criou o plano na visita confirma a correção ou devolve com o que falta. A aba Planos de ação mostra o que espera a sua confirmação e o que está atrasado, e a visão geral avisa. O gerente da unidade não confirma o próprio plano.",
  },
  {
    id: "2026-11-20-pedido-item", data: "2026-11-20", tipo: "novo", publico: "qualidade", autora: AUTORA, tela: "qualidade", artigo: "qualidade-como-usar",
    titulo: "Qualidade: a unidade pode pedir um item novo no checklist",
    texto: "Faltou algo no checklist da unidade? Quem preenche descreve o que precisa ser conferido, e o pedido chega ao dono na aba Pedidos. Ele aprova, escolhendo se o item vale só para aquela unidade ou para todas, ou recusa com uma resposta que a unidade vê. O item aprovado já entra no checklist dela.",
  },
  {
    id: "2026-11-20-checklist-unidade", data: "2026-11-20", tipo: "novo", publico: "qualidade", autora: AUTORA, tela: "qualidade", artigo: "qualidade-como-usar",
    titulo: "Qualidade: a unidade preenche o próprio checklist",
    texto: "Além da visita da franqueadora, cada unidade agora pode preencher um checklist de rotina (como o de abertura) pelo celular, com fotos. Quem tem acesso a unidades e foi liberado vê o menu Qualidade só com o checklist da própria unidade. Na aba Rotina das unidades você acompanha quem enviou, quem está atrasado e o que veio não conforme, sem aprovar nada e sem mexer na nota do ranking. Equipamentos parados informados pela unidade também aparecem no painel da visão geral.",
  },
  {
    id: "2026-11-20-qualidade", data: "2026-11-20", tipo: "novo", publico: "qualidade", autora: AUTORA, tela: "qualidade", artigo: "qualidade-o-que-e",
    titulo: "Qualidade: checklists e visitas às unidades dentro do Atlas",
    texto: "O roteiro de visitação às unidades (limpeza, uniforme, equipamentos) agora vive no Atlas. O menu Qualidade deixa criar os checklists, registrar a visita a cada unidade item a item (conforme, não conforme ou não se aplica) com comentário e foto, e acompanhar a nota de cada unidade, os itens que mais falham e quem está sem visita. Item não conforme pede o que corrigir; nos itens mais importantes, também uma foto. O menu aparece para o dono e para todo Master (só consulta); quem edita é o dono e quem ele liberar na tela Usuários.",
  },
  {
    id: "2026-11-20-juridico", data: "2026-11-20", tipo: "novo", publico: "juridico", autora: AUTORA, tela: "juridico", artigo: "juridico-o-que-e",
    titulo: "Jurídico: os processos da rede dentro do Atlas",
    texto: "Os processos que o escritório jurídico manda todo mês ficavam numa planilha. Agora a aba Jurídico, no menu Franqueadora, mostra quantos processos a rede tem, quanto está em causa, por empresa, por órgão e por tipo de ação, quais estão sem andamento e a lista completa, com filtros de situação, natureza e empresa. O nome da parte contrária e os textos do processo não entram no Atlas. O menu aparece para o dono e para todo Master (só consulta); quem edita é o dono e quem ele liberar na tela Usuários.",
  },
  {
    id: "2026-11-20-royalties", data: "2026-11-20", tipo: "novo", publico: "royalties", autora: AUTORA, tela: "royalties", artigo: "royalties-o-que-e",
    titulo: "Royalties: os recebimentos da marca dentro do Atlas",
    texto: "Acompanhar o que cada unidade paga à marca (taxa fixa e royalties) e quem está devendo exigia abrir outro painel, com outra senha. Agora a aba Royalties, no menu Franqueadora, mostra o resumo do período, quem está devendo (com a concentração do saldo e exportação em CSV), a situação de pagamento mês a mês, os royalties de cada unidade com as marcações de mês sem pagamento e queda forte, e o que era esperado contra o que entrou. Clicar numa unidade abre o detalhe da cobrança. Os números são os mesmos do painel anterior.",
  },
  {
    id: "2026-11-20-total-de-vendas", data: "2026-11-20", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/vendas", artigo: "diferente-do-evo",
    titulo: "Comercial: Total de vendas como no EVO",
    texto: "O Faturamento do Atlas soma as cobranças que venceram no mês e por isso nunca batia com o Total de vendas do Gerencial do EVO. Agora o Comercial também tem o cartão Total de vendas, que soma o valor das vendas de contrato do mês como o EVO faz, separado em recepção, cartão recorrente e online. O Faturamento continua em Financeiro. O cartão aparece nos meses em que o EVO já foi lido de novo; nos outros, fica sem dado.",
  },
  {
    id: "2026-11-20-contratos-vendidos-evo", data: "2026-11-20", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/vendas", artigo: "diferente-do-evo",
    titulo: "Comercial: Contratos Vendidos como no EVO",
    texto: "O número de contratos do Atlas não batia com o do Gerencial do EVO, porque o Atlas contava só os contratos novos. Agora o cartão do Comercial se chama Contratos Vendidos e soma o mesmo que o EVO: matrículas, rematrículas e renovações feitas na recepção, sem a renovação automática do cartão, a diária e o personal. As metas de novos contratos e o Saldo de Clientes continuam contando só matrículas e rematrículas. O cartão aparece nos meses em que o EVO já foi lido de novo; nos outros, fica sem dado.",
  },
  {
    id: "2026-11-20-contratos-por-plano", data: "2026-11-20", tipo: "novo", publico: "todos", autora: AUTORA, tela: "alunos/contratos", artigo: "tela-alunos",
    titulo: "Alunos: contratos ativos por plano",
    texto: "Para saber quantos alunos estão em cada plano era preciso abrir o relatório Clientes por contratos no EVO, unidade por unidade. Agora, em Alunos › Contratos, o Atlas lista os planos com mais contratos ativos hoje, com a quantidade e o percentual de cada um. Com uma unidade no filtro mostra os planos dela; sem, a rede. Dá para buscar um plano pelo nome e ver todos.",
  },
  {
    id: "2026-11-19-influenciadores-conferencia", data: "2026-11-19", tipo: "novo", publico: "todos", autora: AUTORA, tela: "campanhas/influenciadores", artigo: "tela-marketing",
    titulo: "Influenciadores: o que cada um postou contra o combinado",
    texto: "Saber se o influenciador cumpriu o contrato exigia abrir o perfil dele e contar post por post. Agora o Atlas lê o feed e os reels de cada perfil a cada 4 horas e mostra, para este mês ou o mês passado, quantos já saíram contra o combinado, se o ritmo está em dia e quais posts contaram, com o link de cada um. Por padrão só conta o post que cita a conta da unidade na legenda; em cada contrato dá para escolher que qualquer post do perfil conta. Marcação só na imagem, colaboração e stories o Atlas não enxerga. A conferência aparece depois da próxima atualização do Instagram.",
  },
  {
    id: "2026-11-19-marketing-visual", data: "2026-11-19", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "campanhas/instagram", artigo: "tela-marketing",
    titulo: "Marketing: Instagram e Influenciadores mais visuais",
    texto: "A aba Instagram era uma tabela e a de Influenciadores, uma lista de texto, difíceis de entender de relance. Agora o Instagram abre com os números dos últimos 30 dias (seguidores com o ganho e a evolução, interações e visualizações), um cartão por conta, o que gera mais interação e de que ela é feita, o melhor dia e horário para postar, os posts que mais engajaram com a imagem grande, os stories dos últimos 14 dias e o feed com filtro por tipo. Em Influenciadores, o topo mostra os contratos em vigor e o total combinado por mês, e cada contrato ganhou um cartão com o ponto do prazo em que está.",
  },
  {
    id: "2026-11-19-marketing-influenciadores", data: "2026-11-19", tipo: "novo", publico: "todos", autora: AUTORA, tela: "campanhas/influenciadores", artigo: "tela-marketing",
    titulo: "Marketing: aba Influenciadores",
    texto: "Os combinados com os influenciadores ficavam espalhados, e não havia onde conferir o que foi acertado com cada um. A nova aba Influenciadores, dentro de Marketing, guarda o @ do Instagram, a unidade, o período do contrato (início e fim são opcionais) e quanto de stories, feed e reels foi combinado por mês. O gestor da unidade cadastra e edita os da sua unidade; o Master e o dono, os de qualquer unidade. Por enquanto são só os contratos; a conferência do que cada um postou entra nas próximas etapas.",
  },
  {
    id: "2026-11-19-esqueci-minha-senha", data: "2026-11-19", tipo: "novo", publico: "todos", autora: AUTORA, artigo: "trocar-senha",
    titulo: "Entrar: esqueci minha senha",
    texto: "Quem esquecia a senha ficava esperando alguém gerar uma nova. Agora, na tela de entrada, o botão Esqueci minha senha manda para o seu e-mail um link para criar a senha nova. O link vale por 30 minutos e só funciona uma vez, e a senha antiga continua valendo até você usá-lo.",
  },
  {
    id: "2026-11-19-contratos-em-alunos", data: "2026-11-19", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "alunos/contratos", artigo: "tela-alunos",
    titulo: "Alunos: contratos ativos mudaram de lugar",
    texto: "Quantos contratos especiais, de personal, de plano local e de plano rede a unidade tem era um dado de base de alunos escondido no Ranking da rede. Agora fica em Alunos, na aba Contratos, com o percentual da rede ao lado quando uma unidade está escolhida. O endereço antigo continua funcionando e leva para o novo.",
  },
  {
    id: "2026-11-19-conversoes-cadastros-antigos", data: "2026-11-19", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/oportunidades", artigo: "tela-gerencial",
    titulo: "Comercial: conversões de cadastros antigos",
    texto: "O número de visitantes e conversões do Resumo gerencial do EVO nunca batia com o do Atlas, e não dava para saber por quê. A conversão do Atlas conta só quem se cadastrou e virou cliente no mesmo período; o EVO também considera gente que se cadastrou antes e fechou agora. Na tabela Oportunidades por unidade, a nova coluna De cadastros antigos mostra quantos foram, sem mudar a taxa de conversão. A coluna aparece com os dados de hoje em diante.",
  },
  {
    id: "2026-11-18-overview-por-periodo", data: "2026-11-18", tipo: "novo", publico: "todos", autora: AUTORA, tela: "executiva", artigo: "tela-overview",
    titulo: "Overview: números de vários meses de uma vez",
    texto: "Para saber o faturamento de um trimestre ou do ano, era preciso somar mês a mês. No Overview, o botão Ver por período deixa escolher o mês inicial e o final: faturamento, recebimento e vendas online aparecem somados, e churn, inadimplência, renovação e conversão em média ponderada pelo tamanho de cada mês (um mês grande pesa mais que um pequeno). A marca no arco passa a ser o período anterior, com o mesmo número de meses. O X no botão volta ao mês escolhido no topo.",
  },
  {
    id: "2026-11-18-vendedores-que-mais-vendem", data: "2026-11-18", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/vendas", artigo: "tela-gerencial",
    titulo: "Comercial: vendedores que mais vendem",
    texto: "Era preciso abrir o EVO para saber quem estava fechando os contratos da unidade. A aba Vendas agora traz o ranking dos vendedores do mês, com os contratos novos e rematrículas de cada um e o valor vendido, além de quantos vendedores venderam e quantos contratos ficaram sem vendedor no EVO (online e recorrência). Renovações não entram. Cada unidade vê os nomes só da própria equipe. O ranking aparece com os dados de hoje em diante; os meses já lidos ficam sem ele até serem recalculados.",
  },
  {
    id: "2026-11-18-gateway-cobrancas-taxas", data: "2026-11-18", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "gerencial/recebimento", artigo: "tela-gerencial",
    titulo: "Financeiro: cobranças e taxas por gateway de cartão",
    texto: "O recebimento em cartão mostrava só quanto entrou por Stone, Rede, Cielo e outros, sem dizer o peso de cada um. Agora cada gateway traz também quantas cobranças foram, o ticket médio e, quando o EVO informa, as taxas e quanto elas representam do recebido. Os meses já lidos ganham esse detalhe quando forem recalculados; o mês atual já vem com ele a partir da próxima atualização do EVO.",
  },
  {
    id: "2026-11-17-relatorios-para-todos", data: "2026-11-17", tipo: "novo", publico: "todos", autora: AUTORA, tela: "relatorios", artigo: "tela-relatorios",
    titulo: "Relatórios: a apresentação da reunião semanal em PowerPoint",
    texto: "Montar os números da reunião semanal exigia copiar valores de várias telas. O novo menu Relatórios gera uma apresentação em PowerPoint, no modelo do Report Operacional, com a semana ou o mês fechado, as unidades e os indicadores que você escolher, incluindo o mês até aqui, a evolução dos últimos 6 períodos e o plano de ação da unidade. Está disponível para quem recebeu o acesso.",
  },
  {
    id: "2026-11-17-relatorios-plano-mes", data: "2026-11-17", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: plano de ação também no relatório do mês",
    texto: "O slide do plano de ação só aparecia no relatório da semana, e o relatório de um mês fechado ficava sem o que fazer. Agora o relatório de uma unidade, de semana ou de mês fechado, pode levar o plano de ação atual da unidade, com o mês do plano e a data dos dados escritos no slide.",
  },
  {
    id: "2026-11-17-resumo-sem-ontem-zerado", data: "2026-11-17", tipo: "melhoria", publico: "todos", autora: AUTORA, artigo: "resumo-email",
    titulo: "Resumo por e-mail: sem \"R$ 0 de ontem\" quando os dados atrasam",
    texto: "Em um dia em que a atualização da madrugada não terminou, o resumo chegou com o faturamento e os contratos de ontem zerados, como se nada tivesse acontecido. Agora, nesses dias, o resumo avisa no começo e mostra só o acumulado do mês, sem inventar um \"ontem\" vazio.",
  },
  {
    id: "2026-11-17-relatorios-evolucao", data: "2026-11-17", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: evolução dos últimos 6 períodos e capa com a unidade",
    texto: "O relatório de uma unidade só mostrava um cartão com dois números, sem dizer se a unidade vinha subindo ou caindo. Agora cada indicador traz o valor e a variação em cima e as colunas dos últimos 6 períodos (meses ou semanas) embaixo, com a meta do mês como linha. A capa passou a levar o nome da unidade e o período, e quem vê só algumas unidades gera o relatório só com as suas.",
  },
  {
    id: "2026-11-17-relatorios-plano", data: "2026-11-17", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: plano de ação da unidade",
    texto: "A reunião semanal precisava terminar com o que fazer, e os números ficavam num lado e o plano no outro. O relatório semanal de uma unidade agora pode levar o slide Plano de ação, com os itens em aberto do plano do mês, o que resolver agora e o que fazer para acelerar o mês.",
  },
  {
    id: "2026-11-17-relatorios-mes-ate-aqui", data: "2026-11-17", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: o mês até aqui",
    texto: "Na reunião semanal, a pergunta é se o mês vai fechar. O relatório da semana agora traz o slide O mês até aqui: faturamento, recebimento, novos contratos e vendas online acumulados do dia 1 até o fim da semana, contra a meta do mês e contra o mesmo ponto do mês anterior.",
  },
  {
    id: "2026-11-17-relatorios-semana", data: "2026-11-17", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: apresentação da semana",
    texto: "A reunião semanal precisava dos números da semana, e o relatório só tinha o mês. Agora dá para escolher a semana (1 a 7, 8 a 14, 15 a 21, 22 a 28 e 29 em diante) e comparar com a mesma semana do mês anterior. Todo percentual vem com a base, como 4 de 12 oportunidades.",
  },
  {
    id: "2026-11-17-relatorios", data: "2026-11-17", tipo: "novo", publico: "dono", autora: AUTORA, tela: "relatorios", artigo: "dono-relatorios",
    titulo: "Relatórios: apresentação em PowerPoint",
    texto: "Montar o Report Operacional do mês levava horas de cópia de números. Agora o menu Relatórios gera os slides (capa, números gerais e rankings por unidade) a partir do que o Atlas já guarda, num arquivo editável. Você escolhe o mês, as unidades e os indicadores, e libera o menu para quem quiser em Usuários.",
  },
  {
    id: "2026-11-16-stories-24h", data: "2026-11-16", tipo: "melhoria", publico: "todos", autora: AUTORA, tela: "campanhas/instagram", artigo: "tela-marketing",
    titulo: "Marketing: stories das últimas 24 horas",
    texto: "Para saber se a unidade postou hoje, era preciso rolar uma semana de stories. Agora o Instagram abre com o que está no ar, das últimas 24 horas. Os botões abaixo mostram os últimos 7 e 30 dias.",
  },
  {
    id: "2026-11-16-central-de-ajuda", data: "2026-11-16", tipo: "novo", publico: "todos", autora: AUTORA, tela: "ajuda",
    titulo: "Central de ajuda: um guia de cada tela",
    texto: "Bateu a dúvida sobre um número ou sobre onde fica alguma coisa? A Central de ajuda, no rodapé do menu, explica cada tela e cada indicador, com busca. As novidades também ganharam lugar próprio, logo acima dela.",
  },
  {
    id: "2026-11-16-alerta-conversao", data: "2026-11-16", tipo: "novo", publico: "todos", autora: AUTORA, tela: "riscos/mes", artigo: "como-funcionam-alertas",
    titulo: "Alertas: conversão de oportunidades",
    texto: "Muita oportunidade entrando e pouca virando matrícula só ficava claro no fim do mês. Agora, quando a conversão fica bem abaixo do normal para esta altura do mês, a unidade recebe um alerta, com o plano do que fazer.",
  },
  {
    id: "2026-11-16-celular", data: "2026-11-16", tipo: "melhoria", publico: "todos", autora: AUTORA,
    titulo: "Celular: listas por unidade sem aperto",
    texto: "No celular, o nome das unidades ficava cortado nas listas. Agora saldo devedor, notas fiscais, liberações e outras unidades mostram o nome inteiro, com o número ao lado.",
  },
  {
    id: "2026-11-16-menu", data: "2026-11-16", tipo: "melhoria", publico: "todos", autora: AUTORA, artigo: "buscar-tela",
    titulo: "Menu: todas as telas numa lista só",
    texto: "Com o menu dividido em grupos, algumas telas ficavam escondidas. Agora todas estão numa sequência só, e a busca no topo do menu acha qualquer tela pelo nome ou pelo assunto.",
  },
  {
    id: "2026-11-15-alertas-do-mes", data: "2026-11-15", tipo: "novo", publico: "todos", autora: AUTORA, tela: "riscos/mes", artigo: "mes-x-fechamento",
    titulo: "Alertas: o mês em andamento",
    texto: "Os alertas só chegavam depois de o mês fechar, quando já não dava para reagir. Agora eles olham o mês que está acontecendo e comparam com o mesmo dia dos meses anteriores. O que aconteceu no mês passado fica na aba Fechamento.",
  },
  {
    id: "2026-11-15-previsao-faturamento", data: "2026-11-15", tipo: "novo", publico: "todos", autora: AUTORA, tela: "metas", artigo: "tela-metas",
    titulo: "Metas: projeção de fechamento do mês",
    texto: "Descobrir no último dia que a meta não vai sair não ajuda. As Metas agora mostram para onde o faturamento e os novos contratos devem ir até o fim do mês, no ritmo atual, e quanto falta para cada meta.",
  },
  {
    id: "2026-11-15-oportunidades", data: "2026-11-15", tipo: "novo", publico: "todos", autora: AUTORA, tela: "gerencial/oportunidades", artigo: "tela-gerencial",
    titulo: "Comercial: nova aba Oportunidades",
    texto: "De onde vêm os interessados, e quem converte melhor? A nova aba mostra a origem das oportunidades, o perfil, quanto tempo levam para fechar e os consultores que mais convertem.",
  },
  {
    id: "2026-11-13-marcar-feito", data: "2026-11-13", tipo: "novo", publico: "todos", autora: AUTORA, tela: "plano", artigo: "marcar-feito",
    titulo: "Plano de ação: marcar como feito",
    texto: "Sem saber o que já tinha sido resolvido, a equipe repetia ou esquecia tarefas. Cada item do plano agora tem o botão \"Marcar como feito\", e a equipe sabe o que ainda falta neste mês.",
  },

  // Só o dono
  {
    id: "2026-11-16-ranking-plano", data: "2026-11-16", tipo: "novo", publico: "dono", autora: AUTORA, tela: "plano", artigo: "dono-uso-do-plano",
    titulo: "Plano de ação: ranking de quem mais resolveu",
    texto: "Saber quais unidades agem sobre o plano exigia comparar à mão, e contar só os itens marcados favorecia quem tinha mais problemas. No quadro Quem está usando o plano, o novo Ranking do mês ordena pela proporção resolvida, deixa as unidades sem pendência à parte em \"Plano limpo\" e recomeça todo mês. Só você vê, em teste até 16/12.",
  },
  {
    id: "2026-11-16-uso-do-plano", data: "2026-11-16", tipo: "novo", publico: "dono", autora: AUTORA, tela: "plano", artigo: "dono-uso-do-plano",
    titulo: "Plano de ação: quem está usando",
    texto: "Para saber se as unidades seguem o plano, era preciso perguntar. No Plano de ação, com a rede selecionada, você vê quantos itens cada unidade marcou como feitos no mês e quando foi a última marcação.",
  },
  {
    id: "2026-11-16-aviso-falha", data: "2026-11-16", tipo: "novo", publico: "dono", autora: AUTORA, artigo: "dono-rotinas",
    titulo: "Rotinas: aviso quando algo falha",
    texto: "Uma rotina parada só era notada pelos números desatualizados. Agora, se a leitura do EVO, o resumo diário, o backup, o Meta, o Instagram ou a publicação do site falhar, chega um e-mail para você com o que deixou de ser atualizado.",
  },
  {
    id: "2026-11-15-atividade", data: "2026-11-15", tipo: "novo", publico: "dono", autora: AUTORA, tela: "acessos", artigo: "dono-usuarios",
    titulo: "Usuários: atividade de cada pessoa",
    texto: "Para saber se alguém usa o Atlas, não havia onde olhar. Em Usuários, clique no nome da pessoa para ver o último acesso e as telas que ela abriu, com a unidade e o mês.",
  },
  {
    id: "2026-11-13-master-acessos", data: "2026-11-13", tipo: "melhoria", publico: "dono", autora: AUTORA, tela: "acessos", artigo: "dono-usuarios",
    titulo: "Usuários: Master pode gerenciar acessos",
    texto: "Criar cada acesso dependia só de você. Agora dá para liberar um Master para criar e ajustar acessos, sem dar a ele o restante do que é seu.",
  },
];

/** Novidades que a pessoa pode ver, da mais nova para a mais antiga. */
/** Quem vê cada novidade: todos veem as "todos"; o dono vê tudo; as de royalties só vão a quem pode ver a aba Royalties (`royalties`, por padrão igual ao dono). */
export const publicoVe = (publico: Publico, dono: boolean, royalties: boolean = dono, juridico: boolean = dono, qualidade: boolean = dono, escalas: boolean = dono, documentos: boolean = dono, obras: boolean = dono) => publico === "todos" || (publico === "obras" ? obras : publico === "documentos" ? documentos : publico === "franqueadora" ? royalties || juridico : publico === "royalties" ? royalties : publico === "juridico" ? juridico : publico === "qualidade" ? qualidade : publico === "escalas" ? escalas : dono);
export const novidadesPara = (dono: boolean, lista: Novidade[] = NOVIDADES, royalties: boolean = dono, juridico: boolean = dono, qualidade: boolean = dono, escalas: boolean = dono, documentos: boolean = dono, obras: boolean = dono): Novidade[] =>
  lista.filter((n) => publicoVe(n.publico, dono, royalties, juridico, qualidade, escalas, documentos, obras)).sort((a, b) => b.data.localeCompare(a.data));

/** Quantas ainda não foram vistas. */
export const naoVistas = (lista: Novidade[], vistas: Iterable<string>): number => {
  const v = new Set(vistas);
  return lista.filter((n) => !v.has(n.id)).length;
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Busca nas novidades: todas as palavras precisam aparecer no título, no texto ou no tipo (novo, melhoria). */
export const buscarNovidades = (lista: Novidade[], consulta: string): Novidade[] => {
  const termos = semAcento(consulta).split(/\s+/).filter(Boolean);
  if (!termos.length) return lista;
  return lista.filter((n) => { const tudo = semAcento(`${n.titulo} ${n.texto} ${n.tipo}`); return termos.every((t) => tudo.includes(t)); });
};
