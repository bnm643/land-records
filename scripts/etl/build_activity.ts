/**
 * Build the area-activity catalog and the static JSON, Atom, and RSS feeds.
 *
 * Water-right rows come from the IDWR event log. Other rows are dated public
 * notices with a state, and a water area only when a published survey point
 * falls in one. Prices, phones, emails, and street addresses are not kept.
 *
 *   node --experimental-strip-types scripts/etl/build_activity.ts
 *
 * Run weekly, and again after scripts/etl/run_nightly_events.sh. No cron.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { mergeWaterNotices, parseNoticeCatalog, renderNoticeFeed, scrubPublicText, type AreaNotice } from '../../src/activity.ts'
import { parseEventLog, withinDays } from '../../src/events.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const OUT_DIR = path.join(ROOT, 'public', 'data', 'activity')
const SITE = 'https://land-records.pages.dev'
const UA = 'land-records-activity/1.0 (public map; +https://land-records.pages.dev)'
const STATES = ['ID', 'CO', 'UT', 'MT'] as const
const WINDOW_DAYS = 365

const NOT_ADDED = [
  {
    source: 'County tax sales and tax-deed notices',
    reason: 'Idaho, Colorado, Utah, and Montana do not publish one official statewide feed. Each county posts its own notice, often as a PDF or through a third-party auction site, so a collector cannot place them reliably.',
  },
  {
    source: 'Colorado State Land Board auctions',
    reason: 'https://slb.colorado.gov/ refused this collector (HTTP 403). No public JSON or RSS feed was available.',
  },
  {
    source: 'Idaho Department of Lands auctions',
    reason: 'https://www.idl.idaho.gov/leasing/ has no dated list of land sales or auctions that names a place.',
  },
  {
    source: 'Montana DNRC trust-land sales',
    reason: 'https://dnrc.mt.gov/TrustLand describes sales and exchanges and does not list dated notices with a place.',
  },
  {
    source: 'GSA surplus auctions',
    reason: 'https://gsaauctions.gov/ is a personal-property application shell. It did not return a public list of land auctions.',
  },
  {
    source: 'Forest Service timber sales',
    reason: 'Federal Register notices for these four states in the last year did not include a timber-sale notice with a place.',
  },
  {
    source: 'Utah Trust Lands parcel results',
    reason: 'The land-sales page lists parcels with sale prices. Those rows are left out. The auction date itself is kept, without prices or parcel names.',
  },
]

interface Gap { source: string; reason: string }
interface Poly {
  state: string
  area: string
  div?: number
  geometry: { type: string; coordinates: number[][][] | number[][][][] }
}

function isoDay(date = new Date()): string {
  return date.toISOString().slice(0, 10)
}

function addDays(day: string, count: number): string {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json, text/plain, text/html, */*' } })
  if (!response.ok) throw new Error(`${response.status} ${url}`)
  return response.text()
}

async function fetchJson(url: string): Promise<unknown> {
  return JSON.parse(await fetchText(url))
}

function inRing(lon: number, lat: number, ring: number[][]): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0]
    const yi = ring[i][1]
    const xj = ring[j][0]
    const yj = ring[j][1]
    if ((yi > lat) !== (yj > lat) && lon < ((xj - xi) * (lat - yi)) / ((yj - yi) || 1e-15) + xi) inside = !inside
  }
  return inside
}

function inPolygon(lon: number, lat: number, rings: number[][][]): boolean {
  if (!rings.length || !inRing(lon, lat, rings[0])) return false
  for (const hole of rings.slice(1)) {
    if (inRing(lon, lat, hole)) return false
  }
  return true
}

function covers(lon: number, lat: number, geometry: Poly['geometry']): boolean {
  if (geometry.type === 'Polygon') return inPolygon(lon, lat, geometry.coordinates as number[][][])
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates as number[][][][]).some(rings => inPolygon(lon, lat, rings))
  }
  return false
}

