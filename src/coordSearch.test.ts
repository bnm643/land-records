import { describe, expect, it } from 'vitest'
import { formatLatLon, parseLatLon } from './coordSearch'

function near(raw: string, lat: number, lon: number) {
  const got = parseLatLon(raw)
  expect(got, raw).not.toBeNull()
  expect(got!.lat, raw).toBeCloseTo(lat, 4)
  expect(got!.lon, raw).toBeCloseTo(lon, 4)
}

describe('coordinate search', () => {
  it('parses a pasted lat, lon pair', () => {
    expect(parseLatLon('43.735, -113.367')).toEqual({ lat: 43.735, lon: -113.367 })
    expect(parseLatLon('43.735,-113.367')).toEqual({ lat: 43.735, lon: -113.367 })
    expect(parseLatLon('  43.735  -113.367 ')).toEqual({ lat: 43.735, lon: -113.367 })
  })

  it('parses plain decimal degrees with common separators', () => {
    near('48.0718, -114.3886', 48.0718, -114.3886)
    near('48.0718 -114.3886', 48.0718, -114.3886)
    near('48.0718/-114.3886', 48.0718, -114.3886)
    near('48.0718 / -114.3886', 48.0718, -114.3886)
    near('48.0718;-114.3886', 48.0718, -114.3886)
    near('48.0718,-114.3886', 48.0718, -114.3886)
  })

  it('parses degree signs and hemisphere letters', () => {
    near('48.0718° N, 114.3886° W', 48.0718, -114.3886)
    near('48.0718°N 114.3886°W', 48.0718, -114.3886)
    near('48.0718° N 114.3886° W', 48.0718, -114.3886)
    near('N 48.0718, W 114.3886', 48.0718, -114.3886)
    near('N48.0718 W114.3886', 48.0718, -114.3886)
    near('48.0718 N, 114.3886 W', 48.0718, -114.3886)
    near('48.0718°, -114.3886°', 48.0718, -114.3886)
    near('48.0718° -114.3886°', 48.0718, -114.3886)
    near('48.0718 degrees N, 114.3886 degrees W', 48.0718, -114.3886)
    near('48.0718º N, 114.3886º W', 48.0718, -114.3886)
    near('48.0718° n, 114.3886° w', 48.0718, -114.3886)
  })

  it('honors southern and eastern hemispheres', () => {
    near('33.8688° S, 151.2093° E', -33.8688, 151.2093)
    near('S 33.8688, E 151.2093', -33.8688, 151.2093)
  })

  it('accepts longitude first when the letters say so', () => {
    near('114.3886° W, 48.0718° N', 48.0718, -114.3886)
    near('W 114.3886, N 48.0718', 48.0718, -114.3886)
  })

  it('parses degrees, minutes and seconds', () => {
    // 48 4' 18.5" = 48.071806, 114 23' 19.0" = 114.388611
    near('48°04\'18.5"N 114°23\'19.0"W', 48.071806, -114.388611)
    near('48° 4\' 18" N, 114° 23\' 19" W', 48.071667, -114.388611)
    near('48° 4′ 18″ N, 114° 23′ 19″ W', 48.071667, -114.388611)
    near('48°4\'18"N,114°23\'19"W', 48.071667, -114.388611)
    near('N 48° 4\' 18" W 114° 23\' 19"', 48.071667, -114.388611)
    near("48°4'18''N 114°23'19''W", 48.071667, -114.388611)
  })

  it('parses degrees and decimal minutes', () => {
    near("48° 4.308' N, 114° 23.316' W", 48.0718, -114.3886)
    near('48° 4.308′ N 114° 23.316′ W', 48.0718, -114.3886)
  })

  it('applies a minus sign to the whole DMS value', () => {
    near('48°4\'18"N, -114°23\'19"', 48.071667, -114.388611)
  })

  it('rejects names, water-right numbers, and out-of-range values', () => {
    expect(parseLatLon('Hailey')).toBeNull()
    expect(parseLatLon('34-600')).toBeNull()
    expect(parseLatLon('43-12')).toBeNull()
    expect(parseLatLon('63-1234A')).toBeNull()
    expect(parseLatLon('91, 0')).toBeNull()
    expect(parseLatLon('43, -181')).toBeNull()
    expect(parseLatLon('43.7')).toBeNull()
    expect(parseLatLon('48.0718° N, 114.3886° N')).toBeNull()
    expect(parseLatLon('48°75\'00"N 114°23\'19"W')).toBeNull()
    expect(parseLatLon('95° N, 114° W')).toBeNull()
    expect(parseLatLon('205 Bales Creek Trail, Kila')).toBeNull()
    expect(parseLatLon('1234 W Main St Bozeman MT')).toBeNull()
    expect(parseLatLon('')).toBeNull()
  })

  it('does not run two numbers together without a separator', () => {
    expect(parseLatLon('48.0718114.3886')).toBeNull()
  })

  it('formats a pair for the result row', () => {
    expect(formatLatLon(43.735, -113.367)).toBe('43.73500, -113.36700')
  })
})
