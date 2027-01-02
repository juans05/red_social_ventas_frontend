// Cuenta: entrar, perfil, mi tienda, estudio, comunidades, publicidad, ganancias, avisos y chat.
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, useNavigate, useSearchParams, useParams, useLocation } from 'react-router';
import { api, toast, soles, when, imageOf, upload, socketTo, livekit, session, productCategories, allCategories, safe, DISTRICTS, ORIGIN } from './core.js';
import { useApp, useLoad, Btn, Form, Field, Select, Img, Avatar, Empty, Stat, Table, ChatButton, Skeleton } from './ui.jsx';
import { VideoCard, ProductCard, Status, ORDER_STATUS, useChatLines, ChatLine, Replying } from './buyer.jsx';

// Modal sobre la página en la que estabas; al cerrarlo, main.jsx vuelve a ella.
// La misma regla que exige el servidor.
const PASSWORD = { type: 'password', required: true, minLength: 8, maxLength: 50, autoComplete: 'new-password', pattern: '(?=.*[a-z])(?=.*[A-Z])(?=.*(\\d|[^A-Za-z0-9])).{8,50}', title: '8 caracteres o más, con mayúscula, minúscula y un número o símbolo' };

// Dos pasos: pedir el código al correo y usarlo para poner otra contraseña.
function Recover({ onBack }) {
  const [email, setEmail] = useState('');
  const send = (to) => api('/auth/forgot-password', { body: { email: to } });
  return (
    <div className="stack">
      {!email ? (
        <Form key="pedir" submit="Enviarme un código" onSubmit={async (d) => { await send(d.email); setEmail(d.email); }}>
          <p className="muted">Escribe tu correo y te enviamos un código de 6 dígitos. Después de 3 pedidos seguidos hay que esperar 2 horas.</p>
          <Field label="Correo" name="email" type="email" required autoComplete="email" />
        </Form>
      ) : (
        <Form key="cambiar" submit="Cambiar contraseña" onSubmit={async (d) => {
          if (d.password !== d.repeat) throw new Error('Las contraseñas no coinciden.');
          await api('/auth/reset-password', { body: { email, code: d.code, password: d.password } });
          onBack();
          toast('Contraseña cambiada. Entra con la nueva.');
        }}>
          <p className="muted">Si <b>{email}</b> tiene una cuenta, le llegó un código. Vence en 15 minutos; revisa también el spam.</p>
          <Field label="Código" name="code" required inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="one-time-code" />
          <Field label="Nueva contraseña" name="password" {...PASSWORD} />
          <Field label="Repite la contraseña" name="repeat" {...PASSWORD} />
          <button type="button" className="link" onClick={() => send(email).then(() => toast('Te enviamos otro código, salvo que haya pasado menos de un minuto o ya pidieras 3 (espera 2 horas).'), (x) => toast(x.message))}>Enviar otro código</button>
        </Form>
      )}
      <button type="button" className="link" onClick={onBack}>Volver a entrar</button>
    </div>
  );
}

export function LoginModal({ onClose }) {
  const [recover, setRecover] = useState(false);
  const dialog = useRef(null);
  const [tab, setTab] = useState(0);
  const [mfa, setMfa] = useState(false);
  const code = useRef(null);
  useEffect(() => { dialog.current.showModal(); dialog.current.querySelector('input').focus(); }, []);
  useEffect(() => { if (mfa) code.current.focus(); }, [mfa]);
  const enter = (r) => { session.save(r); dialog.current.close(); };
  const legal = (page, text) => <a href={`${ORIGIN}/legal/${page}`} target="_blank" rel="noopener"><u>{text}</u></a>;
  const show = (i) => { dialog.current.querySelector('.errors').replaceChildren(); setTab(i); };
  return (
    <dialog ref={dialog} className="auth" aria-label="Entra o crea tu cuenta" onClose={onClose} onClick={(e) => e.target === dialog.current && dialog.current.close()}>
      <div className="auth-head">
        <button type="button" className="auth-close" aria-label="Cerrar" onClick={() => dialog.current.close()}>✕</button>
        <img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" width="44" height="44" />
        <h2>Compra en vivo y sepáralo al toque</h2>
        <p>Sigue tiendas, comenta en los LIVE y paga con Yape o Plin.</p>
      </div>
      <div className="auth-body">
        {/* Una cosa a la vez: entrar o crear cuenta. */}
        <div className="auth-tabs" hidden={recover}>{['Entrar', 'Crear cuenta'].map((label, i) => <button key={label} type="button" aria-pressed={tab === i} onClick={() => show(i)}>{label}</button>)}</div>
        <div className="errors" role="alert" />
        {recover && <Recover onBack={() => { show(0); setRecover(false); }} />}
        <div hidden={recover || tab !== 0}>
          <Form submit="Entrar" onSubmit={async (d) => {
            try {
              enter(await api('/auth/login', { body: { email: d.email, password: d.password, ...(d.twoFactorCode && { twoFactorCode: d.twoFactorCode }) } }));
            } catch (x) {
              if (x.code === 'MFA_REQUIRED') setMfa(true);
              if (x.status === 401 && !x.code?.startsWith('MFA')) throw new Error('Correo o contraseña incorrectos.');
              throw x;
            }
          }}>
            <Field label="Correo" name="email" type="email" required autoComplete="email" />
            <Field label="Contraseña" name="password" type="password" required autoComplete="current-password" />
            <label hidden={!mfa}>Código de verificación en dos pasos<input ref={code} name="twoFactorCode" inputMode="numeric" autoComplete="one-time-code" /></label>
          </Form>
          <button type="button" className="link" onClick={() => { show(0); setRecover(true); }}>¿Olvidaste tu contraseña?</button>
        </div>
        <div hidden={recover || tab !== 1}>
          <Form submit="Crear cuenta" onSubmit={async (d) => {
            enter(await api('/auth/register', { body: { fullName: d.fullName, username: d.username, email: d.email, password: d.password, birthDate: d.birthDate, acceptTerms: true } }));
            toast('Te enviamos un código para verificar tu correo. Escríbelo en Perfil.');
          }}>
            <Field label="Nombre" name="fullName" required minLength={2} />
            <Field label="Usuario" name="username" required minLength={3} maxLength={30} pattern="[A-Za-z0-9._]+" />
            <Field label="Correo" name="email" type="email" required />
            <Field label="Contraseña" name="password" {...PASSWORD} />
            <Field label="Fecha de nacimiento (solo mayores de 18)" name="birthDate" type="date" required />
            <label className="check"><input type="checkbox" required /><span>Acepto los {legal('terminos', 'Términos')} y la {legal('privacidad', 'Política de privacidad')}</span></label>
          </Form>
        </div>
      </div>
    </dialog>
  );
}

/** Enlace público del perfil: la misma página que comparte la app. */
async function shareProfile(username) {
  const url = `${ORIGIN}/u/${encodeURIComponent(username)}`;
  if (navigator.share) return navigator.share({ title: '@' + username, url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  toast('Enlace copiado');
}

function EditProfile({ user, onClose }) {
  const { reload } = useApp();
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const keep = (changed) => localStorage.setItem('vg_user', JSON.stringify({ ...session.user, ...changed }));
  return (
    <dialog ref={dialog} className="auth editor" aria-labelledby="editar" onClose={onClose}>
      <div className="row"><h2 id="editar" className="grow">Editar perfil</h2><button type="button" aria-label="Cerrar" onClick={() => dialog.current.close()}>✕</button></div>
      <div className="errors" role="alert" />
      <label className="photo"><Avatar user={user} /><span className="btn">Cambiar foto</span>
        <input type="file" className="sr" accept="image/jpeg,image/png,image/webp" onChange={async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          try {
            toast('Subiendo foto…');
            keep(await api('/users/me/avatar', { method: 'PUT', body: { publicId: await upload('avatar', file) } }));
            reload();
          } catch (x) { toast(x.message); }
        }} />
      </label>
      <Form submit="Guardar" onSubmit={async (d) => {
        const changed = Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim()]).filter(([k, v]) => v !== (user[k] || '')));
        if (Object.keys(changed).length) keep(await api('/users/me', { method: 'PATCH', body: changed }));
        reload();
        dialog.current.close();
      }}>
        <Field label="Nombre" name="displayName" defaultValue={user.displayName} required maxLength={50} />
        <Field label="Usuario" name="username" defaultValue={user.username} required pattern="[a-zA-Z0-9_.]{3,30}" title="Entre 3 y 30 letras, números, punto o guion bajo" />
        <label>Biografía<textarea name="bio" rows={3} maxLength={300} defaultValue={user.bio || ''} /></label>
        <Field label="Enlace" name="website" defaultValue={user.website || ''} maxLength={200} placeholder="mitienda.com" />
      </Form>
    </dialog>
  );
}

