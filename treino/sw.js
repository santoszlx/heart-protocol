// Funciona sem internet: busca na rede primeiro e usa a cópia guardada se falhar.
const CACHE = 'treino-v3', VISAO = 'treino-visao-1';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'dados.js', 'bonecos.js', 'medidor.js', 'app.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('treino-') && k !== CACHE && k !== VISAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  // O medidor é grande e não muda: depois da primeira vez, vem sempre do aparelho.
  if (e.request.url.includes('/visao/')) {
    e.respondWith(caches.open(VISAO).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
