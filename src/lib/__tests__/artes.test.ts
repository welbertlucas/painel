import { nomeEmPdf, paginaDoPdf } from "../artes";
import { describe, expect, it } from "vitest";
import { DIAS_SEMANA, GRADE_VAZIA, MODELOS, PRECO_REDE, diasDaGrade, lerGrade, lerPreco } from "../artesModelos";
import { AVISO_VAZIO, ajustarTexto, faltaPreencher, motivoDoAviso, nomeDoArquivo, quebrarLinhas, quebrarTrechos, textosDoAviso } from "../artes";

// Medida de mentira: cada letra ocupa metade do tamanho da fonte.
const medirCom = (tamanho: number) => (t: string) => t.length * tamanho * 0.5;

describe("artes: texto que cabe", () => {
  it("quebra por palavras e respeita a largura", () => {
    const l = quebrarLinhas((t) => t.length * 10, "aaa bbb ccc ddd", 70);
    expect(l).toEqual(["aaa bbb", "ccc ddd"]);
  });
  it("corta palavra maior que a linha em vez de estourar", () => {
    const l = quebrarLinhas((t) => t.length * 10, "abcdefghijklmnop", 50);
    expect(l.every((x) => x.length * 10 <= 50)).toBe(true);
    expect(l.join("")).toBe("abcdefghijklmnop");
  });
  it("diminui a letra até caber e, no mínimo, corta com reticências", () => {
    const a = ajustarTexto(medirCom, "UNIDADE FECHADA", 400, 1, 100, 20);
    expect(a.linhas).toHaveLength(1);
    expect(a.tamanho).toBeLessThan(100);
    const b = ajustarTexto(medirCom, "x".repeat(300) + " fim", 200, 2, 40, 30);
    expect(b.linhas).toHaveLength(2);
    expect(b.linhas[1].endsWith("…")).toBe(true);
    expect(b.linhas.every((x) => medirCom(30)(x) <= 200)).toBe(true);
  });
});

describe("artes: campos do aviso", () => {
  const base = { unidade: "Gama", ...AVISO_VAZIO };
  it("pede o que falta", () => {
    expect(faltaPreencher(base)).toBeNull();
    expect(faltaPreencher({ ...base, unidade: "" })).toMatch(/unidade/);
    expect(faltaPreencher({ ...base, motivo: "Outro motivo", motivoOutro: " " })).toMatch(/motivo/);
  });
  it("usa o motivo escrito só quando é 'Outro motivo'", () => {
    expect(motivoDoAviso({ motivo: "Manutenção", motivoOutro: "x" })).toBe("Manutenção");
    expect(motivoDoAviso({ motivo: "Outro motivo", motivoOutro: " Reforma  do  piso " })).toBe("Reforma do piso");
  });
  it("monta o comunicado com destaque na unidade e na situação", () => {
    const t = textosDoAviso({ ...base, unidade: "Asa Norte", local: "na quadra 511 Norte" });
    expect(t.comunicado.map((x) => x.t).join("")).toBe("Informamos que devido a falta de energia elétrica na quadra 511 Norte, a unidade Asa Norte permanece fechada sem previsão de retorno.");
    expect(t.comunicado.filter((x) => x.forte).map((x) => x.t)).toEqual(["Asa Norte", "permanece fechada sem previsão de retorno."]);
    expect(t.convite).toMatch(/demais unidades/);
    expect(textosDoAviso({ ...base, convidarOutras: false }).convite).toBeNull();
    expect(textosDoAviso({ ...base, situacao: "ficará fechada", previsao: "amanhã, às 6h" }).comunicado.at(-1)?.t).toBe("ficará fechada com previsão de retorno amanhã, às 6h.");
  });
  it("quebra trechos em linhas sem passar da largura e mantém o negrito de cada palavra", () => {
    const linhas = quebrarTrechos((p) => p.length * 10, () => 10, [{ t: "aa bb " }, { t: "cc dd", forte: true }], 55);
    expect(linhas.map((l) => l.map((w) => w.t).join(" "))).toEqual(["aa bb", "cc dd"]);
    expect(linhas[0][1].forte).toBe(false);
    expect(linhas[1][0].forte).toBe(true);
  });
  it("não separa a pontuação do trecho em negrito que vem antes", () => {
    const linhas = quebrarTrechos((p) => p.length * 10, () => 10, [{ t: "No dia " }, { t: "13/12 (domingo)", forte: true }, { t: ", não abrimos" }], 10_000);
    expect(linhas).toHaveLength(1);
    expect(linhas[0].find((w) => w.t === ",")?.colar).toBe(true); // vírgula grudada em "(domingo)"
    expect(linhas[0].find((w) => w.t === "não")?.colar).toBe(false);
  });
  it("nome do arquivo sem acento nem espaço", () => {
    expect(nomeDoArquivo({ unidade: "São Sebastião" })).toBe("aviso-unidade-fechada-sao-sebastiao-story.png");
  });
});

