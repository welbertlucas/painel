import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error módulos JS do servidor
import { definirArmazem } from "../../../server/armazem.js";
import {
  _limparMemo, bluefitDaUnidade, aceita, buscasDoEndereco, cepDoMapa, evolvePlanosDoHtml, posicaoPeloEndereco, evolveUnidadesDoHtml, lerRede, nomeDoSite, nomePacto, planosDosCartoes, nomeUnidadePacto, pactoDaUnidade, pactoDoHtml, panobiancoDaUnidade, plano, precosPerto,
  pratiqueDoItem, reaisDeTexto, selfitDoItem, skyfitDaUnidade, smartfitDoItem, ufDe,
// @ts-expect-error módulos JS do servidor
} from "../../../server/precosRedes.js";
import { secaoDePrecos } from "@/components/estudos/pdfPonto";
import { leituraPrecos, menorMensal, resumoPrecos, textoDoPlano, unidadesNaArea, type RespostaPrecos, type UnidadeRede } from "@/lib/precosRedes";

// Unidades, endereços e preços INVENTADOS, no formato que cada site devolve. Nenhuma posição real de estudo.
const memoria = () => {
  const m = new Map<string, unknown>();
  return { m, async ler(c: string) { return m.has(c) ? structuredClone(m.get(c)) : null; }, async gravar(c: string, d: unknown) { m.set(c, structuredClone(d)); },
    async listar(p: string) { return [...m.keys()].filter((k) => k.startsWith(p)); }, async apagar(c: string) { m.delete(c); } };
};

