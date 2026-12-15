// Royalties, Jurídico, Qualidade, Estudos de ponto, Escalas e Obras (passam por aqui para caber no limite de funções da Vercel; /api/juridico, /api/qualidade,
// /api/estudos, /api/escalas e /api/obras e /api/fichas são rewrites).
//   GET /api/documentos -> { unidades: [{ nome, pastas, arquivos, usado }], limites, podeApagar }; GET ?unidade=&arquivo=<id> -> o arquivo.
//     POST (application/octet-stream, cabeçalho X-Atlas-Documento com { unidade, nome, pastaId }) -> envia; POST { acao: "pasta" | "apagar", ... }.
//   GET /api/manuais -> { arquivos, limites, podeEnviar } (qualquer pessoa logada); GET ?arquivo=<id>&parte=<n> -> uma parte (até 3 MB); POST octet-stream + X-Atlas-Manual { id, parte, partes, nome, aba } e { acao: "apagar" } ou { acao: "editar", id, secao, descricao }: só o dono (server/manuais.js).
//     Dono e Master, todas as unidades; unidades só com a permissão "acessar documentos" e só as suas (server/documentos.js).
//   GET /api/fichas -> { unidades: [{ nome, modelo, m2, abertura, vendas, alunos, ficha }] }; POST { acao: "salvar", unidade, ficha } (só o dono: aluguel é dado comercial).
//   GET /api/obras -> { obras, podeEditar, podeApagar, modelos? }; POST { acao: "salvar", obra } | { acao: "apagar", id } | fases e tarefas: "tarefas", "aplicar-modelo", "tarefa-salvar", "tarefa-apagar", "fase-salvar", "fase-apagar" (dono e Master cadastram e mudam, só o dono apaga; quem tem acesso a unidades e foi liberado em verObras consulta).
//   GET /api/escalas -> { unidades, prazo, mudaRegras, papel }: as unidades que a pessoa enxerga (dono e Master, todas; unidades, só as suas, e só com a marca verEscalas).
//   POST /api/escalas { acao: "listar" | "ler" | "achar" | "ultima" | "mes" | "salvar" | "apagar" | "versoes" | "restaurar" | "equipe-ler" | "equipe-salvar" |
//     "config-ler" | "config-salvar" | "prazo-ler" | "prazo-salvar" | "jornada-stf-salvar" | "importar", ... } -> escalas da equipe (nomes de colaboradores: Blob privado, permissão por unidade a cada pedido).
//   GET /api/royalties -> { disponivel: false } enquanto a rotina de royalties não enviar dados, ou { disponivel: true, ...modelo }. Só dono, Master e liberados.
//   GET /api/juridico  -> { disponivel: false } ou { disponivel: true, ...modelo }. Só o dono e quem ele liberou (modelo sem nome de parte contrária).
//   GET /api/qualidade -> { modo, unidades, modelos, visitas, envios }; GET ?foto=<id> -> a foto (JPEG).
//     modo "completo" (dono e liberados): tudo; modo "unidade" (quem foi liberado a preencher): só os checklists da unidade e os próprios envios.
//   POST /api/qualidade { acao: "modelo" | "modelo-apagar" | "foto" | "visita" | "visita-apagar" | "envio" | "envio-apagar" | "pedido" | "pedido-decidir" | "plano-feito" | "plano-validar", ... }.
//   GET /api/estudos -> { disponivel, modo, premissas, vendasPorM2, unidades, censo, pontos }, cortado pelo modo (server/estudos.js modoDe):
//     o dono e os liberados veem tudo e salvam (POST { acao: "pontos", pontos }); Master consulta tudo; unidades veem só a própria.
//     POST { acao: "pois", c, raioKm, categoria } -> pontos de interesse do Google (todos; unidade só em volta da própria).
//     POST { acao: "deslocamento", c, modo: "carro" | "pe" } -> áreas de deslocamento do Mapbox (mesma regra de acesso dos pois).
//     POST { acao: "contar-academias", c, raioKm } -> quantas academias (categoria principal) no raio; fora do modo unidade.
//     POST { acao: "fotos-rua", c } -> fotos do Street View em volta da posição, para o último slide do PDF (mesma regra de acesso dos pois).
//     POST { acao: "pico-academias", c, raioKm, ids, iniciar?, busca? } -> horários de pico das academias (Apify, guardados 90 dias); iniciar só quem faz estudos.
//     POST { acao: "reclamacoes-academias", c, raioKm, ids, iniciar?, busca? } -> temas das reclamações nas avaliações do Google das concorrentes (Apify + Jev, só contagens, 90 dias); iniciar só quem faz estudos.
//     POST { acao: "academias-novas" } -> academias que apareceram no Google a até 2 km das unidades (rotina mensal); unidade vê só as próprias.
//     POST { acao: "precos-redes", c, raioKm } -> mensalidade das unidades das redes concorrentes a até raioKm do ponto (sites das redes, lidos toda semana pelo GitHub); fora do modo unidade.
//     POST { acao: "imoveis-aluguel", c, iniciar?, busca? } -> imóveis de 800 m² ou mais para alugar na cidade do ponto (ZAP pela Apify, guardados 30 dias); iniciar só quem faz estudos.
//     POST { acao: "movimento-regiao", c, raioKm, iniciar?, busca? } -> horário de pico de shoppings, supermercados e terminais perto do ponto (Google + Apify, 90 dias); iniciar só quem faz estudos.
//     POST { acao: "lancamentos-cidade", c, iniciar?, busca? } -> lançamentos imobiliários à venda na cidade do ponto (ZAP pela Apify, guardados 30 dias); iniciar só quem faz estudos.
//     POST { acao: "modalidades-cidade", c, iniciar?, busca? } -> buscas por mês de cada modalidade na cidade do ponto (Google Ads pela Apify, guardadas 90 dias); iniciar só quem faz estudos.
//     POST { acao: "hyrox-academias", c, iniciar?, busca? } -> academias parceiras do Hyrox perto do ponto (buscador oficial pela Apify, guardadas 90 dias); iniciar só quem faz estudos.
//     POST { acao: "alunos-hex", unidade } -> alunos ativos da unidade por hexágono do Censo, só contagens (do CEP); unidade só a própria.
//     POST { acao: "censo-municipio", c } -> hexágonos do Censo dos municípios gerados que cobrem a posição (pontos fora da malha principal); fora do modo unidade.
//     POST { acao: "pedir-censo", c } -> pede a geração do Censo do município do ponto (rotina do GitHub; só quem edita estudos); { estado: "pronto" | "em-andamento" | "pedido" }.
//     POST { acao: "endereco", q, perto } -> busca de endereço (Mapbox), para quem vê estudos de pontos novos (não para unidades).
// Dado sensível: sem cache no navegador e permissão conferida a cada pedido.
import { lerRoyalties } from "../server/royalties.js";
import { lerJuridico } from "../server/juridico.js";
import { ErroQualidade, apagarAgenda, lerAgenda, salvarAgenda, comNotasPorGrupo, semPesosNaVisita, semPesosNoModelo, apagarLocal, criarCheckin, lerLocais, salvarLocal, apagarEnvio, apagarModelo, apagarVisita, criarPedido, decidirPedido, enviosRecentes, lerPedidos, lerPlanos, marcarPlanoFeito, validarPlano, lerSelfie, fotoDeEnvioDe, lerFoto, lerModelos, modelosDaUnidade, salvarEnvio, salvarFoto, salvarModelo, salvarVisita, visitasRecentes } from "../server/qualidade.js";
import { UNIDADES_DA_REDE } from "../server/acesso.js";
import { precosPerto } from "../server/precosRedes.js";
import { cors, exigirLogin } from "./_auth.js";
import { enderecoDe } from "../server/freio.js";
import { ErroEstudos, lerEstudos, modoDe, podeEditar, salvarAluguel, salvarPontos } from "../server/estudos.js";
import { ErroPois, buscarPois, contarAcademias } from "../server/pois.js";
import { ErroServicos, servicosDasAcademias } from "../server/servicosAcademias.js";
import { ErroPico, picoDasAcademias } from "../server/picoAcademias.js";
import { ErroAluguel, imoveisParaAlugar } from "../server/aluguelImoveis.js";
import { ErroModalidades, modalidadesDaCidade } from "../server/modalidadesCidade.js";
import { ErroHyrox, hyroxPerto } from "../server/hyroxAcademias.js";
import { ErroReclamacoes, reclamacoesDasAcademias } from "../server/reclamacoesAcademias.js";
import { ErroAcademiasNovas, avisosDeAcademiasNovas } from "../server/academiasNovas.js";
import { ErroLancamentos, lancamentosDaCidade } from "../server/lancamentosImoveis.js";
import { ErroMovimento, movimentoDaRegiao } from "../server/movimentoRegiao.js";
import { lerAlunosHex } from "../server/alunosHex.js";
import { ErroFichas, lerFichas, salvarFicha } from "../server/fichas.js";
import { ErroManuais, apagarManual, baixarParte, editarManual, enviarParte, lerManuais } from "../server/manuais.js";
import { ErroDocumentos, apagarDocumento, baixarArquivo, criarPasta, enviarArquivo, lerDocumentos } from "../server/documentos.js";
import { ErroObras, apagarFase, apagarObra, apagarTarefa, aplicarModelo, lerModelos as lerModelosDeObra, lerObras, lerTarefas, resumoDosModelos, salvarFase, salvarObra, salvarTarefa } from "../server/obras.js";
import { ErroEscalas, UNIDADES_ESCALA, acharEscala, apagarEscala, escalasDoMes, importarDoSistemaAntigo, lerConfigUnidade, lerEquipe, lerJornadaStf, lerEscala, lerPrazo, listarEscalas, restaurarVersao, salvarConfigUnidade, salvarEquipe, salvarEscala, salvarJornadaStf, salvarPrazo, ultimaEscala, unidadesDaSessao, versoesDaEscala } from "../server/escalas.js";
import { ErroFotosRua, fotosDaRua } from "../server/fotosRua.js";
import { ErroCensoMun, censoDoPonto } from "../server/censoMunicipio.js";
import { ErroCensoPedido, pedirCenso } from "../server/censoPedido.js";
import { ErroDeslocamento, areasGuardadas, buscarDeslocamento, buscarEndereco, enderecoDaPosicao, geocodificarLote } from "../server/deslocamento.js";
import { COORDENADAS_UNIDADES, UNIT_NAMES } from "../server/units.js";
const COORDENADAS_POR_NOME = Object.fromEntries(Object.entries(UNIT_NAMES).map(([id, n]) => [n, COORDENADAS_UNIDADES[id]]));
import { loadAll } from "../server/store.js";

