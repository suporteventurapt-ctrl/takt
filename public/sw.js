// Takt — Service Worker mínimo.
// Regras:
//  • Só trata GET do próprio domínio. Supabase (API, Auth, Storage, Realtime) é cross-origin
//    e passa SEMPRE direto à rede — sessões e dados nunca vêm da cache.
//  • /assets/* (ficheiros com hash do Vite): cache-first, são imutáveis.
//  • Tudo o resto (navegação, manifest, ícones): network-first, cache só como fallback offline.
const CACHE = 'takt-v3'
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/apple-touch-icon.png', '/favicon.ico']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))))
  self.clients.claim()
})

const put = (req, res) => {
  if (res.ok && res.type === 'basic') {
    const copy = res.clone()
    caches.open(CACHE).then((c) => c.put(req, copy))
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase e outros domínios: sem SW

  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => put('/index.html', res)).catch(() => caches.match('/index.html')))
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))))
    return
  }

  e.respondWith(fetch(req).then((res) => put(req, res)).catch(() => caches.match(req)))
})
