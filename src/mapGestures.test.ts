// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { MAX_STROKE_POINTS, shouldRunHover, suppressCanvasContextMenu } from './mapGestures'

describe('right click belongs to the camera', () => {
  it('suppresses the context menu and does nothing else', () => {
    const canvas = document.createElement('canvas')
    const other = vi.fn()
    canvas.addEventListener('mousedown', other)
    suppressCanvasContextMenu(canvas)
    const event = new MouseEvent('contextmenu', { button: 2, cancelable: true, bubbles: true })
    canvas.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(other).not.toHaveBeenCalled()
  })

  it('has no contextmenu path that drops a waypoint', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('suppressCanvasContextMenu(map.getCanvas())')
    const handlers = [...app.matchAll(/addEventListener\('contextmenu'[\s\S]{0,400}/g)].map(match => match[0])
    for (const body of handlers) expect(body).not.toMatch(/addWaypointAt|createWaypoint|insertWaypoint/)
    expect(app).not.toMatch(/Right-click or a long press/)
  })

  it('skips hover work while the camera moves', () => {
    expect(shouldRunHover({ moving: true, pointerInside: true })).toBe(false)
    expect(shouldRunHover({ moving: false, pointerInside: true })).toBe(true)
    expect(shouldRunHover({ moving: false, pointerInside: false })).toBe(false)
  })

  it('caps stroke length', () => {
    expect(MAX_STROKE_POINTS).toBeGreaterThan(100)
    expect(MAX_STROKE_POINTS).toBeLessThanOrEqual(10000)
  })
})
