// Comprobación de la web app: npm test
import assert from 'node:assert/strict';

const store = new Map();
let asked = 0;
globalThis.dispatchEvent = (e) => { if (e.type === 'vg:entrar') asked++; };
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const { api, session, soles, query, daysLabel, openNow, chatDraft, liveTag, crooked, cleanPath, sized, videoSrc } = await import('./src/core.js');

// Horario de tienda en hora de Lima (15:00 UTC = 10 am) y mensaje que llega escrito al chat.
assert.equal(daysLabel([2, 0, 1, 3, 4, 5]), 'Lun a sáb');
assert.equal(openNow({ days: [0], open: '09:00', close: '18:00' }, new Date('2026-12-21T15:00:00Z')).label, 'Abierto ahora · cierra 6 pm');
assert.equal(openNow({ days: [0], open: '09:00', close: '18:00' }, new Date('2026-12-22T15:00:00Z')).label, 'Cerrado · abre lun 9 am');
assert.equal(chatDraft(null), 'Hola, vi tu tienda en Ventigo');
assert.equal(chatDraft('Quiero [producto] de [precio]', { title: 'Polo', price: '30' }), 'Quiero «Polo» de S/ 30');

assert.equal(soles('25.5'), 'S/ 25.50');
assert.equal(soles(89), 'S/ 89');
// Los filtros vacíos no viajan: el servidor rechaza minPrice=''.
assert.equal(query({ q: '', district: 'Breña', minPrice: '', maxPrice: '50' }), 'district=Bre%C3%B1a&maxPrice=50');

// Token vencido: se renueva una sola vez aunque fallen dos pedidos a la vez, y ambos se repiten.
session.save({ accessToken: 'vencido', refreshToken: 'r1' });
let refreshes = 0;
globalThis.fetch = async (url, opts) => {
  const reply = (status, body) => ({ ok: status < 300, status, json: async () => body });
  if (url.endsWith('/auth/refresh')) { refreshes++; return reply(200, { accessToken: 'nuevo', refreshToken: 'r2' }); }
  return opts.headers.Authorization === 'Bearer nuevo' ? reply(200, { ok: url }) : reply(401, { message: 'vencido' });
};
const both = await Promise.all([api('/holds'), api('/orders')]);
assert.equal(refreshes, 1);
assert.equal(both.length, 2);
assert.equal(session.refresh, 'r2');

// Sin sesión, una pantalla privada manda a entrar.
session.clear();
await assert.rejects(api('/holds'), /Entra o crea tu cuenta/);
assert.equal(asked, 1);
const started = (min) => ({ startedAt: new Date(1_000_000_000 - min * 60_000).toISOString() });
assert.equal(liveTag(started(30), 1_000_000_000), '');
assert.equal(liveTag(started(48), 1_000_000_000), 'Canal · 48 min');
assert.equal(liveTag(started(130), 1_000_000_000), 'Canal · 2 h 10 min');
assert.equal(liveTag({ ...started(130), store: { name: 'X' } }, 1_000_000_000), 'Tienda');
// Un id con «..» no puede desviar el pedido a otra ruta.
for (const bad of ['/lives/../auth/logout/token', '/orders/%2e%2E/x', '/products/..', '/lives/a\\b']) await assert.rejects(api(bad), /enlace no es válido/);
assert.equal(crooked('/products?q=../x'), false);
assert.equal(crooked('/t/mi.tienda..2'), false);
// Solo direcciones limpias: las de la app pasan, las codificadas no.
for (const ok of ['/', '/p/cm5abc123', '/t/mi-tienda-a1b2c3', '/u/ana.p_1', '/crear-live']) assert.equal(cleanPath(ok), true);
for (const bad of ['/p/..%2F..%2Fauth', '/live/a%3Fx', '/p/a%23', '/p/a%5Cb']) assert.equal(cleanPath(bad), false);
assert.equal(sized('https://res.cloudinary.com/x/image/upload/v1/a.jpg', 240), 'https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_240/v1/a.jpg');
assert.equal(sized('https://otro.com/a.jpg'), 'https://otro.com/a.jpg');
const clip = 'https://res.cloudinary.com/x/video/upload/q_auto,vc_auto/v1/a.mp4';
assert.equal(videoSrc(clip, '720'), 'https://res.cloudinary.com/x/video/upload/q_auto,vc_auto,w_1280,h_1280,c_limit/v1/a.mp4');
assert.equal(videoSrc(clip, ''), clip);
assert.equal(videoSrc('https://otro.com/a.mp4', '720'), 'https://otro.com/a.mp4');
console.log('web app: ok');
