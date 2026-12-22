import { route, json } from '@/src/server/http.mjs';
export const PATCH = route(async ({ hub, params, body: { name, pass, admin } }) => {
  const user = await hub.users.update(params.id, { name, pass, admin });
  hub.kick();
  return json({ user });
}, { admin: true, body: true });
export const DELETE = route(({ hub, me, params }) => {
  if (params.id === me.id) return json({ error: 'Non puoi eliminare il tuo account' }, 400);
  hub.users.remove(params.id); hub.kick();
  return json({ ok: true });
}, { admin: true });
