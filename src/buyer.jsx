// Mirar y comprar: inicio, buscar, short, LIVE, producto, tienda, bolsa y pedidos.
import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { api, toast, soles, when, imageOf, upload, socketTo, livekit, session, productCategories, allCategories, DISTRICTS, query, ORIGIN, daysLabel, hourLabel, openNow, chatDraft, liveTag, videoSrc, QUALITIES } from './core.js';
import { useApp, useLoad, Btn, Form, Field, Select, Img, amb, Avatar, Empty, Table, ChatButton } from './ui.jsx';

const CHAT_COLORS = ['#B8005C', '#8A5A00', '#6D28D9', '#0F766E', '#C2410C']; // legibles sobre blanco
const colorOf = (s) => CHAT_COLORS[[...s].reduce((n, c) => n + c.charCodeAt(0), 0) % CHAT_COLORS.length];
export const ORDER_STATUS = {
  PENDING_PAYMENT: ['Falta pagar', 'warn'], PAYMENT_UNDER_REVIEW: ['Pago por confirmar', 'warn'], PAID: ['Pagado', 'ok'],
  PROCESSING: ['Preparando', 'ok'], SHIPPED: ['En camino', 'ok'], FULFILLED: ['Entregado', 'ok'], CANCELLED: ['Cancelado', 'bad'], REFUNDED: ['Devuelto', 'bad'],
};
export const Status = ({ s }) => <b className={ORDER_STATUS[s]?.[1]}>{ORDER_STATUS[s]?.[0] || s}</b>;
const METHODS = { YAPE: 'Yape', PLIN: 'Plin', TRANSFER: 'Transferencia' };
const DELIVERY = { PICKUP: 'Recojo en tienda', DELIVERY: 'Delivery', SHIPPING: 'Envío a provincia' };

const copy = async (text) => { await navigator.clipboard.writeText(text); toast('Enlace copiado'); };
const Share = ({ url }) => <Btn onClick={() => copy(url || location.href)}>Compartir</Btn>;

/** Me gusta, No me gusta, Compartir y Guardar de un short o un producto. */
// Iconos de un solo color (el del texto); al marcarlos se pintan por dentro.
const ICON = {
  like: 'M12 21s-8-5.2-8-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.8 12 21 12 21z',
  dislike: 'M7 14V3H3v11zm0 0 4 8a2.5 2.5 0 0 0 2.5-2.5V16H19a2 2 0 0 0 2-2.3l-1.3-9A2 2 0 0 0 17.7 3H7',
  share: 'M14 9V4l8 8-8 8v-5c-7 0-10 2-12 5 0-8 4-11 12-11z',
  comment: 'M21 11.5a8.4 8.4 0 0 1-12.4 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5z',
  save: 'M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z',
};
const Ico = ({ name }) => (
  <span className="ico" aria-hidden="true">
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={ICON[name]} /></svg>
  </span>
);

function Reactions({ target, id, initial, url, onShare, save = true, children }) {
  const go = useNavigate();
  const [m, setM] = useState({ liked: false, disliked: false, saved: false, likes: null, ...initial });
  // En los videos el total no viene aquí: se ajusta con mi propio cambio.
  const merge = (r) => setM((old) => ({ ...r, likes: r.likes ?? (old.likes == null ? null : old.likes + r.liked - old.liked) }));
  useEffect(() => { api(`/marks/${target}/${id}`).then((r) => setM((old) => ({ ...r, likes: r.likes ?? old.likes })), () => {}); }, [target, id]);
  const toggle = (kind, field, label, text) => (
    <Btn aria-label={label} aria-pressed={m[field]} onClick={async () => {
      if (!session.access) return void go('/entrar');
      merge(await api(`/marks/${target}/${id}/${kind}`, { method: m[field] ? 'DELETE' : 'PUT' }));
    }}><Ico name={kind} /><span className={typeof text === 'number' ? 'num' : 'lbl'}>{text}</span></Btn>
  );
  return (
    <div className="row react">
      {toggle('like', 'liked', 'Me gusta', m.likes ?? 'Me gusta')}
      {toggle('dislike', 'disliked', 'No me gusta', 'No me gusta')}
      <Btn aria-label="Compartir" onClick={async () => { await copy(url || location.href); onShare?.(); }}><Ico name="share" /><span className="lbl">Compartir</span></Btn>
      {children}
      {save && toggle('save', 'saved', 'Guardar', m.saved ? 'Guardado' : 'Guardar')}
    </div>
  );
}

// Quién está en vivo: su foto en chiquito con la marca de LIVE.
const LiveBubble = ({ l }) => (
  <Link className="bubble" to={'/live/' + l.id} aria-label={`${l.host.displayName || l.host.username} está en vivo: ${l.title}`}>
    <span className="ring"><Avatar user={l.host} /><span className="on" aria-hidden="true">LIVE</span></span>
    <span className="name">{l.store?.name || '@' + l.host.username}</span>
  </Link>
);

export const VideoCard = ({ v }) => (
  <Link to={'/short/' + v.id}>
    <div className="thumb tall amb" style={amb(v.thumbnailUrl)}><Img url={v.thumbnailUrl} alt={v.caption || 'Short'} />{v.adLabel && <span className="tag tl">{v.adLabel}</span>}{v.viewCount != null && <span className="tag bl">{v.viewCount} vistas</span>}
      {!v.hideLikes && v.likeCount != null && <span className="likes" aria-label={`${v.likeCount} me gusta`}><i aria-hidden="true">♥</i> {v.likeCount}</span>}
    </div>
    {v.caption && <div className="caption">{v.caption}</div>}
    <div className="by">
      <Avatar user={v.owner} /><span className="grow">@{v.owner?.username}</span>
    </div>
  </Link>
);
const videoCard = (v) => <VideoCard key={v.id} v={v} />;

const Photo = ({ url, alt, ...img }) => (url ? <Img url={url} alt={alt} {...img} /> : <span className="nophoto">Sin foto</span>);

export const ProductCard = ({ p }) => {
  const photo = imageOf(p)?.replace('w_900,h_1200', 'w_450,h_600'); // miniatura: la mitad de peso que la foto grande de Cloudinary
  return (
    <Link to={'/p/' + p.id} className="card">
      <div className="thumb square amb" style={amb(photo)}><Photo url={photo} alt={p.title} />{p.adLabel && <span className="tag tl">{p.adLabel}</span>}</div>
      {/* Jerarquía: primero el precio, después qué es y quién lo vende. */}
      <span className="price">{soles(p.price)}</span><b>{p.title}</b>{p.store && <span className="muted">{p.store.name}</span>}
    </Link>
  );
};
const productCard = (p) => <ProductCard key={p.id} p={p} />;

/** Pide la talla antes de separar, si el producto la tiene. */
function HoldButton({ p, send, label = 'Separar' }) {
  const pick = useRef(null);
  const options = p.options || []; // con variantes, el servidor pone aquí sus etiquetas
  return (
    <div className="row">
      {options.length > 0 && <select ref={pick} aria-label="Talla o variante">{options.map((o) => <option key={o}>{o}</option>)}</select>}
      <Btn className="hot" disabled={p.stock === 0} onClick={() => send(pick.current?.value)}>{label}</Btn>
    </div>
  );
}

/** Separa el producto; sin cuenta, abre «Entrar». */
function useHold() {
  const go = useNavigate();
  return async (path, body) => {
    if (!session.access) return void go('/entrar');
    await api(path, { body });
    toast('Es tuyo. Págalo desde tu Bolsa.');
  };
}

