// service worker minimale: permette di installare la webapp; le immagini delle carte restano in cache
self.addEventListener('install', e => self.skipWaiting());
// quando cambia un'immagine già pubblicata va alzato il numero, altrimenti chi l'ha già vista tiene quella vecchia
const CACHE = 'img-v3';
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.pathname.startsWith('/img/')) return;
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) c.put(e.request, r.clone()); return r; }));
});
