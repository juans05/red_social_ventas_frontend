// Lo común sin pantalla: servidor, sesión y cálculos. Las piezas visibles están en ui.jsx.
// También en localhost: datos reales. Para probar contra un backend local, cambia esta línea.
export const API = import.meta.env?.VITE_API || 'https://redsocialmarketplacebackednd-production.up.railway.app/api/v1';
export const ORIGIN = API.replace(/\/api\/v1$/, '');

// ponytail: tokens en localStorage; la defensa es que React escapa todo texto ajeno y la CSP. Cookie httpOnly si el backend la ofrece.
export const session = {
  get user() { return JSON.parse(localStorage.getItem('vg_user') || 'null'); },
  get access() { return localStorage.getItem('vg_access'); },
  get refresh() { return localStorage.getItem('vg_refresh'); },
  get store() { return localStorage.getItem('vg_store'); },
  set store(id) { id ? localStorage.setItem('vg_store', id) : localStorage.removeItem('vg_store'); },
  save(r) {
    localStorage.setItem('vg_access', r.accessToken);
    localStorage.setItem('vg_refresh', r.refreshToken);
    if (r.user) localStorage.setItem('vg_user', JSON.stringify(r.user));
  },
  clear() { for (const k of ['vg_access', 'vg_refresh', 'vg_user', 'vg_store']) localStorage.removeItem(k); },
};

// Los ids vienen de la dirección de la página: un enlace con «..%2F» haría que el pedido (con la sesión) vaya a otra ruta.
export const crooked = (path) => /\\|(^|\/)(\.|%2e){1,2}(\/|#|$)/i.test(path.split('?')[0]);
export const cleanPath = (pathname) => /^[\w./-]*$/.test(pathname);
let refreshing;
export async function api(path, { method, body, retried } = {}) {
  if (crooked(path)) throw new Error('Ese enlace no es válido.');
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session.access) headers.Authorization = 'Bearer ' + session.access;
  if (session.access && session.store) headers['X-Store-Id'] = session.store;
  const res = await fetch(API + path, { method: method || (body !== undefined ? 'POST' : 'GET'), headers, body: body !== undefined ? JSON.stringify(body) : undefined })
    .catch(() => { throw new Error('No se pudo conectar. Revisa tu internet e intenta de nuevo.'); });
  const data = await res.json().catch(() => null);
  if (res.status === 401 && session.refresh && !retried && !path.startsWith('/auth/login')) {
    refreshing ??= api('/auth/refresh', { body: { refreshToken: session.refresh }, retried: true })
      .then((r) => session.save(r), () => session.clear()).finally(() => { refreshing = null; });
    await refreshing;
    return api(path, { method, body, retried: true });
  }
  if (res.status === 401 && !session.access && !path.startsWith('/auth/')) {
    globalThis.dispatchEvent?.(new Event('vg:entrar'));
    throw new Error('Entra o crea tu cuenta para continuar.');
  }
  if (!res.ok) {
    const msg = res.status >= 500 && res.status !== 503 ? '' : [data?.message].flat().filter(Boolean).join('. ');
    throw Object.assign(new Error(msg || 'No se pudo completar. Intenta de nuevo en unos minutos.'), { code: data?.code, status: res.status });
  }
  return data;
}

/** Aviso breve. Con un modal abierto sale dentro: lo de atrás queda tapado. */
export function toast(text) {
  const p = document.createElement('p');
  p.textContent = text;
  (document.querySelector('dialog[open] .errors, :popover-open .errors') || document.getElementById('toast')).append(p);
  setTimeout(() => p.remove(), 4500);
}

