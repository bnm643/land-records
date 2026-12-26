/** Compact bottom-center NEXRAD playback bar. Hidden until live radar is on. */

import {
  RADAR_AUTOPLAY_DEFAULT,
  RADAR_DEFAULT_RANGE,
  RADAR_RANGES,
  RADAR_SPEED_DEFAULT,
  formatRadarTime,
  isRadarRange,
  isRadarSpeed,
  nextRadarSpeed,
  radarFrames,
  radarPlaybackIntervalMs,
  type RadarFrame,
  type RadarRange,
  type RadarSpeed,
} from './radarTimeline'
import { RADAR_FRAME_READY_CEILING_MS } from './radarDoubleBuffer'
import { RADAR_SCRUB_COALESCE_MS } from './radarPrefetch'

export const RADAR_SCRUBBER_ID = 'radar-scrubber'
export const RADAR_PLAY_ID = 'radar-play'
export const RADAR_SLIDER_ID = 'radar-slider'
export const RADAR_TIME_ID = 'radar-time'
export const RADAR_SPEED_ID = 'radar-speed'
export const RADAR_CLOUDS_ID = 'radar-clouds-toggle'
export const RADAR_ALERTS_ID = 'radar-alerts-toggle'
export const RADAR_WIND_ID = 'radar-wind-toggle'
export { RADAR_SCRUB_COALESCE_MS }

export function radarScrubberHtml(): string {
  const ranges = RADAR_RANGES.map(id =>
    `<button type="button" class="radar-range" data-radar-range="${id}" aria-pressed="${id === RADAR_DEFAULT_RANGE ? 'true' : 'false'}">${id}</button>`,
  ).join('')
  return `<div id="${RADAR_SCRUBBER_ID}" class="radar-scrubber" hidden>
    <button type="button" id="${RADAR_PLAY_ID}" class="radar-play" aria-pressed="false" aria-label="Play radar playback" title="Play radar playback">Play</button>
    <input id="${RADAR_SLIDER_ID}" class="radar-slider" type="range" min="0" max="0" value="0" aria-label="Radar time" />
    <time id="${RADAR_TIME_ID}" class="radar-time" datetime=""></time>
    <div class="radar-ranges" role="group" aria-label="Radar history range">${ranges}</div>
    <button type="button" id="${RADAR_SPEED_ID}" class="radar-speed" aria-label="Playback speed 1x" title="Playback speed">1x</button>
    <label class="radar-extra"><input type="checkbox" id="${RADAR_CLOUDS_ID}" checked /> Clouds</label>
    <label class="radar-extra"><input type="checkbox" id="${RADAR_ALERTS_ID}" /> Alerts</label>
    <label class="radar-extra"><input type="checkbox" id="${RADAR_WIND_ID}" /> Wind</label>
  </div>`
}

export interface RadarPlaybackHost {
  onFrame(frame: RadarFrame | null): void | Promise<void>
  /** Load the next frame off-screen so the following step can swap immediately. */
  prepare?(frame: RadarFrame | null): void | Promise<void>
  /** Warm the tile cache for frames just ahead of the playhead. */
  prefetch?(frames: Array<RadarFrame | null>): void
  /** Drop stale in-flight work when the user scrubs or playback stops. */
  cancelPending?(): void
}

function isThenable(value: unknown): value is Promise<unknown> {
  return !!value && typeof (value as Promise<unknown>).then === 'function'
}

function delay(ms: number): Promise<void> {
  return new Promise(resolve => {
    window.setTimeout(resolve, Math.max(0, ms))
  })
}

async function withCeiling(work: Promise<unknown> | void, ceilingMs: number): Promise<void> {
  if (!isThenable(work)) return
  let timer = 0
  try {
    await Promise.race([
      Promise.resolve(work).then(() => undefined, () => undefined),
      new Promise<void>(resolve => {
        timer = window.setTimeout(resolve, ceilingMs)
      }),
    ])
  } finally {
    if (timer) window.clearTimeout(timer)
  }
}

export class RadarPlayback {
  range: RadarRange = RADAR_DEFAULT_RANGE
  playing = false
  loading = false
  index = 0
  displayedIndex = 0
  speed: RadarSpeed = RADAR_SPEED_DEFAULT
  frames: RadarFrame[] = []
  private timer = 0
  private loopGen = 0
  private emitGen = 0
  private pending: Promise<void> = Promise.resolve()
  private readonly host: RadarPlaybackHost
  private readonly now: () => number
  private readonly readyCeilingMs: number

  constructor(host: RadarPlaybackHost, now: () => number = () => Date.now(), readyCeilingMs: number = RADAR_FRAME_READY_CEILING_MS) {
    this.host = host
    this.now = now
    this.readyCeilingMs = readyCeilingMs
  }

