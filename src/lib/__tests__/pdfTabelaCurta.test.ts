import { describe, expect, it } from "vitest";
import type { Secao } from "@/lib/estudoPdf";

// Nomes e números INVENTADOS. Pedido do dono (07/12/2026): na Canibalização com a Rede, a tabela de 1 linha (alunos das vizinhas) ia sozinha
// para a página seguinte, porque o mapa encolhia para a reserva de 1 linha e a tabela exigia espaço para 3.
const PNG_1x1 = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";
const frase = "Texto de exemplo que ocupa algumas linhas no PDF para chegar perto da altura real da página de canibalização do estudo de ponto.";

const paginas = async (s: Secao) => {
  const { gerarPdfDoEstudo } = await import("@/lib/estudoPdf");
  const blob = (await gerarPdfDoEstudo({ arquivo: "p.pdf", cabecalho: "Estudo de ponto", foto: null, paginas: [{ titulo: "Ponto", subtitulo: "x", numeros: [], secoes: [s] }] }, "blob")) as Blob;
  const txt = await blob.text();
  return (txt.match(/\/Type \/Page\b/g) ?? []).length;
};

describe("PDF: tabela curta fica na mesma página do mapa e do gráfico", () => {
  it("seção com texto, mapa, rosca e tabela de 1 linha ocupa uma página só", async () => {
    const s: Secao = {
      titulo: "Canibalização com a Rede", novaPagina: true, linhas: [],
      texto: [frase + " " + frase, frase, frase + " " + frase],
      foto: { dados: PNG_1x1, legenda: "Pinos vermelhos pequenos: unidades em operação. Círculos: área de cada uma." },
      grafico: { tipo: "rosca", titulo: "Público do ponto", fatias: [{ rotulo: "Só do ponto", valor: 0.7, cor: "#c41230" }, { rotulo: "Dividido com Unidade Exemplo", valor: 0.3, cor: "#f0a0ad" }] },
      tabela: { colunas: ["Unidade vizinha", "Alunos que moram na área do ponto", "Parte da base dela"], larguras: [2, 2, 1.2], linhas: [["Unidade Exemplo", "70", "7%"]] },
    };
    // capa + página da seção
    expect(await paginas(s)).toBe(2);
  });
});
