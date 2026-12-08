import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseShare } from './share'
import {
  accessDetailRows,
  featuresFromEsri,
  firstHttpsUrl,
  geometryFromRings,
  managerLabel,
  outlineOffsetDegrees,
  pointQueryUrl,
  polygonsInView,
  recordFromPayload,
  safeHttpsUrl,
  viewQueryUrl,
} from './huntAccess'

describe('hunting units and public access', () => {
  it('reads a unit page out of a published anchor and rejects other schemes', () => {
    expect(firstHttpsUrl('<a href="https://idfg.idaho.gov/node/76920" target="_top">Unit 50</a>')).toBe('https://idfg.idaho.gov/node/76920')
    expect(safeHttpsUrl('javascript:alert(1)')).toBe('')
    expect(safeHttpsUrl('http://example.com/unit')).toBe('')
  })

  it('names Idaho unit 50 and keeps the service link', () => {
    const record = recordFromPayload('id-gmu', {
      features: [{
        attributes: {
          NAME: '50',
          Elk_Zone: 'Pioneer',
          regular_deer_url: '<a href="https://idfg.idaho.gov/node/76920" target="_top">Unit 50</a>',
        },
      }],
    })
    expect(record).toMatchObject({
      unit: '50',
      label: '50',
      note: 'Pioneer',
      noteLabel: 'Elk zone',
      href: 'https://idfg.idaho.gov/node/76920',
      agency: 'Idaho Fish and Game',
    })
    expect(accessDetailRows(record || {})).toEqual([
      { label: 'Unit', value: '50' },
      { label: 'Program', value: 'Game management unit' },
      { label: 'Elk zone', value: 'Pioneer' },
    ])
  })

  it('asks each state service for the current view and not for contact names', () => {
    expect(polygonsInView('hunt', 9, 2)).toBe(true)
    expect(polygonsInView('hunt', 4, 2)).toBe(false)
    expect(polygonsInView('access', 9, 2)).toBe(true)
    expect(polygonsInView('access', 9, 6)).toBe(false)
    expect(outlineOffsetDegrees(11)).toBeLessThan(outlineOffsetDegrees(8))
    const url = viewQueryUrl('id-gmu', -114.2, 43.2, -112.8, 44, 0.006) || ''
    expect(url).toContain('Hunting/MapServer/3/query')
    expect(url).toContain('NAME')
    expect(url).not.toContain('ContactName')
    expect(url).not.toContain('created_user')
    const access = new URL(pointQueryUrl('id-access', -113.5, 43.6) || 'https://example.invalid/')
    expect(access.searchParams.get('where')).toBe("ACTIVE='Y'")
    expect(access.searchParams.get('outFields')).not.toContain('ContactName')
    const trust = new URL(pointQueryUrl('co-trust', -106, 39.5) || 'https://example.invalid/')
    expect(trust.searchParams.get('where')).toBe("PropType='STL'")
    expect(viewQueryUrl('blm-sma', -114, 43, -113, 44, 0.01)).toBeNull()
  })

  it('builds a polygon from a clockwise exterior and a hole', () => {
    const geometry = geometryFromRings([
      [[0, 0], [0, 2], [2, 2], [2, 0], [0, 0]],
      [[0.5, 0.5], [1.5, 0.5], [1.5, 1.5], [0.5, 1.5], [0.5, 0.5]],
    ])
    expect(geometry?.type).toBe('Polygon')
    if (geometry?.type === 'Polygon') expect(geometry.coordinates).toHaveLength(2)
  })

  it('labels the surface manager and skips an empty answer', () => {
    expect(managerLabel('PVT')).toBe('Private')
    expect(managerLabel('USFS')).toBe('U.S. Forest Service')
    expect(managerLabel('ST')).toBe('State')
    expect(managerLabel('BLM')).toBe('BLM')
    const record = recordFromPayload('blm-sma', {
      features: [{ attributes: { ADMIN_AGENCY_CODE: 'PVT', ADMIN_UNIT_NAME: null } }],
    })
    expect(record).toMatchObject({ manager: 'Private', program: 'Surface Management Agency' })
    expect(recordFromPayload('blm-sma', { features: [] })).toBeNull()
  })

  it('keeps Colorado, Montana, and Utah unit fields and the access rules link', () => {
    expect(recordFromPayload('co-gmu', { features: [{ attributes: { GMUID: 44, COUNTY: 'EAGLE' } }] }))
      .toMatchObject({ unit: '44', name: 'Eagle' })
    expect(recordFromPayload('mt-hunt', {
      features: [{
        attributes: {
          DISTRICT: '388',
          DEERWEBPAGE: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=DEER&district=388',
          ELKWEBPAGE: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=EL&district=388',
          REGYEAR: '2026',
        },
      }],
    })).toMatchObject({
      unit: '388',
      href: 'https://myfwp.mt.gov/fwpPub/speciesHuntingGuide?regsSpeciesCd=DEER&district=388',
      note: '2026 season',
    })
    expect(recordFromPayload('ut-gmu', {
      features: [{ attributes: { Unit_ID: '16B', Boundary_Name: 'Manti' } }],
    })).toMatchObject({ unit: '16B', name: 'Manti', label: '16B' })
    expect(recordFromPayload('co-trust', {
      features: [{ attributes: { PropName: 'Adelaide STL', Acres: 621.2, CPW_URL: 'https://cpw.state.co.us/state-trust-lands/adelaide' } }],
    })).toMatchObject({
      name: 'Adelaide STL',
      acres: '621',
      href: 'https://cpw.state.co.us/state-trust-lands/adelaide',
    })
    expect(recordFromPayload('id-access', { features: [{ attributes: { NAME: 'Closed tract', ACTIVE: 'N' } }] })).toBeNull()
    expect(recordFromPayload('mt-block', {
      features: [{
        attributes: {
          BMANUM: 12,
          BMANAME: 'North Fork',
          PTYPE: 1,
          PDFMAP: 'https://fwp.mt.gov/binaries/content/assets/fwp/example.pdf',
        },
      }],
    })).toMatchObject({
      name: 'North Fork',
      note: 'Hunter requests permission',
      href: 'https://fwp.mt.gov/binaries/content/assets/fwp/example.pdf',
    })
  })

  it('turns a view response into labeled polygons', () => {
    const collection = featuresFromEsri('id-gmu', {
      features: [{
        attributes: { NAME: '050', Elk_Zone: 'Pioneer' },
        geometry: { rings: [[[-114, 43], [-114, 44], [-113, 44], [-113, 43], [-114, 43]]] },
      }, {
        attributes: { NAME: '' },
        geometry: { rings: [[[-114, 43], [-114, 44], [-113, 44], [-113, 43], [-114, 43]]] },
      }],
    })
    expect(collection.features).toHaveLength(1)
    expect(collection.features[0].properties).toMatchObject({ unit: '50', label: '50' })
    expect(collection.features[0].geometry.type).toBe('Polygon')
  })

  it('keeps published Nevada unit labels and Wyoming area names', () => {
    expect(recordFromPayload('nv-hunt', {
      features: [{ attributes: { display_name: '051', is_open: 'false', is_active: 'true' } }],
    })).toMatchObject({ unit: '051', label: '051', note: 'Closed' })
    const walk = recordFromPayload('wy-walkin', {
      features: [{ attributes: { WIH_Name: 'Example Walk-in', WIA_NO: '12', Species: 'Elk', AccessDates: 'Sep 1 – Oct 31', Acres: 400, COORD: 'Pokallus' } }],
    })
    expect(walk).toMatchObject({ name: 'Example Walk-in', label: 'Example Walk-in', unit: '12' })
    expect(JSON.stringify(walk)).not.toContain('Pokallus')
  })

  it('registers the hunting group off by default, with a source for each layer', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      groups: Array<{ id: string; title: string; open?: boolean }>
      layers: Array<{ id: string; group?: string; defaultOn?: boolean; sourceUrl?: string; license?: string; attribution?: string }>
    }
    expect(registry.groups.find(group => group.id === 'hunting')).toMatchObject({
      title: 'Hunting & access',
      open: false,
    })
    const ids = [
      'id-gmu', 'co-gmu', 'mt-hunt', 'ut-gmu', 'or-wmu', 'nv-hunt', 'wy-elk',
      'blm-sma', 'id-access', 'co-trust', 'mt-block', 'or-access', 'wy-walkin', 'wy-hma',
    ]
    for (const id of ids) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'hunting', defaultOn: false })
      expect(layer?.sourceUrl, id).toMatch(/^https:\/\//)
      expect(layer?.license, id).toBeTruthy()
      expect(layer?.attribution, id).toBeTruthy()
    }
  })

  it('leaves every hunting and access layer off on a fresh load with no hash', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
      layers: Array<{ id: string; group?: string; defaultOn?: boolean }>
    }
    const hunting = registry.layers.filter(layer => layer.group === 'hunting')
    expect(hunting.map(layer => layer.id).sort()).toEqual([
      'blm-sma', 'co-gmu', 'co-trust', 'id-access', 'id-gmu', 'mt-block', 'mt-hunt',
      'nv-hunt', 'or-access', 'or-wmu', 'ut-gmu', 'wy-elk', 'wy-hma', 'wy-walkin',
    ])
    const share = parseShare('')
    expect(share.layers).toBeUndefined()
    expect(parseShare('#').layers).toBeUndefined()
    for (const layer of hunting) {
      const on = share.layers ? share.layers.includes(layer.id) : layer.defaultOn === true
      expect(on, layer.id).toBe(false)
    }
  })
})
