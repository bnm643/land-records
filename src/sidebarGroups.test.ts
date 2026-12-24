import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { rememberSidebarGroup, sidebarGroupShouldOpen, snapshotSidebarGroups } from './sidebarGroups'

describe('sidebar group open state', () => {
  it('keeps water and every other group collapsed until the user opens one', () => {
    const remembered = new Map<string, boolean>()
    expect(sidebarGroupShouldOpen('water', remembered)).toBe(false)
    expect(sidebarGroupShouldOpen('ownership', remembered)).toBe(false)
    expect(sidebarGroupShouldOpen('hunting', remembered)).toBe(false)
  })

  it('preserves a user-toggled open or closed group across a viewport rebuild', () => {
    const remembered = new Map<string, boolean>()
    rememberSidebarGroup('water', true, remembered)
    rememberSidebarGroup('ownership', false, remembered)
    snapshotSidebarGroups([
      { id: 'water', open: true },
      { id: 'ownership', open: false },
      { id: 'grazing', open: false },
    ], remembered)

    // A pan or state change rebuilds the list from the remembered map, not from registry defaults.
    expect(sidebarGroupShouldOpen('water', remembered)).toBe(true)
    expect(sidebarGroupShouldOpen('ownership', remembered)).toBe(false)
    expect(sidebarGroupShouldOpen('grazing', remembered)).toBe(false)

    rememberSidebarGroup('water', false, remembered)
    expect(sidebarGroupShouldOpen('water', remembered)).toBe(false)
  })

  it('does not reopen water from registry defaults or fixture shots when the viewport changes', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    const render = app.slice(app.indexOf('function renderToggles()'), app.indexOf('function publishedPresetLayers'))
    expect(render).toContain('snapshotSidebarGroupOpen()')
    expect(render).toContain('sidebarGroupShouldOpen(group.id, sidebarGroupOpen)')
    expect(render).not.toContain('group.open')
    expect(render).not.toContain('fixtureParcel() || stage2Fixture()')
    expect(app).toContain('rememberSidebarGroup(group.id.replace(/^group-/, \'\'), open, sidebarGroupOpen)')
    expect(app).toContain('if (statesChanged || focusChanged) {\n    renderToggles()')
    expect(app).toContain("summary.addEventListener('click', () => setLayerGroupOpen(details, !details.classList.contains('is-open')))")
  })
})
