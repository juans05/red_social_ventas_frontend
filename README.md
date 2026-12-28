# Ventigo en el navegador (React)

La app web en React + Vite, con las mismas pantallas que `apps/web/app` y direcciones sin `#` (`/app/estudio`).

- `npm install` una vez.
- `npm run dev` y abrir http://localhost:3000/app/ (el servidor de producción solo acepta ese puerto: cierra antes cualquier otro que lo use).
- `npm test`: comprobación de la sesión y los cálculos.
- `npm run build`: deja la web en `dist/`.

Usa siempre el backend de producción, también en localhost (`src/core.js`).

## Publicar (pendiente)

Reemplaza a `apps/web/app`: el contenido de `dist/` va en la carpeta `/app/` del sitio, y a `_redirects` hay que agregarle
`/app/* /app/index.html 200` para que recargar una dirección como `/app/p/123` funcione.
