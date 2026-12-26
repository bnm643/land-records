/** EPA Superfund, Brownfields, and ECHO facility overlays.
 * Official MapServers send no usable CORS headers, so the map queries /api/epa.
 */

export const SUPERFUND_LAYER_ID = 'epa-superfund'
export const BROWNFIELDS_LAYER_ID = 'epa-brownfields'
export const ECHO_LAYER_ID = 'epa-echo'

export const EPA_OVERLAY_IDS = [SUPERFUND_LAYER_ID, BROWNFIELDS_LAYER_ID, ECHO_LAYER_ID] as const
export const EPA_OVERLAY_DATASETS = ['epa-superfund', 'epa-brownfields', 'epa-echo'] as const

export const EPA_PROXY = '/api/epa'
export const SUPERFUND_SOURCE =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/22'
export const BROWNFIELDS_SOURCE =
  'https://geodata.epa.gov/arcgis/rest/services/OEI/FRS_INTERESTS/MapServer/0'
export const ECHO_SOURCE =
  'https://echogeo.epa.gov/arcgis/rest/services/ECHO/Facilities/MapServer/0'
export const SUPERFUND_OFFICIAL = 'https://www.epa.gov/superfund'
export const BROWNFIELDS_OFFICIAL = 'https://www.epa.gov/brownfields'
export const ECHO_OFFICIAL = 'https://echo.epa.gov/'

export const SUPERFUND_MIN_ZOOM = 7
export const BROWNFIELDS_MIN_ZOOM = 7
export const ECHO_MIN_ZOOM = 8

/** Same hex colors as the EPA ECHO map pins and Key legend. */
export const ECHO_STATUS_COLORS = {
  clean: '#0f766e',
  nc: '#d97706',
  snc: '#b91c1c',
} as const

export const ECHO_STATUS_STROKES = {
  clean: '#115e59',
  nc: '#92400e',
  snc: '#7f1d1d',
} as const

export const ECHO_STATUS_LABELS = {
  clean: 'ECHO facility in compliance',
  nc: 'ECHO facility with recent noncompliance',
  snc: 'ECHO facility with significant violation',
} as const

export type EchoViolation = keyof typeof ECHO_STATUS_COLORS

export interface ViewBox {
  west: number
  south: number
  east: number
  north: number
}

export interface OverlayFeature {
  type: 'Feature'
  id?: string
  properties: Record<string, unknown>
  geometry: { type: string; coordinates: unknown }
}

export interface OverlayRow {
  label: string
  value: string
}

export interface EchoStatus {
  violation: EchoViolation
  color: string
  stroke: string
  legendLabel: string
  statusLabel: string
  why: string
}

function text(value: unknown): string {
  if (value == null) return ''
  const raw = String(value).replace(/\s+/g, ' ').trim()
  if (!raw || /^(null|undefined|nan|n\/a|none|no data yet)$/i.test(raw)) return ''
  return raw
}

function attr(props: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const want = key.toLowerCase()
    for (const [name, value] of Object.entries(props)) {
      if (name.toLowerCase() === want) {
        const found = text(value)
        if (found) return found
      }
    }
  }
  return ''
}

function rawAttr(props: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const want = key.toLowerCase()
    for (const [name, value] of Object.entries(props)) {
      if (name.toLowerCase() === want && value != null && value !== '') return value
    }
  }
  return undefined
}

function httpsHref(value: string): string {
  if (value.startsWith('https://')) return value
  if (value.startsWith('http://')) return `https://${value.slice('http://'.length)}`
  return ''
}

export function isEpaOverlayLayer(id: string | null | undefined): boolean {
  return !!id && (EPA_OVERLAY_IDS as readonly string[]).includes(id.split('--')[0])
}

export function isEpaOverlayDataset(dataset: string | null | undefined): boolean {
  return !!dataset && (EPA_OVERLAY_DATASETS as readonly string[]).includes(dataset)
}

export function epaMinZoom(dataset: string): number {
  if (dataset === 'epa-superfund') return SUPERFUND_MIN_ZOOM
  if (dataset === 'epa-brownfields') return BROWNFIELDS_MIN_ZOOM
  if (dataset === 'epa-echo') return ECHO_MIN_ZOOM
  return 8
}

function proxyLayer(dataset: string): string {
  if (dataset === 'epa-superfund') return 'superfund'
  if (dataset === 'epa-brownfields') return 'brownfields'
  if (dataset === 'epa-echo') return 'echo'
  return ''
}

