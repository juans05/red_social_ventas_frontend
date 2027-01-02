// Listas de personas: seguidores y seguidos, súper amigos y bloqueados. Las mismas que tiene la app.
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, query, toast } from './core.js';
import { Avatar, Btn, Empty } from './ui.jsx';

// `load(cursor)` devuelve una lista o {items, nextCursor}.
function usePeople(load, key) {
  const [list, setList] = useState({ items: null, next: null, error: '' });
  const more = (cursor, alive = () => true) => load(cursor).then((r) => {
    if (!alive()) return;
    const items = Array.isArray(r) ? r : r.items;
    setList((l) => ({ items: cursor ? [...l.items, ...items] : items, next: r.nextCursor ?? null, error: '' }));
  }, (x) => alive() && setList((l) => ({ ...l, items: l.items ?? [], error: x.message })));
  useEffect(() => {
    let on = true; // una respuesta atrasada (otra búsqueda u otro perfil) se descarta
    more(null, () => on);
    return () => { on = false; };
  }, [key]);
  const change = (id, patch) => setList((l) => ({ ...l, items: patch ? l.items.map((p) => (p.id === id ? { ...p, ...patch } : p)) : l.items.filter((p) => p.id !== id) }));
  return { ...list, more, change };
}

function People({ list, empty, action }) {
  if (!list.items) return <p className="muted">Cargando…</p>;
  return (
    <div className="stack">
      {list.error && <p className="bad" role="alert">{list.error}</p>}
      {list.items.map((p) => (
        <div key={p.id} className="card row person">
          <Link className="row grow" to={'/u/' + p.username}><Avatar user={p} /><div className="grow"><b>{p.displayName}</b><div className="muted">@{p.username}</div></div></Link>
          {action(p)}
        </div>
      ))}
      {!list.items.length && !list.error && <Empty text={empty} />}
      {list.next && <Btn onClick={() => list.more(list.next)}>Ver más</Btn>}
    </div>
  );
}

const tell = (work) => work.catch((x) => toast(x.message));

export function FollowList() {
  const { username, kind } = useParams();
  const followers = kind !== 'seguidos';
  const [q, setQ] = useState('');
  const list = usePeople((cursor) => api(`/users/${encodeURIComponent(username)}/${followers ? 'followers' : 'following'}${query({ q: q.trim(), cursor }) && '?' + query({ q: q.trim(), cursor })}`), `${username}/${kind}/${q.trim()}`);
  return (
    <>
      <h1><Link to={'/u/' + username}>@{username}</Link></h1>
      <div className="ptabs">{['seguidores', 'seguidos'].map((k) => <Link key={k} to={`/u/${username}/${k}`} replace aria-current={(k === 'seguidos') !== followers ? 'page' : undefined}>{k === 'seguidores' ? 'Seguidores' : 'Seguidos'}</Link>)}</div>
      <input type="search" aria-label="Buscar" placeholder="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
      <People list={list} empty={q ? 'Nadie con ese nombre.' : followers ? 'Todavía no hay seguidores.' : 'Todavía no sigue a nadie.'} action={(p) => !p.isMe && (
        <Btn className={p.isFollowing ? '' : 'primary'} onClick={() => tell(api(`/users/${p.id}/follow`, { method: p.isFollowing ? 'DELETE' : 'POST' }).then(() => list.change(p.id, { isFollowing: !p.isFollowing })))}>{p.isFollowing ? 'Siguiendo' : 'Seguir'}</Btn>
      )} />
    </>
  );
}

export function CloseFriends() {
  const list = usePeople(() => api('/users/me/friends'), 'friends');
  return (
    <>
      <h1>Súper amigos</h1>
      <p className="muted">Elige entre tus amigos (se siguen mutuamente) quiénes ven lo que publicas «para súper amigos». No se les avisa.</p>
      <People list={list} empty="Todavía no tienes amigos: aparecen cuando dos personas se siguen." action={(p) => (
        <Btn className={p.isCloseFriend ? 'primary' : ''} onClick={() => tell(api(`/users/me/close-friends/${p.id}`, { method: p.isCloseFriend ? 'DELETE' : 'PUT' }).then(() => list.change(p.id, { isCloseFriend: !p.isCloseFriend })))}>{p.isCloseFriend ? '★ Súper amigo' : '☆ Agregar'}</Btn>
      )} />
    </>
  );
}

export function Blocked() {
  const list = usePeople(() => api('/users/me/blocks').then((rows) => rows.map((r) => ({ ...r.blocked, kind: r.kind }))), 'blocks');
  return (
    <>
      <h1>Bloqueados y silenciados</h1>
      <People list={list} empty="No has bloqueado ni silenciado a nadie." action={(p) => (
        <Btn onClick={() => tell(api(`/users/${p.id}/block`, { method: 'DELETE' }).then(() => list.change(p.id, null)))}>{p.kind === 'MUTE' ? 'Dejar de silenciar' : 'Desbloquear'}</Btn>
      )} />
    </>
  );
}