function loadPolys(): Poly[] {
  const specs: Array<[string, string, (props: Record<string, unknown>) => { area: string; div?: number } | null]> = [
    ['ID', 'public/data/id-basins.geojson', props => ({ area: String(props.b ?? '') })],
    ['CO', 'public/data/co-districts.geojson', props => ({ area: String(props.id ?? props.b ?? ''), div: typeof props.div === 'number' ? props.div : undefined })],
    ['UT', 'public/data/ut-areas.geojson', props => ({ area: String(props.b ?? '') })],
    ['MT', 'public/data/mt-basins.geojson', props => ({ area: String(props.b ?? '') })],
  ]
  const out: Poly[] = []
  for (const [state, rel, read] of specs) {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')) as { features?: Array<{ properties: Record<string, unknown>; geometry: Poly['geometry'] }> }
    for (const feature of data.features || []) {
      const place = read(feature.properties || {})
      if (!place?.area || !feature.geometry) continue
      out.push({ state, area: place.area, div: place.div, geometry: feature.geometry })
    }
  }
  return out
}

function locate(polys: Poly[], state: string, lon: number, lat: number): { area: string; div?: number } | null {
  const hit = polys.find(poly => poly.state === state && covers(lon, lat, poly.geometry))
  if (!hit) return null
  return { area: hit.area, div: hit.div }
}

function ringCenter(rings: number[][][]): { lon: number; lat: number } | null {
  const ring = rings[0]
  if (!ring?.length) return null
  const xs = ring.map(point => point[0])
  const ys = ring.map(point => point[1])
  return {
    lon: Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) * 1e5) / 1e5,
    lat: Math.round(((Math.min(...ys) + Math.max(...ys)) / 2) * 1e5) / 1e5,
  }
}

const MERIDIANS: Array<[RegExp, string, string]> = [
  [/Boise Meridian/i, 'ID', '08'],
  [/Salt Lake Meridian/i, 'UT', '26'],
  [/Sixth Principal Meridian/i, 'CO', '06'],
  [/Montana Principal Meridian|Principal Meridian, Montana/i, 'MT', '20'],
]

function plssId(state: string, meridian: string, township: number, ns: string, range: number, ew: string): string {
  return `${state}${meridian}${String(township * 10).padStart(4, '0')}${ns.toUpperCase()}${String(range * 10).padStart(4, '0')}${ew.toUpperCase()}0`
}

async function townshipPoint(id: string): Promise<{ lon: number; lat: number } | null> {
  const params = new URLSearchParams({
    where: `PLSSID='${id}'`,
    outFields: 'PLSSID',
    returnGeometry: 'true',
    outSR: '4326',
    f: 'json',
  })
  const url = `https://gis.blm.gov/arcgis/rest/services/Cadastral/BLM_Natl_PLSS_CadNSDI/MapServer/1/query?${params}`
  const data = await fetchJson(url) as { features?: Array<{ geometry?: { rings?: number[][][] } }> }
  const rings = data.features?.[0]?.geometry?.rings
  if (!rings) return null
  return ringCenter(rings)
}

async function placeFromText(text: string, state: string, polys: Poly[]): Promise<{ area: string; div?: number; lat?: number; lon?: number }> {
  const meridian = MERIDIANS.find(([pattern]) => pattern.test(text))
  if (!meridian) return { area: '' }
  const [, gridState, code] = meridian
  if (gridState !== state) return { area: '' }
  const hits: Array<{ area: string; div?: number; lat: number; lon: number }> = []
  for (const match of text.matchAll(/T\.?\s*(\d+)\s*([NS])\.?\s*,?\s*R\.?\s*(\d+)\s*([EW])/gi)) {
    const id = plssId(state, code, Number(match[1]), match[2], Number(match[3]), match[4])
    const point = await townshipPoint(id)
    if (!point) continue
    const area = locate(polys, state, point.lon, point.lat)
    if (!area) continue
    hits.push({ ...area, lat: point.lat, lon: point.lon })
  }
  if (!hits.length) return { area: '' }
  const same = hits.every(hit => hit.area === hits[0].area)
  if (!same) return { area: '' }
  return hits[0]
}