/** "AAAA-MM" de hoje em Brasília. */
const mesDeHoje = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);

// O consolidado dos meses (indicadores de todas as unidades) muda uma vez por dia, pela rotina do EVO: os estudos o guardam 5 min na
// memória do servidor aquecido, em vez de reler a cada abertura do menu.
let mesesGuardados = null;
const mesesDosEstudos = () => {
  if (!mesesGuardados || Date.now() - mesesGuardados.em > 5 * 60e3) {
    const valor = loadAll().catch((e) => { mesesGuardados = null; throw e; });
    mesesGuardados = { em: Date.now(), valor };
  }
  return mesesGuardados.valor;
};

async function estudos(req, res, sessao) {
  if (req.method === "GET") return res.status(200).json(await lerEstudos(mesesDosEstudos, mesDeHoje(), sessao, { semCenso: req.query?.semCenso === "1" }));
  const c = doCorpo(req);
  // Pontos de interesse e áreas de deslocamento: todos os perfis buscam; quem tem acesso a unidades, só em volta das próprias unidades.
  if (c.acao === "endereco") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "busca de endereço só nos estudos de pontos novos" });
    return res.status(200).json(await buscarEndereco(c));
  }
  // Posição de vários endereços de uma planilha de imóveis (importação em lote): só estudos de pontos novos
  if (c.acao === "geocodificar-lote") {
    if (modoDe(sessao) !== "completo") return res.status(403).json({ error: "importar imóveis é só para quem faz estudos" });
    return res.status(200).json(await geocodificarLote(c));
  }
  // Endereço aproximado de uma posição sugerida (nova unidade, posição melhor): estratégia de expansão, fora do modo unidade
  // Imóveis para alugar na cidade do ponto: estudos de pontos novos (fora do modo unidade); ver o guardado é de todos, buscar gasta saldo da Apify
  if (c.acao === "imoveis-aluguel") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar imóveis para alugar" });
    return res.status(200).json(await imoveisParaAlugar(c));
  }
  // Preço das concorrentes perto do ponto (lido toda semana dos sites das redes; nada vai para fora): estudos de pontos novos, fora do modo unidade
  if (c.acao === "precos-redes") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json(await precosPerto(c));
  }
  // Movimento da região por hora (shoppings, supermercados, terminais perto do ponto): mesmas regras dos aluguéis
  if (c.acao === "movimento-regiao") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar o movimento da região" });
    return res.status(200).json(await movimentoDaRegiao(c));
  }
  // Lançamentos imobiliários na cidade do ponto: mesmas regras dos aluguéis
  if (c.acao === "lancamentos-cidade") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar os lançamentos da cidade" });
    return res.status(200).json(await lancamentosDaCidade(c));
  }
  // Modalidades procuradas na cidade do ponto: mesmas regras dos aluguéis (fora do modo unidade; buscar gasta saldo da Apify, só quem faz estudos)
  if (c.acao === "modalidades-cidade") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar as modalidades da cidade" });
    return res.status(200).json(await modalidadesDaCidade(c));
  }
  // Academias parceiras do Hyrox perto do ponto: mesmas regras das modalidades (para a Apify vai só a posição arredondada)
  if (c.acao === "hyrox-academias") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar as academias Hyrox" });
    return res.status(200).json(await hyroxPerto(c));
  }
  // Academias novas perto das unidades (tela de Alertas): todos os perfis veem; quem tem acesso por unidade, só as próprias
  if (c.acao === "academias-novas") {
    return res.status(200).json(await avisosDeAcademiasNovas({ unidadesPermitidas: modoDe(sessao) === "unidade" ? (sessao.unidades ?? []) : null }));
  }
  if (c.acao === "endereco-posicao") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json(await enderecoDaPosicao(c));
  }
  // Contagem de academias em volta de uma posição sugerida para nova unidade: estratégia de expansão, fora do modo unidade
  if (c.acao === "contar-academias") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json(await contarAcademias(c));
  }
  // Alunos por hexágono de uma unidade (só contagens, do CEP): dono e Master veem qualquer unidade; quem tem acesso a unidades, só as próprias
  if (c.acao === "alunos-hex") {
    const minhas = new Set(sessao?.unidades ?? []);
    const d = await lerAlunosHex(String(c.unidade ?? ""), (nome) => modoDe(sessao) !== "unidade" || minhas.has(nome));
    return res.status(200).json(d ?? { celulas: [], ausente: true });
  }
  // Censo de um município de fora da malha principal: estudos de pontos novos, fora do modo unidade
  // Áreas de 10 min já guardadas de vários estudos de uma vez (a lista): nunca manda posição ao Mapbox
  if (c.acao === "areas") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ areas: await areasGuardadas(c) });
  }
  if (c.acao === "censo-municipio") {
    if (modoDe(sessao) === "unidade") return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json(await censoDoPonto(c));
  }
  if (c.acao === "pois" || c.acao === "deslocamento" || c.acao === "fotos-rua" || c.acao === "servicos-academias" || c.acao === "pico-academias" || c.acao === "reclamacoes-academias") {
    if (modoDe(sessao) === "unidade") {
      const p = Array.isArray(c.c) ? c.c.map(Number) : [];
      const perto = (sessao.unidades ?? []).some((n) => { const u = COORDENADAS_POR_NOME[n]; return u && Math.hypot((u[0] - p[0]) * 110.6, (u[1] - p[1]) * 107) <= 1; });
      if (!perto) return res.status(403).json({ error: "busca só em volta da sua unidade" });
    }
    // horários de pico: ver o que já foi buscado é de todos; disparar uma busca nova gasta saldo da Apify, então só quem faz estudos de ponto
    // reclamações nas avaliações das concorrentes: mesmas regras do horário de pico
    if (c.acao === "reclamacoes-academias") {
      if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar as avaliações das concorrentes" });
      return res.status(200).json(await reclamacoesDasAcademias(c, { permitidos: async () => new Set((await buscarPois({ c: c.c, raioKm: c.raioKm, categoria: "academias", comIds: true })).lugares.map((l) => l.id)) }));
    }
    if (c.acao === "pico-academias") {
      if (c.iniciar && !podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode buscar horários de pico" });
      return res.status(200).json(await picoDasAcademias(c, { permitidos: async () => new Set((await buscarPois({ c: c.c, raioKm: c.raioKm, categoria: "academias", comIds: true })).lugares.map((l) => l.id)) }));
    }
    return res.status(200).json(c.acao === "pois" ? await buscarPois(c) : c.acao === "fotos-rua" ? await fotosDaRua(c) : c.acao === "servicos-academias" ? await servicosDasAcademias(c, { permitidos: async () => new Set((await buscarPois({ c: c.c, raioKm: c.raioKm, categoria: "academias", comIds: true })).lugares.map((l) => l.id)) }) : await buscarDeslocamento(c));
  }
  // aluguel do anúncio: o Master também preenche (o resto do estudo ele só consulta)
  if (c.acao === "aluguel") return res.status(200).json({ ok: true, ponto: await salvarAluguel(String(c.id ?? ""), c.aluguel, sessao) });
  if (!podeEditar(sessao)) return res.status(403).json({ error: "só quem faz estudos de ponto pode salvar" });
  if (c.acao === "pontos") return res.status(200).json({ ok: true, pontos: await salvarPontos(c.pontos, sessao) });
  // Pede o Censo do município do ponto (aciona a rotina censo-municipio.yml no GitHub): só quem faz estudos de ponto
  if (c.acao === "pedir-censo") return res.status(200).json(await pedirCenso(c));
  return res.status(400).json({ error: "ação inválida" });
}

