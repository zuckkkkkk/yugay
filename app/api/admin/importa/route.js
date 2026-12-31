import { route, json } from '@/src/server/http.mjs';
// dati esportati dal vecchio sito su Cloudflare (npm run esporta)
export const POST = route(async ({ hub, body }) => json(await hub.importa(body)), { admin: true, body: 200 * 1024 * 1024 });
