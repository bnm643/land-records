/** GNIS feature class labels for waterbodies. */
export function waterbodyKind(_fcode: unknown, ftype: unknown): string {
  const type = finiteNumber(ftype)
  if (type === 390) return 'Lake or pond'
  if (type === 436) return 'Reservoir'
  if (type === 361) return 'Playa'
  if (type === 378) return 'Ice mass'
  if (type === 466) return 'Swamp or marsh'
  return 'Waterbody'
}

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

export function waterbodyDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const fcode = finiteNumber(props.fcode)
  const ftype = finiteNumber(props.ftype)
  const kind = waterbodyKind(fcode, ftype)
  const name = String(props.gnis_name ?? '').trim()
  const rows: Array<{ label: string; value: string }> = []

  let nameValue: string
  if (name) {
    nameValue = name
  } else if (kind === 'Lake or pond') {
    nameValue = 'Unnamed lake or pond'
  } else {
    nameValue = `Unnamed ${kind.toLowerCase()}`
  }
  rows.push({ label: 'Name', value: nameValue })

  rows.push({ label: 'Type', value: kind })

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
