/** Detail rows for NHD stream features (gnis_name, ftype, stream order, area, elevation). */
const ACRE_PER_SQKM = 247.105
const METER_TO_FEET = 3.28084
const FEET_MARGIN = 9000

function finiteNumber(value: unknown): number {
  const number = Number(value)
  return Number.isFinite(number) ? number : Number.NaN
}

function acresText(acres: number): string {
  if (acres < 10) return `${acres.toFixed(1)} acres`
  return `${Math.round(acres).toLocaleString('en-US')} acres`
}

function feetText(feet: number): string {
  return `${Math.round(feet).toLocaleString('en-US')} ft`
}

export function streamDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const ftype = finiteNumber(props.ftype)
  const name = String(props.gnis_name ?? props.name ?? '').trim()
  const rows: Array<{ label: string; value: string }> = []

  if (name) {
    rows.push({ label: 'Name', value: name })
  } else {
    rows.push({ label: 'Name', value: 'Unnamed stream' })
  }

  if (ftype == null) {
    rows.push({ label: 'Feature type', value: 'Stream' })
  } else {
    rows.push({ label: 'Feature type', value: ftype === 1 ? 'Stream' : ftype === 2 ? 'Slough' : String(ftype) })
  }

  const order = String(props.streamordeach ?? props.streamOrder ?? props.reachcode ?? '').trim()
  if (order) rows.push({ label: 'Stream order / reach', value: order })

  const areaKm = finiteNumber(props.areasqkm)
  if (Number.isFinite(areaKm) && areaKm > 0) {
    const acres = areaKm * ACRE_PER_SQKM
    if (acres > 0) rows.push({ label: 'Surface area', value: acresText(acres) })
  }

  const elevation = finiteNumber(props.elevation)
  if (Number.isFinite(elevation) && elevation > -FEET_MARGIN) {
    const feet = elevation * METER_TO_FEET
    if (feet >= 0) rows.push({ label: 'Elevation', value: feetText(feet) })
  }

  return rows
}