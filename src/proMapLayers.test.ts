import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isPointLayer } from './map/hitPriority'
import {
  BLM_WILDERNESS_LAYER_ID,
  BLM_WSA_LAYER_ID,
  EARTHQUAKES_FEED,
  EARTHQUAKES_LAYER_ID,
  LANDFIRE_LAYER_ID,
  LANDFIRE_TILES,
  MINERAL_RIGHTS_LAYER_ID,
  MINERAL_RIGHTS_URL,
  NFS_TRAILS_LAYER_ID,
  PRO_MAP_LAYER_IDS,
  QUATERNARY_FAULTS_LAYER_ID,
  RAP_COVER_LAYER_ID,
  RAP_COVER_TILES,
  REC_SITES_LAYER_ID,
  REC_SITES_URL,
  SLOPE_ANGLE_LAYER_ID,
  SLOPE_ANGLE_TILES,
  USFS_ROADLESS_LAYER_ID,
  USFS_WILDERNESS_LAYER_ID,
  USGS_TOPO_LAYER_ID,
  USGS_TOPO_TILES,
  WBD_HUC12_LAYER_ID,
  WBD_HUC12_URL,
  WILD_HORSE_HMA_LAYER_ID,
  WUI_LAYER_ID,
  isProMapLayer,
  isProMapViewportDataset,
  mineralRightsOutFields,
  proMapDetailRows,
  proMapFeatures,
  proMapQueryUrl,
  recSitesOutFields,
  stripProMapFields,
} from './proMapLayers'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    title?: string
    group?: string
    defaultOn?: boolean
    sourceUrl?: string
    namesNote?: string
    legend?: Array<{ label: string }>
    service?: { mode?: string; dataset?: string; minzoom?: number; tiles?: string; maxzoom?: number }
  }>
}

const box = { west: -106.9, south: 39.5, east: -106.7, north: 39.7 }

describe('Wave 1 pro map layers', () => {
  it('registers every Wave 1 layer off by default with a legend', () => {
    expect(PRO_MAP_LAYER_IDS).toHaveLength(18)
    for (const id of PRO_MAP_LAYER_IDS) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toBeTruthy()
      expect(layer?.defaultOn, id).toBe(false)
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
      expect(isProMapLayer(id), id).toBe(true)
    }
    expect(registry.layers.find(layer => layer.id === WBD_HUC12_LAYER_ID)?.sourceUrl).toBe(WBD_HUC12_URL)
    expect(registry.layers.find(layer => layer.id === RAP_COVER_LAYER_ID)?.service?.tiles).toBe(RAP_COVER_TILES)
    expect(registry.layers.find(layer => layer.id === SLOPE_ANGLE_LAYER_ID)?.service?.tiles).toBe(SLOPE_ANGLE_TILES)
    expect(registry.layers.find(layer => layer.id === LANDFIRE_LAYER_ID)?.service?.tiles).toBe(LANDFIRE_TILES)
    expect(registry.layers.find(layer => layer.id === USGS_TOPO_LAYER_ID)?.service?.tiles).toBe(USGS_TOPO_TILES)
    expect(registry.layers.find(layer => layer.id === WILD_HORSE_HMA_LAYER_ID)?.title).toMatch(/Wild horse and burro/)
    expect(registry.layers.find(layer => layer.id === 'wy-hma')?.title).toBe('Hunter management areas')
  })

  it('puts the new layers in the matching catalog groups', () => {
    const group = (id: string) => registry.layers.find(layer => layer.id === id)?.group
    expect(group(WBD_HUC12_LAYER_ID)).toBe('water')
    expect(group(RAP_COVER_LAYER_ID)).toBe('grazing')
    expect(group(WILD_HORSE_HMA_LAYER_ID)).toBe('grazing')
    expect(group(USFS_WILDERNESS_LAYER_ID)).toBe('hunting')
    expect(group(BLM_WILDERNESS_LAYER_ID)).toBe('hunting')
    expect(group(BLM_WSA_LAYER_ID)).toBe('hunting')
    expect(group(USFS_ROADLESS_LAYER_ID)).toBe('hunting')
    expect(group(REC_SITES_LAYER_ID)).toBe('hunting')
    expect(group(NFS_TRAILS_LAYER_ID)).toBe('hunting')
    expect(group(MINERAL_RIGHTS_LAYER_ID)).toBe('natural_resources')
    expect(group(QUATERNARY_FAULTS_LAYER_ID)).toBe('hazards')
    expect(group(EARTHQUAKES_LAYER_ID)).toBe('hazards')
    expect(group(LANDFIRE_LAYER_ID)).toBe('hazards')
    expect(group(WUI_LAYER_ID)).toBe('hazards')
    expect(group(SLOPE_ANGLE_LAYER_ID)).toBe('terrain')
    expect(group(USGS_TOPO_LAYER_ID)).toBe('terrain')
  })

  it('queries viewport services for the current view and keeps raster tiles direct', () => {
    const url = proMapQueryUrl('wbd-huc12', box, 10)
    expect(url).toContain(WBD_HUC12_URL)
    expect(url).toContain('inSR=4326')
    expect(url).toContain('f=geojson')
    expect(proMapQueryUrl('earthquakes', box, 6)).toBe(EARTHQUAKES_FEED)
    expect(isProMapViewportDataset('mineral-rights')).toBe(true)
    expect(isProMapViewportDataset('rap-cover')).toBe(false)
    expect(registry.layers.find(layer => layer.id === RAP_COVER_LAYER_ID)?.service?.minzoom).toBe(6)
    expect(registry.layers.find(layer => layer.id === LANDFIRE_LAYER_ID)?.service?.minzoom).toBe(7)
  })

  it('treats earthquakes and recreation sites as point layers that win clicks', () => {
    expect(isPointLayer(EARTHQUAKES_LAYER_ID)).toBe(true)
    expect(isPointLayer(REC_SITES_LAYER_ID)).toBe(true)
    expect(isPointLayer(WUI_LAYER_ID)).toBe(false)
  })
})

