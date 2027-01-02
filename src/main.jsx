// Arranque, menú y rutas.
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import './app.css';
import { api, cleanPath, session } from './core.js';
import { AppContext, Avatar, Skeleton, useApp } from './ui.jsx';
import { animate } from './motion.js';
import * as buyer from './buyer.jsx';

// Las pantallas de cuenta se descargan al abrirlas: quien solo mira la tienda no carga ese código.
const account = Object.fromEntries(['Profile', 'MyStore', 'Studio', 'Communities', 'Community', 'Ads', 'Earnings', 'Saved', 'Notices', 'Chats', 'CreateLive', 'NewShort', 'LoginModal']
  .map((name) => [name, lazy(() => import('./account.jsx').then((m) => ({ default: m[name] })))]));

const people = Object.fromEntries(['FollowList', 'CloseFriends', 'Blocked']
  .map((name) => [name, lazy(() => import('./people.jsx').then((m) => ({ default: m[name] })))]));

const ICONS = {
  Inicio: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  Tienda: 'M3 7h18l-2 9H5zM3 7 2 3M9 20a1 1 0 1 0 0 .1M16 20a1 1 0 1 0 0 .1',
  Explorar: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM21 21l-4.5-4.5',
  Comunidades: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 12 0v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a6 6 0 0 0-4-5.6',
  Bolsa: 'M5 8h14l-1 13H6zM9 8V6a3 3 0 0 1 6 0v2',
  'Mi tienda': 'M4 9l1-5h14l1 5M5 9v11h14V9M10 20v-6h4v6',
  Chat: 'M4 5h16v11H9l-5 4z',
  Avisos: 'M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4',
  Perfil: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
};
const LINKS = [['Inicio', '/'], ['Tienda', '/productos'], ['Explorar', '/explorar'], ['Comunidades', '/comunidades'], ['Bolsa', '/bolsa'], ['Mi tienda', '/tienda'], ['Chat', '/chat'], ['Avisos', '/avisos'], ['Perfil', '/perfil']];
const PRIVATE = ['bolsa', 'pedidos', 'pedido', 'perfil', 'subir', 'guardados', 'tienda', 'estudio', 'crear-live', 'publicidad', 'ganancias', 'avisos', 'chat', 'super-amigos', 'bloqueados'];
const ROUTES = [
  ['/', buyer.Home], ['/productos', buyer.Shop], ['/explorar', buyer.Explore], ['/short/:id', buyer.Short], ['/live/:id', buyer.Live],
  ['/p/:id', buyer.Product], ['/t/:slug', buyer.StorePage], ['/bolsa', buyer.Bag], ['/pedidos', buyer.Orders], ['/pedido/:id', buyer.Order],
  ['/perfil', account.Profile], ['/u/:username', account.Profile], ['/u/:username/:kind', people.FollowList],
  ['/super-amigos', people.CloseFriends], ['/bloqueados', people.Blocked], ['/tienda/:tab?', account.MyStore], ['/estudio', account.Studio],
  ['/comunidades', account.Communities], ['/c/:slug', account.Community], ['/publicidad', account.Ads], ['/ganancias', account.Earnings],
  ['/guardados', account.Saved], ['/avisos', account.Notices], ['/chat/:id?', account.Chats],
];

