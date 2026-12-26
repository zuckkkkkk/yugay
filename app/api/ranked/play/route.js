import { route, json } from '@/src/server/http.mjs';
export const POST = route(({ hub, me, body }) => json({ code: hub.playRanked(me, body) }), { body: true });
