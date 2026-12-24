/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest'
import { capSpotGroups, featuresAt, fillSpotReport, formatSpot, parseSpot, spotCamera, spotGroup, spotHitBox, spotRows, SPOT_LOOKUP_STATUS, SPOT_POINT_PX, SPOT_QUERY_PX, type SpotFeature, type SpotRow } from './spotReport'

const box = {
  type: 'Polygon' as const,
  coordinates: [[[-116.22, 43.6], [-116.18, 43.6], [-116.18, 43.63], [-116.22, 43.63], [-116.22, 43.6]]],
}

describe('spot report', () => {
  it('groups a point into water, parcel, flood, soil, and the nearest stream', () => {
    const features = [
      { properties: { layer: 'id-pou', sourceLayer: 'pou', wr: '34-600', src: 'Alder Creek' }, geometry: box },
      { properties: { layer: 'nfhl-flood', sourceLayer: 'flood', FLD_ZONE: 'AE', ZONE_SUBTY: 'FLOODWAY' }, geometry: box },
      { properties: { layer: 'ssurgo-soils', sourceLayer: 'soils', muname: 'Power silt loam', mukey: '123456' }, geometry: box },
      { properties: { layer: 'nhd-streams', sourceLayer: 'streams', gnis_name: 'Alder Creek', kind: 'stream' }, geometry: { type: 'LineString' as const, coordinates: [[-116.21, 43.6], [-116.19, 43.63]] } },
      { properties: { layer: 'far', sourceLayer: 'streams', gnis_name: 'Other Creek' }, geometry: { type: 'LineString' as const, coordinates: [[-100, 40], [-100.1, 40.1]] } },
    ]
    const at = featuresAt(features, -116.2, 43.615)
    expect(at.map(feature => feature.properties?.gnis_name || feature.properties?.FLD_ZONE || feature.properties?.wr || feature.properties?.muname)).toEqual([
      '34-600', 'AE', 'Power silt loam', 'Alder Creek',
    ])
    const rows = spotRows(at.map(feature => ({
      layerId: String(feature.properties?.layer),
      title: 'Layer',
      sourceLayer: String(feature.properties?.sourceLayer),
      properties: feature.properties || {},
    })))
    expect(rows.map(row => row.heading)).toEqual(['Water', 'Flood zone', 'Soils', 'Nearest stream'])
    expect(rows[0].label).toBe('34-600')
    expect(rows[0].detail).toContain('Source Alder Creek')
    expect(rows[3].label).toBe('Alder Creek')
  })

  it('names the soil map unit with capability class and NCCPI', () => {
    const rows = spotRows([{
      layerId: 'ssurgo-soils',
      title: 'Soils',
      sourceLayer: 'soils',
      properties: {
        muname: 'Beaverell loam, 0 to 2 percent slopes',
        mukey: '155467',
        capability: '6s',
        nccpi: 0.139,
      },
    }])
    expect(rows).toEqual([{
      group: 'soil',
      heading: 'Soils',
      label: 'Beaverell loam, 0 to 2 percent slopes',
      detail: 'Capability 6s · NCCPI 0.139',
    }])
  })

  it('round-trips a shareable spot', () => {
    expect(parseSpot(formatSpot(43.615, -116.202))).toEqual({ lat: 43.615, lng: -116.202 })
    expect(parseSpot('nope')).toBeNull()
  })

  it('sends each painted kind to one group', () => {
    const sample = (layerId: string, sourceLayer: string): SpotFeature => ({
      layerId, title: layerId, sourceLayer, properties: {},
    })
    expect(spotGroup(sample('mt-parcels', 'parcels'))).toBe('parcel')
    expect(spotGroup(sample('co-public-land', 'publicland'))).toBe('public')
    expect(spotGroup(sample('nfhl-flood', 'flood'))).toBe('flood')
    expect(spotGroup(sample('nhd-waterbodies', 'waterbodies'))).toBe('stream')
    expect(spotGroup(sample('plss-grid', 'plss'))).toBe('survey')
    expect(spotGroup(sample('infra-transmission', 'transmission'))).toBe('infra')
    expect(spotGroup(sample('zoning', 'zoning'))).toBe('zoning')
    expect(spotGroup(sample('pa-oil-gas', 'oilgas'))).toBe('oil')
  })

  it('labels an oil well and a spring with the published name', () => {
    const rows = spotRows([
      {
        layerId: 'la-ogwells',
        title: 'Oil and gas wells',
        sourceLayer: 'ogwells',
        properties: { id: '17017309090000', name: 'H RA SUE;PITTMAN', cty: 'CADDO', st: '30' },
      },
      {
        layerId: 'fl-springs',
        title: 'Springs',
        sourceLayer: 'springs',
        properties: { id: 'CROAKER HOLE SPRING', name: 'CROAKER HOLE SPRING', cty: 'Putnam', st: '2' },
      },
    ])
    const well = rows.find(row => row.label === 'H RA SUE;PITTMAN')
    const spring = rows.find(row => row.label === 'CROAKER HOLE SPRING')
    expect(well?.detail).toContain('CADDO')
    expect(well?.detail).toContain('Status 30')
    expect(spring?.detail).toContain('Putnam')
    expect(spring?.detail).toContain('Magnitude 2')
  })

  it('labels a basin or district with the published name', () => {
    const rows = spotRows([{
      layerId: 'tx-basins',
      title: 'River basins',
      sourceLayer: null,
      properties: { b: 12, name: 'Brazos' },
    }])
    expect(rows[0]?.label).toBe('Brazos')
    expect(rows[0]?.detail).toBe('Area 12')
  })

  it('formats infrastructure voltage and a zoning fallback in the inspector', () => {
    const rows = spotRows([
      {
        layerId: 'infra-transmission',
        title: 'Electric transmission lines',
        sourceLayer: 'transmission',
        properties: { name: 'Transmission line', voltage: '138 kV', owner: 'IDAHO POWER CO', status: 'IN SERVICE', href: 'https://atlas.eia.gov/' },
      },
      {
        layerId: 'zoning',
        title: 'Zoning',
        sourceLayer: 'zoning',
        properties: { unpublished: true, portalLabel: 'Mesa County planning maps', href: 'https://www.mesacounty.us/departments-and-services/planning' },
      },
    ])
    expect(rows.map(row => row.heading)).toEqual(['Zoning', 'Infrastructure'])
    expect(rows[0].label).toBe('County zoning feed not yet published here')
    expect(rows[1].detail).toContain('138 kV')
    expect(rows[1].href).toBe('https://atlas.eia.gov/')
  })

  it('includes a nearby canal after the nearest stream', () => {
    const rows = spotRows([
      {
        layerId: 'id-pou',
        title: 'Places of use',
        sourceLayer: 'pou',
        properties: { wr: '34-600' },
      },
      {
        layerId: 'nhd-streams',
        title: 'Streams',
        sourceLayer: 'streams',
        properties: { gnis_name: 'Snake River', kind: 'stream' },
      },
      {
        layerId: 'nhd-canals',
        title: 'Canals and ditches',
        sourceLayer: 'canals',
        properties: { name: 'K Canal', kind: 'canal', type: 'Canal', source: 'U.S. Geological Survey' },
      },
      {
        layerId: 'nhd-canals',
        title: 'Canals and ditches',
        sourceLayer: 'canals',
        properties: { kind: 'pipeline', type: 'Pipeline', source: 'U.S. Geological Survey' },
      },
    ])
    expect(rows.map(row => row.heading)).toEqual(['Water', 'Nearest stream', 'Nearby canal', 'Nearby canal'])
    expect(rows[2]).toMatchObject({ label: 'K Canal', detail: 'Canal · U.S. Geological Survey' })
    expect(rows[3]).toMatchObject({ label: 'Unnamed pipeline', detail: 'Pipeline · U.S. Geological Survey' })
  })

  it('keeps the tax lot and drops the matching parcel row', () => {
    const rows = spotRows([
      {
        layerId: 'id-parcels',
        title: 'Parcels',
        sourceLayer: 'parcels',
        properties: { o: 'Example Owner', pid: 'RP-100', ac: 12 },
      },
      {
        layerId: 'tax-lots',
        title: 'Tax Lots / Assessor',
        sourceLayer: 'taxlots',
        properties: { o: 'Example Owner', pid: 'RP-100', ac: '12', assessed: '$48,000', taxClass: 'Agricultural' },
      },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].detail).toContain('assessed $48,000')
  })

  it('adds the hunt unit and the land manager', () => {
    const rows = spotRows([
      {
        layerId: 'id-gmu',
        title: 'Game management units',
        sourceLayer: 'hunt',
        properties: {
          unit: '50',
          agency: 'Idaho Fish and Game',
          href: 'https://idfg.idaho.gov/node/76920',
        },
      },
      {
        layerId: 'blm-sma',
        title: 'Surface management',
        sourceLayer: 'manager',
        properties: { manager: 'Private', program: 'Surface Management Agency' },
      },
    ])
    expect(rows.map(row => row.heading)).toEqual(['Hunt unit', 'Land manager'])
    expect(rows[0]).toMatchObject({ label: 'Unit 50', detail: 'Idaho Fish and Game', href: 'https://idfg.idaho.gov/node/76920' })
    expect(rows[1]).toMatchObject({ label: 'Private', detail: 'Bureau of Land Management map' })
  })

  it('names sage-grouse habitat and winter range at the point', () => {
    const rows = spotRows([
      {
        layerId: 'id-sage-grouse',
        title: 'Sage-grouse habitat',
        sourceLayer: 'sagegrouse',
        properties: { label: 'Priority habitat', agency: 'Bureau of Land Management' },
      },
      {
        layerId: 'ut-winter-elk',
        title: 'Elk winter range',
        sourceLayer: 'winter',
        properties: { species: 'Elk', value: 'Crucial', agency: 'Utah Division of Wildlife Resources' },
      },
    ])
    expect(rows).toEqual([
      {
        group: 'sage',
        heading: 'Sage-grouse habitat',
        label: 'Priority habitat',
        detail: 'Bureau of Land Management',
      },
      {
        group: 'winter',
        heading: 'Winter range',
        label: 'Elk',
        detail: 'Crucial · Utah Division of Wildlife Resources',
      },
    ])
  })

  it('includes the section line in the spot report', () => {
    const rows = spotRows([{
      layerId: 'plss-grid',
      title: 'PLSS sections',
      sourceLayer: 'plss',
      properties: { plss: 'T3N R37E Sec 14, Boise Meridian' },
    }])
    expect(rows).toEqual([{
      group: 'survey',
      heading: 'Public land survey',
      label: 'T3N R37E Sec 14, Boise Meridian',
      detail: 'Bureau of Land Management survey',
    }])
  })

  it('queries a small box at the click and a wider box for points', () => {
    expect(spotHitBox(100, 80, false)).toEqual([
      [100 - SPOT_QUERY_PX, 80 - SPOT_QUERY_PX],
      [100 + SPOT_QUERY_PX, 80 + SPOT_QUERY_PX],
    ])
    expect(SPOT_QUERY_PX).toBe(4)
    expect(spotHitBox(100, 80, true)).toEqual([
      [100 - SPOT_POINT_PX, 80 - SPOT_POINT_PX],
      [100 + SPOT_POINT_PX, 80 + SPOT_POINT_PX],
    ])
    expect(SPOT_POINT_PX).toBe(12)
  })

  it('keeps one heading per section when two parcels share the same overlays', () => {
    const rows = spotRows([
      { layerId: 'mt-parcels', title: 'Parcels', sourceLayer: 'parcels', properties: { pid: '100', o: 'North parcel' } },
      { layerId: 'mt-hunt', title: 'Hunting districts', sourceLayer: 'hunt', properties: { unit: '309', agency: 'Montana Fish, Wildlife & Parks' } },
      { layerId: 'blm-sma', title: 'Land managers', sourceLayer: 'manager', properties: { manager: 'Private', agency: 'Bureau of Land Management map' } },
      { layerId: 'plss-grid', title: 'Township and section', sourceLayer: 'plss', properties: { plss: 'T2S R5E Sec 12' } },
      { layerId: 'nfhl-flood', title: 'Flood zones', sourceLayer: 'flood', properties: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD' } },
      { layerId: 'ssurgo-soils', title: 'Soils', sourceLayer: 'soils', properties: { muname: 'Urban land', mukey: '155784' } },
      { layerId: 'mt-parcels', title: 'Parcels', sourceLayer: 'parcels', properties: { pid: '200', o: 'South parcel' } },
      { layerId: 'mt-hunt', title: 'Hunting districts', sourceLayer: 'hunt', properties: { unit: '309', agency: 'Montana Fish, Wildlife & Parks' } },
      { layerId: 'blm-sma', title: 'Land managers', sourceLayer: 'manager', properties: { manager: 'Private', agency: 'Bureau of Land Management map' } },
      { layerId: 'plss-grid', title: 'Township and section', sourceLayer: 'plss', properties: { plss: 'T2S R5E Sec 12' } },
      { layerId: 'nfhl-flood', title: 'Flood zones', sourceLayer: 'flood', properties: { zone: 'X', subtype: 'AREA OF MINIMAL FLOOD HAZARD' } },
      { layerId: 'ssurgo-soils', title: 'Soils', sourceLayer: 'soils', properties: { muname: 'Urban land', mukey: '155784' } },
    ])
    expect(capSpotGroups(rows).map(slice => slice.heading)).toEqual([
      'Parcel', 'Hunt unit', 'Land manager', 'Public land survey', 'Flood zone', 'Soils',
    ])
    expect(rows.filter(row => row.heading === 'Parcel')).toHaveLength(2)
    expect(rows.filter(row => row.heading === 'Hunt unit')).toHaveLength(1)
  })

  it('collapses repeated copies of the same water right', () => {
    const right = (wr: string): SpotFeature => ({
      layerId: 'id-pou',
      title: 'Places of use',
      sourceLayer: 'pou',
      properties: { wr, src: 'SNAKE RIVER' },
    })
    const rows = spotRows([right('1-10093'), right('1-10093'), right('1-10156')])
    expect(rows.map(row => row.label)).toEqual(['1-10093', '1-10156'])
  })

  it('keeps the first 25 rows in a group and names the rest', () => {
    const rows: SpotRow[] = Array.from({ length: 26 }, (_, index) => ({
      group: 'water',
      heading: 'Water',
      label: `right-${String(index).padStart(2, '0')}`,
      detail: '',
    }))
    const [slice] = capSpotGroups(rows)
    expect(slice.visible).toHaveLength(25)
    expect(slice.extra).toHaveLength(1)
    expect(slice.total).toBe(26)
  })

  it('centers a share link on the spot before the query', () => {
    expect(spotCamera('43.83790,-113.36111', 12)).toEqual({
      lng: -113.36111,
      lat: 43.8379,
      zoom: 12,
    })
    expect(spotCamera(undefined, 12)).toBeNull()
  })
})

describe('spot report status', () => {
  it('clears the lookup line and offers the rest of a long group', () => {
    const host = document.createElement('div')
    const status = document.createElement('p')
    status.textContent = SPOT_LOOKUP_STATUS
    host.append(status)
    const rows: SpotRow[] = Array.from({ length: 26 }, (_, index) => ({
      group: 'water',
      heading: 'Water',
      label: `right-${String(index).padStart(2, '0')}`,
      detail: '',
    }))
    fillSpotReport(host, status, rows)
    expect(host.textContent).not.toContain(SPOT_LOOKUP_STATUS)
    expect(status.hidden).toBe(true)
    expect(status.textContent).toBe('')
    const shown = [...host.querySelectorAll('p strong')].filter(node => !node.closest('details'))
    expect(shown).toHaveLength(25)
    expect(host.querySelector('details')?.querySelectorAll('strong')).toHaveLength(1)
    expect(host.querySelector('summary')?.textContent).toBe('Show all 26')
  })

  it('paints each section once when the same lookup is filled twice', () => {
    const host = document.createElement('div')
    const status = document.createElement('p')
    status.textContent = SPOT_LOOKUP_STATUS
    host.append(status)
    const rows = spotRows([
      { layerId: 'mt-parcels', title: 'Parcels', sourceLayer: 'parcels', properties: { pid: '100', o: 'North parcel' } },
      { layerId: 'mt-hunt', title: 'Hunting districts', sourceLayer: 'hunt', properties: { unit: '12' } },
      { layerId: 'blm-sma', title: 'Land managers', sourceLayer: 'manager', properties: { manager: 'Private' } },
      { layerId: 'plss-grid', title: 'Township and section', sourceLayer: 'plss', properties: { plss: 'T1N R1E Sec 1' } },
      { layerId: 'nfhl-flood', title: 'Flood zones', sourceLayer: 'flood', properties: { zone: 'X' } },
      { layerId: 'ssurgo-soils', title: 'Soils', sourceLayer: 'soils', properties: { muname: 'Loam' } },
    ])
    fillSpotReport(host, status, rows)
    fillSpotReport(host, status, rows)
    const headings = [...host.querySelectorAll('h3.spot-group')].map(node => node.textContent)
    expect(headings).toEqual(['Parcel', 'Hunt unit', 'Land manager', 'Public land survey', 'Flood zone', 'Soils'])
  })
})