function StoreTab({ slug }) {
  const [s, wait] = useLoad(() => api('/stores/' + encodeURIComponent(slug)), 'cards');
  if (wait) return wait;
  return s.products?.length ? <div className="grid tall">{s.products.map((p) => <ProductCard key={p.id} p={p} />)}</div> : <Empty text="Esta tienda todavía no tiene productos." />;
}

const Panel = ({ to, title, sub }) => <Link className="card row" to={to}><span className="grow"><b>{title}</b><span className="muted">{sub}</span></span><span aria-hidden="true">›</span></Link>;

const compact = (n) => (n || 0).toLocaleString('es-PE', { notation: 'compact' });

export function Profile() {
  const { username } = useParams();
  const mine = !username;
  const { reload } = useApp();
  const [editing, setEditing] = useState(false);
  const [tab, setTab] = useState(0);
  const [data, wait] = useLoad(async () => {
    const me = mine ? await api('/auth/me') : null;
    const name = encodeURIComponent(username || me.username);
    const [u, videos, orders] = await Promise.all([
      api('/users/' + name),
      mine ? api('/videos/mine') : api(`/users/${name}/videos`).then((r) => r.items),
      me?.roles?.includes('SELLER') ? api('/orders/store').catch(() => []) : [],
    ]);
    return { me, u, videos, toConfirm: orders.filter((o) => o.status === 'PAYMENT_UNDER_REVIEW').length };
  }, 'profile');
  useEffect(() => setTab(0), [username]);
  if (wait) return wait;
  const { me, u, videos, toConfirm } = data;
  const published = mine ? videos.filter((v) => v.status === 'READY') : videos;
  const review = mine ? videos.filter((v) => v.status !== 'READY') : [];
  const tabs = mine ? ['Publicados', `En revisión${review.length ? ` (${review.length})` : ''}`] : ['Shorts', ...(u.store ? ['Tienda'] : [])];
  const follow = async () => { await api(`/users/${u.id}/follow`, { method: u.isFollowing ? 'DELETE' : 'POST' }); reload(); };
  const block = async (kind) => {
    if (kind && !window.confirm(kind === 'BLOCK' ? `¿Bloquear a @${u.username}? No verán sus perfiles ni videos.` : `¿Silenciar a @${u.username}? Sus videos dejarán de salirte.`)) return;
    await api(`/users/${u.id}/block`, kind ? { body: { kind } } : { method: 'DELETE' });
    reload();
  };
  return (
    <div className="profile">
      <header>
        <Avatar user={u} />
        <div className="who-is">
          <h1>{u.displayName}{u.challengesDone > 0 && <span className="pill">Nivel {u.level}</span>}</h1>
          <div className="muted">@{u.username}</div>
          <dl>{[[u.videos, 'shorts'], [u.followers, 'seguidores'], [u.following, 'seguidos']].map(([n, l]) => <div key={l}><dt>{l}</dt><dd>{l === 'shorts' ? compact(n) : <Link to={`/u/${u.username}/${l}`} aria-label={`Ver ${l}`}>{compact(n)}</Link>}</dd></div>)}</dl>
          {u.bio && <p>{u.bio}</p>}
          {u.website && <a className="site" href={/^https?:\/\//i.test(u.website) ? u.website : 'https://' + u.website} target="_blank" rel="noopener nofollow">🔗 {u.website.replace(/^https?:\/\/(www\.)?/i, '')}</a>}
        </div>
        <div className="buttons">
          {u.isMe ? <button type="button" className="primary" onClick={() => setEditing(true)}>Editar perfil</button>
            : <Btn className={u.isFollowing ? '' : 'primary'} onClick={follow}>{u.isFollowing ? 'Siguiendo' : 'Seguir'}</Btn>}
          {!u.isMe && (u.store || u.isFriend) && <ChatButton userId={u.id} draft={u.store && !u.isFriend ? 'Hola, te vi en Ventigo' : undefined} />}
          <Btn onClick={() => shareProfile(u.username)}>Compartir</Btn>
          {(u.isMe || session.access) && <details className="more"><summary className="btn" aria-label="Más opciones">⋯</summary><div>
            {u.isMe ? <><Link className="btn" to="/super-amigos">Súper amigos</Link><Link className="btn" to="/bloqueados">Bloqueados</Link><Btn onClick={async () => { await api('/auth/logout', { body: { refreshToken: session.refresh } }).catch(() => {}); session.clear(); window.location.assign(import.meta.env.BASE_URL); }}>Salir</Btn><Btn onClick={async () => {
              if (!window.confirm('¿Cerrar sesión en todos tus dispositivos, incluido este?')) return;
              try { await api('/auth/logout-all', { method: 'POST' }); } catch (x) { return void toast(x.message); }
              session.clear(); window.location.assign(import.meta.env.BASE_URL);
            }}>Salir de todos los dispositivos</Btn></>
              : u.blockedAs ? <Btn onClick={() => block(null)}>{u.blockedAs === 'BLOCK' ? 'Desbloquear' : 'Dejar de silenciar'}</Btn>
                : <><Btn onClick={() => block('MUTE')}>Silenciar</Btn><Btn onClick={() => block('BLOCK')}>Bloquear</Btn></>}
          </div></details>}
        </div>
      </header>
      {mine && !me.emailVerifiedAt && <>
        <Form className="row card" submit="Verificar correo" onSubmit={async (d) => { await api('/auth/verify-email', { body: d }); toast('Correo verificado'); reload(); }}>
          <Field label="Código que llegó a tu correo" name="code" required />
        </Form>
        <div><Btn onClick={async () => { await api('/auth/verify-email/resend', { body: {} }); toast('Revisa tu correo'); }}>Reenviar el código</Btn></div>
      </>}
      {mine ? <nav className="panel" aria-label="Mi panel">
        <Panel to="/tienda" title="Mi tienda" sub={toConfirm ? `${toConfirm} ${toConfirm === 1 ? 'pago' : 'pagos'} por confirmar` : 'Productos y ventas'} />
        <Panel to="/pedidos" title="Mis pedidos" sub="Lo que compré" />
        <Panel to="/guardados" title="Guardados" sub="Videos y productos" />
        <Panel to="/ganancias" title="Ganancias" sub="Regalos y retos" />
        <Panel to="/publicidad" title="Publicidad" sub="Mis anuncios" />
      </nav> : u.store && <Link className="card row" to={'/t/' + u.store.slug}><span className="grow"><b>{u.store.name}</b></span><span className="btn">Ver tienda</span></Link>}
      <div className="ptabs">{tabs.map((t, i) => <button key={i} type="button" aria-pressed={tab === i} onClick={() => setTab(i)}>{t}</button>)}</div>
      {mine && tab === 1 ? (review.length ? <div className="grid tall">{review.map((v) => (
        <div key={v.id}>
          <div className="thumb tall"><Img url={v.thumbnailUrl} alt={v.caption || 'Video'} /></div>
          <b className={v.status === 'REJECTED' ? 'bad' : 'warn'}>{v.status === 'REJECTED' ? 'Rechazado' : 'En revisión'}</b>
          <div className="muted">{v.reviewNote ? 'Motivo: ' + v.reviewNote : v.caption || 'Sin descripción'}</div>
        </div>
      ))}</div> : <Empty text="Nada en revisión." />)
        : tab === 1 ? <StoreTab slug={u.store.slug} />
          : published.length ? <div className="grid tall">{published.map((v) => <VideoCard key={v.id} v={v} />)}</div>
            : <Empty text="Todavía no hay shorts.">{mine && <Link className="btn primary" to="/subir">Subir un short</Link>}</Empty>}
      {editing && <EditProfile user={{ ...me, ...u }} onClose={() => setEditing(false)} />}
    </div>
  );
}

const MAX_SECONDS = 300;
const VIEWERS = [['PUBLIC', 'Todos', 'Cualquiera'], ['FOLLOWERS', 'Seguidores', 'Te siguen'], ['CLOSE_FRIENDS', 'Súper amigos', 'Tu lista']];

/** Subir video o short: primero solo se elige el archivo; se va subiendo mientras se completan los datos. */
export function NewShort({ onClose }) {
  const go = useNavigate();
  const [params] = useSearchParams();
  const dialog = useRef(null);
  const sending = useRef({ id: 0 }); // la subida en curso; al cambiar de video se ignora la anterior
  // ponytail: video y short se guardan igual; separarlos necesita un tipo en el servidor.
  const [kind, setKind] = useState(params.get('tipo') === 'video' ? 'video' : 'short');
  const [video, setVideo] = useState(null); // dirección local para la vista previa
  const [progress, setProgress] = useState(0);
  const [categories, setCategories] = useState([]);
  const [all, setAll] = useState(false);
  const [category, setCategory] = useState('');
  const [caption, setCaption] = useState('');
  const [visibility, setVisibility] = useState('PUBLIC');
  const [mute, setMute] = useState(false);
  const [rights, setRights] = useState(false);
  const [busy, setBusy] = useState(false);
  const [music, setMusic] = useState(null); // aviso del servidor: suena música de un autor
  useEffect(() => {
    dialog.current.showModal();
    allCategories().then(setCategories, () => {});
  }, []);
  useEffect(() => () => { if (video) URL.revokeObjectURL(video); }, [video]);

  const reset = () => { sending.current = { id: sending.current.id + 1 }; setVideo(null); setProgress(0); setMusic(null); };
  const start = () => {
    const current = sending.current;
    current.done = upload('video', current.file, (p) => { if (sending.current === current) setProgress(p); });
    current.done.then(() => { if (sending.current === current) setProgress(1); }, (x) => { if (sending.current === current) { current.done = null; toast(x.message); } });
  };
  const pick = (file) => {
    if (!file) return;
    if (!file.type.startsWith('video/')) return toast('Elige un archivo de video.');
    reset();
    sending.current.file = file;
    setVideo(URL.createObjectURL(file));
    start();
  };
  const publish = async (muteAudio) => {
    setBusy(true);
    setMusic(null);
    try {
      if (!sending.current.done) start(); // la subida había fallado: se reintenta
      const publicId = await sending.current.done;
      await api('/videos', { body: { publicId, rightsConfirmed: true, visibility, muteAudio, ...(caption && { caption }), ...(category && { categoryId: category }) } });
      go('/perfil', { replace: true });
      setTimeout(() => toast('Listo. Si pasa a revisión te avisamos.'));
    } catch (x) {
      if (x.code === 'CONTENT_MUSIC') setMusic(x.message); else toast(x.message);
    } finally {
      setBusy(false);
    }
  };
  const missing = categories.length > 0 && !category;

  return (
    <dialog ref={dialog} className="uploader" aria-label={'Subir ' + kind} onClose={onClose}>
      <header><h2>{video ? 'Nuevo ' + kind : 'Subir'}</h2><button type="button" aria-label="Cerrar" onClick={() => dialog.current.close()}>✕</button></header>
      <div className="errors" role="alert" />
      {!video ? (
        <div className="body">
          <div className="segment">{['video', 'short'].map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>{k === 'video' ? 'Video' : 'Short'}</button>)}</div>
          <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
            <span className="arrow" aria-hidden="true">↑</span>
            <b>Arrastra tu video aquí</b>
            <span className="muted">Hasta 5 minutos y 100 MB</span>
            <span className="btn primary">Elegir video</span>
            <input type="file" className="sr" accept="video/mp4,video/quicktime,video/webm" onChange={(e) => pick(e.target.files[0])} />
          </label>
        </div>
      ) : (
        <>
          <div className="body columns">
            <div className="preview">
              <video src={video} controls playsInline muted={mute} onLoadedMetadata={(e) => { if (e.target.duration > MAX_SECONDS + 1) { reset(); toast('El video dura más de 5 minutos.'); } }} />
              <div>
                <div className="between"><b>{progress < 1 ? 'Subiendo…' : 'Video cargado'}</b><span>{Math.round(progress * 100)} %</span></div>
                <progress value={progress} aria-label="Avance de la subida" />
                <button type="button" className="link" disabled={busy} onClick={reset}>Cambiar video</button>
              </div>
            </div>
            <div className="fields">
              <label><span className="between">Descripción<small>{caption.length}/300</small></span><textarea rows={3} maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={`¿De qué trata tu ${kind}?`} /></label>
              {categories.length > 0 && (
                <fieldset><legend>Categoría <small>obligatoria</small></legend>
                  <div className="row chips">
                    {(all ? categories : categories.slice(0, 4)).map((c) => <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>{c.name}</button>)}
                    {!all && categories.length > 4 && <button type="button" onClick={() => setAll(true)}>Ver más</button>}
                  </div>
                </fieldset>
              )}
              <fieldset><legend>¿Quién lo ve?</legend>
                <div className="who">{VIEWERS.map(([v, name, help]) => <button key={v} type="button" aria-pressed={visibility === v} onClick={() => setVisibility(v)}><b>{name}</b><small>{help}</small></button>)}</div>
              </fieldset>
              <label className="switch"><span><b>Quitar el sonido</b><small>Actívalo si suena música de otra persona</small></span><input type="checkbox" role="switch" checked={mute} onChange={(e) => setMute(e.target.checked)} /></label>
            </div>
          </div>
          <footer>
            <label className="check"><input type="checkbox" checked={rights} onChange={(e) => setRights(e.target.checked)} />El video es mío o tengo permiso</label>
            <button type="button" className="primary" disabled={busy || !rights || missing} onClick={() => publish(mute)}>{busy ? (progress < 1 ? 'Subiendo…' : 'Publicando…') : 'Publicar'}</button>
          </footer>
        </>
      )}
      {music && (
        <div className="veil">
          <div role="alertdialog" aria-labelledby="music-title" aria-describedby="music-text">
            <span aria-hidden="true">♪</span>
            <h2 id="music-title">No se publicó tu {kind}</h2>
            <p id="music-text">{music.replace(/^No se publicó: s/, 'S')}</p>
            <button type="button" className="primary" autoFocus onClick={() => { setMute(true); publish(true); }}>Publicar sin sonido</button>
            <button type="button" onClick={reset}>Elegir otro video</button>
          </div>
        </div>
      )}
    </dialog>
  );
}

// ───── Mi tienda ─────
const STORE_TABS = [['resumen', 'Pedidos'], ['productos', 'Productos'], ['datos', 'Datos y cobro'], ['equipo', 'Equipo y sucursales']];

export function MyStore() {
  const { tab = 'resumen' } = useParams();
  const { reload } = useApp();
  const [mine, wait] = useLoad(() => api('/stores/mine'), 'mystore');
  if (wait) return wait;
  const all = [...mine.own, ...mine.member.map((m) => m.store || m)];
  if (!all.length) {
    session.store = null;
    return (
      <div className="narrow stack">
        <h1>Abre tu tienda</h1>
        <Form submit="Abrir tienda" onSubmit={async (d) => { await api('/stores/me', { method: 'PUT', body: { name: d.name, ...(d.yapeNumber && { yapeNumber: d.yapeNumber }) } }); reload(); }}>
          <Field label="Nombre de la tienda" name="name" required minLength={2} maxLength={60} />
          <Field label="Celular de Yape" name="yapeNumber" inputMode="numeric" />
        </Form>
      </div>
    );
  }
  if (!all.some((s) => s.id === session.store)) session.store = all[0].id;
  const current = all.find((s) => s.id === session.store);
  const Tab = { productos: Products, datos: StoreData, equipo: Team }[tab] || StoreOrders;
  return (
    <>
      <div className="row">
        <h1 className="grow">{current.name}</h1>
        {all.length > 1 && <select aria-label="Tienda" style={{ width: 'auto' }} value={current.id} onChange={(e) => { session.store = e.target.value; reload(); }}>{all.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>}
        <Link className="btn" to={'/t/' + current.slug}>Ver como comprador</Link>
        <Link className="btn hot" to="/crear-live">Empezar LIVE</Link>
      </div>
      <div className="row tabs">{STORE_TABS.map(([k, t]) => <Link key={k} to={'/tienda/' + k} aria-current={tab === k ? 'page' : undefined}>{t}</Link>)}</div>
      {/* Al cambiar de tienda se vuelve a cargar la pestaña entera. */}
      <Tab key={current.id} />
    </>
  );
}

function StoreOrders() {
  const { reload } = useApp();
  const [list, wait] = useLoad(() => api('/orders/store'), 'table');
  if (wait) return wait;
  const act = (o) => {
    const last = o.paymentAttempts?.[0];
    const next = { PAID: ['PROCESSING', 'Preparar'], PROCESSING: [o.deliveryMethod === 'PICKUP' ? 'FULFILLED' : 'SHIPPED', o.deliveryMethod === 'PICKUP' ? 'Entregado' : 'Enviado'], SHIPPED: ['FULFILLED', 'Entregado'] }[o.status];
    if (o.status === 'PAYMENT_UNDER_REVIEW') {
      return (
        <div className="row">
          {safe(last?.evidenceUrl) && <a className="btn" href={last.evidenceUrl} target="_blank" rel="noopener">Ver captura</a>}
          <Btn className="primary" onClick={async () => { await api(`/orders/${o.id}/review`, { body: { approve: true } }); reload(); }}>Confirmar</Btn>
          <Btn onClick={async () => { const reason = prompt('¿Por qué rechazas la captura?'); if (!reason) return; await api(`/orders/${o.id}/review`, { body: { approve: false, reason } }); reload(); }}>Rechazar</Btn>
        </div>
      );
    }
    return next && <Btn className="primary" onClick={async () => { await api(`/orders/${o.id}/status`, { body: { status: next[0] } }); reload(); }}>{next[1]}</Btn>;
  };
  const today = new Date().toDateString();
  const paid = list.filter((o) => ['PAID', 'PROCESSING', 'SHIPPED', 'FULFILLED'].includes(o.status));
  return (
    <>
      <div className="grid">
        <Stat name="Cobrado hoy" value={soles(paid.filter((o) => new Date(o.createdAt).toDateString() === today).reduce((n, o) => n + Number(o.total), 0))} />
        <Stat name="Pagos por confirmar" value={list.filter((o) => o.status === 'PAYMENT_UNDER_REVIEW').length} />
        <Stat name="Por despachar" value={list.filter((o) => ['PAID', 'PROCESSING'].includes(o.status)).length} />
      </div>
      <Table head={['Comprador', 'Productos', 'Total', 'Entrega', 'Estado', '']} empty="Todavía no hay pedidos." rows={list.map((o) => [
        o.id, '@' + o.buyer.username, o.items.map((i) => `${i.quantity} × ${i.titleSnapshot}${i.option ? ` (${i.option})` : ''}`).join(', '), soles(o.total),
        o.shippingAddress ? [o.shippingAddress.name, o.shippingAddress.line, o.shippingAddress.district, o.shippingAddress.ubigeo && o.shippingAddress.city, o.shippingAddress.phone, o.shippingAddress.agency && `${o.shippingAddress.courier}: ${o.shippingAddress.agency}`].filter(Boolean).join(', ') : 'Recojo', <Status s={o.status} />, act(o),
      ])} />
    </>
  );
}

function Products() {
  const { reload } = useApp();
  const [editing, setEditing] = useState(null);
  const [saved, setSaved] = useState(0); // al guardar, el formulario vuelve vacío
  const [data, wait] = useLoad(async () => {
    const list = await api('/products/mine');
    return { list, categories: await productCategories(list[0] ?? (await api('/products')).items[0]) };
  }, 'table');
  if (wait) return wait;
  const { list, categories } = data;
  const p = editing;
  return (
    <div className="cols">
      <Table head={['', 'Producto', 'Precio', 'Stock', '']} empty="Todavía no tienes productos." rows={list.map((x) => [x.id, <Img url={imageOf(x)} className="mini" />, x.title, soles(x.price), x.stock,
        <div className="row">
          <Btn onClick={() => setEditing(x)}>Editar</Btn>
          <Btn onClick={async () => { await api('/products/' + x.id, { method: 'PATCH', body: { status: x.status === 'ACTIVE' ? 'DRAFT' : 'ACTIVE' } }); reload(); }}>{x.status === 'ACTIVE' ? 'Ocultar' : 'Mostrar'}</Btn>
        </div>])} />
      <div className="card">
        <h3>{p ? 'Editar producto' : 'Nuevo producto'}</h3>
        <Form key={(p?.id || 'nuevo') + saved} submit="Guardar" onSubmit={async (d, f) => {
          const files = [...f.elements.photos.files].slice(0, 6);
          const imagePublicIds = await Promise.all(files.map((x) => upload('product', x)));
          const options = d.options.split(',').map((s) => s.trim()).filter(Boolean);
          const body = { title: d.title, price: d.price, stock: Number(d.stock), ...(!p?.variantGroups && { options }), ...(categories.length && { categoryId: d.categoryId || null }), ...(files.length && { imagePublicIds }) };
          await api(p ? '/products/' + p.id : '/products', { method: p ? 'PATCH' : 'POST', body });
          toast('Guardado');
          setEditing(null);
          setSaved((n) => n + 1);
          reload();
        }}>
          <Field label="Nombre" name="title" required minLength={2} maxLength={80} defaultValue={p?.title || ''} />
          <Field label="Precio (S/)" name="price" required pattern="\d{1,7}(\.\d{1,2})?" inputMode="decimal" defaultValue={p?.price || ''} />
          <Field label="Stock" name="stock" type="number" min="0" max="10000" required defaultValue={p?.stock ?? 1} />
          {categories.length > 0 && <Select label="Categoría" name="categoryId" defaultValue={p?.categoryId || ''} options={[['', 'Sin categoría'], ...categories.map((c) => [c.id, c.name])]} />}
          <Field label="Tallas o variantes, separadas por comas" name="options" defaultValue={(p?.options || []).join(', ')} />
          <Field label={p ? 'Fotos nuevas (reemplazan las actuales)' : 'Fotos (hasta 6)'} type="file" name="photos" accept="image/*" multiple />
        </Form>
      </div>
    </div>
  );
}

const STORE_GROUPS = [
  ['Tu tienda', [['name', 'Nombre'], ['description', 'Descripción']]],
  ['Cobro', [['yapeNumber', 'Celular de Yape'], ['plinNumber', 'Celular de Plin']]],
  ['Entrega', [['pickupAddress', 'Dirección de recojo'], ['deliveryFee', 'Costo de delivery (S/)'], ['deliveryArea', 'Zona de delivery'], ['shippingFee', 'Costo de envío a provincia (S/)']]],
];

function StoreData() {
  const [s, wait] = useLoad(() => api('/stores/me'), 'form');
  if (wait) return wait;
  return (
    <Form className="datos" submit="Guardar" onSubmit={async (d) => {
      // Solo lo que tiene valor: el servidor no acepta vacíos en teléfonos ni montos.
      await api('/stores/me', { method: 'PUT', body: { ...Object.fromEntries(Object.entries(d).filter(([, v]) => v.trim())), ...('district' in s && { district: d.district || null }) } });
      toast('Guardado');
    }}>
      {STORE_GROUPS.map(([title, fields], i) => (
        <div key={title} className="card">
          <h3>{title}</h3>
          {fields.map(([k, t]) => <Field key={k} label={t} name={k} defaultValue={s[k] ?? ''} required={k === 'name'} />)}
          {i === 0 && 'district' in s && <Select label="Distrito (los compradores filtran por él)" name="district" defaultValue={s.district || ''} options={[['', 'Sin indicar'], ...DISTRICTS.map((d) => [d, d])]} />}
        </div>
      ))}
    </Form>
  );
}

function Team() {
  const [data, wait] = useLoad(() => Promise.all([api('/stores/me/team'), api('/stores/me/branches').catch(() => null)]), 'table');
  if (wait) return wait;
  const [team, branches] = data;
  const ROLE = { ADMIN: 'Administrador', PRESENTER: 'Presentador' };
  return (
    <>
      <h2>Equipo</h2>
      <Table head={['Persona', 'Rol']} empty="Sin equipo." rows={[['owner', '@' + team.owner.username, 'Dueña'], ...team.members.map((m) => [m.user.username, '@' + m.user.username, ROLE[m.role] || m.role])]} />
      {branches && <>
        <h2>Sucursales</h2>
        <Table head={['Sucursal', 'Delivery', 'Descuento']} empty="No tienes sucursales." rows={branches.branches.map((b) => [b.id, b.name, b.deliveryFee != null ? soles(b.deliveryFee) : 'No', b.discountPercent ? b.discountPercent + ' %' : 'No'])} />
      </>}
      <p className="muted">Para invitar personas o editar sucursales usa la app.</p>
    </>
  );
}

// ───── Estudio ─────
export function Studio() {
  const [data, wait] = useLoad(async () => {
    const open = await api('/lives/mine');
    if (!open) return { open };
    const [detail, catalog] = await Promise.all([api('/lives/' + open.id), open.mode === 'COMMERCE' ? api(`/lives/${open.id}/catalog`) : []]);
    return { open, detail, catalog };
  }, 'studio');
  if (wait) return wait;
  if (data.open) return <Broadcast key={data.open.id} {...data} />;
  return (
    <div className="narrow stack">
      <h1>Tu LIVE</h1>
      <p className="muted">No tienes ningún LIVE abierto.</p>
      <Link className="btn hot" to="/crear-live">Crear LIVE</Link>
    </div>
  );
}

const STEPS = ['Detalles', 'Personalización', 'Visibilidad'];
const AUDIENCE = [['PUBLIC', 'Público', 'Toda la comunidad puede ver tu emisión'], ['FRIENDS', 'Amigos', 'Las personas que sigues y te siguen'], ['CLOSE_FRIENDS', 'Súper amigos', 'Solo tu lista de súper amigos']];
const Check = ({ name, label, on }) => <label className="check"><input type="checkbox" name={name} defaultChecked={on} />{label}</label>;

/** Asistente de tres pasos, como «Crear emisión» de YouTube. Los tres van en el mismo formulario: volver atrás no borra nada. */
export function CreateLive({ onClose }) {
  const { reload } = useApp();
  const go = useNavigate();
  const dialog = useRef(null);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState('COMMERCE');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [thumb, setThumb] = useState(null);
  const [busy, setBusy] = useState(false);
  const panels = useRef([]);
  const shop = mode === 'COMMERCE';
  useEffect(() => () => { if (thumb) URL.revokeObjectURL(thumb); }, [thumb]);
  const toPanel = () => { reload(); go('/estudio', { replace: true }); };
  useEffect(() => {
    dialog.current.showModal();
    // Con un LIVE ya abierto no se crea otro: directo a su panel.
    api('/lives/mine').then((open) => open && toPanel(), () => {});
  }, []);

  const create = async (form) => {
    const d = Object.fromEntries(new FormData(form));
    const file = form.thumbnail.files[0];
    const thumbnailPublicId = file && await upload('cover', file);
    const live = await api('/lives', { body: {
      title: d.title.trim(), mode, rulesAccepted: true,
      ...(d.when && { scheduledAt: new Date(d.when).toISOString() }),
      ...(d.description && { description: d.description }),
      ...(thumbnailPublicId && { thumbnailPublicId }),
      ...(!shop && { visibility: d.visibility }),
      ...(shop && session.store && { storeId: session.store }),
    } });
    // Solo lo que difiere de lo que el servidor ya pone por defecto.
    const settings = {
      ...(!d.chat && { showChat: false }),
      ...(d.challenges && { acceptsChallenges: true }),
      ...(shop && !d.comment && { commentToHold: false }),
      ...(shop && !d.announce && { announce: false }),
      ...(shop && d.keyword?.trim() && { keyword: d.keyword.trim() }),
    };
    if (Object.keys(settings).length) await api(`/lives/${live.id}/settings`, { method: 'PATCH', body: settings }).catch((x) => toast(x.message));
    if (!d.when) return toPanel();
    reload();
    dialog.current.close();
    go('/');
  };

  return (
    <dialog ref={dialog} className="wizard" aria-label="Crear emisión" onClose={onClose}>
    <form onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const invalid = [...panels.current[step].querySelectorAll('input, textarea, select')].find((x) => !x.checkValidity());
      if (invalid) return void invalid.reportValidity();
      if (step < 2) return setStep(step + 1);
      setBusy(true);
      try { await create(form); } catch (x) { toast(x.message); } finally { setBusy(false); }
    }}>
      <header><h2>Crear emisión</h2><button type="button" aria-label="Cerrar" onClick={() => dialog.current.close()}>✕</button></header>
      {/* Con un modal abierto los avisos salen dentro: lo de atrás queda tapado. */}
      <div className="errors" role="alert" />
      <ol className="steps">{STEPS.map((name, n) => <li key={name} className={n === step ? 'now' : n < step ? 'past' : ''} aria-current={n === step ? 'step' : undefined}>{name}</li>)}</ol>
      <div className="body">
        <section ref={(x) => { panels.current[0] = x; }} hidden={step !== 0}>
          <h1>Detalles</h1>
          <label className="box">Título (obligatorio)<textarea name="title" rows={2} required minLength={3} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} placeholder="Añade un título que describa tu emisión" /><small>{title.length}/80</small></label>
          <label className="box">Descripción<textarea name="description" rows={5} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="Cuenta de qué va tu emisión" /><small>{text.length}/300</small></label>
          <div><b>Tipo de emisión</b><p>De venta: con vitrina y pedidos (tienda aprobada y con minutos). Social: para conversar.</p>
            <select name="mode" aria-label="Tipo de emisión" value={mode} onChange={(e) => setMode(e.target.value)}><option value="COMMERCE">De venta</option><option value="SOCIAL">Social</option></select></div>
          <div><b>Miniatura</b><p>Sube una imagen que muestre de qué trata tu emisión. Es la que se ve antes de entrar.</p>
            <label className="drop">
              <input type="file" name="thumbnail" accept="image/*" className="sr" onChange={(e) => setThumb(e.target.files[0] ? URL.createObjectURL(e.target.files[0]) : null)} />
              {thumb ? <img src={thumb} alt="Vista previa de la miniatura" /> : <><span aria-hidden="true">🖼</span>Subir miniatura</>}
            </label></div>
        </section>
        <section ref={(x) => { panels.current[1] = x; }} hidden={step !== 1}>
          <h1>Personalización</h1>
          <p>Ajustes para adaptar tu emisión a lo que necesitas.</p>
          <div><b>Chat en directo</b><Check name="chat" label="Mostrar el chat a quienes miran" on /></div>
          <div hidden={!shop}><b>Ventas</b>
            <Check name="comment" label="Separar escribiendo en el chat («lo quiero», «mío»)" on />
            <Check name="announce" label="Avisar «Alguien separó…», sin decir quién" on />
            <label>Palabra clave para separar (opcional)<input name="keyword" maxLength={20} pattern="[A-Za-zÁÉÍÓÚÜÑáéíóúüñ ]*" title="Solo letras" placeholder="yo" /></label></div>
          <div><b>Participación</b><Check name="challenges" label="Aceptar retos de quienes miran" /></div>
        </section>
        <section ref={(x) => { panels.current[2] = x; }} hidden={step !== 2}>
          <h1>Visibilidad</h1>
          <p>Decide quién puede ver tu emisión.</p>
          <fieldset>{(shop ? AUDIENCE.slice(0, 1) : AUDIENCE).map(([value, name, help], n) => (
            <label key={value + mode} className="radio"><input type="radio" name="visibility" value={value} defaultChecked={n === 0} /><span><b>{name}</b><small>{help}</small></span></label>
          ))}</fieldset>
          {shop && <p>Las emisiones de venta son siempre públicas.</p>}
          <label>Programar para más tarde (opcional)<input type="datetime-local" name="when" /></label>
          {step === 2 && <label className="check"><input type="checkbox" required />No usaré música ajena y cumpliré las normas</label>}
        </section>
      </div>
      <footer>
        {step > 0 && <button type="button" onClick={() => setStep(step - 1)}>Atrás</button>}
        <button className="next" disabled={busy}>{step < 2 ? 'Siguiente' : busy ? 'Creando…' : 'Hecho'}</button>
      </footer>
    </form>
    </dialog>
  );
}