function landState(title: string, abstract: string): string {
  if (/\b(south dakota|north dakota|nevada|wyoming|oregon|arizona|california|new mexico)\b/i.test(title)) return ''
  if (/,\s*(SD|ND|NV|WY|OR|AZ|CA|NM)\b/.test(title)) return ''
  const named: Array<[string, RegExp]> = [
    ['ID', /\bIdaho\b/],
    ['CO', /\bColorado\b/],
    ['UT', /\bUtah\b/],
    ['MT', /\bMontana\b/],
  ]
  const fromTitle = named.filter(([, pattern]) => pattern.test(title)).map(([state]) => state)
  if (fromTitle.length === 1) return fromTitle[0]
  if (fromTitle.length > 1) return ''
  const abbrev: Array<[string, RegExp]> = [
    ['ID', /,\s*ID\b/],
    ['CO', /,\s*CO\b/],
    ['UT', /,\s*UT\b/],
    ['MT', /,\s*MT\b/],
  ]
  const fromAbbrev = abbrev.filter(([, pattern]) => pattern.test(title)).map(([state]) => state)
  if (fromAbbrev.length === 1) return fromAbbrev[0]
  const fromAbstract = named.filter(([, pattern]) => pattern.test(abstract)).map(([state]) => state)
  return fromAbstract.length === 1 ? fromAbstract[0] : ''
}

function includeTitle(title: string): boolean {
  const text = title.toLowerCase()
  if (/environmental impact|resource management plan|notice of intent|nomination|advisory council|filing of /.test(text)) return false
  if (/realty action/.test(text) && /sale|lease|conveyance|classification|segregation/.test(text)) return true
  if (/oil and gas lease/.test(text)) return true
  if (/public land order/.test(text)) return true
  if (/direct sale of public land|competitive sale of public land/.test(text)) return true
  return false
}

function noticeType(title: string): string {
  const text = title.toLowerCase()
  if (/oil and gas|geothermal/.test(text)) return 'mineral_lease'
  if (/public land order/.test(text)) return 'land_order'
  if (/sale/.test(text)) return 'land_sale'
  return 'land_lease'
}

