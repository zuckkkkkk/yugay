import { route, json, sessionCookie } from '@/src/server/http.mjs';
export const POST = route(({ req }) => json({ ok: true }, 200, { 'set-cookie': sessionCookie(req, '', 0) }), { open: true });
