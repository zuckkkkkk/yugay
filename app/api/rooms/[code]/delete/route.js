import { route, json } from '@/src/server/http.mjs';
export const POST = route(({ hub, me, params }) => { hub.deleteRoom(me, params.code); return json({ ok: true }); });
