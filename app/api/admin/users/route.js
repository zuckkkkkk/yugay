import { route, json } from '@/src/server/http.mjs';
export const GET = route(({ hub }) => json({ users: hub.users.list() }), { admin: true });
export const POST = route(async ({ hub, body }) => json({ user: await hub.users.create(body) }), { admin: true, body: true });