export function epaQueryUrls(dataset: string, box: ViewBox): string[] {
  const layer = proxyLayer(dataset)
  if (!layer) return []
  const params = new URLSearchParams({
    layer,
    west: String(box.west),
    south: String(box.south),
    east: String(box.east),
    north: String(box.north),
  })
  return [`${EPA_PROXY}?${params.toString()}`]
}

function asFeatures(payload: unknown): Array<{ id?: unknown; properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown> }> {
  if (!payload || typeof payload !== 'object') return []
  const features = (payload as { features?: unknown }).features
  return Array.isArray(features) ? features as Array<{ id?: unknown; properties?: Record<string, unknown>; attributes?: Record<string, unknown>; geometry?: Record<string, unknown> }> : []
}

function geometryOf(geometry: Record<string, unknown> | undefined): OverlayFeature['geometry'] | null {
  if (!geometry) return null
  if (typeof geometry.type === 'string' && geometry.coordinates != null) {
    return { type: geometry.type, coordinates: geometry.coordinates }
  }
  if (typeof geometry.x === 'number' && typeof geometry.y === 'number') {
    return { type: 'Point', coordinates: [geometry.x, geometry.y] }
  }
  return null
}

function flagYes(value: string): boolean {
  const flag = value.toUpperCase()
  return flag === 'Y' || flag === 'YES'
}

function complianceLooksClean(compliance: string): boolean {
  return /no violation|in compliance|no current/i.test(compliance)
}

function complianceLooksViolating(compliance: string): boolean {
  if (!compliance || complianceLooksClean(compliance)) return false
  return /violation|noncompliance|non-compliance|significant/i.test(compliance)
}

