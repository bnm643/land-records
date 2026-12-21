import type { HydroTileFeature } from './serviceLayers'
import { hydroTileFeatures, NHD_MAP } from './serviceLayers'

export const SPRING_LAYER_ID = 2
export const SPRING_FTYPE = 458

export function springQueryUrl(west: number, south: number, east: number, north: number): string {
  const params = new URLSearchParams({
    ftype: '458',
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

export function springsFromEsri(payload: unknown): { features: HydroTileFeature[]; exceeded: boolean } {
  return hydroTileFeatures(payload)
}

export function springDetailRows(props: Record<string, unknown>): Array<{ label: string; value: string }> {
  const name = String(props.gnis_name ?? '').trim()
  return [
    { label: 'Name', value: name || 'Unnamed spring or seep' },
    { label: 'Type', value: 'Spring or seep' },
    { label: 'Source', value: 'USGS NHDPlus HR' },
  ]
}
