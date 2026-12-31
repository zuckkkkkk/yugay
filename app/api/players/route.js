import { route, json } from '@/src/server/http.mjs';
export const GET = route(({ hub, me }) => json({ players: hub.players(me) }));
