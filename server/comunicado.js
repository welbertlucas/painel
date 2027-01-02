// E-mail de comunicado (novidade do Atlas), no mesmo visual do resumo diário das 6h47: banner, caixa de destaques,
// seções separadas por pontos vermelhos, botão, assinatura e rodapé. Só monta o HTML; quem envia é outro passo, sempre depois da aprovação do dono.
import { ASSINATURA, CONTATO_PADRAO, ESTILO, blocoAssinatura } from "./resumo.js";

const { sans, VERMELHO, TINTA, TEXTO, SUAVE, FUNDO, CAIXA, TRACO, P, b, esc, secao, tituloSecao } = ESTILO;
const DIAS = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
const MESES = ["JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO", "AGOSTO", "SETEMBRO", "OUTUBRO", "NOVEMBRO", "DEZEMBRO"];

/** `texto` aceita <strong> pelo helper `b`; o restante é escapado por quem monta o conteúdo. */
export function renderizarComunicado({ nome = "", intro, destaquesTitulo = "Em resumo", destaques = [], secoes = [], botao, data = new Date(), url = "https://atlas.worldgymacademia.com.br", banner = "banner-resumo.png", assinatura = ASSINATURA.imagens, contato = CONTATO_PADRAO, previa = "" }) {
  const primeiro = esc(String(nome).trim().split(/\s+/)[0] || "");
  const dt = new Date(data);
  const rotuloData = `${DIAS[dt.getUTCDay()]} | ${String(dt.getUTCDate()).padStart(2, "0")} DE ${MESES[dt.getUTCMonth()]}`;
  const caixa = destaques.length ? `${tituloSecao(destaquesTitulo, TINTA, 34)}
<table role="presentation" width="100%" style="margin:0 0 14px;border-collapse:separate;background:${CAIXA};border-radius:14px"><tr><td style="padding:20px 22px 8px">
${destaques.map(([e, txt]) => `<p style="margin:0 0 12px;font-family:${sans};font-size:15px;line-height:1.55;color:${TEXTO}">${e}&nbsp; ${txt}</p>`).join("")}
</td></tr></table>` : "";
  const figura = (i) => `<table role="presentation" width="100%" style="margin:6px 0 20px;border-collapse:collapse"><tr><td style="padding:0"><img src="${esc(i.src)}" alt="${esc(i.alt)}" width="${i.largura ?? 504}" style="display:block;width:100%;max-width:${i.largura ?? 504}px;height:auto;border:1px solid ${TRACO};border-radius:12px;margin:0 auto"></td></tr>${i.legenda ? `<tr><td style="padding:8px 4px 0;font-family:${sans};font-size:13px;line-height:1.5;color:${SUAVE};text-align:center">${i.legenda}</td></tr>` : ""}</table>`;
  const corpo = secoes.map((x) => secao(x.titulo, x.emoji, [...(x.paragrafos ?? []).map((t) => `<p style="${P}">${t}</p>`), ...(x.imagens ?? []).map(figura)].join("\n"))).join("\n");
  const rodape = ["Você recebe este e-mail porque tem acesso ao World Gym Atlas.", contato ? `Dúvidas ou sugestões: <a href="mailto:${esc(contato)}" style="color:#7a7a85">${esc(contato)}</a>.` : ""].filter(Boolean).join("<br>");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet"><style>@media (max-width:520px){.miolo{padding:26px 20px 34px!important}.as-logo{padding-right:10px!important}.as-logo img{width:56px!important}.as-texto{padding-left:10px!important}.as-linha{padding-right:8px!important}.as-site{font-size:12px!important}.as-selo{padding-left:8px!important}.as-selo img{width:44px!important}}</style></head>
<body style="margin:0;background:${FUNDO}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;color:${FUNDO};mso-hide:all">${esc(previa)}${"&#847;&zwnj;&nbsp;".repeat(90)}</div>
<table role="presentation" width="100%" style="background:${FUNDO}"><tr><td align="center" style="padding:28px 12px 36px">
<table role="presentation" width="100%" style="max-width:600px;border-collapse:collapse">
<tr><td style="padding:0;font-size:0;line-height:0"><img src="${esc(banner)}" width="600" alt="World Gym" style="display:block;width:100%;max-width:600px;height:auto;border-radius:30px 30px 0 0"></td></tr>
<tr><td class="miolo" style="background:#ffffff;padding:30px 48px 42px;border-radius:0 0 18px 18px">
<p style="${P}">Olá${primeiro ? ", " + primeiro : ""}! ${intro}</p>
<p style="margin:26px 0 0;padding:12px 0;border-top:1px solid ${TRACO};border-bottom:1px solid ${TRACO};text-align:center;font-family:${sans};font-size:14px;letter-spacing:.6px;color:${SUAVE}">${rotuloData}</p>
${caixa}
${corpo}
${botao ? `<p style="margin:36px 0 0" align="center"><a href="${esc(botao.url)}" style="display:inline-block;background:${VERMELHO};color:#ffffff;text-decoration:none;font-family:${sans};font-size:15px;font-weight:600;padding:14px 30px;border-radius:999px">${esc(botao.texto)}</a></p>` : ""}
${blocoAssinatura(assinatura)}
</td></tr>
<tr><td style="padding:22px 8px 0;font-family:${sans};font-size:12px;line-height:1.7;color:#9a9aa5;text-align:center">${rodape}</td></tr>
</table></td></tr></table></body></html>`;
}

/** O comunicado do Gerador de escalas dentro do Atlas (25/11/2026). */
export function comunicadoEscalas({ nome, data, url, fontes = {} } = {}) {
  const base = url ?? "https://atlas.worldgymacademia.com.br";
  return {
    assunto: "O Gerador de escalas agora fica dentro do Atlas",
    html: renderizarComunicado({
      nome, data, url: base,
      ...(fontes.banner ? { banner: fontes.banner } : {}), ...(fontes.logo ? { assinatura: { logo: fontes.logo, selo: fontes.selo } } : {}),
      previa: "O site das escalas foi para dentro do Atlas: sem login à parte, com escala livre, histórico e avisos.",
      intro: `O ${b("Gerador de escalas")} agora faz parte do Atlas. Você o encontra no menu lateral, sem precisar de outro login, e tudo o que já estava no sistema antigo veio junto: as escalas, as equipes e as regras de cada unidade.`,
      destaquesTitulo: "Na novidade de hoje",
      destaques: [
        ["📅", `Menu ${b("Gerador de escalas")} no lado esquerdo do Atlas`],
        ["🔑", `${b("Sem login à parte")}: quem entra no Atlas já está dentro`],
        ["✏️", `${b("Escala livre")}, histórico de versões e avisos de prazo`],
        ["📦", `${b("Nada a cadastrar de novo")}: escalas e equipes foram trazidas`],
      ],
      secoes: [
        { titulo: "Veja como ficou", emoji: "👀", paragrafos: [`Um passeio rápido: do menu lateral até o exemplo de um modelo de escala, com nomes fictícios.`], imagens: [
          { src: fontes.gif ?? "escalas-passeio.gif", alt: "Passeio animado pelo Gerador de escalas: o menu lateral, as abas, os modelos de escala e o exemplo de um modelo", legenda: "Do menu ao exemplo de um modelo, em poucos segundos" },
        ] },
        { titulo: "O que melhorou", emoji: "✨", paragrafos: [
          `${b("Escala livre")}: para quando as regras do 5x2 não servem. Você monta a grade à mão e troca qualquer dia e horário. A única trava é o limite de horas por semana: ${b("42 horas")} para cada pessoa e ${b("30 horas")} para estagiários, pela Lei do Estágio.`,
          `${b("Modelos prontos")} em cards, com ver exemplo e usar o modelo em um clique, e o ${b("histórico de versões")}: cada escala guarda o que foi feito, quem elaborou e quem alterou por último, e deixa voltar a uma versão anterior.`,
          `Um botão de ${b("Avisos")} lembra do prazo da rede, das escalas que ainda não foram criadas ou confirmadas e das alterações feitas por outras pessoas.`,
          `${b("PDF de vários meses")} em um único arquivo, PDF individual de cada colaborador, exportação em Excel e o ${b("Relatório do mês")}, com as horas e os dias de cada pessoa, para enviar à contabilidade. Dono e Master também têm o ${b("Painel da rede")}, que mostra quais unidades já confirmaram a escala do mês.`,
        ] },
        { titulo: "Como começar", emoji: "🚀", paragrafos: [
          `Entre no Atlas, abra ${b("Gerador de escalas")} no menu lateral e escolha a unidade. Na Central de ajuda há uma seção só sobre o gerador, com o passo a passo.`,
        ] },
      ],
      botao: { texto: "Abrir o Gerador de escalas", url: `${base}/#escalas` },
    }),
  };
}