describe("artes: grade de aulas e vaga", () => {
  const grade = MODELOS.find((m) => m.id === "grade")!;
  const vaga = MODELOS.find((m) => m.id === "vaga")!;
  it("lê a grade com segurança: lixo vira vazio e textos são cortados", () => {
    expect(lerGrade("isto não é json").every((l) => !l.hora && l.aulas.every((a) => !a))).toBe(true);
    expect(lerGrade(null)).toHaveLength(8);
    const l = lerGrade(JSON.stringify([{ hora: "  07h  ", aulas: ["  Fit   Dance ", "x".repeat(80)] }]));
    expect(l[0].hora).toBe("07h");
    expect(l[0].aulas[0]).toBe("Fit Dance");
    expect(l[0].aulas[1]).toHaveLength(28);
    expect(l[0].aulas).toHaveLength(DIAS_SEMANA.length);
  });
  it("sábado e domingo só entram quando marcados", () => {
    expect(diasDaGrade({}).map(String)).toEqual(["Segunda", "Terça", "Quarta", "Quinta", "Sexta"]);
    expect(diasDaGrade({ sabado: true }).at(-1)).toBe("Sábado");
    expect(diasDaGrade({ sabado: true, domingo: true })).toHaveLength(7);
  });
  it("a grade pede unidade e ao menos um horário; sai em A4 horizontal", () => {
    const base = { ...grade.inicial, unidade: "Gama" };
    expect(grade.falta({ ...base, unidade: "" })).toMatch(/unidade/);
    expect(grade.falta(base)).toMatch(/horário/);
    expect(grade.falta({ ...base, grade: JSON.stringify([{ hora: "", aulas: [], profs: ["Ana"] }]) })).toBeNull();
    expect(grade.falta({ ...base, grade: JSON.stringify([{ hora: "07h", aulas: ["Pilates"] }]) })).toBeNull();
    expect(GRADE_VAZIA).toContain("aulas");
    expect(grade.formatos?.map((f) => f.id)).toEqual(["a4"]);
    expect(grade.arquivo({ ...base }, "a4")).toBe("grade-de-aulas-gama-a4.png");
  });
  it("o local fixo da vaga só aparece para quem vê a rede toda", () => {
    expect(vaga.falta({ ...vaga.inicial, cargo: "Professor", contato: "rh@exemplo.com.br" })).toMatch(/unidade/);
    expect(vaga.falta({ ...vaga.inicial, outroLocal: "Escritório", cargo: "Social Media", contato: "x" })).toBeNull();
    expect(vaga.arquivo({ ...vaga.inicial, outroLocal: "Escritório" })).toBe("vaga-escritorio-story.png");
  });
  it("o Escritório da vaga fica na lista de unidade (sem campo Local à parte); a tela só o mostra para dono e Master", () => {
    expect(vaga.campos.find((c) => c.id === "outroLocal")).toBeUndefined();
    expect(vaga.campos.find((c) => c.tipo === "unidade")?.outros).toEqual({ id: "outroLocal", opcoes: ["Escritório"] });
  });
  it("o aviso em cartão pede unidade e texto e sai em A4 ou Story", () => {
    const aviso = MODELOS.find((m) => m.id === "aviso")!;
    expect(aviso.falta({ ...aviso.inicial, texto: "x" })).toMatch(/unidade/);
    expect(aviso.falta({ ...aviso.inicial, unidade: "Gama" })).toMatch(/texto/);
    expect(aviso.falta({ ...aviso.inicial, unidade: "Gama", texto: "Obras" })).toBeNull();
    expect(aviso.formatos?.map((f) => f.id)).toEqual(["a4", "story"]);
    expect(aviso.arquivo({ unidade: "São Sebastião" }, "a4")).toBe("aviso-sao-sebastiao-a4.png");
  });
  it("o horário especial pede unidade e horário; a ocasião é opcional", () => {
    const m = MODELOS.find((x) => x.id === "horarioEspecial")!;
    expect(m.falta({ ...m.inicial, horario: "08h às 13h" })).toMatch(/unidade/);
    expect(m.falta({ ...m.inicial, unidade: "Gama" })).toMatch(/horário/);
    expect(m.falta({ ...m.inicial, unidade: "Gama", horario: "08h às 13h" })).toBeNull();
    expect(m.arquivo({ unidade: "Gama" }, "story")).toBe("horario-especial-gama-story.png");
    expect(m.formatos?.map((f) => f.id)).toEqual(["a4", "story"]);
  });
  it("a grade aceita mais horários (até 14) e guarda o professor de cada aula", () => {
    const muitas = JSON.stringify(Array.from({ length: 30 }, (_, i) => ({ hora: `${i}h`, aulas: ["Spinning"], profs: ["  Carlos   Silva  "] })));
    const l = lerGrade(muitas);
    expect(l).toHaveLength(14);
    expect(l[0].profs[0]).toBe("Carlos Silva");
    expect(lerGrade(JSON.stringify(Array.from({ length: 10 }, () => ({ hora: "7h" }))))).toHaveLength(10);
  });
});

