// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  RADAR_PLAY_ID,
  RADAR_SCRUBBER_ID,
  RADAR_SLIDER_ID,
  RadarPlayback,
  bindRadarScrubber,
  radarScrubberHtml,
  setRadarScrubberVisible,
} from './radarScrubber'
import { RADAR_AUTOPLAY_DEFAULT } from './radarTimeline'

describe('radar scrubber', () => {
  it('renders play, slider, local time, and 3h/24h/7d range buttons', () => {
    document.body.innerHTML = radarScrubberHtml()
    const bar = document.getElementById(RADAR_SCRUBBER_ID)!
    expect(bar.hidden).toBe(true)
    expect(document.getElementById(RADAR_PLAY_ID)?.textContent).toBe('Pause')
    expect(document.getElementById(RADAR_SLIDER_ID)).not.toBeNull()
    expect([...document.querySelectorAll('[data-radar-range]')].map(button => button.getAttribute('data-radar-range'))).toEqual(['3h', '24h', '7d'])
    expect(document.querySelector('[data-radar-range="3h"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(document.getElementById('radar-clouds-toggle')).not.toBeNull()
    expect(document.body.textContent).toContain('Clouds')
  })

  it('auto-plays from the oldest frame when weather turns radar on', () => {
    document.body.innerHTML = radarScrubberHtml()
    const frames: Array<string | null> = []
    const playback = new RadarPlayback({ onFrame: frame => frames.push(frame ? (frame.live ? 'live' : frame.id) : null) }, () => Date.UTC(2026, 11, 23, 23, 32))
    bindRadarScrubber(playback)
    setRadarScrubberVisible(true)
    playback.show(RADAR_AUTOPLAY_DEFAULT)
    expect(playback.playing).toBe(true)
    expect(playback.index).toBe(0)
    expect(frames[0]).toBe('202612232030')
    playback.seek(1)
    expect(playback.index).toBe(1)
    playback.hide()
    expect(playback.playing).toBe(false)
    expect(frames.at(-1)).toBeNull()
  })

  it('is wired to the weather map control and hidden on a clean load', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('radarScrubberHtml()')
    expect(app).toContain('radarPlayback.show(RADAR_AUTOPLAY_DEFAULT)')
    expect(app).toContain('setRadarScrubberVisible(false)')
    expect(app).toContain("group.id === 'weather'")
    expect(app).toContain('setWeatherLayer(GOES_CLOUDS_LAYER_ID, true)')
    expect(app).toContain('syncCloudMode')
  })
})
