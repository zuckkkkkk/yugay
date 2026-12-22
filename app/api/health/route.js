import { getHub, json } from '@/src/server/http.mjs';
export const dynamic = 'force-dynamic';
export async function GET() {
  try { getHub().db.kv.get('health'); return json({ ok: true }); } catch { return json({ ok: false }, 503); }
}
