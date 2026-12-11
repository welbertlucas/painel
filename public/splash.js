// Endereço antigo (GitHub Pages): manda para o domínio do Atlas, mantendo a tela (#menu/aba) e o resto do link. O GitHub Pages não
// redireciona no servidor, então isto roda antes de qualquer outra coisa. Na Vercel e no computador do desenvolvedor não faz nada.
if (location.hostname === "welbertlucas.github.io") location.replace("https://atlas.worldgymacademia.com.br/" + location.search + location.hash);

// A abertura é sempre azul (o globo fica sob um céu azul), tenha a pessoa sessão guardada ou não.
