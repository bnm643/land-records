import { afterEach, describe, expect, it } from 'vitest'
import {
  bindMapExplore,
  buildMapEvent,
  classifyClickedLayer,
  clipAnalyticsToken,
  createSessionId,
  noteMapMoveEnd,
  noteMapUserGesture,
  resetMapAnalyticsForTests,
  startMapAnalytics,
  trackMapEvent,
} from './mapAnalytics'

afterEach(() => {
  resetMapAnalyticsForTests()
})

describe('map analytics payloads', () => {
  it('builds a compact event without personal fields', () => {
    expect(buildMapEvent('search', {
      sessionId: 'tab_session_01',
      state: 'mt',
      layer: 'mt-parcels',
      meta: 'submit',
    })).toEqual({
      event: 'search',
      sessionId: 'tab_session_01',
      state: 'MT',
      layer: 'mt-parcels',
      meta: 'submit',
    })
    expect(clipAnalyticsToken('owner name')).toBeUndefined()
    expect(createSessionId(() => 'fixed-session-id')).toBe('fixed-session-id')
  })

  it('classifies parcel and water-right layers', () => {
    expect(classifyClickedLayer({ id: 'wy-parcels', sourceLayer: 'parcels' })).toBe('parcel_click')
    expect(classifyClickedLayer({ id: 'ut-pou', sourceLayer: 'pou' })).toBe('water_right_click')
    expect(classifyClickedLayer({ id: 'co-pods' })).toBe('water_right_click')
    expect(classifyClickedLayer({ id: 'blm-sma', sourceLayer: 'publicland' })).toBeNull()
  })

  it('fires session_start once and map_explore only after a user gesture', () => {
    const sent: Array<{ event: string }> = []
    startMapAnalytics({
      sessionId: 'tab_session_01',
      getState: () => 'WY',
      send: payload => sent.push(payload),
    })
    startMapAnalytics({ send: payload => sent.push(payload) })
    expect(sent.map(item => item.event)).toEqual(['session_start'])

    noteMapMoveEnd()
    expect(sent.map(item => item.event)).toEqual(['session_start'])
    noteMapUserGesture()
    noteMapMoveEnd()
    noteMapMoveEnd()
    expect(sent.map(item => item.event)).toEqual(['session_start', 'map_explore'])
  })

  it('sends later interaction events through the injected sink', () => {
    const sent: Array<{ event: string; layer?: string }> = []
    startMapAnalytics({
      sessionId: 'tab_session_01',
      send: payload => sent.push(payload),
    })
    trackMapEvent('layer_toggle', { layer: 'wy-parcels', meta: 'on' })
    expect(sent.at(-1)).toMatchObject({ event: 'layer_toggle', layer: 'wy-parcels' })
  })

  it('binds canvas gestures without throwing when the canvas is missing', () => {
    const listeners: Record<string, Array<() => void>> = {}
    bindMapExplore({
      on(type, listener) {
        listeners[type] = listeners[type] || []
        listeners[type].push(listener)
      },
    })
    expect(listeners.moveend).toHaveLength(1)
  })
})
