import { it, expect } from "vitest";
import { ARTIGOS } from "@/data/ajuda";
import { prepararTrechos, responder, SUGESTOES } from "@/lib/kairos";
it("as perguntas sugeridas na abertura têm resposta certa", () => { const t = prepararTrechos(ARTIGOS); expect(SUGESTOES.map((s) => responder(t, s).principal?.artigo.id)).toEqual(["tela-gerencial", "diferente-do-evo", "trocar-senha"]); });
