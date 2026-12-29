// Abre sempre da cópia guardada, então funciona sem internet e com sinal ruim.
// IMPORTANTE: ao mudar qualquer arquivo desta pasta, troque o número de CACHE. É isso que faz
// os aparelhos baixarem a versão nova: ela é instalada por trás e aparece na próxima abertura.
const CACHE = 'treino-v6', VISAO = 'treino-visao-1';
const ARQUIVOS = ['./', 'index.html', 'app.css', 'inter.woff2', 'dados.js', 'bonecos.js', 'medidor.js', 'agenda.js', 'relatorio.js', 'app.js', 'manifest.webmanifest', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS.map(a => new Request(a, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('treino-') && k !== CACHE && k !== VISAO).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (e.request.method !== 'GET' || !u.startsWith(self.registration.scope)) return;
  // O medidor é grande e só alguns usam: é guardado na primeira vez que alguém envia um vídeo.
  const nome = u.includes('/visao/') ? VISAO : CACHE;
  e.respondWith(caches.open(nome).then(c => c.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(n => {
    if (nome === VISAO && n.ok) c.put(e.request, n.clone());
    return n;
  }))));
});
