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

  const fcode = finiteNumber(props.fcode)
  const flow = fcode === 46006 ? 'Perennial' : fcode === 46003 ? 'Intermittent' : fcode === 46007 ? 'Ephemeral' : ''
  if (ftype === 336) {
    rows.push({ label: 'Feature type', value: 'Canal or ditch' })
  } else if (flow) {
    rows.push({ label: 'Feature type', value: `${flow} stream` })
  } else {
    rows.push({ label: 'Feature type', value: 'Stream or river' })
  }

  const headwater = props.hwtype == null || props.hwtype === '' ? Number.NaN : finiteNumber(props.hwtype)
  if (headwater === 0) rows.push({ label: 'Headwater', value: 'Headwater reach' })
  else if (headwater === 1) rows.push({ label: 'Headwater', value: 'Artificial headwater' })

  const order = finiteNumber(props.streamorde ?? props.streamOrder)
  if (Number.isFinite(order) && order > 0) rows.push({ label: 'Stream order', value: String(Math.trunc(order)) })
  const reach = String(props.reachcode ?? '').trim()
  if (reach) rows.push({ label: 'Reach code', value: reach })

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
