import { describe, expect, it } from 'vitest'
import {
  EXAGGERATION_DEFAULT,
  MAP_MAX_PITCH,
  TERRAIN_ON_PITCH,
  TERRAIN_SOURCE_ID,
  applyTerrain,
  clampExaggeration,
  defaultTerrainState,
  formatExaggeration,
  pitchOnEnable,
  restoreTerrainAfterStyleChange,
  setTerrainExaggeration,
  syncTerrainControls,
  terrainControlsHtml,
  terrainPanelHtml,
  terrainSourceSpec,
  toggleTerrain,
  type TerrainMap,
  type TerrainState,
} from './terrain3d'

function fakeMap(pitch = 0) {
  const sources = new Set<string>(['satellite'])
  const calls: string[] = []
  let terrain: { source: string; exaggeration?: number } | null = null
  let currentPitch = pitch
  const map: TerrainMap & { calls: string[]; sources: Set<string>; terrain: () => typeof terrain; pitch: () => number; loaded: boolean } = {
    calls,
    sources,
    loaded: true,
    isStyleLoaded: () => map.loaded,
    getSource: id => (sources.has(id) ? {} : undefined),
    addSource: (id, spec) => { sources.add(id); calls.push(`add:${id}:${spec.encoding}`) },
    removeSource: id => { sources.delete(id); calls.push(`remove:${id}`) },
    setTerrain: options => { terrain = options; calls.push(options ? `terrain:${options.exaggeration}` : 'terrain:null') },
    getTerrain: () => terrain,
    getPitch: () => currentPitch,
    easeTo: options => { currentPitch = options.pitch; calls.push(`pitch:${options.pitch}`) },
    terrain: () => terrain,
    pitch: () => currentPitch,
  }
  return map
}

describe('3D terrain exaggeration', () => {
  it('defaults to off at 1.5x', () => {
    expect(defaultTerrainState()).toEqual({ enabled: false, exaggeration: 1.5 })
    expect(EXAGGERATION_DEFAULT).toBe(1.5)
  })

  it('clamps to 1.0–2.5 and snaps to 0.1', () => {
    expect(clampExaggeration(0.2)).toBe(1)
    expect(clampExaggeration(9)).toBe(2.5)
    expect(clampExaggeration('2.04')).toBe(2)
    expect(clampExaggeration(1.26)).toBe(1.3)
    expect(clampExaggeration('nope')).toBe(1.5)
    expect(clampExaggeration(undefined)).toBe(1.5)
    expect(clampExaggeration(Number.NaN)).toBe(1.5)
  })

  it('keeps the enabled flag when the slider moves', () => {
    const state: TerrainState = { enabled: true, exaggeration: 1.5 }
    expect(setTerrainExaggeration(state, 2.3)).toEqual({ enabled: true, exaggeration: 2.3 })
    expect(setTerrainExaggeration(state, 4)).toEqual({ enabled: true, exaggeration: 2.5 })
  })

  it('formats the label with one decimal and a times sign', () => {
    expect(formatExaggeration(1.5)).toBe('1.5×')
    expect(formatExaggeration(1)).toBe('1.0×')
    expect(formatExaggeration(3)).toBe('2.5×')
  })

  it('auto-tilts only from a mostly flat view', () => {
    expect(pitchOnEnable(0)).toBe(TERRAIN_ON_PITCH)
    expect(pitchOnEnable(34.9)).toBe(52)
    expect(pitchOnEnable(35)).toBeNull()
    expect(pitchOnEnable(60)).toBeNull()
  })

  it('caps pitch at 75', () => {
    expect(MAP_MAX_PITCH).toBe(75)
  })

  it('describes a terrarium raster-dem source with attribution', () => {
    const spec = terrainSourceSpec()
    expect(spec.type).toBe('raster-dem')
    expect(spec.encoding).toBe('terrarium')
    expect(spec.tileSize).toBe(256)
    expect(spec.maxzoom).toBe(14)
    expect(spec.tiles[0]).toContain('elevation-tiles-prod/terrarium/{z}/{x}/{y}.png')
    expect(spec.attribution).toContain('USGS 3DEP')
    expect(spec.attribution).toContain('AWS Open Data')
  })
})

