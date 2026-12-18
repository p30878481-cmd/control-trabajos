// Control de Trabajos — permite abrir la versión web sin señal.
// Si cambias archivos de la app, sube este número para que los teléfonos tomen la versión nueva.
const CACHE = 'control-trabajos-v2.0';
const BASE = ['./', './index.html', './styles.css', './app.js', './datos.js', './hoja.js', './google.js', './ajustes.js', './lista.js', './config.js',
  './manifest.webmanifest', './fonts/inter-latin.woff2', './icons/logo.svg', './icons/favicon.svg', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Solo los archivos de la app. Las llamadas a Google (Drive, Sheets, inicio de sesión) nunca se guardan aquí.
  if (url.origin !== location.origin) return;
  // Primero internet (para tener siempre lo último); si no hay señal, la copia guardada.
  e.respondWith(fetch(req).then((r) => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(req, copia)); }
    return r;
  }).catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('./index.html') : Response.error()))));
});
