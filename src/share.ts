/** Hash state for a shareable map view. Parsed with URLSearchParams after stripping `#`. */

import { clampPercent } from './overlayOpacity'

export type BasemapId = 'streets' | 'satellite' | 'terrain' | 'managers'

export interface ShareState {
  lat?: number
  lng?: number
  z?: number
  base?: BasemapId
  layers?: string[]
  basin?: string
  state?: string
  sel?: string
  /** `lat,lng` of an open What's here report. */
  spot?: string
  /** Overlay opacity percents, keyed by layer id. Omitted values use the published default. */
  opacity?: Record<string, number>
}

const BASES = new Set<BasemapId>(['streets', 'satellite', 'terrain', 'managers'])

export function parseShare(hash: string): ShareState {
  const query = hash.startsWith('#') ? hash.slice(1) : hash
  const params = new URLSearchParams(query)
  const state: ShareState = {}
  const latRaw = params.get('lat')
  const lngRaw = params.get('lng')
  const zoomRaw = params.get('z')
  const lat = latRaw == null ? Number.NaN : Number(latRaw)
  const lng = lngRaw == null ? Number.NaN : Number(lngRaw)
  const zoom = zoomRaw == null ? Number.NaN : Number(zoomRaw)
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    state.lat = lat
    state.lng = lng
  }
  if (Number.isFinite(zoom)) state.z = zoom
  const base = params.get('base')
  if (base === 'streets' || base === 'satellite' || base === 'terrain' || base === 'managers') state.base = base
  const layers = params.get('layers')
  if (layers === '-') state.layers = []
  else if (layers) state.layers = layers.split(',').map(item => item.trim()).filter(Boolean)
  const basin = params.get('basin')
  if (basin) state.basin = basin
  const place = params.get('state')
  if (place && /^[A-Z]{2}$/.test(place)) state.state = place
  const sel = params.get('sel')
  if (sel && sel.includes(':')) state.sel = sel
  const spot = params.get('spot')
  if (spot && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(spot)) state.spot = spot
  const opacity = parseOpacity(params.get('op'))
  if (opacity) state.opacity = opacity
  return state
}

const OPACITY_ID = /^[A-Za-z0-9-]+$/

function parseOpacity(raw: string | null): Record<string, number> | undefined {
  if (!raw) return undefined
  const out: Record<string, number> = {}
  for (const part of raw.split(',')) {
    const colon = part.indexOf(':')
    if (colon <= 0) continue
    const id = part.slice(0, colon).trim()
    const percent = Number(part.slice(colon + 1))
    if (!OPACITY_ID.test(id) || !Number.isFinite(percent)) continue
    out[id] = clampPercent(percent)
  }
  return Object.keys(out).length ? out : undefined
}

export function serializeShare(state: ShareState): string {
  const params = new URLSearchParams()
  if (state.lat != null && state.lng != null && Number.isFinite(state.lat) && Number.isFinite(state.lng)) {
    params.set('lat', state.lat.toFixed(5))
    params.set('lng', state.lng.toFixed(5))
  }
  if (state.z != null && Number.isFinite(state.z)) params.set('z', state.z.toFixed(2))
  if (state.base && BASES.has(state.base)) params.set('base', state.base)
  if (state.layers) params.set('layers', state.layers.length ? state.layers.join(',') : '-')
  if (state.basin) params.set('basin', state.basin)
  if (state.state) params.set('state', state.state)
  if (state.sel) params.set('sel', state.sel)
  if (state.spot) params.set('spot', state.spot)
  if (state.opacity) {
    const parts = Object.keys(state.opacity)
      .filter(id => OPACITY_ID.test(id) && Number.isFinite(state.opacity?.[id]))
      .sort()
      .map(id => `${id}:${clampPercent(state.opacity?.[id] ?? 0)}`)
    if (parts.length) params.set('op', parts.join(','))
  }
  const text = params.toString()
  return text ? `#${text}` : ''
}