describe("Preço das concorrentes: leitura de cada rede", () => {
  it("plano: fica com a mensalidade cheia e a promoção de entrada; descarta diária, plano em dobro e valor fora da faixa", () => {
    expect(plano("Fit", 129.9, 99.9, "por 12 meses")).toEqual({ nome: "Fit", mensal: 129.9, promo: 99.9, promoTexto: "por 12 meses", fidelidade: null });
    expect(plano("Fit", 129.9, null, "x")).toMatchObject({ promo: null, promoTexto: null }); // sem promoção, nada de "R$ 0"
    expect(plano("Fit", 129.9, 129.9, "x")!.promo).toBeNull();
    expect(plano("Gold", 169.9, 0, "Pague em 2027")!.promo).toBe(0); // grátis é promoção
    expect(plano("Diária", 40)).toBeNull();
    expect(plano("Em Dobro", 199.9)).toBeNull();
    expect(plano("Teste", 1)).toBeNull();
    expect(reaisDeTexto("1.299,90")).toBe(1299.9);
    expect(reaisDeTexto("129.9")).toBe(129.9);
    expect(ufDe("Distrito Federal")).toBe("DF");
    expect(ufDe("SP")).toBe("SP");
  });

  it("Smart Fit: preço cheio no original_price, promoção no value com os meses", () => {
    const u = smartfitDoItem({ name: "Vila Exemplo", permalink: "vila-exemplo", is_digital: false, opened: true,
      address: { third_line: "Cidade Inventada - XX", position: { latitude: "-10.5", longitude: "-40.25" } },
      prices: { fit: { value: 109.9, original_price_no_format: 109.9, installments: 0 }, black: { value: 129.9, original_price_no_format: 169.9, installments: 12 } } });
    expect(u).toMatchObject({ id: "vila-exemplo", nome: "Vila Exemplo", cidade: "Cidade Inventada", uf: "XX", c: [-10.5, -40.25] });
    expect(u.planos).toEqual([
      { nome: "Fit", mensal: 109.9, promo: null, promoTexto: null, fidelidade: null },
      { nome: "Black", mensal: 169.9, promo: 129.9, promoTexto: "por 12 meses", fidelidade: null },
    ]);
    expect(smartfitDoItem({ is_digital: true })).toBeNull();
    expect(smartfitDoItem({ name: "Sem posição", prices: { fit: { value: 99.9 } }, address: {} })).toBeNull();
  });

  it("Bluefit: 'de 149.90 por' é o cheio; totalValue é o de hoje; pré-venda sai do nome", () => {
    const u = bluefitDaUnidade({ slug: "centro-x", nome: "Centro X - Pré-venda", endereco: { cidade: { nome: "Cidade Y", estado: { nome: "YY" } }, lat_long: { data: { lat: -12, lng: -45 } } },
      planos: [{ name: "PLANO BLUE", totalValue: 49.9, promotionalValueCompleteDescription: "de 149.90 por", textMonthDescription: "No primeiro mês" }, { name: "PLANO PREMIUM", totalValue: 194.9 }] });
    expect(u).toMatchObject({ nome: "Centro X", prevenda: true, c: [-12, -45], uf: "YY" });
    expect(u.planos.map((p: { nome: string; mensal: number; promo: number | null }) => [p.nome, p.mensal, p.promo])).toEqual([["Plano Blue", 149.9, 49.9], ["Plano Premium", 194.9, null]]);
  });

  it("Selfit: o cheio é o último mês com valor; os primeiros meses mais baratos são a promoção", () => {
    const meses = (a: number, b: number, n: number) => Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`month_${String(i + 1).padStart(2, "0")}_value`, i < n ? a : b]));
    const u = selfitDoItem({ id: 1, name: "BAIRRO Z", city: "CIDADE Z", uf: "zz", latitude: -8, longitude: -35, plans: [
      { name: "plus", active: true, ...meses(99.9, 129.9, 2) }, { name: "light", active: true, month_01_value: 119.9, month_02_value: 119.9 }, { name: "day_use", active: true, month_01_value: 39.9 }] });
    expect(u).toMatchObject({ nome: "Bairro Z", cidade: "Cidade Z", uf: "ZZ" });
    expect(u.planos).toEqual([
      { nome: "Plus", mensal: 129.9, promo: 99.9, promoTexto: "nos 2 primeiros meses", fidelidade: null },
      { nome: "Light", mensal: 119.9, promo: null, promoTexto: null, fidelidade: null },
    ]);
  });

  it("Skyfit: anual vira por mês; avulso fica de fora", () => {
    const u = skyfitDaUnidade({ branchId: "9", tradeName: "SKYFIT ACADEMIA - JARDIM W", city: "W", state: "WW", latitude: -20, longitude: -47 }, [
      { siteDisplayName: "Plano Anual", value: 1318.8, months: 12, membershipType: "Common contract", valuePromotionalPeriod: 0 },
      { siteDisplayName: "Plano Recorrente", value: 149.9, months: 1, membershipType: "Monthly recurrence", valuePromotionalPeriod: 0 },
      { siteDisplayName: "Diária", value: 30, months: 1, isAvulsa: true }]);
    expect(u.nome).toBe("Jardim W");
    expect(skyfitDaUnidade({ id: "abc-1", branchId: "9", tradeName: "X", latitude: -20, longitude: -47 }, [{ siteDisplayName: "Plano", value: 99.9, months: 1, membershipType: "Monthly recurrence" }]).url)
      .toBe("https://www.skyfitacademia.com/matricula?unidade=abc-1");
    expect(u.planos.map((p: { mensal: number; fidelidade: number | null }) => [p.mensal, p.fidelidade])).toEqual([[109.9, 12], [149.9, null]]);
  });

  it("Panobianco e Pratique: promoção grátis por meses; preço único 'a partir de'", () => {
    const pb = panobiancoDaUnidade({ evo_id: 7, internal_name: "PARQUE K", city: "K", state: "KK", lat: -16, lng: -49, is_presale: false },
      { planos: [{ nome: "Orange Anual Recorrente", valor: 119.9, promo_valor: 0, promo_meses: 1 }, { nome: "Platinum Mensal Recorrente", valor: 139.9, promo_valor: null, promo_meses: 0 }] });
    expect(pb.planos.map((p: { promo: number | null; promoTexto: string | null }) => [p.promo, p.promoTexto])).toEqual([[0, "1 mês grátis"], [null, null]]);
    expect(panobiancoDaUnidade({ evo_id: 7, slug: "parque-k", lat: -16, lng: -49 }, { planos: [{ nome: "P", valor: 99.9 }] }).url).toBe("https://www.panobiancoacademia.com.br/academias/parque-k");
    const pr = pratiqueDoItem({ slug: "q", nome: "UNIDADE Q", end: "Rua Inventada, 1 - Bairro, Cidade Q - QQ, Brasil", busca: "brasil", lat: -19, lng: -44, preco: "149,90", preco_de: "", categoria: "SLIM", pre_venda: 0, em_breve: 0 });
    expect(pr).toMatchObject({ cidade: "Cidade Q", uf: "QQ", planos: [{ nome: "A partir de (Slim)", mensal: 149.9, promo: null }] });
    expect(pratiqueDoItem({ slug: "ar", nome: "FORA", end: "Calle 1, Buenos Aires", busca: "argentina", lat: -34, lng: -58, preco: "9.000" })).toBeNull();
  });

  it("Evolve: lê cartões (posição em atributos quaisquer) e planos escritos na página", () => {
    const lista = evolveUnidadesDoHtml('<a abc="-15.1234567" xyz="-47.7654321" href="./unidades/evolve-teste">x</a><a href="./unidades/sem-posicao">y</a>');
    expect(lista).toEqual([{ slug: "evolve-teste", c: [-15.123457, -47.765432] }]);
    const html = "<div>Nossos planos</div><p>Plano</p><p>FIT</p><p>R$ </p><p>159,90</p><p>99% OFF</p><p>R$</p><p>1</p><p>,</p><p>99</p><p>No 1º mês, depois R$ 159,90/mês</p><p>12 meses de fidelidade</p>"
      + "<p>Plano</p><p>FLEX PLUS</p><p>R$</p><p>199</p><p>,</p><p>90</p><p>Por mês</p><p>Adesão: R$ 19,90</p>";
    expect(evolvePlanosDoHtml(html)).toEqual([
      { nome: "Fit", mensal: 159.9, promo: 1.99, promoTexto: "no 1º mês", fidelidade: 12 },
      { nome: "Flex Plus", mensal: 199.9, promo: null, promoTexto: null, fidelidade: null },
    ]);
  });

  it("Pacto (Corpo e Saúde, Engenharia do Corpo): só os planos que o site mostra; convênio fica de fora", () => {
    const p = pactoDoHtml('<a href="https://vendas.exemplo/checkout?un=3&amp;k=0123456789abcdef0123&amp;pl=10">a</a><a href="checkout?un=3&k=0123456789abcdef0123&pl=11">b</a>');
    expect(p).toEqual({ un: "3", k: "0123456789abcdef0123", planos: [10, 11] });
    const u = pactoDaUnidade({ codigo: 3, nome: "EC - CIDADE M, MM", cidade: "CIDADE M", estado: "MM", latitude: "-23.9", longitude: "-46.3" },
      [{ codigo: 10, nome: "START - RECORRENTE - ENG26", mensalidade: 129.9, primeiraParcela: 129.9, fidelidade: 12 },
        { codigo: 11, nome: "UNIDADE | RECORRENTE RED NOVEMBER", mensalidade: 120, primeiraParcela: 54, fidelidade: 12 },
        { codigo: 99, nome: "CONVENIO EMPRESA", mensalidade: 89, primeiraParcela: 89, fidelidade: 12 }], p!.planos, "cidade-m", "https://exemplo/u");
    expect(u).toMatchObject({ nome: "Cidade M", uf: "MM", c: [-23.9, -46.3] });
    expect(u.planos.map((x: { nome: string; mensal: number; promo: number | null }) => [x.nome, x.mensal, x.promo])).toEqual([["Start", 129.9, null], ["Recorrente Red November", 120, 54]]);
    expect(u.aprox).toBeUndefined();
    // sem latitude no Pacto: vale a posição achada pelo endereço, marcada como aproximada; sem nenhuma das duas, a unidade fica de fora
    const semPos = { codigo: 4, nome: "CORPO E SAUDE | BAIRRO Z", cidade: "CIDADE Z", estado: "ZZ", latitude: "", longitude: "" };
    const planos = [{ codigo: 10, nome: "MENSAL", mensalidade: 130, primeiraParcela: 130, fidelidade: null }];
    expect(pactoDaUnidade(semPos, planos, [10], "z", null, [-21.5, -45.5])).toMatchObject({ c: [-21.5, -45.5], aprox: true });
    expect(pactoDaUnidade(semPos, planos, [10], "z", null)).toBeNull();
    expect(pactoDaUnidade(semPos, planos, [10], "z", null, [-21.5, -45.5], "Bairro Certo &#8211; ZZ").nome).toBe("Bairro Certo"); // o nome do site vale mais
    // plano do site que o Pacto não devolve: vem do cartão da página
    const pagina = '<h2>Conheça os planos</h2><div><h3>Plano Base</h3><p>Fidelidade de 12 meses</p><p>de R$120</p><p>Por: R$ 54</p><p>No 1º mês</p><a href="https://v.exemplo/checkout?un=4&amp;k=0123456789abcdef0123&amp;pl=81">ok</a></div>'
      + '<div><h3>Plano Livre</h3><p>Por: R$ 130</p><p>Por mês</p><a href="https://v.exemplo/checkout?un=4&k=0123456789abcdef0123&pl=74">ok</a></div>';
    const cartoes = planosDosCartoes(pagina);
    expect(cartoes.get(81)).toEqual({ nome: "Plano Base", mensal: 120, promo: 54, promoTexto: "no 1º mês", fidelidade: 12 });
    expect(cartoes.get(74)).toEqual({ nome: "Plano Livre", mensal: 130, promo: null, promoTexto: null, fidelidade: null });
    const comCartao = pactoDaUnidade({ ...semPos, latitude: "-21", longitude: "-45" }, planos, [10, 81], "z", null, null, null, cartoes);
    expect(comCartao.planos.map((x: { nome: string; mensal: number; promo: number | null }) => [x.nome, x.mensal, x.promo])).toEqual([["Mensal", 130, null], ["Plano Base", 120, 54]]);
    expect(nomeDoSite("Cidade Q, QQ")).toBe("Cidade Q");
    expect(nomeDoSite("CENTRO VELHO")).toBe("Centro Velho");
    expect(nomeDoSite("")).toBe("");
    expect(nomePacto("BAIRRO | MAIS SAUDE GOLD.")).toBe("Mais Saude Gold");
    expect(nomePacto("MENSAL RECORRENTE UNIDADE 130")).toBe("Mensal Recorrente Unidade");
    expect(nomePacto("MENSAL FITNESS GOLD 2026.")).toBe("Mensal Fitness Gold");
    expect(nomeUnidadePacto("CORPO E SAUDE | BAIRRO N 1")).toBe("Bairro N 1");
  });
});

