import { describe, expect, it } from "vitest";
import { type AnuncioConcorrente, anunciosEmDestaque, cartoesDaConcorrencia, filtrarAnuncios, linkDaPagina, linkDoAnuncio, menorPrecoDoAnuncio, ofertasDoTexto, ordenarCartoes, pracasPresentes, resumoDaConcorrencia } from "@/lib/concorrencia";

// Textos INVENTADOS no estilo dos anúncios reais; nomes de rede são públicos.
const an = (x: Partial<AnuncioConcorrente>): AnuncioConcorrente => ({
  id: null, paginaId: null, pagina: "P", rede: null, praca: "df", nacional: false, titulo: null, texto: "", desde: "2026-11-20", precos: [], inauguracao: false, versoes: 1, novo: false, ...x,
});
const XS = [
  an({ pagina: "Skyfit Academia - DF Avenida Sul", rede: "Skyfit", texto: "Pague 3 meses e treine 4.", desde: "2026-11-27", paginaId: "111111" }),
  an({ pagina: "Skyfit Academia - Unidade Goiânia T-63", rede: "Skyfit", praca: "goiania", texto: "1º mês por R$ 9,90", precos: ["R$ 9,90"], desde: "2026-11-13", novo: true, paginaId: "222222" }),
  an({ pagina: "Skyfit Academia - Unidade Goiânia T-63", rede: "Skyfit", praca: "goiania", texto: "Primeiro mês R$ 9,90 e 5 dias grátis", precos: ["R$ 9,90"], desde: "2026-11-10", paginaId: "222222" }),
  an({ pagina: "Panobianco Esmeralda", rede: "Panobianco", praca: "goiania", texto: "𝗘𝗦𝗧𝗔𝗠𝗢𝗦 𝗖𝗛𝗘𝗚𝗔𝗡𝗗𝗢!", inauguracao: true, desde: "2026-11-05" }),
  an({ pagina: "Panobianco Parque Amazônia", rede: "Panobianco", praca: "goiania", texto: "Plano anual: R$ 119,90 e 1 mês grátis. Cashback de R$ 2,00", precos: ["R$ 119,90", "R$ 2,00"], desde: "2026-11-16" }),
  an({ pagina: "Ironberg Brasília I", rede: "Ironberg", texto: "PRÉ-VENDA ABERTA: membro fundador e isenção total na matrícula", inauguracao: true, desde: "2026-11-26", id: "999999999" }),
  an({ pagina: "Bio Ritmo", rede: "Bio Ritmo", praca: "nacional", nacional: true, texto: "Experimente por 3 dias!", desde: "2026-11-27" }),
];

describe("concorrência: contas da tela", () => {
  it("tipos de oferta pelo texto, inclusive com letras estilizadas", () => {
    expect(ofertasDoTexto("1º mês por R$ 9,90")).toEqual(["primeiro-mes"]);
    expect(ofertasDoTexto("Pague 3 meses e treine 4")).toEqual(["mes-gratis"]);
    expect(ofertasDoTexto("Matrícula isenta + R$ 60 de cashback")).toEqual(["matricula"]);
    expect(ofertasDoTexto("Ganhe 5 dias grátis e aula experimental")).toEqual(["experimental"]);
    expect(ofertasDoTexto("𝗣𝗥𝗘́-𝗩𝗘𝗡𝗗𝗔 ABERTA")).toEqual(["pre-venda"]);
    expect(ofertasDoTexto("Treine com a gente")).toEqual([]);
  });
  it("menor preço ignora valores abaixo de R$ 5; links só com números", () => {
    expect(menorPrecoDoAnuncio({ precos: ["R$ 119,90", "R$ 2,00"] })).toBe(119.9);
    expect(menorPrecoDoAnuncio({ precos: ["R$ 1.200,00", "R$ 89,90"] })).toBe(89.9);
    expect(menorPrecoDoAnuncio({ precos: [] })).toBeNull();
    // cashback, desconto e bônus não são preço
    expect(menorPrecoDoAnuncio({ precos: ["R$ 60"], texto: "Matrícula isenta + R$ 60 de cashback" })).toBeNull();
    expect(menorPrecoDoAnuncio({ precos: [], texto: "Plano por R$ 89,90 e R$ 50 de desconto, R$ 100 OFF" })).toBe(89.9);
    expect(linkDoAnuncio("999999999")).toBe("https://www.facebook.com/ads/library/?id=999999999");
    expect(linkDoAnuncio("abc")).toBeNull();
    expect(linkDaPagina("222222")).toContain("view_all_page_id=222222");
    expect(linkDaPagina(undefined)).toBeNull();
  });
  it("cartão por rede, ordem e resumo do topo", () => {
    const cs = cartoesDaConcorrencia(XS);
    const sky = cs.find((c) => c.rede === "Skyfit")!;
    expect(sky).toMatchObject({ n: 3, novos: 1, menorPreco: 9.9, maisRecente: "2026-11-27", paginaId: "222222", inauguracoes: 0 });
    expect(sky.ofertas).toEqual({ "mes-gratis": 1, "primeiro-mes": 2, experimental: 1 });
    expect(sky.pracas.sort()).toEqual(["df", "goiania"]);
    expect(cs.find((c) => c.rede === "Panobianco")).toMatchObject({ menorPreco: 119.9, inauguracoes: 1 });
    expect(ordenarCartoes(cs, "anuncios").map((c) => c.rede)).toEqual(["Skyfit", "Panobianco", "Bio Ritmo", "Ironberg"]);
    expect(ordenarCartoes(cs, "preco")[0].rede).toBe("Skyfit");
    expect(ordenarCartoes(cs, "recentes")[0].maisRecente).toBe("2026-11-27");
    expect(resumoDaConcorrencia(XS)).toEqual({ anuncios: 7, paginas: 6, redes: 4, inauguracoes: 2, novos: 1, menorEntrada: 9.9, redesNoMenor: ["Skyfit"] });
  });
  it("filtro de praça e só novos; destaques com inauguração primeiro e uma por rede", () => {
    expect(pracasPresentes(XS)).toEqual(["df", "goiania"]);
    expect(filtrarAnuncios(XS, "df", false).map((a) => a.rede)).toEqual(["Skyfit", "Ironberg"]);
    expect(filtrarAnuncios(XS, null, true)).toHaveLength(1);
    const d = anunciosEmDestaque(XS, 3);
    expect(d.map((a) => a.pagina)).toEqual(["Ironberg Brasília I", "Panobianco Esmeralda", "Skyfit Academia - Unidade Goiânia T-63"]);
  });
});
