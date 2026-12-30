// Macht die App ohne Internet startfähig. Bei jeder Änderung an den Dateien VERSION erhöhen.
const VERSION = 'darts-3';
const FILES = ['./', 'index.html', 'config.js', 'core.js', 'bots.js', 'cloud.js', 'store.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png',
  ...[400, 500, 600].map(w => `fonts/barlow-latin-${w}-normal.woff2`), ...[600, 700].map(w => `fonts/barlow-condensed-latin-${w}-normal.woff2`)];
addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('darts-') && k !== VERSION).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' && await c.match('index.html')) || fetch(e.request)));
});
