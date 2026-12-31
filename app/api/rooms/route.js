import { route, json } from '@/src/server/http.mjs';
export const GET = route(({ hub, me }) => json({ rooms: hub.listRooms(me) }));
export const POST = route(async ({ hub, me, body }) => json({ code: await hub.createRoom(me, body) }), { body: true });