/** O comunicado do menu Documentos (26/11/2026). */
export function comunicadoDocumentos({ nome, data, url, fontes = {} } = {}) {
  const base = url ?? "https://atlas.worldgymacademia.com.br";
  return {
    assunto: "Os documentos das unidades agora ficam no Atlas",
    html: renderizarComunicado({
      nome, data, url: base,
      ...(fontes.banner ? { banner: fontes.banner } : {}), ...(fontes.logo ? { assinatura: { logo: fontes.logo, selo: fontes.selo } } : {}),
      previa: "Menu novo: contrato social, contrato de locação, alvarás e outros papéis da unidade, em pastas, num lugar só.",
      intro: `O Atlas ganhou o menu ${b("Documentos")}. Contrato social, contrato de locação, alvarás, licenças e outros papéis da unidade, que costumam ficar espalhados em e-mails e computadores, agora podem ficar guardados num lugar só, organizados em pastas.`,
      destaquesTitulo: "Na novidade de hoje",
      destaques: [
        ["📁", `Menu ${b("Documentos")} no lado esquerdo do Atlas`],
        ["🗂️", `${b("Pastas por unidade")}, criadas por você, com pasta dentro de pasta`],
        ["📄", `${b("PDF, imagem, Word e Excel")}: enviar, ver e baixar`],
        ["👤", `Cada arquivo mostra ${b("quem enviou e quando")}`],
      ],
      secoes: [
        { titulo: "Como funciona", emoji: "🧭", paragrafos: [
          `Cada unidade tem o seu espaço. Você cria as pastas do jeito que preferir (por exemplo, ${b("Contratos")}, ${b("Alvarás")} e ${b("Licenças")}), com até três níveis de pasta dentro de pasta, e envia vários arquivos de uma vez.`,
          `Entram ${b("PDF")}, imagem (${b("JPG ou PNG")}), ${b("Word (.docx)")} e ${b("Excel (.xlsx)")}, até ${b("4 MB por arquivo")} e ${b("50 MB por unidade")}. PDF e imagem abrem na própria tela; os outros você baixa com um toque.`,
        ] },
        { titulo: "Como começar", emoji: "🚀", paragrafos: [
          `Entre no Atlas, abra ${b("Documentos")} no menu lateral e escolha a unidade. Uma boa forma de começar é enviar o contrato social e o contrato de locação. Na Central de ajuda há o passo a passo.`,
        ] },
      ],
      botao: { texto: "Abrir Documentos", url: `${base}/#documentos` },
    }),
  };
}

