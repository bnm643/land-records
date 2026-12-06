import { describe, expect, it } from 'vitest'
import { loadPin, savePin } from './pinPlace'

describe('pinned place', () => {
  it('round-trips a pin and drops a broken value', () => {
    expect(loadPin(savePin({ lat: 43.615004, lng: -116.202006 }))).toEqual({ lat: 43.615, lng: -116.20201 })
    expect(loadPin('nope')).toBeNull()
  })
})