import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  MISSING_STAGE,
  arrowsAlongLine,
  assembleWaterTrace,
  bearingDegrees,
  canalFlowArrows,
  canalsFromFeatures,
  diversionToPouArrows,
  matchConveyanceCanals,
  orientCanalLine,
  traceBounds,
  traceMapCollection,
  type TraceCanal,
} from './waterTrace'

const GALLATIN_POD = { lon: -111.062, lat: 45.662 }
const GALLATIN_POU = { lon: -111.041, lat: 45.651 }
const EAST_GALLATIN: TraceCanal = {
  name: 'Farmers Canal',
  kind: 'canal',
  coordinates: [
    [-111.062, 45.662],
    [-111.055, 45.658],
    [-111.048, 45.654],
    [-111.041, 45.651],
  ],
}

describe('assembleWaterTrace', () => {
  it('builds the four-stage Source → Diversion → Conveyance → Place of use chain from published fields', () => {
    const chain = assembleWaterTrace({
      kind: 'pou',
      props: {
        wr: '41H 30002065',
        wrs: '41H 30002065',
        src: 'East Gallatin River',
        tributary: 'Gallatin River',
        basin: 'Gallatin',
        o: 'FARMERS CANAL COMPANY',
        cfs: 2.5,
        af: 180,
        pd: '1889-06-01',
        ac: 42.5,
        canal: 'Farmers Canal',
      },
      diversions: [{
        wr: '41H 30002065',
        lon: GALLATIN_POD.lon,
        lat: GALLATIN_POD.lat,
        o: 'FARMERS CANAL COMPANY',
        src: 'East Gallatin River',
        cfs: 2.5,
        af: 180,
        pd: '1889-06-01',
      }],
      places: [{ wr: '41H 30002065', lon: GALLATIN_POU.lon, lat: GALLATIN_POU.lat, acres: 42.5 }],
      canals: [EAST_GALLATIN],
      click: GALLATIN_POU,
    })
    expect(chain.stages.map(stage => stage.label)).toEqual(['Source', 'Diversion', 'Conveyance', 'Place of use'])
    expect(chain.stages.every(stage => stage.present)).toBe(true)
    expect(chain.sourceName).toBe('East Gallatin River')
    expect(chain.stages[0].lines).toEqual(['East Gallatin River', 'Tributary Gallatin River', 'Basin Gallatin'])
    expect(chain.stages[1].lines.join(' ')).toContain('Water right 41H 30002065')
    expect(chain.stages[1].lines.join(' ')).toContain('2.5 CFS')
    expect(chain.stages[1].lines.join(' ')).toContain('180 AFY')
    expect(chain.stages[1].lines.join(' ')).toContain('Priority 1889-06-01')
    expect(chain.stages[1].lines.join(' ')).toContain('FARMERS CANAL COMPANY')
    expect(chain.stages[2].lines).toContain('Farmers Canal')
    expect(chain.stages[3].lines.join(' ')).toContain('42.5 acres')
    const many = assembleWaterTrace({
      kind: 'pod',
      props: { wr: '41H 138764 01', src: 'Nash Spring Creek' },
      places: [
        { wr: '41H 138764 01', lon: -111.04, lat: 45.65 },
        { wr: '41H 138764 01', lon: -111.03, lat: 45.64 },
      ],
    })
    expect(many.stages[3].lines).toEqual(['Water right 41H 138764 01 · 2 places'])
    expect(chain.matchedCanals).toHaveLength(1)
  })

  it('states missing stages plainly and invents no names, rates, or acres', () => {
    const chain = assembleWaterTrace({
      kind: 'pou',
      props: { wr: '41H 1', gid: 'place-1' },
      diversions: [],
      places: [],
      canals: [],
    })
    expect(chain.stages.map(stage => stage.present)).toEqual([false, false, false, true])
    expect(chain.stages[0].lines).toEqual([MISSING_STAGE])
    expect(chain.stages[1].lines).toEqual([MISSING_STAGE])
    expect(chain.stages[2].lines).toEqual([MISSING_STAGE])
    expect(chain.stages[3].lines).toEqual(['Water right 41H 1'])
    expect(chain.sourceName).toBeNull()
    expect(chain.conveyanceNames).toEqual([])
    expect(JSON.stringify(chain)).not.toMatch(/Gallatin|Farmers Canal|CFS|acres/)
  })

  it('does not treat a canal data-source agency as the water source', () => {
    const chain = assembleWaterTrace({
      kind: 'canal',
      props: {
        name: 'Grand Valley Canal',
        type: 'Canal',
        source: 'U.S. Geological Survey',
      },
      canals: [{
        name: 'Grand Valley Canal',
        coordinates: [[-108.55, 39.07], [-108.52, 39.06]],
      }],
    })
    expect(chain.sourceName).toBeNull()
    expect(chain.stages[0].lines).toEqual([MISSING_STAGE])
    expect(chain.stages[2].present).toBe(true)
    expect(chain.stages[2].lines).toContain('Grand Valley Canal')
    expect(chain.stages[1].lines).toEqual([MISSING_STAGE])
    expect(chain.stages[3].lines).toEqual([MISSING_STAGE])
  })

  it('reads a diversion click from published POD fields', () => {
    const chain = assembleWaterTrace({
      kind: 'pod',
      props: {
        wr: '7200501',
        src: 'Colorado River',
        cfs: 12,
        pd: '1912-04-15',
        o: 'GRAND VALLEY CANAL',
        lon: -108.55,
        lat: 39.07,
      },
      places: [{ wr: '7200501', lon: -108.53, lat: 39.06, acres: 80 }],
    })
    expect(chain.stages[0].lines[0]).toBe('Colorado River')
    expect(chain.diversions).toHaveLength(1)
    expect(chain.stages[1].lines.join(' ')).toContain('12 CFS')
    expect(chain.stages[2].lines).toContain('GRAND VALLEY CANAL')
    expect(chain.stages[3].lines.join(' ')).toContain('80 acres')
  })
})

