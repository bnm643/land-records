/** Compact bottom-center NEXRAD playback bar. Hidden until live radar is on. */

import {
  RADAR_AUTOPLAY_DEFAULT,
  RADAR_DEFAULT_RANGE,
  RADAR_PLAYBACK_MS,
  RADAR_RANGES,
  formatRadarTime,
  isRadarRange,
  radarFrames,
  type RadarFrame,
  type RadarRange,
} from './radarTimeline'

export const RADAR_SCRUBBER_ID = 'radar-scrubber'
export const RADAR_PLAY_ID = 'radar-play'
export const RADAR_SLIDER_ID = 'radar-slider'
export const RADAR_TIME_ID = 'radar-time'
export const RADAR_CLOUDS_ID = 'radar-clouds-toggle'
export const RADAR_ALERTS_ID = 'radar-alerts-toggle'
export const RADAR_WIND_ID = 'radar-wind-toggle'

export function radarScrubberHtml(): string {
  const ranges = RADAR_RANGES.map(id =>
    `<button type="button" class="radar-range" data-radar-range="${id}" aria-pressed="${id === RADAR_DEFAULT_RANGE ? 'true' : 'false'}">${id}</button>`,
  ).join('')
  return `<div id="${RADAR_SCRUBBER_ID}" class="radar-scrubber" hidden>
    <button type="button" id="${RADAR_PLAY_ID}" class="radar-play" aria-pressed="true" aria-label="Pause radar playback" title="Pause radar playback">Pause</button>
    <input id="${RADAR_SLIDER_ID}" class="radar-slider" type="range" min="0" max="0" value="0" aria-label="Radar time" />
    <time id="${RADAR_TIME_ID}" class="radar-time" datetime=""></time>
    <div class="radar-ranges" role="group" aria-label="Radar history range">${ranges}</div>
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

  rebuild(now: number = this.now()): void {
    this.frames = radarFrames(this.range, now)
    this.index = Math.max(0, this.frames.length - 1)
  }

  show(autoplay: boolean = RADAR_AUTOPLAY_DEFAULT): void {
    this.rebuild()
    this.index = 0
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
    this.index = Math.max(0, Math.min(this.frames.length - 1, Math.floor(index)))
    this.emit()
  }

  setRange(range: RadarRange): void {
    if (!isRadarRange(range) || range === this.range) {
      this.syncChrome()
      return
    }
    this.range = range
    const wasPlaying = this.playing
    this.rebuild()
    this.index = 0
    this.emit()
    if (wasPlaying) this.play()
    else this.syncChrome()
  }

  refreshLive(): void {
    if (!this.frames.length) return
    const stamp = this.current()?.id
    const live = this.current()?.live
    this.rebuild()
    if (live) this.index = this.frames.length - 1
    else {
      const found = this.frames.findIndex(frame => frame.id === stamp)
      this.index = found >= 0 ? found : this.frames.length - 1
    }
    this.emit()
  }

  private arm(): void {
    this.disarm()
    this.timer = window.setInterval(() => this.advance(), RADAR_PLAYBACK_MS)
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
  slider?.addEventListener('input', () => {
    playback.pause()
    playback.seek(Number(slider.value))
  })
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