const Icon = ({ d }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

// Como en Kick: quién está en vivo ahora, siempre a mano.
function Followed({ path }) {
  const { rev } = useApp();
  const [lives, setLives] = useState([]);
  // En el celular esta lista no se ve: ni se pide.
  useEffect(() => { if (!matchMedia('(max-width: 760px)').matches) api('/lives').then((l) => setLives(l.slice(0, 6)), () => {}); }, [path, rev]);
  return (
    <div className="followed stack">
      {lives.length > 0 && <h3>En vivo</h3>}
      {lives.map((l) => <Link key={l.id} to={'/live/' + l.id}><span>{l.store?.name || '@' + l.host.username}</span><span className="count">{l.viewers}</span></Link>)}
    </div>
  );
}

function Header() {
  const go = useNavigate();
  return (
    <header className="top">
      <Link className="brand" to="/" aria-label="Ventigo, inicio"><img src={import.meta.env.BASE_URL + 'logo.svg'} alt="" width="26" height="26" /><span>venti<b>go</b></span></Link>
      <form id="search" role="search" onSubmit={(e) => { e.preventDefault(); go('/explorar?q=' + encodeURIComponent(e.target.q.value.trim())); }}>
        {/* La barra del celular no tiene «Explorar»: al tocar el buscador se abre. */}
        <input name="q" type="search" placeholder="Buscar" aria-label="Buscar" onFocus={() => matchMedia('(max-width: 760px)').matches && location.pathname !== '/app/explorar' && go('/explorar')} />
      </form>
      {/* En el celular: lo que no entra en la barra de abajo. */}
      {session.access && <nav className="quick" aria-label="Accesos">
        {['Bolsa', 'Chat', 'Avisos'].map((name) => <Link key={name} to={LINKS.find(([n]) => n === name)[1]} aria-label={name}><Icon d={ICONS[name]} /></Link>)}
      </nav>}
      <div id="account" className="row">
        {session.access
          ? <>
            <button type="button" popoverTarget="crear">+ Crear</button>
            {/* popover nativo: se cierra con Esc o tocando fuera */}
            <nav id="crear" popover="auto" aria-label="Crear" onClick={(e) => e.target.closest('a') && e.currentTarget.hidePopover()}>
              <Link to="/subir?tipo=video">Subir un video</Link>
              <Link to="/subir">Subir un short</Link>
              <Link to="/crear-live">Hacer un LIVE</Link>
            </nav>
            <Link to="/perfil" aria-label="Mi perfil" title="Mi perfil"><Avatar user={session.user} /></Link>
          </>
          : <Link className="btn primary" to="/entrar">Iniciar sesión</Link>}
      </div>
    </header>
  );
}

// Un error al pintar una pantalla no deja la web en blanco.
class Boundary extends Component {
  state = {};
  static getDerivedStateFromError(error) { return { error }; }
  render() {
    return this.state.error
      ? <div className="card"><p>Algo salió mal en esta pantalla.</p><button type="button" className="primary" onClick={() => location.reload()}>Recargar</button></div>
      : this.props.children;
  }
}

function Shell() {
  const location = useLocation();
  const go = useNavigate();
  const [rev, setRev] = useState(0);
  const reload = useCallback(() => setRev((n) => n + 1), []);
  useEffect(() => animate(document.getElementById('root')), []);

  const root = location.pathname.split('/')[1];
  const blocked = PRIVATE.includes(root) && !session.access;
  const entering = location.pathname === '/entrar';
  const creating = location.pathname === '/crear-live'; // ventana sobre la página; en el celular, pantalla completa
  const uploading = location.pathname === '/subir'; // igual que crear-live
  // «Entrar» es un modal sobre la página en la que estabas; la dirección /entrar se mantiene.
  const behind = useRef({ pathname: '/', search: '', key: 'inicio' });
  if (!entering && !creating && !uploading && !blocked) behind.current = location;
  const shown = entering || creating || uploading ? behind.current : location;

  useEffect(() => {
    const ask = () => go('/entrar');
    window.addEventListener('vg:entrar', ask);
    return () => window.removeEventListener('vg:entrar', ask);
  }, [go]);
  const page = shown.pathname + shown.search;
  // Al entrar o salir se vuelve a montar: el chat, «Siguiendo» y «me gusta» dependen de la sesión.
  const viewKey = page + (session.access ? ' u' : '');
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  // Ids, tiendas y usuarios solo usan letras, números, «.», «_» y «-»: cualquier otra dirección no existe.
  if (!cleanPath(location.pathname)) return <Navigate to="/" replace />;
  if (blocked) return <Navigate to="/entrar" replace />;

  return (
    <AppContext.Provider value={{ rev, reload }}>
      <a className="skip" href="#main">Saltar al contenido</a>
      <Header />
      <div className="shell">
        <nav id="nav" className="side" aria-label="Principal">
          {/* Sin cuenta solo lo público: los enlaces privados ni se crean. */}
          {LINKS.filter(([, to]) => session.access || !PRIVATE.includes(to.slice(1))).map(([name, to]) => (
            <NavLink key={to} to={to} end aria-label={name}>{name === 'Perfil' && session.user ? <Avatar user={session.user} /> : <Icon d={ICONS[name]} />}<span>{name}</span></NavLink>
          ))}
          {/* Barra flotante del celular: Crear al centro y Perfil siempre, aunque no hayas entrado. */}
          {session.access
            ? <button type="button" className="create" popoverTarget="crear" aria-label="Crear">+</button>
            : <><Link className="create" to="/entrar" aria-label="Crear">+</Link><Link className="guest" to="/entrar" aria-label="Perfil"><Icon d={ICONS.Perfil} /></Link></>}
          <Followed path={page} />
        </nav>
        <main id="main" tabIndex={-1}>
          <div className="stack" style={{ gap: 16 }}>
            <Boundary key={page}>
              <Suspense fallback={<Skeleton />}>
                <Routes location={shown}>
                  {ROUTES.map(([path, View]) => <Route key={path} path={path} element={<View key={viewKey} />} />)}
                  <Route path="*" element={<buyer.Home key={viewKey} />} />
                </Routes>
              </Suspense>
            </Boundary>
          </div>
        </main>
      </div>
      <Boundary><Suspense fallback={null}>
      {creating && !blocked && <account.CreateLive key="crear" onClose={() => go(behind.current.pathname + behind.current.search, { replace: true })} />}
      {uploading && !blocked && <account.NewShort key="subir" onClose={() => go(behind.current.pathname + behind.current.search, { replace: true })} />}
      {entering && !session.access && (
        <account.LoginModal onClose={() => { if (session.access) reload(); go(behind.current.pathname + behind.current.search, { replace: true }); }} />
      )}
      </Suspense></Boundary>
    </AppContext.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <BrowserRouter basename="/app"><Shell /></BrowserRouter>,
);
