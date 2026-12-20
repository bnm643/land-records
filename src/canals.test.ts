import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CANAL_SOURCE,
  canalDetailRows,
  canalFacts,
  canalKindOf,
  canalOffsetDegrees,
  canalQueryUrl,
  canalStructureFeatures,
  canalTypeLabel,
  canalsFromEsri,
  canalsInView,
  conveyanceName,
  nearestCanal,
} from './canals'

describe('canal and ditch flowlines', () => {
  it('keeps canal, ditch, and pipeline flowlines and drops natural streams', () => {
    expect(canalKindOf(33600, 336, 'K Canal')).toBe('canal')
    expect(canalKindOf(33600, 336, 'PD-5 Ditch')).toBe('ditch')
    expect(canalKindOf(33601, 336, '')).toBe('canal')
    expect(canalKindOf(33603, 336, 'High Line Canal')).toBe('canal')
    expect(canalKindOf(42813, 428, 'Low Line Canal')).toBe('pipeline')
    expect(canalKindOf(42801, 428, '')).toBe('pipeline')
    expect(canalKindOf(46006, 460, 'Snake River')).toBeNull()
    expect(canalKindOf(55800, 558, 'Snake River')).toBeNull()
    expect(canalKindOf(33604, 336, 'Other')).toBeNull()
    expect(canalTypeLabel('ditch', 'PD-5 Ditch')).toBe('Ditch')
    expect(canalTypeLabel('canal', 'K Canal')).toBe('Canal')
    expect(canalTypeLabel('canal', '')).toBe('Canal/ditch')
    expect(canalTypeLabel('pipeline', 'Low Line Canal')).toBe('Pipeline')
  })

  it('asks NHDPlus HR for canal and pipeline flowlines in the current view', () => {
    expect(canalsInView(11, 1.1)).toBe(true)
    expect(canalsInView(10.9, 0.2)).toBe(false)
    expect(canalsInView(12, 1.3)).toBe(false)
    expect(canalOffsetDegrees(11)).toBeGreaterThan(canalOffsetDegrees(13))
    const url = canalQueryUrl(-114.5, 42.5, -114.4, 42.6, 0.00015)
    expect(url).toContain('/NHDPlus_HR/MapServer/3/query?')
    expect(url).toContain('ftype%3D336')
    expect(url).toContain('ftype%3D428')
    expect(url).toContain('maxAllowableOffset=0.00015')
    expect(url).toContain('gnis_name')
    expect(url).not.toContain('outFields=Owner')
  })

  it('builds labeled lines and ignores features outside the canal codes', () => {
    const collection = canalsFromEsri({
      features: [
        {
          attributes: { gnis_name: 'K Canal', fcode: 33600, ftype: 336 },
          geometry: { paths: [[[-114.46, 42.58], [-114.46, 42.58], [-114.45, 42.59]]] },
        },
        {
          attributes: { gnis_name: 'Snake River', fcode: 46006, ftype: 460 },
          geometry: { paths: [[[-114.4, 42.5], [-114.3, 42.5]]] },
        },
        {
          attributes: { gnis_name: null, fcode: 42803, ftype: 428 },
          geometry: { paths: [[[-114.2, 42.4]]] },
        },
      ],
    })
    expect(collection.features).toHaveLength(1)
    const feature = collection.features[0]
    expect(feature.properties).toMatchObject({
      name: 'K Canal',
      kind: 'canal',
      type: 'Canal',
      source: CANAL_SOURCE,
    })
    expect(feature.geometry).toMatchObject({
      type: 'MultiLineString',
      coordinates: [[[-114.46, 42.58], [-114.45, 42.59]]],
    })
  })

  it('reports a nearby canal and skips one that is only in the same county', () => {
    const payload = {
      features: [
        { attributes: { gnis_name: 'Far Ditch', fcode: 33600, ftype: 336 }, geometry: { paths: [[[-100, 40], [-100.1, 40]]] } },
        { attributes: { gnis_name: '', fcode: 33600, ftype: 336 }, geometry: { paths: [[[-114.4602, 42.5802], [-114.459, 42.581]]] } },
        { attributes: { gnis_name: 'K Canal', fcode: 33600, ftype: 336 }, geometry: { paths: [[[-114.4602, 42.5802], [-114.45, 42.59]]] } },
      ],
    }
    const nearest = nearestCanal(payload, -114.46, 42.58)
    expect(nearest?.name).toBe('K Canal')
    expect(nearest?.type).toBe('Canal')
    expect(nearest?.source).toBe(CANAL_SOURCE)
    expect(nearestCanal(payload, -116, 43)).toBeNull()
    const rows = canalDetailRows({ name: 'K Canal', kind: 'canal', type: 'Canal', source: CANAL_SOURCE })
    expect(rows).toEqual([
      { label: 'Name', value: 'K Canal' },
      { label: 'Type', value: 'Canal' },
      { label: 'Source', value: CANAL_SOURCE },
    ])
    expect(canalFacts({ kind: 'pipeline', type: 'Pipeline' })).toMatchObject({ named: false, type: 'Pipeline' })
    expect(canalDetailRows({ kind: 'ditch', type: 'Ditch' })[0]).toEqual({ label: 'Name', value: 'Unnamed' })
  })

  it('labels published canal structure names and skips personal names', () => {
    expect(conveyanceName('Riverside Canal')).toBe('Riverside Canal')
    expect(conveyanceName('Farmers Independent Ditch')).toBe('Farmers Independent Ditch')
    expect(conveyanceName('Jane Doe')).toBe('')
    expect(conveyanceName('North Side Canal Company')).toBe('North Side Canal Company')
    const collection = canalStructureFeatures([
      { name: 'Jane Doe', coordinates: [-114.46, 42.58] },
      { name: 'K Canal', coordinates: [-114.5, 42.6] },
      { name: 'K Canal', coordinates: [-114.45, 42.581] },
      { name: 'Milner Ditch', coordinates: [-114.7, 42.7] },
    ], { lon: -114.46, lat: 42.58 }, 1)
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ name: 'K Canal' })
    expect(collection.features[0].geometry).toMatchObject({ coordinates: [-114.45, 42.581] })
  })

  it('registers the layer under Water, on by default, with dashed teal paint', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      layers: Array<Record<string, unknown>>
    }
    const layer = registry.layers.find(item => item.id === 'nhd-canals')
    expect(layer).toMatchObject({
      title: 'Canals and ditches',
      group: 'water',
      state: 'ID,CO,UT,MT,WY,OR,NV,AZ,WA,NM,CA',
      defaultOn: true,
      sourceLayer: 'canals',
      attribution: CANAL_SOURCE,
    })
    const encoded = JSON.stringify(layer?.styles)
    expect(encoded).toContain('line-dasharray')
    expect(encoded).toContain('#2dd4bf')
    expect(encoded).toContain('Noto Sans Regular')
    const service = layer?.service as { dataset?: string; minzoom?: number }
    expect(service).toMatchObject({ dataset: 'canals', minzoom: 11 })
    const about = `${layer?.disclaimer} ${layer?.namesNote} ${layer?.license}`
    expect(about).toContain('NHDPlus HR')
    expect(about).toContain('Geographic Names Information System')
    expect(about).toContain('Colorado Division of Water Resources')
  })
})
