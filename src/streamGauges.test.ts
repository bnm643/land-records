import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isPointLayer, stackRank } from './map/hitPriority'
import {
  GAUGE_COLOR,
  GAUGE_LAYER_ID,
  GAUGE_MIN_ZOOM,
  gaugeCollection,
  gaugesInView,
  intersectView,
} from './streamGauges'
import { activeStreamSitesUrl, parseActiveStreamSites } from './usgs'

const RDB = [
  '# active stream sites',
  'agency_cd\tsite_no\tstation_nm\tdec_lat_va\tdec_long_va',
  '5s\t15s\t50s\t16s\t16s',
  'USGS\t13120500\tBIG LOST RIVER\t43.91\t-113.61',
  'USGS\tnot-a-site\tSKIP\t43.9\t-113.6',
].join('\n')

interface PaintLayer {
  id: string
  title?: string
  group?: string
  defaultOn?: boolean
  sourceLayer?: string | null
  legend?: Array<{ label: string; color: string; shape?: string }>
  styles?: Array<{ type: string; minzoom?: number; paint?: Record<string, unknown> }>
  service?: { dataset?: string; minzoom?: number }
}

const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: PaintLayer[] }

function circlePaint(id: string): Record<string, unknown> {
  const layer = registry.layers.find(item => item.id === id)
  const paint = layer?.styles?.find(style => style.type === 'circle')?.paint
  if (!paint) throw new Error(`${id} has no circle paint`)
  return paint
}

describe('stream gauges', () => {
  it('parses NWIS site rows and requests active discharge sites', () => {
    expect(parseActiveStreamSites(RDB)).toEqual([
      { site: '13120500', name: 'BIG LOST RIVER', lat: 43.91, lon: -113.61 },
    ])
    const url = new URL(activeStreamSitesUrl(-114, 43, -112, 44))
    expect(url.origin + url.pathname).toBe('https://waterservices.usgs.gov/nwis/site/')
    expect(url.searchParams.get('format')).toBe('rdb')
    expect(url.searchParams.get('siteType')).toBe('ST')
    expect(url.searchParams.get('siteStatus')).toBe('active')
    expect(url.searchParams.get('parameterCd')).toBe('00060')
    expect(url.searchParams.get('bBox')).toBe('-114.000000,43.000000,-112.000000,44.000000')
    const precise = new URL(activeStreamSitesUrl(-113.71256359863268, 43.86210130342059, -113.51343640136686, 43.96585347515577))
    expect(precise.searchParams.get('bBox')).toBe('-113.712564,43.862101,-113.513436,43.965853')
  })

  it('keeps sites inside the selected state and the current zoom', () => {
    expect(gaugesInView(6.9)).toBe(false)
    expect(gaugesInView(GAUGE_MIN_ZOOM)).toBe(true)
    expect(intersectView(
      { west: -118, south: 42, east: -112, north: 45 },
      [[-117.24, 41.99], [-111.04, 49]],
    )).toEqual({ west: -117.24, south: 42, east: -112, north: 45 })
    expect(intersectView(
      { west: -110, south: 40, east: -109, north: 41 },
      [[-117.24, 41.99], [-111.04, 49]],
    )).toBeNull()
    const collection = gaugeCollection([{ site: '13120500', name: 'BIG LOST RIVER', lat: 43.91, lon: -113.61 }])
    expect(collection.features[0]?.id).toBe('13120500')
    expect(collection.features[0]?.properties).toMatchObject({ site: '13120500', id: '13120500' })
  })

  it('matches diversion marker size and uses its own color and legend', () => {
    const pods = circlePaint('id-pods')
    const gauges = circlePaint(GAUGE_LAYER_ID)
    expect(gauges['circle-radius']).toEqual(pods['circle-radius'])
    expect(gauges['circle-stroke-width']).toEqual(pods['circle-stroke-width'])
    expect(gauges['circle-opacity']).toBe(pods['circle-opacity'])
    expect(gauges['circle-stroke-color']).toBe('#ffffff')
    expect(gauges['circle-color']).toBe(GAUGE_COLOR)
    expect(gauges['circle-color']).not.toBe('#1e88e5')
    expect(gauges['circle-color']).not.toBe('#b5651d')
    const layer = registry.layers.find(item => item.id === GAUGE_LAYER_ID)
    expect(layer).toMatchObject({
      title: 'Stream gauges',
      group: 'water',
      defaultOn: false,
      sourceLayer: 'gauges',
    })
    expect(layer?.styles?.[0]?.minzoom).toBe(GAUGE_MIN_ZOOM)
    expect(layer?.service).toMatchObject({ dataset: 'gauges', minzoom: GAUGE_MIN_ZOOM })
    expect(layer?.legend).toEqual([
      { label: 'Stream gauge', color: GAUGE_COLOR, shape: 'circle', stroke: '#ffffff' },
    ])
    expect(registry.layers.some(item => item.id === 'id-accounting' || item.id === 'usgs-daily')).toBe(false)
    expect(isPointLayer('usgs-gauges--0')).toBe(true)
    expect(stackRank('usgs-gauges--0')).toBe(stackRank('id-pods--0'))
  })
})
