import { route, json } from '@/src/server/http.mjs';
export const GET = route(({ hub, me }) => json({ id: me.id, name: me.name, admin: me.admin, ...hub.level(me) }));