const STAT_NAMES = { held: 'Separados', orders: 'Pedidos' };

function Broadcast({ open, detail, catalog }) {
  const id = open.id;
  const go = useNavigate();
  const video = useRef(null);
  const media = useRef({ tracks: [], gone: false });
  const { lines, box, say, message, remove } = useChatLines();
  const [to, setTo] = useState(null);
  const [cam, setCam] = useState('loading'); // loading | ready | denied
  const [onAir, setOnAir] = useState(false); // mi cámara ya se está transmitiendo
  const [isLive, setIsLive] = useState(detail.status === 'LIVE');
  const [stats, setStats] = useState(null);
  const [viewers, setViewers] = useState(null); // la sala me cuenta a mí también
  const [hearts, setHearts] = useState(0);
  const [obs, setObs] = useState(null); // { server, key } cuando se transmite con OBS
  const [signal, setSignal] = useState(false); // ya llega video de OBS
  const [shown, setShown] = useState(() => new Set(detail.showcase.map((p) => p.id)));

  // La cámara se enciende al entrar: te ves antes de salir al aire.
  const camera = async () => {
    setCam('loading');
    try {
      const { createLocalTracks } = await livekit();
      const got = await createLocalTracks({ audio: true, video: true });
      if (media.current.gone || media.current.obs) return got.forEach((t) => t.stop()); // se fue de la pantalla o pasó a OBS mientras cargaba
      media.current.tracks = got;
      got.find((x) => x.kind === 'video')?.attach(video.current);
      setCam('ready');
    } catch {
      setCam('denied');
    }
  };
  const stop = () => {
    const m = media.current;
    m.gone = true;
    clearInterval(m.timer);
    m.socket?.disconnect();
    m.room?.disconnect();
    m.tracks.forEach((t) => t.stop());
  };
  useEffect(() => {
    media.current.gone = false;
    camera();
    if (isLive) watchRoom().catch((e) => toast(e.message));
    return stop;
  }, []);

  const drawStats = async () => setStats(await api(`/lives/${id}/stats`));
  // Chat y cifras no dependen de la cámara: sirven también si transmites desde el celular u OBS.
  const watchRoom = async () => {
    const m = media.current;
    if (m.watching) return;
    m.watching = true;
    (await api(`/lives/${id}/chat`)).forEach(message);
    m.socket = await socketTo('/live');
    if (m.gone) return stop();
    m.socket.on('connect', () => m.socket.emit('join', { liveId: id }, (r) => r?.hearts != null && setHearts(r.hearts)));
    m.socket.on('chat', message);
    m.socket.on('chat_removed', remove);
    m.socket.on('viewers', (d) => setViewers(d.viewers));
    m.socket.on('heart', (d) => setHearts(d.total));
    m.socket.on('held', (d) => { say('Ventigo', `Separaron ${d.title}. Quedan ${d.stock}.`); drawStats(); });
    m.socket.on('ended', () => { toast('El LIVE terminó'); go('/'); });
    m.timer = setInterval(drawStats, 15000);
    drawStats();
  };
  const erase = async (line) => { try { await api(`/lives/${id}/chat/${line.id}`, { method: 'DELETE' }); } catch (x) { toast(x.message); } };
  const kick = async (line) => {
    if (!confirm(`¿Sacar a @${line.who} del chat? Quedará bloqueado: no podrá volver a comentar en tus LIVE.`)) return;
    try {
      await api(`/users/${line.uid}/block`, { body: {} });
      await api(`/lives/${id}/chat/${line.id}`, { method: 'DELETE' });
      toast(`@${line.who} ya no puede comentar`);
    } catch (x) { toast(x.message); }
  };
  // Con OBS no se usa la cámara del navegador: entro a la sala solo para ver lo que llega.
  const showObs = async () => {
    const m = media.current;
    const info = await api(`/lives/${id}/obs`, { body: {} });
    m.obs = true;
    m.tracks.forEach((t) => t.stop());
    m.tracks = [];
    setObs(info);
    const { Room, RoomEvent } = await livekit();
    const t = await api(`/lives/${id}/token`, { body: {} });
    m.room?.disconnect();
    m.room = new Room();
    m.room.on(RoomEvent.TrackSubscribed, (track) => { if (track.kind === 'video') { track.attach(video.current); setSignal(true); } });
    m.room.on(RoomEvent.TrackUnsubscribed, (track) => { if (track.kind === 'video') setSignal(false); });
    await m.room.connect(t.url, t.token);
    if (m.gone) stop();
  };
  const showCamera = () => {
    const m = media.current;
    m.obs = false;
    m.room?.disconnect();
    m.room = null;
    setObs(null);
    setSignal(false);
    camera();
  };
  const goLive = async () => {
    const m = media.current;
    const { Room } = await livekit();
    // Sin cámara el botón no se habilita: el LIVE nunca queda al aire sin imagen.
    if (!isLive) { await api(`/lives/${id}/start`, { body: {} }); setIsLive(true); }
    if (!m.obs) {
      const t = await api(`/lives/${id}/token`, { body: {} });
      m.room = new Room();
      await m.room.connect(t.url, t.token);
      if (m.gone) return stop();
      for (const track of m.tracks) await m.room.localParticipant.publishTrack(track);
    }
    setOnAir(true);
    await watchRoom();
  };

  const note = onAir ? 'Estás en vivo.'
    : obs ? (signal ? 'Llega la señal de OBS. Cuando quieras, empieza.' : 'Esperando la señal de OBS…')
    : { loading: 'Activando tu cámara… Acepta el permiso del navegador.', ready: isLive ? 'Tu LIVE sigue al aire: conecta tu cámara.' : 'Así te van a ver. Cuando quieras, empieza.',
      denied: 'No pudimos usar tu cámara o micrófono. Permítelos en el navegador (ícono junto a la dirección), cierra otros programas que los usen y vuelve a intentar.' }[cam];
  const connected = viewers ?? stats?.viewers;
  const cards = [['Conectados', connected == null ? '—' : Math.max(0, connected - 1)], ['Corazones', hearts],
    ...(stats ? [...Object.entries(STAT_NAMES).map(([k, name]) => [name, stats[k]]), ...(stats.secondsLeft != null ? [['Minutos que quedan', Math.floor(stats.secondsLeft / 60)]] : [])] : [])];
  return (
    <div className="watch">
      <div className="stack">
        <h1>{open.title}</h1>
        <div className="player"><video ref={video} autoPlay muted playsInline className={obs ? '' : 'fill'} /></div>
        <p className="muted" role="status">{note}</p>
        {obs && <div className="card">
          <b>Conecta OBS</b>
          {[['Servidor', obs.server], ['Clave', obs.key]].map(([name, value]) => (
            <div key={name} className="row">
              <label className="grow">{name}<input readOnly type={name === 'Clave' ? 'password' : 'text'} value={value} /></label>
              <Btn onClick={async () => { await navigator.clipboard.writeText(value); toast(name + ' copiado'); }}>Copiar</Btn>
            </div>
          ))}
          <p className="muted">En OBS: Ajustes, Emisión, servicio «Personalizado». Pega el servidor y la clave, usa 1280×720 y pulsa «Iniciar transmisión». No compartas la clave.</p>
        </div>}
        <div className="grid figures">{cards.map(([name, value]) => <Stat key={name} name={name} value={value} />)}</div>
        <div className="row">
          {!obs && cam === 'denied' && <Btn className="primary" onClick={camera}>Activar cámara</Btn>}
          {!onAir && (!obs || !isLive) && <Btn className="hot" disabled={obs ? !signal : cam !== 'ready'} onClick={goLive}>{detail.status === 'LIVE' ? 'Conectar mi cámara' : 'Empezar LIVE'}</Btn>}
          {!onAir && (obs ? <Btn onClick={showCamera}>Usar la cámara</Btn> : <Btn onClick={showObs}>Transmitir con OBS</Btn>)}
          <Btn onClick={async () => { await navigator.clipboard.writeText(location.origin + import.meta.env.BASE_URL + 'live/' + id); toast('Enlace copiado'); }}>Copiar enlace</Btn>
          <Btn onClick={async () => { if (!confirm('¿Terminar el LIVE?')) return; await api(`/lives/${id}/end`, { body: {} }); go('/'); }}>Terminar LIVE</Btn>
        </div>
        {catalog.length > 0 && <>
          <h2>Vitrina</h2>
          {catalog.map((p) => (
            <div key={p.id} className="card"><div className="row">
              <Img url={imageOf(p)} className="mini" />
              <div className="grow"><b>{p.code ?? ''} {p.title}</b><div className="muted">{soles(p.price)}, {p.stock} en stock</div></div>
              <Btn className={shown.has(p.id) ? '' : 'primary'} onClick={async () => {
                const show = !shown.has(p.id);
                await api(`/lives/${id}/${show ? 'pin' : 'unpin'}`, { body: { productId: p.id } });
                setShown((old) => { const next = new Set(old); show ? next.add(p.id) : next.delete(p.id); return next; });
              }}>{shown.has(p.id) ? 'Quitar' : 'Mostrar'}</Btn>
              <Btn onClick={async () => {
                const percent = Number(prompt('¿Qué descuento? (en %)', '20'));
                if (!percent) return;
                await api(`/lives/${id}/offers`, { body: { productId: p.id, percent, minutes: 3, units: Math.min(5, p.stock) } });
                toast('Oferta lanzada');
              }}>Oferta 3 min</Btn>
            </div></div>
          ))}
        </>}
      </div>
      <aside className="chat">
        <h3>Chat</h3>
        <div ref={box} className="lines" aria-live="polite">{lines.map((m) => <ChatLine key={m.key} m={m} className="warn" reply={setTo} erase={erase} kick={m.uid !== session.user?.id && kick} />)}</div>
        {to && <Replying who={to.who} cancel={() => setTo(null)} />}
        <Form className="row" submit="Enviar" onSubmit={(d, f) => { media.current.socket?.emit('chat', { liveId: id, body: d.body, ...(to && { replyToId: to.id }) }, () => {}); setTo(null); f.reset(); }}>
          <input name="body" aria-label="Mensaje" placeholder="Responder" required maxLength={200} />
        </Form>
      </aside>
    </div>
  );
}