const doCorpo = (req) => {
  if (typeof req.body !== "string") return req.body ?? {};
  try { return JSON.parse(req.body); } catch { return {}; }
};

async function qualidade(req, res, sessao) {
  // Dois acessos: o completo (dono, todo Master e liberados: checklists, visitas, notas e o que as unidades enviam) e o da unidade (só preencher o checklist da
  // própria unidade e ver os próprios envios). O dono tem os dois. Ver é diferente de editar: só o dono e quem ele liberou (editaQualidade) escrevem; o Master só consulta.
  const completo = sessao.verQualidade === true;
  const edita = sessao.editaQualidade === true;
  const ehDono = sessao.papel === "dono";
  const proprias = sessao.papel === "unidades" ? sessao.unidades.filter((u) => UNIDADES_DA_REDE.includes(u)) : UNIDADES_DA_REDE;
  // O peso de cada item é só do dono: para os outros níveis ele nem sai do servidor.
  const modelosPara = (ms) => (ehDono ? ms : ms.map(semPesosNoModelo));
  const registrosPara = (vs) => (ehDono ? vs.map(comNotasPorGrupo) : vs.map(semPesosNaVisita));
  if (req.method === "GET") {
    if (req.query?.selfie) {
      // A selfie é dado pessoal: só o dono e quem edita a qualidade a veem (Master que só consulta, não).
      if (!ehDono && !edita) return res.status(403).json({ error: "sem permissão" });
      const bytes = await lerSelfie(String(req.query.selfie));
      res.setHeader("Content-Type", "image/jpeg");
      return res.status(200).send(bytes);
    }
    if (req.query?.foto) {
      const id = String(req.query.foto);
      if (!completo && !(await fotoDeEnvioDe(id, proprias))) return res.status(404).json({ error: "Foto não encontrada." });
      const bytes = await lerFoto(id);
      res.setHeader("Content-Type", "image/jpeg");
      return res.status(200).send(bytes);
    }
    // Pedidos de item novo: o dono vê todos; a unidade, só os dela. O local das unidades é do dono.
    if (completo) return res.status(200).json({ modo: "completo", agenda: await lerAgenda(), unidades: UNIDADES_DA_REDE, modelos: modelosPara(await lerModelos()), visitas: registrosPara(await visitasRecentes()), envios: registrosPara(await enviosRecentes(45)), pedidos: ehDono ? await lerPedidos() : [], locais: ehDono ? await lerLocais() : {}, planos: await lerPlanos() });
    return res.status(200).json({ modo: "unidade", unidades: proprias, modelos: modelosPara(modelosDaUnidade(await lerModelos())), visitas: [], envios: registrosPara(await enviosRecentes(30, new Date(), proprias)), pedidos: (await lerPedidos()).filter((p) => proprias.includes(p.unidade)), planos: (await lerPlanos()).filter((p) => proprias.includes(p.unidade)) });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const { acao, ...c } = doCorpo(req);
  if (acao === "foto") {
    if (!completo && !sessao.preencheChecklist) return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ id: await salvarFoto(c.dados) });
  }
  if (acao === "checkin") {
    // Franqueadora (quem usa o menu completo, inclusive o Master): check-in de visita. Quem só preenche pela unidade: check-in do checklist da própria unidade.
    const tipo = completo ? "visita" : sessao.preencheChecklist ? "unidade" : null;
    if (!tipo) return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ checkin: await criarCheckin(c.checkin, { autor: { nome: sessao.nome, email: sessao.email }, tipo, ip: enderecoDe(req), unidadesPermitidas: proprias }) });
  }
  if (acao === "envio") {
    if (!sessao.preencheChecklist) return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ envio: registrosPara([await salvarEnvio(c.envio, { nome: sessao.nome, email: sessao.email }, proprias, new Date(), { ip: enderecoDe(req) })])[0] });
  }
  if (acao === "plano-feito") {
    if (!sessao.preencheChecklist) return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ plano: await marcarPlanoFeito(String(c.id ?? ""), c.plano, { nome: sessao.nome, email: sessao.email }, proprias) });
  }
  if (acao === "pedido") {
    if (!sessao.preencheChecklist) return res.status(403).json({ error: "sem permissão" });
    return res.status(200).json({ pedido: await criarPedido(c.pedido, { nome: sessao.nome, email: sessao.email }, proprias) });
  }
  // Aplicar o checklist da franqueadora (registrar a visita e confirmar os planos de quem visitou) é de todo o menu completo, Master inclusive.
  if (completo && acao === "visita") return res.status(200).json({ visita: registrosPara([await salvarVisita(c.visita, { nome: sessao.nome, email: sessao.email }, new Date(), { ip: enderecoDe(req) })])[0] });
  if (completo && acao === "plano-validar") {
    // Quem criou o plano confirma (ou devolve); o dono também pode. A regra fina está em validarPlano.
    return res.status(200).json({ plano: await validarPlano(String(c.id ?? ""), c.decisao, { nome: sessao.nome, email: sessao.email, ehDono }) });
  }
  // Daqui para a frente, só quem edita a qualidade (o dono e os liberados): checklists, local, apagar. Master sem liberação aplica, mas não edita.
  if (!edita) return res.status(403).json({ error: "sem permissão" });
  if (acao === "pedido-decidir") {
    if (!ehDono) return res.status(403).json({ error: "Só o dono responde os pedidos." });
    return res.status(200).json({ pedido: await decidirPedido(String(c.id ?? ""), c.decisao, { nome: sessao.nome }) });
  }
  if (acao === "modelo") {
    const modelo = await salvarModelo(c.modelo, { preservarPesos: !ehDono });
    return res.status(200).json({ modelo: ehDono ? modelo : semPesosNoModelo(modelo) });
  }
  if (acao === "local") {
    if (!ehDono) return res.status(403).json({ error: "Só o dono marca o local das unidades." });
    if (c.apagar) { await apagarLocal(String(c.unidade ?? "")); return res.status(200).json({ ok: true }); }
    return res.status(200).json({ local: await salvarLocal(String(c.unidade ?? ""), c.local) });
  }
  if (acao === "agenda") return res.status(200).json({ agenda: await salvarAgenda(c.agenda, { nome: sessao.nome, email: sessao.email }) });
  if (acao === "agenda-apagar") { await apagarAgenda(String(c.id ?? "")); return res.status(200).json({ ok: true }); }
  if (acao === "modelo-apagar") { await apagarModelo(String(c.id ?? "")); return res.status(200).json({ ok: true }); }
  if (acao === "visita-apagar") { await apagarVisita(String(c.id ?? ""), String(c.mes ?? "")); return res.status(200).json({ ok: true }); }
  if (acao === "envio-apagar") { await apagarEnvio(String(c.id ?? ""), String(c.mes ?? "")); return res.status(200).json({ ok: true }); }
  return res.status(400).json({ error: "ação inválida" });
}

