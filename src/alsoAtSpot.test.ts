/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest'
import {
  alsoGroup,
  easementPointUrl,
  fireFeaturesAt,
  firePointUrl,
  grazingFeaturesAt,
  grazingPointUrl,
  hiddenAlsoHits,
  markAlsoShown,
  padusFeaturesAt,
  padusPointUrl,
  parcelPointUrl,
  pouPointUrl,
} from './alsoAtSpot'
import { fillAlsoAtSpot } from './whatsHerePanel'
import type { SpotFeature } from './spotReport'

const parcel: SpotFeature = {
  layerId: 'mt-parcels',
  title: 'Parcels',
  sourceLayer: 'parcels',
  properties: { o: 'Example Ranch LLC', pid: '06-1234', ac: '40' },
}

const forest: SpotFeature = {
  layerId: 'mt-public-land',
  title: 'Public land',
  sourceLayer: 'publicland',
  properties: { unit: 'Gallatin National Forest', mname: 'Forest Service', mgr: 'USFS' },
}

const stream: SpotFeature = {
  layerId: 'nhd-streams',
  title: 'Streams',
  sourceLayer: 'streams',
  properties: { gnis_name: 'East Gallatin River', kind: 'stream' },
}

const right: SpotFeature = {
  layerId: 'mt-pou',
  title: 'Places of use',
  sourceLayer: 'pou',
  properties: { wr: '41B 30012345', src: 'East Gallatin River' },
}

const fire: SpotFeature = {
  layerId: 'nifc-fires',
  title: 'Wildfire burn scars',
  sourceLayer: 'fires',
  properties: { name: 'Bear Creek', year: 2021 },
}

const flood: SpotFeature = {
  layerId: 'nfhl-flood',
  title: 'Flood zones',
  sourceLayer: 'flood',
  properties: { zone: 'AE', subtype: 'FLOODWAY' },
}

const habitat: SpotFeature = {
  layerId: 'mt-sage-grouse',
  title: 'Sage-grouse habitat',
  sourceLayer: 'sagegrouse',
  properties: { label: 'Priority habitat', cls: 'phma' },
}

const graze: SpotFeature = {
  layerId: 'mt-grazing',
  title: 'Grazing allotments',
  sourceLayer: 'grazing',
  properties: { name: 'Bear Canyon', num: '01234' },
}

const easement: SpotFeature = {
  layerId: 'mt-easements',
  title: 'Conservation easements',
  sourceLayer: 'easements',
  properties: { name: 'Gallatin Valley Land Trust', holder: 'GVLT' },
}

const hunt: SpotFeature = {
  layerId: 'mt-hunt',
  title: 'Hunting districts',
  sourceLayer: 'hunt',
  properties: { unit: '301' },
}

describe('also at this spot hidden layers', () => {
  it('groups hidden parcel, manager, water, fire, habitat, and conservation hits', () => {
    expect(alsoGroup(parcel)).toBe('parcel')
    expect(alsoGroup(forest)).toBe('manager')
    expect(alsoGroup(stream)).toBe('water')
    expect(alsoGroup(right)).toBe('water')
    expect(alsoGroup(fire)).toBe('fire')
    expect(alsoGroup(flood)).toBe('fire')
    expect(alsoGroup(habitat)).toBe('habitat')
    expect(alsoGroup(graze)).toBe('conservation')
    const hits = hiddenAlsoHits(
      [parcel, forest, stream, right, fire, flood, habitat, graze, easement, hunt],
      new Set(['mt-pou']),
    )
    expect(hits.map(hit => hit.layerId)).toEqual([
      'mt-parcels',
      'mt-public-land',
      'nhd-streams',
      'nifc-fires',
      'nfhl-flood',
      'mt-sage-grouse',
      'mt-grazing',
      'mt-easements',
      'mt-hunt',
    ])
    expect(hits.find(hit => hit.layerId === 'mt-parcels')?.label).toContain('Example Ranch')
    expect(hits.find(hit => hit.layerId === 'mt-parcels')?.detail).toContain('40 acres')
    expect(hits.every(hit => hit.shown === false)).toBe(true)
    expect(hits.some(hit => hit.layerId === 'mt-pou')).toBe(false)
  })

  it('builds lightweight point-query urls and parses hidden payloads', () => {
    expect(parcelPointUrl('MT', -111.04, 45.68)).toContain('msdi_cadastral_map_v1')
    expect(padusPointUrl(-111.04, 45.68)).toContain('Fee_Managers_PADUS')
    expect(grazingPointUrl(-111.04, 45.68)).toContain('Grazing_Allotment')
    expect(easementPointUrl(-111.04, 45.68)).toContain('NCED_CompleteDB')
    expect(firePointUrl(-111.04, 45.68)).toContain('InterAgencyFirePerimeterHistory')
    expect(pouPointUrl('https://gis.dnrc.mt.gov/arcgis/rest/services/WRD/WRQS/MapServer/2', -111.04, 45.68)).toContain('/query?')
    const padus = padusFeaturesAt('MT', { features: [{ attributes: { Mang_Name: 'USFS', Mang_Type: 'FED', Unit_Nm: 'Gallatin National Forest' } }] })
    expect(padus[0].properties.mgr).toBe('USFS')
    expect(grazingFeaturesAt('MT', { features: [{ attributes: { ALLOT_NAME: 'Bear Canyon', ALLOT_NO: '12' } }] })[0].properties.name).toBe('Bear Canyon')
    expect(fireFeaturesAt({ features: [{ attributes: { INCIDENT: 'Bear Creek', FIRE_YEAR_INT: 2021 } }] })[0].layerId).toBe('nifc-fires')
  })

  it('wires Show layer buttons and flips them to Shown', () => {
    const host = document.createElement('div')
    const on = new Set<string>()
    fillAlsoAtSpot(host, hiddenAlsoHits([parcel, habitat], new Set()), {
      isOn: layerId => on.has(layerId),
      show: layerId => { on.add(layerId) },
    })
    expect(host.querySelector('.also-at-spot-heading')?.textContent).toBe('Also at this spot (hidden layers)')
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('.also-at-spot-show')]
    expect(buttons.map(button => button.textContent)).toEqual(['Show layer', 'Show layer'])
    buttons[0].click()
    expect(on.has(buttons[0].dataset.layer || '')).toBe(true)
    expect(buttons[0].textContent).toBe('Shown')
    expect(buttons[0].disabled).toBe(true)
    expect(markAlsoShown(hiddenAlsoHits([parcel], new Set()), new Set(['mt-parcels']))[0].shown).toBe(true)
  })
})