describe("Preço das concorrentes: posição pelo endereço", () => {
  it("CEP só do mapa da página (não dos endereços das outras unidades) e buscas da mais precisa para a menos", () => {
    const h = '<p>Outra unidade, CEP 11.111-111</p><iframe src="https://maps.google.com/maps?q=Rua%20Inventada%2C%2010%20-%20Centro%2C%20Cidade%20Z%20-%20ZZ%2C%2099.888-777&amp;t=m"></iframe>';
    expect(cepDoMapa(h)).toBe("99888-777");
    expect(cepDoMapa("<p>CEP 11111-111</p>")).toBeNull();
    const viaCep = { logradouro: "Rua Inventada", bairro: "Bairro Novo (Setor Z)", localidade: "Cidade Z", uf: "ZZ" };
    const bs = buscasDoEndereco({ rua: "AVENIDA OUTRA, S/N", cidade: "CIDADE Z", uf: "ZZ", cep: "99888-777", viaCep });
    expect(bs.map((b: { params: unknown }) => b.params)).toEqual([
      { postalcode: "99888-777" },
      { street: "Rua Inventada", city: "Cidade Z", state: "ZZ" },
      { street: "AVENIDA OUTRA", city: "Cidade Z", state: "ZZ" },
      { q: "Bairro Novo, Cidade Z - ZZ" },
    ]);
    const [cep, rua, , bairro] = bs;
    // CEP: o mesmo CEP (o Nominatim não diz a cidade nesse caso)
    expect(aceita({ address: { postcode: "99888-777", state: "ZZ" } }, cep)).toBe(true);
    expect(aceita({ address: { postcode: "99888-000", state: "ZZ" } }, cep)).toBe(false);
    // rua: só na cidade pedida
    expect(aceita({ address: { road: "Rua Inventada", city: "Cidade Ž", state: "ZZ" } }, rua)).toBe(true);
    expect(aceita({ address: { road: "Rua Inventada", city: "Outra", state: "ZZ" } }, rua)).toBe(false);
    // bairro: um bairro com esse nome, não um lugar que só começa igual
    expect(aceita({ address: { suburb: "Bairro Novo", city: "Cidade Z", state: "ZZ" } }, bairro)).toBe(true);
    expect(aceita({ address: { industrial: "Bairro Novo Industrial", city: "Cidade Z", state: "ZZ" } }, bairro)).toBe(false);
  });

  it("fica com a primeira busca que cai na cidade certa; fora dela, tenta a próxima", async () => {
    const pedidos: string[] = [];
    const fetcher = async (url: string) => {
      pedidos.push(url);
      const corpo = url.includes("viacep") ? { logradouro: "Rua Inventada", bairro: "Bairro Novo", localidade: "Cidade Z", uf: "ZZ" }
        : url.includes("postalcode") ? [{ lat: "-30.1", lon: "-50.1", address: { postcode: "11111-111", state: "ZZ" } }]
        : [{ lat: "-30.2", lon: "-50.2", address: { town: "Outra Cidade", state: "ZZ" } }, { lat: "-21.5", lon: "-45.5", address: { town: "Cidade Z", state: "ZZ" } }];
      return { ok: true, status: 200, json: async () => corpo } as Response;
    };
    expect(await posicaoPeloEndereco({ rua: "Rua Inventada", cidade: "CIDADE Z", uf: "ZZ", cep: "99888777" }, { fetcher })).toEqual([-21.5, -45.5]);
    expect(pedidos.filter((u) => u.includes("nominatim"))).toHaveLength(2);
  }, 15_000);
});