// ───── Comunidades ─────
const members = (n) => `${n} ${n === 1 ? 'miembro' : 'miembros'}`;
// Sin portada, la inicial sobre un color de la marca (según el id, para que no salgan todas iguales).
const CommunityCard = ({ c, eager }) => (
  <Link className="card community" to={'/c/' + c.slug}>
    <div className={'thumb square tone' + ([...c.id].reduce((n, x) => n + x.charCodeAt(0), 0) % 3)}>
      {c.coverUrl ? <Img url={c.coverUrl} w={240} eager={eager} /> : <span aria-hidden="true">{c.name[0]?.toUpperCase()}</span>}
    </div>
    <div className="grow">
      <b>{c.name}</b>
      {c.description && <p className="muted">{c.description}</p>}
      <span className="pill">{c.price ? soles(c.price) + ' al mes' : 'Gratis'}</span> <span className="muted">{members(c.memberCount)}</span>
    </div>
  </Link>
);

export function Communities() {
  const [data, wait] = useLoad(() => Promise.all([api('/communities'), session.access ? api('/communities/mine') : []]), 'communities');
  if (wait) return wait;
  const [all, mine] = data;
  const own = mine.map((c) => c.community || c);
  return (
    <>
      <h1>Comunidades</h1>
      {own.length > 0 && <><h2>Tus comunidades</h2><div className="grid communities">{own.map((c) => <CommunityCard key={c.id} c={c} eager />)}</div></>}
      <h2>Descubrir</h2>
      {all.length ? <div className="grid communities">{all.map((c, i) => <CommunityCard key={c.id} c={c} eager={i < 4} />)}</div> : <Empty text="Todavía no hay comunidades." />}
    </>
  );
}

