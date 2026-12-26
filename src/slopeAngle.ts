/** Discrete slope-angle bands used by the CalTopo-style shading layer.
 * Degrees are the Horn slope already computed from Terrarium DEM tiles.
 */

export type SlopeAngleBandId =
  | 'flat'
  | '27-30'
  | '30-32'
  | '32-35'
  | '35-45'
  | '45-50'
  | '50+'

export interface SlopeAngleBand {
  id: SlopeAngleBandId
  label: string
  min: number
  max: number | null
  color: string
}

/** Lower bound inclusive, upper bound exclusive, except 50+ which has no top. */
export const SLOPE_ANGLE_BANDS: readonly SlopeAngleBand[] = [
  { id: '27-30', label: '27–30°', min: 27, max: 30, color: '#facc15' },
  { id: '30-32', label: '30–32°', min: 30, max: 32, color: '#f97316' },
  { id: '32-35', label: '32–35°', min: 32, max: 35, color: '#c2410c' },
  { id: '35-45', label: '35–45°', min: 35, max: 45, color: '#dc2626' },
  { id: '45-50', label: '45–50°', min: 45, max: 50, color: '#7c3aed' },
  { id: '50+', label: '50°+', min: 50, max: null, color: '#1e3a8a' },
]

export const SLOPE_ANGLE_FLAT: SlopeAngleBand = {
  id: 'flat',
  label: 'Under 27°',
  min: 0,
  max: 27,
  color: '#000000',
}

export function slopeAngleBand(degrees: number): SlopeAngleBand {
  if (!Number.isFinite(degrees) || degrees < 27) return SLOPE_ANGLE_FLAT
  for (const band of SLOPE_ANGLE_BANDS) {
    if (band.max == null || degrees < band.max) return band
  }
  return SLOPE_ANGLE_BANDS[SLOPE_ANGLE_BANDS.length - 1]
}

export function slopeAngleBandId(degrees: number): SlopeAngleBandId {
  return slopeAngleBand(degrees).id
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** RGBA for one slope pixel. Ground under 27° stays transparent. */
export function slopeAngleColor(degrees: number): readonly [number, number, number, number] {
  const band = slopeAngleBand(degrees)
  if (band.id === 'flat') return [0, 0, 0, 0]
  const rgb = hexToRgb(band.color)
  return [rgb[0], rgb[1], rgb[2], 220]
}
