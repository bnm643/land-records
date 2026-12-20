/**
 * The single map pin saved by older builds (`land-records-pin`).
 * Waypoints read this once and keep their own list. This key stays put.
 */

export const PIN_KEY = 'land-records-pin'

export interface PinnedPlace {
  lat: number
  lng: number
}

export function loadPin(raw: string | null): PinnedPlace | null {
  if (!raw) return null
  try {
    const data = JSON.parse(raw) as Partial<PinnedPlace>
    if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return null
    if (!Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return null
    return { lat: data.lat, lng: data.lng }
  } catch {
    return null
  }
}

export function savePin(pin: PinnedPlace): string {
  return JSON.stringify({ lat: Number(pin.lat.toFixed(5)), lng: Number(pin.lng.toFixed(5)) })
}
