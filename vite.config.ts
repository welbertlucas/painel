import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Política de conteúdo: o navegador só roda script do próprio Atlas e só fala com o próprio Atlas e a API.
// Estilo inline fica liberado (o React usa style=""); imagens vêm de qualquer https (criativos do Meta e fotos do Instagram).
const POLITICA = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob: https:",
  // o mapa de satélite pergunta ao Esri em que zoom há foto (tilemap) antes de mostrar o quadrado cinza
  // vídeos da central de ajuda: link assinado do Blob privado, baixado em pedaços pelo player (07/12/2026)
  "media-src 'self' blob: https://*.private.blob.vercel-storage.com",
  "connect-src 'self' https://server.arcgisonline.com",
  // só o Street View embutido (Maps Embed API) pode ser mostrado em quadro; sem isto, o default-src bloqueava o quadro do Google (24/11/2026)
  // e a prévia de arquivos de Documentos (o PDF baixado vira um endereço blob: local, mostrado num quadro) (02/12/2026)
  "frame-src https://www.google.com blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export default defineConfig({
  // No computador (npm run dev), a API é a publicada, passando por aqui: para o navegador fica tudo no mesmo endereço e o cookie do login funciona.
  server: { proxy: { "/api": { target: "https://atlas.worldgymacademia.com.br", changeOrigin: true, headers: { origin: "https://atlas.worldgymacademia.com.br" } } } },
  plugins: [
    react(),
    // Só no build: no desenvolvimento o Vite injeta script inline (recarga a quente) e a política o bloquearia.
    { name: "politica-de-conteudo", apply: "build", transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: POLITICA }, injectTo: "head-prepend" as const }] },
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // Os testes do gerador de escalas testam muitas combinações (10 a 26 s cada aqui); na máquina do GitHub, rodando junto com os outros,
  // passavam de 60 s e derrubavam o deploy (26/11/2026). 3 minutos dá folga sem esconder um teste travado de verdade.
  test: { testTimeout: 180000 },
});
