/* Deixa o módulo Serviços abrir sem sinal: tenta a internet primeiro; se falhar, usa a última cópia guardada. */
const CAIXA = "on-servicos-1";
const BASE = ["servicos.html", "vendor/supabase.js", "vendor/jspdf.umd.min.js", "vendor/leaflet/leaflet.js", "vendor/leaflet/leaflet.css",
  "js/config.js", "js/db.js", "js/servicos-pdf.js?v=1", "js/servicos.js?v=1", "js/global.js?v=14", "assets/on-logo.png"];
self.addEventListener("install", e => e.waitUntil(caches.open(CAIXA).then(c => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith("on-servicos-") && k !== CAIXA) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CAIXA);
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
      const r = await fetch(e.request, { signal: ctl.signal }); clearTimeout(t);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (x) {
      const g = await c.match(e.request) || await c.match(e.request, { ignoreSearch: true });
      if (g) return g;
      throw x;
    }
  })());
});
