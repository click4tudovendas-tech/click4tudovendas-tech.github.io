// Service worker do app web (PWA) — gerado por preparar-web.py.
// Estrategia: navegacao/index = network-first (nunca serve versao velha
// tendo rede); demais arquivos do proprio app = cache-first (assets com
// hash no nome). Chamadas a outros dominios (licencas, fontes) nao sao
// interceptadas.
const CACHE = 'c4t-receitas-web-v34';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const ehNavegacao = req.mode === 'navigate' ||
    url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');

  if (ehNavegacao) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.status === 200) {
            const clone = resp.clone();
            caches.open(CACHE).then((c) => c.put(req, clone)).catch(() => undefined);
          }
          return resp;
        })
        .catch(() => caches.match(req).then((m) => m || caches.match(new URL('index.html', self.registration.scope))))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((resp) => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE).then((c) => c.put(req, clone)).catch(() => undefined);
        }
        return resp;
      });
    })
  );
});
