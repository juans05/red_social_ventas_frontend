// Piezas visibles que usan todas las pantallas.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, safe, sized, toast } from './core.js';

/** rev sube al guardar, entrar o salir: las pantallas vuelven a pedir sus datos sin borrarse. */
export const AppContext = createContext({ rev: 0, reload: () => {} });
export const useApp = () => useContext(AppContext);

/** Pide los datos de la pantalla. Mientras no hay nada devuelve el esqueleto o el error en `wait`. */
export function useLoad(load, shape) {
  const { rev } = useApp();
  const [data, setData] = useState();
  const [error, setError] = useState();
  const [again, setAgain] = useState(0);
  useEffect(() => {
    let gone = false;
    setError(undefined);
    load().then((d) => !gone && setData(() => d), (e) => { if (!gone) { console.error(e); setError(e); } });
    return () => { gone = true; };
  }, [rev, again]);
  const wait = error
    ? <div className="card"><p>{error.message}</p><button type="button" className="primary" onClick={() => { setData(undefined); setAgain((n) => n + 1); }}>Reintentar</button></div>
    : data === undefined ? <Skeleton shape={shape} /> : null;
  return [data, wait];
}

// Esqueleto con la forma de la página que viene, para que se note que está cargando.
const Bone = ({ w, h = 14, ratio, r, style }) => <div className="bone" style={{ width: w, height: ratio ? undefined : h, aspectRatio: ratio, borderRadius: r, flex: 'none', ...style }} />;
const many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const title = <Bone w={220} h={28} />;
const pills = (n) => <div className="row">{many(n, (i) => <Bone key={i} w={96} h={36} r={99} />)}</div>;
const lines = (n) => many(n, (i) => <Bone key={i} w={i % 2 ? '60%' : '90%'} />);
const person = (i, size = 48) => <div key={i} className="row"><Bone w={size} h={size} r="50%" /><div className="stack" style={{ flex: 1 }}>{lines(2)}</div></div>;
const boxes = (n, h = 90) => many(n, (i) => <Bone key={i} h={h} />);
const tall = <div className="grid tall">{many(10, (i) => <div key={i} className="stack"><Bone ratio="9/14" />{lines(2)}</div>)}</div>;
const square = <div className="grid tall">{many(10, (i) => <div key={i} className="stack"><Bone ratio="1" /><Bone /><Bone w="50%" h={20} /></div>)}</div>;
const wide = <div className="grid">{many(6, (i) => <div key={i} className="stack"><Bone ratio="16/9" />{lines(2)}</div>)}</div>;
const table = boxes(6, 52);
const stats = <div className="grid">{boxes(3)}</div>;
const bubbles = [40, 55, 30, 45].map((w, i) => <Bone key={i} w={w + '%'} h={44} style={{ alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />);
const watch = (video, className = 'watch') => (
  <div className={className}><div className="stack">{video}{title}{person(0, 40)}</div><div className="stack">{many(5, (i) => person(i, 34))}</div></div>
);

const SHAPES = {
  home: () => <><div className="row">{many(6, (i) => <Bone key={i} w={62} h={62} r="50%" />)}</div>{pills(3)}{tall}</>,
  explore: () => <>{title}{wide}{tall}</>,
  results: () => <>{title}<div className="grid">{many(3, (i) => person(i, 34))}</div>{square}</>,
  shop: () => <>{title}<Bone h={42} r={99} />{pills(5)}{square}</>,
  short: () => watch(<Bone ratio="9/14" style={{ width: 'min(100%, 380px)', alignSelf: 'center' }} />),
  live: () => watch(<Bone ratio="16/9" />, 'watch viewer'),
  product: () => <div className="pdp"><Bone ratio="1" /><div className="stack"><Bone h={28} /><Bone w="40%" h={36} />{lines(5)}</div><Bone h={280} /></div>,
  store: () => <div className="shop"><Bone ratio="16/5" /><Bone h={90} />{square}</div>,
  profile: () => <div className="profile"><div className="row" style={{ alignItems: 'flex-start', gap: 24 }}><Bone w={128} h={128} r="50%" /><div className="stack" style={{ flex: 1 }}>{title}{lines(3)}</div></div>{pills(3)}{tall}</div>,
  cards: () => square,
  mystore: () => <>{title}{pills(4)}{stats}{boxes(2, 120)}</>,
  table: () => <>{table}</>,
  orders: () => <>{title}{table}</>,
  order: () => <>{title}<Bone w={260} />{boxes(2, 150)}</>,
  bag: () => <>{title}{boxes(2, 180)}</>,
  form: () => <>{boxes(3, 150)}</>,
  studio: () => <>{title}{boxes(3, 110)}</>,
  communities: () => <>{title}{boxes(4, 112)}</>,
  community: () => <>{title}<Bone w="60%" />{boxes(3, 130)}</>,
  stats: () => <>{title}{stats}{table}</>,
  notices: () => <>{title}{boxes(5, 68)}</>,
  chat: () => (
    <div className="inbox">
      <div className="inbox-list">{title}<Bone h={42} r={99} />{pills(2)}{many(6, (i) => person(i))}</div>
      <div className="inbox-empty"><Bone w={200} h={24} /><Bone w={320} /></div>
    </div>
  ),
  messages: () => <>{bubbles}</>,
};

export function Skeleton({ shape }) {
  return <div className="stack" role="status" aria-label="Cargando">{(SHAPES[shape] || SHAPES.cards)()}</div>;
}

/** Botón que se bloquea mientras espera y muestra el error si falla. */
export function Btn({ onClick, disabled, children, ...props }) {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" {...props} disabled={busy || disabled} onClick={async (e) => {
      setBusy(true);
      try { await onClick(e); } catch (x) { toast(x.message); } finally { setBusy(false); }
    }}>{children}</button>
  );
}