  current(): RadarFrame | null {
    return this.frames[this.index] || null
  }

  latestIndex(): number {
    return Math.max(0, this.frames.length - 1)
  }

  rebuild(now: number = this.now()): void {
    this.frames = radarFrames(this.range, now)
    this.index = this.latestIndex()
  }

  show(autoplay: boolean = RADAR_AUTOPLAY_DEFAULT): void {
    this.rebuild()
    this.index = this.latestIndex()
    this.displayedIndex = this.index
    this.emit()
    if (autoplay) this.play()
    else {
      this.playing = false
      this.disarm()
      this.syncChrome()
    }
  }

  hide(): void {
    this.pause()
    this.frames = []
    this.index = 0
    this.displayedIndex = 0
    this.host.cancelPending?.()
    this.host.onFrame(null)
  }

  play(): void {
    if (this.frames.length && this.index >= this.latestIndex()) {
      this.index = 0
      this.displayedIndex = 0
      this.emit()
    }
    this.playing = true
    this.arm()
    this.syncChrome()
  }

  pause(): void {
    const hold = this.loading ? this.displayedIndex : this.index
    this.playing = false
    this.disarm()
    this.dropPending()
    this.host.cancelPending?.()
    this.index = hold
    this.displayedIndex = hold
    this.loading = false
    this.syncChrome()
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  /** Follow the slider immediately and drop in-flight map work. The load itself waits for seek(). */
  scrubPreview(index: number): void {
    if (!this.frames.length) return
    this.playing = false
    this.disarm()
    this.dropPending()
    this.host.cancelPending?.()
    this.index = this.clampIndex(index)
    this.loading = this.displayedIndex !== this.index
    this.syncChrome()
  }

  seek(index: number): void {
    if (!this.frames.length) return
    this.playing = false
    this.disarm()
    this.dropPending()
    this.host.cancelPending?.()
    this.index = this.clampIndex(index)
    this.emit()
  }

  setSpeed(speed: RadarSpeed): void {
    if (!isRadarSpeed(speed) || speed === this.speed) {
      this.syncChrome()
      return
    }
    this.speed = speed
    if (this.playing) this.arm()
    this.syncChrome()
  }

  cycleSpeed(): void {
    this.setSpeed(nextRadarSpeed(this.speed))
  }

  setRange(range: RadarRange): void {
    if (!isRadarRange(range) || range === this.range) {
      this.syncChrome()
      return
    }
    this.range = range
    const wasPlaying = this.playing
    this.rebuild()
    this.index = wasPlaying ? 0 : this.latestIndex()
    this.displayedIndex = this.index
    this.emit()
    if (wasPlaying) this.play()
    else this.syncChrome()
  }

  refreshLive(): void {
    if (!this.frames.length) return
    const stamp = this.current()?.id
    const live = this.current()?.live
    this.rebuild()
    if (live) this.index = this.latestIndex()
    else {
      const found = this.frames.findIndex(frame => frame.id === stamp)
      this.index = found >= 0 ? found : this.latestIndex()
    }
    this.displayedIndex = this.index
    this.emit()
  }

  intervalMs(): number {
    return radarPlaybackIntervalMs(this.speed)
  }

  upcoming(count: number = 2): RadarFrame[] {
    if (!this.frames.length) return []
    const out: RadarFrame[] = []
    for (let step = 1; step <= count; step++) {
      out.push(this.frames[(this.index + step) % this.frames.length])
    }
    return out
  }

  private clampIndex(index: number): number {
    return Math.max(0, Math.min(this.frames.length - 1, Math.floor(index)))
  }

  private dropPending(): void {
    this.emitGen += 1
    this.pending = Promise.resolve()
    this.loading = false
  }

  private arm(): void {
    this.disarm()
    const gen = this.loopGen
    void this.runLoop(gen)
  }

  private disarm(): void {
    this.loopGen += 1
    if (this.timer) window.clearTimeout(this.timer)
    this.timer = 0
  }

  private async runLoop(gen: number): Promise<void> {
    await this.waitUntilReady(gen)
    while (this.playing && gen === this.loopGen) {
      const next = this.upcoming(2)
      this.host.prefetch?.(next)
      const prepared = this.host.prepare?.(next[0] ?? null)
      await Promise.all([
        delay(this.intervalMs()),
        withCeiling(prepared, this.readyCeilingMs),
      ])
      if (!this.playing || gen !== this.loopGen) return
      this.advance()
      this.emit()
      await this.waitUntilReady(gen)
    }
  }

  private async waitUntilReady(gen: number): Promise<void> {
    await withCeiling(this.pending, this.readyCeilingMs)
    if (gen !== this.loopGen) return
    this.loading = false
    this.displayedIndex = this.index
    this.syncChrome()
  }

  private advance(): void {
    if (!this.frames.length) return
    this.index = (this.index + 1) % this.frames.length
  }

  private emit(): Promise<void> {
    const gen = ++this.emitGen
    const result = this.host.onFrame(this.current())
    if (isThenable(result)) {
      this.loading = true
      this.syncChrome()
      this.pending = Promise.resolve(result).then(() => {
        if (gen !== this.emitGen) return
        this.loading = false
        this.displayedIndex = this.index
        this.syncChrome()
      }, () => {
        if (gen !== this.emitGen) return
        this.loading = false
        this.syncChrome()
      })
      return this.pending
    }
    this.loading = false
    this.displayedIndex = this.index
    this.pending = Promise.resolve()
    this.syncChrome()
    return this.pending
  }

  syncChrome(root: ParentNode = document): void {
    const bar = root.querySelector(`#${RADAR_SCRUBBER_ID}`) as HTMLElement | null
    if (!bar) return
    bar.dataset.loading = this.loading ? 'true' : 'false'
    bar.dataset.index = String(this.index)
    bar.dataset.displayed = String(this.displayedIndex)
    bar.dataset.playing = this.playing ? 'true' : 'false'
    const play = root.querySelector(`#${RADAR_PLAY_ID}`) as HTMLButtonElement | null
    const slider = root.querySelector(`#${RADAR_SLIDER_ID}`) as HTMLInputElement | null
    const time = root.querySelector(`#${RADAR_TIME_ID}`) as HTMLTimeElement | null
    const speed = root.querySelector(`#${RADAR_SPEED_ID}`) as HTMLButtonElement | null
    const chromeIndex = this.loading && this.playing ? this.displayedIndex : this.index
    const frame = this.frames[chromeIndex] || this.current()
    if (play) {
      play.textContent = this.playing ? 'Pause' : 'Play'
      play.setAttribute('aria-pressed', this.playing ? 'true' : 'false')
      play.setAttribute('aria-label', this.playing ? 'Pause radar playback' : 'Play radar playback')
      play.title = play.getAttribute('aria-label') || ''
      play.dataset.loading = this.loading ? 'true' : 'false'
    }
    if (slider) {
      slider.max = String(Math.max(0, this.frames.length - 1))
      slider.value = String(chromeIndex)
      slider.disabled = this.frames.length < 2
    }
    if (time && frame) {
      time.dateTime = new Date(frame.at).toISOString()
      time.textContent = formatRadarTime(frame.at)
    }
    if (speed) {
      const label = `${this.speed}x`
      speed.textContent = label
      speed.setAttribute(`aria-label`, `Playback speed ${label}`)
      speed.title = `Playback speed ${label}`
    }
    for (const button of root.querySelectorAll<HTMLButtonElement>('[data-radar-range]')) {
      const on = button.dataset.radarRange === this.range
      button.setAttribute('aria-pressed', on ? 'true' : 'false')
      button.classList.toggle('is-active', on)
    }
  }
}

export function bindRadarScrubber(playback: RadarPlayback, root: ParentNode = document): void {
  const play = root.querySelector(`#${RADAR_PLAY_ID}`)
  play?.addEventListener('click', () => playback.toggle())
  const slider = root.querySelector(`#${RADAR_SLIDER_ID}`) as HTMLInputElement | null
  let coalesce = 0
  const commit = () => {
    if (coalesce) window.clearTimeout(coalesce)
    coalesce = 0
    if (!slider) return
    playback.seek(Number(slider.value))
  }
  const preview = () => {
    if (!slider) return
    playback.scrubPreview(Number(slider.value))
    if (coalesce) window.clearTimeout(coalesce)
    coalesce = window.setTimeout(commit, RADAR_SCRUB_COALESCE_MS)
  }
  slider?.addEventListener('pointerdown', preview)
  slider?.addEventListener('input', preview)
  slider?.addEventListener('change', commit)
  slider?.addEventListener('pointerup', commit)
  root.querySelector(`#${RADAR_SPEED_ID}`)?.addEventListener('click', () => playback.cycleSpeed())
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-radar-range]')) {
    button.addEventListener('click', () => {
      const range = button.dataset.radarRange
      if (isRadarRange(range)) playback.setRange(range)
    })
  }
}

export function setRadarScrubberVisible(on: boolean, root: ParentNode = document): void {
  const bar = root.querySelector(`#${RADAR_SCRUBBER_ID}`) as HTMLElement | null
  if (bar) bar.hidden = !on
}
