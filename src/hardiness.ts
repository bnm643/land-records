/** 2023 USDA Plant Hardiness Zone Map half-zones for this map.
 * Bands are the published 5°F average annual extreme minimum ranges.
 * Colors are evenly spaced samples of the Cividis sequential ramp, cold to warm.
 */

export const HARDINESS_LAYER_ID = 'usda-phzm'

export const HARDINESS_ATTRIBUTION =
  'USDA Agricultural Research Service and PRISM Climate Group, Oregon State University'

/** Required because the geometry is clipped and simplified and the colors are not the official ramp. */
export const HARDINESS_DISCLAIMER =
  'Simplified view. This is not the official USDA Plant Hardiness Zone Map.'

export interface HardinessBand {
  zone: string
  /** Average annual extreme minimum, degrees Fahrenheit, published band endpoints. */
  fMin: number
  fMax: number
  color: string
}

export const HARDINESS_BANDS: HardinessBand[] = [
  { zone: '3a', fMin: -40, fMax: -35, color: '#002051' },
  { zone: '3b', fMin: -35, fMax: -30, color: '#042e67' },
  { zone: '4a', fMin: -30, fMax: -25, color: '#1b3c6e' },
  { zone: '4b', fMin: -25, fMax: -20, color: '#364a6e' },
  { zone: '5a', fMin: -20, fMax: -15, color: '#4f586e' },
  { zone: '5b', fMin: -15, fMax: -10, color: '#65666f' },
  { zone: '6a', fMin: -10, fMax: -5, color: '#777473' },
  { zone: '6b', fMin: -5, fMax: 0, color: '#878376' },
  { zone: '7a', fMin: 0, fMax: 5, color: '#989278' },
  { zone: '7b', fMin: 5, fMax: 10, color: '#aba276' },
  { zone: '8a', fMin: 10, fMax: 15, color: '#c1b36e' },
  { zone: '8b', fMin: 15, fMax: 20, color: '#d9c461' },
  { zone: '9a', fMin: 20, fMax: 25, color: '#f0d752' },
  { zone: '9b', fMin: 25, fMax: 30, color: '#fdea45' },
]

export const HARDINESS_FILL_OPACITY = 0.62

const BY_ZONE = new Map(HARDINESS_BANDS.map(band => [band.zone, band]))

export function hardinessBand(zone: unknown): HardinessBand | null {
  if (typeof zone !== 'string') return null
  return BY_ZONE.get(zone) || null
}

/** MapLibre match expression: half-zone id to Cividis color. */
export function hardinessFillColor(): unknown[] {
  const expr: unknown[] = ['match', ['get', 'zone']]
  for (const band of HARDINESS_BANDS) expr.push(band.zone, band.color)
  expr.push(HARDINESS_BANDS[HARDINESS_BANDS.length - 1].color)
  return expr
}

function signed(value: number, digits: number): string {
  const text = value.toFixed(digits)
  if (text.startsWith('-')) return `\u2212${text.slice(1)}`
  return text
}

export function fahrenheitRange(band: HardinessBand): string {
  return `${signed(band.fMin, 0)} to ${signed(band.fMax, 0)}\u00b0F`
}

export function celsiusRange(band: HardinessBand): string {
  const toC = (f: number) => ((f - 32) * 5) / 9
  return `${signed(toC(band.fMin), 1)} to ${signed(toC(band.fMax), 1)}\u00b0C`
}

export interface HardinessCopy {
  zone: string
  rows: Array<{ label: string; value: string }>
  disclaimer: string
  attribution: string
}

export function hardinessCopy(zone: unknown): HardinessCopy | null {
  const band = hardinessBand(zone)
  if (!band) return null
  return {
    zone: band.zone,
    rows: [
      { label: 'Zone', value: band.zone },
      {
        label: 'Average annual extreme minimum',
        value: `${fahrenheitRange(band)} (${celsiusRange(band)})`,
      },
    ],
    disclaimer: HARDINESS_DISCLAIMER,
    attribution: HARDINESS_ATTRIBUTION,
  }
}