describe("Preço das concorrentes: guardar e entregar", () => {
  let mem: ReturnType<typeof memoria>;
  beforeEach(() => { mem = memoria(); definirArmazem(mem); _limparMemo(); });
  afterEach(() => { definirArmazem(null); _limparMemo(); });

  const pagina = (n: number) => ({ locations_count: n, next_page: null, locations: Array.from({ length: n }, (_, i) => ({
    name: `U${i}`, permalink: `u${i}`, address: { third_line: "C - CC", position: { latitude: String(-10 - i * 0.01), longitude: "-40" } }, prices: { fit: { value: 99.9, original_price_no_format: 99.9 } } })) });
  const site = (n: number) => (async () => ({ ok: true, status: 200, json: async () => pagina(n) })) as unknown as typeof fetch;

  it("grava a leitura; uma leitura com menos da metade das unidades não apaga a anterior", async () => {
    expect(await lerRede("smartfit", { fetcher: site(10), agora: Date.parse("2026-12-02T09:00:00Z") })).toMatchObject({ ok: true, n: 10 });
    const r = await lerRede("smartfit", { fetcher: site(3), agora: Date.parse("2026-12-09T09:00:00Z") });
    expect(r).toMatchObject({ ok: false, n: 3, anterior: 10 });
    expect(r.erro).toMatch(/leitura anterior mantida/);
    expect((mem.m.get("estudos/precos-redes/smartfit.json") as { unidades: unknown[]; em: string }).unidades).toHaveLength(10);
  });

  it("entrega só as unidades no raio, das mais perto para as mais longe, e diz quando cada rede foi lida", async () => {
    await lerRede("smartfit", { fetcher: site(10), agora: Date.parse("2026-12-02T09:00:00Z") });
    const r = await precosPerto({ c: [-10, -40], raioKm: 3 });
    expect(r.unidades.map((u: { id: string }) => u.id)).toEqual(["u0", "u1", "u2"]);
    expect(r.unidades[1]).toMatchObject({ rede: "Smart Fit", km: 1.1 });
    expect(r.redes.find((x: { id: string }) => x.id === "smartfit")).toMatchObject({ em: "2026-12-02T09:00:00.000Z", total: 10 });
    expect(r.redes.find((x: { id: string }) => x.id === "bluefit")).toMatchObject({ em: null, total: 0 });
    expect(await precosPerto({ c: ["x", 1] })).toEqual({ redes: [], unidades: [] });
  });
});

