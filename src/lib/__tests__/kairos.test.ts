import { describe, expect, it } from "vitest";
import { ARTIGOS, artigosPara } from "@/data/ajuda";
import { palavras, prepararTrechos, responder } from "@/lib/kairos";

const DONO = prepararTrechos(ARTIGOS);
const UNIDADE = prepararTrechos(artigosPara(false));
const resposta = (t: typeof DONO, p: string) => responder(t, p).principal;

describe("Kairós: limpeza da pergunta", () => {
  it("tira acento, palavras vazias e plural, e junta sinônimos", () => {
    expect(palavras("Onde encontro as vendas de diárias no Atlas?")).toEqual(["venda", "diaria"]);
    expect(palavras("Por que não bate com o EVO?")).toEqual(["diferente", "evo"]);
    expect(palavras("renovações dos clientes")).toEqual(["renovacao", "aluno"]);
    expect(palavras("oi, bom dia")).toEqual([]);
  });
});

describe("Kairós: respostas da Central de ajuda", () => {
  it("vendas de diárias: Gerencial, aba Receitas complementares", () => {
    const r = resposta(UNIDADE, "onde encontro as vendas de diárias no atlas?");
    expect(r?.tela).toBe("gerencial/complementares");
    expect(r?.texto).toMatch(/^Receitas complementares/);
  });
  it("diferença para o EVO: o parágrafo do indicador perguntado, no artigo de dúvidas", () => {
    const fat = resposta(UNIDADE, "Por que a diferença do faturamento do atlas para o Evo?");
    expect(fat?.artigo.id).toBe("diferente-do-evo");
    expect(fat?.texto).toMatch(/^Faturamento:/);
    const contratos = resposta(UNIDADE, "por que os contratos vendidos não batem com o evo");
    expect(contratos?.artigo.id).toBe("diferente-do-evo");
    expect(contratos?.texto).toMatch(/^Contratos vendidos:/);
  });
  it("perguntas de onde fica levam à aba certa", () => {
    expect(resposta(UNIDADE, "onde vejo a inadimplência da minha unidade")?.tela).toBe("gerencial/cobranca");
    expect(resposta(UNIDADE, "onde vejo os alunos que cancelaram")?.tela).toBe("retencao/cancelamentos");
  });
  it("senha, churn e metas", () => {
    expect(resposta(UNIDADE, "como troco minha senha")?.artigo.id).toBe("trocar-senha");
    expect(resposta(UNIDADE, "o que é churn")?.artigo.titulo).toBe("Churn");
    expect(resposta(UNIDADE, "meta da unidade")?.tela).toBe("metas");
  });
  it("não inventa: saudação, assunto de fora e o que a pessoa não pode ver", () => {
    expect(responder(UNIDADE, "oi").vazia).toBe(true);
    expect(resposta(UNIDADE, "qual a previsão do tempo amanhã")).toBeNull();
    // Documentos e Escalas só para quem tem a permissão: a unidade sem ela não recebe esses artigos
    expect(resposta(UNIDADE, "como envio o contrato social")).toBeNull();
    expect(resposta(UNIDADE, "como funciona a escala")).toBeNull();
    expect(resposta(DONO, "como envio o contrato social")?.tela).toBe("documentos");
  });
  it("outros artigos não repetem o da resposta", () => {
    const r = responder(DONO, "como mando o plano de ação pra equipe");
    expect(r.outros.length).toBeLessThanOrEqual(2);
    expect(r.outros.map((a) => a.id)).not.toContain(r.principal?.artigo.id);
  });
});
