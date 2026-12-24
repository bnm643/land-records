/** Archived NEXRAD playback frames from Iowa Environmental Mesonet timestamped tiles.
 *
 * 3h uses 5-minute mosaics. 24h and 7d use hourly mosaics. The newest frame is live.
 * Timestamped tiles use ridge::USCOMP-N0Q-YYYYMMDDHHMM (UTC, minute modulo 5).
 */

export const RADAR_RANGES = ['3h', '24h', '7d'] as const
export type RadarRange = (typeof RADAR_RANGES)[number]

export const IEM_TILE_ROOT = 'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0'
export const IEM_LIVE_LAYER = 'nexrad-n0q-900913'
export const IEM_RIDGE_PREFIX = 'ridge::USCOMP-N0Q-'
export const RADAR_PLAYBACK_MS = 1100
export const RADAR_AUTOPLAY_DEFAULT = false
export const RADAR_SPEEDS = [1, 2, 4] as const
export type RadarSpeed = (typeof RADAR_SPEEDS)[number]
export const RADAR_SPEED_DEFAULT: RadarSpeed = 1

export function isRadarSpeed(value: unknown): value is RadarSpeed {
  return value === 1 || value === 2 || value === 4
}

export function nextRadarSpeed(speed: RadarSpeed): RadarSpeed {
  if (speed === 1) return 2
  if (speed === 2) return 4
  return 1
}

export function radarPlaybackIntervalMs(speed: RadarSpeed = RADAR_SPEED_DEFAULT): number {
  const rate = isRadarSpeed(speed) ? speed : RADAR_SPEED_DEFAULT
  return Math.max(1, Math.round(RADAR_PLAYBACK_MS / rate))
}
export const RADAR_DEFAULT_RANGE: RadarRange = '3h'
export const RADAR_STEP_5MIN_MS = 5 * 60 * 1000
export const RADAR_STEP_HOUR_MS = 60 * 60 * 1000

export interface RadarFrame {
  /** `live` for the current mosaic, otherwise a UTC stamp `YYYYMMDDHHMM`. */
  id: string
  at: number
  live: boolean
}

export function isRadarRange(value: unknown): value is RadarRange {
  return value === '3h' || value === '24h' || value === '7d'
}

export function radarRangeSpanMs(range: RadarRange): number {
  if (range === '24h') return 24 * RADAR_STEP_HOUR_MS
  if (range === '7d') return 7 * 24 * RADAR_STEP_HOUR_MS
  return 3 * RADAR_STEP_HOUR_MS
}

export function radarRangeStepMs(range: RadarRange): number {
  return range === '3h' ? RADAR_STEP_5MIN_MS : RADAR_STEP_HOUR_MS
}

export function floorUtc(ms: number, stepMs: number): number {
  if (!Number.isFinite(ms) || !Number.isFinite(stepMs) || stepMs <= 0) return 0
  return Math.floor(ms / stepMs) * stepMs
}

/** UTC stamp used by IEM ridge tiles, minutes floored to a 5-minute step. */
export function utcRadarStamp(ms: number): string {
  const at = floorUtc(ms, RADAR_STEP_5MIN_MS)
  const date = new Date(at)
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}`
}

export function radarFrames(range: RadarRange, now: number = Date.now()): RadarFrame[] {
  const step = radarRangeStepMs(range)
  const span = radarRangeSpanMs(range)
  const end = floorUtc(now, step)
  const start = end - span
  const frames: RadarFrame[] = []
  for (let at = start; at <= end; at += step) {
    const live = at === end
    frames.push({ id: live ? 'live' : utcRadarStamp(at), at, live })
  }
  return frames
}

export function formatRadarTime(ms: number, timeZone?: string, locale = 'en-US'): string {
  if (!Number.isFinite(ms)) return ''
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(ms))
}

export function iemLiveTileUrl(z: number, x: number, y: number): string {
  return `${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}/${z}/${x}/${y}.png`
}

export function iemOffsetTileUrl(minutesAgo: number, z: number, x: number, y: number): string {
  const stepped = Math.max(5, Math.min(55, Math.round(minutesAgo / 5) * 5))
  const tag = `m${String(stepped).padStart(2, '0')}m`
  return `${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}-${tag}/${z}/${x}/${y}.png`
}

export function iemStampTileUrl(stamp: string, z: number, x: number, y: number): string {
  return `${IEM_TILE_ROOT}/${IEM_RIDGE_PREFIX}${stamp}/${z}/${x}/${y}.png`
}

/** Tile URL for one playback frame. Live uses the current IEM mosaic. */
export function iemFrameTileUrl(frameId: string | null | undefined, z: number, x: number, y: number): string {
  const id = String(frameId || '').trim()
  if (!id || id === 'live') return iemLiveTileUrl(z, x, y)
  if (/^m\d{2}m$/.test(id)) return `${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}-${id}/${z}/${x}/${y}.png`
  if (/^\d{12}$/.test(id)) return iemStampTileUrl(id, z, x, y)
  return iemLiveTileUrl(z, x, y)
}

export function parseRadarFrameParam(url: string): string | null {
  const match = /[?&]frame=([^&#]*)/.exec(url)
  if (!match) return null
  try {
    const value = decodeURIComponent(match[1]).trim()
    return value || null
  } catch {
    return match[1] || null
  }
}

export function nextRadarIndex(index: number, length: number): number {
  if (!Number.isFinite(length) || length <= 0) return 0
  const current = Number.isFinite(index) ? Math.floor(index) : 0
  return (current + 1) % length
}