export function Community() {
  const { slug } = useParams();
  const go = useNavigate();
  const { reload } = useApp();
  const [data, wait] = useLoad(async () => {
    const c = await api('/communities/' + encodeURIComponent(slug));
    return { c, posts: c.me?.active ? (await api(`/communities/${c.id}/posts`)).items : [] };
  }, 'community');
  if (wait) return wait;
  const { c, posts } = data;
  const member = c.me?.active;
  return (
    <>
      <div className="row">
        <div className="grow"><h1>{c.name}</h1><div className="muted">{members(c.memberCount)}. {c.description || ''}</div></div>
        {!c.me && !c.price && <Btn className="primary" onClick={async () => { if (!session.access) return void go('/entrar'); await api(`/communities/${c.id}/join`, { body: {} }); reload(); }}>Unirme</Btn>}
        {!member && !!c.price && <span className="pill">{soles(c.price)} al mes: paga desde la app</span>}
      </div>
      {!member ? <Empty text="Las publicaciones son solo para miembros." /> : <>
        <Form className="stack card" submit="Publicar" onSubmit={async (d, f) => { await api(`/communities/${c.id}/posts`, { body: d }); f.reset(); reload(); }}>
          <Field label="Título" name="title" required minLength={3} maxLength={120} />
          <label>Publicación<textarea name="body" required maxLength={5000} rows={3} /></label>
        </Form>
        {posts.map((p) => (
          <article key={p.id} className="card">
            <div className="row"><Avatar user={p.author} /><b>{p.author.displayName}</b><span className="muted">{when(p.createdAt)}</span></div>
            <h3>{p.title}</h3><p>{p.body}</p>
            {p.imageUrl && <Img url={p.imageUrl} className="qr" />}
            <span className="muted">♥ {p.likeCount}, {p.commentCount} comentarios</span>
          </article>
        ))}
        {!posts.length && <Empty text="Todavía no hay publicaciones." />}
      </>}
    </>
  );
}

