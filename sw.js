// Service worker de Zancada: guarda la app para usarla sin conexión.
// Al cambiar cualquier archivo de la app, sube VERSION aquí, el ?v= de index.html y APP_VERSION de base.js.
const VERSION = "zancada-v7";
const SHELL = [
  "./",
  "index.html",
  "css/app.css?v=7",
  "js/base.js?v=7",
  "js/plan.js?v=7",
  "js/auditor.js?v=7",
  "js/regulador.js?v=7",
  "js/metas.js?v=7",
  "js/fuerza.js?v=7",
  "js/actividad.js?v=7",
  "js/almacen.js?v=7",
  "js/importar.js?v=7",
  "js/config.js?v=7",
  "js/registro.js?v=7",
  "js/connect.js?v=7",
  "js/suite.js?v=7",
  "js/guia.js?v=7",
  "js/carreras.js?v=7",
  "js/reloj.js?v=7",
  "js/voz.js?v=7",
  "js/ui.js?v=7",
  "vendor/fit-file-parser-7.1.0.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("zancada-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;     // nada de fuera (Garmin, en el futuro, va directo)
  if (url.pathname.startsWith(new URL("landing/", self.registration.scope).pathname)) return;     // la página de descarga va siempre por la red y no sustituye a la app guardada
  // Páginas: primero la red (para coger versiones nuevas), si no hay, la copia guardada
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put("index.html", copy)); return r; })
        .catch(() => caches.match("index.html").then(r => r || caches.match("./")))
    );
    return;
  }
  // Lo demás: la copia guardada y, si no está, la red (y se guarda)
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    }))
  );
});