describe("Preço das concorrentes: leitura para a tela e o PDF", () => {
  const un = (id: string, rede: string, km: number, planos: [number, number | null][], extra: Partial<UnidadeRede> = {}): UnidadeRede => ({
    id, rede, nome: `Unidade ${id}`, cidade: null, uf: null, c: [-10 - km / 100, -40], km, planos: planos.map(([m, p], i) => ({ nome: `P${i}`, mensal: m, promo: p, promoTexto: p != null ? "no 1º mês" : null, fidelidade: null })), ...extra });
  const res = (us: UnidadeRede[]): RespostaPrecos => ({ redes: [{ id: "a", rede: "Rede A", site: "a.exemplo", em: "2026-12-02T09:00:00Z", total: 9 }, { id: "b", rede: "Rede B", site: "b.exemplo", em: null, total: 0 }], unidades: us });

  it("resume a faixa do plano mais barato e onde o ticket da World Gym fica nela", () => {
    const us = [un("1", "Rede A", 1, [[99.9, null], [149.9, null]]), un("2", "Rede A", 2, [[129.9, 49.9]]), un("3", "Rede B", 3, [[159.9, null]], { prevenda: true })];
    expect(menorMensal(us[0])).toBe(99.9);
    expect(resumoPrecos(us, 139.9)).toMatchObject({ unidades: 3, menor: 99.9, maior: 159.9, mediana: 129.9, abaixo: 2, acima: 1, comPromo: 1, prevenda: 1 });
    const t = leituraPrecos(us, res(us), 139.9, "a até 10 min de carro do ponto");
    expect(t).toContain("3 unidades de 2 redes (Rede A, Rede B) ficam a até 10 min de carro do ponto");
    expect(t).toContain("de R$ 99,90 a R$ 159,90");
    expect(t).toContain("O ticket sugerido para a World Gym, R$ 139,90, fica acima do plano mais barato de 2 unidades e abaixo do de 1 unidade.");
    expect(leituraPrecos(us, res(us), 159.9, "x")).toContain("fica acima do plano mais barato de 2 unidades e igual ao de 1 unidade.");
    expect(textoDoPlano({ nome: "Gold", mensal: 169.9, promo: 0, promoTexto: "Pague em 2027", fidelidade: null })).toBe("R$ 169,90 (grátis: pague em 2027)");
    expect(textoDoPlano({ nome: "Orange", mensal: 119.9, promo: 0, promoTexto: "1 mês grátis", fidelidade: null })).toBe("R$ 119,90 (1 mês grátis)"); // sem "grátis: 1 mês grátis"
    expect(t).not.toContain("metade");
    expect(t).not.toContain("valor do meio"); // só com 4 unidades ou mais
    const quatro = [...us, un("4", "Rede B", 4, [[189.9, null]])];
    expect(leituraPrecos(quatro, res(quatro), 139.9, "x")).toContain("de R$ 99,90 a R$ 189,90 (valor do meio: R$ 144,90)");
    expect(t).toContain("Uma está com promoção de entrada");
    expect(t).toContain("Uma está em pré-venda");
    expect(textoDoPlano(us[1].planos[0])).toBe("R$ 129,90 (R$ 49,90 no 1º mês)");
  });

  it("página do PDF: tabela com o plano mais barato e os planos; sem nenhuma rede lida, a página não entra", () => {
    const us = [un("1", "Rede A", 1.2, [[149.9, null], [99.9, 49.9]], { prevenda: true })];
    const sec = secaoDePrecos({ resposta: res(us), itens: us }, 139.9, 10)!;
    expect(sec.titulo).toBe("Preço das Concorrentes");
    expect(sec.tabela!.linhas[0]).toEqual(["Rede A", "Unidade 1 (pré-venda)", "1,2", "R$ 99,90", "R$ 149,90", "R$ 49,90 no 1º mês"]);
    expect(sec.paragrafo).not.toMatch(/aproximada/);
    const aprox = [{ ...us[0], aprox: true }];
    const sec2 = secaoDePrecos({ resposta: res(aprox), itens: aprox }, 139.9, 10)!;
    expect(sec2.tabela!.linhas[0][2]).toBe("~1,2");
    expect(sec2.paragrafo).toMatch(/~ = distância aproximada/);
    expect(sec.paragrafo).toMatch(/Fonte: sites das próprias redes \(a\.exemplo\), lidos em 02\/12\/2026/);
    expect(sec.paragrafo).toMatch(/Sem leitura: Rede B/);
    expect(secaoDePrecos({ resposta: { redes: [{ id: "a", rede: "A", site: "a", em: null, total: 0 }], unidades: [] }, itens: [] }, 139.9, 10)).toBeNull();
  });

  it("sem leitura, sem unidade na área e filtro pela área", () => {
    expect(leituraPrecos([], { redes: [{ id: "a", rede: "A", site: "a", em: null, total: 0 }], unidades: [] }, null, "x")).toMatch(/ainda não foram lidos/);
    expect(leituraPrecos([], res([]), null, "a até 10 min de carro do ponto")).toBe("Nenhuma unidade da Rede A fica a até 10 min de carro do ponto.");
    const us = [un("1", "Rede A", 1, [[99.9, null]]), un("2", "Rede A", 5, [[99.9, null]])];
    expect(unidadesNaArea(res(us), (lat) => lat > -10.03).map((u) => u.id)).toEqual(["1"]);
  });
});
