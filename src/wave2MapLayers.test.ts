import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseHmsKml, smokeDensity } from '../functions/api/hms-smoke'
import {
  CDL_LAYER_ID,
  CDL_TILES,
  FCC_MOBILE_LAYER_ID,
  FCC_MOBILE_SERVICE,
  HMS_SMOKE_LAYER_ID,
  HMS_SMOKE_URL,
  VIIRS_HOTSPOT_LAYER_ID,
  VIIRS_TILES,
  WAVE2_LAYER_IDS,
  fccCarrierSummary,
  fccCoverageBand,
  fccMobileLayerIndex,
  fccMobileQueryUrl,
  fccMobileResolution,
  fccTechLabel,
  isWave2Layer,
  isWave2ViewportDataset,
  wave2DetailRows,
  wave2Features,
  wave2QueryUrl,
} from './wave2MapLayers'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    title?: string
    group?: string
    defaultOn?: boolean
    sourceUrl?: string
    attribution?: string
    legend?: Array<{ label: string }>
    service?: { mode?: string; dataset?: string; minzoom?: number; tiles?: string; maxzoom?: number }
  }>
}

const box = { west: -106.9, south: 39.5, east: -106.7, north: 39.7 }

const SAMPLE_KML = `<?xml version="1.0"?>
<kml>
  <Placemark>
    <name>Smoke (Light)</name>
    <description><![CDATA[<div>Start Time: 2026360 1300UTC<br>End Time: 2026360 1600UTC<br>Density: Light<br>Satellite: GOES-WEST</div>]]></description>
    <styleUrl>#Smoke_Light_style</styleUrl>
    <Polygon><outerBoundaryIs><LinearRing><coordinates>
      -106.85,39.55,0 -106.80,39.55,0 -106.80,39.60,0 -106.85,39.55,0
    </coordinates></LinearRing></outerBoundaryIs></Polygon>
  </Placemark>
  <Placemark>
    <name>Smoke (Heavy)</name>
    <description>Density: Heavy Satellite: GOES-EAST</description>
    <styleUrl>#Smoke_Heavy_style</styleUrl>
    <Polygon><outerBoundaryIs><LinearRing><coordinates>
      -107.4,39.1,0 -107.3,39.1,0 -107.3,39.2,0 -107.4,39.1,0
    </coordinates></LinearRing></outerBoundaryIs></Polygon>
  </Placemark>
  <Placemark>
    <name>Legend</name>
    <description>not a smoke polygon</description>
  </Placemark>
</kml>`

describe('Wave 2 pro map layers', () => {
  it('registers every Wave 2 layer off by default with a legend', () => {
    expect(WAVE2_LAYER_IDS).toHaveLength(4)
    for (const id of WAVE2_LAYER_IDS) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toBeTruthy()
      expect(layer?.defaultOn, id).toBe(false)
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
      expect(isWave2Layer(id), id).toBe(true)
    }
    expect(registry.layers.find(layer => layer.id === CDL_LAYER_ID)?.service?.tiles).toBe(CDL_TILES)
    expect(registry.layers.find(layer => layer.id === VIIRS_HOTSPOT_LAYER_ID)?.service?.tiles).toBe(VIIRS_TILES)
    expect(registry.layers.find(layer => layer.id === FCC_MOBILE_LAYER_ID)?.sourceUrl).toBe(FCC_MOBILE_SERVICE)
    expect(registry.layers.find(layer => layer.id === HMS_SMOKE_LAYER_ID)?.service?.dataset).toBe('hms-smoke')
    expect(registry.layers.find(layer => layer.id === CDL_LAYER_ID)?.legend?.map(item => item.label)).toEqual([
      'Corn', 'Soybeans', 'Winter wheat', 'Spring wheat', 'Alfalfa', 'Other hay', 'Grass pasture', 'Fallow or idle',
    ])
    expect(registry.layers.find(layer => layer.id === HMS_SMOKE_LAYER_ID)?.legend?.map(item => item.label)).toEqual([
      'Light smoke', 'Medium smoke', 'Heavy smoke',
    ])
  })

  it('puts the new layers in the matching catalog groups', () => {
    const group = (id: string) => registry.layers.find(layer => layer.id === id)?.group
    expect(group(CDL_LAYER_ID)).toBe('grazing')
    expect(group(FCC_MOBILE_LAYER_ID)).toBe('infrastructure')
    expect(group(HMS_SMOKE_LAYER_ID)).toBe('hazards')
    expect(group(VIIRS_HOTSPOT_LAYER_ID)).toBe('hazards')
  })

  it('queries FCC hexes by zoom and loads smoke from the local proxy', () => {
    expect(fccMobileResolution(7)).toBe(6)
    expect(fccMobileResolution(9)).toBe(7)
    expect(fccMobileResolution(11)).toBe(8)
    expect(fccMobileLayerIndex(8)).toBe(0)
    expect(fccMobileLayerIndex(10)).toBe(1)
    expect(fccMobileLayerIndex(12)).toBe(2)
    const url = fccMobileQueryUrl(box, 8)
    expect(url).toContain(`${FCC_MOBILE_SERVICE}/0/query?`)
    expect(url).toContain('Best_Available_Tech')
    expect(url).toContain('ATT_4GLTE_minsignal')
    expect(url).not.toMatch(/address|phone|email/i)
    expect(wave2QueryUrl('hms-smoke', box, 6)).toBe(HMS_SMOKE_URL)
    expect(isWave2ViewportDataset('fcc-mobile')).toBe(true)
    expect(isWave2ViewportDataset('cdl')).toBe(false)
    expect(registry.layers.find(layer => layer.id === FCC_MOBILE_LAYER_ID)?.service?.minzoom).toBe(7)
  })
})