async function fichas(req, res, sessao) {
  if (req.method === "GET") return res.status(200).json(await lerFichas(sessao, loadAll, mesDeHoje()));
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const { acao, ...c } = doCorpo(req);
  if (acao === "salvar") return res.status(200).json({ ficha: await salvarFicha(sessao, String(c.unidade ?? ""), c.ficha) });
  return res.status(400).json({ error: "ação inválida" });
}

async function obras(req, res, sessao) {
  const edita = sessao.papel === "dono" || sessao.papel === "master";
  // quem só consulta (acesso a unidades liberado) não recebe o nome da próxima tarefa: as tarefas são só de dono e Master
  if (req.method === "GET") return res.status(200).json({ obras: edita ? await lerObras() : (await lerObras()).map((o) => (o.tarefas ? { ...o, tarefas: { ...o.tarefas, proxima: null } } : o)), podeEditar: edita, podeApagar: sessao.papel === "dono", ...(edita ? { modelos: resumoDosModelos(await lerModelosDeObra()) } : {}) });
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const { acao, ...c } = doCorpo(req);
  if (acao === "salvar") return res.status(200).json({ obra: await salvarObra(sessao, c.obra) });
  if (acao === "apagar") { await apagarObra(sessao, String(c.id ?? "")); return res.status(200).json({ ok: true }); }
  // fases e tarefas (só dono e Master; conferido em server/obras.js)
  if (acao === "tarefas") return res.status(200).json(await lerTarefas(sessao, c.obraId));
  if (acao === "aplicar-modelo") return res.status(200).json(await aplicarModelo(sessao, c.obraId, String(c.modelo ?? "")));
  if (acao === "tarefa-salvar") return res.status(200).json(await salvarTarefa(sessao, { obraId: c.obraId, faseId: c.faseId, tarefa: c.tarefa }));
  if (acao === "tarefa-apagar") return res.status(200).json(await apagarTarefa(sessao, { obraId: c.obraId, faseId: c.faseId, tarefaId: c.tarefaId }));
  if (acao === "fase-salvar") return res.status(200).json(await salvarFase(sessao, { obraId: c.obraId, fase: c.fase }));
  if (acao === "fase-apagar") return res.status(200).json(await apagarFase(sessao, { obraId: c.obraId, faseId: c.faseId }));
  return res.status(400).json({ error: "ação inválida" });
}

