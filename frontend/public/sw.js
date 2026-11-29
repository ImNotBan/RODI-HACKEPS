/* Rodi Vision PWA shell. Analysis requests and private media are never cached. */
const CACHE_NAME = 'rodi-vision-shell-v2'
const CACHE_PREFIX = 'rodi-vision-shell-'
const BUILD_MANIFEST = '/.vite/manifest.json'
const APP_SHELL = [
  '/',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/apple-touch-icon.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/icon.svg',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const response = await fetch(BUILD_MANIFEST, { cache: 'no-store' })
      if (!response.ok) throw new Error('Vite build manifest is unavailable')

      const manifest = await response.json()
      const buildAssets = Object.values(manifest).flatMap((entry) => {
        const paths = [entry.file, ...(entry.css || []), ...(entry.assets || [])]
        return paths.filter(Boolean).map((path) => `/${path.replace(/^\/+/, '')}`)
      })

      await cache.addAll([...new Set([...APP_SHELL, BUILD_MANIFEST, ...buildAssets])])
    }),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)

  const isStaticAsset =
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/favicon.svg' ||
    url.pathname === BUILD_MANIFEST ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/icons/')

  // API responses, uploads, media and cross-origin resources always use the network directly.
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/') ||
    (request.mode !== 'navigate' && !isStaticAsset)
  ) {
    return
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => {
        return (await caches.match('/')) || Response.error()
      }),
    )
    return
  }

  event.respondWith(
    caches.match(request).then(async (cached) => {
      if (cached) return cached
      const response = await fetch(request)
      if (response.ok && response.type === 'basic') {
        const copy = response.clone()
        const cache = await caches.open(CACHE_NAME)
        await cache.put(request, copy)
      }
      return response
    }),
  )
})
