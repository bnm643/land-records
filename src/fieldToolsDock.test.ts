/**
 * @vitest-environment happy-dom
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  fieldToolsBadgeText,
  isFieldToolsDockOpen,
  setFieldToolsDockOpen,
  syncFieldToolsBadge,
} from './fieldToolsDock'

function mountDock(): HTMLElement {
  document.body.className = 'public-viewer'
  document.body.innerHTML = `
    <button type="button" id="field-tools-toggle" aria-expanded="false" aria-controls="field-tools">
      Field tools
      <span id="field-tools-badge" hidden></span>
    </button>
    <section id="field-tools" hidden>
      <button type="button" id="waypoints-open" aria-expanded="false" aria-controls="waypoints-drawer">Waypoints</button>
      <section id="waypoints-drawer" hidden></section>
    </section>
  `
  return document.body
}

describe('Field tools dock badge', () => {
  it('hides the badge until the user has saved pins', () => {
    expect(fieldToolsBadgeText(0)).toBe('')
    expect(fieldToolsBadgeText(1)).toBe('1')
    expect(fieldToolsBadgeText(12)).toBe('12')
  })

  it('writes the saved-pin count onto the bottom-left Field tools button', () => {
    const root = mountDock()
    syncFieldToolsBadge(root, 0)
    const badge = root.querySelector('#field-tools-badge') as HTMLElement
    expect(badge.hidden).toBe(true)
    syncFieldToolsBadge(root, 3)
    expect(badge.hidden).toBe(false)
    expect(badge.textContent).toBe('3')
    expect(root.querySelector('#field-tools-toggle')?.getAttribute('aria-label')).toBe('Field tools, 3 saved pins')
  })
})

describe('Field tools dock toggle', () => {
  it('starts collapsed and expands into the Field tools panel', () => {
    const root = mountDock()
    expect(isFieldToolsDockOpen(root)).toBe(false)
    setFieldToolsDockOpen(root, true)
    expect(isFieldToolsDockOpen(root)).toBe(true)
    expect((root.querySelector('#field-tools') as HTMLElement).hidden).toBe(false)
    expect((root.querySelector('#field-tools-toggle') as HTMLElement).hidden).toBe(true)
    expect(root.querySelector('#field-tools-toggle')?.getAttribute('aria-expanded')).toBe('true')
    expect((root.querySelector('#waypoints-drawer') as HTMLElement).hidden).toBe(false)
    expect(document.body.classList.contains('field-tools-open')).toBe(true)
  })

  it('collapses the panel and restores the Field tools button', () => {
    const root = mountDock()
    setFieldToolsDockOpen(root, true)
    setFieldToolsDockOpen(root, false)
    expect(isFieldToolsDockOpen(root)).toBe(false)
    expect((root.querySelector('#field-tools') as HTMLElement).hidden).toBe(true)
    expect((root.querySelector('#field-tools-toggle') as HTMLElement).hidden).toBe(false)
    expect(root.querySelector('#field-tools-toggle')?.getAttribute('aria-expanded')).toBe('false')
    expect(document.body.classList.contains('field-tools-open')).toBe(false)
  })
})

describe('Field tools dock placement and Save pin', () => {
  const app = readFileSync('src/publicApp.ts', 'utf8')
  const css = readFileSync('src/style.css', 'utf8')

  it('keeps Field tools out of the Layers sidebar and on the map', () => {
    const sidebar = app.slice(app.indexOf('<aside id="sidebar">'), app.indexOf('</aside>'))
    expect(sidebar).not.toContain('id="field-tools"')
    expect(sidebar).not.toContain('Field tools')
    const mapWrap = app.slice(app.indexOf('<div id="map-wrap">'), app.indexOf('<aside id="details">'))
    expect(mapWrap).toContain('id="field-tools-toggle"')
    expect(mapWrap).toContain('id="field-tools"')
    expect(mapWrap).toContain('id="pin-place"')
    expect(mapWrap).toContain('id="waypoints-open"')
    expect(mapWrap).toContain('id="area-activity-btn"')
    expect(css).toContain('.field-tools-dock')
    expect(css).toContain('inset-inline-start:')
  })

  it('opens the bottom-left dock after Save pin so the saved waypoint is visible', () => {
    const save = app.slice(app.indexOf('function saveTempClickPin()'), app.indexOf('function ensureWaypointChoices()'))
    expect(save).toContain('insertWaypoint(waypointState, created)')
    expect(save).toContain('openFieldToolsDock()')
    expect(save).toContain('openWaypointDrawer()')
    expect(app).toContain("from './fieldToolsDock'")
  })

  it('mounts GPX import inside the Field tools panel body', () => {
    const fieldImport = readFileSync('src/fieldImportMap.ts', 'utf8')
    expect(fieldImport).toContain("tools?.querySelector('.field-tools-body')")
    expect(fieldImport).toContain('help.parentElement === host')
  })
})
