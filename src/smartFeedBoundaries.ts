/** Published watch-area boundaries already on this map. Nothing here invents a polygon. */

import { polygonContains } from './wd34Click'

export type BoundaryUnit = 'basin' | 'district' | 'area' | 'county'

export interface BoundarySource {
  state: string
  unit: BoundaryUnit
  label: string
  path: string
}

export interface BoundaryChoice {
  key: string
  state: string
  unit: BoundaryUnit
  id: string
  name: string
  label: string
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown }
}

export const BOUNDARY_SOURCES: readonly BoundarySource[] = [
  { state: 'ID', unit: 'basin', label: 'Basin', path: '/data/id-basins.geojson' },
  { state: 'ID', unit: 'county', label: 'County', path: '/data/county-coverage.geojson' },
  { state: 'CO', unit: 'district', label: 'District', path: '/data/co-districts.geojson' },
  { state: 'CO', unit: 'county', label: 'County', path: '/data/county-coverage.geojson' },
  { state: 'UT', unit: 'area', label: 'Area', path: '/data/ut-areas.geojson' },
  { state: 'MT', unit: 'basin', label: 'Basin', path: '/data/mt-basins.geojson' },
  { state: 'OR', unit: 'basin', label: 'Basin', path: '/data/or-basins.geojson' },
  { state: 'NV', unit: 'basin', label: 'Basin', path: '/data/nv-basins.geojson' },
  { state: 'AZ', unit: 'basin', label: 'Basin', path: '/data/az-basins.geojson' },
  { state: 'WA', unit: 'basin', label: 'Basin', path: '/data/wa-basins.geojson' },
  { state: 'NM', unit: 'basin', label: 'Basin', path: '/data/nm-basins.geojson' },
  { state: 'CA', unit: 'basin', label: 'Basin', path: '/data/ca-basins.geojson' },
  { state: 'TX', unit: 'basin', label: 'Basin', path: '/data/tx-basins.geojson' },
  { state: 'TX', unit: 'district', label: 'District', path: '/data/tx-districts.geojson' },
  { state: 'OK', unit: 'basin', label: 'Basin', path: '/data/ok-basins.geojson' },
  { state: 'KS', unit: 'district', label: 'District', path: '/data/ks-districts.geojson' },
  { state: 'NE', unit: 'district', label: 'District', path: '/data/ne-districts.geojson' },
  { state: 'NJ', unit: 'area', label: 'Pinelands', path: '/data/nj-pinelands.geojson' },
  { state: 'NJ', unit: 'district', label: 'Highlands', path: '/data/nj-highlands.geojson' },
  { state: 'MN', unit: 'district', label: 'District', path: '/data/mn-districts.geojson' },
  { state: 'TX', unit: 'area', label: 'Area', path: '/data/tx-edwards.geojson' },
  { state: 'ND', unit: 'area', label: 'Area', path: '/data/nd-aquifers.geojson' },
  { state: 'NE', unit: 'area', label: 'Area', path: '/data/ne-ogallala.geojson' },
  { state: 'FL', unit: 'district', label: 'District', path: '/data/fl-districts.geojson' },
]

export function boundarySourcesForStates(states: readonly string[]): BoundarySource[] {
  const wanted = new Set(states.map(state => state.trim().toUpperCase()).filter(Boolean))
  if (!wanted.size) return []
  return BOUNDARY_SOURCES.filter(source => wanted.has(source.state))
}

export function boundaryModeLabel(sources: readonly BoundarySource[]): string {
  const labels = [...new Set(sources.map(source => source.label))]
  if (!labels.length) return 'Pick boundary'
  if (labels.length === 1) return `Pick ${labels[0].toLowerCase()}`
  if (labels.length === 2) return `Pick ${labels[0].toLowerCase()} / ${labels[1].toLowerCase()}`
  return 'Pick boundary'
}

function asGeometry(raw: unknown): BoundaryChoice['geometry'] | null {
  if (!raw || typeof raw !== 'object') return null
  const geometry = raw as { type?: string; coordinates?: unknown }
  if (geometry.type !== 'Polygon' && geometry.type !== 'MultiPolygon') return null
  if (!geometry.coordinates) return null
  return { type: geometry.type, coordinates: geometry.coordinates }
}

function featureId(unit: BoundaryUnit, props: Record<string, unknown>, index: number): string {
  if (unit === 'county') {
    const county = String(props.county || '').trim()
    const state = String(props.state || '').trim().toUpperCase()
    return county && state ? `${state}:${county}` : `county-${index}`
  }
  const raw = props.id ?? props.b ?? props.name
  const text = raw == null ? '' : String(raw).trim()
  return text || `feature-${index}`
}

function featureName(unit: BoundaryUnit, source: BoundarySource, props: Record<string, unknown>, id: string): string {
  if (unit === 'county') {
    const county = String(props.county || '').trim()
    return county ? `${county} County` : id
  }
  const name = String(props.name || '').trim()
  const code = String(props.b ?? props.id ?? '').trim()
  if (name && code && name !== code) return `${source.label} ${code} — ${name}`
  if (name) return name
  if (code) return `${source.label} ${code}`
  return id
}

export function parseBoundaryChoices(
  payload: unknown,
  source: BoundarySource,
): BoundaryChoice[] {
  const features = payload && typeof payload === 'object' && Array.isArray((payload as { features?: unknown }).features)
    ? (payload as { features: unknown[] }).features
    : []
  const out: BoundaryChoice[] = []
  const seen = new Set<string>()
  features.forEach((row, index) => {
    if (!row || typeof row !== 'object') return
    const feature = row as { properties?: Record<string, unknown>; geometry?: unknown }
    const props = feature.properties || {}
    if (source.unit === 'county') {
      const state = String(props.state || '').trim().toUpperCase()
      if (state !== source.state) return
    }
    const geometry = asGeometry(feature.geometry)
    if (!geometry) return
    const id = featureId(source.unit, props, index)
    const key = `${source.state}:${source.unit}:${id}`
    if (seen.has(key)) return
    seen.add(key)
    const name = featureName(source.unit, source, props, id)
    out.push({
      key,
      state: source.state,
      unit: source.unit,
      id,
      name,
      label: name,
      geometry,
    })
  })
  return out.sort((a, b) => a.label.localeCompare(b.label, 'en'))
}

export function filterBoundaryChoices(choices: readonly BoundaryChoice[], query: string): BoundaryChoice[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return choices.slice()
  return choices.filter(choice => choice.label.toLowerCase().includes(needle) || choice.id.toLowerCase().includes(needle))
}

export function boundaryAtPoint(choices: readonly BoundaryChoice[], lng: number, lat: number): BoundaryChoice | null {
  for (const choice of choices) {
    if (polygonContains(lng, lat, choice.geometry)) return choice
  }
  return null
}

export function boundaryFeatureCollection(choices: readonly BoundaryChoice[], hoverKey = ''): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: choices.map(choice => ({
      type: 'Feature',
      properties: {
        key: choice.key,
        name: choice.label,
        hover: choice.key === hoverKey,
      },
      geometry: choice.geometry as GeoJSON.Geometry,
    })),
  }
}