async function escalas(req, res, sessao) {
  if (req.method === "GET") {
    const ids = unidadesDaSessao(sessao);
    return res.status(200).json({ unidades: UNIDADES_ESCALA.filter((u) => ids.includes(u.id)), prazo: await lerPrazo(), jornadaStf: await lerJornadaStf(), mudaRegras: sessao.papel === "dono" || sessao.papel === "master", papel: sessao.papel, nome: sessao.nome });
  }
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  const { acao, ...c } = doCorpo(req);
  const ok = (o = {}) => res.status(200).json(o);
  switch (acao) {
    case "listar": return ok({ escalas: await listarEscalas(sessao, c.unidade) });
    case "ler": return ok({ escala: await lerEscala(sessao, c.id) });
    case "achar": return ok({ escala: await acharEscala(sessao, c) });
    case "ultima": return ok({ escala: await ultimaEscala(sessao, c) });
    case "mes": return ok({ escalas: await escalasDoMes(sessao, c.ano, c.mes) });
    case "salvar": await salvarEscala(sessao, c.escala, { marco: ["criada", "gerada", "confirmada", "restaurada"].includes(c.marco) ? c.marco : null }); return ok();
    case "apagar": await apagarEscala(sessao, c.id); return ok();
    case "versoes": return ok({ versoes: await versoesDaEscala(sessao, c.id) });
    case "restaurar": return ok({ escala: await restaurarVersao(sessao, c.id, c.versao) });
    case "equipe-ler": return ok({ equipe: await lerEquipe(sessao, c.unidade, c.equipe) });
    case "equipe-salvar": await salvarEquipe(sessao, c.unidade, c.equipe, c.roster); return ok();
    case "config-ler": return ok({ config: await lerConfigUnidade(sessao, c.unidade) });
    case "config-salvar": await salvarConfigUnidade(sessao, c.unidade, c.settings, { incluirJornada: c.incluirJornada === true }); return ok();
    case "prazo-ler": return ok({ prazo: await lerPrazo() });
    case "prazo-salvar": await salvarPrazo(sessao, c.dia); return ok({ prazo: await lerPrazo() });
    case "jornada-stf-salvar": await salvarJornadaStf(sessao, c.ligada); return ok({ jornadaStf: await lerJornadaStf() });
    case "importar": return ok({ importado: await importarDoSistemaAntigo(sessao, c.backup) });
    default: return res.status(400).json({ error: "ação inválida" });
  }
}