// ───── Publicidad y ganancias ─────
const OFFER = { PENDING: 'Espera tu respuesta', COUNTERED: 'Esperando a la marca', ACCEPTED: 'Aceptada', REJECTED: 'Rechazada', RUNNING: 'En curso', DELIVERED: 'En revisión', PAID: 'Pagada', CANCELLED: 'Cancelada', DISPUTED: 'En reclamo' };

export function Ads() {
  const { reload } = useApp();
  const [data, wait] = useLoad(() => Promise.all([api('/ads/offers/mine'), api('/ads/brand').catch(() => null)]), 'stats');
  if (wait) return wait;
  const [offers, brand] = data;
  const answer = (o, action) => async () => { await api(`/ads/offers/${o.id}/answer`, { body: { action } }); reload(); };
  return (
    <>
      <h1>Publicidad</h1>
      <h2>Ofertas para ti</h2>
      <Table head={['Marca', 'Qué decir', 'Ganas', 'Estado', '']} empty="Todavía no tienes ofertas de marcas." rows={offers.map((o) => [o.id, o.store?.name || '', o.campaign.say, soles(o.youGet), OFFER[o.status] || o.status,
        o.status === 'PENDING' && <div className="row">
          {o.campaign.kind === 'SHORT' ? <Btn className="primary" onClick={answer(o, 'ACCEPT')}>Aceptar</Btn> : <span className="muted">Acepta y agenda desde la app</span>}
          <Btn onClick={answer(o, 'REJECT')}>No me interesa</Btn>
        </div>])} />
      {!brand ? <p className="muted">Para ver las campañas de tu tienda, entra primero a Mi tienda.</p> : <>
        <h2>Tu tienda como marca</h2>
        <div className="grid"><Stat name="Saldo libre" value={soles(brand.available)} /><Stat name="Reservado" value={soles(brand.committed)} /><Stat name="Gastado" value={soles(brand.spent)} /></div>
        <Table head={['Campaña', 'Tipo', 'Creadores', 'Fecha']} empty="Todavía no tienes campañas." rows={brand.campaigns.map((c) => [c.id, c.say, c.kind, c.offers?.length ?? 0, when(c.createdAt)])} />
        <p className="muted">Para crear campañas y depositar saldo usa la app.</p>
      </>}
    </>
  );
}

