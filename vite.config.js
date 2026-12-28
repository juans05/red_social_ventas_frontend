import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Solo en lo publicado: el modo de desarrollo de Vite necesita scripts en línea.
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https: data: blob:; media-src https: blob:; connect-src https: wss:; object-src 'none'; base-uri 'self'";
const csp = { name: 'csp', apply: 'build', transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] };

export default defineConfig({
  base: '/app/',
  plugins: [react(), csp],
  // El servidor de producción solo acepta peticiones desde localhost:3000.
  server: { port: 3000, strictPort: true },
  preview: { port: 3000, strictPort: true },
});
