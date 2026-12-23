// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  COMPASS_CONTROL_ID,
  CompassControl,
  compassButtonHtml,
  compassNeedleTransform,
  resetMapNorth,
  type CompassMap,
} from './compassControl'

const appSource = readFileSync('src/publicApp.ts', 'utf8')
const css = readFileSync('src/style.css', 'utf8')

function fakeMap(bearing = 0): CompassMap & { bearing: number; calls: string[]; listeners: Map<string, Array<() => void>> } {
  const listeners = new Map<string, Array<() => void>>()
  const map = {
    bearing,
    calls: [] as string[],
    listeners,
    getBearing() { return this.bearing },
    resetNorthPitch() {
      this.calls.push('resetNorthPitch')
      this.bearing = 0
    },
    easeTo(options: { bearing: number; pitch: number }) {
      this.calls.push(`easeTo:${options.bearing}:${options.pitch}`)
      this.bearing = options.bearing
    },
    on(type: 'rotate' | 'pitch', listener: () => void) {
      const list = listeners.get(type) || []
      list.push(listener)
      listeners.set(type, list)
    },
    off(type: 'rotate' | 'pitch', listener: () => void) {
      listeners.set(type, (listeners.get(type) || []).filter(item => item !== listener))
    },
  }
  return map
}

describe('map compass', () => {
  it('keeps the red north needle pointing at true north as the map rotates', () => {
    expect(compassNeedleTransform(0)).toBe('rotate(0deg)')
    expect(compassNeedleTransform(90)).toBe('rotate(-90deg)')
    expect(compassNeedleTransform(-45)).toBe('rotate(45deg)')
    expect(compassNeedleTransform(Number.NaN)).toBe('rotate(0deg)')
  })

  it('resets bearing and pitch with resetNorthPitch, then easeTo as a fallback', () => {
    const withReset = fakeMap(40)
    resetMapNorth(withReset)
    expect(withReset.calls).toEqual(['resetNorthPitch'])

    const fallback = fakeMap(40)
    fallback.resetNorthPitch = undefined
    resetMapNorth(fallback)
    expect(fallback.calls).toEqual(['easeTo:0:0'])
  })

  it('mounts an always-visible N compass and rotates it with bearing', () => {
    const map = fakeMap(0)
    const control = new CompassControl()
    const container = control.onAdd(map)
    document.body.append(container)
    const button = document.getElementById(COMPASS_CONTROL_ID)!
    expect(button.getAttribute('aria-label')).toBe('Reset map to north')
    expect(button.textContent).toContain('N')
    expect(container.querySelector('.map-compass-north')).not.toBeNull()
    expect(container.querySelector('.map-compass-dial')?.getAttribute('style') || '').toContain('rotate(0deg)')

    map.bearing = 72
    for (const listener of map.listeners.get('rotate') || []) listener()
    expect(container.querySelector<HTMLElement>('.map-compass-dial')?.style.transform).toBe('rotate(-72deg)')

    button.click()
    expect(map.calls).toEqual(['resetNorthPitch'])
    control.onRemove()
    expect(document.getElementById(COMPASS_CONTROL_ID)).toBeNull()
  })

  it('adds the compass with the zoom control and keeps it visible on phones', () => {
    expect(compassButtonHtml()).toContain(`id="${COMPASS_CONTROL_ID}"`)
    expect(appSource).toContain('new CompassControl()')
    expect(appSource).toContain("new maplibregl.NavigationControl({ showCompass: false })")
    expect(appSource.indexOf('new CompassControl()')).toBeLessThan(appSource.indexOf('new maplibregl.NavigationControl'))
    expect(css).toContain('.map-compass')
    expect(css).toContain('.map-compass-north')
    expect(css).toContain('top: 16rem;')
    expect(css).toContain('body.public-viewer .map-compass-btn')
    expect(css).not.toMatch(/\.map-compass[^{]*\{[^}]*display:\s*none/)
  })
})
