// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import {
  RADAR_PLAY_ID,
  RADAR_SCRUBBER_ID,
  RADAR_SLIDER_ID,
  RADAR_SPEED_ID,
  RadarPlayback,
  bindRadarScrubber,
  radarScrubberHtml,
  setRadarScrubberVisible,
} from './radarScrubber'
import { RADAR_AUTOPLAY_DEFAULT, RADAR_PLAYBACK_MS, radarPlaybackIntervalMs } from './radarTimeline'

const NOW = Date.UTC(2026, 11, 23, 23, 32)

function mountPlayback() {
  document.body.innerHTML = radarScrubberHtml()
  const frames: Array<string | null> = []
  const playback = new RadarPlayback({ onFrame: frame => frames.push(frame ? (frame.live ? 'live' : frame.id) : null) }, () => NOW)
  bindRadarScrubber(playback)
  setRadarScrubberVisible(true)
  return { playback, frames }
}

describe('radar scrubber', () => {
  it('renders play, slider, local time, 3h/24h/7d range buttons, and a 1x speed toggle', () => {
    document.body.innerHTML = radarScrubberHtml()
    const bar = document.getElementById(RADAR_SCRUBBER_ID)!
    expect(bar.hidden).toBe(true)
    expect(document.getElementById(RADAR_PLAY_ID)?.textContent).toBe('Play')
    expect(document.getElementById(RADAR_SLIDER_ID)).not.toBeNull()
    expect([...document.querySelectorAll('[data-radar-range]')].map(button => button.getAttribute('data-radar-range'))).toEqual(['3h', '24h', '7d'])
    expect(document.querySelector('[data-radar-range="3h"]')?.getAttribute('aria-pressed')).toBe('true')
    expect(document.getElementById(RADAR_SPEED_ID)?.textContent).toBe('1x')
    expect(document.getElementById('radar-clouds-toggle')).not.toBeNull()
    expect(document.body.textContent).toContain('Clouds')
    expect(document.body.textContent).toContain('Alerts')
    expect(document.body.textContent).toContain('Wind')
  })

  it('opens paused on the latest frame when weather turns radar on', () => {
    const { playback, frames } = mountPlayback()
    playback.show(RADAR_AUTOPLAY_DEFAULT)
    expect(RADAR_AUTOPLAY_DEFAULT).toBe(false)
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(playback.frames.length - 1)
    expect(playback.current()?.live).toBe(true)
    expect(frames[0]).toBe('live')
    expect((document.getElementById(RADAR_SLIDER_ID) as HTMLInputElement).value).toBe(String(playback.index))
    expect(document.getElementById(RADAR_PLAY_ID)?.textContent).toBe('Play')
    playback.hide()
    expect(playback.playing).toBe(false)
    expect(frames.at(-1)).toBeNull()
  })

  it('pauses and jumps to the dragged frame, including the latest frame', () => {
    const { playback } = mountPlayback()
    playback.show()
    playback.play()
    expect(playback.playing).toBe(true)
    expect(playback.index).toBe(0)
    const slider = document.getElementById(RADAR_SLIDER_ID) as HTMLInputElement
    slider.value = '4'
    slider.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(4)
    slider.value = String(playback.frames.length - 1)
    slider.dispatchEvent(new Event('input', { bubbles: true }))
    slider.dispatchEvent(new Event('change', { bubbles: true }))
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(playback.frames.length - 1)
    expect(playback.current()?.live).toBe(true)
  })

  it('restarts from the first frame when Play is pressed on the latest frame', () => {
    const { playback } = mountPlayback()
    playback.show()
    expect(playback.index).toBe(playback.latestIndex())
    document.getElementById(RADAR_PLAY_ID)!.dispatchEvent(new Event('click', { bubbles: true }))
    expect(playback.playing).toBe(true)
    expect(playback.index).toBe(0)
    playback.pause()
    playback.seek(3)
    playback.play()
    expect(playback.playing).toBe(true)
    expect(playback.index).toBe(3)
  })

  it('scales the playback interval at 1x, 2x, and 4x', async () => {
    vi.useFakeTimers()
    const { playback } = mountPlayback()
    playback.show()
    expect(playback.intervalMs()).toBe(RADAR_PLAYBACK_MS)
    expect(radarPlaybackIntervalMs(1)).toBe(1100)
    expect(radarPlaybackIntervalMs(2)).toBe(550)
    expect(radarPlaybackIntervalMs(4)).toBe(275)
    playback.play()
    expect(playback.index).toBe(0)
    await vi.advanceTimersByTimeAsync(1100)
    expect(playback.index).toBe(1)
    document.getElementById(RADAR_SPEED_ID)!.click()
    expect(playback.speed).toBe(2)
    expect(playback.intervalMs()).toBe(550)
    expect(document.getElementById(RADAR_SPEED_ID)?.textContent).toBe('2x')
    await vi.advanceTimersByTimeAsync(550)
    expect(playback.index).toBe(2)
    document.getElementById(RADAR_SPEED_ID)!.click()
    expect(playback.speed).toBe(4)
    expect(playback.intervalMs()).toBe(275)
    await vi.advanceTimersByTimeAsync(275)
    expect(playback.index).toBe(3)
    document.getElementById(RADAR_SPEED_ID)!.click()
    expect(playback.speed).toBe(1)
    playback.pause()
    playback.setRange('24h')
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(playback.latestIndex())
    playback.play()
    playback.setRange('7d')
    expect(playback.playing).toBe(true)
    expect(playback.range).toBe('7d')
    vi.useRealTimers()
  })

  it('does not advance to the next frame while the current frame is still loading', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = radarScrubberHtml()
    let release: (() => void) | undefined
    const frames: Array<string | null> = []
    const playback = new RadarPlayback({
      onFrame: frame => {
        frames.push(frame ? (frame.live ? 'live' : frame.id) : null)
        return new Promise<void>(resolve => { release = resolve })
      },
    }, () => NOW)
    bindRadarScrubber(playback)
    setRadarScrubberVisible(true)
    playback.show()
    playback.play()
    expect(playback.index).toBe(0)
    expect(playback.loading).toBe(true)
    expect(document.getElementById(RADAR_SCRUBBER_ID)?.dataset.loading).toBe('true')
    await vi.advanceTimersByTimeAsync(1100)
    expect(playback.index).toBe(0)
    release?.()
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(1100)
    expect(playback.index).toBe(1)
    playback.pause()
    vi.useRealTimers()
  })

  it('hard-pauses an in-flight swap and produces 0 post-pause frame advances', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = radarScrubberHtml()
    let work = 0
    const committed: Array<string | null> = []
    let release: (() => void) | undefined
    let cancelled = 0
    const playback = new RadarPlayback({
      onFrame: frame => {
        const token = ++work
        const id = frame ? (frame.live ? 'live' : frame.id) : null
        return new Promise<void>(resolve => {
          release = () => {
            if (token === work) committed.push(id)
            resolve()
          }
        })
      },
      cancelPending: () => {
        cancelled += 1
        work += 1
      },
    }, () => NOW)
    bindRadarScrubber(playback)
    setRadarScrubberVisible(true)
    playback.show()
    release?.()
    await Promise.resolve()
    playback.play()
    expect(playback.playing).toBe(true)
    release?.()
    await Promise.resolve()
    expect(playback.index).toBe(0)
    expect(playback.displayedIndex).toBe(0)
    await vi.advanceTimersByTimeAsync(1100)
    expect(playback.loading).toBe(true)
    expect(playback.index).toBe(1)
    document.getElementById(RADAR_PLAY_ID)!.dispatchEvent(new Event('click', { bubbles: true }))
    expect(playback.playing).toBe(false)
    expect(cancelled).toBeGreaterThan(0)
    const frozenIndex = playback.index
    const frozenDisplayed = playback.displayedIndex
    const frozenTime = document.getElementById('radar-time')?.textContent
    const before = committed.length
    release?.()
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(4000)
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(frozenIndex)
    expect(playback.displayedIndex).toBe(frozenDisplayed)
    expect(playback.index).toBe(0)
    expect(playback.displayedIndex).toBe(0)
    expect(document.getElementById('radar-time')?.textContent).toBe(frozenTime)
    expect(committed.length).toBe(before)
    expect(committed.at(-1)).not.toBe(playback.frames[1]?.id)
    vi.useRealTimers()
  })

  it('cancels intermediate 24h scrub loads and commits only the final target frame', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = radarScrubberHtml()
    let work = 0
    const committed: number[] = []
    const started: number[] = []
    const playback = new RadarPlayback({
      onFrame: frame => {
        const token = ++work
        const index = playback.frames.findIndex(item => item.id === frame?.id || (item.live && frame?.live))
        started.push(index)
        return new Promise<void>(resolve => {
          window.setTimeout(() => {
            if (token === work) committed.push(index)
            resolve()
          }, 40)
        })
      },
      cancelPending: () => { work += 1 },
    }, () => NOW)
    bindRadarScrubber(playback)
    playback.show()
    await vi.advanceTimersByTimeAsync(40)
    playback.setRange('24h')
    await vi.advanceTimersByTimeAsync(40)
    expect(playback.frames.length).toBeGreaterThan(20)
    committed.length = 0
    started.length = 0
    const slider = document.getElementById(RADAR_SLIDER_ID) as HTMLInputElement
    const last24 = playback.frames.length - 1
    for (let step = 0; step <= last24; step++) {
      slider.value = String(step)
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    }
    for (let step = last24; step >= 3; step--) {
      slider.value = String(step)
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    }
    slider.dispatchEvent(new Event('change', { bubbles: true }))
    expect(playback.index).toBe(3)
    expect(playback.playing).toBe(false)
    await vi.advanceTimersByTimeAsync(400)
    expect(committed).toEqual([3])
    expect(started.at(-1)).toBe(3)

    playback.setRange('7d')
    await vi.advanceTimersByTimeAsync(40)
    committed.length = 0
    started.length = 0
    const last = Math.min(50, playback.frames.length - 1)
    expect(last).toBeGreaterThanOrEqual(50)
    for (let step = 0; step <= last; step++) {
      slider.value = String(step)
      slider.dispatchEvent(new Event('input', { bubbles: true }))
    }
    slider.dispatchEvent(new Event('change', { bubbles: true }))
    expect(playback.index).toBe(last)
    await vi.advanceTimersByTimeAsync(400)
    expect(committed).toEqual([last])
    expect(started.at(-1)).toBe(last)
    vi.useRealTimers()
  })

  it('lets a manual scrub cancel a pending load-gated step', async () => {
    vi.useFakeTimers()
    document.body.innerHTML = radarScrubberHtml()
    let release: (() => void) | undefined
    let cancelled = 0
    const playback = new RadarPlayback({
      onFrame: () => new Promise<void>(resolve => { release = resolve }),
      cancelPending: () => { cancelled += 1 },
    }, () => NOW)
    bindRadarScrubber(playback)
    playback.show()
    playback.play()
    expect(playback.playing).toBe(true)
    playback.seek(4)
    expect(cancelled).toBe(1)
    expect(playback.playing).toBe(false)
    expect(playback.index).toBe(4)
    release?.()
    await vi.advanceTimersByTimeAsync(4000)
    expect(playback.index).toBe(4)
    vi.useRealTimers()
  })

  it('is wired to the weather map control and hidden on a clean load', () => {
    const app = readFileSync('src/publicApp.ts', 'utf8')
    expect(app).toContain('radarScrubberHtml()')
    expect(app).toContain('radarPlayback.show(RADAR_AUTOPLAY_DEFAULT)')
    expect(app).toContain('setRadarScrubberVisible(false)')
    expect(app).toContain("group.id === 'weather'")
    expect(app).toContain('setWeatherLayer(GOES_CLOUDS_LAYER_ID, true)')
    expect(app).toContain('syncCloudMode')
    expect(app).toContain('prepareRadarPlaybackFrame')
    expect(app).toContain('RasterDoubleBuffer')
    expect(app).toContain('RadarSwapSession')
    expect(app).toContain('runPrefetchPool')
    expect(app).toContain('cancelWeatherSourceWaits')
  })
})
