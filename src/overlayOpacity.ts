/** Opacity for imagery overlays. The slider is a percent of full paint opacity.
 * The published layer opacity is the default thumb position.
 */

export interface OpacityStyle {
  paint?: Record<string, unknown>
}

export interface OpacityLayer {
  service?: { opacity?: number }
  styles?: OpacityStyle[]
}

const UNIT_KEYS = ['raster-opacity', 'fill-opacity', 'line-opacity', 'circle-opacity'] as const

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value)))
}

export function unitFromPercent(percent: number): number {
  return clampPercent(percent) / 100
}

function firstUnit(layer: OpacityLayer): number | undefined {
  const direct = layer.service?.opacity
  if (typeof direct === 'number' && Number.isFinite(direct)) return direct
  for (const style of layer.styles || []) {
    const paint = style.paint || {}
    for (const key of UNIT_KEYS) {
      const value = paint[key]
      if (typeof value === 'number' && Number.isFinite(value)) return value
    }
  }
  return undefined
}

/** Slider default, as a percent, matching the opacity the map uses today. */
export function defaultOpacityPercent(layer: OpacityLayer): number {
  const unit = firstUnit(layer)
  if (unit == null) return 100
  return clampPercent(unit * 100)
}

/** Paint value for one opacity property.
 * The property that defines the default tracks the slider.
 * Other opacity properties keep their proportion to that default.
 */
export function paintOpacity(base: number | undefined, percent: number, defaultPercent: number): number {
  const unit = unitFromPercent(percent)
  if (typeof base !== 'number' || !Number.isFinite(base)) return unit
  if (clampPercent(base * 100) === clampPercent(defaultPercent)) return unit
  const origin = clampPercent(defaultPercent) / 100
  if (origin <= 0) return unit
  const scaled = base * (unit / origin)
  if (!Number.isFinite(scaled)) return unit
  return Math.min(1, Math.max(0, scaled))
}
