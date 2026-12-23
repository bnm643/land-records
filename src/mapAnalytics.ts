/** First-party map interaction beacons. Failures stay silent and never block the map. */

export const MAP_ANALYTICS_ENDPOINT = 'https://api.openlandrecords.org/events'

export const MAP_EVENT_NAMES = [
  'session_start',
  'search',
  'parcel_click',
  'water_right_click',
  'layer_toggle',
  'map_explore',
] as const

export type MapEventName = (typeof MAP_EVENT_NAMES)[number]

export interface MapAnalyticsPayload {
  event: MapEventName
  sessionId: string
  state?: string
  layer?: string
  meta?: string
}

export interface MapAnalyticsOptions {
  endpoint?: string
  sessionId?: string
  getState?: () => string
  send?: (payload: MapAnalyticsPayload) => void
}

const TOKEN_RE = /^[A-Za-z0-9_.:/-]{1,64}$/

let sessionId = ''
let started = false
let explored = false
let userGesture = false
let options: MapAnalyticsOptions = {}

export function createSessionId(random: () => string = defaultRandomId): string {
  return random()
}

function defaultRandomId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `s${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`.slice(0, 32)
}

export function clipAnalyticsToken(value: string | undefined | null): string | undefined {
  const trimmed = String(value || '').trim()
  if (!trimmed || !TOKEN_RE.test(trimmed)) return undefined
  return trimmed.slice(0, 64)
}

export function classifyClickedLayer(layer: { id?: string; sourceLayer?: string | null } | null | undefined): MapEventName | null {
  if (!layer) return null
  const id = layer.id || ''
  const source = layer.sourceLayer || ''
  if (source === 'parcels' || id.endsWith('-parcels')) return 'parcel_click'
  if (
    source === 'pou' ||
    source === 'pods' ||
    source === 'wells' ||
    id.endsWith('-pou') ||
    id.endsWith('-pods') ||
    id.endsWith('-wells')
  ) {
    return 'water_right_click'
  }
  return null
}

export function buildMapEvent(
  event: MapEventName,
  fields: { sessionId: string; state?: string; layer?: string; meta?: string },
): MapAnalyticsPayload {
  const payload: MapAnalyticsPayload = { event, sessionId: fields.sessionId }
  const state = clipAnalyticsToken(fields.state)?.toUpperCase()
  const layer = clipAnalyticsToken(fields.layer)
  const meta = clipAnalyticsToken(fields.meta)
  if (state && /^[A-Z]{2}$/.test(state)) payload.state = state
  if (layer) payload.layer = layer
  if (meta) payload.meta = meta
  return payload
}

function postEvent(payload: MapAnalyticsPayload): void {
  if (options.send) {
    options.send(payload)
    return
  }
  const endpoint = options.endpoint || MAP_ANALYTICS_ENDPOINT
  const body = JSON.stringify(payload)
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'text/plain' })
      if (navigator.sendBeacon(endpoint, blob)) return
    }
  } catch {
    // Ignore blocked beacons.
  }
  try {
    void fetch(endpoint, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'text/plain' },
      keepalive: true,
      mode: 'cors',
      credentials: 'omit',
    }).catch(() => undefined)
  } catch {
    // Offline or blocked.
  }
}

export function trackMapEvent(event: MapEventName, fields: { state?: string; layer?: string; meta?: string } = {}): void {
  try {
    if (!sessionId) sessionId = options.sessionId || createSessionId()
    const state = fields.state ?? options.getState?.() ?? ''
    postEvent(buildMapEvent(event, { sessionId, state, layer: fields.layer, meta: fields.meta }))
  } catch {
    // Analytics must never interrupt the map.
  }
}

export function noteMapUserGesture(): void {
  userGesture = true
}

export function noteMapMoveEnd(): void {
  if (!userGesture || explored) return
  explored = true
  trackMapEvent('map_explore')
}

export function bindMapExplore(map: {
  getCanvas?: () => HTMLElement
  on: (type: string, listener: () => void) => void
}): void {
  const canvas = map.getCanvas?.()
  if (canvas) {
    const mark = () => noteMapUserGesture()
    canvas.addEventListener('pointerdown', mark, { passive: true })
    canvas.addEventListener('wheel', mark, { passive: true })
    canvas.addEventListener('touchstart', mark, { passive: true })
  }
  map.on('moveend', () => noteMapMoveEnd())
}

export function startMapAnalytics(next: MapAnalyticsOptions = {}): void {
  options = next
  if (!sessionId) sessionId = next.sessionId || createSessionId()
  if (started) return
  started = true
  trackMapEvent('session_start')
}

export function resetMapAnalyticsForTests(): void {
  sessionId = ''
  started = false
  explored = false
  userGesture = false
  options = {}
}
