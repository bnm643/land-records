import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  HARDINESS_ATTRIBUTION,
  HARDINESS_BANDS,
  HARDINESS_DISCLAIMER,
  HARDINESS_FILL_OPACITY,
  HARDINESS_LAYER_ID,
  celsiusRange,
  fahrenheitRange,
  hardinessBand,
  hardinessCopy,
  hardinessFillColor,
} from './hardiness'

describe('2023 plant hardiness zones', () => {
  it('uses the published 5°F half-zone bands and a cold-to-warm Cividis ramp', () => {
    expect(HARDINESS_BANDS.map(band => band.zone)).toEqual([
      '3a', '3b', '4a', '4b', '5a', '5b', '6a', '6b', '7a', '7b', '8a', '8b', '9a', '9b',
    ])
    expect(HARDINESS_BANDS.map(band => [band.fMin, band.fMax])).toEqual([
      [-40, -35], [-35, -30], [-30, -25], [-25, -20], [-20, -15], [-15, -10], [-10, -5],
      [-5, 0], [0, 5], [5, 10], [10, 15], [15, 20], [20, 25], [25, 30],
    ])
    expect(new Set(HARDINESS_BANDS.map(band => band.color)).size).toBe(HARDINESS_BANDS.length)
    expect(HARDINESS_BANDS[0].color).toBe('#002051')
    expect(HARDINESS_BANDS.at(-1)?.color).toBe('#fdea45')
  })

  it('states the Fahrenheit band and the Celsius conversion', () => {
    const cold = hardinessBand('4b')
    const freezing = hardinessBand('6b')
    const warm = hardinessBand('9a')
    expect(cold && fahrenheitRange(cold)).toBe('−25 to −20°F')
    expect(cold && celsiusRange(cold)).toBe('−31.7 to −28.9°C')
    expect(freezing && fahrenheitRange(freezing)).toBe('−5 to 0°F')
    expect(freezing && celsiusRange(freezing)).toBe('−20.6 to −17.8°C')
    expect(warm && celsiusRange(warm)).toBe('−6.7 to −3.9°C')
    expect(hardinessCopy('5a')).toMatchObject({
      zone: '5a',
      disclaimer: HARDINESS_DISCLAIMER,
      attribution: HARDINESS_ATTRIBUTION,
      rows: [
        { label: 'Zone', value: '5a' },
        { label: 'Average annual extreme minimum', value: '−20 to −15°F (−28.9 to −26.1°C)' },
      ],
    })
    expect(hardinessCopy('nope')).toBeNull()
    expect(hardinessCopy(4)).toBeNull()
  })

  it('registers an off-by-default lazy layer in the terrain group', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      groups: Array<{ id: string; title: string }>
      layers: Array<Record<string, unknown>>
    }
    expect(registry.groups.find(group => group.id === 'terrain')?.title).toBe('Elevation')
    const layer = registry.layers.find(item => item.id === HARDINESS_LAYER_ID)
    expect(layer).toMatchObject({
      title: 'Plant hardiness zones',
      group: 'terrain',
      state: 'US',
      kind: 'geojson',
      lazy: true,
      defaultOn: false,
      ready: true,
      dataPath: '/data/phzm-2023.geojson',
      attribution: HARDINESS_ATTRIBUTION,
    })
    expect(String(layer?.disclaimer)).toContain(HARDINESS_DISCLAIMER)
    expect(String(layer?.license)).toContain('freely reproduced and redistributed')
    const legend = layer?.legend as Array<{ label: string; color: string; shape: string }>
    expect(legend.map(item => item.label)).toEqual(HARDINESS_BANDS.map(band => band.zone))
    expect(legend.map(item => item.color)).toEqual(HARDINESS_BANDS.map(band => band.color))
    expect(legend.every(item => item.shape === 'square')).toBe(true)
    const styles = layer?.styles as Array<{ type: string; paint: Record<string, unknown> }>
    expect(styles[0]).toMatchObject({
      type: 'fill',
      paint: { 'fill-color': hardinessFillColor(), 'fill-opacity': HARDINESS_FILL_OPACITY },
    })
    expect(styles[1]?.type).toBe('line')
    const contours = registry.layers.findIndex(item => item.id === 'usgs-contours')
    const zone = registry.layers.findIndex(item => item.id === HARDINESS_LAYER_ID)
    expect(zone).toBe(contours + 1)
  })

  it('ships a small four-state extract and no other zones', () => {
    const file = readFileSync('public/data/phzm-2023.geojson')
    expect(file.byteLength).toBeLessThan(900_000)
    const data = JSON.parse(file.toString('utf8')) as {
      type: string
      features: Array<{ properties: { zone?: string }; geometry: { coordinates: unknown } }>
    }
    expect(data.type).toBe('FeatureCollection')
    expect(data.features.map(feature => feature.properties.zone)).toEqual(HARDINESS_BANDS.map(band => band.zone))
    const walk = (coords: unknown) => {
      if (!Array.isArray(coords)) return
      if (typeof coords[0] === 'number') {
        const lon = coords[0] as number
        const lat = coords[1] as number
        expect(lon).toBeGreaterThanOrEqual(-117.5)
        expect(lon).toBeLessThanOrEqual(-101.8)
        expect(lat).toBeGreaterThanOrEqual(36.8)
        expect(lat).toBeLessThanOrEqual(49.2)
        return
      }
      for (const child of coords) walk(child)
    }
    for (const feature of data.features) walk(feature.geometry.coordinates)
  })
})