describe('custody redaction', () => {
  it('never requests or surfaces mineral-right case names', () => {
    expect(mineralRightsOutFields()).not.toMatch(/casename/i)
    expect(proMapQueryUrl('mineral-rights', box, 10)).not.toMatch(/casename/i)
    const stripped = stripProMapFields({
      casename: 'PRIOR OWNER NAME',
      righttype: 'Mineral Rights',
      statusmethod: 'Reservation',
      minerals: '100% of ALL',
      gis_acres: 20,
    })
    expect(stripped).not.toHaveProperty('casename')
    const [feature] = proMapFeatures('mineral-rights', {
      features: [{
        properties: {
          objectid: 474,
          casename: 'PRIOR OWNER NAME',
          righttype: 'Mineral Rights',
          statusmethod: 'Reservation',
          minerals: '100% of ALL',
          official_acres: 20,
          caseclass: 'Separated Right',
        },
        geometry: { type: 'Polygon', coordinates: [[[-106.8, 39.6], [-106.79, 39.6], [-106.79, 39.61], [-106.8, 39.6]]] },
      }],
    })
    expect(JSON.stringify(feature)).not.toMatch(/PRIOR OWNER NAME|casename/i)
    const rows = proMapDetailRows(MINERAL_RIGHTS_LAYER_ID, {
      casename: 'PRIOR OWNER NAME',
      rightType: 'Mineral Rights',
      status: 'Reservation',
      minerals: '100% of ALL',
      acres: '20',
    })
    expect(JSON.stringify(rows)).not.toMatch(/PRIOR OWNER NAME|casename/i)
    expect(rows.map(row => row.label)).toEqual(['Right type', 'Status', 'Minerals', 'Acres'])
    expect(registry.layers.find(layer => layer.id === MINERAL_RIGHTS_LAYER_ID)?.namesNote).toMatch(/Case names/)
    expect(MINERAL_RIGHTS_URL).toContain('EDW_MineralRights_01')
  })

  it('never requests or surfaces recreation site contact notes', () => {
    expect(recSitesOutFields()).not.toMatch(/site_contact_notes/i)
    expect(proMapQueryUrl('rec-sites', box, 10)).not.toMatch(/site_contact_notes/i)
    const [feature] = proMapFeatures('rec-sites', {
      features: [{
        properties: {
          objectid: 1,
          site_name: 'YEOMAN PARK',
          site_type: 'TRAILHEAD',
          seasonal_operational_status: 'OPEN',
          site_contact_notes: 'Call the district ranger at a personal number',
        },
        geometry: { type: 'Point', coordinates: [-106.8, 39.6] },
      }],
    })
    expect(JSON.stringify(feature)).not.toMatch(/site_contact_notes|personal number/i)
    const rows = proMapDetailRows(REC_SITES_LAYER_ID, {
      name: 'Yeoman Park',
      kind: 'Trailhead',
      status: 'OPEN',
      site_contact_notes: 'Call the district ranger at a personal number',
    })
    expect(JSON.stringify(rows)).not.toMatch(/site_contact_notes|personal number/i)
    expect(REC_SITES_URL).toContain('EDW_RecInfraRecreationSites_02')
  })
})

describe('earthquake feed filtering', () => {
  it('keeps only quakes inside the current view and sizes them by magnitude', () => {
    const features = proMapFeatures('earthquakes', {
      features: [
        { id: 'in', properties: { mag: 4.2, place: 'western Colorado', url: 'https://earthquake.usgs.gov/earthquakes/eventpage/test' }, geometry: { type: 'Point', coordinates: [-106.8, 39.6] } },
        { id: 'out', properties: { mag: 5.1, place: 'far away' }, geometry: { type: 'Point', coordinates: [-120, 45] } },
      ],
    }, box)
    expect(features).toHaveLength(1)
    expect(features[0].properties).toMatchObject({ mag: '4.2', magValue: 4.2, place: 'western Colorado' })
  })
})