describe('3D terrain map behavior', () => {
  it('adds no elevation source while 3D is off', () => {
    const map = fakeMap()
    applyTerrain(map, defaultTerrainState())
    expect(map.sources.has(TERRAIN_SOURCE_ID)).toBe(false)
    expect(map.calls).toEqual([])
  })

  it('turns on: adds the source, sets terrain, tilts to 52', () => {
    const map = fakeMap(0)
    const next = toggleTerrain(map, defaultTerrainState())
    expect(next.enabled).toBe(true)
    expect(map.sources.has(TERRAIN_SOURCE_ID)).toBe(true)
    expect(map.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 1.5 })
    expect(map.pitch()).toBe(52)
  })

  it('keeps a manual tilt when turning on above 35 degrees', () => {
    const map = fakeMap(48)
    toggleTerrain(map, defaultTerrainState())
    expect(map.pitch()).toBe(48)
    expect(map.calls.some(c => c.startsWith('pitch:'))).toBe(false)
  })

  it('turns off: clears terrain, removes the source, flattens', () => {
    const map = fakeMap(0)
    const on = toggleTerrain(map, defaultTerrainState())
    map.calls.length = 0
    const off = toggleTerrain(map, on)
    expect(off.enabled).toBe(false)
    expect(map.terrain()).toBeNull()
    expect(map.sources.has(TERRAIN_SOURCE_ID)).toBe(false)
    expect(map.calls).toEqual(['terrain:null', `remove:${TERRAIN_SOURCE_ID}`, 'pitch:0'])
    expect(off.exaggeration).toBe(1.5)
  })

  it('updates exaggeration live while on and remembers it when off', () => {
    const map = fakeMap(0)
    let state = toggleTerrain(map, defaultTerrainState())
    state = setTerrainExaggeration(state, 2.2)
    applyTerrain(map, state)
    expect(map.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 2.2 })
    state = toggleTerrain(map, state)
    expect(state.exaggeration).toBe(2.2)
    state = toggleTerrain(map, state)
    expect(map.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 2.2 })
  })

  it('restores terrain and exaggeration after a style change', () => {
    const map = fakeMap(0)
    let state = toggleTerrain(map, defaultTerrainState())
    state = setTerrainExaggeration(state, 2)
    map.sources.delete(TERRAIN_SOURCE_ID)
    map.setTerrain(null)
    restoreTerrainAfterStyleChange(map, state)
    expect(map.sources.has(TERRAIN_SOURCE_ID)).toBe(true)
    expect(map.terrain()).toEqual({ source: TERRAIN_SOURCE_ID, exaggeration: 2 })
  })

  it('does nothing on style change while 3D is off', () => {
    const map = fakeMap()
    restoreTerrainAfterStyleChange(map, defaultTerrainState())
    expect(map.calls).toEqual([])
  })
})

describe('3D terrain controls', () => {
  it('renders a 3D button and a hidden exaggeration slider', () => {
    const html = terrainControlsHtml()
    expect(html).toContain('id="terrain-3d-toggle"')
    expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('aria-controls="terrain-3d-panel"')
    const panel = terrainPanelHtml()
    expect(panel).toContain('id="terrain-3d-panel" class="terrain-3d-panel"')
    expect(panel).toContain('hidden')
    expect(panel).toContain('min="1" max="2.5" step="0.1" value="1.5"')
  })

  it('syncs pressed state, slider value, and label without opening the popover', () => {
    const attrs: Record<string, Record<string, string>> = { 'terrain-3d-toggle': { 'aria-pressed': 'false' }, 'terrain-3d-exaggeration': {} }
    const classes = new Set<string>()
    const els: Record<string, any> = {
      'terrain-3d-toggle': {
        setAttribute: (k: string, v: string) => { attrs['terrain-3d-toggle'][k] = v },
        getAttribute: (k: string) => attrs['terrain-3d-toggle'][k],
        classList: { toggle: (c: string, on: boolean) => { if (on) classes.add(c); else classes.delete(c) } },
      },
      'terrain-3d-panel': { hidden: true },
      'terrain-3d-exaggeration': { value: '1.5', setAttribute: (k: string, v: string) => { attrs['terrain-3d-exaggeration'][k] = v } },
      'terrain-3d-value': { textContent: '1.5×' },
    }
    const root = { getElementById: (id: string) => els[id] ?? null }
    syncTerrainControls(root, { enabled: true, exaggeration: 2.1 })
    expect(els['terrain-3d-toggle'].getAttribute('aria-pressed')).toBe('true')
    expect(classes.has('is-active')).toBe(true)
    expect(els['terrain-3d-panel'].hidden).toBe(true)
    expect(els['terrain-3d-exaggeration'].value).toBe('2.1')
    expect(attrs['terrain-3d-exaggeration']['aria-valuetext']).toBe('2.1×')
    expect(els['terrain-3d-value'].textContent).toBe('2.1×')
    syncTerrainControls(root, { enabled: false, exaggeration: 2.1 })
    expect(els['terrain-3d-toggle'].getAttribute('aria-pressed')).toBe('false')
    expect(classes.has('is-active')).toBe(false)
    expect(els['terrain-3d-panel'].hidden).toBe(true)
  })
})