export function Earnings() {
  const [data, wait] = useLoad(() => Promise.all([api('/wallet/me'), api('/payouts/me')]), 'stats');
  if (wait) return wait;
  const [w, p] = data;
  const STATE = { REQUESTED: 'En camino', PAID: 'Pagado', REJECTED: 'Rechazado' };
  return (
    <>
      <h1>Mis ganancias</h1>
      <div className="grid"><Stat name="Disponible" value={`${p.available} puntos, S/ ${p.availableSoles}`} /><Stat name="En espera" value={`${p.pending} puntos`} /><Stat name="Monedas" value={w.coins} /></div>
      <Table head={['Fecha', 'Monto', 'Estado']} empty="Todavía no tienes retiros." rows={p.withdrawals.map((x, i) => [x.id ?? i, when(x.createdAt), soles(x.amount ?? x.amountSoles), STATE[x.status] || x.status])} />
      <p className="muted">Retiro mínimo S/ {p.minSoles}. Para pedirlo usa la app.</p>
    </>
  );
}

// ───── Avisos y chat ─────
function noticeText(n) {
  const p = n.payload || {};
  if (n.type === 'NEW_FOLLOWER') return `@${p.username} empezó a seguirte`;
  if (n.type === 'COMMENT') return `@${p.username} ${p.reply ? 'respondió tu comentario' : 'comentó tu video'}`;
  if (n.type === 'LIVE_STARTED') return `Empezó un LIVE: ${p.title || ''}`;
  if (n.type === 'ORDER_UPDATED') return `Tu pedido: ${ORDER_STATUS[p.status]?.[0] || 'se actualizó'}`;
  if (n.type === 'MODERATION') return p.decision === 'APPROVED' ? 'Tu video fue aprobado' : `Retiramos algo tuyo. ${p.note || ''}`;
  if (p.kind === 'LIVE_SCHEDULED') return `@${p.host} programó un LIVE: ${p.title}`;
  if (p.kind === 'LIVE_REMINDER') return p.mine ? `Tu LIVE «${p.title}» empieza en 10 minutos` : `@${p.host} empieza pronto: ${p.title}`;
  if (p.kind === 'HOLD_EXPIRING') return 'Tu bolsa está por vencer: págala antes de que se libere';
  if (p.kind === 'PAY_EXPIRING') return 'Tu pedido está por vencer: sube tu comprobante';
  return p.message || 'Tienes un aviso nuevo. Ábrelo en la app para ver el detalle.';
}