function countyName(text: string): string {
  const match = text.match(/\b([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+County\b/)
  return match ? `${match[1]} County` : ''
}

function shortTitle(title: string, type: string, county: string): string {
  if (county && type === 'land_sale') return `Public land sale in ${county}`
  if (county && type === 'land_lease') return `Public land lease in ${county}`
  if (county && type === 'mineral_lease') return `Oil and gas lease in ${county}`
  const cleaned = title.replace(/^Notice of Realty Action:\s*/i, '').replace(/\s+/g, ' ').trim()
  return cleaned.length > 110 ? `${cleaned.slice(0, 109).trim()}…` : cleaned
}

async function federalRegister(polys: Poly[], since: string, gaps: Gap[]): Promise<AreaNotice[]> {
  const terms = ['Notice of Realty Action', 'oil and gas lease', 'Public Land Order', 'direct sale of public land']
  const seen = new Set<string>()
  const docs: Array<{ number: string; date: string; title: string; abstract: string; url: string }> = []
  try {
    for (const term of terms) {
      const params = new URLSearchParams({
        per_page: '100',
        order: 'newest',
        'conditions[type][]': 'NOTICE',
        'conditions[publication_date][gte]': since,
        'conditions[term]': term,
      })
      const data = await fetchJson(`https://www.federalregister.gov/api/v1/documents.json?${params}`) as {
        results?: Array<{ document_number?: string; publication_date?: string; title?: string; abstract?: string; html_url?: string }>
      }
      for (const row of data.results || []) {
        const number = row.document_number || ''
        if (!number || seen.has(number)) continue
        const title = row.title || ''
        if (!includeTitle(title)) continue
        const state = landState(title, row.abstract || '')
        if (!STATES.includes(state as typeof STATES[number])) continue
        seen.add(number)
        docs.push({
          number,
          date: row.publication_date || '',
          title,
          abstract: row.abstract || '',
          url: row.html_url || `https://www.federalregister.gov/documents/${number}`,
        })
      }
    }
  } catch (error) {
    gaps.push({ source: 'Federal Register', reason: `The document search failed (${error instanceof Error ? error.message : 'request failed'}). No Federal Register notices were added.` })
    return []
  }
  const notices: AreaNotice[] = []
  for (const doc of docs) {
    const state = landState(doc.title, doc.abstract)
    const county = countyName(`${doc.title} ${doc.abstract}`)
    const type = noticeType(doc.title)
    let placed: { area: string; div?: number; lat?: number; lon?: number } = { area: '' }
    try {
      const detail = await fetchJson(`https://www.federalregister.gov/api/v1/documents/${doc.number}.json`) as { raw_text_url?: string }
      if (detail.raw_text_url) {
        const raw = await fetchText(detail.raw_text_url)
        placed = await placeFromText(raw, state, polys)
      }
    } catch (error) {
      gaps.push({ source: `Federal Register ${doc.number}`, reason: `The notice text could not be read for a survey point (${error instanceof Error ? error.message : 'request failed'}). The notice is kept at state level.` })
    }
    const summary = clip(doc.abstract)
    const notice: AreaNotice = {
      id: `fr-${doc.number}`,
      state,
      area: placed.area,
      date: doc.date,
      type,
      title: shortTitle(doc.title, type, county),
      place: county || stateName(state),
      summary: summary || shortTitle(doc.title, type, county),
      url: doc.url,
      source: 'Federal Register',
    }
    if (placed.div != null) notice.div = placed.div
    if (placed.lat != null && placed.lon != null) {
      notice.lat = placed.lat
      notice.lon = placed.lon
    }
    notices.push(notice)
  }
  return notices
}

function clip(text: string, max = 280): string {
  const clean = scrubPublicText(text)
  if (clean.length <= max) return clean
  const cut = clean.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > 40 ? cut.slice(0, space) : cut).trim()}…`
}

function stateName(state: string): string {
  return { ID: 'Idaho', CO: 'Colorado', UT: 'Utah', MT: 'Montana' }[state] || state
}

async function geothermal(gaps: Gap[]): Promise<AreaNotice[]> {
  const url = 'https://www.blm.gov/press-release/blm-hold-idaho-geothermal-lease-sale-strengthen-us-energy-security-and-boost-domestic'
  try {
    const html = await fetchText(url)
    const dated = html.match(/<time[^>]*datetime="(\d{4}-\d{2}-\d{2})/)
    const meta = html.match(/<meta name="description" content="([^"]+)"/)
    if (!dated || !meta) {
      gaps.push({ source: 'BLM Idaho geothermal lease sale', reason: 'The BLM press release did not include a publication date and a description, so it was not added.' })
      return []
    }
    const description = meta[1].replace(/&nbsp;/g, ' ').replace(/&#8217;/g, "'")
    const counties = description.match(/\bin ([A-Za-z][A-Za-z ,]*counties)/)
    return [{
      id: `blm-id-geothermal-${dated[1]}`,
      state: 'ID',
      area: '',
      date: dated[1],
      type: 'mineral_lease',
      title: 'Geothermal lease sale',
      place: counties ? counties[1].replace(/\s+/g, ' ') : 'Idaho',
      summary: clip(description),
      url,
      source: 'Bureau of Land Management',
    }]
  } catch (error) {
    gaps.push({ source: 'BLM Idaho geothermal lease sale', reason: `The BLM press release could not be read (${error instanceof Error ? error.message : 'request failed'}).` })
    return []
  }
}

const MONTHS: Record<string, string> = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
}

async function trustLandAuctions(since: string, today: string, gaps: Gap[]): Promise<AreaNotice[]> {
  const url = 'https://trustlands.utah.gov/work-with-us/surface/land-sales/'
  try {
    const html = await fetchText(url)
    const plain = html.replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ')
    const at = plain.lastIndexOf('Past Auctions')
    if (at < 0) {
      gaps.push({ source: 'Utah Trust Lands land sale auctions', reason: 'The land-sales page no longer has a Past Auctions list, so no auction date was added.' })
      return []
    }
    const section = plain.slice(at, at + 1200)
    const found = new Map<string, string>()
    for (const match of section.matchAll(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:\s*[-–]\s*\d{1,2})?,\s*(\d{4})/gi)) {
      const month = MONTHS[match[1].toLowerCase()]
      const day = match[2].padStart(2, '0')
      const date = `${match[3]}-${month}-${day}`
      if (date < since || date > today) continue
      const label = match[0].replace(/\s+/g, ' ')
      found.set(date, label)
    }
    return [...found.entries()].map(([date, label]) => ({
      id: `ut-sitla-auction-${date}`,
      state: 'UT',
      area: '',
      date,
      type: 'land_sale',
      title: 'Trust land sale auction',
      place: 'Utah',
      summary: `Utah Trust Lands Administration land sale auction, ${label}.`,
      url,
      source: 'Utah Trust Lands Administration',
    }))
  } catch (error) {
    gaps.push({ source: 'Utah Trust Lands land sale auctions', reason: `The land-sales page could not be read (${error instanceof Error ? error.message : 'request failed'}).` })
    return []
  }
}

async function waterFilings(today: string, gaps: Gap[]): Promise<AreaNotice[]> {
  const local = path.join(ROOT, 'public', 'data', 'events', 'all.jsonl')
  try {
    const text = fs.existsSync(local)
      ? fs.readFileSync(local, 'utf8')
      : await fetchText(`${SITE}/data/events/all.jsonl`)
    return mergeWaterNotices(parseEventLog(text)).filter(notice => withinDays(notice.date, WINDOW_DAYS, today))
  } catch (error) {
    gaps.push({ source: 'IDWR water-right filings', reason: `The event log could not be read (${error instanceof Error ? error.message : 'request failed'}). Idaho filings were not refreshed.` })
    return []
  }
}

function assertClean(body: string) {
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(body)) throw new Error('Refusing to write activity data that contains an email')
  if (/\b(?:\+?1[-.\s]*)?(?:\(?\d{3}\)?[-.\s]*)\d{3}[-.\s]*\d{4}\b/.test(body)) throw new Error('Refusing to write activity data that contains a phone number')
  if (/\$\s?\d/.test(body)) throw new Error('Refusing to write activity data that contains a price')
}

function writeFeeds(items: AreaNotice[], today: string, gaps: Gap[]) {
  fs.mkdirSync(OUT_DIR, { recursive: true })
  const notices = parseNoticeCatalog({ items })
  const catalog = {
    generated: today,
    windowDays: WINDOW_DAYS,
    items: notices,
    notAdded: gaps,
  }
  const full = `${JSON.stringify(catalog, null, 2)}\n`
  assertClean(full)
  fs.writeFileSync(path.join(OUT_DIR, 'notices.json'), full)
  const paths: Record<string, { json: string; atom: string; rss: string }> = {}
  for (const state of STATES) {
    const rows = notices.filter(notice => notice.state === state)
    const jsonPath = `/data/activity/${state}.json`
    const atomPath = `/data/activity/${state}.xml`
    const rssPath = `/data/activity/${state}.rss`
    paths[state] = { json: jsonPath, atom: atomPath, rss: rssPath }
    fs.writeFileSync(path.join(OUT_DIR, `${state}.json`), `${JSON.stringify({ state, generated: today, count: rows.length, items: rows }, null, 2)}\n`)
    fs.writeFileSync(path.join(OUT_DIR, `${state}.xml`), renderNoticeFeed(rows, {
      title: `Area activity in ${state}`,
      selfUrl: `${SITE}${atomPath}`,
      format: 'atom',
    }))
    fs.writeFileSync(path.join(OUT_DIR, `${state}.rss`), renderNoticeFeed(rows, {
      title: `Area activity in ${state}`,
      selfUrl: `${SITE}${rssPath}`,
      format: 'rss',
    }))
  }
  fs.writeFileSync(path.join(OUT_DIR, 'all.xml'), renderNoticeFeed(notices, {
    title: 'Area activity',
    selfUrl: `${SITE}/data/activity/all.xml`,
    format: 'atom',
  }))
  fs.writeFileSync(path.join(OUT_DIR, 'all.rss'), renderNoticeFeed(notices, {
    title: 'Area activity',
    selfUrl: `${SITE}/data/activity/all.rss`,
    format: 'rss',
  }))
  const index = {
    generated: today,
    windowDays: WINDOW_DAYS,
    json: '/data/activity/notices.json',
    atom: '/data/activity/all.xml',
    rss: '/data/activity/all.rss',
    states: paths,
    notAdded: gaps.map(gap => gap.source),
  }
  fs.writeFileSync(path.join(OUT_DIR, 'index.json'), `${JSON.stringify(index, null, 2)}\n`)
  const counts: Record<string, number> = {}
  for (const notice of notices) counts[`${notice.state}:${notice.type}`] = (counts[`${notice.state}:${notice.type}`] || 0) + 1
  console.log(JSON.stringify({ items: notices.length, counts, gaps: gaps.length }, null, 2))
}

const today = isoDay()
const since = addDays(today, -WINDOW_DAYS)
const gaps: Gap[] = [...NOT_ADDED]
const polys = loadPolys()
const [water, register, sale, auctions] = await Promise.all([
  waterFilings(today, gaps),
  federalRegister(polys, since, gaps),
  geothermal(gaps),
  trustLandAuctions(since, today, gaps),
])
writeFeeds([...water, ...register, ...sale, ...auctions], today, gaps)
