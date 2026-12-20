/** Fields and source lines for the national land layers. */

export const LAND_SOURCE_LAYERS = new Set(['easements', 'publicland', 'grazing', 'parcels', 'taxlots', 'sagegrouse', 'winter'])

export function isLandSource(sourceLayer: string | null | undefined): boolean {
  return LAND_SOURCE_LAYERS.has(sourceLayer || '')
}

export interface RecordRow {
  label: string
  value: string
}

const FIELDS: Record<string, Array<[string, string]>> = {
  easements: [
    ['name', 'Name'],
    ['holder', 'Holder'],
    ['purpose', 'Purpose'],
    ['ac', 'Acres'],
    ['y', 'Year'],
  ],
  publicland: [
    ['unit', 'Unit'],
    ['mname', 'Manager'],
    ['mtype', 'Manager type'],
    ['oname', 'Owner'],
    ['ac', 'Acres'],
  ],
  grazing: [
    ['name', 'Allotment'],
    ['num', 'Number'],
    ['ac', 'Acres'],
  ],
  parcels: [
    ['o', 'Owner'],
    ['ac', 'Acres'],
    ['pid', 'Parcel ID'],
    ['cty', 'County'],
    ['src', 'Source'],
  ],
  sagegrouse: [
    ['label', 'Habitat'],
    ['agency', 'Source'],
  ],
  winter: [
    ['species', 'Species'],
    ['value', 'Habitat value'],
    ['agency', 'Source'],
  ],
}

function formatValue(key: string, value: unknown): string {
  if (value == null || value === '') return ''
  if (key === 'ac') {
    const acres = Number(value)
    if (!Number.isFinite(acres) || acres <= 0) return ''
    return acres.toLocaleString('en-US', { maximumFractionDigits: 1 })
  }
  if (key === 'y') {
    const year = Number(value)
    if (!Number.isFinite(year) || year < 1600 || year > 2100) return ''
    return String(Math.trunc(year))
  }
  const text = String(value).trim()
  if (!text || /^(unk|unknown|none)$/i.test(text)) return ''
  return text
}

/** Rows for a hover or click record. Empty and unknown values are left out. */
export function landRecordRows(
  sourceLayer: string | null | undefined,
  props: Record<string, unknown>,
): RecordRow[] {
  const fields = FIELDS[sourceLayer || '']
  if (!fields) return []
  const rows: RecordRow[] = []
  for (const [key, label] of fields) {
    const value = formatValue(key, props[key])
    if (value) rows.push({ label, value })
  }
  return rows
}

/** Attribution plus the dataset date, for the sidebar, About, and the record. */
export function layerAsOf(layer: { attribution?: string; fetched?: string | null }): string {
  const who = layer.attribution?.trim() || 'Source'
  if (layer.fetched) return `${who}, as of ${layer.fetched}.`
  return `${who}.`
}
