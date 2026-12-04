/** Meses de casa mostrados no quadro das safras (0 = fim do mês de entrada). */
export const MESES_NO_QUADRO = 12;
export const rotuloMesCasa = (k: number) => (k === 0 ? "No mês" : String(k));
