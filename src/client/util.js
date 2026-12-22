// Funzioni comuni a tutte le schermate.
export const $ = s => document.querySelector(s);
export const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const short = name => name.replace('Teletubbylandia! ', '').replace('certificata - ', '');
export const cardImg = (code, big) => `/img/${code}${big ? '' : '-t'}.webp`;
export const S = { me: null, onUnauthorized: null };
// la sessione sta in un cookie che lo script non può leggere: qui si ricorda solo chi è entrato
export function setMe(me) { S.me = me; try { if (me) localStorage.setItem('tt_me', JSON.stringify(me)); else localStorage.removeItem('tt_me'); } catch {} }
try { S.me = JSON.parse(localStorage.getItem('tt_me') || 'null'); } catch {}
export async function api(path, body, method) {
  const m = method || (body ? 'POST' : 'GET');
  const r = await fetch(path, { method: m, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/api/login') { if (S.onUnauthorized) S.onUnauthorized(); throw new Error(j.error || 'Login scaduto'); }
  if (!r.ok) throw new Error(j.error || 'Errore');
  return j;
}
export function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.add('hidden'), 3200); }
