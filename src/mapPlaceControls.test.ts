// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { labelsButtonHtml, labelsOn, syncLabelsButton } from './referenceLabels'
import { LOCATE_BUTTON_ID, PlaceControls, WEATHER_BUTTON_ID, locateButtonHtml, weatherButtonHtml } from './mapPlaceControls'

const appSource = readFileSync('src/publicApp.ts', 'utf8')
const mapControlSource = readFileSync('src/mapControl.ts', 'utf8')
const css = readFileSync('src/style.css', 'utf8')

describe('place and labels map controls', () => {
  it('renders icon buttons with labels tooltips, labels on by default', () => {
    expect(locateButtonHtml()).toContain(`id="${LOCATE_BUTTON_ID}"`)
    expect(locateButtonHtml()).toContain('aria-label="My location"')
    expect(labelsButtonHtml()).toContain('id="labels-toggle"')
    expect(labelsButtonHtml()).toContain('aria-label="Toggle map labels"')
    expect(labelsButtonHtml()).toContain('title="Toggle map labels"')
    expect(labelsButtonHtml()).toContain('aria-pressed="true"')
    expect(labelsButtonHtml()).not.toContain('>Labels<')
    expect(weatherButtonHtml()).toContain(`id="${WEATHER_BUTTON_ID}"`)
    expect(weatherButtonHtml()).toContain('aria-label="Weather / Live Radar"')
    expect(weatherButtonHtml()).toContain('aria-pressed="false"')
    expect(labelsOn('satellite', {})).toBe(true)
  })

  it('mounts My location, Labels, then Weather in one control group', () => {
    const control = new PlaceControls()
    const container = control.onAdd()
    document.body.append(container)
    const ids = [...container.querySelectorAll('button')].map(button => button.id)
    expect(ids).toEqual([LOCATE_BUTTON_ID, 'labels-toggle', WEATHER_BUTTON_ID])
    syncLabelsButton(document, true)
    expect(document.getElementById('labels-toggle')!.getAttribute('aria-pressed')).toBe('true')
    expect(document.getElementById('labels-toggle')!.classList.contains('is-active')).toBe(true)
    syncLabelsButton(document, false)
    expect(document.getElementById('labels-toggle')!.getAttribute('aria-pressed')).toBe('false')
    expect(document.getElementById('labels-toggle')!.classList.contains('is-active')).toBe(false)
    control.onRemove()
    expect(document.querySelector('.map-place-controls')).toBeNull()
  })

  it('keeps Labels out of the Map pill row and under zoom in the control stack', () => {
    expect(mapControlSource).not.toContain('labels-toggle')
    expect(mapControlSource).not.toContain('labelsButtonHtml')
    expect(appSource).toContain('new PlaceControls()')
    expect(appSource.indexOf('new maplibregl.NavigationControl')).toBeLessThan(appSource.indexOf('new PlaceControls()'))
    const fabs = appSource.slice(appSource.indexOf('<div class="map-fabs">'), appSource.indexOf('${mapControlHtml()}'))
    expect(fabs).not.toContain('locate-me')
    expect(fabs).not.toContain('labels-toggle')
    expect(fabs).not.toContain('weather-toggle')
    expect(css).toContain('.map-place-controls')
    expect(css).toContain('.labels-toggle[aria-pressed="true"]')
    expect(css).toContain('.weather-toggle[aria-pressed="true"]')
    expect(css).toContain('.map-place-controls .labels-toggle[aria-pressed="true"]')
    expect(css).toContain('.map-place-controls .weather-toggle[aria-pressed="true"]')
    expect(css).toContain('color: #1e293b')
    expect(css).toContain('color: #0f172a')
    expect(css).toMatch(/prefers-color-scheme: dark[\s\S]*map-ctrl-icon \{ background: #fff; color: #1e293b; \}/)
    expect(css).toContain('background: #34d399; color: #062016;')
    expect(css).not.toContain('.lidar-toggle')
    expect(css).toContain('top: 14rem;')
  })
})