describe("artes: cardápio de planos", () => {
  const m = MODELOS.find((x) => x.id === "cardapio")!;
  const base = { ...m.inicial, unidade: "São Sebastião" };
  it("lê o preço com ou sem R$, vírgula ou ponto; o resto não vale", () => {
    expect([lerPreco("R$ 129,90"), lerPreco("129.90"), lerPreco("30")]).toEqual([129.9, 129.9, 30]);
    expect([lerPreco(""), lerPreco("abc"), lerPreco("1,9")]).toEqual([null, null, null]);
  });
  it("só o WG REDE não é campo", () => {
    expect(PRECO_REDE).toBe("189,90");
    expect(m.campos.map((c) => c.id)).toEqual(["unidade", "easy", "local", "diaria", "horaSemana", "horaSabado", "horaDomingo"]);
  });
  it("aceita as pontas das faixas e barra o que passa delas", () => {
    expect(m.falta(m.inicial)).toMatch(/unidade/);
    for (const local of ["129,90", "159,90"]) expect(m.falta({ ...base, local })).toBeNull();
    for (const local of ["129", "169,90", ""]) expect(m.falta({ ...base, local })).toMatch(/WG LOCAL/);
    for (const diaria of ["30", "50,00"]) expect(m.falta({ ...base, diaria })).toBeNull();
    for (const diaria of ["29,90", "60"]) expect(m.falta({ ...base, diaria })).toMatch(/diária/);
    for (const unidade of ["Águas Claras Pro", "Goiânia Pro-GO", "Salvador Pro-BA"]) expect(m.falta({ ...base, unidade })).toMatch(/PRO/);
    expect(m.falta({ ...base, easy: "" })).toMatch(/WG EASY/);
    expect(m.falta({ ...base, horaDomingo: "" })).toMatch(/horários/);
    expect(m.arquivo(base, "a4")).toBe("cardapio-de-planos-sao-sebastiao-a4.png");
  });
});

describe("artes: PDF", () => {
  it("toda arte A4 sai em folha A4 e o Story mantém a proporção", () => {
    for (const m of MODELOS) for (const f of m.formatos ?? []) if (f.id === "a4") expect(paginaDoPdf(f.w, f.h)).toEqual(f.w > f.h ? { w: 297, h: 210 } : { w: 210, h: 297 });
    expect(paginaDoPdf(1080, 1920)).toEqual({ w: 108, h: 192 });
    expect(nomeEmPdf("aviso-gama-a4.png")).toBe("aviso-gama-a4.pdf");
  });
});
