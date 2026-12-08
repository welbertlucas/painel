/** "1 folga" / "2 folgas": número e palavra juntos, sem o "(s)". */
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
