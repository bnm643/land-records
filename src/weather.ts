/** Weather layers and the What's here readout. Every feed is free, keyless, and CORS-open.
 * Nothing is requested until a layer is switched on, and nothing here is hosted by this site.
 *
 * - NEXRAD base reflectivity: NOAA NCEP mosaic (Iowa Environmental Mesonet cached tiles as fallback), via the nexrad:// protocol.
 * - GOES infrared clouds: Iowa Environmental Mesonet GOES-West and GOES-East CONUS channel 13 tiles, via the goes:// protocol.
 * - Watches, warnings, and advisories: the NOAA/NWS "watch_warn_adv" map service, which carries the
 *   drawn polygon for every active product. (api.weather.gov/alerts/active leaves geometry null for
 *   almost every zone-based alert, so the map reads the NWS polygons and asks api.weather.gov for the
 *   full record only when an alert is clicked.)
 * - Wind and current conditions: Open-Meteo current-weather API (CC BY 4.0, NOAA/DWD/ECMWF models).
 * - Live snow depth and snow water equivalent: NOAA NOHRSC Snow Analysis MapServer (1 km, public domain).
 */

export const RADAR_LAYER_ID = 'weather-nexrad-radar'
export const GOES_CLOUDS_LAYER_ID = 'weather-goes-clouds'
export const ALERTS_LAYER_ID = 'weather-nws-alerts'
export const WIND_LAYER_ID = 'weather-wind'
export const SNOW_DEPTH_LAYER_ID = 'weather-snow-depth'
export const SNOW_SWE_LAYER_ID = 'weather-snow-swe'

export const WEATHER_LAYER_IDS = [
  GOES_CLOUDS_LAYER_ID,
  RADAR_LAYER_ID,
  ALERTS_LAYER_ID,
  WIND_LAYER_ID,
  SNOW_DEPTH_LAYER_ID,
  SNOW_SWE_LAYER_ID,
] as const

export const WEATHER_VIEWPORT_DATASETS = ['nws-alerts', 'wind'] as const

export function isWeatherLayer(layerId: string | null | undefined): boolean {
  if (!layerId) return false
  const base = layerId.split('--')[0]
  return (WEATHER_LAYER_IDS as readonly string[]).includes(base)
}

export function isWeatherViewportDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (WEATHER_VIEWPORT_DATASETS as readonly string[]).includes(dataset)
}

/** Wait this long after the map stops moving before a weather request goes out. */
export const WEATHER_DEBOUNCE_MS = 450
/** Radar mosaics, alerts, and model winds refresh on this cadence while their layer is on. */
export const WEATHER_REFRESH_MS = 5 * 60 * 1000
export const WEATHER_TIMEOUT_MS = 12_000

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

/* ---------- NEXRAD radar ---------- */

/** MapLibre protocol (see radarTiles.ts): NOAA NCEP NEXRAD mosaic with an Iowa Mesonet fallback, timeouts, and a breaker. */
export const RADAR_TILE_BASE = 'nexrad://{z}/{x}/{y}'
export const RADAR_OPACITY = 0.65
/** The mosaic is about 1 km. MapLibre overzooms past this. */
export const RADAR_MAXZOOM = 12
export const RADAR_ATTRIBUTION = 'NOAA National Weather Service NEXRAD; Iowa Environmental Mesonet'

/* ---------- GOES satellite clouds ---------- */

export const GOES_TILE_BASE = 'goes://{z}/{x}/{y}'
export const GOES_OPACITY = 0.48
export const GOES_MAXZOOM = 8
export const GOES_ATTRIBUTION = 'NOAA GOES; Iowa Environmental Mesonet'

export function goesTileUrl(bucket?: number, frame?: string | null): string {
  const params = new URLSearchParams()
  if (frame && /^\d{12}$/.test(frame)) params.set('frame', frame)
  else if (bucket != null) params.set('t', String(Math.floor(bucket)))
  const query = params.toString()
  return query ? `${GOES_TILE_BASE}?${query}` : GOES_TILE_BASE
}