/** O comunicado do menu Artes e avisos (15/12/2026). */
export function comunicadoArtes({ nome, data, url, fontes = {} } = {}) {
  const base = url ?? "https://atlas.worldgymacademia.com.br";
  return {
    assunto: "Artes e avisos da sua unidade já estão no Atlas",
    html: renderizarComunicado({
      nome, data, url: base,
      ...(fontes.banner ? { banner: fontes.banner } : {}), ...(fontes.logo ? { assinatura: { logo: fontes.logo, selo: fontes.selo } } : {}),
      previa: "Menu novo no Marketing: escolha o modelo, preencha os campos e baixe a arte pronta da sua unidade.",
      intro: `O Atlas ganhou um menu para criar ${b("artes e avisos")} da sua unidade. Ele fica em ${b("Marketing")}, na aba ${b("Artes e avisos")}: você escolhe o modelo, preenche os campos e baixa a imagem pronta para postar ou imprimir.`,
      destaquesTitulo: "Na novidade de hoje",
      destaques: [
        ["🎨", `Aba ${b("Artes e avisos")} dentro do Marketing`],
        ["🏢", `A ${b("unidade já vem preenchida")}, só entre as que você acessa`],
        ["🖼️", `${b("Imagem pronta (PNG)")} para postar ou imprimir`],
        ["📋", `${b("Seis modelos")} para os avisos do dia a dia`],
      ],
      secoes: [
        { titulo: "Veja como fica", emoji: "👀", paragrafos: [`Dois exemplos da tela, com dados de teste: o aviso de unidade fechada e a chamada para uma vaga. A prévia da arte aparece ao lado enquanto você preenche.`], imagens: [
          { src: fontes.fechada ?? "artes-unidade-fechada.png", alt: "Tela Artes e avisos com o modelo Unidade fechada: campos de unidade, motivo e situação, e a prévia do aviso ao lado", legenda: "Unidade fechada: escolha o motivo e a situação" },
          { src: fontes.vaga ?? "artes-vaga.png", alt: "Tela Artes e avisos com o modelo Vaga: campos de cargo, horário e contato, e a prévia da arte ao lado", legenda: "Vaga: cargo, horário e como enviar o currículo" },
        ] },
        { titulo: "Modelos disponíveis", emoji: "🧩", paragrafos: [
          `${b("Unidade fechada")} (falta de energia, manutenção, com convite para treinar em outras unidades), ${b("Aviso")}, ${b("Horário de funcionamento")}, ${b("Horário especial")} (feriado), ${b("Vaga")} (processo seletivo) e ${b("Grade de aulas")}.`,
        ] },
        { titulo: "Como começar", emoji: "🚀", paragrafos: [
          `Entre no Atlas, abra ${b("Marketing")} no menu lateral e clique em ${b("Artes e avisos")}. Escolha o modelo, preencha os campos e use o botão ${b("Baixar PNG")}. A prévia da arte aparece ao lado enquanto você preenche.`,
        ] },
      ],
      botao: { texto: "Abrir Artes e avisos", url: `${base}/#campanhas/artes` },
    }),
  };
}

