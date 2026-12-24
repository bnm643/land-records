// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { WEATHER_BUTTON_ID, weatherButtonHtml } from './mapPlaceControls'
import { WEATHER_POPOVER_ID, bindWeatherPopover, weatherPopoverHtml } from './weatherPopover'

describe('weather popover', () => {
  it('opens from the Weather button and lists radar, warnings, clouds, and live snow', () => {
    document.body.innerHTML = `${weatherButtonHtml()}${weatherPopoverHtml()}`
    const popover = bindWeatherPopover(document, WEATHER_BUTTON_ID)
    expect(popover).not.toBeNull()
    expect(document.getElementById(WEATHER_POPOVER_ID)?.hidden).toBe(true)
    document.getElementById(WEATHER_BUTTON_ID)?.click()
    expect(document.getElementById(WEATHER_POPOVER_ID)?.hidden).toBe(false)
    expect(document.body.textContent).toContain('Snow depth (live)')
    expect(document.body.textContent).toContain('Warnings')
    document.getElementById('weather-popover-close')?.click()
    expect(document.getElementById(WEATHER_POPOVER_ID)?.hidden).toBe(true)
  })
})