/** O que vem no cabeçalho do envio de arquivo (o nome não vai no endereço, para não ficar em registro de acesso). */
const dadosDoEnvio = (req) => {
  try { return JSON.parse(decodeURIComponent(String(req.headers["x-atlas-documento"] ?? ""))) ?? {}; } catch { return {}; }
};

/** O que vem no cabeçalho do envio de uma parte de manual. */
const dadosDoManual = (req) => {
  try { return JSON.parse(decodeURIComponent(String(req.headers["x-atlas-manual"] ?? ""))) ?? {}; } catch { return {}; }
};

/** Manuais: qualquer pessoa logada lê e baixa; só o dono envia e apaga (server/manuais.js). */
async function manuais(req, res, sessao) {
  if (req.method === "GET") {
    if (!req.query?.arquivo) return res.status(200).json(await lerManuais(sessao));
    const { bytes } = await baixarParte(sessao, { id: String(req.query.arquivo), parte: req.query.parte ?? 0 });
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(bytes);
  }
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  if (String(req.headers["content-type"] ?? "").startsWith("application/octet-stream")) {
    return res.status(200).json({ arquivo: await enviarParte(sessao, dadosDoManual(req), req.body) });
  }
  const c = doCorpo(req);
  if (c.acao === "apagar") { await apagarManual(sessao, c); return res.status(200).json({ ok: true }); }
  if (c.acao === "editar") return res.status(200).json({ arquivo: await editarManual(sessao, c) });
  return res.status(400).json({ error: "ação inválida" });
}