/** Comunicado do modelo Cardápio de planos, em Artes e avisos (02/01/2027). */
export function comunicadoCardapio({ nome, data, url, fontes = {} } = {}) {
  const base = url ?? "https://atlas.worldgymacademia.com.br";
  return {
    assunto: "Cardápio de planos: coloque os preços da sua unidade no Atlas",
    html: renderizarComunicado({
      nome, data, url: base,
      ...(fontes.banner ? { banner: fontes.banner } : {}), ...(fontes.logo ? { assinatura: { logo: fontes.logo, selo: fontes.selo } } : {}),
      previa: "Escolha a unidade, escreva os preços e baixe o cardápio pronto em A4.",
      intro: `Agora você monta o ${b("cardápio de planos")} da sua unidade no Atlas. Ele fica em ${b("Marketing")}, na aba ${b("Artes e avisos")}: você escreve os preços e baixa o cardápio em A4.`,
      destaquesTitulo: "O que você preenche",
      destaques: [
        ["🏷️", `${b("WG EASY")}: o preço da sua unidade`],
        ["🏢", `${b("WG LOCAL")}: de R$ 129,90 a R$ 159,90`],
        ["🎟️", `${b("Diária")}: de R$ 30,00 a R$ 50,00`],
      ],
      secoes: [
        { titulo: "Como fazer", emoji: "🚀", paragrafos: [
          `Entre no Atlas, abra ${b("Marketing")} e clique em ${b("Artes e avisos")}. Escolha o modelo ${b("Cardápio de planos")} e a sua unidade, confira os valores que já vêm preenchidos, troque o que for diferente e use ${b("Baixar PDF")}.`,
        ] },
        { titulo: "Antes de imprimir", emoji: "📌", paragrafos: [
          `O ${b("WG REDE")} já vem com o preço padrão da rede, R$ 189,90, e o horário de funcionamento é fixo. As unidades PRO usam outra tabela e não entram neste modelo.`,
        ] },
      ],
      botao: { texto: "Abrir Artes e avisos", url: `${base}/#campanhas/artes` },
    }),
  };
}