describe('canal matching and directional arrows', () => {
  it('matches a loaded canal by published name or by intersecting diversion and place', () => {
    const named = matchConveyanceCanals([EAST_GALLATIN], ['Farmers Canal'], [], [])
    expect(named).toHaveLength(1)
    const geometric = matchConveyanceCanals(
      [EAST_GALLATIN],
      [],
      [{ wr: '41H 1', ...GALLATIN_POD }],
      [{ wr: '41H 1', ...GALLATIN_POU }],
    )
    expect(geometric).toHaveLength(1)
    const far: TraceCanal = {
      name: 'Other Ditch',
      coordinates: [[-108.6, 39.1], [-108.59, 39.11]],
    }
    expect(matchConveyanceCanals([far], ['Farmers Canal'], [{ wr: '41H 1', ...GALLATIN_POD }], [{ ...GALLATIN_POU }])).toEqual([])
  })

  it('does not attach a nearby ditch to a groundwater well unless the record names that ditch', () => {
    const chain = assembleWaterTrace({
      kind: 'pod',
      props: {
        wr: '41H 30010501',
        src: 'GROUNDWATER',
        dv: 'WELL',
        lon: GALLATIN_POD.lon,
        lat: GALLATIN_POD.lat,
      },
      places: [{ wr: '41H 30010501', ...GALLATIN_POU }],
      canals: [EAST_GALLATIN],
    })
    expect(chain.matchedCanals).toEqual([])
    expect(chain.stages[2].lines).toEqual([MISSING_STAGE])
  })

  it('computes bearings from Diversion toward Place of use', () => {
    expect(bearingDegrees({ lon: -111.06, lat: 45.65 }, { lon: -111.04, lat: 45.65 })).toBeGreaterThan(80)
    expect(bearingDegrees({ lon: -111.06, lat: 45.65 }, { lon: -111.04, lat: 45.65 })).toBeLessThan(100)
    expect(bearingDegrees({ lon: -111.05, lat: 45.64 }, { lon: -111.05, lat: 45.66 })).toBeLessThan(10)
    const arrows = diversionToPouArrows(
      [{ wr: '41H 1', ...GALLATIN_POD }],
      [{ wr: '41H 1', ...GALLATIN_POU }],
    )
    expect(arrows.length).toBeGreaterThan(0)
    expect(arrows[0].bearing).toBeGreaterThan(90)
    expect(arrows[0].bearing).toBeLessThan(180)
  })

  it('orients canal flow from the diversion toward the place of use and samples arrows along it', () => {
    const reversed = [...EAST_GALLATIN.coordinates].reverse() as Array<[number, number]>
    const oriented = orientCanalLine(reversed, GALLATIN_POD, GALLATIN_POU)
    expect(oriented[0]).toEqual(EAST_GALLATIN.coordinates[0])
    expect(oriented.at(-1)).toEqual(EAST_GALLATIN.coordinates.at(-1))
    const arrows = canalFlowArrows({ ...EAST_GALLATIN, coordinates: reversed }, GALLATIN_POD, GALLATIN_POU)
    expect(arrows.length).toBeGreaterThan(0)
    expect(arrows[0].lon).toBeGreaterThan(GALLATIN_POD.lon - 0.001)
    const along = arrowsAlongLine(EAST_GALLATIN.coordinates)
    expect(along.every(arrow => Number.isFinite(arrow.bearing))).toBe(true)
  })

  it('reads canal GeoJSON lines without inventing names', () => {
    const canals = canalsFromFeatures([
      {
        properties: { name: 'Farmers Canal', kind: 'canal' },
        geometry: { type: 'MultiLineString', coordinates: [EAST_GALLATIN.coordinates] },
      },
      {
        properties: { gnis_name: '' },
        geometry: { type: 'LineString', coordinates: [[-111.1, 45.6], [-111.09, 45.61]] },
      },
    ])
    expect(canals).toHaveLength(2)
    expect(canals[0].name).toBe('Farmers Canal')
    expect(canals[1].name).toBe('')
  })
})