/** Abre el chat de Ventigo con esa persona o tienda, con el mensaje ya escrito. */
export function ChatButton({ userId, draft, onUse, children = 'Mensaje', ...props }) {
  const go = useNavigate();
  return <Btn {...props} onClick={async () => { onUse?.(); const c = await api('/chats', { body: { userId } }); go('/chat/' + c.id, { state: { draft } }); }}>{children}</Btn>;
}

/** Formulario: recibe los campos ya leídos por nombre. */
export function Form({ children, submit, onSubmit, className = 'stack' }) {
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  return (
    <form className={className} onSubmit={async (e) => {
      e.preventDefault();
      if (sending.current) return;
      const f = e.currentTarget;
      sending.current = true;
      setBusy(true);
      try { await onSubmit(Object.fromEntries(new FormData(f)), f); } catch (x) { toast(x.message); } finally { sending.current = false; setBusy(false); }
    }}>
      {children}
      <button className="primary" disabled={busy}>{submit}</button>
    </form>
  );
}

export const Field = ({ label, ...props }) => <label>{label}<input {...props} /></label>;
export const Select = ({ label, options, ...props }) => (
  <label>{label}<select {...props}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
);

// `eager`: solo para lo que se ve al abrir la pantalla (cargarlo «lazy» lo retrasa).
/** Luz ambiental: la misma foto, difuminada, detrás de la imagen completa (clase .amb en app.css). */
export const amb = (url) => (safe(url) ? { '--amb': `url(${JSON.stringify(sized(url, 64))})` } : undefined);
export const Img = ({ url, className, alt = '', w, eager }) => (safe(url)
  ? <img src={sized(url, w)} className={className} alt={alt} decoding="async" loading={eager ? 'eager' : 'lazy'} />
  : <span className={className} role={alt ? 'img' : undefined} aria-label={alt || undefined} />);
export const Avatar = ({ user }) => (safe(user?.avatarUrl)
  ? <Img url={user.avatarUrl} className="avatar" />
  : <span className="avatar" aria-hidden="true">{(user?.displayName || user?.username || '?')[0].toUpperCase()}</span>);
export const Empty = ({ text, children }) => <div className="card"><p className="muted">{text}</p>{children}</div>;
export const Stat = ({ name, value }) => <div className="card"><span className="muted">{name}</span><span className="price">{value}</span></div>;
export const Table = ({ head, rows, empty }) => (rows.length
  ? <div className="scroll"><table>
    <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
    <tbody>{rows.map(([key, ...cells]) => <tr key={key}>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}</tbody>
  </table></div>
  : <Empty text={empty} />);
