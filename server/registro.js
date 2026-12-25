// Os registros (logs) das rotinas do GitHub ficam enxutos: sem e-mail de usuário e sem número da rede. Rodando no computador (sem GITHUB_ACTIONS) tudo continua aparecendo.
export const registroPublico = () => process.env.GITHUB_ACTIONS === "true";

/** Escreve só fora do GitHub. Para números da rede (faturamento, alunos, cancelamentos, investimento...). */
export const detalhe = (...partes) => { if (!registroPublico()) console.log(...partes); };

/** Troca qualquer e-mail do texto por "[e-mail]" no GitHub (o servidor de e-mail às vezes repete o endereço na mensagem de erro). */
export const semEmail = (texto) => (registroPublico() ? String(texto ?? "").replace(/[^\s<>"'(),;:]+@[^\s<>"'(),;:]+/g, "[e-mail]") : String(texto ?? ""));

/** Como chamar o usuário no registro: "usuário 3 de 22" no GitHub, o e-mail no computador. */
export const quem = (u, i, total) => (registroPublico() ? `usuário ${i + 1} de ${total}` : u.email);