/** Tile template. The bucket changes every refresh so the browser asks for a fresh mosaic.
 * An archive `frame` stamp loads that IEM composite instead of the live mosaic. */
export function radarTileUrl(bucket?: number, frame?: string | null): string {
  const params = new URLSearchParams()
  if (frame && /^\d{12}$/.test(frame)) params.set('frame', frame)
  else if (bucket != null) params.set('t', String(Math.floor(bucket)))
  const query = params.toString()
  return query ? `${RADAR_TILE_BASE}?${query}` : RADAR_TILE_BASE
}

export function radarBucket(now: number = Date.now()): number {
  return Math.floor(now / WEATHER_REFRESH_MS)
}

/** Standard NEXRAD n0q colors for the dBZ classes the key names. */
export const RADAR_LEGEND = [
  { label: '5–15 dBZ drizzle', color: '#019ff4', shape: 'square' as const },
  { label: '20–30 light rain', color: '#02fd02', shape: 'square' as const },
  { label: '35–40 moderate', color: '#fdf802', shape: 'square' as const },
  { label: '45–50 heavy', color: '#fd9500', shape: 'square' as const },
  { label: '55–60 intense', color: '#fd0000', shape: 'square' as const },
  { label: '65+ hail', color: '#f800fd', shape: 'square' as const },
]

/* ---------- NWS alerts ---------- */

export const ALERT_SERVICE =
  'https://mapservices.weather.noaa.gov/eventdriven/rest/services/WWA/watch_warn_adv/MapServer/1'
export const ALERT_API = 'https://api.weather.gov/alerts/'
export const ALERT_MIN_ZOOM = 3
export const ALERT_MAX_FEATURES = 1500

export type AlertCategory = 'fire' | 'flood' | 'wind' | 'winter' | 'storm' | 'other'

export const ALERT_COLORS: Record<AlertCategory, string> = {
  fire: '#e11d48',
  flood: '#16a34a',
  wind: '#d97706',
  winter: '#2563eb',
  storm: '#9333ea',
  other: '#64748b',
}

export const ALERT_LEGEND = [
  { label: 'Red flag / fire weather', color: ALERT_COLORS.fire, shape: 'square' as const },
  { label: 'Flood / flash flood', color: ALERT_COLORS.flood, shape: 'square' as const },
  { label: 'High wind / wind advisory', color: ALERT_COLORS.wind, shape: 'square' as const },
  { label: 'Winter / freeze / frost', color: ALERT_COLORS.winter, shape: 'square' as const },
  { label: 'Severe thunderstorm / tornado', color: ALERT_COLORS.storm, shape: 'square' as const },
  { label: 'Other', color: ALERT_COLORS.other, shape: 'square' as const },
]

/** Hazard class for an NWS product name such as "Wind Advisory" or "Red Flag Warning". */
export function alertCategory(event: unknown): AlertCategory {
  const text = String(event ?? '').toLowerCase()
  if (!text.trim()) return 'other'
  if (/tornado|severe thunderstorm|severe t-storm/.test(text)) return 'storm'
  if (/red flag|fire weather/.test(text)) return 'fire'
  if (/flood/.test(text)) return 'flood'
  if (/winter|snow|blizzard|ice storm|freez|frost|wind chill|cold|sleet|avalanche/.test(text)) return 'winter'
  if (/wind/.test(text)) return 'wind'
  return 'other'
}

export function alertColor(event: unknown): string {
  return ALERT_COLORS[alertCategory(event)]
}

/** Simplification tolerance in degrees. Wide views get coarser outlines. */
export function alertOffsetDegrees(zoom: number): number {
  if (!Number.isFinite(zoom)) return 0.05
  const offset = 360 / (512 * 2 ** zoom)
  return Math.round(Math.min(0.2, Math.max(0.001, offset)) * 10000) / 10000
}

export function alertsInView(zoom: number): boolean {
  return Number.isFinite(zoom) && zoom >= ALERT_MIN_ZOOM
}