// Los LIVE programados; en los míos, empezar o cancelar.
function Upcoming() {
  const go = useNavigate();
  const [list, setList] = useState([]);
  useEffect(() => { api('/lives/scheduled').then(setList, () => {}); }, []);
  if (!list.length) return null;
  return (
    <div className="card">
      <h2>Próximos LIVE</h2>
      {list.map((l) => (
        <div key={l.id} className="row">
          <div className="grow"><b>{l.title}</b><div className="muted">{when(l.scheduledAt)} · <Link to={'/u/' + l.host.username}>@{l.host.username}</Link></div></div>
          {l.mine && <>
            <Btn onClick={async () => { await api(`/lives/${l.id}/schedule`, { method: 'DELETE' }); setList((x) => x.filter((y) => y.id !== l.id)); }}>Cancelar</Btn>
            <Btn className="primary" onClick={async () => { await api(`/lives/${l.id}/open`, { body: {} }); go('/estudio'); }}>Empezar</Btn>
          </>}
        </div>
      ))}
    </div>
  );
}

export function Home() {
  const [params] = useSearchParams();
  const tab = params.get('tab') === 'following' ? 'following' : 'for_you';
  const [data, wait] = useLoad(async () => {
    const [lives, feed] = await Promise.all([api('/lives'), api('/feed?tab=' + tab)]);
    return { lives, feed };
  }, 'home');
  const [extra, setExtra] = useState({ items: [] });
  useEffect(() => setExtra({ items: [] }), [data]);
  if (wait) return wait;
  const { lives, feed } = data;
  const videos = [...feed.items, ...extra.items];
  const cursor = 'cursor' in extra ? extra.cursor : feed.nextCursor;
  return (
    <>
      {lives.length > 0 && <nav className="bubbles" aria-label="En vivo ahora">{[...lives].sort((x, y) => y.viewers - x.viewers).map((l) => <LiveBubble key={l.id} l={l} />)}</nav>}
      {!session.access && (
        <div className="card row invite">
          <div className="grow"><h2>Inicia sesión</h2><span className="muted">Sigue tiendas, separa productos y comenta en los LIVE.</span></div>
          <Link className="btn primary" to="/entrar">Iniciar sesión</Link>
        </div>
      )}
      <Upcoming />
      <div className="row tabs">
        <Link to="/" aria-current={tab === 'for_you' ? 'page' : undefined}>Para ti</Link>
        <Link to="/?tab=following" aria-current={tab === 'following' ? 'page' : undefined}>Siguiendo</Link>
      </div>
      {feed.items.length ? <div className="grid tall">{videos.map(videoCard)}</div>
        : <Empty text={tab === 'following' ? 'Sigue a tiendas y creadores para ver aquí sus videos.' : 'Todavía no hay shorts.'} />}
      {cursor && <Btn onClick={async () => {
        const next = await api(`/feed?tab=${tab}&cursor=${cursor}`);
        setExtra((e) => ({ items: [...e.items, ...next.items], cursor: next.nextCursor }));
      }}>Ver más</Btn>}
    </>
  );
}

export function Explore() {
  const [params] = useSearchParams();
  const q = params.get('q')?.trim();
  return q ? <Results q={q} /> : <Discover />;
}

function Results({ q }) {
  const [data, wait] = useLoad(() => Promise.all([api('/search?q=' + encodeURIComponent(q)), api('/products?q=' + encodeURIComponent(q))]), 'results');
  if (wait) return wait;
  const [found, products] = data;
  return (
    <>
      <h1>Resultados de «{q}»</h1>
      {found.users.length > 0 && <div className="grid">{found.users.map((u) => (
        <Link key={u.username} to={'/u/' + u.username} className="card"><div className="row"><Avatar user={u} /><b>{u.displayName}</b></div><span className="muted">@{u.username}</span></Link>
      ))}</div>}
      <div className="grid tall">
        {(found.promoted || []).filter((x) => x.title).map((p) => <ProductCard key={'ad' + p.id} p={{ ...p, adLabel: 'Promocionado' }} />)}
        {products.items.map(productCard)}
        {found.videos.map(videoCard)}
      </div>
      {!found.users.length && !products.items.length && !found.videos.length && <Empty text="No encontramos nada. Prueba con otra palabra." />}
    </>
  );
}

// Fila que se desliza de lado; en computadora, con flechas.
function Row({ title, children, count, className = '' }) {
  const strip = useRef(null);
  const arrow = (sign, label, text) => (
    <button type="button" aria-label={`${label} en ${title}`} onClick={() => strip.current.scrollBy({ left: sign * strip.current.clientWidth * 0.8, behavior: 'smooth' })}>{text}</button>
  );
  return (
    <section>
      <div className="row strip-head"><h2 className="grow">{title}</h2>{count > 3 && <span className="arrows">{arrow(-1, 'Atrás', '‹')}{arrow(1, 'Adelante', '›')}</span>}</div>
      <div ref={strip} className={'strip ' + className}>{children}</div>
    </section>
  );
}

const LiveCard = ({ l }) => {
  const tag = liveTag(l);
  return (
    <Link to={'/live/' + l.id}>
      <div className="thumb wide amb" style={amb(l.thumbnailUrl)}><Photo url={l.thumbnailUrl} alt={l.title} /><span className="tag tl live">EN VIVO</span>{tag && <span className="tag bl">{tag}</span>}</div>
      <div className="row who"><Avatar user={l.host} /><span className="grow"><b>{l.title}</b><span className="muted">{l.store?.name || l.host.displayName || '@' + l.host.username}</span></span></div>
    </Link>
  );
};

// Hacia abajo: primero una fila por categoría y después todos los demás shorts, sin fin.
function Discover() {
  const [lives, wait] = useLoad(() => api('/lives'), 'explore');
  const [rows, setRows] = useState([]);
  const [more, setMore] = useState([]);
  const [state, setState] = useState({ done: false, error: null });
  const [retry, setRetry] = useState(0);
  const end = useRef(null);
  const walk = useRef({ seen: new Set(), categories: null, at: 0, cursor: null });

  const next = async (gone) => {
    const w = walk.current;
    w.categories ??= await allCategories();
    if (w.at < w.categories.length) {
      // ponytail: una consulta por categoría, de 3 en 3; si pesa, un endpoint que las devuelva juntas.
      const group = w.categories.slice(w.at, w.at + 3);
      const found = await Promise.all(group.map((c) => api('/explore?' + query({ categoryId: c.id }))));
      if (gone()) return false;
      w.at += group.length;
      found.forEach(({ items }) => items.forEach((v) => w.seen.add(v.id)));
      setRows((r) => [...r, ...found.flatMap(({ items }, i) => (items.length ? [{ ...group[i], items }] : []))]);
      return true;
    }
    const page = await api(w.cursor ? '/explore?' + query({ cursor: w.cursor }) : '/explore');
    if (gone()) return false;
    w.cursor = page.nextCursor;
    const fresh = page.items.filter((v) => !w.seen.has(v.id));
    fresh.forEach((v) => w.seen.add(v.id));
    setMore((m) => [...m, ...fresh]);
    if (!w.cursor) setState({ done: true, error: null });
    return !!w.cursor;
  };

  // Pide más cada vez que el final se acerca a la pantalla, hasta que no quede nada.
  const ready = !wait;
  useEffect(() => {
    if (!ready || state.done) return;
    let gone = false;
    const watch = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      watch.unobserve(end.current);
      try {
        if (await next(() => gone) && !gone) watch.observe(end.current);
      } catch (error) {
        if (!gone) setState({ done: false, error });
      }
    }, { rootMargin: '600px' });
    watch.observe(end.current);
    return () => { gone = true; watch.disconnect(); };
  }, [ready, retry, state.done]);

  if (wait) return wait;
  return (
    <>
      <h1>Explorar</h1>
      <div className="stack">
        {lives.length > 0 && <Row title="En vivo" count={lives.length} className="lives">{lives.map((l) => <LiveCard key={l.id} l={l} />)}</Row>}
        {rows.map((r) => <Row key={r.id} title={r.name} count={r.items.length}>{r.items.map(videoCard)}</Row>)}
        {more.length > 0 && <><h2>Más shorts</h2><div className="grid tall">{more.map(videoCard)}</div></>}
        {state.done && !lives.length && !rows.length && !more.length && <Empty text="Todavía no hay shorts." />}
      </div>
      {!state.done && (
        <p ref={end} className="muted more" role="status">
          {state.error ? <>{state.error.message} <button type="button" onClick={() => { setState({ done: false, error: null }); setRetry((n) => n + 1); }}>Reintentar</button></> : 'Cargando…'}
        </p>
      )}
    </>
  );
}

