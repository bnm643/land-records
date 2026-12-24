/** Parcel and tax-lot ownership colors. A parcel is colored by who owns it, using the
 * same Public land palette (PAD-US manager colors in public/data/layers.json), so a
 * Forest Service parcel reads green at every zoom instead of the old light-brown parcel fill.
 */

export type OwnershipCategory =
  | 'Bureau of Land Management'
  | 'Forest Service'
  | 'Fish and Wildlife'
  | 'Park Service'
  | 'Reclamation'
  | 'Defense'
  | 'Other federal'
  | 'State'
  | 'Tribal'
  | 'Local'
  | 'Private'

/** Exact Public land legend colors from public/data/layers.json. */
export const PUBLIC_LAND_OWNERSHIP_COLORS: Record<Exclude<OwnershipCategory, 'Private'>, string> = {
  'Bureau of Land Management': '#c4a35a',
  'Forest Service': '#2f6f4e',
  'Fish and Wildlife': '#3d8b9a',
  'Park Service': '#6b5b95',
  'Reclamation': '#3d6f8d',
  'Defense': '#8d5a4a',
  'Other federal': '#5c6b7a',
  'State': '#3d6cb5',
  'Tribal': '#a15c38',
  'Local': '#7a7468',
}

/** Private parcels: crisp white-slate, distinct from BLM tan, Forest Service green, State blue, and grazing orange. */
export const PRIVATE_PARCEL_COLOR = '#e2e8f0'
export const PRIVATE_PARCEL_STROKE = '#94a3b8'

export const OWNERSHIP_COLORS: Record<OwnershipCategory, string> = {
  ...PUBLIC_LAND_OWNERSHIP_COLORS,
  'Private': PRIVATE_PARCEL_COLOR,
}

/** Checked in order; the first category whose phrase appears as whole words wins. */
export const OWNERSHIP_RULES: Array<{ category: Exclude<OwnershipCategory, 'Private'>; phrases: string[] }> = [
  { category: 'Forest Service', phrases: ['FOREST SERVICE', 'USFS', 'USDA FOREST', 'NATIONAL FOREST', 'U S FOREST', 'US FOREST'] },
  { category: 'Bureau of Land Management', phrases: ['BUREAU OF LAND MANAGEMENT', 'US BLM', 'U S BLM', 'BLM', 'B L M'] },
  { category: 'Fish and Wildlife', phrases: ['FISH & WILDLIFE', 'FISH AND WILDLIFE', 'FISH WILDLIFE', 'USFWS', 'U S F W S'] },
  { category: 'Park Service', phrases: ['NATIONAL PARK', 'PARK SERVICE', 'NPS'] },
  { category: 'Reclamation', phrases: ['RECLAMATION', 'BOR', 'BUREAU OF REC'] },
  { category: 'Defense', phrases: ['DEPARTMENT OF DEFENSE', 'DEPT OF DEFENSE', 'US ARMY', 'U S ARMY', 'ARMY CORPS', 'CORPS OF ENGINEERS', 'AIR FORCE', 'NAVY', 'DOD'] },
  { category: 'Tribal', phrases: ['TRIBE', 'TRIBES', 'TRIBAL', 'INDIAN', 'BIA', 'CONFEDERATED'] },
  { category: 'State', phrases: [
    'STATE OF', 'DEPT OF LANDS', 'DEPARTMENT OF LANDS', 'DNRC', 'SITLA', 'STATE LAND', 'STATE LANDS',
    'FISH & GAME', 'FISH AND GAME', 'STATE PARK', 'STATE PARKS',
    'DEPT OF TRANSPORTATION', 'DEPARTMENT OF TRANSPORTATION', 'TRANSPORTATION DEPT',
    'TRUST LAND', 'TRUST LANDS', 'LAND BOARD',
  ] },
  { category: 'Local', phrases: [
    'COUNTY', 'CITY OF', 'TOWN OF', 'VILLAGE OF', 'SCHOOL DIST', 'SCHOOL DISTRICT', 'MUNICIPAL', 'MUNICIPALITY',
  ] },
  { category: 'Other federal', phrases: [
    'UNITED STATES', 'USA', 'U S A', 'FEDERAL', 'DEPT OF ENERGY', 'DEPARTMENT OF ENERGY', 'US GOV', 'U S GOV',
    'US GOVERNMENT', 'BONNEVILLE POWER',
  ] },
]

/** Owner property keys carried by parcel and tax-lot features, most common first.
 * Tiled western parcels and tax lots normalize the owner to `o`. */
