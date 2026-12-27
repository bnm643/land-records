import type { HydroTileFeature } from './serviceLayers'
import { esriExceeded, NHD_MAP } from './serviceLayers'

export const SPRING_LAYER_ID = 2
export const SPRING_FTYPE = 458

export function springQueryUrl(west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    where: "ftype=" + SPRING_FTYPE,
    geometry: `${west},${south},${east},${north}`,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'permanent_identifier,gnis_name,fcode,ftype',
    returnGeometry: 'true',
    outSR: '4326',
    resultRecordCount: '2000',
    f: 'json',
  })
  return `${NHD_MAP}/${SPRING_LAYER_ID}/query?${params.toString()}`
}

/** The shared hydro converter only keeps lines and polygons, so springs (points) are converted here. */
export function springsFromEsri(payload: unknown): { features: HydroTileFeature[]; exceeded: boolean } {
  const raw = payload && typeof payload === 'object' && Array.isArray((payload as { features?: unknown }).features)
    ? ((payload as { features: Array<{ attributes?: Record<string, unknown>; geometry?: { x?: unknown; y?: unknown } }> }).features)
    : []
  const features: HydroTileFeature[] = []
  for (const feature of raw) {
    const x = Number(feature.geometry?.x)
    const y = Number(feature.geometry?.y)
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    const attrs = feature.attributes || {}
    // Defensive: the bare ftype param was ignored by USGS, so drop wells, falls, and gages here too.
    if (attrs.ftype != null && attrs.ftype !== '' && Number(attrs.ftype) !== SPRING_FTYPE) continue
    const identifier = String(attrs.permanent_identifier ?? '').trim()
    const properties: Record<string, unknown> = { ...attrs, kind: 'spring' }
    delete properties.permanent_identifier
    features.push({
      type: 'Feature',
      ...(identifier ? { id: identifier } : {}),
      properties,
      geometry: { type: 'Point', coordinates: [x, y] },
    })
  }
  return { features, exceeded: esriExceeded(payload) }
}

export function springDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const name = String(props.gnis_name ?? '').trim()
  return [
    { label: 'Name', value: name || 'Unnamed spring or seep' },
    { label: 'Type', value: 'Spring or seep' },
    { label: 'Source', value: 'USGS NHDPlus HR' },
  ]
}
