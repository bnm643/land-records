/* Open Land Records service worker.
 * Precaches the app shell and core UI data. Runtime strategies:
 * - navigations: network first, cache fallback
 * - hashed JS/CSS/workers: cache first
 * - same-origin data: stale-while-revalidate
 * - map tiles and PMTiles: cache first, with Range slicing for archives
 * - API GET: network first
 */
const VERSION = 'lr-pwa-v3'
const SHELL = `${VERSION}-shell`
const DATA = `${VERSION}-data`
const TILES = `${VERSION}-tiles`
const RUNTIME = `${VERSION}-runtime`
const KEEP = new Set([SHELL, DATA, TILES, RUNTIME])

const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
  '/icons/apple-touch-icon.png',
  '/data/layers.json',
  '/data/states.json',
  '/data/county-coverage.json',
  '/data/state-borders.geojson',
]

// Live weather feeds change every few minutes. The page asks the network every time, so radar,
// alerts, and wind never come back from a cache.
const LIVE_HOSTS = [
  'mesonet.agron.iastate.edu',
  'opengeo.ncep.noaa.gov',
  'mapservices.weather.noaa.gov',
  'api.weather.gov',
  'api.open-meteo.com',
  'geocode.arcgis.com',
  'enviroatlas.epa.gov',
  'gis.ncdc.noaa.gov',
  'www.ncei.noaa.gov',
]

const TILE_HOSTS = [
  'services.arcgisonline.com',
  'server.arcgisonline.com',
  'tile.openstreetmap.org',
  'basemap.nationalmap.gov',
  'elevation.nationalmap.gov',
  'protomaps.github.io',
  'pub-3b137df492f0441da681070e77bf4091.r2.dev',
]

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL)
    const urls = await precacheUrls()
    await Promise.all(urls.map(url => cacheUrl(cache, url)))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith('lr-pwa-') && !KEEP.has(key)).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting()
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return
  // SONRIS repeats Access-Control-Allow-Origin. A service-worker fetch cannot read that response,
  // and the page loads Louisiana wells as a JSONP script instead.
  if (url.hostname === 'sonris-gis.dnr.la.gov') return
  if (LIVE_HOSTS.includes(url.hostname)) return
  event.respondWith(handleFetch(request, url))
})

async function precacheUrls() {
  try {
    const res = await fetch('/sw-precache.json', { cache: 'no-store' })
    if (res.ok) {
      const body = await res.json()
      if (Array.isArray(body.urls) && body.urls.length) return unique([...CORE, ...body.urls])
    }
  } catch {
    /* first install in dev has no generated list */
  }
  return CORE
}

async function cacheUrl(cache, url) {
  try {
    const res = await fetch(url, { cache: 'reload' })
    if (res.ok) await cache.put(url, res)
  } catch {
    /* skip a missing optional asset */
  }
}

function unique(urls) {
  return [...new Set(urls)]
}

async function handleFetch(request, url) {
  if (request.mode === 'navigate') return networkFirst(request, SHELL, '/index.html')
  if (url.pathname.endsWith('.pmtiles') || (request.headers.has('Range') && url.pathname.endsWith('.pmtiles'))) {
    return cacheFirstRange(request, TILES)
  }
  if (url.origin === self.location.origin) {
    if (url.pathname === '/sw.js' || url.pathname === '/sw-precache.json') {
      return fetch(request)
    }
    if (url.pathname.startsWith('/api/')) return networkFirst(request, RUNTIME)
    if (isHashedAsset(url.pathname) || isShellAsset(url.pathname)) {
      return cacheFirst(request, SHELL)
    }
    if (url.pathname.startsWith('/data/')) {
      if (request.headers.has('Range')) {
        return cacheFirstRange(request, TILES)
      }
      return staleWhileRevalidate(request, DATA)
    }
    return staleWhileRevalidate(request, RUNTIME)
  }
  if (isTileHost(url.hostname) || looksLikeTile(url)) return cacheFirst(request, TILES)
  return staleWhileRevalidate(request, RUNTIME)
}

function isHashedAsset(pathname) {
  return pathname.startsWith('/assets/')
}

function isShellAsset(pathname) {
  return pathname === '/manifest.webmanifest'
    || pathname === '/favicon.svg'
    || pathname.startsWith('/icons/')
}

function isTileHost(hostname) {
  return TILE_HOSTS.some(host => hostname === host || hostname.endsWith(`.${host}`))
}

function looksLikeTile(url) {
  return /\/tile\/\d+\/\d+\/\d+/.test(url.pathname) || /\/\d+\/\d+\/\d+\.(png|jpg|jpeg|webp)$/.test(url.pathname)
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request, { ignoreVary: true })
  if (cached) return cached
  try {
    const res = await fetch(request)
    // Fire and forget so a slow CacheStorage write never holds back the tile.
    if (res.ok) void cache.put(request, res.clone()).catch(() => {})
    return res
  } catch (err) {
    const fallback = await caches.match(request, { ignoreVary: true })
    if (fallback) return fallback
    throw err
  }
}

async function cacheFirstRange(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request.url, { ignoreVary: true })
    || await caches.match(request.url, { ignoreVary: true })
  if (cached) return sliceRange(cached, request)
  // Pass Range requests straight through to the network so multi-hundred-MB PMTiles
  // archives are never fetched in full or materialized into RAM per tile.
  return fetch(request)
}

async function sliceRange(cached, request) {
  const range = request.headers.get('Range')
  if (!range) return cached
  const match = /^bytes=(\d+)-(\d+)?$/.exec(range)
  if (!match) return cached
  // Use Blob.slice() instead of arrayBuffer() so offline archives are sliced without
  // copying hundreds of megabytes into renderer RAM on every concurrent tile request.
  const blob = await cached.blob()
  const total = blob.size
  const start = Number(match[1])
  const end = match[2] ? Number(match[2]) : total - 1
  if (!Number.isFinite(start) || start >= total) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } })
  }
  const stop = Math.min(end, total - 1)
  const slice = blob.slice(start, stop + 1)
  const headers = new Headers(cached.headers)
  headers.set('Content-Range', `bytes ${start}-${stop}/${total}`)
  headers.set('Content-Length', String(slice.size))
  headers.set('Accept-Ranges', 'bytes')
  return new Response(slice, { status: 206, statusText: 'Partial Content', headers })
}

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName)
  try {
    const res = await fetch(request)
    if (res.ok) await cache.put(fallbackUrl || request, res.clone())
    return res
  } catch (err) {
    const cached = await cache.match(fallbackUrl || request, { ignoreVary: true })
      || await caches.match(fallbackUrl || request, { ignoreVary: true })
    if (cached) return cached
    throw err
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const cached = await cache.match(request, { ignoreVary: true })
    || await caches.match(request, { ignoreVary: true })
  const fetching = fetch(request).then(res => {
    if (res.ok) cache.put(request, res.clone())
    return res
  }).catch(() => null)
  if (cached) {
    void fetching
    return cached
  }
  const fresh = await fetching
  if (fresh) return fresh
  return new Response('Offline', { status: 503, statusText: 'Offline' })
}