// El ecommerce: todos los productos con stock de todas las tiendas, con buscador, categoría, distrito y precio.
export function Shop() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const on = Object.fromEntries(['q', 'categoryId', 'district', 'minPrice', 'maxPrice'].map((k) => [k, params.get(k)?.trim() || '']));
  const filtering = Object.values(on).some(Boolean);
  const link = (change) => '/productos?' + query({ ...on, ...change });
  const [data, wait] = useLoad(async () => {
    allCategories().catch(() => {});
    const first = await api('/products?' + query(on));
    const sample = first.items[0];
    const categories = on.categoryId && !sample ? await allCategories() : await productCategories(sample);
    return { first, categories };
  }, 'shop');
  const [extra, setExtra] = useState({ items: [] });
  useEffect(() => setExtra({ items: [] }), [data]);
  if (wait) return wait;
  const { first, categories } = data;
  // Distrito y precio solo si el servidor ya los admite. Sin resultados no hay muestra: si el filtro está en la URL, los admite.
  const sample = first.items[0];
  const full = sample ? 'district' in (sample.store || {}) : !!(on.district || on.minPrice || on.maxPrice);
  const cursor = 'cursor' in extra ? extra.cursor : first.nextCursor;
  const price = (name, text) => <input name={name} type="number" min="0" step="any" defaultValue={on[name]} placeholder={text} aria-label={text} />;
  return (
    <>
      <h1>Tienda</h1>
      <Form className="row filters" submit={full ? 'Filtrar' : 'Buscar'} onSubmit={(d) => go(link(d))}>
        <input name="q" type="search" defaultValue={on.q} maxLength={50} placeholder="Busca un producto" aria-label="Busca un producto" />
        {full && <>
          <select name="district" aria-label="Distrito" defaultValue={on.district}><option value="">Todos los distritos</option>{DISTRICTS.map((d) => <option key={d}>{d}</option>)}</select>
          {price('minPrice', 'Desde S/')}{price('maxPrice', 'Hasta S/')}
        </>}
      </Form>
      {categories.length > 0 && <nav className="row tabs" aria-label="Categorías">
        {[{ id: '', name: 'Todo' }, ...categories].map((c) => <Link key={c.id} to={link({ categoryId: c.id })} aria-current={on.categoryId === c.id ? 'page' : undefined}>{c.name}</Link>)}
      </nav>}
      {first.items.length ? <div className="grid tall">{[...first.items, ...extra.items].map(productCard)}</div>
        : <Empty text={filtering ? 'No hay productos con ese filtro.' : 'Todavía no hay productos.'}>{filtering && <Link className="btn" to="/productos">Quitar filtros</Link>}</Empty>}
      {cursor && <Btn onClick={async () => {
        const next = await api('/products?' + query({ ...on, cursor }));
        setExtra((e) => ({ items: [...e.items, ...next.items], cursor: next.nextCursor }));
      }}>Ver más</Btn>}
    </>
  );
}

export function Short() {
  const { id } = useParams();
  const focus = useSearchParams()[0].get('comentario') || ''; // viene de un aviso
  const [data, wait] = useLoad(() => Promise.all([api('/videos/' + encodeURIComponent(id)), api(`/videos/${encodeURIComponent(id)}/comments?${query({ focus, sort: 'top' })}`)]), 'short');
  useEffect(() => { if (session.access) api(`/videos/${encodeURIComponent(id)}/view`, { body: {} }).catch(() => {}); }, [id]);
  if (wait) return wait;
  return <ShortView key={id + focus} v={data[0]} comments={data[1].items || data[1]} focus={focus} />;
}

const TOPICS = { PRODUCT: 'Producto', SERVICE: 'Atención', SHIPPING: 'Envío' };
const VIEWS = [['top', 'Más apoyadas', { sort: 'top' }], ['recent', 'Recientes', {}], ['buyers', 'Compraron', { sort: 'top', buyers: 1 }]];