/** Aviso da jornada de 8h nas escalas (Emenda Constitucional 141/2026), para todos os usuários do Atlas (07/12/2026). */
export function comunicadoJornada({ nome, data, url, fontes = {} } = {}) {
  const base = url ?? "https://atlas.worldgymacademia.com.br";
  return {
    assunto: "Escala de dezembro: gere de novo com a jornada de 8 horas",
    html: renderizarComunicado({
      nome, data, url: base,
      ...(fontes.banner ? { banner: fontes.banner } : {}), ...(fontes.logo ? { assinatura: { logo: fontes.logo, selo: fontes.selo } } : {}),
      previa: "A jornada passa a 8 horas por dia nas escalas de dezembro. Quem já gerou a escala de dezembro precisa gerar de novo.",
      intro: `Com o fim da escala 6x1, a ${b("Emenda Constitucional 141/2026")} limitou a jornada a ${b("8 horas por dia")}. O Gerador de escalas já segue a regra nova nas escalas de dezembro de 2026 em diante. Se você gerou a escala de dezembro antes desta mudança, ela ainda está com 8h24 por dia e precisa ser gerada de novo.`,
      destaquesTitulo: "Em resumo",
      destaques: [
        ["⏱️", `${b("8 horas por dia")} a partir das escalas de dezembro de 2026`],
        ["📅", `${b("42 horas por semana")} até novembro de 2027 e ${b("40 horas")} a partir de dezembro de 2027`],
        ["✂️", `Turnos de 8h24 do cadastro são ${b("encurtados sozinhos")}`],
        ["🔁", `Escala de dezembro já gerada: ${b("gerar de novo")}`],
      ],
      secoes: [
        { titulo: "O que diz a Emenda", emoji: "📜", paragrafos: [
          `A ${b("Emenda Constitucional nº 141, de 16 de outubro de 2026")} deu esta redação ao inciso XIII do art. 7º da Constituição:`,
          `<span style="font-style:italic;border-left:3px solid #d0d0d6;padding-left:12px">“XIII - duração do trabalho normal não superior a 8 (oito) horas diárias e 40 (quarenta) horas semanais, facultada a compensação de horários e a redução da jornada, mediante acordo ou convenção coletiva de trabalho;”</span>`,
          `E o art. 6º da Emenda faz a passagem para as 40 horas aos poucos:`,
          `<span style="font-style:italic;border-left:3px solid #d0d0d6;padding-left:12px">“Art. 6º A redução da duração do trabalho normal para 40 (quarenta) horas semanais será implementada de forma progressiva, observado o seguinte:<br>I - 2 (dois) meses após a publicação desta Emenda Constitucional, a duração do trabalho normal não excederá a 42 (quarenta e duas) horas semanais;<br>II - 1 (um) ano após o decurso do prazo de que trata o inciso I deste artigo, a duração do trabalho normal não excederá a 40 (quarenta) horas semanais.”</span>`,
          `O art. 2º garante que o salário não diminui:`,
          `<span style="font-style:italic;border-left:3px solid #d0d0d6;padding-left:12px">“Art. 2º A diminuição da duração do trabalho normal e o incremento do repouso semanal remunerado em cumprimento a esta Emenda Constitucional aplicam-se aos contratos de trabalho em vigor e serão implementados sem qualquer redução salarial nominal, proporcional ou de qualquer outra espécie.<br>Parágrafo único. A irredutibilidade salarial estabelecida no caput deste artigo aplica-se inclusive aos pisos salariais.”</span>`,
        ] },
        { titulo: "O que muda", emoji: "📋", paragrafos: [
          `Nos turnos de 8h24 que estão no cadastro da unidade, o gerador tira os 24 minutos sozinho: no fim do turno de abertura e no começo do turno de fechamento. Por exemplo, abertura das 05h às 14h e fechamento das 14h às 23h, com 1 hora de intervalo.`,
          `Nos turnos de sábado, domingo e feriado, o horário de abrir e fechar a unidade continua o mesmo; o intervalo fica um pouco maior. As escalas até novembro de 2026 continuam como estão, e os estagiários seguem a Lei do Estágio (até 6 horas por dia e 30 por semana).`,
        ] },
        { titulo: "Como gerar de novo", emoji: "🔁", paragrafos: [
          `1. Abra a escala de dezembro no ${b("Gerador de escalas")}.<br>2. Clique em ${b("Mais ações")} e depois em ${b("Regerar escala")}.<br>3. Deixe todos os departamentos marcados e clique em ${b("Regerar tudo")}.<br>4. Confira a escala e clique em ${b("Confirmar versão final")}.`,
          `${b("Atenção:")} os ajustes feitos à mão na escala de dezembro se perdem ao regerar e precisam ser refeitos. Os dias de dezembro que já passaram também podem mudar na escala nova; nesses dias, vale o que foi de fato trabalhado.`,
          `Quem ainda não gerou a escala de dezembro não precisa fazer nada diferente.`,
        ] },
      ],
      botao: { texto: "Abrir o Gerador de escalas", url: `${base}/#escalas` },
    }),
  };
}