export const soles = (n) => 'S/ ' + Number(n || 0).toLocaleString('es-PE', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
export const when = (d) => new Date(d).toLocaleString('es-PE', { timeZone: 'America/Lima', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const safe = (url) => (typeof url === 'string' && /^https:\/\//.test(url) ? url : null);
/** Cloudinary entrega la foto al ancho pedido y en el formato más liviano que entienda el navegador. */
export const sized = (url, w = 800) => url.replace(/^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/)/, `$1f_auto,q_auto,c_limit,w_${w}/$2`);
// Calidades de video: el número es el lado corto; el tope se aplica a ambos lados para que valga en vertical y horizontal.
export const QUALITIES = { 360: 640, 480: 854, 720: 1280, 1080: 1920 };
export const videoSrc = (url, q) => (QUALITIES[q] ? url?.replace(/(\/video\/upload\/q_auto(,vc_auto)?)\//, `$1,w_${QUALITIES[q]},h_${QUALITIES[q]},c_limit/`) : url);
export const imageOf = (p) => safe(typeof p?.images?.[0] === 'string' ? p.images[0] : p?.images?.[0]?.url);
// fetch no informa cuánto lleva subido; XHR sí.
const send = (url, body, onProgress) => new Promise((ok, fail) => {
  const x = new XMLHttpRequest();
  x.open('POST', url);
  x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
  x.onload = () => ok(new Response(x.responseText, { status: x.status }));
  x.onerror = () => fail(new Error('No se pudo subir el archivo. Revisa tu internet.'));
  x.send(body);
});
/** Sube una foto o video directo a Cloudinary con la firma del backend; devuelve el public_id. */
export async function upload(purpose, file, onProgress) {
  const sig = await api('/media/signature', { body: { purpose } });
  if (file.size > sig.maxBytes) throw new Error(`El archivo supera ${Math.floor(sig.maxBytes / 1048576)} MB`);
  const data = new FormData();
  for (const [k, v] of Object.entries(sig.fields)) data.append(k, v);
  data.append('file', file);
  const res = onProgress ? await send(sig.uploadUrl, data, onProgress) : await fetch(sig.uploadUrl, { method: 'POST', body: data });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('No se pudo subir el archivo. ' + (out.error?.message || ''));
  return out.public_id;
}

// ponytail: solo Lima y Callao; agregar provincias cuando haya tiendas ahí.
export const DISTRICTS = ['Ancón', 'Ate', 'Barranco', 'Bellavista', 'Breña', 'Callao', 'Carabayllo', 'Carmen de la Legua', 'Cercado de Lima', 'Chaclacayo', 'Chorrillos', 'Cieneguilla', 'Comas', 'El Agustino', 'Independencia', 'Jesús María', 'La Molina', 'La Perla', 'La Punta', 'La Victoria', 'Lince', 'Los Olivos', 'Lurigancho-Chosica', 'Lurín', 'Magdalena del Mar', 'Mi Perú', 'Miraflores', 'Pachacámac', 'Pucusana', 'Pueblo Libre', 'Puente Piedra', 'Punta Hermosa', 'Punta Negra', 'Rímac', 'San Bartolo', 'San Borja', 'San Isidro', 'San Juan de Lurigancho', 'San Juan de Miraflores', 'San Luis', 'San Martín de Porres', 'San Miguel', 'Santa Anita', 'Santa María del Mar', 'Santa Rosa', 'Santiago de Surco', 'Surquillo', 'Ventanilla', 'Villa El Salvador', 'Villa María del Triunfo'];
/** Parámetros de una URL, sin los vacíos (el servidor no los acepta). */
export const query = (o) => String(new URLSearchParams(Object.entries(o).filter(([, v]) => v)));

/** Categorías para productos. Vacío mientras el servidor no las guarde en el producto. */
// Casi no cambian: se piden una vez por visita. Si falla, se vuelve a intentar la próxima.
let cats;
/** Etiqueta de un LIVE. Canal: sin tienda y con más de 30 minutos al aire. */
export function liveTag(l, now = Date.now()) {
  if (l.store) return 'Tienda';
  const min = Math.floor((now - new Date(l.startedAt)) / 60_000);
  if (!(min > 30)) return '';
  return 'Canal · ' + (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60} min`);
}

export const allCategories = () => (cats ??= api('/categories').catch((e) => { cats = null; throw e; }));
export const productCategories = async (sample) => (sample && 'categoryId' in sample ? allCategories() : []);

export const socketTo = async (namespace) => {
  const { io } = await import('socket.io-client');
  return io(ORIGIN + namespace, { transports: ['websocket'], forceNew: true, auth: (send) => send({ token: session.access || '' }) });
};
export const livekit = () => import('livekit-client');

// ---------- Página de tienda: lo mismo que hace la app (store.dart) ----------
const DAYS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom']; // 0 = lunes
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function daysLabel(days) {
  const d = [...days].sort((a, b) => a - b);
  if (d.length === 7) return 'Todos los días';
  if (d.length > 2 && d.at(-1) - d[0] === d.length - 1) return cap(`${DAYS[d[0]]} a ${DAYS[d.at(-1)]}`);
  const names = d.map((i) => DAYS[i]);
  return cap(names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names.at(-1)}`);
}
export function hourLabel(hhmm) {
  const [h, m] = hhmm.split(':');
  return `${h % 12 || 12}${m === '00' ? '' : ':' + m} ${h < 12 ? 'am' : 'pm'}`;
}
/** ¿Abierta ahora en Lima (UTC-5)? Y cuándo cierra o abre. */
export function openNow({ days, open, close }, at = new Date()) {
  const lima = new Date(at.getTime() - 5 * 3600_000);
  const now = lima.toISOString().slice(11, 16), today = (lima.getUTCDay() + 6) % 7;
  if (days.includes(today) && now >= open && now < close) return { open: true, label: `Abierto ahora · cierra ${hourLabel(close)}` };
  if (days.includes(today) && now < open) return { open: false, label: `Cerrado · abre hoy ${hourLabel(open)}` };
  for (let i = 1; i <= 7; i++) {
    const d = (today + i) % 7;
    if (days.includes(d)) return { open: false, label: `Cerrado · abre ${i === 1 ? 'mañana' : DAYS[d]} ${hourLabel(open)}` };
  }
  return { open: false, label: 'Cerrado' };
}
/** Mensaje que llega escrito al abrir el chat de una tienda; su plantilla usa [producto] y [precio]. */
export function chatDraft(template, product) {
  const greet = 'Hola, vi tu tienda en Ventigo';
  if (!product) return !template || /\[(producto|precio)\]/.test(template) ? greet : template;
  const name = `«${product.title}»`, price = soles(product.price);
  return !template ? `Hola, vi en Ventigo ${name} a ${price}. ¿Está disponible?` : template.replaceAll('[producto]', name).replaceAll('[precio]', price);
}
