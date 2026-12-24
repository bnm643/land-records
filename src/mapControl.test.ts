// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  MAP_STYLE_POPOVER_ID,
  MAP_STYLE_TOGGLE_ID,
  bindMapStylePopover,
  imageryBadgeLabel,
  imageryBadgeText,
  isOutsideControl,
  mapControlHtml,
} from './mapControl'
import { defaultTerrainState, syncTerrainControls } from './terrain3d'

const appSource = readFileSync('src/publicApp.ts', 'utf8')
const css = readFileSync('src/style.css', 'utf8')

function mount() {
  document.body.innerHTML = `<div class="map-fabs">${mapControlHtml()}</div><button id="elsewhere">Elsewhere</button>`
  return bindMapStylePopover(document)!
}

describe('Map & imagery floating control markup', () => {
  it('groups Map, the quick 3D button, and the popover in one cluster', () => {
    mount()
    const control = document.getElementById('map-style-control')!
    expect(control.querySelector('#' + MAP_STYLE_TOGGLE_ID)?.textContent).toContain('Map')
    expect(control.querySelector('#terrain-3d-toggle')?.textContent).toBe('3D')
    expect(control.querySelector('#' + MAP_STYLE_POPOVER_ID)).not.toBeNull()
    expect(document.getElementById(MAP_STYLE_POPOVER_ID)!.hidden).toBe(true)
    expect(document.getElementById(MAP_STYLE_TOGGLE_ID)!.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(MAP_STYLE_TOGGLE_ID)!.getAttribute('aria-controls')).toBe(MAP_STYLE_POPOVER_ID)
  })

  it('keeps Map and 3D in the imagery cluster, with no Labels pill', () => {
    mount()
    const row = document.querySelector('.map-style-row')!
    const ids = [...row.querySelectorAll('button')].map(button => button.id)
    expect(ids.slice(0, 2)).toEqual(['terrain-3d-toggle', MAP_STYLE_TOGGLE_ID])
    expect(document.querySelector('#labels-toggle')).toBeNull()
  })

  it('leaves My location and Labels to the top-right map control stack', () => {
    const fabs = appSource.slice(appSource.indexOf('<div class="map-fabs">'), appSource.indexOf('${mapControlHtml()}') + 20)
    expect(fabs).not.toContain('id="locate-me"')
    expect(fabs).toContain('${mapControlHtml()}')
  })

  it('holds the map style radios, imagery year, imagery overlays, and 3D terrain', () => {
    mount()
    const popover = document.getElementById(MAP_STYLE_POPOVER_ID)!
    const radios = [...popover.querySelectorAll<HTMLInputElement>('input[name="basemap"]')].map(item => item.value)
    expect(radios).toEqual(['streets', 'satellite', 'terrain'])
    expect(popover.querySelector<HTMLInputElement>('input[name="basemap"][value="satellite"]')?.checked).toBe(true)
    expect(popover.querySelector('legend')?.textContent).toBe('Map style')
    expect(popover.querySelector('#imagery-year')).not.toBeNull()
    expect(popover.querySelector('#imagery-overlays #group-terrain')).not.toBeNull()
    expect(popover.querySelector('#land-managers-check')).not.toBeNull()
    expect(popover.querySelector('#land-managers-opacity')).not.toBeNull()
    expect(popover.querySelector('#land-managers-opacity-row')?.hasAttribute('hidden')).toBe(true)
    expect(popover.textContent).toContain('Land managers')
    expect(popover.querySelector('#lidar-overlay-check')).not.toBeNull()
    expect(popover.textContent).toContain('1m LiDAR (USGS 3DEP)')
    expect(popover.querySelector('#lidar-overlay-controls')?.hasAttribute('hidden')).toBe(true)
    expect(popover.querySelector('[data-lidar-style="hillshade"]')?.textContent).toBe('Hillshade')
    expect(popover.querySelector('[data-lidar-style="slope"]')?.textContent).toBe('Slope')
    expect(popover.querySelector('#lidar-overlay-opacity')).not.toBeNull()
    const slider = popover.querySelector<HTMLInputElement>('#terrain-3d-exaggeration-popover')!
    expect([slider.min, slider.max, slider.step]).toEqual(['1', '2.5', '0.1'])
    expect(popover.querySelector('#terrain-3d-check')).not.toBeNull()
  })

  it('leaves the sidebar with data layers only', () => {
    const sidebar = appSource.slice(appSource.indexOf('<aside id="sidebar">'), appSource.indexOf('<div id="map-wrap">'))
    expect(sidebar).not.toContain('basemap-control')
    expect(sidebar).not.toContain('name="basemap"')
    expect(sidebar).not.toContain('Map style')
    expect(sidebar).not.toContain('imagery-year')
    expect(sidebar).toContain('id="layers-heading"')
    expect(sidebar).toContain('id="presets-heading"')
    expect(appSource).not.toContain('mountImageryGroup')
    expect(appSource).not.toContain("id = 'group-imagery'")
  })

  it('shifts with the fab column and keeps the popover inside the map on phones', () => {
    expect(css).toContain('.map-style-popover')
    expect(css).toMatch(/smart-feed-open \.map-fabs/)
    const mobile = css.slice(css.lastIndexOf('/* Map & imagery control'))
    expect(mobile).toMatch(/@media \(max-width: 768px\)[\s\S]*\.map-style-popover[\s\S]*right: calc\(100% \+ 0\.45rem\)/)
    expect(css).toMatch(/\.map-style-row \{[\s\S]*flex-direction: column/)
  })
})

describe('Map & imagery popover behavior', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('opens from the Map button and closes from it again', () => {
    mount()
    const trigger = document.getElementById(MAP_STYLE_TOGGLE_ID)!
    trigger.click()
    expect(document.getElementById(MAP_STYLE_POPOVER_ID)!.hidden).toBe(false)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    trigger.click()
    expect(document.getElementById(MAP_STYLE_POPOVER_ID)!.hidden).toBe(true)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes on Escape and returns focus to the Map button', () => {
    const popover = mount()
    popover.open()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(popover.isOpen()).toBe(false)
    expect(document.activeElement?.id).toBe(MAP_STYLE_TOGGLE_ID)
  })

  it('ignores Escape while closed so other handlers still see it', () => {
    mount()
    let seen = false
    document.addEventListener('keydown', () => { seen = true })
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(seen).toBe(true)
  })

  it('closes on a click outside but not inside', () => {
    const popover = mount()
    popover.open()
    document.getElementById('imagery-year')!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(popover.isOpen()).toBe(true)
    document.getElementById('elsewhere')!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(popover.isOpen()).toBe(false)
  })

  it('closes from the Close button', () => {
    const popover = mount()
    popover.open()
    document.getElementById('map-style-close')!.click()
    expect(popover.isOpen()).toBe(false)
  })

  it('detects outside targets', () => {
    mount()
    const control = document.getElementById('map-style-control')!
    expect(isOutsideControl(document.getElementById('elsewhere'), control)).toBe(true)
    expect(isOutsideControl(document.getElementById('imagery-year'), control)).toBe(false)
  })

  it('opens 3D and Map as mutually exclusive left-rail popovers', () => {
    const rail = mount()
    const terrain = document.getElementById('terrain-3d-toggle')!
    const mapBtn = document.getElementById(MAP_STYLE_TOGGLE_ID)!
    terrain.click()
    expect(rail.isTerrainOpen()).toBe(true)
    expect(rail.isOpen()).toBe(false)
    expect(document.getElementById('terrain-3d-panel')!.hidden).toBe(false)
    expect(terrain.getAttribute('aria-expanded')).toBe('true')
    mapBtn.click()
    expect(rail.isOpen()).toBe(true)
    expect(rail.isTerrainOpen()).toBe(false)
    expect(document.getElementById(MAP_STYLE_POPOVER_ID)!.hidden).toBe(false)
    expect(document.getElementById('terrain-3d-panel')!.hidden).toBe(true)
    terrain.click()
    expect(rail.isTerrainOpen()).toBe(true)
    expect(rail.isOpen()).toBe(false)
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(rail.isTerrainOpen()).toBe(false)
    expect(document.activeElement?.id).toBe('terrain-3d-toggle')
    rail.openTerrain()
    document.getElementById('elsewhere')!.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    expect(rail.isTerrainOpen()).toBe(false)
  })

  it('keeps the popover 3D switch and slider in step with the 3D button', () => {
    mount()
    const check = document.getElementById('terrain-3d-check') as HTMLInputElement
    const slider = document.getElementById('terrain-3d-exaggeration-popover') as HTMLInputElement
    syncTerrainControls(document, defaultTerrainState())
    expect(check.checked).toBe(false)
    expect(slider.disabled).toBe(true)
    syncTerrainControls(document, { enabled: true, exaggeration: 2.2 })
    expect(check.checked).toBe(true)
    expect(slider.disabled).toBe(false)
    expect(slider.value).toBe('2.2')
    expect(document.getElementById('terrain-3d-value-popover')!.textContent).toBe('2.2×')
    expect(document.getElementById('terrain-3d-toggle')!.getAttribute('aria-pressed')).toBe('true')
    expect((document.getElementById('terrain-3d-exaggeration') as HTMLInputElement).value).toBe('2.2')
  })
})

describe('imagery overlay badge', () => {
  it('shows nothing when no overlay is on and the count otherwise', () => {
    expect(imageryBadgeText(0)).toBe('')
    expect(imageryBadgeText(3)).toBe('3')
    expect(imageryBadgeText(Number.NaN)).toBe('')
    expect(imageryBadgeLabel(1)).toBe('1 imagery overlay on')
    expect(imageryBadgeLabel(2)).toBe('2 imagery overlays on')
  })

  it('counts the layers that were in the Imagery group', () => {
    const registry = JSON.parse(readFileSync('public/data/layers.json', 'utf8')) as { layers: Array<{ title: string; group?: string }> }
    const titles = registry.layers.filter(item => item.group === 'terrain').map(item => item.title)
    expect(titles).toEqual(expect.arrayContaining(['Shaded terrain', 'Slope', 'Slope aspect', 'Elevation contours', 'Plant hardiness zones']))
  })
})
