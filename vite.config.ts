import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import tailwindcss from '@tailwindcss/vite'
import { parseNoticeCatalog } from './src/activity.ts'
import { handleFeed, parseCatalog } from './src/areaFeed.ts'
import { onRequestGet as nidProxy } from './functions/api/nid.ts'
import { onRequestGet as epaProxy } from './functions/api/epa.ts'
import { onRequestGet as cdlProxy } from './functions/api/cdl-tile.ts'
import { onRequestGet as hmsProxy } from './functions/api/hms-smoke.ts'

function requestFromNode(req: IncomingMessage): Request {
  const host = req.headers.host || 'localhost'
  const url = new URL(req.url || '/', `http://${host}`)
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === 'string') headers.set(key, value)
    else if (Array.isArray(value)) headers.set(key, value.join(', '))
  }
  return new Request(url, { method: req.method || 'GET', headers })
}

async function writePagesResponse(res: ServerResponse, response: Response) {
  res.statusCode = response.status
  response.headers.forEach((value, key) => {
    res.setHeader(key, value)
  })
  res.end(Buffer.from(await response.arrayBuffer()))
}

/** Serve map proxies in Vite dev and preview the same way Pages functions do. */
function pagesProxyPlugin(): Plugin {
  const serve = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const pathOnly = (req.url || '/').split('?')[0]
    const handler = pathOnly === '/api/nid' ? nidProxy
      : pathOnly === '/api/epa' ? epaProxy
        : pathOnly === '/api/cdl-tile' ? cdlProxy
          : pathOnly === '/api/hms-smoke' ? hmsProxy
            : null
    if (!handler) {
      next()
      return
    }
    void handler({ request: requestFromNode(req) }).then(response => writePagesResponse(res, response)).catch(() => {
      res.statusCode = 504
      res.setHeader('Content-Type', 'application/geo+json; charset=utf-8')
      res.end(JSON.stringify({ type: 'FeatureCollection', features: [] }))
    })
  }
  return {
    name: 'pages-map-proxies',
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
  }
}

/** Serve /api/feed in `npm run dev` the same way the Pages function does. */
function devAreaFeedPlugin(): Plugin {
  return {
    name: 'dev-area-feed',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const raw = req.url || '/'
        const pathOnly = raw.split('?')[0]
        if (pathOnly !== '/api/feed') {
          next()
          return
        }
        const root = server.config.root
        const changesFile = path.resolve(root, 'public/data/changes/recent.json')
        const noticeFile = path.resolve(root, 'public/data/activity/notices.json')
        const catalog = fs.existsSync(changesFile) ? parseCatalog(JSON.parse(fs.readFileSync(changesFile, 'utf8'))) : null
        const notices = fs.existsSync(noticeFile) ? parseNoticeCatalog(JSON.parse(fs.readFileSync(noticeFile, 'utf8'))) : []
        const host = req.headers.host || 'localhost'
        const result = handleFeed(new URL(raw, `http://${host}`), catalog, undefined, notices)
        res.statusCode = result.status
        res.setHeader('Content-Type', result.contentType)
        res.setHeader('Cache-Control', 'no-store')
        res.end(result.body)
      })
    },
  }
}

/** Serve private/watchlist.json at /watchlist.local.json in `npm run dev` only — never copied to dist/. */
function devWatchlistPlugin(): Plugin {
  return {
    name: 'dev-watchlist',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] !== '/watchlist.local.json') {
          next()
          return
        }
        const file = path.resolve(server.config.root, 'private/watchlist.json')
        if (!fs.existsSync(file)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        fs.createReadStream(file).pipe(res)
      })
    },
  }
}

/** Serve the project LICENSE as UTF-8 plain text in dev and preview. */
function licenseTextPlugin(): Plugin {
  const serveLicense = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?')[0] !== '/LICENSE') {
      next()
      return
    }
    const file = [path.resolve(process.cwd(), 'dist/LICENSE'), path.resolve(process.cwd(), 'public/LICENSE')]
      .find(candidate => fs.existsSync(candidate))
    if (!file) {
      res.statusCode = 404
      res.end()
      return
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    fs.createReadStream(file).pipe(res)
  }
  return {
    name: 'license-text',
    configureServer(server) {
      server.middlewares.use(serveLicense)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serveLicense)
    },
  }
}

/** After the production build, list hashed shell files the service worker should precache. */
function pwaPrecachePlugin(): Plugin {
  return {
    name: 'pwa-precache',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(process.cwd(), 'dist')
      const urls = new Set<string>([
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
      ])
      const assets = path.join(dist, 'assets')
      if (fs.existsSync(assets)) {
        for (const name of fs.readdirSync(assets)) {
          if (/\.(js|css|mjs)$/.test(name)) urls.add(`/assets/${name}`)
        }
      }
      fs.writeFileSync(path.join(dist, 'sw-precache.json'), JSON.stringify({ urls: [...urls] }, null, 2))
    },
  }
}

/** The public site is dist/ only. Basin-34 investigative extracts stay in the repo and are not shipped. */
function omitPrivateExtracts(): Plugin {
  const drop = [
    'data/landsat',
    'data/wd34-pods.geojson',
    'data/wd34-wells.geojson',
    'data/wd34-pou.geojson',
    'data/wd34-admin-reaches.geojson',
    'data/wd34-accounting.json',
    'data/nhd-canals-pipelines.geojson',
    'data/nhd-mainstem.geojson',
    'data/nhd-sinks.geojson',
    'data/nwi-riparian.geojson',
    'data/gages.geojson',
    'data/flow-extent-indicators.geojson',
    'data/basin-boundary.geojson',
    'data/manifest.json',
  ]
  return {
    name: 'omit-private-extracts',
    apply: 'build',
    closeBundle() {
      const dist = path.resolve(process.cwd(), 'dist')
      for (const rel of drop) {
        fs.rmSync(path.join(dist, rel), { recursive: true, force: true })
      }
    },
  }
}

export default defineConfig({
  plugins: [
    tailwindcss(),
    licenseTextPlugin(),
    pagesProxyPlugin(),
    devAreaFeedPlugin(),
    devWatchlistPlugin(),
    omitPrivateExtracts(),
    pwaPrecachePlugin(),
  ],
  build: {
    sourcemap: false,
  },
})
