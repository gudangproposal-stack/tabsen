const CACHE_NAME = 'tabsen-static-v2'

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
            .filter(
              (key) =>
                (key.startsWith('tabsen-static-') || key === 'tabsen-shell-v1') &&
                key !== CACHE_NAME
            )
          .map((key) => caches.delete(key))
      )
      await self.clients.claim()
    })
  )
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (/^\/(api|auth|login|join|dashboard|rest\/v1|auth\/v1|realtime\/v1|storage\/v1)(\/|$)/.test(url.pathname)) return
  if (!url.pathname.startsWith('/_next/static/')) return

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request)
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok) await cache.put(request, response.clone())
      return response
    })
  )
})