function ShortView({ v, comments, focus }) {
  const hold = useHold();
  const go = useNavigate();
  const [list, setList] = useState(comments);
  const [to, setTo] = useState(null); // a quién se responde; null: comentario general
  const [open, setOpen] = useState(() => (focus && comments[0] ? { [comments[0].id]: true } : {})); // hilos con todas las respuestas a la vista
  const author = (c) => (c.user || c.author)?.username;
  const [view, setView] = useState('top');
  // Calidad elegida; se recuerda en este navegador. Al cambiarla el video sigue donde iba.
  const [quality, setQuality] = useState(() => localStorage.getItem('vg_calidad') ?? '720');
  const video = useRef(null);
  const resumeAt = useRef(0);
  const pickQuality = (q) => {
    resumeAt.current = video.current?.currentTime || 0;
    localStorage.setItem('vg_calidad', q);
    setQuality(q);
  };
  const [topic, setTopic] = useState(null); // de qué trata la opinión (solo si el video vende algo)
  const update = (id, change) => setList((l) => l.map((x) => (x.id === id ? { ...x, ...change } : { ...x, replies: (x.replies || []).map((r) => (r.id === id ? { ...r, ...change } : r)) })));
  const comment = (c) => (
    <div key={c.id} className={c.id === focus ? 'comment focused' : 'comment'}><Avatar user={c.user || c.author} /><div className="grow">
      <div className="bubble-text">
        <b>@{author(c)}</b>{c.seller && <span className="pill">VENDEDORA</span>}{c.bought && <span className="pill ok">COMPRÓ</span>}{c.topic && <span className="muted"> · {TOPICS[c.topic]}</span>}
        <div>{c.replyTo && <span className="muted">@{c.replyTo} </span>}{c.body}</div>
      </div>
      <div className="row comment-actions">
        <Btn className="link" aria-label={`Me gusta (${c.likeCount || 0})`} aria-pressed={!!c.likedByMe} onClick={async () => {
          if (!session.access) return void go('/entrar');
          const r = await api(`/videos/comments/${c.id}/like`, { method: c.likedByMe ? 'DELETE' : 'POST' });
          update(c.id, { likedByMe: r.liked, likeCount: r.likeCount });
        }}><Ico name="like" /><span className="num">{c.likeCount || 0}</span></Btn>
        {!v.commentsOff && <button type="button" className="link" onClick={() => (session.access ? setTo(c) : go('/entrar'))}>Responder</button>}
      </div>
    </div></div>
  );
  // En el celular los comentarios suben en un panel sobre el video, como en Facebook; en computadora van al lado.
  const panel = useRef(null);
  const showComments = () => (matchMedia('(max-width: 760px)').matches ? panel.current.showPopover() : panel.current.scrollIntoView({ behavior: 'smooth' }));
  useEffect(() => { // viene de un aviso: se abre y muestra ese comentario
    if (!focus) return;
    showComments();
    panel.current.querySelector('.focused')?.scrollIntoView({ block: 'nearest' });
  }, []);
  return (
    <div className="watch">
      <div className="stack">
        {/* En el celular el usuario y los botones van encima del video, para verlos sin bajar. */}
        <div className="reel stack">
          <div className="player vertical amb" style={amb(v.thumbnailUrl)}><video ref={video} src={videoSrc(v.playbackUrl, quality)} poster={v.thumbnailUrl} controls autoPlay loop playsInline muted onLoadedMetadata={(e) => { if (resumeAt.current) { e.target.currentTime = resumeAt.current; resumeAt.current = 0; } }} />
            {videoSrc(v.playbackUrl, 360) !== v.playbackUrl && (
              <select className="quality" aria-label="Calidad del video" value={quality} onChange={(e) => pickQuality(e.target.value)}>
                {Object.keys(QUALITIES).map((q) => <option key={q} value={q}>{q}p</option>)}
                <option value="">Original</option>
              </select>
            )}
          </div>
          <div className="row author">
            <Avatar user={v.owner} />
            <Link to={'/u/' + v.owner.username} className="grow"><b>{v.owner.displayName || '@' + v.owner.username}</b><div className="muted">{v.caption || ''}</div></Link>
          </div>
          <Reactions target="video" id={v.id} initial={{ liked: v.likedByMe, likes: v.likeCount }} url={`${ORIGIN}/v/${v.id}`}
            onShare={() => api(`/videos/${v.id}/share`, { body: {} }).catch(() => {})}>
            {!v.commentsOff && <button type="button" aria-label="Ver opiniones" onClick={showComments}><Ico name="comment" /><span className="num">{v.commentCount ?? list.length}</span></button>}
          </Reactions>
        </div>
        {v.featured && <button type="button" className="link featured" onClick={showComments}><b>Opinión destacada:</b> «{v.featured.body}» <span className="muted">@{v.featured.user.username}</span></button>}
        {(v.products || []).map((p) => (
          <div key={p.id} className="card"><div className="row">
            <Img url={imageOf(p)} className="mini" /><div className="grow"><b>{p.title}</b><div className="price">{soles(p.price)}</div></div>
            <HoldButton p={p} label="Separar 30 min" send={(option) => hold('/holds', { productId: p.id, ...(option && { option }) })} />
          </div></div>
        ))}
      </div>
      <dialog className="chat comments" popover="auto" ref={panel} aria-labelledby="comentarios-titulo">
        <div className="row comments-head">
          <h3 id="comentarios-titulo" className="grow">Opiniones</h3>
          <button type="button" className="close" aria-label="Cerrar opiniones" onClick={() => panel.current.hidePopover()}>✕</button>
        </div>
        <div className="row chips comment-views">
          {VIEWS.map(([key, label, params]) => (
            <Btn key={key} aria-pressed={view === key} onClick={async () => {
              const r = await api(`/videos/${v.id}/comments?${query(params)}`);
              setList(r.items || r);
              setView(key);
            }}>{label}</Btn>
          ))}
        </div>
        <div className="errors" />
        <div className="lines"><div className="stack">
          {!list.length && <p className="muted">{view === 'buyers' ? 'Todavía no opina nadie que haya comprado.' : 'Sé la primera persona en opinar.'}</p>}
          {list.map((c) => {
            const replies = c.replies || [], shown = open[c.id] ? replies : replies.slice(0, 1);
            return (
              <Fragment key={c.id}>
                {comment(c)}
                {replies.length > 0 && <div className="replies stack">
                  {shown.map(comment)}
                  {replies.length > shown.length && <button type="button" className="link" onClick={() => setOpen((o) => ({ ...o, [c.id]: true }))}>Ver {replies.length - shown.length} respuestas más</button>}
                </div>}
              </Fragment>
            );
          })}
        </div></div>
        {v.commentsOff ? <p className="muted">Las opiniones están desactivadas.</p> : (
          <>
            {to && <Replying who={author(to)} cancel={() => setTo(null)} />}
            {!to && v.products?.length > 0 && <div className="row chips comment-topics" aria-label="¿Sobre qué opinas?">
              {Object.entries(TOPICS).map(([key, label]) => <button type="button" key={key} aria-pressed={topic === key} onClick={() => setTopic(topic === key ? null : key)}>{label}</button>)}
            </div>}
            <p className="muted rules">Aquí tu opinión no se censura. Eso sí: sin insultos, sin amenazas y sin odio.</p>
            <Form className="compose" submit={to ? 'Responder' : 'Publicar'} onSubmit={async (d, f) => {
              const c = await api(`/videos/${v.id}/comments`, { body: { ...d, ...(to ? { replyToId: to.id } : topic && { topic }) } });
              if (c.parentId) {
                setList((l) => l.map((x) => (x.id === c.parentId ? { ...x, replies: [...(x.replies || []), c] } : x)));
                setOpen((o) => ({ ...o, [c.parentId]: true }));
              } else setList((l) => [c, ...l]);
              setTo(null);
              setTopic(null);
              f.reset();
            }}><input name="body" placeholder={to ? 'Escribe tu respuesta' : 'Escribe tu opinión'} aria-label="Opinión" required maxLength={500} /></Form>
          </>
        )}
      </dialog>
    </div>
  );
}

/** Caja de chat de un LIVE: baja sola y guarda los últimos 100 mensajes. */
export function useChatLines() {
  const [lines, setLines] = useState([]);
  const box = useRef(null);
  const count = useRef(0);
  const say = (who, text, m) => setLines((l) => [...l, { key: count.current++, who, text, id: m?.id, uid: m?.user?.id, quote: m?.replyTo }].slice(-100));
  const message = (m) => say(m.user.username, m.body, m);
  // Un mensaje moderado se va, y también las citas de él.
  const remove = ({ id }) => setLines((l) => l.filter((x) => x.id !== id).map((x) => (x.quote?.id === id ? { ...x, quote: null } : x)));
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [lines]);
  return { lines, box, say, message, remove };
}

export const Replying = ({ who, cancel }) => (
  <div className="row replying"><span className="grow muted">Respondiendo a <b>@{who}</b></span><button type="button" className="link" aria-label="Cancelar respuesta" onClick={cancel}>✕</button></div>
);

export const ChatLine = ({ m, reply, color, className, erase, kick }) => (
  <p>
    {m.quote && <span className="quote muted">@{m.quote.username}: {m.quote.body}</span>}
    <b className={className} style={{ color }}>{m.who}</b>{m.text}
    {reply && m.id && <button type="button" className="link reply" aria-label={`Responder a ${m.who}`} title="Responder" onClick={() => reply(m)}>↩</button>}
    {erase && m.id && <button type="button" className="link reply" onClick={() => erase(m)}>Borrar</button>}
    {kick && m.uid && <button type="button" className="link reply bad" onClick={() => kick(m)}>Sacar</button>}
  </p>
);

