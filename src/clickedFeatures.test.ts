/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  clickedFeatureCards,
  fillClickedFeatureCards,
  formatPropertyValue,
  formattedFeatureProperties,
  humanizePropertyKey,
  isJunkPropertyKey,
} from './clickedFeatures'
import type { SpotFeature } from './spotReport'

const hospital: SpotFeature = {
  layerId: 'infra-hospitals',
  title: 'Hospitals',
  sourceLayer: 'hospitals',
  properties: {
    OBJECTID: 441,
    FID: 12,
    Shape_Area: 0,
    NAME: 'Bozeman Health Deaconess Hospital',
    CITY: 'Bozeman',
    STATE: 'MT',
    ADDRESS: null,
  },
}

const airport: SpotFeature = {
  layerId: 'infra-airports',
  title: 'Airports',
  sourceLayer: 'airports',
  properties: {
    OBJECTID: 9,
    ARPT_NAME: 'Bozeman Yellowstone International',
    ARPT_ID: 'BZN',
    CITY: 'Bozeman',
    STATE_CODE: 'MT',
    name: 'Bozeman Yellowstone International',
    ident: 'BZN',
    city: 'Bozeman',
    state: 'MT',
  },
}

const tower: SpotFeature = {
  layerId: 'infra-cell-towers',
  title: 'Cell towers',
  sourceLayer: 'cell-towers',
  properties: {
    OBJECTID: 77,
    Callsign: 'WQXY123',
    Licensee: 'Example Wireless',
    LocCity: 'Grand Junction',
    LocState: 'CO',
    name: 'WQXY123',
    owner: 'Example Wireless',
    city: 'Grand Junction',
    state: 'CO',
  },
}

const rail: SpotFeature = {
  layerId: 'infra-rail',
  title: 'Rail lines',
  sourceLayer: 'rail',
  properties: {
    OBJECTID: 3,
    Shape_Length: 1200.5,
    RROWNER1: 'BNSF',
    STATEAB: 'MT',
    owner: 'BNSF',
    state: 'MT',
  },
}

describe('clicked feature property formatting', () => {
  it('drops GIS junk keys and empty values', () => {
    expect(isJunkPropertyKey('OBJECTID')).toBe(true)
    expect(isJunkPropertyKey('FID')).toBe(true)
    expect(isJunkPropertyKey('Shape_Area')).toBe(true)
    expect(isJunkPropertyKey('Shape_Length')).toBe(true)
    expect(isJunkPropertyKey('NAME')).toBe(false)
    expect(formatPropertyValue(null)).toBe('')
    expect(formatPropertyValue('  ')).toBe('')
    expect(formatPropertyValue('unknown')).toBe('')
    expect(formatPropertyValue('Bozeman')).toBe('Bozeman')
    expect(humanizePropertyKey('STATE_CODE')).toBe('State Code')
  })

  it('formats hospital, airport, cell tower, and rail cards without raw JSON', () => {
    const cards = clickedFeatureCards([hospital, airport, tower, rail])
    expect(cards.map(card => card.layerTitle)).toEqual(['Hospitals', 'Airports', 'Cell towers', 'Rail lines'])
    expect(cards[0].title).toContain('Bozeman Health')
    expect(cards[0].rows.map(row => row.value).join(' ')).toContain('Bozeman')
    expect(cards[0].rows.some(row => /objectid|fid|shape/i.test(row.label))).toBe(false)
    expect(cards[1].title).toContain('Bozeman Yellowstone')
    expect(cards[1].rows.some(row => row.value === 'BZN')).toBe(true)
    expect(cards[2].title).toBe('WQXY123')
    expect(cards[2].rows.some(row => row.value === 'Grand Junction')).toBe(true)
    expect(cards[3].title).toBe('BNSF')
    expect(JSON.stringify(cards)).not.toContain('OBJECTID')
    expect(formattedFeatureProperties('infra-hospitals', hospital.properties).every(row => row.value)).toBe(true)
  })

  it('names the SSURGO map unit, capability class, and NCCPI on the soil card', () => {
    const rows = formattedFeatureProperties('ssurgo-soils', {
      muname: 'Beaverell loam, 0 to 2 percent slopes',
      mukey: '155467',
      capability: '6s',
      nccpi: 0.139,
    })
    expect(rows).toEqual([
      { label: 'Map unit', value: 'Beaverell loam, 0 to 2 percent slopes' },
      { label: 'Map unit key', value: '155467' },
      { label: 'Capability class', value: '6s' },
      { label: 'NCCPI', value: '0.139' },
    ])
  })

  it('paints compact cards into What\'s here', () => {
    const host = document.createElement('div')
    fillClickedFeatureCards(host, [hospital, airport])
    expect(host.querySelector('.clicked-features-heading')?.textContent).toBe('Overlapping features')
    expect(host.querySelectorAll('.clicked-feature')).toHaveLength(2)
    expect(host.textContent).toContain('Hospitals')
    expect(host.textContent).toContain('Bozeman Health Deaconess Hospital')
    expect(host.textContent).not.toContain('OBJECTID')
  })
})

describe('universal What\'s here click wiring', () => {
  it('opens What\'s here for map clicks and keeps pin hit boxes wide', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('clickedSpotFeatures(event.point)')
    expect(app).toContain('void openSpotReport(event.lngLat.lat, event.lngLat.lng, clicked)')
    expect(app).toContain('fillClickedFeatureCards(host, clicked)')
    expect(app).toContain('mapHasClickableFeature(point)')
    expect(app).toContain("map.getCanvas().style.cursor = 'pointer'")
    // County coverage and weather alerts keep their own detail panels (restored after the POU/diversion regression).
  })
})