describe('FCC mobile coverage formatting', () => {
  it('labels technology, carriers, and the color band from published hex fields', () => {
    const fiveG = {
      Best_Available_Tech: 1,
      mindown_4GLTE: 5,
      mindown_5GNR: 35,
      ATT_4GLTE_minsignal: -120,
      ATT_5GNR_35_3_minsignal: -120,
      TMobile_4GLTE_minsignal: -110,
      TMobile_5GNR_7_1_minsignal: -100,
      TMobile_5GNR_35_3_minsignal: -100,
      Verizon_4GLTE_minsignal: -110,
      Verizon_5GNR_7_1_minsignal: -120,
      Verizon_5GNR_35_3_minsignal: -110,
    }
    expect(fccTechLabel(fiveG)).toBe('5G 35/3')
    expect(fccCoverageBand(fiveG)).toBe('5g-fast')
    expect(fccCarrierSummary(fiveG)).toBe('T-Mobile 5G 35/3; Verizon 5G 35/3')
    expect(fccTechLabel({ Best_Available_Tech: 3, mindown_4GLTE: 5, mindown_5GNR: 7 })).toBe('5G 7/1')
    expect(fccTechLabel({ Best_Available_Tech: 5, mindown_4GLTE: 5, mindown_5GNR: null })).toBe('4G LTE')
    const [feature] = wave2Features('fcc-mobile', {
      features: [{
        properties: { OBJECTID: 9, h3_id: '862681267ffffff', state: 'CO', ...fiveG },
        geometry: { type: 'Polygon', coordinates: [[[-106.8, 39.6], [-106.79, 39.6], [-106.79, 39.61], [-106.8, 39.6]]] },
      }],
    })
    expect(feature.properties).toMatchObject({ tech: '5G 35/3', band: '5g-fast', state: 'CO' })
    expect(wave2DetailRows(FCC_MOBILE_LAYER_ID, feature.properties).map(row => row.label)).toEqual([
      'Best technology', 'Carriers', 'H3 hex', 'State',
    ])
  })
})

describe('HMS smoke density parsing', () => {
  it('reads Light, Medium, and Heavy polygons and drops legend placemarks', () => {
    expect(smokeDensity('Density: Medium')).toBe('Medium')
    expect(smokeDensity('#Smoke_Heavy_style')).toBe('Heavy')
    const parsed = parseHmsKml(SAMPLE_KML)
    expect(parsed).toHaveLength(2)
    expect(parsed.map(feature => feature.properties.density)).toEqual(['Light', 'Heavy'])
    expect(parsed[0].properties).toMatchObject({ satellite: 'GOES-WEST', start: '2026360 1300UTC' })
    expect(parsed[0].geometry.coordinates[0][0]).toEqual([-106.85, 39.55])
    const inView = wave2Features('hms-smoke', { features: parsed }, box)
    expect(inView).toHaveLength(1)
    expect(inView[0].properties.density).toBe('Light')
    expect(wave2DetailRows(HMS_SMOKE_LAYER_ID, inView[0].properties).map(row => row.label)).toEqual([
      'Smoke', 'Satellite', 'Start', 'End',
    ])
  })
})