describe('trace bounds and map collection', () => {
  it('frames Source/Diversion, Conveyance, and Place of use for Zoom to full water path', () => {
    const chain = assembleWaterTrace({
      kind: 'pou',
      props: { wr: '41H 1', src: 'East Gallatin River', canal: 'Farmers Canal' },
      diversions: [{ wr: '41H 1', ...GALLATIN_POD }],
      places: [{ wr: '41H 1', ...GALLATIN_POU }],
      canals: [EAST_GALLATIN],
    })
    const bounds = traceBounds(chain)
    expect(bounds).not.toBeNull()
    expect(bounds!.west).toBeLessThan(GALLATIN_POD.lon)
    expect(bounds!.east).toBeGreaterThan(GALLATIN_POU.lon)
    expect(bounds!.south).toBeLessThan(GALLATIN_POU.lat)
    expect(bounds!.north).toBeGreaterThan(GALLATIN_POD.lat)
    expect(traceBounds(assembleWaterTrace({ kind: 'pou', props: {} }))).toBeNull()
  })

  it('emits canal highlight lines and directional arrow points', () => {
    const chain = assembleWaterTrace({
      kind: 'pod',
      props: { wr: '41H 1', src: 'East Gallatin River', lon: GALLATIN_POD.lon, lat: GALLATIN_POD.lat, canal: 'Farmers Canal' },
      places: [{ wr: '41H 1', ...GALLATIN_POU }],
      canals: [EAST_GALLATIN],
    })
    const data = traceMapCollection(chain)
    expect(data.features.some(feature => feature.properties.kind === 'canal')).toBe(true)
    expect(data.features.some(feature => feature.properties.kind === 'arrow')).toBe(true)
    expect(data.features.some(feature => feature.properties.kind === 'path')).toBe(true)
    expect(traceMapCollection(chain, { show: false }).features).toEqual([])
  })
})

describe('water path wiring', () => {
  it('keeps POU diversion connector lines and adds the public-records water path card', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain("id: 'link-lines'")
    expect(app).toContain("id: 'link-points'")
    expect(app).toContain("if (hit.layer.id === 'link-points') {")
    expect(app).toContain('Water path (public records)')
    expect(app).toContain('Zoom to full water path')
    expect(app).toContain('Trace water path')
    expect(readFileSync('src/clickRoute.ts', 'utf8')).toContain("return id === 'link-points'")
  })
})
