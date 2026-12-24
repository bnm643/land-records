import { describe, expect, it } from 'vitest'
import {
  FIELD_ICON_KEYS,
  FIELD_ICONS,
  fieldIconImageId,
  fieldIconSvg,
  mapCompetitorIcon,
  registerFieldIconImages,
} from './waypointIcons'
import { waypointPinSvg } from './waypointIcons'

describe('field icon set', () => {
  it('has about 30 original icons, each with a label, color, and glyph', () => {
    expect(FIELD_ICON_KEYS.length).toBeGreaterThanOrEqual(28)
    expect(FIELD_ICON_KEYS.length).toBeLessThanOrEqual(32)
    expect(new Set(FIELD_ICON_KEYS).size).toBe(FIELD_ICON_KEYS.length)
    for (const key of FIELD_ICON_KEYS) {
      expect(FIELD_ICONS[key].label).toBeTruthy()
      expect(FIELD_ICONS[key].color).toMatch(/^#[0-9a-f]{6}$/)
      const svg = fieldIconSvg(key)
      expect(svg).toContain('viewBox="0 0 24 24"')
      expect(svg).toContain('<circle')
      expect(svg).not.toMatch(/[WC]"/)
    }
  })

  it('uses the requested badge color and keeps existing pin export', () => {
    expect(fieldIconSvg('elk', '#123456')).toContain('fill="#123456"')
    expect(fieldIconSvg('elk', 'red; x')).not.toContain('red; x')
    expect(waypointPinSvg('camp', '#c2410c')).toContain('<svg')
    expect(fieldIconImageId('elk', '#B45309')).toBe('olr-field-elk-b45309')
  })
})

describe('mapCompetitorIcon', () => {
  const cases: Array<[string, string]> = [
    ['Elk', 'elk'], ['Bull Elk', 'elk'], ['onx-elk', 'elk'], ['onX Elk', 'elk'], ['Cow Elk', 'elk'],
    ['Mule Deer', 'mule-deer'], ['mule_deer', 'mule-deer'], ['Muley', 'mule-deer'],
    ['Whitetail', 'whitetail'], ['White-tailed Deer', 'whitetail'],
    ['Pronghorn', 'antelope'], ['Antelope', 'antelope'],
    ['Moose', 'moose'], ['Bear', 'bear'], ['Black Bear', 'bear'],
    ['Bighorn Sheep', 'bighorn-sheep'], ['Sheep', 'bighorn-sheep'],
    ['Mountain Goat', 'mountain-goat'], ['Turkey', 'turkey'],
    ['Duck', 'waterfowl'], ['Goose', 'waterfowl'], ['Pheasant', 'upland-bird'], ['Grouse', 'upland-bird'],
    ['Fish', 'fish'], ['Trout', 'fish'], ['Coyote', 'predator'], ['Mountain Lion', 'predator'],
    ['Trail Camera', 'camera'], ['Trail Cam', 'camera'],
    ['Glassing Knob', 'glassing'], ['Glassing', 'glassing'],
    ['Treestand', 'treestand'], ['Tree Stand', 'treestand'], ['Ground Blind', 'blind'],
    ['Shed', 'shed'], ['Tracks', 'sign'], ['Rub', 'sign'], ['Harvest', 'harvest'],
    ['Camp', 'camp'], ['Campsite', 'camp'], ['Campground', 'camp'],
    ['Parking', 'truck'], ['Parking Area', 'truck'], ['Truck', 'truck'],
    ['Trailhead', 'trailhead'], ['Trail Head', 'trailhead'],
    ['Gate', 'gate'], ['Water Source', 'water'], ['Spring', 'water'], ['Drinking Water', 'water'],
    ['Cabin', 'cabin'], ['Fence', 'fence'], ['Hazard', 'hazard'], ['Danger Area', 'hazard'],
    ['Photo', 'photo'],
    // Google Earth icon hrefs
    ['http://maps.google.com/mapfiles/kml/shapes/campground.png', 'camp'],
    ['http://maps.google.com/mapfiles/kml/shapes/parking_lot.png', 'truck'],
    ['http://maps.google.com/mapfiles/kml/shapes/water.png', 'water'],
    // HuntStand / BaseMap style tokens
    ['huntstand_trail_camera', 'camera'],
    ['basemap-elk', 'elk'],
  ]
  for (const [raw, key] of cases) {
    it(`maps "${raw}" to ${key}`, () => {
      expect(mapCompetitorIcon(raw).key).toBe(key)
    })
  }

  it('falls back to the waypoint name, then to the generic pin', () => {
    expect(mapCompetitorIcon('', 'Big bull elk').key).toBe('elk')
    expect(mapCompetitorIcon('Waypoint', 'Glassing knob').key).toBe('glassing')
    const generic = mapCompetitorIcon('Waypoint', 'Point 12')
    expect(generic.key).toBe('pin')
    expect(generic.matched).toBe(false)
    expect(mapCompetitorIcon(null).key).toBe('pin')
  })

  it('returns a sensible default color', () => {
    expect(mapCompetitorIcon('Elk').defaultColor).toBe(FIELD_ICONS.elk.color)
  })
})

describe('registerFieldIconImages', () => {
  it('skips images that are already registered', async () => {
    const added: string[] = []
    const map = { hasImage: (id: string) => id === 'olr-field-elk-b45309', addImage: (id: string) => void added.push(id) }
    await registerFieldIconImages(map, [{ key: 'elk', color: '#b45309' }])
    expect(added).toEqual([])
  })
})
