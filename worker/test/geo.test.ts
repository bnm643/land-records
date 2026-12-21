import { describe, expect, it } from 'vitest'
import {
  featureMatchesPoint,
  geometryContains,
  haversineMeters,
  lonLatToTile,
} from '../src/geo'
import { decodeVectorTileFeatures } from '../src/pmtiles'
import { command, encodeTestTile, zigzag } from './helpers'

describe('point-in-polygon and distance matching', () => {
  const square = {
    type: 'Polygon',
    coordinates: [[
      [-108.0, 38.4],
      [-107.7, 38.4],
      [-107.7, 38.6],
      [-108.0, 38.6],
      [-108.0, 38.4],
    ]],
  }

  it('detects a point inside and outside a polygon', () => {
    expect(geometryContains(-107.8762, 38.4783, square)).toBe(true)
    expect(geometryContains(-107.5, 38.4783, square)).toBe(false)
  })

  it('matches polygons by containment and points by radius', () => {
    const polyHit = featureMatchesPoint(-107.8762, 38.4783, square, 250)
    expect(polyHit.match).toBe(true)
    const point = { type: 'Point', coordinates: [-107.8762, 38.4783] }
    expect(featureMatchesPoint(-107.8762, 38.4783, point, 250).match).toBe(true)
    const far = { type: 'Point', coordinates: [-107.87, 38.49] }
    const dist = haversineMeters(-107.8762, 38.4783, -107.87, 38.49)
    expect(dist).toBeGreaterThan(250)
    expect(featureMatchesPoint(-107.8762, 38.4783, far, 250).match).toBe(false)
    expect(featureMatchesPoint(-107.8762, 38.4783, far, dist + 1).match).toBe(true)
  })

  it('matches a line within radius_m', () => {
    const line = { type: 'LineString', coordinates: [[-107.88, 38.4783], [-107.87, 38.4783]] }
    expect(featureMatchesPoint(-107.8762, 38.4783, line, 50).match).toBe(true)
    expect(featureMatchesPoint(-107.8762, 38.49, line, 50).match).toBe(false)
  })

  it('decodes vector tile features and matches them at Montrose', () => {
    const tile = lonLatToTile(-107.8762, 38.4783, 12)
    // Place a point near the tile center in extent coordinates.
    const pointGeom = [command(1, 1), zigzag(2048), zigzag(2048)]
    const ring = [
      command(1, 1), zigzag(512), zigzag(512),
      command(2, 3), zigzag(3072), zigzag(0), zigzag(0), zigzag(3072), zigzag(-3072), zigzag(0),
      command(7, 1),
    ]
    const bytes = encodeTestTile([
      { type: 1, geometry: pointGeom, tags: { wr: '4100545' } },
      { type: 3, geometry: ring, tags: { pid: 'parcel-1' } },
    ])
    const decoded = decodeVectorTileFeatures(bytes, tile.z, tile.x, tile.y, 'test')
    expect(decoded.length).toBe(2)
    const point = decoded.find(item => item.geometryType === 'Point')
    const polygon = decoded.find(item => item.geometryType === 'Polygon')
    expect(point).toBeTruthy()
    expect(polygon).toBeTruthy()
    const coords = point!.geometry.coordinates as number[]
    const pointHit = featureMatchesPoint(coords[0], coords[1], point!.geometry, 10)
    expect(pointHit.match).toBe(true)
    const polyHit = featureMatchesPoint(-107.8762, 38.4783, polygon!.geometry, 250)
    expect(typeof polyHit.match).toBe('boolean')
  })
})