export const OWNER_KEYS = ['o', 'own', 'owner', 'owner_name', 'ownername', 'owner1', 'OWNER', 'OWNER1', 'OwnerName', 'OWNER_NAME', 'ownername1']

/** Characters treated as separators (turned into spaces) when comparing owner text. */
export const OWNER_SEPARATORS = ['.', ',', '-', '/', '(', ')', "'", '"', ';', ':', '#', '_', '+']

/** Uppercase, turn punctuation into spaces, collapse runs, and pad with spaces so phrases match whole words. */
export function normalizeOwnerText(value: unknown): string {
  if (value == null) return '  '
  let upper = String(value).toUpperCase()
  for (const ch of OWNER_SEPARATORS) upper = upper.split(ch).join(' ')
  return ` ${upper.replace(/\s+/g, ' ').trim()} `
}

export function parcelOwnerText(props: Record<string, unknown> | null | undefined): string {
  if (!props) return ''
  for (const key of OWNER_KEYS) {
    const value = props[key]
    if (value != null && String(value).trim() !== '') return String(value)
  }
  return ''
}

export function classifyOwnership(owner: unknown): OwnershipCategory {
  const text = normalizeOwnerText(owner)
  if (text.trim() === '') return 'Private'
  for (const rule of OWNERSHIP_RULES) {
    for (const phrase of rule.phrases) {
      if (text.includes(` ${normalizeOwnerText(phrase).trim()} `)) return rule.category
    }
  }
  return 'Private'
}

export function ownershipColor(owner: unknown): string {
  return OWNERSHIP_COLORS[classifyOwnership(owner)]
}

export function parcelOwnership(props: Record<string, unknown> | null | undefined): { category: OwnershipCategory; color: string } {
  const category = classifyOwnership(parcelOwnerText(props))
  return { category, color: OWNERSHIP_COLORS[category] }
}

/** Parcel layers (`id-parcels--0`, `mt-parcels--1`, ...) and Tax Lots / Assessor (`tax-lots--0`). */
export function isParcelPaintLayer(layerId: string | null | undefined): boolean {
  if (!layerId) return false
  const base = layerId.replace(/--\d+$/, '')
  return /(^|-)parcels$/.test(base) || base === 'tax-lots'
}

/** MapLibre expression: owner text upper-cased, punctuation turned into spaces, padded with spaces.
 * Mirrors normalizeOwnerText so the drawn parcel color matches the hover and Key color. */
export function ownerTextExpression(): unknown[] {
  let expr: unknown = ['upcase', ['to-string', ['coalesce', ...OWNER_KEYS.map(key => ['get', key]), '']]]
  for (const ch of OWNER_SEPARATORS) expr = ['join', ['split', expr, ch], ' ']
  // Collapse doubled spaces left by adjacent separators or existing spaces.
  for (let i = 0; i < 3; i++) expr = ['join', ['split', expr, '  '], ' ']
  return ['concat', ' ', expr, ' ']
}

/** MapLibre fill/line color expression coloring each parcel by its owner. */
export function parcelOwnershipColorExpression(): unknown[] {
  // Bind the normalized owner text once; repeating it per phrase would bloat the style.
  const owner: unknown[] = ['var', 'owner']
  const expr: unknown[] = ['case']
  for (const rule of OWNERSHIP_RULES) {
    const checks = rule.phrases.map(phrase => ['in', ` ${normalizeOwnerText(phrase).trim()} `, owner])
    expr.push(checks.length === 1 ? checks[0] : ['any', ...checks], PUBLIC_LAND_OWNERSHIP_COLORS[rule.category])
  }
  expr.push(PRIVATE_PARCEL_COLOR)
  return ['let', 'owner', ownerTextExpression(), expr]
}

/** Registry paint for a parcel or tax-lot style with its fill/line color replaced by the ownership color. */
export function parcelOwnershipPaint(
  layer: { id: string; sourceLayer?: string | null },
  styleType: string,
  paint: Record<string, unknown>,
): Record<string, unknown> {
  const parcel = layer.sourceLayer === 'parcels' || layer.sourceLayer === 'taxlots' || isParcelPaintLayer(layer.id)
  if (!parcel || (styleType !== 'fill' && styleType !== 'line')) return paint
  const expr = parcelOwnershipColorExpression()
  const next = { ...paint }
  if (styleType === 'fill') {
    next['fill-color'] = expr
  } else {
    const line = paint['line-color']
    next['line-color'] = Array.isArray(line) && line[0] === 'case' ? ['case', line[1], expr, expr] : expr
  }
  return next
}
