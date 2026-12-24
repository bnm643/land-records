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

export const RADAR_SCRUBBER_ID = 'radar-scrubber'
export const RADAR_PLAY_ID = 'radar-play'
export const RADAR_SLIDER_ID = 'radar-slider'
export const RADAR_TIME_ID = 'radar-time'
export const RADAR_SPEED_ID = 'radar-speed'
export const RADAR_CLOUDS_ID = 'radar-clouds-toggle'
export const RADAR_ALERTS_ID = 'radar-alerts-toggle'
export const RADAR_WIND_ID = 'radar-wind-toggle'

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
  onFrame(frame: RadarFrame | null): void
}

export class RadarPlayback {
  range: RadarRange = RADAR_DEFAULT_RANGE
  playing = false
  index = 0
  speed: RadarSpeed = RADAR_SPEED_DEFAULT
  frames: RadarFrame[] = []
  private timer = 0
  private readonly host: RadarPlaybackHost
  private readonly now: () => number

  constructor(host: RadarPlaybackHost, now: () => number = () => Date.now()) {
    this.host = host
    this.now = now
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
    this.emit()
    if (autoplay) this.play()
    else this.pause()
  }

  hide(): void {
    this.pause()
    this.frames = []
    this.index = 0
    this.host.onFrame(null)
  }

  play(): void {
    if (this.frames.length && this.index >= this.latestIndex()) {
      this.index = 0
      this.emit()
    }
    this.playing = true
    this.arm()
    this.syncChrome()
  }

  pause(): void {
    this.playing = false
    this.disarm()
    this.syncChrome()
  }

  toggle(): void {
    if (this.playing) this.pause()
    else this.play()
  }

  seek(index: number): void {
    if (!this.frames.length) return
    this.pause()
    this.index = Math.max(0, Math.min(this.frames.length - 1, Math.floor(index)))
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
    this.emit()
  }

  intervalMs(): number {
    return radarPlaybackIntervalMs(this.speed)
  }

  private arm(): void {
    this.disarm()
    this.timer = window.setInterval(() => this.advance(), this.intervalMs())
  }

  private disarm(): void {
    if (this.timer) window.clearInterval(this.timer)
    this.timer = 0
  }

  private advance(): void {
    if (!this.frames.length) return
    this.index = (this.index + 1) % this.frames.length
    this.emit()
  }

  private emit(): void {
    this.host.onFrame(this.current())
    this.syncChrome()
  }

  syncChrome(root: ParentNode = document): void {
    const bar = root.querySelector(`#${RADAR_SCRUBBER_ID}`) as HTMLElement | null
    if (!bar) return
    const play = root.querySelector(`#${RADAR_PLAY_ID}`) as HTMLButtonElement | null
    const slider = root.querySelector(`#${RADAR_SLIDER_ID}`) as HTMLInputElement | null
    const time = root.querySelector(`#${RADAR_TIME_ID}`) as HTMLTimeElement | null
    const speed = root.querySelector(`#${RADAR_SPEED_ID}`) as HTMLButtonElement | null
    const frame = this.current()
    if (play) {
      play.textContent = this.playing ? 'Pause' : 'Play'
      play.setAttribute('aria-pressed', this.playing ? 'true' : 'false')
      play.setAttribute('aria-label', this.playing ? 'Pause radar playback' : 'Play radar playback')
      play.title = play.getAttribute('aria-label') || ''
    }
    if (slider) {
      slider.max = String(Math.max(0, this.frames.length - 1))
      slider.value = String(this.index)
      slider.disabled = this.frames.length < 2
    }
    if (time && frame) {
      time.dateTime = new Date(frame.at).toISOString()
      time.textContent = formatRadarTime(frame.at)
    }
    if (speed) {
      const label = `${this.speed}x`
      speed.textContent = label
      speed.setAttribute('aria-label', `Playback speed ${label}`)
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
  const scrub = () => {
    if (!slider) return
    playback.seek(Number(slider.value))
  }
  slider?.addEventListener('pointerdown', scrub)
  slider?.addEventListener('input', scrub)
  slider?.addEventListener('change', scrub)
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