function clampBox(box: ViewBox): ViewBox {
  return {
    west: Math.max(-180, Math.min(180, box.west)),
    east: Math.max(-180, Math.min(180, box.east)),
    south: Math.max(-90, Math.min(90, box.south)),
    north: Math.max(-90, Math.min(90, box.north)),
  }
}

export function alertQueryUrl(box: ViewBox, zoom: number): string {
  const view = clampBox(box)
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${view.west.toFixed(4)},${view.south.toFixed(4)},${view.east.toFixed(4)},${view.north.toFixed(4)}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'prod_type,url,cap_id,onset,expiration,ends,issuance',
    outSR: '4326',
    returnGeometry: 'true',
    maxAllowableOffset: String(alertOffsetDegrees(zoom)),
    geometryPrecision: '3',
    resultRecordCount: String(ALERT_MAX_FEATURES),
    f: 'geojson',
  })
  return `${ALERT_SERVICE}/query?${params.toString()}`
}

function clean(value: unknown): string {
  if (value == null) return ''
  return String(value).trim()
}

function validTime(value: unknown): string {
  const text = clean(value)
  return text && !Number.isNaN(Date.parse(text)) ? text : ''
}

function httpsUrl(value: unknown): string {
  const text = clean(value)
  if (!text) return ''
  try {
    const url = new URL(text)
    return url.protocol === 'https:' ? url.toString() : ''
  } catch {
    return ''
  }
}

export interface AlertProps {
  event: string
  cat: AlertCategory
  color: string
  url: string
  capId: string
  onset: string
  expires: string
  ends: string
  issued: string
}

export interface AlertFeature {
  type: 'Feature'
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown }
  properties: AlertProps
}

/** Active alerts that have a polygon. Rows without geometry or a product name are dropped, and the
 * same alert twice shows once. */
export function alertFeatures(payload: unknown): AlertFeature[] {
  const rows = payload && typeof payload === 'object' ? (payload as { features?: unknown }).features : null
  if (!Array.isArray(rows)) return []
  const out: AlertFeature[] = []
  const seen = new Set<string>()
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue
    const item = row as { geometry?: { type?: string; coordinates?: unknown } | null; properties?: Record<string, unknown> | null }
    const geometry = item.geometry
    if (!geometry || (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon')) continue
    if (!Array.isArray(geometry.coordinates) || !geometry.coordinates.length) continue
    const props = item.properties || {}
    const event = clean(props.prod_type) || clean(props.event)
    if (!event) continue
    const capId = clean(props.cap_id)
    const url = httpsUrl(props.url) || (capId ? `${ALERT_API}${encodeURIComponent(capId)}` : '')
    const key = `${capId || url || event}|${JSON.stringify(geometry.coordinates).length}`
    if (seen.has(key)) continue
    seen.add(key)
    const cat = alertCategory(event)
    out.push({
      type: 'Feature',
      geometry: geometry as AlertFeature['geometry'],
      properties: {
        event,
        cat,
        color: ALERT_COLORS[cat],
        url,
        capId,
        onset: validTime(props.onset),
        expires: validTime(props.expiration),
        ends: validTime(props.ends),
        issued: validTime(props.issuance),
      },
    })
  }
  return out
}

export function alertCollection(payload: unknown): { type: 'FeatureCollection'; features: AlertFeature[] } {
  return { type: 'FeatureCollection', features: alertFeatures(payload) }
}

/** Full NWS record for one alert. api.weather.gov is CORS open. */
export function alertDetailUrl(props: { url?: unknown; capId?: unknown }): string {
  const direct = httpsUrl(props.url)
  if (direct && new URL(direct).hostname === 'api.weather.gov') return direct
  const id = clean(props.capId)
  return id ? `${ALERT_API}${encodeURIComponent(id)}` : ''
}

export interface AlertDetail {
  event: string
  severity: string
  urgency: string
  headline: string
  area: string
  effective: string
  expires: string
  ends: string
  sender: string
}

/** Read an api.weather.gov alert record. Missing fields stay empty strings. */
export function parseAlertDetail(payload: unknown): AlertDetail | null {
  if (!payload || typeof payload !== 'object') return null
  const raw = payload as { properties?: Record<string, unknown> }
  const props = raw.properties && typeof raw.properties === 'object' ? raw.properties : (payload as Record<string, unknown>)
  const event = clean(props.event)
  const headline = clean(props.headline)
  if (!event && !headline) return null
  return {
    event,
    severity: clean(props.severity),
    urgency: clean(props.urgency),
    headline,
    area: clean(props.areaDesc),
    effective: validTime(props.effective) || validTime(props.onset),
    expires: validTime(props.expires),
    ends: validTime(props.ends),
    sender: clean(props.senderName),
  }
}

/** Local date and time with a short zone, such as "Sun, Dec 20, 5:00 PM MST". */
export function formatAlertTime(iso: string, timeZone?: string, locale = 'en-US'): string {
  if (!iso || Number.isNaN(Date.parse(iso))) return ''
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
}

export function alertTitle(props: Partial<AlertProps>): string {
  return props.event || 'Weather alert'
}

/** Rows for one alert card. api.weather.gov detail wins over the polygon service when it answers. */
export function alertRows(
  props: Partial<AlertProps>,
  detail?: AlertDetail | null,
  timeZone?: string,
): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = []
  const add = (label: string, value: string) => {
    if (value) rows.push({ label, value })
  }
  add('Event', detail?.event || props.event || '')
  add('Severity', detail?.severity || '')
  add('Urgency', detail?.urgency || '')
  add('Headline', detail?.headline || '')
  add('Effective', formatAlertTime(detail?.effective || props.onset || props.issued || '', timeZone))
  add('Expires', formatAlertTime(detail?.expires || props.expires || '', timeZone))
  const ends = detail?.ends || props.ends || ''
  if (ends && ends !== (detail?.expires || props.expires)) add('Ends', formatAlertTime(ends, timeZone))
  add('Area', detail?.area || '')
  return rows
}

