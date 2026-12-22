// Freno ai tentativi di login: conta solo gli errori, in memoria.
export function limiter(max, windowMs) {
  const hits = new Map();
  return {
    blocked(key, now = Date.now()) { const h = hits.get(key); return !!h && now < h.until && h.n >= max; },
    fail(key, now = Date.now()) {
      if (hits.size > 5000) for (const [k, h] of hits) if (now >= h.until) hits.delete(k);
      const h = hits.get(key);
      if (h && now < h.until) h.n++; else hits.set(key, { n: 1, until: now + windowMs });
    },
    undo(key) { const h = hits.get(key); if (h && h.n > 0) h.n--; },
    clear(key) { hits.delete(key); },
  };
}
