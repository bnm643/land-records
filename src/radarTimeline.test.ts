import { describe, expect, it } from 'vitest'
import {
  IEM_LIVE_LAYER,
  IEM_RIDGE_PREFIX,
  IEM_TILE_ROOT,
  floorUtc,
  formatRadarTime,
  iemFrameTileUrl,
  iemOffsetTileUrl,
  iemStampTileUrl,
  nextRadarIndex,
  nextRadarSpeed,
  parseRadarFrameParam,
  radarFrames,
  radarPlaybackIntervalMs,
  radarRangeStepMs,
  utcRadarStamp,
  RADAR_AUTOPLAY_DEFAULT,
} from './radarTimeline'

const NOW = Date.UTC(2026, 11, 23, 23, 32, 0)

describe('radar timeline frames', () => {
  it('builds 3h frames every 5 minutes and ends on live', () => {
    const frames = radarFrames('3h', NOW)
    expect(frames).toHaveLength(37)
    expect(frames[0].at).toBe(Date.UTC(2026, 11, 23, 20, 30, 0))
    expect(frames[0].live).toBe(false)
    expect(frames[0].id).toBe('202612232030')
    expect(frames.at(-1)).toMatchObject({ live: true, id: 'live', at: Date.UTC(2026, 11, 23, 23, 30, 0) })
    for (let i = 1; i < frames.length; i += 1) {
      expect(frames[i].at - frames[i - 1].at).toBe(radarRangeStepMs('3h'))
    }
  })

  it('builds 24h and 7d hourly frames that end on live', () => {
    const day = radarFrames('24h', NOW)
    expect(day).toHaveLength(25)
    expect(day[0].id).toBe('202612222300')
    expect(day.at(-1)?.live).toBe(true)
    expect(day[1].at - day[0].at).toBe(radarRangeStepMs('24h'))

    const week = radarFrames('7d', NOW)
    expect(week).toHaveLength(169)
    expect(week[0].id).toBe('202612162300')
    expect(week.at(-1)?.id).toBe('live')
    expect(week[1].at - week[0].at).toBe(radarRangeStepMs('7d'))
  })

  it('floors stamps to UTC 5-minute steps', () => {
    expect(floorUtc(NOW, 5 * 60 * 1000)).toBe(Date.UTC(2026, 11, 23, 23, 30, 0))
    expect(utcRadarStamp(NOW)).toBe('202612232330')
    expect(utcRadarStamp(Date.UTC(2026, 11, 23, 23, 30, 0))).toBe('202612232330')
  })

  it('formats the readout in local time', () => {
    expect(formatRadarTime(Date.UTC(2026, 11, 23, 23, 30, 0), 'UTC')).toContain('UTC')
    expect(formatRadarTime(Number.NaN)).toBe('')
  })
})

describe('IEM timestamped tile urls', () => {
  it('uses live, offset, and ridge stamp layers', () => {
    expect(iemFrameTileUrl('live', 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}/4/3/6.png`)
    expect(iemFrameTileUrl(null, 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}/4/3/6.png`)
    expect(iemOffsetTileUrl(5, 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}-m05m/4/3/6.png`)
    expect(iemStampTileUrl('202612232100', 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_RIDGE_PREFIX}202612232100/4/3/6.png`)
    expect(iemFrameTileUrl('202612230300', 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_RIDGE_PREFIX}202612230300/4/3/6.png`)
    expect(iemFrameTileUrl('m10m', 4, 3, 6)).toBe(`${IEM_TILE_ROOT}/${IEM_LIVE_LAYER}-m10m/4/3/6.png`)
  })

  it('reads the frame query and wraps playback', () => {
    expect(parseRadarFrameParam('nexrad://4/3/6?t=9&frame=202612232100')).toBe('202612232100')
    expect(parseRadarFrameParam('nexrad://4/3/6')).toBeNull()
    expect(nextRadarIndex(36, 37)).toBe(0)
    expect(nextRadarIndex(0, 37)).toBe(1)
  })

  it('defaults weather playback to paused and scales 1x/2x/4x intervals', () => {
    expect(RADAR_AUTOPLAY_DEFAULT).toBe(false)
    expect(nextRadarSpeed(1)).toBe(2)
    expect(nextRadarSpeed(2)).toBe(4)
    expect(nextRadarSpeed(4)).toBe(1)
    expect(radarPlaybackIntervalMs(1)).toBe(1100)
    expect(radarPlaybackIntervalMs(2)).toBe(550)
    expect(radarPlaybackIntervalMs(4)).toBe(275)
  })
})
