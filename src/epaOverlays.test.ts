import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  BROWNFIELDS_LAYER_ID,
  BROWNFIELDS_MIN_ZOOM,
  BROWNFIELDS_SOURCE,
  ECHO_LAYER_ID,
  ECHO_MIN_ZOOM,
  ECHO_SOURCE,
  EPA_PROXY,
  SUPERFUND_LAYER_ID,
  SUPERFUND_MIN_ZOOM,
  SUPERFUND_SOURCE,
  epaDetailRows,
  epaFeatures,
  epaQueryUrls,
  epaSpotLabel,
  isEpaOverlayDataset,
} from './epaOverlays'
import { isPointLayer } from './map/hitPriority'
import { layerMatchesPreset } from './viewPresets'
import { spotRows } from './spotReport'

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as {
  layers: Array<{
    id: string
    title?: string
    group?: string
    defaultOn?: boolean
    sourceUrl?: string
    legend?: Array<{ label: string; color: string }>
    service?: { dataset?: string; mode?: string; minzoom?: number }
    styles?: Array<{ paint?: { 'circle-color'?: unknown } }>
  }>
}

const box = { west: -105.05, south: 39.70, east: -104.90, north: 39.80 }

describe('EPA environmental risk overlays', () => {
  it('registers Superfund, Brownfields, and ECHO in hazards, off by default', () => {
    expect(registry.layers.find(layer => layer.id === SUPERFUND_LAYER_ID)).toMatchObject({
      group: 'hazards',
      defaultOn: false,
      sourceUrl: SUPERFUND_SOURCE,
      title: 'EPA Superfund (NPL)',
    })
    expect(registry.layers.find(layer => layer.id === BROWNFIELDS_LAYER_ID)).toMatchObject({
      group: 'hazards',
      defaultOn: false,
      sourceUrl: BROWNFIELDS_SOURCE,
      title: 'EPA Brownfields',
    })
    expect(registry.layers.find(layer => layer.id === ECHO_LAYER_ID)).toMatchObject({
      group: 'hazards',
      defaultOn: false,
      sourceUrl: ECHO_SOURCE,
      title: 'EPA ECHO facilities',
    })
    expect(registry.layers.find(layer => layer.id === SUPERFUND_LAYER_ID)?.service).toMatchObject({
      mode: 'viewport',
      dataset: 'epa-superfund',
      minzoom: SUPERFUND_MIN_ZOOM,
    })
    expect(registry.layers.find(layer => layer.id === BROWNFIELDS_LAYER_ID)?.service).toMatchObject({
      mode: 'viewport',
      dataset: 'epa-brownfields',
      minzoom: BROWNFIELDS_MIN_ZOOM,
    })
    expect(registry.layers.find(layer => layer.id === ECHO_LAYER_ID)?.service).toMatchObject({
      mode: 'viewport',
      dataset: 'epa-echo',
      minzoom: ECHO_MIN_ZOOM,
    })
    for (const id of [SUPERFUND_LAYER_ID, BROWNFIELDS_LAYER_ID, ECHO_LAYER_ID]) {
      const layer = registry.layers.find(item => item.id === id)
      expect(layer?.legend?.length, id).toBeGreaterThan(0)
      expect(isEpaOverlayDataset(layer?.service?.dataset), id).toBe(true)
      expect(isPointLayer(id), id).toBe(true)
      expect(layerMatchesPreset({ id, group: 'hazards' }, 'diligence'), id).toBe(true)
    }
    expect(registry.layers.find(layer => layer.id === SUPERFUND_LAYER_ID)?.legend?.[0]?.color).toBe('#7f1d1d')
    expect(registry.layers.find(layer => layer.id === BROWNFIELDS_LAYER_ID)?.legend?.[0]?.color).toBe('#b45309')
    expect(registry.layers.find(layer => layer.id === ECHO_LAYER_ID)?.legend?.map(item => item.color)).toEqual(
      expect.arrayContaining(['#0f766e', '#d97706', '#b91c1c']),
    )
  })

  it('queries the current view through the EPA Pages proxy', () => {
    expect(epaQueryUrls('epa-superfund', box)[0]).toContain(EPA_PROXY)
    expect(epaQueryUrls('epa-superfund', box)[0]).toContain('layer=superfund')
    expect(epaQueryUrls('epa-brownfields', box)[0]).toContain('layer=brownfields')
    expect(epaQueryUrls('epa-echo', box)[0]).toContain('layer=echo')
    expect(epaQueryUrls('epa-echo', box)[0]).toContain('west=-105.05')
    expect(epaQueryUrls('epa-echo', box)[0]).toContain('south=39.7')
    expect(epaQueryUrls('dams', box)).toEqual([])
  })

  it('normalizes real site names and registry IDs for click readouts', () => {
    const superfund = epaFeatures('epa-superfund', {
      features: [{
        properties: {
          PRIMARY_NAME: 'DENVER RADIUM SITE',
          REGISTRY_ID: '110009328959',
          PGM_SYS_ID: 'COD980716955',
          INTEREST_TYPE: 'SUPERFUND NPL',
          ACTIVE_STATUS: 'CURRENTLY ON THE FINAL NPL',
          CITY_NAME: 'DENVER',
          COUNTY_NAME: 'DENVER',
          STATE_CODE: 'CO',
          FAC_URL: 'https://ofmpub.epa.gov/frs_public2/fii_query_detail.disp_program_facility?p_registry_id=110009328959',
        },
        geometry: { type: 'Point', coordinates: [-104.99, 39.74] },
      }],
    })
    expect(superfund[0].properties).toMatchObject({
      name: 'DENVER RADIUM SITE',
      id: '110009328959',
      status: 'CURRENTLY ON THE FINAL NPL',
    })
    expect(epaDetailRows(SUPERFUND_LAYER_ID, superfund[0].properties).map(row => row.label)).toEqual(
      expect.arrayContaining(['Registry ID', 'Program ID', 'Status']),
    )

    const brownfields = epaFeatures('epa-brownfields', {
      features: [{
        properties: {
          PRIMARY_NAME: 'MSU INNOVATION CAMPUS',
          REGISTRY_ID: '110071980261',
          PGM_SYS_ID: '242131',
          INTEREST_TYPE: 'BROWNFIELDS PROPERTY',
          CITY_NAME: 'BOZEMAN',
          COUNTY_NAME: 'GALLATIN',
          STATE_CODE: 'MT',
        },
        geometry: { x: -111.077, y: 45.669 },
      }],
    })
    expect(brownfields[0].properties).toMatchObject({ name: 'MSU INNOVATION CAMPUS', id: '110071980261' })
    expect(brownfields[0].geometry).toEqual({ type: 'Point', coordinates: [-111.077, 45.669] })

    const echo = epaFeatures('epa-echo', {
      features: [{
        properties: {
          FAC_NAME: 'AMERICAN ROCKY MOUNTAINEER 36 ST YARD',
          REGISTRY_ID: '110071220478',
          FAC_STREET: '3600 WALNUT ST',
          FAC_CITY: 'DENVER',
          FAC_STATE: 'CO',
          FAC_COUNTY: 'DENVER',
          FAC_QTRS_IN_NC: 12,
          FAC_CURR_SNC_FLG: 'Y',
          FAC_CURR_COMPLIANCE_STATUS: 'Significant Violation',
          FAC_FORMAL_ACTION_COUNT: 0,
          FAC_TOTAL_PENALTIES: 0,
          DFR_URL: 'http://echo.epa.gov/detailed-facility-report?fid=110071220478',
        },
        geometry: { type: 'Point', coordinates: [-104.98, 39.77] },
      }],
    })
    expect(echo[0].properties).toMatchObject({
      name: 'AMERICAN ROCKY MOUNTAINEER 36 ST YARD',
      id: '110071220478',
      violation: 'snc',
      href: 'https://echo.epa.gov/detailed-facility-report?fid=110071220478',
    })
    expect(epaDetailRows(ECHO_LAYER_ID, echo[0].properties).map(row => row.label)).toEqual(
      expect.arrayContaining(['Registry ID', 'Compliance', 'Significant violation']),
    )
  })

  it('labels Layers at this spot with the published name and ID', () => {
    const superfund = epaSpotLabel(SUPERFUND_LAYER_ID, {
      name: 'DENVER RADIUM SITE',
      id: '110009328959',
      status: 'CURRENTLY ON THE FINAL NPL',
    }, 'EPA Superfund (NPL)')
    expect(superfund.label).toBe('DENVER RADIUM SITE')
    expect(superfund.detail).toContain('110009328959')
    expect(superfund.label).not.toBe('Superfund site')

    const rows = spotRows([
      {
        layerId: SUPERFUND_LAYER_ID,
        title: 'EPA Superfund (NPL)',
        sourceLayer: 'epa-superfund',
        properties: { name: 'DENVER RADIUM SITE', id: '110009328959', status: 'CURRENTLY ON THE FINAL NPL' },
      },
      {
        layerId: BROWNFIELDS_LAYER_ID,
        title: 'EPA Brownfields',
        sourceLayer: 'epa-brownfields',
        properties: { name: 'MSU INNOVATION CAMPUS', id: '110071980261', city: 'BOZEMAN' },
      },
      {
        layerId: ECHO_LAYER_ID,
        title: 'EPA ECHO facilities',
        sourceLayer: 'epa-echo',
        properties: { name: 'AMERICAN ROCKY MOUNTAINEER 36 ST YARD', id: '110071220478', compliance: 'Significant Violation' },
      },
    ])
    expect(rows.map(row => row.label)).toEqual([
      'AMERICAN ROCKY MOUNTAINEER 36 ST YARD',
      'DENVER RADIUM SITE',
      'MSU INNOVATION CAMPUS',
    ])
    expect(rows.every(row => row.heading === 'EPA site')).toBe(true)
    expect(rows.find(row => row.label === 'DENVER RADIUM SITE')?.detail).toContain('110009328959')
  })
})
