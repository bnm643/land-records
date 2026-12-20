import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  CRITICAL_HABITAT_LAYER_ID,
  ID_MIGRATION_LAYER_ID,
  featuresFromWildlifePayload,
  isWildlifeAccessLayer,
  recordFromAttributes,
  recordsFromWildlifePayload,
  wildlifeAccessDetailRows,
  wildlifeAccessInView,
  wildlifePointQueryUrls,
  wildlifeViewQueryUrls,
} from './wildlifeAccess'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  groups: Array<{ id: string; title: string }>
  layers: Array<{
    id: string
    title: string
    group?: string
    defaultOn?: boolean
    sourceUrl?: string
    officialRecord?: string
    sourceLayer?: string
    service?: { dataset?: string; minzoom?: number }
  }>
}

describe('wildlife and field access layers', () => {
  it('registers critical habitat and migration corridors off, inside Hunting and Wildlife', () => {
    expect(registry.groups.map(group => group.id)).not.toContain('sage-grouse')
    expect(registry.groups.find(group => group.id === 'hunting')?.title).toBe('Hunting & Wildlife')
    for (const id of [CRITICAL_HABITAT_LAYER_ID, ID_MIGRATION_LAYER_ID, 'co-migration', 'wy-migration', 'co-swa']) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer, id).toMatchObject({ group: 'hunting', defaultOn: false })
      expect(layer?.sourceUrl, id).toMatch(/^https:\/\//)
      expect(layer?.officialRecord, id).toMatch(/^https:\/\//)
    }
    expect(registry.layers.find(layer => layer.id === CRITICAL_HABITAT_LAYER_ID)?.service).toMatchObject({
      dataset: 'habitat',
      minzoom: 6,
    })
    expect(registry.layers.find(layer => layer.id === ID_MIGRATION_LAYER_ID)?.sourceLayer).toBe('migration')
    expect(isWildlifeAccessLayer('usfws-critical-habitat')).toBe(true)
    expect(isWildlifeAccessLayer('nifc-fires')).toBe(false)
  })

  it('asks the public services for the current view and a click point', () => {
    expect(wildlifeAccessInView('habitat', 6, 2)).toBe(true)
    expect(wildlifeAccessInView('habitat', 5, 2)).toBe(false)
    expect(wildlifeAccessInView('migration', 8, 9)).toBe(false)
    const habitat = wildlifeViewQueryUrls(CRITICAL_HABITAT_LAYER_ID, -114.5, 42.4, -114.2, 42.7, 0.006)
    expect(habitat).toHaveLength(1)
    expect(habitat[0]).toContain('USFWS_Critical_Habitat')
    expect(habitat[0]).toContain('comname')
    const idaho = wildlifePointQueryUrls(ID_MIGRATION_LAYER_ID, -114.45, 42.35)
    expect(idaho[0]).toContain('WVC_Layers/MapServer/18')
    expect(idaho[0]).toContain('Herd')
    expect(wildlifeViewQueryUrls('co-migration', -107, 39.3, -106.5, 39.7, 0.006)).toHaveLength(3)
    expect(wildlifeViewQueryUrls('wy-migration', -110.8, 42.8, -109.5, 43.4, 0.006)).toHaveLength(3)
  })

  it('formats critical habitat and migration inspect rows in plain English', () => {
    expect(recordFromAttributes(CRITICAL_HABITAT_LAYER_ID, {
      comname: 'Bull Trout',
      sciname: 'Salvelinus confluentus',
      listing_status: 'Threatened',
      unitname: 'Boise River',
    })).toMatchObject({
      name: 'Bull Trout',
      species: 'Bull Trout',
      status: 'Threatened',
      unit: 'Boise River',
      program: 'Critical habitat',
    })
    expect(wildlifeAccessDetailRows({
      kind: 'habitat',
      species: 'Bull Trout',
      scientific: 'Salvelinus confluentus',
      status: 'Threatened',
      unit: 'Boise River',
      program: 'Critical habitat',
      agency: 'U.S. Fish and Wildlife Service',
    }).map(row => row.label)).toEqual([
      'Species', 'Scientific name', 'Listing status', 'Habitat unit', 'Program', 'Agency',
    ])
    const idaho = recordsFromWildlifePayload(ID_MIGRATION_LAYER_ID, {
      features: [{ attributes: { Herd: 'South Hills', Stopover: 1, Symbol: 'Stopover' } }],
    })
    expect(idaho[0]).toMatchObject({ herd: 'South Hills', use: 'Stopover', species: 'Mule deer' })
    expect(wildlifeAccessDetailRows(idaho[0] || {}).map(row => `${row.label}:${row.value}`)).toContain('Herd:South Hills')
    expect(recordFromAttributes(ID_MIGRATION_LAYER_ID, {
      Herd: 'South Hills',
      MigrationClass: 'greater than 20%',
      Symbol: 'greater than 20%',
    })).toMatchObject({ use: 'High use, more than 20% of collared animals' })
    const painted = featuresFromWildlifePayload('co-migration-elk', {
      features: [{
        attributes: { ACTIVITYCO: 'EMC' },
        geometry: { rings: [[[-107, 39.4], [-107, 39.5], [-106.9, 39.5], [-106.9, 39.4], [-107, 39.4]]] },
      }],
    })
    expect(painted[0]?.properties).toMatchObject({ species: 'Elk', program: 'Elk migration corridor' })
    const route = featuresFromWildlifePayload('wy-migration-mule-deer', {
      features: [{
        attributes: { SPECIES: 'Mule deer' },
        geometry: { paths: [[[-110.2, 43.1], [-110.1, 43.2]]] },
      }],
    })
    expect(route[0]?.geometry.type).toBe('LineString')
    expect(route[0]?.properties).toMatchObject({ species: 'Mule deer' })
  })
})
