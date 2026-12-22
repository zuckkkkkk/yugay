import { route, json } from './http.mjs';
// mazzi e replay: le regole stanno in store.mjs
export const dataRoute = route(async ({ req, hub, me, body }) => {
  const r = await hub.data(me, req.method, new URL(req.url).pathname, body);
  return r ? json(r[1], r[0]) : json({ error: 'Non trovato' }, 404);
}, { body: true });
