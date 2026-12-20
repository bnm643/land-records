import { describe, expect, it } from 'vitest'
import { formatLatLon, parseLatLon } from './coordSearch'

describe('coordinate search', () => {
  it('parses a pasted lat, lon pair', () => {
    expect(parseLatLon('43.735, -113.367')).toEqual({ lat: 43.735, lon: -113.367 })
    expect(parseLatLon('43.735,-113.367')).toEqual({ lat: 43.735, lon: -113.367 })
    expect(parseLatLon('  43.735  -113.367 ')).toEqual({ lat: 43.735, lon: -113.367 })
  })

  it('rejects names, water-right numbers, and out-of-range values', () => {
    expect(parseLatLon('Hailey')).toBeNull()
    expect(parseLatLon('34-600')).toBeNull()
    expect(parseLatLon('91, 0')).toBeNull()
    expect(parseLatLon('43, -181')).toBeNull()
    expect(parseLatLon('43.7')).toBeNull()
  })

  it('formats a pair for the result row', () => {
    expect(formatLatLon(43.735, -113.367)).toBe('43.73500, -113.36700')
  })
})