export function Live() {
  const { id } = useParams();
  const early = useRef(null);
  // Detalle, chat y permiso de video salen a la vez.
  const [data, wait] = useLoad(async () => {
    early.current ??= api(`/lives/${id}/token`, { body: {} });
    early.current.catch(() => {}); // si falla, se ve al conectar
    const [l, history] = await Promise.all([api('/lives/' + id), api(`/lives/${id}/chat`)]);
    return { l, history };
  }, 'live');
  if (wait) return wait;
  return <LiveView id={id} l={data.l} history={data.history} early={early.current} />;
}

function Offer({ offer }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!offer) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [offer]);
  const left = offer ? Math.max(0, Math.round((new Date(offer.endsAt) - now) / 1000)) : 0;
  return left > 0 && (
    <div className="card offer">
      <b className="warn">Oferta relámpago</b><div>{offer.product.title} a {soles(offer.offerPrice)}. Quedan {offer.unitsLeft}.</div>
      <span className="price warn">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
    </div>
  );
}

/** La publicidad del LIVE, como en la app: se pregunta cada 10 s; si falla, el LIVE sigue igual. */
function LiveAd({ id, hold }) {
  const [ad, setAd] = useState(null);
  useEffect(() => {
    const load = () => api(`/ads/live/${id}`).then((r) => setAd(r.ad), () => {});
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [id]);
  return ad && (
    <div className="card ad"><div className="row">
      <Img url={ad.image} className="mini" />
      <div className="grow"><span className="muted">Publicidad · {ad.brand}</span><div><b>{ad.title}</b></div><div className="price">{soles(ad.price)}</div></div>
      <HoldButton key={ad.productId} p={ad} label={ad.stock === 0 ? 'Agotado' : 'Separar'} send={(option) => hold(`/lives/${id}/hold`, { productId: ad.productId, ...(option && { option }) })} />
    </div></div>
  );
}

const REPORT_REASONS = { COPYRIGHT: 'Derechos de autor', SEXUAL_CONTENT: 'Contenido sexual', MINOR_SAFETY: 'Pone en riesgo a un menor', VIOLENCE: 'Violencia o armas', HATE: 'Odio o discriminación', HARASSMENT: 'Acoso', SCAM: 'Estafa o fraude', ILLEGAL_GOODS: 'Venta de productos ilegales', SPAM: 'Spam', OTHER: 'Otro motivo' };

function ReportLive({ id }) {
  const go = useNavigate();
  const box = useRef(null);
  return (
    <details ref={box}>
      <summary className="btn">Denunciar</summary>
      <Form className="stack card" submit="Enviar denuncia" onSubmit={async (d) => {
        if (!session.access) return void go('/entrar');
        await api('/reports', { body: { targetType: 'LIVE', targetId: id, reason: d.reason, ...(d.details && { details: d.details }) } });
        box.current.open = false;
        toast('Gracias. Revisaremos este LIVE.');
      }}>
        <select name="reason" aria-label="Motivo">{Object.entries(REPORT_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input name="details" maxLength={1000} placeholder="Detalles (opcional)" aria-label="Detalles" />
      </Form>
    </details>
  );
}

/** «Unirme»: la comunidad de quien transmite, si tiene una. */
function Join({ hostId }) {
  const [slug, setSlug] = useState(null);
  // ponytail: busca en la lista de comunidades; si crece y se pagina, que el detalle del LIVE traiga el enlace.
  useEffect(() => { api('/communities').then((r) => setSlug((r.items || r).find((c) => c.owner?.id === hostId)?.slug), () => {}); }, [hostId]);
  return slug && <Link className="btn primary" to={'/c/' + slug}>Unirme</Link>;
}

function LiveView({ id, l, history, early }) {
  const hold = useHold();
  const video = useRef(null);
  const socket = useRef(null);
  const { lines, box, say, message, remove } = useChatLines();
  const [to, setTo] = useState(null);
  const [note, setNote] = useState(l.status === 'LIVE' ? 'Conectando…' : 'Este LIVE no está al aire.');
  const [viewers, setViewers] = useState(l.viewers);
  const [muted, setMuted] = useState(false);
  const [showcase, setShowcase] = useState(l.showcase);
  const [offer, setOffer] = useState(l.offer);
  const [hearts, setHearts] = useState([]);
  const spawn = () => setHearts((h) => [...h.slice(-19), { key: Math.random(), x: Math.random() * 40 }]);
  const love = () => { spawn(); if (session.access) socket.current?.emit('heart', { liveId: id }); };
  const [vertical, setVertical] = useState(false); // en el celular, un video parado agranda el marco

  useEffect(() => {
    history.forEach(message);
    if (l.status !== 'LIVE') return;
    let gone = false, room;
    (async () => {
      const s = await socketTo('/live');
      if (gone) return s.disconnect();
      socket.current = s;
      s.on('connect', () => s.emit('join', { liveId: id }));
      s.on('chat', message);
      s.on('chat_removed', remove);
      s.on('heart', spawn);
      s.on('showcase', setShowcase);
      s.on('offer', setOffer);
      s.on('viewers', (d) => setViewers(d.viewers));
      s.on('held', (d) => say('Ventigo', `Alguien separó ${d.title}. Quedan ${d.stock}.`));
      s.on('stock', async () => setShowcase((await api('/lives/' + id)).showcase));
      s.on('ended', () => { setNote('El LIVE terminó.'); video.current.srcObject = null; room?.disconnect(); });
      try {
        const [{ Room, RoomEvent }, t] = await Promise.all([livekit(), early]);
        if (gone) return;
        room = new Room({ adaptiveStream: true });
        room.on(RoomEvent.TrackSubscribed, (track) => {
          track.attach(video.current);
          setNote('');
          if (track.kind === 'audio') setMuted(video.current.muted);
        });
        await room.connect(t.url, t.token);
        if (gone) return room.disconnect();
        await room.startAudio().catch(() => { video.current.muted = true; setMuted(true); });
        if (!room.remoteParticipants.size) setNote('Esperando la cámara…');
      } catch (x) {
        setNote(x.message || 'No se pudo conectar el video.');
      }
    })();
    return () => { gone = true; socket.current?.disconnect(); room?.disconnect(); };
  }, []);

  const onAck = (r) => {
    if (r?.ok === false) return toast(r.error || 'No se pudo enviar.');
    const s = r?.hold?.status;
    if (s === 'HELD') toast('Es tuyo. Págalo desde tu Bolsa.');
    else if (s === 'NEEDS_OPTION') toast('Elige la talla en el producto y toca Separar.');
    else if (s === 'SOLD_OUT') toast('Se agotó.');
  };
  return (
    <div className="watch viewer">
      <div className="stack">
        <div className={vertical ? 'player vertical' : 'player'}>
          <video ref={video} autoPlay playsInline onDoubleClick={love} onResize={(e) => setVertical(e.target.videoHeight > e.target.videoWidth)} />
          <div style={{ position: 'absolute' }}>{note && <p className="muted">{note}</p>}</div>
          {l.status === 'LIVE' && <span className="tag live tl">En vivo</span>}
          <span className="tag tr">{viewers} mirando</span>
          {muted && <button type="button" className="tag bl" onClick={() => { video.current.muted = false; setMuted(false); }}>Activar sonido</button>}
          <div className="hearts" aria-hidden="true">{hearts.map((h) => <span key={h.key} style={{ right: h.x }} onAnimationEnd={() => setHearts((all) => all.filter((x) => x.key !== h.key))}>❤</span>)}</div>
          {l.status === 'LIVE' && <button type="button" className="tag br" aria-label="Enviar corazón" onClick={love}>❤</button>}
        </div>
        <div className="row about">
          <Avatar user={l.host} />
          <div className="grow"><h2>{l.title}</h2><Link className="muted" to={l.store ? '/t/' + l.store.slug : '/u/' + l.host.username}>{l.store?.name || '@' + l.host.username}</Link></div>
          <Join hostId={l.host.id} />
          {session.access && <Btn onClick={async () => { await api(`/users/${l.host.id}/follow`, { method: 'POST' }); toast('Ahora sigues a @' + l.host.username); }}>Seguir</Btn>}
        </div>
        <div className="actions">
          <Reactions target="live" id={id} save={false} />
          <ReportLive id={id} />
        </div>
        {l.isHost && <Link className="btn hot" to="/estudio">Es tu LIVE: abrir mi panel</Link>}
        {l.description && <p className="desc">{l.description}</p>}
        <Offer offer={offer} />
        {l.status === 'LIVE' && <LiveAd id={id} hold={hold} />}
        <div className="shelf">
          {showcase.map((p) => (
            <div key={p.id} className="card"><div className="row">
              <Img url={imageOf(p)} className="mini" />
              <div className="grow"><b>{p.code ?? ''} {p.title}</b><div className="price">{soles(p.price)}</div><div className="muted">{p.stock} en stock</div></div>
              <HoldButton p={p} send={(option) => hold(`/lives/${id}/hold`, { productId: p.id, ...(option && { option }) })} />
            </div></div>
          ))}
        </div>
      </div>
      <aside className="chat">
        <h3>Chat en vivo</h3>
        {l.settings.showChat
          ? <div ref={box} className="lines" aria-live="polite">{lines.map((m) => <ChatLine key={m.key} m={m} color={colorOf(m.who)} reply={session.access && l.status === 'LIVE' ? setTo : null} />)}</div>
          : <p className="muted grow">El chat está oculto en este LIVE.</p>}
        {to && <Replying who={to.who} cancel={() => setTo(null)} />}
        {session.access ? (
          <Form className="row" submit="Enviar" onSubmit={(d, f) => { socket.current?.emit('chat', { liveId: id, body: d.body, ...(to && { replyToId: to.id }) }, onAck); setTo(null); f.reset(); }}>
            <input name="body" maxLength={200} required aria-label="Mensaje del chat" placeholder={l.settings.commentToHold && l.mode === 'COMMERCE' ? `Comenta «${l.settings.keyword || 'mío'}» para separar` : 'Di algo'} />
          </Form>
        ) : <Link to="/entrar" className="btn primary">Entra para comentar</Link>}
      </aside>
    </div>
  );
}

export function Product() {
  const { id } = useParams();
  const [data, wait] = useLoad(async () => {
    allCategories().catch(() => {});
    const p = await api('/products/' + id);
    return { p, categories: await productCategories(p) };
  }, 'product');
  if (wait) return wait;
  return <ProductView {...data} />;
}

function ProductView({ p, categories }) {
  const hold = useHold();
  const go = useNavigate();
  const [shot, setShot] = useState(0);
  const pick = useRef(null);
  const category = categories.find((c) => c.id === p.categoryId);
  const photos = (p.images || []).map((x) => x?.url || x);
  const s = p.store;
  const options = p.options || [];
  const delivery = s?.deliveryFee != null && `${soles(s.deliveryFee)}${s.deliveryArea ? `, ${s.deliveryArea}` : ''}`;
  const shipping = s?.shippingFee != null && soles(s.shippingFee);
  const stock = p.stock ? `${p.stock} disponibles` : 'Agotado';
  // La descripción de la vendedora, una viñeta por línea.
  const points = (p.description || '').split('\n').map((x) => x.replace(/^[\s•*-]+/, '').trim()).filter(Boolean);
  const specs = (title, rows) => {
    const shown = rows.filter(([, v]) => v);
    return shown.length > 0 && (
      <div className="stack"><h3>{title}</h3><table className="specs"><tbody>{shown.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table></div>
    );
  };
  const buy = async (now) => {
    const option = pick.current?.value;
    await hold('/holds', { productId: p.id, ...(option && { option }) });
    if (now && session.access) go('/bolsa');
  };
  const bullets = (list) => <ul>{list.map((x, i) => <li key={i}>{x}</li>)}</ul>;
  return (
    <>
      <div className="row crumbs">
        <Link to="/productos">Tienda</Link>{category && <>›<Link to={'/productos?' + query({ categoryId: category.id })}>{category.name}</Link></>}
      </div>
      <div className="pdp">
        <div className="gallery">
          {photos.length > 1 && <div className="minis">{photos.map((u, i) => (
            <button key={u} type="button" className="pick" aria-label={`Ver foto ${i + 1}`} aria-current={i === shot ? 'true' : undefined} onClick={() => setShot(i)}><Img url={u} className="mini" /></button>
          ))}</div>}
          <div className="thumb square amb" style={amb(photos[shot])}><Photo url={photos[shot]} alt={p.title} w={1200} eager /></div>
        </div>
        <div className="stack">
          {s && <Link className="row" to={'/t/' + s.slug}>{s.logoUrl && <Img url={s.logoUrl} className="avatar" />}<b>Visita la tienda {s.name}</b></Link>}
          <h1>{p.title}</h1>
          {p.rating && <span><b className="warn">★ </b>{p.rating.average.toFixed(1)} ({p.rating.count})</span>}
          <span className="price big">{soles(p.price)}</span>
          <Reactions key={p.id} target="product" id={p.id} />
          {options.length > 0 && <label>{p.variantGroups?.map((g) => g.name).join(' / ') || 'Talla o variante'}<select ref={pick} name="option">{options.map((o) => <option key={o}>{o}</option>)}</select></label>}
          {points.length > 0 && <>
            <h3>Lo que tienes que saber de este producto</h3>{bullets(points.slice(0, 5))}
            {points.length > 5 && <details><summary>Ver {points.length - 5} más</summary>{bullets(points.slice(5))}</details>}
          </>}
        </div>
        <div className="card buy">
          {delivery && <div><b>Delivery </b>{delivery}</div>}
          {shipping && <div><b>Envío a provincia </b>{shipping}</div>}
          <b className={p.stock ? 'ok' : 'bad'}>{stock}</b>
          <Btn className="hot" disabled={p.stock === 0} onClick={() => buy(true)}>Comprar ahora</Btn>
          <Btn disabled={p.stock === 0} onClick={() => buy(false)}>Separar 30 min</Btn>
          {s && <>
            <Link className="row" to={'/t/' + s.slug}>{s.logoUrl && <Img url={s.logoUrl} className="mini" />}<div className="grow"><div className="muted">Lo vende la tienda</div><b>{s.name}</b><div className="muted">{s.district || ''}</div></div></Link>
            <Link className="btn" to={'/t/' + s.slug}>Ir a la tienda</Link>
          </>}
        </div>
      </div>
      <h2>Características del producto</h2>
      <div className="cols">
        {specs('Características principales', [['Categoría', category?.name], ['Colección', p.collection],
          ...(p.variantGroups?.length ? p.variantGroups.map((g) => [g.name, g.values.join(', ')]) : [['Tallas o variantes', options.join(', ')]])])}
        {specs('Venta y entrega', [['Disponibles', stock], ['Distrito', s?.district], ['Delivery', delivery], ['Envío a provincia', shipping]])}
      </div>
    </>
  );
}

export function StorePage() {
  const { slug } = useParams();
  const [data, wait] = useLoad(() => Promise.all([api('/stores/' + encodeURIComponent(slug)), api(`/stores/${encodeURIComponent(slug)}/reviews`).catch(() => [])]), 'store');
  if (wait) return wait;
  return <StoreView s={data[0]} reviews={data[1]} />;
}

function StoreView({ s, reviews }) {
  const go = useNavigate();
  const [following, setFollowing] = useState(!!s.following);
  const [faq, setFaq] = useState(null);
  const [collection, setCollection] = useState(null);
  const profile = s.profile || {};
  const badges = s.badges || {};
  const color = /^#[0-9a-f]{6}$/i.test(s.themeColor) ? s.themeColor : '#D6006A';
  const tap = (kind) => api(`/stores/${s.slug}/tap`, { body: { kind } }).catch(() => {}); // solo informativo
  // La dueña no se escribe a sí misma. El toque se sigue contando como «whatsapp», así no se pierde el historial de la tienda.
  const chat = (label, className) => s.owner?.id && s.owner.id !== session.user?.id && <ChatButton className={className} userId={s.owner.id} draft={chatDraft(profile.waTemplate)} onUse={() => tap('whatsapp')}>{label}</ChatButton>;

  const money = (v) => (Number(v) === 0 ? 'gratis' : soles(v));
  const delivery = [s.deliveryFee != null && `Delivery ${s.deliveryArea || ''} ${money(s.deliveryFee)}`.replace('  ', ' '),
    s.shippingFee != null && `Envío a provincia ${money(s.shippingFee)}`, s.pickup && 'Recojo en tienda'].filter(Boolean).join(' · ');
  const hours = profile.hours;
  const now = hours && openNow(hours);
  const info = [
    ['Pagos', s.pays?.length > 0 && <div className="row">{s.pays.map((m) => <span key={m} className="pill">{METHODS[m] || m}</span>)}</div>],
    ['Entrega', delivery],
    ['Horario', hours && <div>{daysLabel(hours.days)} {hourLabel(hours.open)}–{hourLabel(hours.close)}<div className={now.open ? 'ok' : 'muted'}>{now.label}</div></div>],
    ['Cambios', profile.returns],
    ['Distrito', s.district],
    ['Atiende', s.owner?.username && <Link to={'/u/' + s.owner.username}>@{s.owner.username}</Link>],
  ].filter(([, v]) => v);
  const faqs = s.faq || [];
  const open = faqs.find((f) => f.id === faq);
  const products = s.products || [];
  const list = collection == null ? products : products.filter((p) => p.collection === collection);
  const sales = [s.rating?.count ? `★ ${s.rating.average.toFixed(1)} · ${s.rating.count} reseña${s.rating.count === 1 ? '' : 's'}` : 'Tienda nueva · sin reseñas',
    s.followers != null && `${s.followers} seguidores`].filter(Boolean).join(' · ');
  return (
    <div className="shop" style={{ '--shop': color }}>
      <header className="shop-head">
        <div className="cover">{s.coverUrl && <Img url={s.coverUrl} />}</div>
        <div className="shop-id">
          {s.logoUrl ? <Img url={s.logoUrl} className="shop-logo" alt={s.name} /> : <span className="shop-logo" aria-hidden="true">{s.name.slice(0, 2).toUpperCase()}</span>}
          <div className="grow">
            <h1>{s.name}{badges.verified && <span className="verified" title="Tienda verificada" role="img" aria-label="Tienda verificada">✓</span>}</h1>
            <div className="muted">{sales}</div>
            <div className="row">
              {badges.sales > 0 && <span className="pill ok">{badges.sales} ventas</span>}
              {badges.fastPay && <span className="pill ok">Confirma pagos rápido</span>}
              {badges.since && <span className="pill">Vende desde {new Date(badges.since + '-15').toLocaleDateString('es-PE', { month: 'short', year: 'numeric' })}</span>}
            </div>
          </div>
          <div className="row">
            {/* La dueña no se sigue a sí misma. */}
            {s.owner?.id !== session.user?.id && <Btn className={following ? '' : 'shop-main'} onClick={async () => {
              if (!session.access) return void go('/entrar');
              await api(`/users/${s.owner.id}/follow`, { method: following ? 'DELETE' : 'POST' });
              setFollowing(!following);
            }}>{following ? 'Siguiendo' : 'Seguir'}</Btn>}
            {chat('Mensaje')}
            <Share />
          </div>
        </div>
      </header>
      <div className="shop-body">
        <aside className="stack">
          {(s.description || info.length > 0) && <div className="card"><h3>Información</h3>{s.description && <p>{s.description}</p>}
            {info.map(([k, v]) => <div key={k} className="info"><span className="muted">{k}</span><div>{v}</div></div>)}</div>}
          {faqs.length > 0 && <div className="card"><h3>Preguntas rápidas</h3>
            <div className="row chips">{faqs.map((f) => (
              <button key={f.id} type="button" aria-pressed={f.id === faq} onClick={() => { setFaq(f.id === faq ? null : f.id); if (f.id !== faq) tap('faq:' + f.id); }}>{f.q}</button>
            ))}</div>
            <div className="card" hidden={!open} aria-live="polite">
              {open && <><span className="muted">{s.name} · respuesta automática</span><div>{open.a}</div>{chat('¿No es lo que buscabas? Escríbele', 'muted')}</>}
            </div>
          </div>}
          {reviews.length > 0 && <div className="card"><h3>Reseñas</h3>{reviews.slice(0, 5).map((r, i) => (
            <div key={i} className="info one"><b>{'★'.repeat(r.rating)}<span className="muted"> {r.buyer.displayName}</span></b>{r.comment && <div>{r.comment}</div>}<Link className="muted" to={'/p/' + r.product.id}>{r.product.title}</Link></div>
          ))}</div>}
        </aside>
        <div className="stack">
          {s.live && <Link className="card row shop-live" to={'/live/' + s.live}><span className="pill live">EN VIVO</span><b className="grow">Está vendiendo en vivo ahora</b><b>Entrar ›</b></Link>}
          {s.featured?.length > 0 && <><h2>★ Destacados</h2><div className="featured">{s.featured.map(productCard)}</div></>}
          <h2>Todos los productos</h2>
          {s.collections?.length > 0 && <div className="row chips">{[{ name: null, count: products.length }, ...s.collections].map((c) => (
            <button key={c.name ?? ''} type="button" aria-pressed={c.name === collection} onClick={() => setCollection(c.name)}>{c.name ?? 'Todo'} {c.count}</button>
          ))}</div>}
          {products.length ? <div className="grid tall">{list.map(productCard)}</div> : <Empty text="Esta tienda todavía no tiene productos." />}
        </div>
      </div>
    </div>
  );
}

export function Bag() {
  const [groups, wait] = useLoad(() => api('/holds'), 'bag');
  if (wait) return wait;
  return (
    <>
      <h1>Tu Bolsa</h1>
      {!groups.length && <Empty text="No tienes nada separado."><Link className="btn primary" to="/explorar">Buscar productos</Link></Empty>}
      {/* Si cambia lo que hay dentro, cambia la clave: es otro pedido. */}
      {groups.map((g) => <BagStore key={g.holds.map((x) => x.id).join()} g={g} />)}
    </>
  );
}

// Las tres listas y, a provincia, la agencia Shalom más cercana al distrito.
let allPlaces; // casi no cambia: se pide una vez por visita
function PlaceFields({ shipping }) {
  const [tree, setTree] = useState({});
  const [dep, setDep] = useState('');
  const [prov, setProv] = useState('');
  const [code, setCode] = useState('');
  const [found, setFound] = useState([code, []]);
  useEffect(() => {
    (allPlaces ??= api('/ubigeo')).then(setTree, (x) => { allPlaces = null; toast(x.message); });
  }, []);
  useEffect(() => {
    let gone = false;
    if (shipping && code) api('/agencies?ubigeo=' + code).then((list) => !gone && setFound([code, list]), (x) => toast(x.message));
    return () => { gone = true; };
  }, [shipping, code]);
  const list = found[0] === code ? found[1] : [];
  const choose = (label, names) => [['', label], ...names];
  return (
    <>
      <Select label="Departamento" value={dep} onChange={(e) => { setDep(e.target.value); setProv(''); setCode(''); }} options={choose('Elige', Object.keys(tree).map((d) => [d, d]))} />
      <Select label="Provincia" value={prov} onChange={(e) => { setProv(e.target.value); setCode(''); }} options={choose('Elige', Object.keys(tree[dep] || {}).map((p) => [p, p]))} />
      <Select label="Distrito" name="ubigeo" value={code} onChange={(e) => setCode(e.target.value)} options={choose('Elige', tree[dep]?.[prov] || [])} />
      {shipping && <>
        <Select label="Courier" options={[['Shalom', 'Shalom']]} />
        <Select key={code} label="Agencia Shalom cercana (ahí recoges)" name="agencyId"
          options={list.length ? list.map((a) => [a.id, `${a.name} · ${a.sameDistrict ? 'en tu distrito' : `a ${a.km} km`} · ${a.address}`]) : [['', code ? 'Buscando agencias…' : 'Primero elige tu distrito']]} />
      </>}
    </>
  );
}

function BagStore({ g }) {
  const go = useNavigate();
  const { reload } = useApp();
  const [key] = useState(() => crypto.randomUUID()); // misma clave si se toca dos veces: un solo pedido
  const ways = [g.store.pickupAddress && 'PICKUP', g.store.deliveryFee != null && 'DELIVERY', g.store.shippingFee != null && 'SHIPPING'].filter(Boolean);
  const [how, setHow] = useState(ways[0]);
  return (
    <div className="cols">
      <div className="stack">
        <h2>{g.store.name}</h2>
        {g.holds.map((x) => (
          <div key={x.id} className="card"><div className="row">
            <Img url={imageOf(x.product)} className="mini" />
            <div className="grow"><b>{x.product.title + (x.option ? ` (${x.option})` : '')}</b><div className="price">{soles(x.unitPrice)}</div><div className="muted">Vence {when(x.expiresAt)}</div></div>
            <Btn onClick={async () => { await api('/holds/' + x.id, { method: 'DELETE' }); reload(); }}>Quitar</Btn>
          </div></div>
        ))}
      </div>
      <div className="card">
        <h3>Total {soles(g.total)}</h3>
        <Form submit="Continuar al pago" onSubmit={async (d) => {
          const delivery = ways.length ? {
            method: d.how,
            ...(d.how !== 'PICKUP' && { address: { name: d.name, phone: d.phone, line: d.line, ubigeo: d.ubigeo, ...(d.how === 'SHIPPING' && { agencyId: Number(d.agencyId) || undefined }), ...(d.reference && { reference: d.reference }) } }),
          } : undefined;
          const order = await api('/orders', { body: { storeId: g.store.id, ...(g.branch && { branchId: g.branch.id }), method: d.method, idempotencyKey: key, ...(delivery && { delivery }), ...(d.couponCode && { couponCode: d.couponCode }) } });
          go('/pedido/' + order.id);
        }}>
          {ways.length > 0 && <Select label="Entrega" name="how" value={how} onChange={(e) => setHow(e.target.value)} options={ways.map((w) => [w, DELIVERY[w]])} />}
          <div className="stack" hidden={!ways.length || how === 'PICKUP'}>
            <Field label="Quién recibe" name="name" /><Field label="Celular" name="phone" /><Field label="Dirección" name="line" />
            <PlaceFields shipping={how === 'SHIPPING'} /><Field label="Referencia (opcional)" name="reference" />
          </div>
          <Select label="Pagar con" name="method" options={g.methods.map((m) => [m, METHODS[m]])} />
          {g.hasCode && <Field label="Cupón" name="couponCode" />}
        </Form>
      </div>
    </div>
  );
}

export function Order() {
  const { id } = useParams();
  const { reload } = useApp();
  const [o, wait] = useLoad(() => api('/orders/' + id), 'order');
  if (wait) return wait;
  // El aviso de un pedido nuevo le llega a la tienda: su lugar es Mi tienda.
  if (session.user && o.buyer && o.buyer.id !== session.user.id) return <Navigate to="/tienda" replace />;
  const pay = o.payTo || {};
  const to = { YAPE: [pay.yapeNumber, pay.yapeName], PLIN: [pay.plinNumber, pay.plinName], TRANSFER: [pay.bankAccount, [pay.bankName, pay.bankHolder].filter(Boolean).join(', ')] }[o.paymentMethod] || [];
  const last = o.paymentAttempts?.[0];
  return (
    <>
      <h1>Pedido en {o.store.name}</h1>
      <div className="row"><Status s={o.status} /><span className="muted">{when(o.createdAt)}</span>{o.trackingCode && <span>Seguimiento: {o.trackingCode}</span>}</div>
      <div className="cols">
        <div className="card">
          {o.items.map((i, n) => <div key={n} className="row"><span className="grow">{i.quantity} × {i.titleSnapshot}{i.option ? ` (${i.option})` : ''}</span><b>{soles(i.lineTotal)}</b></div>)}
          {Number(o.shippingFee) > 0 && <div className="row"><span className="grow">Envío</span><b>{soles(o.shippingFee)}</b></div>}
          <div className="row"><span className="grow">Total</span><span className="price">{soles(o.total)}</span></div>
          {o.shippingAddress?.agency && <p className="muted">Recoge en la agencia {o.shippingAddress.courier}: {o.shippingAddress.agency}</p>}
        </div>
        {o.status === 'PENDING_PAYMENT' && (
          <div className="card">
            <h3>Paga por {METHODS[o.paymentMethod]}</h3><span className="price">{to[0] || ''}</span><span className="muted">{to[1] || ''}</span>
            {last?.status === 'REJECTED' && <p className="bad">La tienda rechazó la captura anterior. Sube una nueva.</p>}
            {o.reservationExpiresAt && <p className="muted">Sube tu captura antes del {when(o.reservationExpiresAt)}</p>}
            <Form submit="Enviar captura" onSubmit={async (d) => {
              const receiptPublicId = await upload('receipt', d.file);
              await api(`/orders/${o.id}/receipt`, { body: { receiptPublicId, ...(d.operationCode && { operationCode: d.operationCode }) } });
              reload();
            }}>
              <Field label="Captura del pago" type="file" name="file" accept="image/*" required />
              <Field label="Número de operación (opcional)" name="operationCode" minLength={4} maxLength={30} />
            </Form>
            <Btn onClick={async () => { await api(`/orders/${o.id}/cancel`, { body: {} }); reload(); }}>Cancelar pedido</Btn>
          </div>
        )}
      </div>
    </>
  );
}

export function Orders() {
  const [list, wait] = useLoad(() => api('/orders'), 'orders');
  if (wait) return wait;
  return (
    <>
      <h1>Mis pedidos</h1>
      <Table head={['Tienda', 'Fecha', 'Total', 'Estado', '']} empty="Todavía no tienes pedidos."
        rows={list.map((o) => [o.id, o.store.name, when(o.createdAt), soles(o.total), <Status s={o.status} />, <Link className="btn" to={'/pedido/' + o.id}>Ver</Link>])} />
    </>
  );
}