async function documentos(req, res, sessao) {
  if (req.method === "GET") {
    if (!req.query?.arquivo) return res.status(200).json(await lerDocumentos(sessao));
    const a = await baixarArquivo(sessao, { unidade: String(req.query.unidade ?? ""), id: String(req.query.arquivo) });
    res.setHeader("Content-Type", a.tipo);
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(a.nome)}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(a.bytes);
  }
  if (req.method !== "POST") return res.status(405).json({ error: "método não permitido" });
  if (String(req.headers["content-type"] ?? "").startsWith("application/octet-stream")) {
    return res.status(200).json({ arquivo: await enviarArquivo(sessao, dadosDoEnvio(req), req.body) });
  }
  const c = doCorpo(req);
  if (c.acao === "pasta") return res.status(200).json({ pasta: await criarPasta(sessao, c) });
  if (c.acao === "apagar") { await apagarDocumento(sessao, c); return res.status(200).json({ ok: true }); }
  return res.status(400).json({ error: "ação inválida" });
}

export default async function handler(req, res) {
  cors(req, res);
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  const modulo = req.query?.modulo;
  if (modulo !== "qualidade" && modulo !== "estudos" && modulo !== "escalas" && modulo !== "obras" && modulo !== "fichas" && modulo !== "documentos" && modulo !== "manuais" && req.method !== "GET") return res.status(405).json({ error: "método não permitido" });
  const sessao = await exigirLogin(req, res);
  if (!sessao) return;
  const permitido = modulo === "documentos" ? sessao.verDocumentos : modulo === "estudos" || modulo === "manuais" ? true : modulo === "escalas" ? sessao.verEscalas : modulo === "obras" ? sessao.verObras : modulo === "fichas" ? sessao.papel === "dono" : modulo === "juridico" ? sessao.verJuridico : modulo === "qualidade" ? sessao.verQualidade || sessao.preencheChecklist : sessao.verRoyalties;
  if (!permitido) return res.status(403).json({ error: "sem permissão" });
  try {
    if (modulo === "qualidade") return await qualidade(req, res, sessao);
    if (modulo === "estudos") return await estudos(req, res, sessao);
    if (modulo === "escalas") return await escalas(req, res, sessao);
    if (modulo === "obras") return await obras(req, res, sessao);
    if (modulo === "fichas") return await fichas(req, res, sessao);
    if (modulo === "documentos") return await documentos(req, res, sessao);
    if (modulo === "manuais") return await manuais(req, res, sessao);
    const juridico = modulo === "juridico";
    const dados = await (juridico ? lerJuridico() : lerRoyalties());
    if (!dados) return res.status(200).json({ disponivel: false });
    return res.status(200).json({ disponivel: true, ...dados });
  } catch (e) {
    if (e instanceof ErroQualidade || e instanceof ErroEscalas || e instanceof ErroObras || e instanceof ErroFichas || e instanceof ErroDocumentos || e instanceof ErroManuais || e instanceof ErroEstudos || e instanceof ErroPois || e instanceof ErroServicos || e instanceof ErroPico || e instanceof ErroAluguel || e instanceof ErroModalidades || e instanceof ErroHyrox || e instanceof ErroReclamacoes || e instanceof ErroAcademiasNovas || e instanceof ErroLancamentos || e instanceof ErroMovimento || e instanceof ErroDeslocamento || e instanceof ErroFotosRua || e instanceof ErroCensoMun || e instanceof ErroCensoPedido) return res.status(e.status).json({ error: e.message });
    return res.status(503).json({ error: `não consegui ler ${modulo === "juridico" ? "o jurídico" : modulo === "qualidade" ? "a qualidade" : modulo === "estudos" ? "os estudos de ponto" : modulo === "escalas" ? "as escalas" : modulo === "obras" ? "as obras" : modulo === "fichas" ? "as fichas das unidades" : modulo === "documentos" ? "os documentos" : modulo === "manuais" ? "os manuais" : "os royalties"} agora` });
  }
}