/** La página de la que habla el aviso; null si no tiene una. */
function noticeLink({ type, payload: p = {} }) {
  if (type === 'COMMENT') return p.videoId && `/short/${p.videoId}?comentario=${p.commentId || ''}`;
  if (type === 'NEW_FOLLOWER') return p.username && '/u/' + p.username;
  if (type === 'LIVE_STARTED') return p.liveId && '/live/' + p.liveId;
  if (p.kind === 'LIVE_SCHEDULED' || p.kind === 'LIVE_REMINDER') return '/';
  if (p.orderId) return '/pedido/' + p.orderId;
  if (type === 'MODERATION') return p.videoId ? (p.decision === 'APPROVED' ? '/short/' + p.videoId : '/perfil') : p.productId ? '/tienda/productos' : null;
  if (p.kind === 'HOLD_EXPIRING') return '/bolsa';
  if (p.kind === 'VIDEO_MUTED') return p.videoId && '/short/' + p.videoId;
  if (p.kind === 'AD') return '/publicidad';
  if (['WITHDRAWAL', 'CHALLENGE_VOID', 'COINS_PAID'].includes(p.kind)) return '/ganancias';
  if (p.kind?.startsWith('STORE_')) return '/tienda';
  if (p.kind?.startsWith('COMMUNITY_')) return p.slug ? '/c/' + p.slug : '/comunidades';
  return null;
}

export function Saved() {
  const [data, wait] = useLoad(() => api('/marks/saved'), 'notices');
  if (wait) return wait;
  const { videos, products } = data;
  return (
    <>
      <h1>Guardados</h1>
      <h2>Videos</h2>
      {videos.length ? <div className="grid tall">{videos.map((v) => (
        <Link key={v.id} to={'/short/' + v.id}><div className="thumb tall"><Img url={v.thumbnailUrl} alt={v.caption || 'Video'} /></div><div className="muted">@{v.owner.username}</div></Link>
      ))}</div> : <Empty text="Aún no guardaste videos." />}
      <h2>Productos</h2>
      {products.length ? <div className="stack">{products.map((p) => (
        <Link key={p.id} className="card row" to={'/p/' + p.id}><Img url={imageOf(p)} className="mini" /><div className="grow"><b>{p.title}</b><div className="muted">{p.store.name}</div></div><span className="price">{soles(p.price)}</span></Link>
      ))}</div> : <Empty text="Aún no guardaste productos." />}
    </>
  );
}

export function Notices() {
  const [r, wait] = useLoad(async () => {
    const r = await api('/users/me/notifications');
    if (r.unread) api('/users/me/notifications/read', { body: {} }).catch(() => {});
    return r;
  }, 'notices');
  if (wait) return wait;
  return (
    <>
      <h1>Avisos</h1>
      {r.items.length ? <div className="stack">{r.items.map((n) => {
        const to = noticeLink(n), body = <><b>{noticeText(n)}</b><span className="muted">{when(n.createdAt)}</span></>;
        return to ? <Link key={n.id} className="card" to={to}>{body}</Link> : <div key={n.id} className="card">{body}</div>;
      })}</div> : <Empty text="No tienes avisos." />}
    </>
  );
}

// Fecha corta de la lista: hora si es de hoy, «ayer», o el día.
const chatTime = (d) => {
  const day = (x) => new Date(x).toLocaleDateString('es-PE', { timeZone: 'America/Lima' });
  if (day(d) === day(Date.now())) return new Date(d).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', hour: 'numeric', minute: '2-digit' });
  return day(d) === day(Date.now() - 864e5) ? 'ayer' : day(d);
};

// Como WhatsApp Web: lista a la izquierda, conversación a la derecha.
export function Chats() {
  const { id } = useParams();
  const [first, wait] = useLoad(() => api('/chats'), 'chat');
  const [fresh, setFresh] = useState(null);
  const [q, setQ] = useState('');
  const [onlyUnread, setOnlyUnread] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => api('/chats').then(setFresh, () => {}), 4000);
    return () => clearInterval(timer);
  }, []);
  if (wait) return wait;
  // El abierto ya se está leyendo.
  const list = (fresh || first).map((c) => (c.id === id ? { ...c, unread: 0 } : c));
  const pending = list.filter((c) => c.unread > 0).length;
  const shown = list.filter((c) => (!onlyUnread || c.unread > 0) && (c.other?.displayName || '').toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div className={id ? 'inbox open' : 'inbox'}>
      <section className="inbox-list" aria-label="Chats">
        <h1>Chat</h1>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar un chat" aria-label="Buscar un chat" />
        <div className="row">
          <button type="button" className="chip" aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>Todos</button>
          <button type="button" className="chip" aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>No leídos{pending > 0 && ` ${pending}`}</button>
        </div>
        <div className="inbox-rows">
          {shown.map((c) => (
            <NavLink key={c.id} className={c.unread ? 'inbox-row unread' : 'inbox-row'} to={'/chat/' + c.id}>
              <Avatar user={c.other} />
              <b>{c.other?.displayName || 'Conversación'}</b>
              <time>{c.lastMessageAt && chatTime(c.lastMessageAt)}</time>
              <span>{c.lastMessage?.senderId === session.user?.id && 'Tú: '}{c.lastMessage?.body}</span>
              {c.unread > 0 && <em aria-label={`${c.unread} sin leer`}>{c.unread}</em>}
            </NavLink>
          ))}
          {!shown.length && <p className="muted">{list.length ? 'No hay chats que coincidan.' : 'Aquí verás tus conversaciones con tiendas y amigos.'}</p>}
        </div>
      </section>
      {id ? <Conversation key={id} id={id} /> : (
        <section className="inbox-empty">
          <h2>Tus mensajes</h2>
          <p className="muted">Elige un chat para leerlo, o busca una tienda o persona para escribirle.</p>
          <Link className="btn primary" to="/explorar">Buscar a quién escribir</Link>
        </section>
      )}
    </div>
  );
}

function Conversation({ id }) {
  const draft = useLocation().state?.draft;
  const [chat, setChat] = useState(null);
  const box = useRef(null);
  const load = async () => {
    const r = await api(`/chats/${id}/messages`);
    const items = [...r.items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // Sin mensajes nuevos se deja igual, para no bajar el desplazamiento.
    setChat((old) => (old && old.items.at(-1)?.id === items.at(-1)?.id && old.canWrite === r.canWrite ? old : { other: r.other, canWrite: r.canWrite, items }));
  };
  useEffect(() => {
    load().catch((e) => toast(e.message));
    const timer = setInterval(() => load().catch(() => {}), 4000); // igual que la app: consulta periódica
    return () => clearInterval(timer);
  }, []);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [chat]);
  return (
    <section className="inbox-chat" aria-label="Conversación">
      <header className="row">
        <Link className="back" to="/chat" aria-label="Volver a los chats">←</Link>
        {chat && <Link className="row" to={'/u/' + chat.other.username}><Avatar user={chat.other} /><b>{chat.other.displayName}</b></Link>}
      </header>
      <div ref={box} className="inbox-msgs" aria-live="polite">
        {!chat && <Skeleton shape="messages" />}
        {chat?.items.map((m) => <p key={m.id} className={m.senderId === session.user?.id ? 'mine' : undefined}>{m.body}<time>{chatTime(m.createdAt)}</time></p>)}
      </div>
      {chat?.canWrite === false
        ? <p className="muted">Ya no pueden escribirse.</p>
        : (
          <Form className="row" submit="Enviar" onSubmit={async (d, f) => { await api(`/chats/${id}/messages`, { body: d }); f.reset(); await load(); }}>
            <input name="body" aria-label="Mensaje" placeholder="Escribe un mensaje" required maxLength={1000} defaultValue={draft} />
          </Form>
        )}
    </section>
  );
}