/** One short line for What's here: "Wind Advisory until Mon, Dec 21, 5:00 PM MST". */
export function alertSummaryLine(props: Partial<AlertProps>, timeZone?: string): string {
  const title = props.event || 'Weather alert'
  const until = formatAlertTime(props.expires || props.ends || '', timeZone)
  return until ? `${title} until ${until}` : title
}

/** Alerts under a click, each product once, sorted by name. */
export function uniqueAlerts(items: Array<Partial<AlertProps>>): Array<Partial<AlertProps>> {
  const seen = new Set<string>()
  const out: Array<Partial<AlertProps>> = []
  for (const item of items) {
    const key = `${item.capId || item.url || ''}|${item.event || ''}|${item.expires || ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out.sort((a, b) => String(a.event).localeCompare(String(b.event)))
}

/* ---------- Wind ---------- */

export const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast'
export const OPEN_METEO_ATTRIBUTION = 'Weather data by Open-Meteo.com (CC BY 4.0)'
export const WIND_GRID = 6
export const WIND_MIN_ZOOM = 3

export interface WindPoint {
  lat: number
  lng: number
}

/** n×n cell-center points across the view. One batch request covers the whole grid. */
export function windGridPoints(box: ViewBox, n = WIND_GRID): WindPoint[] {
  const count = Math.max(1, Math.min(8, Math.floor(n)))
  const south = Math.max(-85, Math.min(85, Math.min(box.south, box.north)))
  const north = Math.max(-85, Math.min(85, Math.max(box.south, box.north)))
  const west = box.west
  let east = box.east
  if (east < west) east += 360
  const points: WindPoint[] = []
  for (let row = 0; row < count; row += 1) {
    const lat = north - ((row + 0.5) / count) * (north - south)
    for (let col = 0; col < count; col += 1) {
      let lng = west + ((col + 0.5) / count) * (east - west)
      while (lng > 180) lng -= 360
      while (lng < -180) lng += 360
      points.push({ lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 })
    }
  }
  return points
}

const CURRENT_FIELDS = 'temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m'

export function windQueryUrl(points: readonly WindPoint[]): string {
  const params = new URLSearchParams({
    latitude: points.map(point => String(point.lat)).join(','),
    longitude: points.map(point => String(point.lng)).join(','),
    current: CURRENT_FIELDS,
    wind_speed_unit: 'mph',
    temperature_unit: 'fahrenheit',
    timezone: 'auto',
  })
  return `${OPEN_METEO}?${params.toString().replace(/%2C/g, ',')}`
}

export function currentWeatherUrl(lat: number, lng: number): string {
  return windQueryUrl([{ lat: Math.round(lat * 10000) / 10000, lng: Math.round(lng * 10000) / 10000 }])
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

/** 16-point compass name for the direction the wind blows from. */
export function compassPoint(degrees: unknown): string {
  if (degrees == null || degrees === '') return ''
  const value = Number(degrees)
  if (!Number.isFinite(value)) return ''
  const norm = ((value % 360) + 360) % 360
  return COMPASS[Math.round(norm / 22.5) % 16]
}

export interface WindBand {
  id: 0 | 1 | 2 | 3 | 4
  label: string
  color: string
  max: number
}

export const WIND_BANDS: readonly WindBand[] = [
  { id: 0, label: 'Calm', color: '#0d9488', max: 5 },
  { id: 1, label: 'Light', color: '#16a34a', max: 12 },
  { id: 2, label: 'Breezy', color: '#ca8a04', max: 20 },
  { id: 3, label: 'Strong', color: '#ea580c', max: 30 },
  { id: 4, label: 'Very strong', color: '#dc2626', max: Infinity },
]

export function windBand(mph: number): WindBand {
  const speed = Number.isFinite(mph) ? mph : 0
  return WIND_BANDS.find(band => speed < band.max) || WIND_BANDS[WIND_BANDS.length - 1]
}

export const WIND_LEGEND = [
  { label: 'Calm, under 5 mph', color: WIND_BANDS[0].color, shape: 'square' as const },
  { label: 'Light, 5–12 mph', color: WIND_BANDS[1].color, shape: 'square' as const },
  { label: 'Breezy, 12–20 mph', color: WIND_BANDS[2].color, shape: 'square' as const },
  { label: 'Strong, 20–30 mph', color: WIND_BANDS[3].color, shape: 'square' as const },
  { label: 'Very strong, 30+ mph', color: WIND_BANDS[4].color, shape: 'square' as const },
]

export function windIconName(bandId: number): string {
  return `wind-arrow-${bandId}`
}

export interface WindFeature {
  type: 'Feature'
  geometry: { type: 'Point'; coordinates: [number, number] }
  properties: {
    mph: number
    gust: number | null
    from: number
    /** Icon rotation. The arrow points where the wind is going. */
    rot: number
    label: string
    icon: string
    color: string
    compass: string
  }
}

function num(value: unknown): number | null {
  if (value == null || value === '') return null
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}

function currentOf(row: unknown): Record<string, unknown> | null {
  if (!row || typeof row !== 'object') return null
  const current = (row as { current?: unknown }).current
  return current && typeof current === 'object' ? current as Record<string, unknown> : null
}

/** Open-Meteo returns one object for one point and an array for a batch. */
function rowsOf(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload
  return payload && typeof payload === 'object' ? [payload] : []
}

/** Wind arrows from a batch response. The response order matches the request order. */
export function windFeatures(points: readonly WindPoint[], payload: unknown): WindFeature[] {
  const rows = rowsOf(payload)
  const out: WindFeature[] = []
  points.forEach((point, index) => {
    const current = currentOf(rows[index])
    if (!current) return
    const speed = num(current.wind_speed_10m)
    const from = num(current.wind_direction_10m)
    if (speed == null || from == null) return
    const band = windBand(speed)
    const gust = num(current.wind_gusts_10m)
    const mph = Math.round(speed)
    out.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
      properties: {
        mph,
        gust: gust == null ? null : Math.round(gust),
        from: Math.round(((from % 360) + 360) % 360),
        rot: Math.round((((from + 180) % 360) + 360) % 360),
        label: `${mph} mph`,
        icon: windIconName(band.id),
        color: band.color,
        compass: compassPoint(from),
      },
    })
  })
  return out
}

export function windCollection(points: readonly WindPoint[], payload: unknown): { type: 'FeatureCollection'; features: WindFeature[] } {
  return { type: 'FeatureCollection', features: windFeatures(points, payload) }
}

export interface RgbaImage {
  width: number
  height: number
  data: Uint8ClampedArray
}

function hexToRgb(hex: string): [number, number, number] {
  const text = hex.replace('#', '')
  return [parseInt(text.slice(0, 2), 16), parseInt(text.slice(2, 4), 16), parseInt(text.slice(4, 6), 16)]
}

/** Arrow pointing up, in a unit box (x 0..1, y 0..1 down). */
function insideArrow(x: number, y: number): boolean {
  if (y >= 0.08 && y <= 0.5) {
    const half = ((y - 0.08) / 0.42) * 0.3
    return Math.abs(x - 0.5) <= half
  }
  if (y > 0.5 && y <= 0.92) return Math.abs(x - 0.5) <= 0.07
  return false
}

/** A north-pointing wind arrow with a white outline, drawn without a canvas. MapLibre rotates it. */
export function windArrowImage(color: string, size = 40): RgbaImage {
  const [r, g, b] = hexToRgb(color)
  const scale = 3
  const pad = 3
  const inner = size - pad * 2
  const hi = size * scale
  const mask = new Uint8Array(hi * hi)
  for (let y = 0; y < hi; y += 1) {
    for (let x = 0; x < hi; x += 1) {
      const ux = ((x + 0.5) / scale - pad) / inner
      const uy = ((y + 0.5) / scale - pad) / inner
      if (insideArrow(ux, uy)) mask[y * hi + x] = 1
    }
  }
  const reach = Math.round(1.6 * scale)
  const data = new Uint8ClampedArray(size * size * 4)
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let fill = 0
      let edge = 0
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const hx = px * scale + sx
          const hy = py * scale + sy
          if (mask[hy * hi + hx]) {
            fill += 1
            edge += 1
            continue
          }
          let near = false
          for (let dy = -reach; dy <= reach && !near; dy += 1) {
            const yy = hy + dy
            if (yy < 0 || yy >= hi) continue
            for (let dx = -reach; dx <= reach; dx += 1) {
              const xx = hx + dx
              if (xx < 0 || xx >= hi || dx * dx + dy * dy > reach * reach) continue
              if (mask[yy * hi + xx]) {
                near = true
                break
              }
            }
          }
          if (near) edge += 1
        }
      }
      const alpha = edge / (scale * scale)
      if (!alpha) continue
      const share = fill / Math.max(1, edge)
      const i = (py * size + px) * 4
      data[i] = Math.round(255 * (1 - share) + r * share)
      data[i + 1] = Math.round(255 * (1 - share) + g * share)
      data[i + 2] = Math.round(255 * (1 - share) + b * share)
      data[i + 3] = Math.round(alpha * 255)
    }
  }
  return { width: size, height: size, data }
}

/* ---------- Current weather at a point ---------- */

export interface CurrentWeather {
  mph: number | null
  gust: number | null
  from: number | null
  tempF: number | null
  humidity: number | null
}

export function parseCurrentWeather(payload: unknown): CurrentWeather | null {
  const current = currentOf(rowsOf(payload)[0])
  if (!current) return null
  const result: CurrentWeather = {
    mph: num(current.wind_speed_10m),
    gust: num(current.wind_gusts_10m),
    from: num(current.wind_direction_10m),
    tempF: num(current.temperature_2m),
    humidity: num(current.relative_humidity_2m),
  }
  return Object.values(result).some(value => value != null) ? result : null
}

/** "WNW 14 mph, gusts 22 mph" for the wind part alone. */
export function windText(weather: Pick<CurrentWeather, 'mph' | 'gust' | 'from'>): string {
  if (weather.mph == null) return ''
  const speed = Math.round(weather.mph)
  if (speed < 1) return 'Calm'
  const compass = compassPoint(weather.from)
  const parts = [`${compass ? compass + ' ' : ''}${speed} mph`]
  if (weather.gust != null && Math.round(weather.gust) > speed) parts.push(`gusts ${Math.round(weather.gust)} mph`)
  return parts.join(', ')
}

/** One compact line: "Now: WNW 14 mph, gusts 22 mph, 31°F, 57% humidity". Empty when nothing is known. */
export function weatherLine(weather: CurrentWeather | null): string {
  if (!weather) return ''
  const parts: string[] = []
  const wind = windText(weather)
  if (wind) parts.push(wind)
  if (weather.tempF != null) parts.push(`${Math.round(weather.tempF)}°F`)
  if (weather.humidity != null) parts.push(`${Math.round(weather.humidity)}% humidity`)
  return parts.length ? `Now: ${parts.join(', ')}` : ''
}

/** Current conditions at a clicked point. Null on any failure so What's here never waits on it. */
export async function fetchCurrentWeather(
  lat: number,
  lng: number,
  fetcher: typeof fetch = fetch,
  timeoutMs = 6000,
): Promise<CurrentWeather | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  try {
    const res = await fetcher(currentWeatherUrl(lat, lng), { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return parseCurrentWeather(await res.json())
  } catch {
    return null
  }
}

/* ---------- Live NOHRSC snow depth and SWE ---------- */

export const NOHRSC_MAP =
  'https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer'
/** Group layer 0 draws Snow Depth; group layer 4 draws Snow Water Equivalent. */
export const SNOW_DEPTH_MAP_LAYER = 0
export const SNOW_SWE_MAP_LAYER = 4
/** Identify reads the Image sublayers, which carry the pixel value. */
export const SNOW_DEPTH_IMAGE_LAYER = 3
export const SNOW_SWE_IMAGE_LAYER = 7
export const SNOW_OPACITY = 0.62
export const SNOW_MAXZOOM = 12
export const SNOW_ATTRIBUTION = 'NOAA NOHRSC Snow Analysis'
export const METERS_TO_INCHES = 39.3700787
export const MM_TO_INCHES = 1 / 25.4

export const SNOW_DEPTH_LEGEND = [
  { label: '0.4–2 in', color: '#abc1bf', shape: 'square' as const },
  { label: '2–4 in', color: '#66c1c4', shape: 'square' as const },
  { label: '4–10 in', color: '#63a9cb', shape: 'square' as const },
  { label: '10–20 in', color: '#5079c8', shape: 'square' as const },
  { label: '20–39 in', color: '#3c3fc2', shape: 'square' as const },
  { label: '39–59 in', color: '#5720c3', shape: 'square' as const },
  { label: '59–98 in', color: '#7d01bb', shape: 'square' as const },
  { label: '98–197 in', color: '#b404b1', shape: 'square' as const },
  { label: '197–295 in', color: '#a91377', shape: 'square' as const },
  { label: '295–394 in', color: '#992b50', shape: 'square' as const },
  { label: '394–787 in', color: '#8b4545', shape: 'square' as const },
]

export const SNOW_SWE_LEGEND = [
  { label: '0.04–0.2 in', color: '#80a5c0', shape: 'square' as const },
  { label: '0.2–0.4 in', color: '#5f7eb5', shape: 'square' as const },
  { label: '0.4–1 in', color: '#4448ab', shape: 'square' as const },
  { label: '1–2 in', color: '#462ca7', shape: 'square' as const },
  { label: '2–4 in', color: '#501490', shape: 'square' as const },
  { label: '4–6 in', color: '#8722a4', shape: 'square' as const },
  { label: '6–10 in', color: '#9b3394', shape: 'square' as const },
  { label: '10–20 in', color: '#bd589a', shape: 'square' as const },
  { label: '20–30 in', color: '#bd7290', shape: 'square' as const },
  { label: '30–39 in', color: '#c38e96', shape: 'square' as const },
  { label: '39–79 in', color: '#b39e99', shape: 'square' as const },
]

/** Dynamic MapServer export tiles. `{bbox-epsg-3857}` stays literal for MapLibre. */
export function snowExportTiles(mapLayer: number, bucket?: number): string {
  const stamp = bucket != null ? `&t=${Math.floor(bucket)}` : ''
  return `${NOHRSC_MAP}/export?bbox={bbox-epsg-3857}&bboxSR=3857&imageSR=3857&size=256,256&format=png32&transparent=true&layers=show:${mapLayer}&f=image${stamp}`
}

export function snowDepthTiles(bucket?: number): string {
  return snowExportTiles(SNOW_DEPTH_MAP_LAYER, bucket)
}

export function snowSweTiles(bucket?: number): string {
  return snowExportTiles(SNOW_SWE_MAP_LAYER, bucket)
}

export function snowIdentifyUrl(lat: number, lng: number): string {
  const pad = 0.35
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: 'esriGeometryPoint',
    sr: '4326',
    layers: `all:${SNOW_DEPTH_IMAGE_LAYER},${SNOW_SWE_IMAGE_LAYER}`,
    tolerance: '2',
    mapExtent: `${lng - pad},${lat - pad},${lng + pad},${lat + pad}`,
    imageDisplay: '400,400,96',
    returnGeometry: 'false',
    f: 'json',
  })
  return `${NOHRSC_MAP}/identify?${params.toString()}`
}

export interface SnowSample {
  depthIn: number | null
  sweIn: number | null
}

function pixelValue(row: unknown): number | null {
  if (!row || typeof row !== 'object') return null
  const attrs = (row as { attributes?: Record<string, unknown> }).attributes
  const raw = attrs?.['Service Pixel Value'] ?? attrs?.['Classify.Pixel Value'] ?? (row as { value?: unknown }).value
  if (raw == null || raw === '' || raw === 'NoData') return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

/** NOHRSC identify pixels are meters of depth and millimeters of SWE. */
export function parseSnowIdentify(payload: unknown): SnowSample | null {
  const results = payload && typeof payload === 'object' ? (payload as { results?: unknown }).results : null
  if (!Array.isArray(results)) return null
  let depthM: number | null = null
  let sweMm: number | null = null
  for (const row of results) {
    if (!row || typeof row !== 'object') continue
    const layerId = Number((row as { layerId?: unknown }).layerId)
    const value = pixelValue(row)
    if (value == null) continue
    if (layerId === SNOW_DEPTH_IMAGE_LAYER) depthM = value
    if (layerId === SNOW_SWE_IMAGE_LAYER) sweMm = value
  }
  if (depthM == null && sweMm == null) return null
  return {
    depthIn: depthM == null ? null : Math.round(depthM * METERS_TO_INCHES * 10) / 10,
    sweIn: sweMm == null ? null : Math.round(sweMm * MM_TO_INCHES * 10) / 10,
  }
}

export function snowDepthLine(sample: SnowSample | null): string {
  if (!sample || sample.depthIn == null) return ''
  if (sample.depthIn < 0.05) return 'Snow depth: none'
  return `Snow depth: ${sample.depthIn.toFixed(1)} in`
}

export function snowSweLine(sample: SnowSample | null): string {
  if (!sample || sample.sweIn == null) return ''
  if (sample.sweIn < 0.05) return 'Snow water equivalent: none'
  return `Snow water equivalent: ${sample.sweIn.toFixed(1)} in`
}

export async function fetchSnowSample(
  lat: number,
  lng: number,
  fetcher: typeof fetch = fetch,
  timeoutMs = 7000,
): Promise<SnowSample | null> {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  try {
    const res = await fetcher(snowIdentifyUrl(lat, lng), { signal: AbortSignal.timeout(timeoutMs) })
    if (!res.ok) return null
    return parseSnowIdentify(await res.json())
  } catch {
    return null
  }
}

/** The api.weather.gov record for one alert, or null. */
export async function fetchAlertDetail(
  props: { url?: unknown; capId?: unknown },
  fetcher: typeof fetch = fetch,
  timeoutMs = 8000,
): Promise<AlertDetail | null> {
  const url = alertDetailUrl(props)
  if (!url) return null
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/geo+json' } })
    if (!res.ok) return null
    return parseAlertDetail(await res.json())
  } catch {
    return null
  }
}