function quartersCount(props: Record<string, unknown>, ...keys: string[]): number | null {
  const raw = attr(props, ...keys)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function echoViolation(props: Record<string, unknown>): EchoViolation {
  const stored = attr(props, 'violation').toLowerCase()
  if (stored === 'snc' || stored === 'nc' || stored === 'clean') return stored
  const flag = attr(props, 'FAC_CURR_SNC_FLG', 'snc')
  const compliance = attr(props, 'FAC_CURR_COMPLIANCE_STATUS', 'compliance')
  const quarters = quartersCount(props, 'FAC_QTRS_IN_NC', 'quartersNc') ?? 0
  if (flagYes(flag) || /significant/i.test(compliance)) return 'snc'
  if (quarters > 0 || complianceLooksViolating(compliance)) return 'nc'
  return 'clean'
}

function yesNo(value: string): string {
  if (!value) return ''
  if (flagYes(value)) return 'Yes'
  if (/^(n|no|false|0)$/i.test(value)) return 'No'
  return value
}

function quartersPhrase(value: unknown): string {
  const raw = text(value)
  if (!raw) return ''
  const n = Number(raw)
  if (!Number.isFinite(n)) return raw
  const count = Math.max(0, Math.round(n))
  if (count <= 12) return `${count} of last 12 quarters in noncompliance`
  return `${count} quarters in noncompliance`
}

function money(value: unknown): string {
  const raw = text(value)
  if (!raw) return ''
  const n = Number(raw)
  if (!Number.isFinite(n)) return raw
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

function echoDate(value: unknown): string {
  if (value == null || value === '') return ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e11 ? value : value * 1000
    const date = new Date(ms)
    if (!Number.isNaN(date.getTime())) return date.toISOString().slice(0, 10)
  }
  const raw = text(value)
  if (/^\d{11,}$/.test(raw)) return echoDate(Number(raw))
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  return raw
}

function programFlagOn(props: Record<string, unknown>, ...keys: string[]): boolean {
  return flagYes(attr(props, ...keys))
}

function regulatedPrograms(props: Record<string, unknown>): string[] {
  const programs: string[] = []
  if (programFlagOn(props, 'AIR_FLAG', 'airFlag')) programs.push('Clean Air Act')
  if (programFlagOn(props, 'NPDES_FLAG', 'npdesFlag')) programs.push('Clean Water Act')
  if (programFlagOn(props, 'RCRA_FLAG', 'rcraFlag')) programs.push('RCRA hazardous waste')
  if (programFlagOn(props, 'SDWIS_FLAG', 'sdwisFlag')) programs.push('Safe Drinking Water Act')
  return programs
}

interface ProgramStatus {
  name: string
  status: string
  quarters: number | null
  snc: boolean
}

function programStatuses(props: Record<string, unknown>): ProgramStatus[] {
  return [
    {
      name: 'Clean Air Act',
      status: attr(props, 'CAA_CURR_COMPLIANCE_STATUS', 'caaCompliance'),
      quarters: quartersCount(props, 'CAA_QTRS_IN_NC', 'caaQuartersNc'),
      snc: flagYes(attr(props, 'CAA_CURR_HPV_FLAG', 'caaHpv')),
    },
    {
      name: 'Clean Water Act',
      status: attr(props, 'CWA_CURR_COMPLIANCE_STATUS', 'cwaCompliance'),
      quarters: quartersCount(props, 'CWA_QTRS_IN_NC', 'cwaQuartersNc'),
      snc: flagYes(attr(props, 'CWA_CURR_SNC_FLAG', 'cwaSnc')),
    },
    {
      name: 'RCRA hazardous waste',
      status: attr(props, 'RCRA_CURR_COMPLIANCE_STATUS', 'rcraCompliance'),
      quarters: quartersCount(props, 'RCRA_QTRS_IN_NC', 'rcraQuartersNc'),
      snc: flagYes(attr(props, 'RCRA_CURR_SNC_FLAG', 'rcraSnc')),
    },
    {
      name: 'Safe Drinking Water Act',
      status: attr(props, 'SDWA_CURR_COMPLIANCE_STATUS', 'sdwaCompliance'),
      quarters: null,
      snc: flagYes(attr(props, 'SDWA_CURR_SNC_FLAG', 'sdwaSnc')),
    },
  ]
}

function programIsFlagged(program: ProgramStatus): boolean {
  if (program.snc) return true
  if (program.quarters != null && program.quarters > 0) return true
  return complianceLooksViolating(program.status)
}

function flaggedProgramLines(props: Record<string, unknown>): string[] {
  return programStatuses(props).filter(programIsFlagged).map(program => {
    const bits: string[] = []
    if (program.snc) bits.push('significant noncompliance')
    if (program.status) bits.push(program.status)
    if (program.quarters != null && program.quarters > 0) bits.push(quartersPhrase(program.quarters))
    return bits.length ? `${program.name}: ${bits.join('; ')}` : program.name
  })
}

export function echoWhyFlagged(props: Record<string, unknown>): string {
  const violation = echoViolation(props)
  const compliance = attr(props, 'FAC_CURR_COMPLIANCE_STATUS', 'compliance')
  const snc = attr(props, 'FAC_CURR_SNC_FLG', 'snc')
  const quarters = quartersCount(props, 'FAC_QTRS_IN_NC', 'quartersNc')
  const programsInSnc = quartersCount(props, 'FAC_PROGRAMS_IN_SNC', 'programsInSnc')
  const sentences: string[] = []
  if (violation === 'snc') {
    sentences.push('This pin is red because EPA currently flags the facility in significant noncompliance.')
  } else if (violation === 'nc') {
    sentences.push('This pin is orange because EPA lists current or recent noncompliance.')
  } else {
    sentences.push('This pin is green because EPA lists no current violation.')
  }
  if (compliance) sentences.push(`Current compliance status: ${compliance}.`)
  if (snc) sentences.push(`Significant noncompliance flag: ${yesNo(snc)}.`)
  if (quarters != null) sentences.push(`${quartersPhrase(quarters)}.`)
  if (programsInSnc != null && programsInSnc > 0) {
    sentences.push(`${programsInSnc} program${programsInSnc === 1 ? '' : 's'} in significant noncompliance.`)
  }
  const flagged = flaggedProgramLines(props)
  if (flagged.length) sentences.push(`Flagged programs: ${flagged.join('; ')}.`)
  return sentences.join(' ')
}

export function echoStatus(props: Record<string, unknown>): EchoStatus {
  const violation = echoViolation(props)
  const statusLabel = violation === 'snc'
    ? 'Significant violation'
    : violation === 'nc'
      ? 'Noncompliance'
      : 'No current violation'
  return {
    violation,
    color: ECHO_STATUS_COLORS[violation],
    stroke: ECHO_STATUS_STROKES[violation],
    legendLabel: ECHO_STATUS_LABELS[violation],
    statusLabel,
    why: echoWhyFlagged(props),
  }
}

function normalize(dataset: string, props: Record<string, unknown>): Record<string, unknown> {
  if (dataset === 'epa-echo') {
    const href = httpsHref(attr(props, 'DFR_URL', 'href')) || ECHO_OFFICIAL
    const quartersNc = attr(props, 'FAC_QTRS_IN_NC', 'quartersNc')
    return {
      name: attr(props, 'FAC_NAME', 'name') || attr(props, 'REGISTRY_ID', 'id'),
      id: attr(props, 'REGISTRY_ID', 'id'),
      street: attr(props, 'FAC_STREET', 'street'),
      city: attr(props, 'FAC_CITY', 'city'),
      county: attr(props, 'FAC_COUNTY', 'county'),
      state: attr(props, 'FAC_STATE', 'state'),
      snc: attr(props, 'FAC_CURR_SNC_FLG', 'snc'),
      quartersNc,
      compliance: attr(props, 'FAC_CURR_COMPLIANCE_STATUS', 'compliance'),
      threeYear: attr(props, 'FAC_3YR_COMPLIANCE_STATUS', 'threeYear'),
      programsInSnc: attr(props, 'FAC_PROGRAMS_IN_SNC', 'programsInSnc'),
      formalActions: attr(props, 'FAC_FORMAL_ACTION_COUNT', 'formalActions'),
      informalActions: attr(props, 'FAC_INFORMAL_COUNT', 'informalActions'),
      penalties: attr(props, 'FAC_TOTAL_PENALTIES', 'penalties'),
      penaltyCount: attr(props, 'FAC_PENALTY_COUNT', 'penaltyCount'),
      inspections: attr(props, 'FAC_INSPECTION_COUNT', 'inspections'),
      lastInspection: echoDate(rawAttr(props, 'FAC_DATE_LAST_INSPECTION', 'lastInspection')),
      lastFormalAction: echoDate(rawAttr(props, 'FAC_DATE_LAST_FORMAL_ACTION', 'lastFormalAction')),
      airFlag: attr(props, 'AIR_FLAG', 'airFlag'),
      npdesFlag: attr(props, 'NPDES_FLAG', 'npdesFlag'),
      rcraFlag: attr(props, 'RCRA_FLAG', 'rcraFlag'),
      sdwisFlag: attr(props, 'SDWIS_FLAG', 'sdwisFlag'),
      caaCompliance: attr(props, 'CAA_CURR_COMPLIANCE_STATUS', 'caaCompliance'),
      caaQuartersNc: attr(props, 'CAA_QTRS_IN_NC', 'caaQuartersNc'),
      caaHpv: attr(props, 'CAA_CURR_HPV_FLAG', 'caaHpv'),
      cwaCompliance: attr(props, 'CWA_CURR_COMPLIANCE_STATUS', 'cwaCompliance'),
      cwaQuartersNc: attr(props, 'CWA_QTRS_IN_NC', 'cwaQuartersNc'),
      cwaSnc: attr(props, 'CWA_CURR_SNC_FLAG', 'cwaSnc'),
      rcraCompliance: attr(props, 'RCRA_CURR_COMPLIANCE_STATUS', 'rcraCompliance'),
      rcraQuartersNc: attr(props, 'RCRA_QTRS_IN_NC', 'rcraQuartersNc'),
      rcraSnc: attr(props, 'RCRA_CURR_SNC_FLAG', 'rcraSnc'),
      sdwaCompliance: attr(props, 'SDWA_CURR_COMPLIANCE_STATUS', 'sdwaCompliance'),
      sdwaSnc: attr(props, 'SDWA_CURR_SNC_FLAG', 'sdwaSnc'),
      violation: echoViolation(props),
      href,
    }
  }
  const official = dataset === 'epa-brownfields' ? BROWNFIELDS_OFFICIAL : SUPERFUND_OFFICIAL
  const href = httpsHref(attr(props, 'FAC_URL', 'PGM_REPORT_URL', 'href')) || official
  return {
    name: attr(props, 'PRIMARY_NAME', 'name') || attr(props, 'REGISTRY_ID', 'PGM_SYS_ID', 'id'),
    id: attr(props, 'REGISTRY_ID', 'id') || attr(props, 'PGM_SYS_ID'),
    programId: attr(props, 'PGM_SYS_ID', 'programId'),
    interest: attr(props, 'INTEREST_TYPE', 'interest'),
    status: attr(props, 'ACTIVE_STATUS', 'status'),
    city: attr(props, 'CITY_NAME', 'city'),
    county: attr(props, 'COUNTY_NAME', 'county'),
    state: attr(props, 'STATE_CODE', 'state'),
    href,
  }
}

export function epaFeatures(dataset: string, payload: unknown): OverlayFeature[] {
  const out: OverlayFeature[] = []
  for (const feature of asFeatures(payload)) {
    const geometry = geometryOf(feature.geometry)
    if (!geometry) continue
    const properties = normalize(dataset, { ...(feature.attributes || {}), ...(feature.properties || {}) })
    const id = text(properties.id) || text(feature.id)
    out.push({
      type: 'Feature',
      ...(id ? { id } : {}),
      properties,
      geometry,
    })
  }
  return out
}

function push(rows: OverlayRow[], label: string, value: unknown) {
  const raw = text(value)
  if (!raw) return
  rows.push({ label, value: raw })
}

export function epaDetailRows(layerId: string, props: Record<string, unknown>): OverlayRow[] {
  const rows: OverlayRow[] = []
  const id = layerId.split('--')[0]
  if (id === ECHO_LAYER_ID) {
    const status = echoStatus(props)
    push(rows, 'Status', status.statusLabel)
    push(rows, 'Why this color', status.why)
    push(rows, 'Registry ID', attr(props, 'id', 'REGISTRY_ID'))
    push(rows, 'Compliance', attr(props, 'compliance', 'FAC_CURR_COMPLIANCE_STATUS'))
    push(rows, 'Significant violation', yesNo(attr(props, 'snc', 'FAC_CURR_SNC_FLG')) || attr(props, 'snc', 'FAC_CURR_SNC_FLG'))
    push(rows, 'Quarters in noncompliance', quartersPhrase(attr(props, 'quartersNc', 'FAC_QTRS_IN_NC')))
    push(rows, 'Three-year compliance', attr(props, 'threeYear', 'FAC_3YR_COMPLIANCE_STATUS'))
    push(rows, 'Programs in significant noncompliance', attr(props, 'programsInSnc', 'FAC_PROGRAMS_IN_SNC'))
    const flagged = flaggedProgramLines(props)
    if (flagged.length) push(rows, 'Programs flagged', flagged.join('; '))
    const programs = regulatedPrograms(props)
    if (programs.length) push(rows, 'Regulated programs', programs.join(', '))
    push(rows, 'Clean Air Act compliance', attr(props, 'caaCompliance', 'CAA_CURR_COMPLIANCE_STATUS'))
    push(rows, 'Clean Water Act compliance', attr(props, 'cwaCompliance', 'CWA_CURR_COMPLIANCE_STATUS'))
    push(rows, 'RCRA compliance', attr(props, 'rcraCompliance', 'RCRA_CURR_COMPLIANCE_STATUS'))
    push(rows, 'Safe Drinking Water Act compliance', attr(props, 'sdwaCompliance', 'SDWA_CURR_COMPLIANCE_STATUS'))
    push(rows, 'Inspections', attr(props, 'inspections', 'FAC_INSPECTION_COUNT'))
    push(rows, 'Last inspection', echoDate(rawAttr(props, 'lastInspection', 'FAC_DATE_LAST_INSPECTION')))
    push(rows, 'Informal actions', attr(props, 'informalActions', 'FAC_INFORMAL_COUNT'))
    push(rows, 'Formal actions', attr(props, 'formalActions', 'FAC_FORMAL_ACTION_COUNT'))
    push(rows, 'Last formal action', echoDate(rawAttr(props, 'lastFormalAction', 'FAC_DATE_LAST_FORMAL_ACTION')))
    push(rows, 'Penalties', money(attr(props, 'penalties', 'FAC_TOTAL_PENALTIES')) || attr(props, 'penalties', 'FAC_TOTAL_PENALTIES'))
    push(rows, 'Penalty count', attr(props, 'penaltyCount', 'FAC_PENALTY_COUNT'))
    push(rows, 'Street', attr(props, 'street', 'FAC_STREET'))
    push(rows, 'City', attr(props, 'city', 'FAC_CITY'))
    push(rows, 'County', attr(props, 'county', 'FAC_COUNTY'))
    push(rows, 'State', attr(props, 'state', 'FAC_STATE'))
    return rows
  }
  push(rows, 'Registry ID', attr(props, 'id'))
  push(rows, 'Program ID', attr(props, 'programId'))
  push(rows, 'Interest type', attr(props, 'interest'))
  push(rows, 'Status', attr(props, 'status'))
  push(rows, 'City', attr(props, 'city'))
  push(rows, 'County', attr(props, 'county'))
  push(rows, 'State', attr(props, 'state'))
  return rows
}

export function epaSpotLabel(layerId: string, props: Record<string, unknown>, title: string): { label: string; detail: string } {
  const name = text(props.name) || text(props.id) || title
  const rows = epaDetailRows(layerId, props)
  return {
    label: name,
    detail: rows.filter(row => row.value !== name && row.label !== 'Why this color').slice(0, 3).map(row => row.value).join(' · '),
  }
}

export function epaOfficialHref(props: Record<string, unknown>): string {
  return httpsHref(text(props.href))
}
